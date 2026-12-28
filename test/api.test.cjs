const test = require('node:test');
const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const story = require('../api/story');
const image = require('../api/img');
const backdrops = require('../api/backdrops');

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
  const artwork=['a','b',null,'d'].map((p,i)=>Response.json({results:p?[{
    id:i+1,title:'Name '+i,release_date:'2000-01-01',poster_path:'/'+p+'.jpg'
  }]:[]}));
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

const forgeReview='https://letterboxd.com/nadnaws/film/forge-2025/';
const forgeFilm='https://letterboxd.com/film/forge-2025/';
const forgePage='<meta property="og:title" content="A ★★ diary entry for Forge (2025)">'+
  '<body class="view"><time datetime="2026-12-28"></time><span class="rated-4"></span>'+
  '<script type="application/ld+json">/* <![CDATA[ */'+
  JSON.stringify({'@type':'Review',itemReviewed:{name:'Forge',director:[{name:'Jing Ai Ng'}]}})+'/* ]]> */</script>';
const forgeEntry='<item><link>'+forgeReview+'</link><letterboxd:filmTitle>Forge</letterboxd:filmTitle>'+
  '<letterboxd:filmYear>2025</letterboxd:filmYear><tmdb:movieId>1288229</tmdb:movieId></item>';
const forgeArt=()=>[
  Response.json({id:1288229,poster_path:'/forge.jpg'}),
  Response.json({posters:[{file_path:'/alt.jpg'}],backdrops:[{file_path:'/miami.jpg',width:3840,height:2160}]}),
  Response.json({crew:[{name:'Jing Ai Ng',job:'Director'}]})
];
test('recent watches carry the verified movie ID alongside the diary entry',async t=>{
  const r=await get(t,{recent:'nadnaws'},story,[new Response('<rss>'+forgeEntry+'</rss>')]);
  assert.equal(r.body.entries[0].tmdbId,'1288229');
});
test('list and favorite artwork reject popular near matches and use the release year',async t=>{
  const results=[
    {id:9,title:'The Forge',release_date:'2025-02-01',poster_path:'/other.jpg'},
    {id:7,title:'Forge',release_date:'2014-01-01',poster_path:'/older.jpg'},
    {id:1288229,title:'Forge',release_date:'2025-03-01',poster_path:'/forge.jpg'}
  ];
  const list='<script type="application/ld+json">'+JSON.stringify({itemListElement:[
    {item:{name:'Forge',datePublished:'2025-03-01'}}]})+'</script>';
  const l=await get(t,{url:profile+'list/test/'},story,[new Response(list),Response.json({results})],true);
  assert.match(l.calls[1],/query=Forge&year=2025/);
  assert.deepEqual(l.body.posters4,['https://image.tmdb.org/t/p/w500/forge.jpg']);
  const html='<meta property="og:image" content="'+photo+'"><section id="favourite-films">'+
    '<div data-item-full-display-name="Forge (2025)" data-item-type="film"></div></section>';
  const p=await get(t,{url:profile},story,[new Response(html),Response.json({results}),
    Response.json({id:1288229,backdrops:[{file_path:'/miami.jpg',width:1920,height:1080}]})],true);
  assert.deepEqual(p.body.items,['Forge']);
  assert.match(p.calls[1],/query=Forge&year=2025/);
  assert.match(p.calls[2],/movie\/1288229\/images/);
  assert.match(p.body.posters4[0],/forge\.jpg$/);assert.match(p.body.stills[0],/miami\.jpg$/);
  for(const query of [{titles:'Forge'},{titles:'Forge',profile:'1'},{titles:'Forge (2020)',profile:'1'}]){
    const r=await get(t,query,story,[Response.json({results})],true);
    assert.deepEqual(r.body.posters,['']);assert.equal(r.calls.length,1);
  }
});
test('a TV ID cannot be used as a movie ID, even if a related film is present',async t=>{
  const html='<body data-tmdb-type="tv" data-tmdb-id="100"><div data-tmdb-type="movie" data-tmdb-id="42">';
  const r=await get(t,{url:forgeFilm},story,[new Response(html)],true);
  assert.equal(r.calls.length,1);assert.deepEqual(r.body.posters,[]);
});
test('artwork that identifies a different film is discarded',async t=>{
  const r=await get(t,{url:forgeFilm},story,[
    new Response('<body data-tmdb-type="movie" data-tmdb-id="1288229">'),
    Response.json({id:1288229}),Response.json({id:99,posters:[{file_path:'/wrong.jpg'}]}),
    Response.json({id:99,crew:[{name:'Other',job:'Director'}]})
  ],true);
  assert.equal(r.body.director,'');assert.deepEqual(r.body.posters,[]);assert.equal(r.calls.length,4);
});
test('a single title and year match with conflicting director credits is rejected',async t=>{
  const r=await get(t,{url:forgeReview},story,[
    new Response(forgePage),new Response(channel),new Response('',{status:403}),
    Response.json({results:[{id:7,title:'Forge',release_date:'2025-01-01',poster_path:'/wrong.jpg'}]}),
    Response.json({backdrops:[{file_path:'/wrong.jpg'}]}),
    Response.json({crew:[{job:'Director',name:'Someone Else'}]})
  ],true);
  assert.equal(r.body.tmdb,'Director mismatch');assert.equal(r.body.director,'Jing Ai Ng');
  assert.equal(r.body.poster,'');assert.deepEqual(r.body.backdrops,[]);
});
test('conflicting page and feed IDs do not trigger an artwork lookup',async t=>{
  const r=await get(t,{url:forgeReview},story,[
    new Response(forgePage.replace('<body','<body data-tmdb-id="99"')),
    new Response('<rss><image><url>'+photo+'</url></image>'+forgeEntry+'</rss>')
  ],true);
  assert.equal(r.body.tmdb,'Conflicting movie IDs');assert.equal(r.calls.length,2);
});
test('a complete Forge diary page uses the exact RSS movie ID for all artwork and credits',async t=>{
  const other=forgeEntry.replace('forge-2025/','forge-2025/2/').replace('1288229','99');
  const xml='<rss><channel><image><url>'+photo+'</url></image>'+other+forgeEntry+'</channel></rss>';
  const r=await get(t,{url:forgeReview},story,[new Response(forgePage),new Response(xml),...forgeArt()],true);
  assert.equal(r.body.title,'Forge');assert.equal(r.body.year,'2025');
  assert.equal(r.body.rating,2);assert.equal(r.body.date,'2026-12-28');
  assert.equal(r.body.director,'Jing Ai Ng');assert.equal(r.body.tmdbId,'1288229');
  assert.deepEqual(r.calls.slice(2).map(url=>new URL(url).pathname),
    ['/3/movie/1288229','/3/movie/1288229/images','/3/movie/1288229/credits']);
  assert.equal(r.body.poster,'https://image.tmdb.org/t/p/original/forge.jpg');
  assert.deepEqual(r.body.posters.map(x=>x.split('/').pop()),['forge.jpg','alt.jpg']);
  assert.deepEqual(r.body.backdrops,['https://image.tmdb.org/t/p/original/miami.jpg',
    ...[2,3,4].map(n=>'https://miseenscenecompany.com/assets/images/forge/still-'+n+'.jpg')]);
});
test('older rewatch resolves the canonical film ID, ignoring unrelated poster IDs',async t=>{
  const page='<body data-tmdb-id="1288229" data-tmdb-type="movie"><div data-tmdb-id="99">';
  const r=await get(t,{url:forgeReview+'2/'},story,[new Response(forgePage),new Response(channel),
    new Response(page),...forgeArt()],true);
  assert.equal(r.calls[2],forgeFilm);assert.match(r.calls[3],/movie\/1288229\?/);
  assert.equal(r.body.tmdbId,'1288229');assert.match(r.body.poster,/forge\.jpg$/);
});
test('film imports with a known ID keep Letterboxd metadata if TMDB fails',async t=>{
  const page='<meta property="og:title" content="Forge (2025)"><meta property="og:image" content="forge.jpg">'+
    '<meta name="twitter:label1" content="Directed by"><meta name="twitter:data1" content="Jing Ai Ng">'+
    '<body data-tmdb-type="movie" data-tmdb-id="1288229">';
  const r=await get(t,{url:forgeFilm},story,[new Response(page),Response.json({success:false})],true);
  assert.equal(r.calls.length,2);assert.match(r.calls[1],/movie\/1288229\?/);
  assert.equal(r.body.poster,'forge.jpg');assert.equal(r.body.director,'Jing Ai Ng');
  assert.deepEqual(r.body.backdrops,[]);
});
test('search fallback requires a unique title and year match, even below the first result',async t=>{
  const wrong={id:1,title:'The Forge',release_date:'2025-01-01'};
  const same={id:2,title:'Forge',release_date:'2024-01-01'};
  const right={id:3,title:'Forge',release_date:'2025-03-01',poster_path:'/forge.jpg'};
  for(const results of [[wrong,same],[right,{...right,id:4}],[wrong,same,right]]){
    const r=await get(t,{url:forgeFilm},story,[new Response('<meta property="og:title" content="Forge (2025)">'),
      Response.json({results}),Response.json({}),Response.json({})],true);
    if(results.length===3){
      assert.match(r.calls[2],/movie\/3\/images/);assert.match(r.body.poster,/forge\.jpg$/);
    }else{
      assert.equal(r.calls.length,2);assert.equal(r.body.poster,'');assert.deepEqual(r.body.backdrops,[]);
    }
  }
});
function movieArt(t,images) {
  return get(t,{url:'https://letterboxd.com/film/past-lives/'},story,[
    new Response('<meta property="og:title" content="Past Lives (2023)">'),
    Response.json({results:[{id:42,title:'Past Lives',release_date:'2023-06-02',poster_path:'/main.jpg'}]}),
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
  assert.deepEqual(r.body.portraits,[base+'main.jpg',base+'clean.jpg',base+'small.jpg']);
  assert.deepEqual(r.body.backdrops,[base+'main.jpg',base+'clean.jpg',base+'wide.jpg',base+'small.jpg']);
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

function enableFanart(t){
  const key=process.env.FANART_API_KEY;
  process.env.FANART_API_KEY='test-key';
  t.after(()=>{
    if(key===undefined)delete process.env.FANART_API_KEY;
    else process.env.FANART_API_KEY=key;
  });
}
test('additional sources are requested only on sparse, matched film imports',async t=>{
  enableFanart(t);
  const backdrops=Array.from({length:5},(_,i)=>({file_path:'/'+i+'.jpg',width:3840,height:2160}));
  const many=await movieArt(t,{backdrops});
  assert.equal(many.body.moreArtwork,undefined);
  const few=await movieArt(t,{backdrops:backdrops.slice(0,4)});
  assert.equal(few.body.moreArtwork,'42');
  assert.equal(few.calls.length,4);
  const mismatch=await movieArt(t,{id:43,backdrops:[]});
  assert.equal(mismatch.body.moreArtwork,undefined);
  assert.deepEqual(mismatch.body.backdrops,[]);
});
test('a small textless portrait does not replace a native Story crop and missing languages are ignored',async t=>{
  const more=Array.from({length:12},(_,i)=>({file_path:'/alt'+i+'.jpg',iso_639_1:null,width:900,height:1350}));
  const r=await movieArt(t,{posters:[...more,{file_path:'/unknown.jpg',width:2000,height:3000}],
    backdrops:[{file_path:'/4k.jpg',width:3840,height:2160}]});
  assert.equal(r.body.portraits.length,12);
  assert.match(r.body.backdrops[0],/original\/4k.jpg$/);
  assert(!r.body.backdrops.some(x=>x.endsWith('/unknown.jpg')));
  assert(!r.calls[2].includes('language='));
});
test('Fanart checks both film IDs, category, textless language, origin and duplicates',async t=>{
  enableFanart(t);
  const id='1288229',root='https://assets.fanart.tv/fanart/movies/'+id+'/';
  const poster=root+'movieposter/background.jpg',wide=root+'moviebackground/still.jpg';
  const data={tmdb_id:id,movieposter:[{url:poster,lang:'00'},{url:poster,lang:'00'},
    {url:root+'movieposter/title.jpg',lang:'en'},{url:root+'movieposter/unknown.jpg'}],
    moviebackground:[{url:wide.replace('https:','http:')},{url:wide.replace(id,'1')},{url:poster},
      {url:wide.replace('assets.fanart.tv','other.example')},{url:wide+'?size=thumb'}]};
  const r=await get(t,{id},backdrops,[Response.json(data)]);
  assert.equal(r.code,200);assert.equal(r.body.id,id);
  assert.deepEqual(r.body.images,[{src:poster,portrait:true},{src:wide,portrait:false}]);
  assert.equal(new URL(r.calls[0]).pathname,'/v3/movies/'+id);
  assert(!JSON.stringify(r.body).includes('test-key'));
  const conflict=await get(t,{id},backdrops,[Response.json({...data,tmdb_id:1})]);
  assert.deepEqual(conflict.body.images,[]);
  const failed=await get(t,{id},backdrops,[new Response('',{status:503})]);
  assert.equal(failed.code,502);assert.deepEqual(failed.body.images,[]);
  const invalid=await get(t,{id:'../x'},backdrops,[]);
  assert.equal(invalid.code,400);assert.equal(invalid.calls.length,0);
});
test('only listed stills and Fanart movie images can stream through the new proxy paths',async t=>{
  const still='https://miseenscenecompany.com/assets/images/forge/still-2.jpg';
  const asset='https://assets.fanart.tv/fanart/movies/1288229/moviebackground/still.jpg';
  const bytes=Buffer.from('untouched original');
  for(const u of [still,asset,asset.replace('/fanart/','/preview/')]){
    const r=await get(t,{u},image,[new Response(bytes,{headers:{'Content-Type':'image/jpeg'}})]);
    assert.equal(r.code,200);assert.deepEqual(Buffer.concat(r.chunks),bytes);
  }
  for(const u of [still.replace('2.jpg','1.jpg'),still+'?x=1',asset.replace('moviebackground','other'),asset.replace('https:','http:')]){
    const r=await get(t,{u},image,[]);assert.equal(r.code,400);assert.equal(r.calls.length,0);
  }
  const redirected=await get(t,{u:still},image,[Response.redirect('https://other.example/still.jpg')]);
  assert.equal(redirected.code,400);assert.deepEqual(redirected.calls,[still]);
});
