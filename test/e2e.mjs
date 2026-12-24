// Drives the real app in Chrome. samples, bulk and screens use the real free reader. ai uses a simulated Claude API.
// Usage: node test/e2e.mjs [samples|bulk|screens|ai]
import { chromium } from 'playwright-core';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFile, readdir, mkdir, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { PEOPLE, SPECIAL, JOB } from './fixtures.mjs';
import { docx } from './docx.mjs';
import { LAYOUTS } from './layouts.mjs';
import { readText } from '../src/rules.js';
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', mjs: 'text/javascript', wasm: 'application/wasm', gz: 'application/gzip' };
for (const f of await readdir('src')) if ((await stat(`src/${f}`)).mtimeMs > (await stat('app.js')).mtimeMs) throw new Error(`src/${f} is newer than the build. Run: node build.mjs`);
const server = http.createServer(async (q, s) => { const f = q.url === '/' ? '/index.html' : q.url.split('?')[0]; try { const b = await readFile(`.${f}`); s.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'text/plain' }); s.end(b); } catch { s.writeHead(404); s.end(); } });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = process.env.APP_URL || `http://127.0.0.1:${server.address().port}/`; // APP_URL tests the published site
const browser = await chromium.launch({ channel: 'chrome' });
await mkdir('test/output', { recursive: true });
const sha = (b) => createHash('sha256').update(b).digest('hex');
const sampleFiles = await readdir('test/samples');
const byHash = new Map();
for (const p of PEOPLE) byHash.set(sha(await readFile(`test/samples/${p.file}`)), p);
function jpegHeight(b) { for (let i = 2; i < b.length;) { const m = b[i + 1], l = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return b.readUInt16BE(i + 5); i += 2 + l; } }

