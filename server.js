// Tiny dependency-free server for Railway: serves index.html and the two API handlers.
const http = require('http'), fs = require('fs'), path = require('path');
const story = require('./api/story'), img = require('./api/img');

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  req.query = Object.fromEntries(u.searchParams);
  res.status = c => { res.statusCode = c; return res; };
  res.json = o => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
  res.send = b => res.end(b);
  if (u.pathname === '/api/story') return story(req, res);
  if (u.pathname === '/api/img') return img(req, res);
  if (u.pathname === '/' || u.pathname === '/index.html') {
    return fs.readFile(path.join(__dirname, 'index.html'), (e, d) => {
      if (e) return res.status(500).end('index.html missing');
      res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(d);
    });
  }
  res.status(404).end('Not found');
}).listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Reel Story is running'));
