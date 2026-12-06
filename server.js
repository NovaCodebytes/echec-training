const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const enginePath = pathname === '/engine/stockfish.wasm' ? '/engine/stockfish-19-lite-single.wasm' : pathname;
  const requested = enginePath === '/' ? '/index.html' : enginePath.startsWith('/engine/') || enginePath.startsWith('/vendor/') ? `/public${enginePath}` : enginePath;
  const file = path.resolve(root, `.${requested}`);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end('Forbidden'); return; }
  if (file.endsWith('.wasm')) {
    const stream = fs.createReadStream(file);
    stream.on('error', () => { if (!res.headersSent) res.writeHead(404).end('Not found'); });
    res.writeHead(200, { 'Content-Type':'application/wasm', 'Cache-Control':'public, max-age=31536000, immutable' });
    stream.pipe(res);
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control':file.includes('/public/engine/')?'public, max-age=31536000, immutable':'no-cache' });
    res.end(data);
  });
});
server.listen(4173, '127.0.0.1', () => console.log('Échec & Conseil : http://127.0.0.1:4173'));
