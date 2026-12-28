// GET /api/img?u=<image url>  -> same-origin proxy so the canvas can export PNGs
const { pipeline } = require('node:stream/promises');
const {allowed} = require('../lib/backdrops');

module.exports = async (req, res) => {
  try {
    let u = new URL(String(req.query.u || '')), r;
    const signal = AbortSignal.timeout(10000);
    // Some avatar URLs redirect to another CDN size. Validate every hop.
    for (let hop=0; hop<3; hop++) {
      const standard=/^(image\.tmdb\.org|[a-z0-9-]+\.ltrbxd\.com)$/.test(u.hostname);
      if (u.protocol !== 'https:' || u.port || u.username || u.password || !(standard || allowed(u.href))) return res.status(400).end();
      const headers={'user-agent':'Mozilla/5.0 (compatible; ReelStory/1.0)'};
      if(standard)headers.referer='https://letterboxd.com/';
      r = await fetch(u, {signal, redirect:'manual', headers});
      if (![301,302,303,307,308].includes(r.status)) break;
      const target = r.headers.get('location');
      if (!target) return res.status(502).end();
      u = new URL(target,u);
    }
    if (!r.ok || !r.body) return res.status(502).end();
    const type = r.headers.get('content-type') || '';
    if (!/^image\/(jpeg|png|webp|avif|gif)(?:;|$)/i.test(type)) return res.status(415).end();
    res.setHeader('Content-Type', type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    // Stream originals with backpressure instead of buffering large images.
    res.status(200);
    await pipeline(r.body, res);
  } catch (error) {
    if (res.destroyed || res.writableEnded) return;
    if (res.headersSent) res.destroy(error);
    else res.status(502).end();
  }
};
