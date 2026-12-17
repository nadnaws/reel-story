// GET /api/img?u=<image url>  -> same-origin proxy so the canvas can export PNGs
module.exports = async (req, res) => {
  try {
    const u = new URL(String(req.query.u || ''));
    if (u.protocol !== 'https:' || u.port || u.username || u.password || !/^(image\.tmdb\.org|[a-z0-9]+\.ltrbxd\.com)$/.test(u.hostname)) return res.status(400).end();
    const r = await fetch(u, { signal: AbortSignal.timeout(10000), redirect: 'error', headers: { 'user-agent': 'Mozilla/5.0 (compatible; ReelStory/1.0)', referer: 'https://letterboxd.com/' } });
    if (!r.ok) return res.status(502).end();
    const type = r.headers.get('content-type') || '';
    if (!/^image\/(jpeg|png|webp|avif|gif)(?:;|$)/i.test(type)) return res.status(415).end();
    res.setHeader('Content-Type', type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.status(200).send(Buffer.from(await r.arrayBuffer()));
  } catch (e) { res.status(500).end(); }
};
