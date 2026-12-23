// Opens the built app on this computer: node serve.mjs, then http://localhost:4173
import http from 'node:http'; import { readFile } from 'node:fs/promises';
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', mjs: 'text/javascript', wasm: 'application/wasm', gz: 'application/gzip' };
http.createServer(async (q, s) => {
  const f = q.url.split('?')[0].replace(/^\/$/, '/index.html');
  if (!/^\/(?:vendor\/)?[\w-][\w.-]*$/.test(f)) { s.writeHead(404); return s.end(); }
  try { const b = await readFile(new URL(`.${f}`, import.meta.url)); s.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'text/plain', 'cache-control': 'no-store' }); s.end(b); } catch { s.writeHead(404); s.end(); }
}).listen(4173, '127.0.0.1', () => console.log('http://localhost:4173'));
