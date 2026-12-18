'use strict';
// Server lokal untuk mengetes API Node tanpa Apache XAMPP.
// Jalankan: node dev-server.cjs  ->  http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');

// Muat .env lokal jika ada (sebelum api/index.js membaca process.env)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || process.env[m[1]]) continue;
    process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const handler = require('./api/index.js');

const ROOT = __dirname;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname === '/api/index.php' ? '/api' : url.pathname;

  if (pathname.startsWith('/api')) {
    req.url = pathname + url.search;
    try {
      await handler(req, res);
    } catch (error) {
      console.error(error);
      res.statusCode = 500;
      res.end(JSON.stringify({ error: 'Terjadi kesalahan server.' }));
    }
    return;
  }

  const relPath = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  if (relPath.startsWith('.') || relPath.endsWith('.php') || relPath.endsWith('.sql')) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }
  const file = path.resolve(ROOT, relPath);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }
  fs.readFile(file, (error, buffer) => {
    if (error) {
      res.statusCode = 404;
      return res.end('Not found');
    }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(buffer);
  });
}).listen(3000, '0.0.0.0', () => console.log('http://0.0.0.0:3000'));
