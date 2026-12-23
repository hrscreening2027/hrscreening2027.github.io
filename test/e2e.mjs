// Drives the real app in Chrome. The Claude API is simulated, so this checks the app and not the AI's judgement.
// Usage: node test/e2e.mjs [samples|bulk|screens]
import { chromium } from 'playwright-core';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFile, readdir, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { PEOPLE, SPECIAL, JOB } from './fixtures.mjs';
import { docx } from './docx.mjs';
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = http.createServer(async (q, s) => { const f = q.url === '/' ? '/index.html' : q.url.split('?')[0]; try { const b = await readFile(`.${f}`); s.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'text/plain' }); s.end(b); } catch { s.writeHead(404); s.end(); } });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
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
  await page.goto(url); await page.waitForSelector('text=First time here?');
  return { page, ctx, errors, calls };
}
const truth = (c) => { assert.ok(c.person, `unknown resume: ${c.text.slice(0, 80)}`); return { data: c.second ? { ...c.person.truth, ...c.person.truth2 } : c.person.truth }; };
const setKey = async (page, key = 'sk-ant-test') => { await page.click('#settings'); await page.fill('#api-key', key); await page.click('dialog button.main'); };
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

const suites = {
  async samples() {
    const { page, errors, calls } = await open({ reply: truth });
    assert.ok(await page.locator('#steps button', { hasText: 'Resumes' }).isDisabled(), 'resumes step is locked until requirements exist');
    await page.click('.actions .main'); assert.match(await page.locator('[role=alert]').textContent(), /job title/);
    await fillJob(page); await page.click('.actions .main');
    await upload(page, sampleFiles.map((f) => `test/samples/${f}`));
    await page.waitForSelector(`text=${sampleFiles.length} files uploaded`);
    await page.click('.actions >> text=Continue');
    await page.waitForSelector('text=Check before you start'); await page.screenshot({ path: 'test/output/confirm.png', fullPage: true });
    await page.click('text=Start screening'); await page.waitForSelector('dialog[open]'); // asks for the key first
    await page.fill('#api-key', 'sk-ant-bad'); await page.click('dialog button.main'); await page.waitForSelector('text=The API key is not correct');
    await page.fill('#api-key', 'sk-ant-test'); await page.click('dialog button.main'); await page.waitForSelector('dialog', { state: 'hidden' });
    await page.click('text=Start screening'); await page.waitForSelector('text=All 38 resumes are accounted for', { timeout: 40000 });
    await page.screenshot({ path: 'test/output/results.png', fullPage: true });
    const recs = await db(page, () => new Promise((ok) => { const r = indexedDB.open('accel-hr-screening'); r.onsuccess = () => { const q = r.result.transaction('records').objectStore('records').getAll(); q.onsuccess = () => ok(q.result.map((x) => ({ f: x.fileName, a2: !!x.a2, err: x.error }))); }; }));
    // group of every file, read from the screen
    const seen = {};
    for (const g of ['Shortlisted', 'Matched, not shortlisted', 'Needs Review', 'Rejected', 'Other Profile', 'Duplicate', 'Failed to Read']) {
      await page.locator('.groups button', { hasText: new RegExp(`^\\d+${g}$`) }).click();
      for (const i of await page.locator('tbody .link').all()) { await i.click(); const f = (await page.locator('dialog p.small').last().textContent()).replace(/^File: /, ''); seen[f] = g; await page.click('dialog >> text=Close'); }
    }
    const want = { top: ['Shortlisted'], matched: ['Matched, not shortlisted'], review: ['Needs Review'], rejected: ['Rejected'], other: ['Other Profile'], duplicate: ['Duplicate'], failed: ['Failed to Read'] };
    const wrong = [...PEOPLE, ...SPECIAL].filter((p) => !want[p.group].includes(seen[p.file]) && !(p.id === '05' && seen[p.file] === 'Duplicate')).map((p) => `${p.file}: expected ${p.group}, got ${seen[p.file]}`);
    assert.deepEqual(wrong, []);
    assert.equal(Object.keys(seen).length, 38);
    for (const p of PEOPLE.filter((x) => ['rejected', 'other'].includes(x.group))) assert.ok(recs.find((r) => r.f === p.file).a2, `${p.file} was not checked twice`);
    assert.equal(calls.filter((c) => c.person?.id === '05').length, 1, 'an identical file is read once');
    // old Word, header and table text really reached the AI
    assert.match(calls.find((c) => c.person?.name === 'Hannah Weldu').text, /Red Sea Imports/); assert.match(calls.find((c) => c.person?.name === 'Omar Haddadin').text, /omar.haddadin@example.com[\s\S]*Gulf Harbour/);
    assert.ok(!calls.some((c) => /\.pdf|\.docx/i.test(c.text)), 'file names are not sent');
    // no ratings outside matched groups, warnings shown
    await page.locator('.groups button').first().click();
    const rows = await rowsOf(page);
    for (const r of rows) assert.equal(!!r.score, ['Shortlisted', 'Matched'].includes(r.group), `${r.name} ${r.group}`);
    for (const p of PEOPLE.filter((x) => x.more.expectWarn)) { await page.fill('[type=search]', p.name); await page.locator('tbody .link').first().click(); assert.match(await page.locator('dialog ul.warn').textContent(), new RegExp(p.more.expectWarn), p.name); await page.click('dialog >> text=Close'); }
    assert.equal(await page.evaluate(() => window.hacked), undefined, 'text in a resume cannot run as code');
    // original resume beside the findings
    await page.fill('[type=search]', 'Bilal'); await page.locator('tbody .link').first().click(); await page.waitForSelector('.orig img'); assert.ok(await page.waitForFunction(() => document.querySelector('.orig img').naturalWidth > 100)); await page.click('dialog >> text=Close');
    await page.fill('[type=search]', 'Omar'); await page.locator('tbody .link').first().click(); await page.waitForSelector('.orig pre'); assert.match(await page.locator('.orig pre').textContent(), /Gulf Harbour/); await page.screenshot({ path: 'test/output/details.png' }); await page.click('dialog >> text=Close');
    await page.fill('[type=search]', 'Suresh'); await page.locator('tbody .link').first().click(); await page.waitForSelector('.orig iframe'); await page.click('dialog >> text=Close'); await page.fill('[type=search]', '');
    // manual move is rated, and undo works
    await page.fill('[type=search]', 'Priya'); await page.locator('tbody .link').first().click(); await page.getByLabel('Move to another group').selectOption('matched'); await page.waitForSelector('dialog .score'); await page.click('text=Undo my move'); await page.waitForSelector('dialog .score', { state: 'detached' }); await page.click('dialog >> text=Close'); await page.fill('[type=search]', '');
    // save, twice, into a real folder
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
    // everything survives a reload
    await page.reload(); await page.waitForSelector('text=All 38 resumes are accounted for');
    assert.deepEqual(errors, []);
    return '38 sample files: every one in the expected group';
  },

  async bulk() {
    // 200 resumes with speed limits, server errors, a lost connection, a pause and a closed tab along the way
    const people = Array.from({ length: 200 }, (_, i) => ({ ...PEOPLE[[0, 7, 21, 16, 9][i % 5]], i }));
    const files = await Promise.all(people.map(async (p) => ({ name: `cv ${p.i}.docx`, mimeType: '', buffer: await docx([`Resume number #${p.i}#`, `${'Accounts work. '.repeat(30)}`], [`Person ${p.i}`]) })));
    let down = false, peak = 0, live = 0; const limited = new Set();
    const letters = (i) => String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26));
    const { page, ctx, errors, calls } = await open({ noFolder: true, reply: async (c) => {
      const i = Number(/#(\d+)#/.exec(c.text)[1]); c.person = null;
      if (down) return { abort: true };
      peak = Math.max(peak, ++live); await new Promise((r) => setTimeout(r, 25)); live--;
      if (i % 40 === 3 && !limited.has(i)) { limited.add(i); return { status: 429, headers: { 'retry-after': '0' }, json: { type: 'error', error: { type: 'rate_limit_error', message: 'slow' } } }; }
      if (i % 50 === 4 && !limited.has(i)) { limited.add(i); return { status: 500, headers: { 'retry-after': '0' }, json: { type: 'error', error: { type: 'api_error', message: 'x' } } }; }
      if (i % 60 === 5 && !limited.has(i)) { limited.add(i); return { stop: 'schema_enforcement_failed', data: '{"cut' }; }
      if (i === 77) return { stop: 'refusal', data: '' };
      const t = people[i].truth; return { data: { ...t, name: `Zed${letters(i)} Q${letters(i)}`, email: `p${i}@example.com`, phone: `05010${String(10000 + i)}` } };
    } });
    await fillJob(page, { ...JOB, shortlist: 20 }); await page.click('.actions .main');
    await page.evaluate(() => {});
    await upload(page, files); await page.waitForSelector('text=200 files uploaded', { timeout: 30000 });
    await setKey(page); await page.waitForSelector('dialog', { state: 'hidden' }); await page.click('.actions >> text=Continue'); await page.click('text=Start screening');
    await page.waitForFunction(() => +/(\d+) of 200 read/.exec(document.body.textContent)?.[1] >= 25); await page.click('text=Pause'); await page.waitForSelector('text=Screening is paused');
    const n1 = calls.length; await page.waitForTimeout(400); assert.equal(calls.length, n1, 'nothing is sent while paused');
    await page.click('text=Resume >> nth=-1');
    await page.waitForFunction(() => +/(\d+) of 200 read/.exec(document.body.textContent)?.[1] >= 60);
    page.on('dialog', (d) => d.accept()); await page.reload(); // like closing the tab in the middle
    await page.waitForSelector('text=Screening is paused'); down = true; await page.click('.actions .main'); await page.waitForSelector('text=No connection to the Claude API', { timeout: 30000 }); down = false;
    await page.click('.actions .main'); await page.waitForSelector('text=All 200 resumes are accounted for', { timeout: 60000 });
    const t = await count(page); const sum = Object.entries(t).filter(([k]) => k !== 'All').reduce((a, [, v]) => a + v, 0);
    assert.equal(sum, 200); assert.equal(t['Failed to Read'], 1, JSON.stringify(t)); assert.equal(t['Other Profile'], 39); assert.equal(t.Rejected, 40); assert.ok(t.Shortlisted >= 20); assert.equal(t.Duplicate, 0); assert.ok(peak <= 5);
    const first = calls.filter((c) => !c.second).length; assert.ok(first < 225, `finished work was read again (${first})`);
    // browsers without folder saving get a ZIP
    await page.click('text=Save Shortlist'); const [d] = await Promise.all([page.waitForEvent('download'), page.click('text=Save anyway')]);
    const z = await JSZip.loadAsync(await readFile(await d.path())); assert.equal(Object.values(z.files).filter((f) => !f.dir).length, t.Shortlisted + 1);
    await page.screenshot({ path: 'test/output/bulk.png' }); assert.deepEqual(errors, []);
    return `200 files: ${JSON.stringify(t)}, ${calls.length} requests`;
  },

  async screens() {
    const pick = ['01', '06', '08', '18', '22', '32'];
    const { page, errors, calls } = await open({ reply: (c) => {
      if (/hiring form/.test(c.body.system[0].text)) return { data: { title: 'HSE Manager', similar: ['Safety Manager'], total_min: 8, total_max: null, relevant_min: 5, gcc_min: null, visa: [], location: 'Dubai', education: "Bachelor's degree", certificates: ['NEBOSH'], software: [], duties: ['Site inspections'], other: [], must_have: ['relevant', 'certificates'] } };
      const t = truth(c).data, ids = c.body.output_config.format.schema.properties.requirements.items.properties.id.enum;
      return { data: { ...t, requirements: ids.map((id) => t.requirements.find((r) => r.id === id) || { id, status: 'met', evidence: '', note: '' }) } };
    } });
    await setKey(page); await page.waitForSelector('dialog', { state: 'hidden' });
    await page.click('text=Fill from job description'); await page.getByLabel('Job description', { exact: true }).fill('We need an HSE Manager'); await page.click('text=Fill in the form'); await page.waitForSelector('dialog', { state: 'hidden' });
    assert.equal(await page.getByLabel('Job title', { exact: true }).inputValue(), 'HSE Manager'); assert.ok(await page.locator('input[name=imp-certificates][value=must]').isChecked());
    await page.click('text=Save this position'); await page.click('text=Start a blank form'); await fillJob(page, { ...JOB, shortlist: 2 }); await page.click('text=Save this position'); await page.waitForSelector('text=Saved. Open "Accountant"');
    await page.screenshot({ path: 'test/output/job.png', fullPage: true });
    await page.getByLabel('Open a saved position').selectOption({ label: 'HSE Manager' }); assert.equal(await page.getByLabel('Job title', { exact: true }).inputValue(), 'HSE Manager');
    await page.getByLabel('Open a saved position').selectOption({ label: 'Accountant' }); await page.waitForTimeout(350); await page.reload();
    assert.equal(await page.getByLabel('Job title', { exact: true }).inputValue(), 'Accountant', 'the form is kept after a reload');
    await page.click('.actions .main'); const paths = PEOPLE.filter((p) => pick.includes(p.id)).map((p) => `test/samples/${p.file}`);
    await upload(page, paths); await page.waitForSelector('text=6 files uploaded'); await upload(page, paths); await page.waitForSelector('text=6 already in the list'); await page.screenshot({ path: 'test/output/files.png' });
    await page.click('.actions >> text=Continue'); await page.click('text=Start screening'); await page.waitForSelector('text=All 6 resumes are accounted for');
    // duplicates: choose the other copy
    await page.locator('.groups button', { hasText: 'Duplicate' }).click(); await page.locator('tbody .link').click(); const f = await page.locator('dialog p.small').last().textContent(); await page.click('text=Keep this one instead'); await page.waitForSelector('text=Keep this one instead', { state: 'detached' }); await page.click('dialog >> text=Close'); await page.locator('tbody .link').click(); assert.notEqual(await page.locator('dialog p.small').last().textContent(), f); await page.click('text=Not a duplicate'); await page.click('dialog >> text=Close'); assert.equal((await count(page)).Duplicate, 0);
    // tick and untick
    await page.locator('.groups button').first().click(); const before = (await count(page)).Shortlisted; await page.locator('tbody input:checked').first().click(); await page.waitForFunction((b) => +[...document.querySelectorAll('.groups button')].find((x) => x.lastChild.textContent === 'Shortlisted').firstChild.textContent === b - 1, before); await page.click('text=Select the top 2 again');
    // shortlist size changes without reading again; a new requirement reads again without uploading
    let n = calls.length; await page.click('#steps >> text=Requirements'); await page.getByLabel('Number of candidates to shortlist').fill('1'); await page.click('#steps >> text=Results'); await page.waitForSelector('text=1 candidate shortlisted'); assert.equal(calls.length, n);
    await page.click('#steps >> text=Requirements'); await page.getByLabel('Other requirements', { exact: true }).fill('UAE driving licence'); await page.keyboard.press('Enter'); await page.click('.actions >> text=Continue'); await page.waitForSelector('text=The requirements changed'); await page.click('#steps >> text=Results'); await page.waitForSelector('text=These results are for the earlier requirements'); await page.click('text=Screen again'); await page.click('text=Start screening'); await page.waitForSelector('text=All 6 resumes are accounted for'); assert.ok(calls.length >= n + 6);
    // phone width
    await page.setViewportSize({ width: 390, height: 800 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scrolling'); await page.setViewportSize({ width: 1360, height: 900 });
    await page.click('#settings'); await page.screenshot({ path: 'test/output/settings.png' }); await page.click('dialog >> text=Clear all data'); await page.click('dialog >> text=Clear all data >> nth=-1'); await page.waitForSelector('text=Who are you hiring?'); await page.waitForTimeout(300);
    assert.equal(await page.getByLabel('Job title', { exact: true }).inputValue(), ''); assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
    assert.deepEqual(errors, []);
    return 'forms, saved positions, duplicates, re-screening and clearing data';
  },
};
const chosen = process.argv[2] ? [process.argv[2]] : Object.keys(suites);
const res = await Promise.allSettled(chosen.map((s) => suites[s]()));
res.forEach((r, i) => console.log(r.status === 'fulfilled' ? `PASS ${chosen[i]} - ${r.value}` : `FAIL ${chosen[i]} - ${r.reason.stack.slice(0, 1800)}`));
await browser.close(); server.close();
process.exit(res.some((r) => r.status === 'rejected') ? 1 : 0);
