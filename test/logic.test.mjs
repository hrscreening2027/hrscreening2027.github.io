import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';
import { JOB, PEOPLE } from './fixtures.mjs';
const T = new Date(2026, 11, 23);
const an = (o = {}) => ({ ...structuredClone(PEOPLE[0].truth), ...o });
const job = (start, end, o = {}) => ({ title: 'Accountant', company: 'X', country: 'United Arab Emirates', start, end, relevance: 'full', evidence: '', ...o });
const exp = (jobs, o) => L.experience(an({ jobs, ...o }), T);
const setReq = (id, status) => an({ requirements: PEOPLE[0].truth.requirements.map((r) => (r.id === id ? { ...r, status } : r)) });
const rec = (id, a1, o = {}) => ({ id, fileName: `${id}.pdf`, hash: id, order: Number(id.replace(/\D/g, '')) || 0, status: 'done', a1, a2: null, ...o });
const person = (i, months, o = {}) => an({ name: `Person${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}xx`, phone: `05055${String(10000 + i)}`, email: `p${i}@example.com`, jobs: [job(`${2026 - Math.floor(months / 12)}-${String(12 - (months % 12)).padStart(2, '0')}`, 'present')], ...o });

test('experience: counting', () => {
  assert.equal(exp([job('2020-01', '2020-12')]).total.years, 1);
  assert.equal(exp([job('2020-01', '2021-12'), job('2020-01', '2021-12')]).total.years, 2, 'overlap counted once');
  assert.equal(exp([job('2020-01', '2021-06'), job('2021-01', '2021-12')]).total.years, 2, 'part overlap');
  assert.equal(exp([job('2018', '2020')]).total.years, 2, 'years only');
  assert.equal(exp([job('2019', '2019')]).total.years, 0.5, 'same single year');
  assert.equal(exp([job('2025-12', 'present')]).total.years, 1.1);
  assert.equal(exp([job('2020-01', '2022-12', { country: 'India' })]).gcc.years, 0);
  assert.equal(exp([job('2020-01', '2021-12', { relevance: 'none' }), job('2022-01', '2022-12')]).relevant.years, 1);
  const half = exp([job('2020-01', '2021-12', { relevance: 'partial' })]).relevant;
  assert.equal(half.years, 2); assert.equal(half.rated, 1);
});
test('experience: bad and missing dates', () => {
  assert.equal(exp([job('2022-05', '2020-01')]).info.badDates, 1);
  assert.equal(exp([job('', '')]).total.known, false);
  assert.equal(exp([job('', '')], { stated_total_years: 7 }).total.years, 7);
  assert.equal(exp([job('2020-01', '2020-12')], { stated_total_years: 15 }).total.years, 1, 'a claim never replaces complete dates');
  assert.equal(exp([job('garbage', '2020-13')]).total.known, false);
  assert.equal(exp([job('2026-01', '2030-01')]).total.years, 1, 'future is not counted');
  assert.equal(exp([]).total.known, false);
  assert.equal(exp([], { no_experience: true }).total.known, true);
});
test('must have: rejected only when clearly not met', () => {
  assert.equal(L.evaluate(setReq('visa', 'not_met'), JOB, T).group, 'rejected');
  for (const id of ['visa', 'location', 'education', 'soft1']) {
    const e = L.evaluate(setReq(id, 'not_mentioned'), JOB, T);
    assert.equal(e.group, 'matched'); assert.ok(e.incomplete); assert.ok(e.warnings.some((w) => /not mentioned/.test(w)));
  }
  assert.equal(L.evaluate(setReq('cert1', 'not_met'), JOB, T).group, 'matched', 'nice to have never rejects');
  assert.equal(L.evaluate(an({ jobs: [job('2025-01', 'present')] }), JOB, T).group, 'rejected');
  assert.equal(L.evaluate(an({ jobs: [job('2025-01', 'present'), job('', '')] }), JOB, T).group, 'matched', 'an undated job means unsure');
  assert.equal(L.evaluate(an({ jobs: [job('2025-01', 'present')], stated_relevant_years: 6 }), JOB, T).group, 'matched', 'claim conflicts, so ask');
  const g = { ...JOB, gcc: { imp: 'must', min: '2', max: '' } };
  assert.equal(L.evaluate(an({ jobs: [job('2018-01', 'present', { country: '' })] }), g, T).group, 'matched', 'unknown country is not a rejection');
  assert.equal(L.evaluate(an({ jobs: [job('2018-01', 'present', { country: 'India' })] }), g, T).group, 'rejected');
});
test('contradictory readings go to a person', () => {
  assert.equal(L.evaluate(an({ profile_match: 'different' }), JOB, T).group, 'review');
  assert.equal(L.evaluate(an({ jobs: [job('2018-01', 'present', { relevance: 'none' })] }), JOB, T).group, 'review');
});
test('score', () => {
  const all = L.evaluate(an(), JOB, T).score;
  assert.ok(all > 8 && all <= 10);
  const none = an({ jobs: [], requirements: PEOPLE[0].truth.requirements.map((r) => ({ ...r, status: 'not_mentioned' })) });
  assert.equal(L.evaluate(none, JOB, T).score, 1);
  assert.equal(L.evaluate(an({ nationality: 'Nepal' }), JOB, T).score, all, 'nationality never changes the score');
  assert.ok(L.evaluate(setReq('soft1', 'not_mentioned'), JOB, T).score < all);
  const sum = L.evaluate(an(), { ...JOB, gcc: { ...JOB.gcc, imp: 'ignore' } }, T).parts.reduce((s, p) => s + p.weight, 0);
  assert.ok(Math.abs(sum - 100) < 1e-9, 'ignored fields are rebalanced');
  let last = 0;
  for (let y = 1; y < 15; y++) { const s = L.evaluate(an({ jobs: [job(`${2026 - y}-01`, 'present')] }), JOB, T).score; assert.ok(s >= last); last = s; }
});
test('job form checks', () => {
  assert.equal(L.validateJob(JOB).length, 0);
  assert.ok(L.validateJob(L.blankJob()).length >= 2);
  assert.ok(L.validateJob({ ...JOB, shortlist: 0 }).length);
  assert.ok(L.validateJob({ ...JOB, relevant: { imp: 'must', min: 5, max: 3 } }).length);
  assert.ok(L.validateJob({ ...JOB, weights: { relevant: 0, duties: 0, software: 0, gcc: 0, education: 0, total: 0 } }).length);
  assert.notEqual(L.aiSignature(JOB), L.aiSignature({ ...JOB, location: { imp: 'must', text: 'Abu Dhabi' } }));
  assert.equal(L.aiSignature(JOB), L.aiSignature({ ...JOB, shortlist: 50 }));
});
test('AI reply checks', () => {
  assert.equal(L.checkAnalysis(an(), JOB), '');
  assert.ok(L.checkAnalysis(an({ requirements: an().requirements.slice(1) }), JOB));
  assert.ok(L.checkAnalysis(null, JOB));
});
test('shortlist, ties and limits', () => {
  const recs = Array.from({ length: 12 }, (_, i) => rec(`r${i}`, person(i, 60 + i * 3)));
  let r = L.assign(recs, JOB, T);
  assert.equal(r.counts.shortlisted, 5); assert.ok(r.balanced);
  assert.ok(r.ranked.every((x, i, a) => !i || a[i - 1].score >= x.score));
  const same = Array.from({ length: 8 }, (_, i) => rec(`r${i}`, person(i, 60)));
  r = L.assign(same, JOB, T); assert.equal(r.counts.shortlisted, 8); assert.equal(r.tiedAtLimit, 3);
  same[0].pick = false; assert.equal(L.assign(same, JOB, T).counts.shortlisted, 7);
  const nat = { ...JOB, nationality: { on: true, items: ['India'] } };
  recs.forEach((x, i) => { x.a1.nationality = i % 2 ? 'India' : 'Kenya'; });
  r = L.assign(recs, nat, T);
  assert.ok(r.ranked.filter((x) => x.group === 'shortlisted').every((x) => x.an.nationality === 'India'));
  assert.equal(r.counts.rejected, 0);
});
test('duplicates', () => {
  const a = person(1, 80), other = person(2, 80);
  let r = L.assign([rec('1', a, { modified: 1 }), rec('2', { ...a, phone: `+971 ${a.phone.slice(1)}`, email: '' }, { modified: 2 })], JOB, T);
  assert.equal(r.counts.duplicate, 1); assert.equal(r.rows[0].group, 'duplicate', 'newest is kept'); assert.ok(r.balanced);
  r = L.assign([rec('1', a, { modified: 1, keep: 5 }), rec('2', { ...a }, { modified: 2 })], JOB, T);
  assert.equal(r.rows[1].group, 'duplicate', 'your choice wins');
  r = L.assign([rec('1', a), rec('2', { ...other, phone: a.phone, name: 'Zoran Petrov' })], JOB, T);
  assert.equal(r.counts.duplicate, 0, 'different names with a shared phone are both kept'); assert.ok(r.rows[0].warnings.some((w) => /names differ/.test(w)));
  r = L.assign([rec('1', a), { ...rec('2', null), hash: '1' }], JOB, T); assert.equal(r.counts.duplicate, 1);
  const bad = { ...a, requirements: a.requirements.map((q) => (q.id === 'visa' ? { ...q, status: 'not_met' } : q)) };
  r = L.assign([rec('1', a, { modified: 1 }), rec('2', bad, { modified: 9 })], JOB, T); assert.equal(r.rows[0].group, 'shortlisted', 'a suitable copy is not hidden behind a rejected one');
});
test('second check and manual moves', () => {
  const p = person(1, 80), no = { ...p, requirements: p.requirements.map((q) => (q.id === 'visa' ? { ...q, status: 'not_met' } : q)) };
  let r = L.assign([rec('1', no)], JOB, T); assert.equal(L.needsRecheck(r, JOB).length, 1);
  r = L.assign([rec('1', no, { a2: no })], JOB, T); assert.equal(r.rows[0].group, 'rejected'); assert.equal(L.needsRecheck(r, JOB).length, 0);
  r = L.assign([rec('1', no, { a2: p })], JOB, T); assert.equal(r.rows[0].group, 'review'); assert.equal(r.rows[0].score, null);
  r = L.assign([rec('1', no, { a2error: 'busy' })], JOB, T); assert.equal(r.rows[0].group, 'review');
  r = L.assign([rec('1', no, { a2: no, manual: 'matched' })], JOB, T); assert.equal(r.rows[0].group, 'shortlisted'); assert.ok(r.rows[0].score > 1);
});
test('file names', () => {
  const row = (name, f) => ({ score: 8.75, an: { name }, rec: { fileName: f } });
  assert.deepEqual(L.shortlistNames([row('A/B: "C"?', 'x.PDF'), row('', 'my cv.docx'), row('سارة', 'z.jpg')]), ['01_8.8_A B C.PDF', '02_8.8_my cv.docx', '03_8.8_سارة.jpg'].map((s, i) => s.replace('8.8', (8.75).toFixed(1))));
});