async function open({ reply, noFolder } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  ctx.setDefaultTimeout(12000);
  const page = await ctx.newPage(), errors = [], calls = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('request', (r) => { const h = new URL(r.url()); if (h.protocol.startsWith('http') && ![new URL(url).host, 'api.anthropic.com'].includes(h.host)) errors.push(`unexpected request to ${h.host}`); });
  await page.addInitScript((no) => {
    if (no) delete window.showDirectoryPicker;
    else window.showDirectoryPicker = async () => navigator.storage.getDirectory(); // a real folder handle, without the system window
  }, noFolder);
  await ctx.route('https://api.anthropic.com/**', async (route) => {
    const rq = route.request(), send = (status, json, headers = {}) => route.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'content-type': 'application/json', ...headers }, body: JSON.stringify(json) }).catch(() => {});
    if (rq.url().includes('/models/')) return /sk-ant-bad/.test(rq.headers().authorization) ? send(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }) : send(200, { id: 'm', type: 'model' });
    const b = JSON.parse(rq.postData());
    const call = { body: b, second: b.system.length > 1, n: calls.length }; calls.push(call);
    const text = b.messages[0].content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
    const media = b.messages[0].content.find((c) => c.source), data = media && Buffer.from(media.source.data, 'base64');
    if (data?.includes('LOCKED')) return send(400, { type: 'error', error: { type: 'invalid_request_error', message: 'The PDF specified is password protected.' } });
    call.person = !media ? PEOPLE.find((p) => p.id === '32' ? text.includes('Phone: 050 555 1001') : p.id !== '01' && text.includes(p.email)) || PEOPLE.find((p) => text.includes(p.email)) : media.type === 'image' ? PEOPLE[jpegHeight(data) - 1101] : byHash.get(sha(data));
    call.text = text;
    const r = await reply(call);
    if (r.status) return send(r.status, r.json, r.headers);
    if (r.abort) return route.abort('internetdisconnected');
    send(200, { id: 'msg', type: 'message', role: 'assistant', model: b.model, stop_reason: r.stop || 'end_turn', content: [{ type: 'text', text: typeof r.data === 'string' ? r.data : JSON.stringify(r.data) }], usage: { input_tokens: 5000, output_tokens: 1500, cache_read_input_tokens: 2000, cache_creation_input_tokens: 0 } });
  });
  await page.goto(url); await page.waitForSelector('text=Who are you hiring?');
  return { page, ctx, errors, calls };
}
const truth = (c) => { assert.ok(c.person, `unknown resume: ${c.text.slice(0, 80)}`); return { data: c.second ? { ...c.person.truth, ...c.person.truth2 } : c.person.truth }; };
const setKey = async (page, key = 'sk-ant-test') => { await page.click('#settings'); await page.selectOption('#method', 'ai'); await page.fill('#api-key', key); await page.click('dialog button.main'); };
async function fillJob(page, j = JOB) {
  const list = async (label, items) => { for (const t of items) { await page.getByLabel(label, { exact: true }).fill(t); await page.keyboard.press('Enter'); } };
  const imp = (k, v) => page.locator(`input[name=imp-${k}][value=${v}]`).locator('..').click();
  await page.getByLabel('Job title', { exact: true }).fill(j.title); await list('Similar titles', j.similar);
  await page.getByLabel('Number of candidates to shortlist').fill(String(j.shortlist));
  for (const [k, t] of [['relevant', 'Relevant experience'], ['total', 'Total experience'], ['gcc', 'GCC experience']]) { await page.getByLabel(`${t}: At least years`).fill(j[k].min); await imp(k, j[k].imp); }
  await list('Responsibilities', j.duties.items); await list('Software skills', j.software.items); await list('Certificates', j.certificates.items); await list('Visa status', j.visa.items);
  await page.getByLabel('Education', { exact: true }).fill(j.education.text); await page.getByLabel('Current location', { exact: true }).fill(j.location.text);
  for (const k of ['duties', 'software', 'certificates', 'visa', 'education', 'location']) await imp(k, j[k].imp);
}
const upload = async (page, files) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('text=Choose files')]); await c.setFiles(files); };
const tiles = (page) => page.$$eval('.groups button', (b) => Object.fromEntries(b.map((x) => [x.lastChild.textContent, Number(x.querySelector('b').textContent)])));
const count = async (page) => (await tiles(page));
const rowsOf = (page) => page.$$eval('tbody tr', (r) => r.map((x) => ({ name: x.querySelector('.link').textContent, group: x.querySelector('.tag').textContent, score: x.querySelector('.score')?.textContent, text: x.textContent })));
const db = (page, f) => page.evaluate(f);

