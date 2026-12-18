// GET /api/story?url=<letterboxd link>  ->  JSON used by the studio page
const UA = 'Mozilla/5.0 (compatible; ReelStory/1.0)';
const dec = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Math.min(0x10ffff,parseInt(h, 16))))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Math.min(0x10ffff,+d)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const meta = (h, k) => {
  const m = h.match(new RegExp('<meta[^>]+(?:property|name)="' + k + '"[^>]*content="([^"]*)"', 'i')) ||
            h.match(new RegExp('<meta[^>]+content="([^"]*)"[^>]+(?:property|name)="' + k + '"', 'i'));
  return m ? dec(m[1]).trim() : '';
};
const nice = s => s.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const strip = h => dec(h.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, '')).trim();

function parse(u) {
  let link;
  try { link = new URL(u); } catch { return null; }
  if (!['https:', 'http:'].includes(link.protocol) || !['letterboxd.com','www.letterboxd.com'].includes(link.hostname) || link.port || link.username || link.password) return null;
  const p = link.pathname.split('/').filter(Boolean), B = 'https://letterboxd.com/';
  if (p[1] === 'film' && p[2]) return { type: 'review', user: p[0], slug: p[2], url: B + p.join('/') + '/' };
  if (p[0] === 'film' && p[1]) return { type: 'film', slug: p[1], url: B + 'film/' + p[1] + '/' };
  if (p[1] === 'list' && p[2]) return { type: 'list', user: p[0], slug: p[2], url: B + p.join('/') + '/' };
  if (p.length === 1 && !['film', 'films', 'lists', 'members', 'journal', 'search', 's'].includes(p[0])) return { type: 'profile', user: p[0], url: B + p[0] + '/' };
  return null;
}
async function page(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(5500), headers: { 'user-agent': UA, 'accept-language': 'en' } });
  if (!r.ok) throw new Error('Letterboxd returned ' + r.status);
  return r.text();
}
function ratingOf(h, t) {
  let m = h.match(/rated-(\d{1,2})\b/);
  if (m && +m[1] >= 1 && +m[1] <= 10) return +m[1] / 2;
  const s = (meta(h, 'twitter:data2') + ' ' + t).match(/(★{1,5})(½?)|(½)/);
  return s ? (s[1] ? s[1].length : 0) + ((s[2] || s[3]) ? 0.5 : 0) : 0;
}
function dateOf(h) {
  let m = h.match(/\/diary\/for\/(\d{4})\/(\d{2})\/(\d{2})\//);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = h.match(/<time[^>]*datetime="(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}
function reviewOf(h) {
  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim());
      const b = j.reviewBody || (j.review && j.review.reviewBody);
      if (b) return strip(b);
    } catch (e) {}
  }
  const m = h.match(/js-review-body[^>]*>([\s\S]*?)<\/div>/i);
  if (m && strip(m[1])) return strip(m[1]);
  return meta(h, 'og:description');
}
function names(h, n) {
  const out = [], re = /data-film-name="([^"]+)"|alt="Poster for ([^"]+)"/g; let m;
  while ((m = re.exec(h)) && out.length < n) { const v = dec(m[1] || m[2]); if (!out.includes(v)) out.push(v); }
  return out;
}
// Prefer the ordered list itself to avoid pulling films from the page sidebar.
function listFilmTitles(html){
  for(const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try{
      const data=JSON.parse(m[1].replace(/\/\*[\s\S]*?\*\//g,''));
      const list=[data,...(data['@graph']||[])].find(x=>Array.isArray(x.itemListElement));
      const titles=list?.itemListElement.map(x=>x.item?.name||x.name).filter(x=>typeof x==='string'&&x.trim());
      if(titles?.length)return titles.slice(0,11).map(x=>dec(x.trim()));
    }catch{}
  }
  const content=html.match(/<(ol|ul)\b[^>]*class="[^"]*(?:poster-list|film-list|js-list-entries)[^"]*"[^>]*>([\s\S]*?)<\/\1>/i)?.[2]||html;
  const titles=[];
  for(const match of content.matchAll(/<[^>]+(?:data-film-name|data-item-name|data-item-full-display-name|alt="Poster for )[^>]*>/gi)){
    const tag=match[0];
    if(/data-item-type="/.test(tag)&&!/data-item-type="film"/i.test(tag))continue;
    const name=tag.match(/data-item-full-display-name="([^"]+)"/i)?.[1]||
      tag.match(/(?:data-film-name|data-item-name)="([^"]+)"/i)?.[1]||
      tag.match(/alt="Poster for ([^"]+)"/i)?.[1];
    if(!name)continue;
    const title=dec(name).trim();
    if(!title||titles.at(-1)===title||titles.at(-1)===title.replace(/\s+\(\d{4}\)$/,''))continue;
    if(tag.includes('alt="Poster for ')&&titles.at(-1)?.replace(/\s+\(\d{4}\)$/,'')===title)continue;
    titles.push(title);
    if(titles.length===11)break;
  }
  return titles;
}
const LANGS = 'en,null,hi,ta,te,ml,kn,bn,mr,pa,ur,ko,ja,zh,fr,es,de,it,pt,ru,tr,ar,th,id,pl,nl,sv,da,no,fi,el,he,fa,vi,cs,hu,ro,uk';
async function tmdb(title, year, id, profile=false) {
  const k = process.env.TMDB_KEY;
  if (!k) return { status: 'TMDB_KEY is not set' };
  if (!title && !id) return { status: 'no title' };
  const j = async p => (await fetch('https://api.themoviedb.org/3' + p + (p.includes('?') ? '&' : '?') + 'api_key=' + encodeURIComponent(k), {signal: AbortSignal.timeout(4000)})).json();
  let f = null, s = {};
  if (id && profile) f={id};
  else if (id) { const d = await j('/movie/' + id); if (d && d.id) f = d; }
  if (!f) {
    const q = '/search/movie?query=' + encodeURIComponent(title);
    s = await j(q + (year ? '&year=' + year : ''));
    f = s.results && s.results[0];
    if (!f && year) { s = await j(q); f = s.results && s.results[0]; }
  }
  if (!f) return { status: s.status_message || 'no match for "' + title + '"' };
  const [im, cr] = await Promise.all([
    j('/movie/' + f.id + '/images?include_image_language=' + LANGS).catch(() => ({})),
    profile ? {} : j('/movie/' + f.id + '/credits').catch(() => ({}))
  ]);
  const B = 'https://image.tmdb.org/t/p/';
  const director = (cr.crew || []).filter(x => x.job === 'Director').map(x => x.name).slice(0, 2).join(', ');
  const url=path=>B+'original'+path;
  const photos=(im.posters||[]).filter(x=>x.file_path);
  const stills=(im.backdrops||[]).filter(x=>x.file_path);
  const posters=[...new Set([f.poster_path,...photos.map(x=>x.file_path)].filter(Boolean))].slice(0,200).map(url);
  // Compare the usable height after a 9:16 crop. Keep resolution headroom
  // for zooming, with 4K preferred over HD within each orientation.
  const pixels=x=>Math.min(x.height||0,(x.width||0)*16/9);
  const ranked=(images,limit)=>[...new Set(images.sort((a,b)=>pixels(b)-pixels(a))
    .map(x=>url(x.file_path)))].slice(0,limit);
  const vertical=x=>x.width>0&&x.height>x.width;
  const portraits=ranked([...stills.filter(vertical),...photos.filter(x=>
    vertical(x)&&x.iso_639_1===null&&url(x.file_path)!==posters[0])],8);
  const wide=ranked(stills.filter(x=>!vertical(x)&&!portraits.includes(url(x.file_path))),30);
  if(profile)return {poster:posters[0]||'',still:wide[0]?.replace('/original/','/w1280/')||''};
  return {status:'ok',director,year:(f.release_date||'').slice(0,4),poster:posters[0],
    posters,portraits,backdrops:[...portraits,...wide]};
}

const tag = (x, t) => { const m = x.match(new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>', 'i')); return m ? m[1].trim() : ''; };
const cdata = x => dec(x.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1'));
async function feed(user) {
  const r = await fetch('https://letterboxd.com/' + encodeURIComponent(user) + '/rss/', { signal: AbortSignal.timeout(4500), headers: { 'user-agent': UA, accept: 'application/rss+xml,text/xml,*/*' } });
  if (!r.ok) throw Object.assign(new Error('feed returned ' + r.status), {status:r.status});
  const xml = await r.text();
  if (!/<(?:rss|item)\b/i.test(xml)) throw new Error('Invalid feed');
  const field = (x, name) => cdata(tag(x, name)).trim();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
    const x = m[1], d = cdata(tag(x, 'description'));
    const text = strip(d.replace(/<p>\s*<img[^>]*>\s*<\/p>/i, ''));
    return {
      link: field(x, 'link'), title: field(x, 'letterboxd:filmTitle'), year: field(x, 'letterboxd:filmYear'),
      rating: Math.max(0,Math.min(5,+field(x, 'letterboxd:memberRating') || 0)), liked: /yes/i.test(field(x, 'letterboxd:memberLike')),
      rewatch: /^yes$/i.test(field(x,'letterboxd:rewatch')),
      date: field(x, 'letterboxd:watchedDate'), tmdb: field(x, 'tmdb:movieId'),
      img: (d.match(/<img[^>]+src="([^"]+)"/) || [])[1] || '', review: /^Watched on [^\n]+$/i.test(text) ? '' : text
    };
  }).filter(e => e.title);
  // Only the channel image belongs to the member. Item images are film posters.
  const channel = xml.split(/<item\b/i,1)[0];
  const avatar = avatarFrom(cdata(tag(tag(channel,'image'),'url')));
  return {items,avatar};
}
async function recentWatches(user, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (typeof user !== 'string' || !/^[a-z0-9_]{1,40}$/i.test(user)) {
    return res.status(400).json({error:'Enter a Letterboxd username.'});
  }
  let items,avatar;
  try { ({items,avatar} = await feed(user)); }
  catch (err) {
    if (err.status === 404) return res.status(404).json({error:'Username not found. Check the spelling and try again.'});
    return res.status(502).json({error:'Could not load this public diary. Try again or paste a review link in the editor.'});
  }
  const seen = new Set(), entries = [];
  for (const item of items) {
    const link = parse(item.link);
    // Keep individual diary URLs so separate watches of the same film survive.
    if (link?.type !== 'review' || link.user.toLowerCase() !== user.toLowerCase() || seen.has(link.url)) continue;
    seen.add(link.url);
    entries.push({
      url:link.url, title:item.title, year:item.year, date:item.date, review:item.review,
      rating:item.rating, liked:item.liked, ...(item.rewatch ? {rewatch:true} : {}), poster:item.img, ...(avatar ? {avatar} : {})
    });
  }
  entries.sort((a,b)=>b.date.localeCompare(a.date));
  // Keep the picker at four. Recaps need the other dates, not their review text.
  const watches=entries.filter(e=>/^\d{4}-\d\d-\d\d$/.test(e.date))
    .map(({title,year,date,rating,liked,rewatch,poster})=>({title,year,date,rating,liked,rewatch,poster}));
  return res.status(200).json({user,entries:entries.slice(0,4),watches});
}
async function expand(u) {
  const signal = AbortSignal.timeout(4500);
  for (let i=0; i<5; i++) {
    try {
      const link = new URL(u);
      if (!['boxd.it', 'letterboxd.com', 'www.letterboxd.com'].includes(link.hostname) ||
          !['https:', 'http:'].includes(link.protocol) || link.username || link.password || link.port) return '';
      if (link.hostname !== 'boxd.it' && !link.pathname.startsWith('/s/')) return link.href;
      link.protocol = 'https:';
      const r = await fetch(link, { signal, redirect: 'manual', headers: { 'user-agent': UA } });
      const loc = r.headers.get('location');
      if (!loc) return '';
      u = new URL(loc, link).href;
    } catch { return ''; }
  }
  return '';
}
async function profileArt(titles,entries=[]){
  return Promise.all(titles.map(async (title,i)=>{
    const entry=entries[i];
    const id=/^\d+$/.test(entry?.tmdb)?entry.tmdb:'';
    const year=entry?.year||title.match(/\((\d{4})\)$/)?.[1]||'';
    try{return await tmdb(title.replace(/\s+\(\d{4}\)$/,''),year,id,true)}
    catch{return {}}
  }));
}
async function posterFor(t) {
  const k = process.env.TMDB_KEY; if (!k || !t) return '';
  try {
    const year = t.match(/\s+\(((?:18|19|20)\d{2})\)\s*$/);
    const query = encodeURIComponent(year ? t.slice(0,year.index) : t) + (year ? '&year=' + year[1] : '');
    const r = await (await fetch('https://api.themoviedb.org/3/search/movie?query=' + query + '&api_key=' + encodeURIComponent(k), {signal: AbortSignal.timeout(5000)})).json();
    const f = r.results && r.results[0];
    return f && f.poster_path ? 'https://image.tmdb.org/t/p/w500' + f.poster_path : '';
  } catch (e) { return ''; }
}
function statsOf(h) {
  const o = {};
  for (const m of h.matchAll(/<span class="value">\s*([\d,]+)\s*<\/span>\s*<span class="definition">\s*([^<]+?)\s*<\/span>/g)) o[m[2].toLowerCase().replace(/\s+/g, '')] = m[1];
  return o;
}
function avatarFrom(value) {
  // Letterboxd embeds both protocol-relative URLs and JSON-escaped paths.
  const text = value.replace(/\\\//g,'/').replace(/\\u0026/gi,'&');
  const match = text.match(/\/\/([a-z0-9-]+\.ltrbxd\.com\/(?:resized\/)?avatar\/[^"'\s)<>,\\]+)/i);
  return match ? 'https://' + dec(match[1]) : '';
}
function profileAvatar(html) {
  // Prefer the profile owner's metadata to smaller activity and follower icons.
  for (const name of ['og:image','twitter:image','twitter:image:src']) {
    const picture = avatarFrom(meta(html,name));
    if (picture) return picture;
  }
  const header = html.match(/class=["'][^"']*\bprofile-avatar\b[^"']*["'][^>]*>[\s\S]{0,2400}?<img\b[^>]*>/i);
  if (header) {
    const avatar = avatarFrom(header[0]);
    if (avatar) return avatar;
  }
  return avatarFrom(html.split(/<section[^>]*\b(?:recent-activity|following|friends)\b/i,1)[0]);
}
async function avatarOf(user) {
  try {
    return profileAvatar(await page('https://letterboxd.com/' + encodeURIComponent(user) + '/'));
  } catch { return ''; }
}

module.exports = async (req, res) => {
  try {
    if (req.query.avatar !== undefined) {
      const user = req.query.avatar;
      if (typeof user !== 'string' || !/^[a-z0-9_]{1,40}$/i.test(user)) return res.status(400).json({error:'Invalid username'});
      // A previously saved CDN link may have expired. Try the feed first on retry.
      const channelPhoto = () => feed(user).then(d=>d.avatar).catch(()=>'');
      const avatar = req.query.retry === '1'
        ? await channelPhoto() || await avatarOf(user)
        : await avatarOf(user) || await channelPhoto();
      res.setHeader('Cache-Control',avatar?'s-maxage=300':'no-store');
      return res.status(200).json({avatar});
    }
    if (req.query.recent !== undefined) return await recentWatches(req.query.recent, res);
    if (req.query.titles) {
      const t = String(req.query.titles).split('|').slice(0, 4);
      if(req.query.profile==='1'){
        const art=await profileArt(t);
        return res.status(200).json({posters:art.map(a=>a.poster||''),stills:art.map(a=>a.still||'')});
      }
      return res.status(200).json({ posters: await Promise.all(t.map(posterFor)) });
    }
    let u = String(req.query.url || '').trim();
    const short = /^https?:\/\/(?:boxd\.it\/|(?:www\.)?letterboxd\.com\/s\/)/i.test(u);
    if (short) u = await expand(u);
    const p = parse(u);
    if (!p) return res.status(400).json({ error: short ? 'I couldn’t open that short link. Open it in your browser and paste the full letterboxd.com address instead' : 'That is not a Letterboxd link' });
    let h = '', blocked = '';
    try { h = await page(p.url); }
    catch (e) { blocked = e.message; }
    const ot = meta(h, 'og:title');
    const out = { type: p.type, user: p.user || '', title: '', year: '', rating: 0, review: '', items: [], poster: '', backdrops: [] };
    if (p.type === 'film' || p.type === 'review') {
      const clean = t => t.replace(/^.*?\b(?:review|diary entry|log|rating)\s+(?:of|for)\s+/i, '').replace(/\s*\((\d{4})\)\s*$/, '').trim();
      let title = clean(ot);
      if (!title || /[★½]/.test(title)) title = nice(p.slug.replace(/-\d{4}$/, ''));
      out.title = title;
      out.year = (ot.match(/\((\d{4})\)\s*$/) || [])[1] || (p.slug.match(/-(\d{4})$/) || [])[1] || '';
      if (p.type === 'review') { out.rating = ratingOf(h, ot); out.review = reviewOf(h);
        out.date = dateOf(h);
        out.rewatch = /<title\b[^>]*>[^<]*\brewatched by\b|<small class="context">\s*Rewatched by\b/i.test(h);
        out.liked = /\bicon-liked\b/.test(h); }
      if (p.type === 'review' && (blocked || !out.date || (!out.rating && !out.review))) {
        try {
          const diary = await feed(p.user);
          out.avatar = diary.avatar;
          const it = diary.items.find(e => parse(e.link)?.url === p.url);
          if (it) {
            out.title = it.title; out.year = it.year || out.year; out.rating = it.rating || out.rating; out.liked = it.liked || out.liked;
            out.rewatch = it.rewatch || out.rewatch;
            out.review = it.review || out.review; out.date = it.date || out.date; out.tmdbId = it.tmdb; out.feedImg = it.img; out.source = 'feed';
          }
        } catch (e) {}
      }
      const [t, av] = await Promise.all([tmdb(out.title, out.year, out.tmdbId).catch(() => ({status:'Artwork unavailable'})), p.user ? (out.avatar || avatarFrom(h) || avatarOf(p.user)) : '']);
      out.year = out.year || t.year || '';
      out.poster = t.poster || out.feedImg || meta(h, 'og:image'); out.backdrops = t.backdrops || []; out.portraits = t.portraits || []; out.posters = t.posters || []; out.tmdb = t.status; out.avatar = av;
      out.director = t.director || (/direct/i.test(meta(h, 'twitter:label1')) ? meta(h, 'twitter:data1') : '');
    } else if (p.type === 'list') {
      out.title = ot.replace(/^\u200e/,'').replace(/,? a list of films by .+$/i,'').trim() || nice(p.slug);
      const titles = listFilmTitles(h);
      out.items = titles.slice(0,10);
      out.hasMore = titles.length > 10;
      out.posters4 = await Promise.all(out.items.slice(0,4).map(posterFor));
    } else {
      const nm = (ot.match(/^(.*?)[’']s\s+profile/i) || [])[1];
      out.title = nm || '@' + p.user; out.items = names(h, 4);
      out.avatar = profileAvatar(h);
      out.stats = statsOf(h);
      const diary=!out.avatar||!out.items.length?await feed(p.user).catch(()=>null):null;
      let picks=[];
      if (!out.avatar && diary) out.avatar = diary.avatar;
      if (!out.items.length && diary) {
        const seen = new Set(), pick = [];
        for (const e of diary.items) if (!seen.has(e.title) && pick.length < 4) { seen.add(e.title); pick.push(e); }
        if (pick.length) { out.items = pick.map(e => e.title); picks=pick; out.label = 'Recently watched'; out.source = 'feed'; }
      }
      const art=await profileArt(out.items,picks);
      out.posters4=art.map((a,i)=>picks[i]?.img||a.poster||'');
      out.stills=art.map(a=>a.still||'');
    }
    if (blocked) out.blocked = blocked;
    res.setHeader('Cache-Control', blocked ? 'no-store' : 's-maxage=600');
    res.status(200).json(out);
  } catch (e) { res.status(502).json({ error: 'Unable to import this page.' }); }
};
