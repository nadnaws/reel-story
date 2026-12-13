// GET /api/story?url=<letterboxd link>  ->  JSON used by the studio page
const UA = 'Mozilla/5.0 (compatible; ReelStory/1.0)';
const dec = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const meta = (h, k) => {
  const m = h.match(new RegExp('<meta[^>]+(?:property|name)="' + k + '"[^>]*content="([^"]*)"', 'i')) ||
            h.match(new RegExp('<meta[^>]+content="([^"]*)"[^>]+(?:property|name)="' + k + '"', 'i'));
  return m ? dec(m[1]).trim() : '';
};
const nice = s => s.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const strip = h => dec(h.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, '')).trim();

function parse(u) {
  const m = u.match(/letterboxd\.com\/(.+)/i); if (!m) return null;
  const p = m[1].split(/[?#]/)[0].split('/').filter(Boolean), B = 'https://letterboxd.com/';
  if (p[1] === 'film' && p[2]) return { type: 'review', user: p[0], slug: p[2], url: B + p.join('/') + '/' };
  if (p[0] === 'film' && p[1]) return { type: 'film', slug: p[1], url: B + 'film/' + p[1] + '/' };
  if (p[1] === 'list' && p[2]) return { type: 'list', user: p[0], slug: p[2], url: B + p.join('/') + '/' };
  if (p.length === 1 && !['films', 'lists', 'members', 'journal', 'search'].includes(p[0])) return { type: 'profile', user: p[0], url: B + p[0] + '/' };
  return null;
}
async function page(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'en' } });
  if (!r.ok) throw new Error('Letterboxd returned ' + r.status);
  return r.text();
}
function ratingOf(h, t) {
  let m = h.match(/rated-(\d{1,2})\b/);
  if (m && +m[1] >= 1 && +m[1] <= 10) return +m[1] / 2;
  const s = (meta(h, 'twitter:data2') + ' ' + t).match(/(★{1,5})(½?)|(½)/);
  return s ? (s[1] ? s[1].length : 0) + ((s[2] || s[3]) ? 0.5 : 0) : 0;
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
async function tmdb(title, year) {
  const k = process.env.TMDB_KEY;
  if (!k) return { status: 'TMDB_KEY is not set' };
  if (!title) return { status: 'no title' };
  const j = async p => (await fetch('https://api.themoviedb.org/3' + p + (p.includes('?') ? '&' : '?') + 'api_key=' + k)).json();
  const q = '/search/movie?query=' + encodeURIComponent(title);
  let s = await j(q + (year ? '&year=' + year : ''));
  let f = s.results && s.results[0];
  if (!f && year) { s = await j(q); f = s.results && s.results[0]; }
  if (!f) return { status: s.status_message || 'no match for "' + title + '"' };
  const im = await j('/movie/' + f.id + '/images?include_image_language=en,null'), B = 'https://image.tmdb.org/t/p/';
  const cr = await j('/movie/' + f.id + '/credits');
  const director = (cr.crew || []).filter(x => x.job === 'Director').map(x => x.name).slice(0, 2).join(', ');
  const main = f.poster_path ? B + 'w780' + f.poster_path : '';
  const posters = [main].concat((im.posters || []).map(x => B + 'w780' + x.file_path)).filter((u, i, arr) => u && arr.indexOf(u) === i).slice(0, 9);
  return { status: 'ok', director, poster: main, posters, backdrops: (im.backdrops || []).slice(0, 6).map(b => B + 'w1280' + b.file_path) };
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
    let u = String(req.query.url || '').trim();
    if (/^https?:\/\/boxd\.it\//i.test(u)) u = (await fetch(u, { redirect: 'follow', headers: { 'user-agent': UA } })).url;
    const p = parse(u);
    if (!p) return res.status(400).json({ error: 'That is not a Letterboxd link' });
    const h = await page(p.url), ot = meta(h, 'og:title');
    const out = { type: p.type, user: p.user || '', title: '', year: '', rating: 0, review: '', items: [], poster: '', backdrops: [] };
    if (p.type === 'film' || p.type === 'review') {
      const clean = t => t.replace(/^.*?\b(?:review|diary entry|log|rating)\s+(?:of|for)\s+/i, '').replace(/\s*\((\d{4})\)\s*$/, '').trim();
      let title = clean(ot);
      if (!title || /[★½]/.test(title)) title = nice(p.slug.replace(/-\d{4}$/, ''));
      out.title = title;
      out.year = (ot.match(/\((\d{4})\)\s*$/) || [])[1] || (p.slug.match(/-(\d{4})$/) || [])[1] || '';
      if (p.type === 'review') { out.rating = ratingOf(h, ot); out.review = reviewOf(h);
        out.date = (h.match(/<time[^>]*datetime="(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
        out.liked = /\bicon-liked\b/.test(h); }
      const [t, av] = await Promise.all([tmdb(out.title, out.year), p.user ? (avatarFrom(h) ? Promise.resolve(avatarFrom(h)) : avatarOf(p.user)) : Promise.resolve('')]);
      out.poster = t.poster || meta(h, 'og:image'); out.backdrops = t.backdrops || []; out.posters = t.posters || []; out.tmdb = t.status; out.avatar = av;
      out.director = t.director || (/direct/i.test(meta(h, 'twitter:label1')) ? meta(h, 'twitter:data1') : '');
    } else if (p.type === 'list') {
      out.title = ot || nice(p.slug); out.items = names(h, 10);
    } else {
      out.title = '@' + p.user; out.items = names(h, 5);
    }
    res.setHeader('Cache-Control', 's-maxage=600');
    res.status(200).json(out);
  } catch (e) { res.status(502).json({ error: e.message }); }
};
