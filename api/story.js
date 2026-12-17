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
const LANGS = 'en,null,hi,ta,te,ml,kn,bn,mr,pa,ur,ko,ja,zh,fr,es,de,it,pt,ru,tr,ar,th,id,pl,nl,sv,da,no,fi,el,he,fa,vi,cs,hu,ro,uk';
async function tmdb(title, year, id) {
  const k = process.env.TMDB_KEY;
  if (!k) return { status: 'TMDB_KEY is not set' };
  if (!title && !id) return { status: 'no title' };
  const j = async p => (await fetch('https://api.themoviedb.org/3' + p + (p.includes('?') ? '&' : '?') + 'api_key=' + encodeURIComponent(k), {signal: AbortSignal.timeout(4000)})).json();
  let f = null, s = {};
  if (id) { const d = await j('/movie/' + id); if (d && d.id) f = d; }
  if (!f) {
    const q = '/search/movie?query=' + encodeURIComponent(title);
    s = await j(q + (year ? '&year=' + year : ''));
    f = s.results && s.results[0];
    if (!f && year) { s = await j(q); f = s.results && s.results[0]; }
  }
  if (!f) return { status: s.status_message || 'no match for "' + title + '"' };
  const [im, cr] = await Promise.all([
    j('/movie/' + f.id + '/images?include_image_language=' + LANGS).catch(() => ({})),
    j('/movie/' + f.id + '/credits').catch(() => ({}))
  ]);
  const B = 'https://image.tmdb.org/t/p/';
  const director = (cr.crew || []).filter(x => x.job === 'Director').map(x => x.name).slice(0, 2).join(', ');
  const main = f.poster_path ? B + 'w780' + f.poster_path : '';
  const posters = [main].concat((im.posters || []).map(x => B + 'w780' + x.file_path)).filter((u, i, arr) => u && arr.indexOf(u) === i).slice(0, 200);
  return { status: 'ok', director, year: (f.release_date || '').slice(0,4), poster: main || posters[0], posters, backdrops: (im.backdrops || []).slice(0, 30).map(b => B + 'w1280' + b.file_path) };
}

const tag = (x, t) => { const m = x.match(new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>', 'i')); return m ? m[1].trim() : ''; };
const cdata = x => dec(x.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1'));
async function feed(user) {
  const r = await fetch('https://letterboxd.com/' + encodeURIComponent(user) + '/rss/', { signal: AbortSignal.timeout(4500), headers: { 'user-agent': UA, accept: 'application/rss+xml,text/xml,*/*' } });
  if (!r.ok) throw new Error('feed returned ' + r.status);
  const xml = await r.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
    const x = m[1], d = cdata(tag(x, 'description'));
    const text = strip(d.replace(/<p>\s*<img[^>]*>\s*<\/p>/i, ''));
    return {
      link: tag(x, 'link'), title: dec(tag(x, 'letterboxd:filmTitle')), year: tag(x, 'letterboxd:filmYear'),
      rating: +tag(x, 'letterboxd:memberRating') || 0, liked: /yes/i.test(tag(x, 'letterboxd:memberLike')),
      date: tag(x, 'letterboxd:watchedDate'), tmdb: tag(x, 'tmdb:movieId'),
      img: (d.match(/<img[^>]+src="([^"]+)"/) || [])[1] || '', review: /^Watched on /i.test(text) ? '' : text
    };
  }).filter(e => e.title);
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
async function posterFor(t) {
  const k = process.env.TMDB_KEY; if (!k || !t) return '';
  try {
    const r = await (await fetch('https://api.themoviedb.org/3/search/movie?query=' + encodeURIComponent(t) + '&api_key=' + encodeURIComponent(k), {signal: AbortSignal.timeout(5000)})).json();
    const f = r.results && r.results[0];
    return f && f.poster_path ? 'https://image.tmdb.org/t/p/w500' + f.poster_path : '';
  } catch (e) { return ''; }
}
function statsOf(h) {
  const o = {};
  for (const m of h.matchAll(/<span class="value">\s*([\d,]+)\s*<\/span>\s*<span class="definition">\s*([^<]+?)\s*<\/span>/g)) o[m[2].toLowerCase().replace(/\s+/g, '')] = m[1];
  return o;
}
function avatarFrom(h) {
  const m = h.match(/https?:\/\/[a-z0-9.-]*ltrbxd\.com\/resized\/avatar\/[^"'\s)<>]+/i);
  return m ? dec(m[0]) : '';
}
async function avatarOf(user) {
  try {
    const h = await page('https://letterboxd.com/' + encodeURIComponent(user) + '/');
    const u = avatarFrom(h) || meta(h, 'og:image');
    return /avatar/i.test(u) ? u : '';
  } catch (e) { return ''; }
}

module.exports = async (req, res) => {
  try {
    if (req.query.titles) {
      const t = String(req.query.titles).split('|').slice(0, 4);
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
        out.liked = /\bicon-liked\b/.test(h); }
      if (p.type === 'review' && (blocked || !out.date || (!out.rating && !out.review))) {
        try {
          const it = (await feed(p.user)).find(e => parse(e.link)?.url === p.url);
          if (it) {
            out.title = it.title; out.year = it.year || out.year; out.rating = it.rating || out.rating; out.liked = it.liked || out.liked;
            out.review = it.review || out.review; out.date = it.date || out.date; out.tmdbId = it.tmdb; out.feedImg = it.img; out.source = 'feed';
          }
        } catch (e) {}
      }
      const [t, av] = await Promise.all([tmdb(out.title, out.year, out.tmdbId).catch(() => ({status:'Artwork unavailable'})), p.user ? (avatarFrom(h) ? Promise.resolve(avatarFrom(h)) : avatarOf(p.user)) : Promise.resolve('')]);
      out.year = out.year || t.year || '';
      out.poster = t.poster || out.feedImg || meta(h, 'og:image'); out.backdrops = t.backdrops || []; out.posters = t.posters || []; out.tmdb = t.status; out.avatar = av;
      out.director = t.director || (/direct/i.test(meta(h, 'twitter:label1')) ? meta(h, 'twitter:data1') : '');
    } else if (p.type === 'list') {
      out.title = ot || nice(p.slug); out.items = names(h, 10);
    } else {
      const nm = (ot.match(/^(.*?)[’']s\s+profile/i) || [])[1];
      out.title = nm || '@' + p.user; out.items = names(h, 4);
      const a0 = avatarFrom(h) || meta(h, 'og:image'); out.avatar = /avatar/i.test(a0) ? a0 : '';
      out.stats = statsOf(h); out.posters4 = await Promise.all(out.items.map(posterFor));
      if (!out.items.length) {
        try {
          const seen = new Set(), pick = [];
          for (const e of await feed(p.user)) if (!seen.has(e.title) && pick.length < 4) { seen.add(e.title); pick.push(e); }
          if (pick.length) { out.items = pick.map(e => e.title); out.posters4 = pick.map(e => e.img); out.label = 'Recently watched'; out.source = 'feed'; }
        } catch (e) {}
      }
    }
    if (blocked) out.blocked = blocked;
    res.setHeader('Cache-Control', blocked ? 'no-store' : 's-maxage=600');
    res.status(200).json(out);
  } catch (e) { res.status(502).json({ error: 'Unable to import this page.' }); }
};
