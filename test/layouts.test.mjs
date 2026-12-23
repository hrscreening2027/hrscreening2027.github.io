import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from '../src/rules.js';
import { evaluate } from '../src/logic.js';
import { LAYOUTS } from './layouts.mjs';
const T = new Date(2026, 11, 23);
for (const l of LAYOUTS) test(l.id, () => {
  const an = readText(l.text, l.job), e = evaluate(an, l.job, T), w = l.want, problems = [];
  // the final group also counts the second look, exactly as in the app
  const e2 = evaluate(readText(l.text, l.job, { second: true }), l.job, T);
  const group = ['rejected', 'other'].includes(e.group) && e2.group !== e.group ? 'review' : e.group;
  if (![w.group].flat().includes(group)) problems.push(`group ${group} (${e.reason}) wanted ${w.group}`);
  if (w.rel && !(e.exp.relevant.years >= w.rel[0] && e.exp.relevant.years <= w.rel[1])) problems.push(`relevant years ${e.exp.relevant.years} wanted ${w.rel}`);
  for (const k of ['name', 'email']) if (w[k] && an[k].replace(/ [A-Z]\. /, ' ') !== w[k]) problems.push(`${k} "${an[k]}" wanted "${w[k]}"`);
  if (w.nat && an.nationality !== w.nat) problems.push(`nationality ${an.nationality}`);
  if (w.partial && an.profile_match !== 'partial') problems.push(`profile ${an.profile_match}`);
  for (const r of an.requirements) if (w[r.id] && r.status !== w[r.id]) problems.push(`${r.id} ${r.status} "${r.evidence}" wanted ${w[r.id]}`);
  assert.deepEqual(problems, [], JSON.stringify(an.jobs.map((j) => [j.title, j.company, j.country, j.start, j.end, j.relevance])));
});
