// GET /api/img?u=<image url>  -> same-origin proxy so the canvas can export PNGs
module.exports = async (req, res) => {
  try {
    const u = new URL(String(req.query.u || ''));
    if (!/^(image\.tmdb\.org|[a-z0-9]+\.ltrbxd\.com)$/.test(u.hostname)) return res.status(400).end();
    const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; ReelStory/1.0)', referer: 'https://letterboxd.com/' } });
    if (!r.ok) return res.status(502).end();
    res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, s-maxage=86400');
    res.status(200).send(Buffer.from(await r.arrayBuffer()));
  } catch (e) { res.status(500).end(); }
};
