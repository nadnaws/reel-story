const test = require('node:test');
const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const story = require('../api/story');
const image = require('../api/img');

async function get(t, query, handler, replies, withArt=false) {
  const original = global.fetch, key = process.env.TMDB_KEY;
  t.after(() => {
    global.fetch = original;
    if (key === undefined) delete process.env.TMDB_KEY;
    else process.env.TMDB_KEY = key;
  });
  delete process.env.TMDB_KEY;
  if(withArt)process.env.TMDB_KEY='test';
  const calls = [];
  global.fetch = async (url) => {
    calls.push(String(url));
    const reply = replies.shift();
    if (!reply) throw Error('Unexpected request');
    return reply;
  };
  const res = new Writable({write(chunk,encoding,done){this.chunks.push(chunk);done()}});
  Object.assign(res,{calls,chunks:[],headers:{},status(code){this.code=code;return this},
    setHeader(name,value){this.headers[name]=value},json(body){this.body=body}});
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

test('collection keeps order, selects four covers, and passes the year to artwork search',async t=>{
  const names=Array.from({length:12},(_,i)=>'Name '+i+' (2000)');
  const html='<meta property="og:title" content="At night, a list of films by Person"><ol class="poster-list">'+
    names.map(n=>'<li><div data-item-name="Film" data-item-full-display-name="'+n+'" data-item-type="film"></div></li>').join('')+
    '</ol><img alt="Poster for Other">';
  const artwork=['a','b',null,'d'].map(p=>Response.json({results:p?[{poster_path:'/'+p+'.jpg'}]:[]}));
  const r=await get(t,{url:'https://letterboxd.com/person/list/at-night/'},story,[new Response(html),...artwork],true);
  assert.equal(r.body.title,'At night');assert.equal(r.body.hasMore,true);
  assert.deepEqual(r.body.items,names.slice(0,10));assert.equal(r.calls.length,5);
  assert.match(r.calls[1],/query=Name%200&year=2000/);
  assert.deepEqual(r.body.posters4.map(p=>p.split('/').pop()),['a.jpg','b.jpg','','d.jpg']);
});
test('structured list metadata takes precedence over recommendations',async t=>{
  const html='<img alt="Poster for Unrelated"><script type="application/ld+json">'+
    JSON.stringify({'@type':'ItemList',itemListElement:[{item:{name:'Past Lives'}},{item:{name:'Before Sunrise'}}]})+'</script>';
  const r=await get(t,{url:'https://letterboxd.com/person/list/at-night/'},story,[new Response(html)]);
  assert.deepEqual(r.body.items,['Past Lives','Before Sunrise']);assert.equal(r.body.hasMore,false);
});

test('recent watches keep distinct rewatches, sort by watch date and exclude unrelated entries',async t=>{
  const first='https://letterboxd.com/ana/film/portrait/',second=first+'2/';
  const watch=(url,date)=>`<item><link>${url}</link>
    <letterboxd:filmTitle><![CDATA[Portrait &amp; Light]]></letterboxd:filmTitle>
    <letterboxd:filmYear>2019</letterboxd:filmYear><letterboxd:watchedDate>${date}</letterboxd:watchedDate>
    <letterboxd:memberRating>4.5</letterboxd:memberRating><letterboxd:memberLike>Yes</letterboxd:memberLike>
    <description><![CDATA[<p><img src="https://a.ltrbxd.com/poster.jpg"/></p><p>Beautiful.</p><p>Again!</p>]]></description></item>`;
  const xml='<rss>'+watch(first,'2026-05-04')+watch(second,'2026-06-03')+watch(first,'2026-05-04')+
    watch('https://letterboxd.com/ana/list/list/','')+watch('https://letterboxd.com/other/film/d/','')+'</rss>';
  const r=await get(t,{recent:'Ana'},story,[new Response(xml)]);
  assert.equal(r.code,200);assert.deepEqual(r.calls,['https://letterboxd.com/Ana/rss/']);
  assert.deepEqual(r.body.entries.map(e=>e.url),[second,first]);
  assert.deepEqual(r.body.entries[0],{url:second,title:'Portrait & Light',year:'2019',date:'2026-06-03',
    rating:4.5,liked:true,poster:'https://a.ltrbxd.com/poster.jpg',review:'Beautiful.\n\nAgain!'});
});
test('recent watches reject invalid usernames before fetching',async t=>{
  const r=await get(t,{recent:'a/b'},story,[]);
  assert.equal(r.code,400);assert.equal(r.calls.length,0);
});
test('a public account can have an empty diary',async t=>{
  const r=await get(t,{recent:'ana'},story,[new Response('<rss><channel></channel></rss>')]);
  assert.deepEqual(r.body,{user:'ana',entries:[],watches:[]});
});
test('unknown usernames are not saved as empty accounts',async t=>{
  const missing=await get(t,{recent:'ana'},story,[new Response('',{status:404})]);
  assert.equal(missing.code,404);
});
test('unavailable feeds are not saved as empty accounts',async t=>{
  const invalid=await get(t,{recent:'ana'},story,[new Response('<html>Try later</html>')]);
  assert.equal(invalid.code,502);
});
test('only four most recent entries are sent to the picker',async t=>{
  const feed=Array.from({length:7},(_,i)=>`<item><link>https://letterboxd.com/ana/film/test-${i}/</link><letterboxd:filmTitle>Film ${i}</letterboxd:filmTitle><letterboxd:watchedDate>2026-04-0${i+1}</letterboxd:watchedDate></item>`).join('');
  const r=await get(t,{recent:'ana'},story,[new Response(feed)]);
  assert.deepEqual(r.body.entries.map(e=>e.title),['Film 6','Film 5','Film 4','Film 3']);
});

const profile='https://letterboxd.com/ana/';
const photo='https://a.ltrbxd.com/resized/avatar/upload/1/2/ana-0-220-0-220-crop.jpg';
const channel='<rss><channel><image><url><![CDATA['+photo+']]></url></image><item>'+
  '<link>'+profile+'film/test/</link><letterboxd:filmTitle>Test</letterboxd:filmTitle>'+
  '<description><![CDATA[<p><img src="https://a.ltrbxd.com/film.jpg"></p>]]></description></item></channel></rss>';
test('Editorial uses the profile owner photo even when another avatar appears first',async t=>{
  const html='<img src="'+photo.replace('ana-','other-')+'"><meta property="og:image" content="'+photo.replace('https:','')+'?v=4&amp;crop=1"><img alt="Poster for Past Lives">';
  const r=await get(t,{url:profile},story,[new Response(html)]);
  assert.equal(r.body.avatar,photo+'?v=4&crop=1');
  assert.deepEqual(r.body.items,['Past Lives']);assert.equal(r.calls.length,1);
});
test('a blocked profile can recover the member photo and recently watched films together',async t=>{
  const r=await get(t,{url:profile},story,[new Response('',{status:403}),new Response(channel)]);
  assert.equal(r.body.avatar,photo);assert.deepEqual(r.body.posters4,['https://a.ltrbxd.com/film.jpg']);
  assert.equal(r.calls.length,2);
});
test('missing profile photo uses channel image without replacing favorites',async t=>{
  const r=await get(t,{url:profile},story,[new Response('<img alt="Poster for Moonlight">'),new Response(channel)]);
  assert.equal(r.body.avatar,photo);assert.deepEqual(r.body.items,['Moonlight']);
});
test('recent watch carries the profile picture into the editor',async t=>{
  const r=await get(t,{recent:'ana'},story,[new Response(channel)]);
  assert.equal(r.body.entries[0].avatar,photo);
});
test('username lookup handles escaped avatar URLs',async t=>{
  const r=await get(t,{avatar:'ana'},story,[new Response('<div class="profile-avatar"><img data-src="'+photo.replaceAll('/','\\/')+'"></div>')]);
  assert.equal(r.body.avatar,photo);assert.deepEqual(r.calls,[profile]);
});
test('an invalid profile handle cannot start an image lookup',async t=>{
  const r=await get(t,{avatar:'../test'},story,[]);
  assert.equal(r.code,400);assert.equal(r.calls.length,0);
});
test('an avatar can redirect to a resized image on a Letterboxd CDN',async t=>{
  const full=photo.replace('a.ltrbxd.com','a-1.ltrbxd.com');
  const r=await get(t,{u:photo},image,[Response.redirect(full),new Response('image',{headers:{'Content-Type':'image/jpeg'}})]);
  assert.deepEqual(r.calls,[photo,full]);assert.equal(r.code,200);
  assert.equal(Buffer.concat(r.chunks).toString(),'image');
});
test('the image proxy rechecks a redirected avatar host',async t=>{
  const r=await get(t,{u:photo},image,[Response.redirect('https://example.org/photo')]);
  assert.equal(r.code,400);assert.deepEqual(r.calls,[photo]);
});
test('a broken stored avatar can recover through the diary channel',async t=>{
  const r=await get(t,{avatar:'ana',retry:'1'},story,[new Response(channel)]);
  assert.deepEqual(r.calls,[profile+'rss/']);assert.equal(r.body.avatar,photo);
});

function movieArt(t,images) {
  return get(t,{url:'https://letterboxd.com/film/past-lives/'},story,[
    new Response('<meta property="og:title" content="Past Lives (2023)">'),
    Response.json({results:[{id:42,poster_path:'/main.jpg'}]}),
    Response.json(images),Response.json({crew:[]})
  ],true);
}
test('portrait backdrops use the sharpest language-neutral art independently of the poster',async t=>{
  const portrait={width:1600,height:2400,iso_639_1:null};
  const r=await movieArt(t,{posters:[
    {...portrait,file_path:'/main.jpg'},
    {...portrait,file_path:'/titles.jpg',iso_639_1:'en'},
    {...portrait,file_path:'/small.jpg',width:600,height:900},
    {...portrait,file_path:'/clean.jpg'},
    {...portrait,file_path:'/clean.jpg'}],
    backdrops:[{file_path:'/wide.jpg',width:3840,height:2160}]});
  assert.equal(r.code,200);
  const base='https://image.tmdb.org/t/p/original/';
  assert.equal(r.body.poster,base+'main.jpg');
  assert.deepEqual(r.body.portraits,[base+'clean.jpg',base+'small.jpg']);
  assert.deepEqual(r.body.backdrops,[...r.body.portraits,base+'wide.jpg']);
  assert(r.body.posters.includes(base+'titles.jpg'));
  assert.equal(r.calls.length,4);
});
test('landscape-only films prefer large originals and retain other stills',async t=>{
  const r=await movieArt(t,{posters:[{file_path:'/p.jpg',iso_639_1:'ta',width:1080,height:1620}],
    backdrops:[{file_path:'/720.jpg',width:1280,height:720},{file_path:'/4k.jpg',width:3840,height:2160}]});
  assert.deepEqual(r.body.portraits,[]);
  assert.deepEqual(r.body.backdrops.map(x=>x.split('/p/')[1]),['original/4k.jpg','original/720.jpg']);
});

test('large artwork streams to the browser without buffering the full response',async t=>{
  const first=Buffer.alloc(3*1024*1024,42),last=Buffer.alloc(2*1024*1024,21);
  const src=new Response(new ReadableStream({
    start(controller){controller.enqueue(first);controller.enqueue(last);controller.close()}
  }),{headers:{'Content-Type':'image/jpeg'}});
  src.arrayBuffer=()=>{throw Error('Unexpected buffering')};
  const r=await get(t,{u:'https://image.tmdb.org/t/p/original/large.jpg'},image,[src]);
  assert.equal(r.code,200);assert.equal(r.headers['Content-Type'],'image/jpeg');
  assert(r.writableFinished);assert(r.chunks.length>=2);
  assert.deepEqual(Buffer.concat(r.chunks),Buffer.concat([first,last]));
});
test('sharp originals outrank smaller images even when both fill an unzoomed story',async t=>{
  const r=await movieArt(t,{
    posters:[{file_path:'/portrait.jpg',width:1280,height:1920,iso_639_1:null},
      {file_path:'/large.jpg',width:2000,height:3000,iso_639_1:null}],
    backdrops:[{file_path:'/wide.jpg',width:3456,height:1944},{file_path:'/4k.jpg',width:3840,height:2160}]
  });
  assert.deepEqual(r.body.backdrops.map(x=>x.split('/').pop()),['large.jpg','portrait.jpg','4k.jpg','wide.jpg']);
});
test('recaps include dated repeat watches outside the latest four without review bodies',async t=>{
  const items=Array.from({length:6},(_,i)=>'<item><link>'+profile+'film/test/'+(i+1)+'/</link>'+
    '<letterboxd:watchedDate>2026-12-0'+(i+1)+'</letterboxd:watchedDate><letterboxd:rewatch>'+(i?'Yes':'No')+
    '</letterboxd:rewatch><letterboxd:filmTitle>Test</letterboxd:filmTitle><description>Long review</description></item>');
  const r=await get(t,{recent:'ana'},story,[new Response('<rss>'+items.join('')+'</rss>')]);
  assert.equal(r.body.entries.length,4);assert.equal(r.body.entries[0].rewatch,true);
  assert.equal(r.body.watches.length,6);assert.equal(r.body.watches.filter(e=>e.rewatch).length,5);
  assert.equal(r.body.watches[0].date,'2026-12-06');
  assert(r.body.watches.every(e=>!('review' in e)));
});
test('rewatches use diary metadata and ignore the inactive edit form',async t=>{
  const html='<title>Test rewatched by ana</title><span class="rated-6"></span><time datetime="2026-12-04"></time><input name="rewatch"/>';
  const r=await get(t,{url:profile+'film/test/'},story,[new Response(html),new Response('')]);
  assert.equal(r.body.rewatch,true);
  const fresh=await get(t,{url:profile+'film/test/'},story,[new Response(html.replace('rewatched','watched')),new Response('')]);
  assert.equal(fresh.body.rewatch,false);
});
test('profile artwork pairs the feed poster with the best wide still by TMDB id',async t=>{
  const feed=channel.replace('<description>','<tmdb:movieId>42</tmdb:movieId><description>');
  const images={backdrops:[{width:900,height:1600,file_path:'/portrait.jpg'},{width:1920,height:1080,file_path:'/a.jpg'},{width:3840,height:2160,file_path:'/b.jpg'}]};
  const r=await get(t,{url:profile},story,[new Response('',{status:403}),new Response(feed),Response.json(images)],true);
  assert.match(r.calls[2],/movie\/42\/images/);
  assert.equal(r.body.stills[0],'https://image.tmdb.org/t/p/w1280/b.jpg');
  assert.equal(r.body.posters4[0],'https://a.ltrbxd.com/film.jpg');
  assert.equal(r.body.avatar,photo);
});
