const test = require('node:test');
const assert = require('node:assert/strict');
const story = require('../api/story');
const image = require('../api/img');

async function get(t, query, handler, replies) {
  const original = global.fetch, key = process.env.TMDB_KEY;
  t.after(() => {
    global.fetch = original;
    if (key === undefined) delete process.env.TMDB_KEY;
    else process.env.TMDB_KEY = key;
  });
  delete process.env.TMDB_KEY;
  const calls = [];
  global.fetch = async (url) => {
    calls.push(String(url));
    const reply = replies.shift();
    if (!reply) throw Error('Unexpected request');
    return reply;
  };
  const res = {calls, status(code){this.code=code;return this},setHeader(){},end(){},json(body){this.body=body},send(body){this.body=body}};
  await handler({query},res);
  return res;
}
test('mobile short link imports a dated review with half stars and emoji',async t=>{
  const html='<meta property="og:title" content="Review of Past Lives (2023)"><span class="rated-9 icon-liked"></span><time datetime="2026-10-12"></time><div class="js-review-body"><p>Incredible &#x1F3AC;</p></div>';
  const r=await get(t,{url:'https://boxd.it/abc'},story,[
    Response.redirect('https://letterboxd.com/person/film/past-lives/'),
    new Response(html),new Response('')
  ]);
  assert.equal(r.code,200);assert.equal(r.body.title,'Past Lives');assert.equal(r.body.rating,4.5);
  assert.equal(r.body.review,'Incredible 🎬');assert.equal(r.body.liked,true);assert.equal(r.body.date,'2026-10-12');
});
test('feed fallback selects the requested rewatch, not a different review',async t=>{
  const item=(suffix,review)=>'<item><link>https://letterboxd.com/person/film/a/'+suffix+'</link><letterboxd:filmTitle>A</letterboxd:filmTitle><description><![CDATA[<p>'+review+'</p>]]></description></item>';
  const r=await get(t,{url:'https://letterboxd.com/person/film/a/2/'},story,[
    new Response('',{status:403}),new Response(item('','first')+item('2/','second')),new Response('')
  ]);
  assert.equal(r.body.source,'feed');assert.equal(r.body.review,'second');
});
test('invalid and unrelated URLs are rejected',async t=>{
  const r=await get(t,{url:'https://otherletterboxd.com/film/a/'},story,[]);
  assert.equal(r.code,400);assert.equal(r.calls.length,0);
});
test('short links stay on supported hosts',async t=>{
  const r=await get(t,{url:'https://boxd.it/xyz'},story,[Response.redirect('https://example.com/')]);
  assert.equal(r.code,400);assert.equal(r.calls.length,1);
});
test('image proxy rejects non-image content',async t=>{
  const r=await get(t,{u:'https://image.tmdb.org/t/p/w300/example.jpg'},image,[new Response('error')]);
  assert.equal(r.code,415);
});
test('list import preserves ten titles',async t=>{
  const html=Array.from({length:10},(_,i)=>'<img alt="Poster for Film '+i+'">').join('');
  const r=await get(t,{url:'https://letterboxd.com/person/list/my-films/'},story,[new Response(html)]);
  assert.equal(r.body.items.length,10);assert.equal(r.body.type,'list');
});
