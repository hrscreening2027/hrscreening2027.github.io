import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { readText } from '../src/rules.js';
import { assign, blankJob } from '../src/logic.js';
import { clientPack, scrub, CLIENT, PRIVATE } from '../src/pack.js';
import { LAYOUTS } from './layouts.mjs';
const T = new Date(2026, 11, 24);
const textOf = async (blob) => { const z = await JSZip.loadAsync(await blob.arrayBuffer()); return (await Promise.all(Object.values(z.files).filter((f) => /document|sheet\d|header|footer/.test(f.name) && !f.name.endsWith('.rels')).map((f) => f.async('string')))).join('\n').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&'); };
const extra = '\nLinkedIn: linkedin.com/in/some-person\nWhatsApp 00971 50 777 6655\nPassport No: N1234567\nwww.some-portfolio.com\nEmirates ID 784-1990-1234567-1';
const job = { ...blankJob(), title: 'Accountant', shortlist: 200, relevant: { imp: 'nice', min: '1', max: '' }, skills: { imp: 'nice', items: ['Leadership'] }, work: { imp: 'nice', items: ['VAT'] } };
const texts = [...new Set(LAYOUTS.filter((l) => l.id !== 'arabic').map((l) => l.text))];
// contact details also hidden inside a duty line, where people sometimes put them
const recs = texts.map((t, i) => ({ id: `r${i}`, hash: `h${i}`, order: i, fileName: `cv${i}.pdf`, path: `cv${i}.pdf`, status: 'done', a1: readText(`${t.replace(/(\n[^\n]*(?:19|20)\d\d[^\n]*\n)/, (m) => `${m}Prepared monthly reports, call me on +971 52 111 2233 or write to secret.mail@example.com for details\n`)}${extra}`, job), a2: null, manual: 'matched', notDup: true }));
const result = assign(recs, job, T);

for (const names of [false, true]) test(`no contact details reach the client (${names ? 'with names' : 'numbers only'})`, async () => {
  const pack = await clientPack(job, result, { names, rating: false, nationality: false }, T);
  assert.equal(pack.count, texts.length); assert.equal(pack.files.length, texts.length + 2);
  const leaks = [];
  for (const f of pack.files.filter((x) => x.name.startsWith(CLIENT))) {
    const t = await textOf(f.blob);
    if (/@/.test(t) || /linkedin|whatsapp|portfolio\.com/i.test(t)) leaks.push(`${f.name}: ${/.{30}(?:@|linkedin|whatsapp|portfolio\.com).{20}/i.exec(t)?.[0]}`);
    for (const m of t.matchAll(/(?:\+|00)?\d[\d ()/-]{7,}\d/g)) if (m[0].replace(/\D/g, '').length >= 9 && !/^(?:\d\d\/)?(?:19|20)\d\d\D+(?:\d\d\/)?(?:19|20)\d\d$/.test(m[0]) && !/^\d\d\/\d\d\/\d{4}$/.test(m[0])) leaks.push(`${f.name}: number ${m[0]}`);
    if (/N1234567|784-1990/.test(t)) leaks.push(`${f.name}: ID number`);
    assert.ok(!/\b(?:rating|match with your)\b/i.test(t)); assert.ok(!/Nationality/i.test(t), f.name);
    if (!names) for (const r of [result.ranked[Number(/Candidate (\d+)/.exec(f.name)?.[1]) - 1]].filter(Boolean)) for (const w of (r.an.name || '').split(/\s+/).filter((x) => x.length > 3)) if (new RegExp(`\\b${w}\\b`, 'i').test(`${t} ${f.name}`)) leaks.push(`${f.name}: name ${w}`);
  }
  assert.deepEqual(leaks, []);
  const own = await textOf(pack.files.find((f) => f.name.startsWith(PRIVATE)).blob);
  for (const r of result.rows) { assert.ok(own.includes(r.an.name), r.an.name); if (r.an.email) assert.ok(own.includes(r.an.email)); if (r.an.phone) assert.ok(own.includes(r.an.phone)); }
});
test('useful text stays', () => {
  const an = { name: 'Asha Rao', email: 'a@b.com', phone: '0501234567' };
  assert.equal(scrub('Handled 2018 - 2020 audits, saved AED 1,200,000 and led 12 staff', an, true), 'Handled 2018 - 2020 audits, saved AED 1,200,000 and led 12 staff');
  assert.equal(scrub('Worked 01/2019 - 06/2021 on ISO 45001 at Rao Traders', an, false), 'Worked 01/2019 - 06/2021 on ISO 45001 at Rao Traders');
  assert.equal(scrub('Mobile: 050 123 4567 | Email: a@b.com | Dubai', an, true), 'Dubai');
});