const leftovers = (page) => page.evaluate(async () => { const out = []; for (const d of await indexedDB.databases()) { const db = await new Promise((ok) => { const q = indexedDB.open(d.name); q.onsuccess = () => ok(q.result); }); for (const n of db.objectStoreNames) out.push([n, await new Promise((ok) => { const q = db.transaction(n).objectStore(n).getAll(); q.onsuccess = () => ok(JSON.stringify(q.result)); })]); db.close(); } return { stores: out.map((x) => x[0]), text: JSON.stringify(out) + JSON.stringify(localStorage) + JSON.stringify(sessionStorage), caches: (await caches.keys()).length }; });
const suites = {
  async samples() {
    const { page, errors, calls } = await open({ reply: truth }), outside = [];
    page.context().on('request', (r) => { if (/^(http|ws)/.test(r.url()) && !r.url().startsWith(url)) outside.push(r.url()); });
    page.on('dialog', (d) => d.accept());
    assert.ok(await page.locator('#steps button', { hasText: 'Resumes' }).isDisabled(), 'resumes step is locked until requirements exist');
    await page.click('.actions .main'); assert.match(await page.locator('[role=alert]').textContent(), /job title/);
    await fillJob(page); await page.click('.actions .main');
    await upload(page, sampleFiles.map((f) => `test/samples/${f}`)); await page.waitForSelector(`text=${sampleFiles.length} files uploaded`);
    await page.click('.actions >> text=Continue'); await page.waitForSelector('text=No cost and no API key'); await page.screenshot({ path: 'test/output/confirm.png', fullPage: true });
    const t0 = Date.now(); await page.click('text=Start screening'); await page.waitForSelector('text=All 38 resumes are accounted for', { timeout: 60000 }); const secs = Math.round((Date.now() - t0) / 1000);
    await page.screenshot({ path: 'test/output/results.png', fullPage: true });
    const seen = {}, facts = {};
    for (const g of ['Shortlisted', 'Matched, not shortlisted', 'Needs Review', 'Rejected', 'Other Profile', 'Duplicate', 'Failed to Read']) {
      await page.locator('.groups button', { hasText: new RegExp(`^\\d+${g}$`) }).click();
      for (const i of await page.locator('tbody .link').all()) { await i.click(); const f = (await page.locator('dialog p.small').last().textContent()).replace(/^File: /, ''); seen[f] = g; facts[f] = await page.locator('dialog .split > div').first().innerText(); await page.click('dialog >> text=Close'); }
    }
    const want = { top: ['Shortlisted'], matched: ['Matched, not shortlisted'], review: ['Needs Review'], rejected: ['Rejected'], other: ['Other Profile'], duplicate: ['Duplicate'], failed: ['Failed to Read'] };
    const wrong = [...PEOPLE, ...SPECIAL].filter((p) => !want[p.group].includes(seen[p.file])).map((p) => `${p.file}: expected ${p.group}, got ${seen[p.file]} - ${(facts[p.file] || '').split('\n').slice(3, 9).join(' ')}`);
    // Scans can be read one letter wrong, so there the app must ask the person to check instead.
    const scans = Object.keys(facts).filter((f) => /Read from a scan or photo/.test(facts[f]));
    assert.deepEqual(scans.filter((f) => /^(14|15)/.test(f)).length > 0, true, 'scanned resumes carry a warning');
    const facts2 = PEOPLE.filter((p) => p.file in facts && !['29', '30'].includes(p.id)).flatMap((p) => [[p.name, 'name'], [p.email, 'email']].filter(([v, k]) => !facts[p.file].includes(v) && !(k === 'email' && scans.includes(p.file))).map(([v, k]) => `${p.file}: ${k} ${v} not found, read ${/\S+@\S+/.exec(facts[p.file])?.[0]}`));
    assert.deepEqual([...wrong, ...facts2], []); assert.equal(Object.keys(seen).length, 38);
    assert.equal(calls.length, 0); assert.deepEqual(outside, [], 'no other website is contacted');
    await page.locator('.groups button').first().click();
    for (const r of await rowsOf(page)) assert.equal(!!r.score, ['Shortlisted', 'Matched'].includes(r.group), `${r.name} ${r.group}`);
    for (const p of PEOPLE.filter((x) => x.more.expectWarn)) { await page.fill('[type=search]', p.name); await page.locator('tbody .link').first().click(); assert.match(await page.locator('dialog ul.warn').textContent(), new RegExp(p.more.expectWarn), p.name); await page.click('dialog >> text=Close'); }
    assert.equal(await page.evaluate(() => window.hacked), undefined, 'text in a resume cannot run as code');
    await page.fill('[type=search]', 'Bilal'); await page.locator('tbody .link').first().click(); await page.waitForFunction(() => document.querySelector('.orig img')?.naturalWidth > 100); await page.click('dialog >> text=Close');
    await page.fill('[type=search]', 'Omar'); await page.locator('tbody .link').first().click(); await page.waitForSelector('.orig pre'); assert.match(await page.locator('.orig pre').textContent(), /Gulf Harbour/); await page.screenshot({ path: 'test/output/details.png' }); await page.click('dialog >> text=Close');
    await page.fill('[type=search]', 'Priya'); await page.locator('tbody .link').first().click(); await page.getByLabel('Move to another group').selectOption('matched'); await page.waitForSelector('dialog .score'); await page.click('text=Undo my move'); await page.waitForSelector('dialog .score', { state: 'detached' }); await page.click('dialog >> text=Close'); await page.fill('[type=search]', '');
    const save = async () => { await page.click('text=Save Shortlist'); await page.click('text=Save anyway'); await page.waitForSelector('text=Shortlist saved'); await page.click('text=Done'); };
    await save(); await save();
    const saved = await page.evaluate(async () => { const out = {}; for await (const [n, d] of (await navigator.storage.getDirectory()).entries()) { out[n] = {}; for await (const [f, h] of d.entries()) { const b = new Uint8Array(await (await h.getFile()).arrayBuffer()); out[n][f] = f.endsWith('xlsx') ? btoa(b.reduce((s, x) => s + String.fromCharCode(x), '')) : [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join(''); } } return out; });
    assert.equal(Object.keys(saved).length, 2, 'the second save makes a new folder');
    const files = Object.values(saved)[0], resumes = Object.keys(files).filter((f) => !f.endsWith('xlsx')).sort();
    assert.equal(resumes.length, 5); resumes.forEach((f, i) => assert.match(f, new RegExp(`^0${i + 1}_\\d+\\.\\d_.+\\.(pdf|docx|jpg)$`)));
    for (const f of resumes) { const o = byHash.get(files[f]); assert.ok(o && f.includes(o.name), `${f} is an exact copy of the right resume`); }
    const x = await JSZip.loadAsync(Buffer.from(files['Screening report - all candidates.xlsx'], 'base64')), sheet = await x.file('xl/worksheets/sheet1.xml').async('string');
    assert.equal(sheet.match(/<row /g).length, 39, 'the report lists all 38 files');
    const bad = await page.evaluate((xs) => xs.filter((s) => new DOMParser().parseFromString(s, 'application/xml').getElementsByTagName('parsererror').length).length, await Promise.all(Object.keys(x.files).filter((f) => !x.files[f].dir).map((f) => x.file(f).async('string')))); assert.equal(bad, 0);
    // nothing about any candidate is stored, and a refresh removes everything
    const left = await leftovers(page); assert.deepEqual(left.stores.sort(), ['jobs', 'meta']); assert.equal(left.caches, 0);
    for (const p of PEOPLE) assert.ok(!left.text.includes(p.name) && !left.text.includes(p.email), `${p.name} was stored`);
    await page.reload(); await page.waitForSelector('text=Who are you hiring?'); assert.ok(await page.locator('#steps button', { hasText: 'Results' }).isDisabled()); assert.equal(await page.getByLabel('Job title', { exact: true }).inputValue(), 'Accountant', 'the position form is kept');
    assert.deepEqual(errors, []);
    return `38 files read for real in ${secs} seconds, every one in the expected group, nothing sent or stored`;
  },

  async bulk() {
    // 200 different resumes made from many layouts, read by the real free reader
    const base = LAYOUTS.filter((l) => l.job === JOB && l.id !== 'arabic');
    const L = (i) => String.fromCharCode(65 + (i % 26)) + String.fromCharCode(97 + Math.floor(i / 26)) + 'x';
    // every copy gets its own name, email and phone number, otherwise the app is right to call them duplicates
    const people = Array.from({ length: 200 }, (_, i) => { const l = base[i % base.length], name = readText(l.text, JOB).name, own = `${L(i)} Person`; let t = l.text.replace(new RegExp(name.split(' ').join('(?: \\w\\.)? '), 'gi'), own).replace(/[\w.]+@example\.com/, `p${i}@example.com`).replace(/(?<!\d)(?:\+\d{2,3}|0)[\d -]{8,13}\d/g, `05${10000000 + i}`); if (!t.includes('@')) t = t.replace('\n', `\np${i}@example.com\n`); assert.ok(t.includes(own), l.id); return { l, text: t }; });
    const files = await Promise.all(people.map(async (p, i) => ({ name: `cv ${i}.docx`, mimeType: '', buffer: await docx(p.text.split('\n').slice(1), [p.text.split('\n')[0]]) })));
    const { page, errors, calls } = await open({ noFolder: true, reply: truth }); let asked = 0; page.on('dialog', (d) => { asked++; d.accept(); });
    await fillJob(page, { ...JOB, shortlist: 20 }); await page.click('.actions .main'); await upload(page, files); await page.waitForSelector('text=200 files uploaded', { timeout: 30000 });
    await page.click('.actions >> text=Continue'); const t0 = Date.now(); await page.click('text=Start screening'); await page.waitForSelector('text=All 200 resumes are accounted for', { timeout: 60000 }); const secs = ((Date.now() - t0) / 1000).toFixed(1);
    const t = await count(page), sum = Object.entries(t).filter(([k]) => k !== 'All').reduce((a, [, v]) => a + v, 0); assert.equal(sum, 200); assert.equal(t['Failed to Read'], 0); assert.ok(t.Shortlisted >= 20);
    const wrong = []; for (const r of await page.$$eval('tbody tr', (x) => x.map((y) => [y.querySelector('.tag').textContent, y.textContent]))) { const i = /p(\d+)@/.exec(r[1])?.[1]; if (i === undefined) { wrong.push(r[1].slice(0, 80)); continue; } const g = { Shortlisted: 'matched', Matched: 'matched', 'Needs Review': 'review', Rejected: 'rejected', 'Other Profile': 'other', Duplicate: 'duplicate' }[r[0]]; if (![people[i].l.want.group].flat().includes(g)) wrong.push(`${people[i].l.id}: ${g} - ${r[1].slice(0, 260)}`); }
    assert.deepEqual([...new Set(wrong)], []);
    await page.screenshot({ path: 'test/output/bulk.png' });
    await page.click('text=Save Shortlist'); const [d] = await Promise.all([page.waitForEvent('download'), t['Needs Review'] ? page.click('text=Save anyway') : null]);
    const z = await JSZip.loadAsync(await readFile(await d.path())); assert.equal(Object.values(z.files).filter((f) => !f.dir).length, t.Shortlisted + 1);
    await page.waitForSelector('text=Shortlist saved'); await page.click('text=Done');
    // unsaved work asks before the tab is refreshed
    await page.locator('tbody input:checked').first().click(); await page.reload(); assert.equal(asked, 1, 'asks before unsaved work is lost');
    assert.equal(calls.length, 0); assert.deepEqual(errors, []);
    return `200 files in ${secs} seconds: ${JSON.stringify(t)}`;
  },

  async screens() {
    const pick = ['01', '06', '08', '18', '22', '32'];
    const { page, errors } = await open({ reply: truth }); page.on('dialog', (d) => d.accept());
    await fillJob(page, { ...JOB, title: 'HSE Manager' }); await page.click('text=Save this position'); await page.waitForSelector('text=Saved. Open "HSE Manager"'); await page.click('text=Start a blank form'); await fillJob(page, { ...JOB, shortlist: 2 }); await page.click('text=Save this position'); await page.waitForSelector('text=Saved. Open "Accountant"');
    await page.screenshot({ path: 'test/output/job.png', fullPage: true });
    await page.getByLabel('Open a saved position').selectOption({ label: 'HSE Manager' }); assert.equal(await page.getByLabel('Job title', { exact: true }).inputValue(), 'HSE Manager');
    await page.getByLabel('Open a saved position').selectOption({ label: 'Accountant' }); await page.waitForTimeout(350); await page.reload();
    assert.equal(await page.getByLabel('Job title', { exact: true }).inputValue(), 'Accountant', 'the form is kept after a reload');
    await page.click('.actions .main'); const paths = PEOPLE.filter((p) => pick.includes(p.id)).map((p) => `test/samples/${p.file}`);
    await upload(page, paths); await page.waitForSelector('text=6 files uploaded'); await upload(page, paths); await page.waitForSelector('text=6 already in the list'); await page.screenshot({ path: 'test/output/files.png' });
    await page.click('.actions >> text=Continue'); await page.click('text=Start screening'); await page.waitForSelector('text=All 6 resumes are accounted for');
    await page.locator('.groups button', { hasText: 'Duplicate' }).click(); await page.locator('tbody .link').click(); const f = await page.locator('dialog p.small').last().textContent(); await page.click('text=Keep this one instead'); await page.waitForSelector('text=Keep this one instead', { state: 'detached' }); await page.click('dialog >> text=Close'); await page.locator('tbody .link').click(); assert.notEqual(await page.locator('dialog p.small').last().textContent(), f); await page.click('text=Not a duplicate'); await page.click('dialog >> text=Close'); assert.equal((await count(page)).Duplicate, 0);
    await page.locator('.groups button').first().click(); const before = (await count(page)).Shortlisted; await page.locator('tbody input:checked').first().click(); await page.waitForFunction((b) => +[...document.querySelectorAll('.groups button')].find((x) => x.lastChild.textContent === 'Shortlisted').firstChild.textContent === b - 1, before); await page.click('text=Select the top 2 again');
    await page.click('#steps >> text=Requirements'); await page.getByLabel('Number of candidates to shortlist').fill('1'); await page.click('#steps >> text=Results'); await page.waitForSelector('text=1 candidate shortlisted');
    await page.click('#steps >> text=Requirements'); await page.getByLabel('Other requirements', { exact: true }).fill('UAE driving licence'); await page.keyboard.press('Enter'); await page.click('.actions >> text=Continue'); await page.waitForSelector('text=The requirements changed'); await page.click('#steps >> text=Results'); await page.waitForSelector('text=These results are for the earlier requirements'); await page.click('text=Screen again'); await page.click('text=Start screening'); await page.waitForSelector('text=All 6 resumes are accounted for');
    await page.setViewportSize({ width: 390, height: 800 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scrolling'); await page.setViewportSize({ width: 1360, height: 900 });
    await page.click('#help'); await page.waitForSelector('text=It is free'); await page.locator('dialog button', { hasText: /^Close$/ }).click();
    await page.click('#settings'); await page.screenshot({ path: 'test/output/settings.png' }); assert.ok(!await page.locator('#api-key').isVisible(), 'no key is asked for'); await page.click('dialog >> text=Clear all data'); await page.click('dialog >> text=Clear all data >> nth=-1'); await page.waitForFunction(() => document.querySelector('[aria-label="Job title"]')?.value === '');
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0); assert.deepEqual(errors, []);
    return 'forms, saved positions, duplicates, re-screening and clearing data';
  },

  async pack() {
    // the boxes of this version, and the Client Pack, on a mix of layouts
    const use = ['title-dates-right', 'company-first-colon', 'short-experience', 'career-change', 'n-table', 'n-taxi', 'referees-emails'].map((id) => LAYOUTS.find((l) => l.id === id));
    const files = await Promise.all(use.map(async (l) => ({ name: `${l.id}.docx`, mimeType: '', buffer: await docx(l.text.split('\n').slice(1), [l.text.split('\n')[0]]) })));
    const { page, errors } = await open({ reply: truth }); page.on('dialog', (d) => d.accept());
    const on = (k) => page.locator(`input[name=imp-${k}]:checked`).getAttribute('value');
    for (const k of ['title', 'similar', 'shortlist', 'relevant', 'current', 'total', 'gcc', 'work', 'duties', 'skills', 'software', 'education', 'certificates', 'visa', 'location', 'other']) assert.ok((await page.locator(`#hint-${k}`).textContent()).length > 20, `hint for ${k}`);
    await page.getByLabel('Job title', { exact: true }).pressSequentially('Accountant'); assert.equal(await page.getByLabel('Job title', { exact: true }).inputValue(), 'Accountant', 'typing is not interrupted');
    await page.click('[aria-label="Add VAT return filing"]'); await page.waitForSelector('.chip:has-text("VAT return filing")'); assert.equal(await page.locator('[aria-label="Add VAT return filing"]').count(), 0);
    assert.equal(await on('current'), 'ignore'); await page.getByLabel('Years in current company: At least years').fill('4'); assert.equal(await on('current'), 'must', 'a filled box is not ignored');
    await page.locator('input[name=imp-current][value=ignore]').locator('..').click(); assert.equal(await on('current'), 'ignore', 'Ignore can still be chosen'); await page.locator('input[name=imp-current][value=must]').locator('..').click();
    await page.click('[aria-label="Add Visit visa"]'); assert.equal(await on('visa'), 'must'); await page.locator('input[name=imp-visa][value=ignore]').locator('..').click(); assert.equal(await on('visa'), 'ignore');
    for (const [l, t] of [['Work background', 'VAT related'], ['Skills', 'Leadership']]) { await page.getByLabel(l, { exact: true }).fill(t); await page.keyboard.press('Enter'); }
    await page.locator('input[name=imp-work][value=must]').locator('..').click(); await page.getByLabel('Relevant experience: At least years').fill('3');
    await page.screenshot({ path: 'test/output/job2.png', fullPage: true });
    await page.click('text=Save this position'); await page.click('.actions .main'); await upload(page, files); await page.waitForSelector('text=7 files uploaded'); await page.click('.actions >> text=Continue'); await page.waitForSelector('text=Years in current company'); await page.click('text=Start screening'); await page.waitForSelector('text=All 7 resumes are accounted for');
    const group = Object.fromEntries((await rowsOf(page)).map((r) => [r.name, r.group]));
    assert.equal(group['Sanjay Kurup'], 'Shortlisted'); assert.equal(group['Mohammed Irfan Qureshi'], 'Shortlisted'); assert.equal(group['George Philip'], 'Rejected'); assert.equal(group['Maya Fernando'], 'Shortlisted', 'changed role, but in the same company since 2017'); assert.equal(group['Abdul Rahim'], 'Other Profile'); assert.equal(group['Joan Achieng'], 'Shortlisted');
    await page.screenshot({ path: 'test/output/results2.png', fullPage: true });
    const read = () => page.evaluate(async () => { const out = {}; const walk = async (d, p) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') await walk(h, `${p}${n}/`); else { const b = new Uint8Array(await (await h.getFile()).arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x); out[p + n] = btoa(s); } } }; await walk(await navigator.storage.getDirectory(), ''); return out; });
    const make = async (names) => { await page.click('text=Client Pack'); if (names) await page.locator('dialog input[type=checkbox]').first().check(); await page.screenshot({ path: 'test/output/packdialog.png' }); await page.click('text=Create the pack'); await page.waitForSelector('text=Client Pack is ready'); await page.click('text=Done'); };
    await make(false); const one = Object.keys(await read()); await make(true); const all = await read(), two = Object.keys(all).filter((f) => !one.includes(f));
    const n = (await count(page)).Shortlisted; for (const list of [one, two]) { assert.equal(list.length, n + 2, list.join()); assert.equal(list.filter((f) => f.includes('/PRIVATE - do not send/')).length, 1); }
    assert.ok(one.every((f) => !/Sanjay|Joan/.test(f))); assert.ok(two.some((f) => /01 .*Accountant\.docx/.test(f)));
    for (const f of Object.keys(all).filter((x) => x.includes('/For the client/'))) { const z = await JSZip.loadAsync(Buffer.from(all[f], 'base64')); for (const x of Object.values(z.files).filter((y) => /\.xml$/.test(y.name))) { const t = await x.async('string'); assert.equal(await page.evaluate((s) => new DOMParser().parseFromString(s, 'application/xml').getElementsByTagName('parsererror').length, t), 0, `${f} ${x.name}`); assert.ok(!/@example|50 ?123|7654321/.test(t), f); } }
    // the saved position keeps the new boxes
    await page.reload(); await page.click('text=Start a blank form'); await page.getByLabel('Open a saved position').selectOption({ label: 'Accountant' }); assert.equal(await page.getByLabel('Years in current company: At least years').inputValue(), '4'); assert.equal(await page.locator('.chip:has-text("Leadership")').count(), 1);
    await page.setViewportSize({ width: 390, height: 800 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scrolling'); assert.deepEqual(errors, []);
    return `new boxes, suggestions and Client Pack with ${n} profiles`;
  },

  async ai() {
    // the optional paid method, with speed limits, a server error, a lost connection and a pause
    let down = false; const hit = new Set();
    const { page, errors, calls } = await open({ reply: async (c) => {
      if (/hiring form/.test(c.body.system[0].text)) return { data: { title: 'HSE Manager', similar: [], total_min: 8, total_max: null, relevant_min: 5, gcc_min: null, current_min: 4, skills: ['Leadership'], work: ['Construction'], visa: [], location: 'Dubai', education: '', certificates: ['NEBOSH'], software: [], duties: ['Site inspections'], other: [], must_have: ['relevant', 'certificates'] } };
      if (down) return { abort: true }; await new Promise((r) => setTimeout(r, 60));
      const id = c.person?.id; if (['06', '08'].includes(id) && !hit.has(id)) { hit.add(id); return { status: id === '06' ? 429 : 500, headers: { 'retry-after': '0' }, json: { type: 'error', error: { type: 'api_error', message: 'x' } } }; }
      if (id === '10' && !hit.has(id)) { hit.add(id); return { stop: 'schema_enforcement_failed', data: '{"cut' }; }
      return truth(c);
    } }); page.on('dialog', (d) => d.accept());
    await setKey(page, 'sk-ant-bad'); await page.waitForSelector('text=The API key is not correct'); await page.fill('#api-key', 'sk-ant-test'); await page.click('dialog button.main'); await page.waitForSelector('dialog', { state: 'hidden' });
    await page.click('text=Fill from job description'); await page.getByLabel('Job description', { exact: true }).fill('We need an HSE Manager'); await page.click('text=Fill in the form'); await page.waitForSelector('dialog', { state: 'hidden' }); assert.equal(await page.getByLabel('Job title', { exact: true }).inputValue(), 'HSE Manager');
    await page.click('text=Start a blank form'); await fillJob(page); await page.click('.actions .main'); const names = PEOPLE.slice(0, 27).map((p) => `test/samples/${p.file}`); await upload(page, names); await page.waitForSelector('text=27 files uploaded'); await page.click('.actions >> text=Continue'); await page.waitForSelector('text=charged to your Claude API account'); await page.click('text=Start screening');
    await page.waitForFunction(() => +/(\d+) of 27 read/.exec(document.body.textContent)?.[1] >= 6); await page.click('text=Pause'); await page.waitForSelector('text=Screening is paused'); const n = calls.length; await page.waitForTimeout(300); assert.equal(calls.length, n);
    down = true; await page.click('.actions .main'); await page.waitForSelector('text=No connection to the Claude API', { timeout: 30000 }); down = false; await page.click('.actions .main'); await page.waitForSelector('text=All 27 resumes are accounted for', { timeout: 40000 });
    const t = await count(page); assert.equal(t.Shortlisted, 5); assert.equal(t.Rejected, 5); assert.equal(t['Other Profile'], 5); assert.equal(t['Needs Review'], 1); assert.deepEqual(errors, []);
    return `optional AI method: ${calls.length} simulated requests`;
  },
};
const chosen = process.argv[2] ? [process.argv[2]] : Object.keys(suites);
const res = await Promise.allSettled(chosen.map((s) => suites[s]()));
res.forEach((r, i) => console.log(r.status === 'fulfilled' ? `PASS ${chosen[i]} - ${r.value}` : `FAIL ${chosen[i]} - ${r.reason.stack.slice(0, 1800)}`));
await browser.close(); server.close();
process.exit(res.some((r) => r.status === 'rejected') ? 1 : 0);
