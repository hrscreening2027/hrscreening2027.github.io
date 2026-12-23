// Creates the fictional test resumes in test/samples (never published).
import { chromium } from 'playwright-core';
import { docx } from './docx.mjs';
import CFB from 'cfb';
import { mkdir, rm, writeFile, readFile, utimes } from 'node:fs/promises';
import { PEOPLE, SPECIAL, JOB } from './fixtures.mjs';
const out = 'test/samples';
await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const body = (p) => p.id === '30' ? ['Certificate of Completion', 'This certifies attendance at a two-day seminar.'] : [
  p.name, `Phone: ${p.phone}  Email: ${p.email}`, p.lines.location, p.lines.visa, p.truth.nationality && `Nationality: ${p.truth.nationality}`,
  p.truth.stated_total_years && `${p.truth.stated_total_years} years of experience, including ${p.truth.stated_relevant_years} years in accounting`, 'WORK EXPERIENCE',
  ...p.jobs.flatMap((j) => [`${j.title}, ${j.company}${j.country ? ', ' + j.country : ''}${j.start ? ` (${j.start} to ${j.end})` : ''}`, j.evidence || j.text]),
  p.lines.education, p.lines.cert1, p.lines.skills.length && `Skills: ${p.lines.skills.join(', ')}`, p.more.extra,
  ...(p.more.truth?.people_count === 2 ? ['--------', 'SECOND RESUME: Ben Carter', 'Email: ben.carter@example.com', 'Electrician, Volt Works, 2016 to 2024'] : [])].filter(Boolean);
const html = (p) => `<body style="font:16px Segoe UI;margin:50px;background:#fff">${body(p).map((l, i) => (i ? `<p>${esc(l)}</p>` : `<h1>${esc(l)}</h1>`)).join('')}`;
function doc(lines) { // smallest old-format Word file: one text piece
  const text = Buffer.from(lines.join('\r') + '\r', 'latin1'), at = 0x800;
  const w = Buffer.alloc(Math.max(at + text.length, 8192));
  w.writeUInt16LE(0xa5ec, 0); w.writeUInt16LE(0x00c1, 2); w.writeUInt16LE(0x0200, 10); w.writeUInt32LE(at, 0x18); w.writeUInt32LE(text.length, 0x4c); text.copy(w, at);
  const t = Buffer.alloc(8192); let o = 0;
  const plcHdd = o; for (let i = 0; i < 14; i++, o += 4) t.writeUInt32LE(0, o);
  w.writeUInt32LE(plcHdd, 0xf2); w.writeUInt32LE(0, 0xf6);
  const clx = o; t.writeUInt8(2, o); t.writeUInt32LE(16, o + 1); o += 5;
  t.writeUInt32LE(0, o); t.writeUInt32LE(text.length, o + 4); t.writeUInt16LE(0, o + 8); t.writeUInt32LE((at * 2) | 0x40000000, o + 10); t.writeUInt16LE(0, o + 14); o += 16;
  w.writeUInt32LE(clx, 0x1a2); w.writeUInt32LE(21, 0x1a6);
  const c = CFB.utils.cfb_new(); CFB.utils.cfb_add(c, '/WordDocument', w); CFB.utils.cfb_add(c, '/1Table', t);
  return CFB.write(c, { type: 'buffer' });
}
const b = await chromium.launch({ channel: 'chrome' });
let k = 0;
await Promise.all(Array.from({ length: 5 }, async () => {
  const page = await b.newPage();
  while (k < PEOPLE.length) {
    const p = PEOPLE[k++], f = `${out}/${p.file}`;
    if (p.fmt === 'docx') { const l = body(p); await writeFile(f, await docx(l.slice(2), l.slice(0, 2))); continue; }
    if (p.fmt === 'doc') { await writeFile(f, doc(body(p))); continue; }
    await page.setViewportSize({ width: 900, height: 1100 + Number(p.id) }); // the height identifies pictures in the tests
    await page.setContent(html(p));
    if (p.fmt === 'pdf') { await page.pdf({ path: f, format: 'A4' }); continue; }
    const shot = await page.screenshot({ type: p.fmt === 'png' ? 'png' : 'jpeg' });
    if (p.fmt === 'scan') { await page.setContent(`<img style="width:100%" src="data:image/jpeg;base64,${shot.toString('base64')}">`); await page.waitForFunction(() => document.images[0].complete); await page.pdf({ path: f, format: 'A4' }); } else await writeFile(f, shot);
  }
}));
await b.close();
for (const s of SPECIAL) await writeFile(`${out}/${s.file}`, s.copyOf ? await readFile(`${out}/${PEOPLE.find((p) => p.id === s.copyOf).file}`) : Buffer.from(s.bytes, 'latin1'));
for (const f of ['32 Anita V old resume.docx', '33 Grace Wanjiru copy.pdf']) await utimes(`${out}/${f}`, new Date('2023-01-01'), new Date('2023-01-01')); // older copies
console.log(`${PEOPLE.length + SPECIAL.length} files in ${out}`);
