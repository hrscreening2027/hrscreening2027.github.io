// Confirms the real Claude API can be reached from the app in a browser. Uses a made-up key and sends no resume.
import { chromium } from 'playwright-core'; import http from 'node:http'; import { readFile } from 'node:fs/promises';
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const s = http.createServer(async (q, r) => { const f = q.url === '/' ? '/index.html' : q.url; try { const b = await readFile('.' + f); r.setHeader('content-type', T[f.split('.').pop()]); r.end(b); } catch { r.end(); } }); await new Promise((k) => s.listen(0, '127.0.0.1', k));
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage();
p.on('response', (r) => r.url().includes('anthropic') && console.log('real API answered', r.status()));
await p.goto(`http://127.0.0.1:${s.address().port}/`); await p.click('#settings'); await p.fill('#api-key', 'sk-ant-not-a-real-key'); await p.click('text=Check and save'); await p.waitForFunction(() => /API key is|No connection/.test(document.querySelector('dialog [role=alert]')?.textContent), null, { timeout: 25000 });
console.log(await p.locator('dialog [role=alert]').textContent()); await b.close(); process.exit();
