// Pure screening rules. No browser or network code here, so every rule can be tested.
// The AI only reads the resume. Grouping, experience and scores are all calculated here.

export const GCC = ['United Arab Emirates', 'Saudi Arabia', 'Qatar', 'Kuwait', 'Bahrain', 'Oman'];
export const EXP_KEYS = ['relevant', 'current', 'total', 'gcc'];
export const LIST_KEYS = ['work', 'duties', 'skills', 'software', 'education', 'certificates', 'visa', 'location', 'other'];
export const DEFAULT_WEIGHTS = { relevant: 30, duties: 25, work: 20, skills: 15, current: 15, level: 15, software: 15, gcc: 10, education: 10, total: 10 };
export const WEIGHT_LABELS = {
  relevant: 'Relevant experience', duties: 'Responsibilities', software: 'Software skills',
  work: 'Work background', skills: 'Skills', current: 'Years in current company', level: 'Job level (senior, manager)',
  gcc: 'GCC experience', education: 'Education and certificates', total: 'Total experience',
};
export const GROUPS = {
  shortlisted: 'Shortlisted', matched: 'Matched, not shortlisted', review: 'Needs Review',
  rejected: 'Rejected', other: 'Other Profile', duplicate: 'Duplicate', failed: 'Failed to Read',
};
const EXP_LABELS = { total: 'total experience', relevant: 'relevant experience', gcc: 'GCC experience', current: 'time in the current company' };

export function blankJob() {
  const exp = (imp) => ({ imp, min: '', max: '' });
  return {
    id: '', title: '', similar: [],
    total: exp('nice'), relevant: exp('must'), gcc: exp('nice'), current: exp('ignore'),
    work: { imp: 'nice', items: [] }, skills: { imp: 'nice', items: [] },
    visa: { imp: 'ignore', items: [] }, location: { imp: 'ignore', text: '' },
    education: { imp: 'ignore', text: '' }, certificates: { imp: 'nice', items: [] },
    software: { imp: 'nice', items: [] }, duties: { imp: 'nice', items: [] },
    other: { imp: 'nice', items: [] }, nationality: { on: false, items: [] },
    shortlist: 10, weights: { ...DEFAULT_WEIGHTS },
  };
}

/** Adds boxes that did not exist yet when a position was saved. */
export function upgradeJob(old) {
  const b = blankJob();
  return { ...b, ...old, weights: { ...b.weights, ...old?.weights } };
}

const hasMin = (f) => Number(f.min) > 0;
const hasMax = (f) => Number(f.max) > 0;
const hasContent = (job, k) => {
  const f = job[k];
  if (EXP_KEYS.includes(k)) return hasMin(f) || hasMax(f);
  return f.items ? f.items.length > 0 : !!f.text.trim();
};

/** Requirements the AI must look for. Importance is not sent to the AI, so it cannot sway the reading. */
export function requirementList(job) {
  const out = [];
  const on = (k) => job[k].imp !== 'ignore' && hasContent(job, k);
  if (on('visa')) out.push({ id: 'visa', field: 'visa', text: `Visa status is one of: ${job.visa.items.join(', ')}` });
  if (on('location')) out.push({ id: 'location', field: 'location', text: `Current location: ${job.location.text.trim()}` });
  if (on('education')) out.push({ id: 'education', field: 'education', text: `Education: ${job.education.text.trim()}` });
  for (const [k, prefix, label] of [['certificates', 'cert', 'Certificate'], ['software', 'soft', 'Software skill'],
    ['duties', 'duty', 'Has done this work'], ['other', 'other', 'Other requirement'], ['skills', 'skill', 'Skill'], ['work', 'field', 'Work background in the jobs']]) {
    if (on(k)) job[k].items.forEach((t, i) => out.push({ id: `${prefix}${i + 1}`, field: k, text: `${label}: ${t}` }));
  }
  return out;
}

/** Changes only when the AI would need to read the resumes again. */
export const aiSignature = (job) =>
  JSON.stringify([job.engine || 'free', job.title.trim().toLowerCase(), job.similar.map((s) => s.toLowerCase()), requirementList(job).map((r) => [r.id, r.text])]);

export function validateJob(job) {
  const errors = [];
  if (!job.title.trim()) errors.push('Enter the job title.');
  const keys = [...EXP_KEYS, ...LIST_KEYS];
  if (!keys.some((k) => job[k].imp === 'must' && hasContent(job, k))) errors.push('Fill in at least one requirement and mark it Must Have.');
  for (const k of EXP_KEYS) {
    const f = job[k];
    if (Number(f.min) < 0 || Number(f.max) < 0) errors.push(`The years for ${EXP_LABELS[k]} cannot be negative.`);
    if (f.imp !== 'ignore' && hasMin(f) && hasMax(f) && Number(f.max) < Number(f.min)) errors.push(`The maximum for ${EXP_LABELS[k]} is lower than the minimum.`);
  }
  if (!(Number.isInteger(Number(job.shortlist)) && Number(job.shortlist) >= 1)) errors.push('Enter how many candidates to shortlist (1 or more).');
  if (Object.values(job.weights).some((w) => !(Number(w) >= 0))) errors.push('Rating weights must be 0 or more.');
  else if (activeWeights(job).length === 0) errors.push('At least one rated requirement needs a weight above 0.');
  return errors;
}

function activeWeights(job) {
  const w = job.weights;
  return Object.keys(DEFAULT_WEIGHTS).filter((k) => {
    if (!(Number(w[k]) > 0)) return false;
    if (['total', 'relevant', 'gcc'].includes(k)) return job[k].imp !== 'ignore';
    if (k === 'level') return levelOf(job.title) >= 3;
    if (k === 'education') return ['education', 'certificates'].some((f) => job[f].imp !== 'ignore' && hasContent(job, f));
    return job[k].imp !== 'ignore' && hasContent(job, k);
  });
}

// ---------- Experience ----------

function parseMonth(text, isEnd, now) {
  const t = String(text || '').trim().toLowerCase();
  if (isEnd && t === 'present') return { m: now.y * 12 + now.m, approx: false };
  const x = /^(\d{4})(?:-(\d{1,2}))?$/.exec(t);
  if (!x || +x[1] < 1950 || +x[1] > (isEnd ? 2100 : now.y + 1)) return null;
  if (x[2]) {
    if (+x[2] < 1 || +x[2] > 12) return null;
    return { m: +x[1] * 12 + (+x[2] - 1), approx: false };
  }
  // Only a year is given: use the middle of the year, so "2018 - 2020" counts as two years.
  return { m: +x[1] * 12 + (isEnd ? 5 : 6), approx: true };
}

const years = (months) => Math.round((months / 12) * 10) / 10;

// ---------- Job level ----------

const LEVEL_WORD = { 1: 'trainee or assistant', 2: 'regular', 3: 'senior or supervisor', 4: 'manager', 5: 'head or director' };
/** 1 trainee or assistant, 2 regular, 3 senior or supervisor, 4 manager, 5 head or director. */
export function levelOf(title) {
  const t = String(title || '').toLowerCase(), has = (re) => new RegExp(`(?<![a-z])(?:${re})(?![a-z])`).test(t);
  if (has('intern|internship|trainee|apprentice')) return 1;
  if (has('chief (?!accountant|cook|engineer)|ceo|cfo|coo|cto|cmo|chro|director|vice president|vp|president|head of|general manager|gm|head') && !has('assistant|deputy|head (?:cashier|waiter|cook|nurse)')) return 5;
  if (has('(?:assistant|deputy|asst\\.?) (?:[a-z]+ )?(?:manager|director|head|gm|general manager)')) return 3;
  if (has('executive assistant|personal assistant')) return 2;
  if (has('manager|principal|chief')) return 4;
  if (has('assistant|asst|junior|jr|helper')) return 1;
  if (has('senior|sr|supervisor|lead|leader|foreman|in[- ]?charge|superintendent|specialist')) return 3;
  return 2;
}

// ---------- Current company ----------

const PLACE_WORDS = /\b(?:llc|l\.l\.c|ltd|limited|pvt|private|fzco|fze|fzc|fz|co|company|group|inc|est|establishment|dmcc|psc|pjsc|dubai|abu dhabi|sharjah|ajman|uae|u\.a\.e|united arab emirates|the|and)\b/g;
const sameFirm = (a, b) => { const k = (s) => String(s || '').toLowerCase().replace(PLACE_WORDS, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); const x = k(a), y = k(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) > 5 && (x.startsWith(`${y} `) || y.startsWith(`${x} `)))); };
/** Time in the present company. Promotions inside the same company are counted together. */
function currentCompany(jobs, now) {
  const at = jobs.map((j) => ({ j, s: parseMonth(j.start, false, now), e: parseMonth(j.end, true, now) }));
  const nowM = now.y * 12 + now.m, open = at.filter((x) => x.j.end === 'present');
  const stay = (first) => {
    let from = first.s.m, unsure = false, grew = true;
    while (grew) {
      grew = false;
      for (const x of at) {
        if (x === first || !x.s || !x.e || x.s.m >= from || x.e.m < from - 2) continue;
        if (sameFirm(x.j.company, first.j.company)) { from = x.s.m; grew = true; } else if (!x.j.company || !first.j.company || x.j.company_guess || first.j.company_guess) unsure = true;
      }
    }
    return { from, unsure };
  };
  const none = { years: 0, rated: 0, known: false, claimed: null, fromClaim: false, undated: 0, company: '' };
  const dated = open.filter((x) => x.s);
  if (!dated.length) {
    const last = at.filter((x) => x.s && x.e && x.j.end !== 'present').sort((a, b) => b.e.m - a.e.m)[0];
    if (open.length || !last) return { ...none, company: open[0]?.j.company || '', why: 'The start date in the current company is not clear' };
    return { ...none, why: `No current job is shown. The last one was ${last.j.company || last.j.title} for ${years(last.e.m - stay(last).from + 1)} years` };
  }
  const best = dated.map((x) => ({ x, ...stay(x) })).sort((a, b) => a.from - b.from)[0], y = years(Math.max(1, nowM - best.from + 1));
  return { years: y, rated: y, known: true, claimed: null, fromClaim: false, undated: best.unsure ? 1 : 0, company: best.x.j.company, several: dated.length > 1 && dated.some((x) => !sameFirm(x.j.company, best.x.j.company)) };
}

/** Counts each calendar month once, so overlapping jobs are never added twice. */
export function experience(an, today = new Date()) {
  const now = { y: today.getFullYear(), m: today.getMonth() };
  const nowM = now.y * 12 + now.m;
  const total = new Set(), relevantAny = new Set(), gcc = new Set(), weight = new Map();
  const info = { undated: 0, undatedRelevant: 0, undatedGcc: 0, approx: false, unknownCountry: 0, badDates: 0 };
  for (const j of an.jobs) {
    const isGcc = GCC.includes(j.country);
    const s = parseMonth(j.start, false, now);
    let e = parseMonth(j.end, true, now);
    if (!s || !e) {
      info.undated++;
      if (j.relevance !== 'none') info.undatedRelevant++;
      if (isGcc || !j.country) info.undatedGcc++;
      continue;
    }
    let from = s.m;
    if (e.m < from && s.approx && e.approx && Math.floor(e.m / 12) === Math.floor(from / 12)) from = e.m - 5;
    const to = Math.min(e.m, nowM);
    if (to < from) { info.badDates++; info.undated++; if (j.relevance !== 'none') info.undatedRelevant++; if (isGcc || !j.country) info.undatedGcc++; continue; }
    if (s.approx || e.approx) info.approx = true;
    if (!j.country) info.unknownCountry++;
    for (let m = from; m <= to; m++) {
      total.add(m);
      if (isGcc) gcc.add(m);
      if (j.relevance !== 'none') {
        relevantAny.add(m);
        weight.set(m, Math.max(weight.get(m) || 0, j.relevance === 'full' ? 1 : 0.5));
      }
    }
  }
  const relWeighted = [...weight.values()].reduce((a, b) => a + b, 0);
  const pick = (calcMonths, stated, undated, ratedMonths = calcMonths) => {
    const calc = years(calcMonths);
    const claimed = typeof stated === 'number' && stated > 0 ? stated : null;
    // The resume's own claim is used only when some job dates are missing.
    if (undated > 0 && claimed !== null && claimed > calc) return { years: claimed, rated: claimed, known: true, claimed, fromClaim: true, undated };
    const known = calcMonths > 0 || (an.jobs.length > 0 && undated === 0) || an.jobs.length === 0 && claimed === null && an.no_experience === true;
    if (!known && claimed !== null) return { years: claimed, rated: claimed, known: true, claimed, fromClaim: true, undated: 1 };
    return { years: calc, rated: years(ratedMonths), known, claimed, fromClaim: false, undated };
  };
  return {
    total: pick(total.size, an.stated_total_years, info.undated),
    relevant: pick(relevantAny.size, an.stated_relevant_years, info.undatedRelevant, relWeighted),
    gcc: pick(gcc.size, an.stated_gcc_years, info.undatedGcc + info.unknownCountry),
    current: currentCompany(an.jobs, now),
    info,
  };
}

/** Is an experience requirement met? "unsure" is a warning and never a rejection. */
function checkYears(e, f, approx) {
  const min = Number(f.min) || 0, max = Number(f.max) || 0;
  if (!e.known) return 'not_mentioned';
  if (min && e.years < min) {
    const margin = approx ? 1 : 0.1;
    if (e.undated > 0 || (e.claimed !== null && e.claimed >= min) || e.years >= min - margin) return 'unsure';
    return 'below';
  }
  if (min && approx && e.years < min + 0.5) return 'unsure'; // only years are given, so the true figure may be lower
  if (max && e.years > max) return e.years <= max + (approx ? 1 : 0.1) || e.fromClaim ? 'unsure' : 'above';
  return 'met';
}

function yearsRatio(e, f, fallbackTarget) {
  if (!e.known) return 0;
  const min = Number(f.min) || 0;
  if (!min) return Math.min(1, e.rated / fallbackTarget);
  if (e.rated < min) return 0.7 * (e.rated / min);
  return 0.7 + 0.3 * Math.min(1, (e.rated - min) / Math.max(min, 3));
}

// ---------- One resume ----------

const POINTS = { met: 1, partial: 0.5, not_met: 0, not_mentioned: 0 };

export function evaluate(an, job, today = new Date()) {
  const exp = experience(an, today);
  const reqs = requirementList(job).map((r) => ({ ...r, ...(an.requirements.find((x) => x.id === r.id) || { status: 'not_mentioned', evidence: '', note: '' }) }));
  const reasons = [], warnings = [], gaps = [];
  let incomplete = false;

  for (const k of EXP_KEYS) {
    const f = job[k];
    if (f.imp === 'ignore' || (k === 'current' && !hasContent(job, k))) continue;
    const r = checkYears(exp[k], f, exp.info.approx);
    const need = [hasMin(f) ? `at least ${f.min}` : '', hasMax(f) ? `at most ${f.max}` : ''].filter(Boolean).join(' and ');
    const label = EXP_LABELS[k];
    if (r === 'not_mentioned') { incomplete ||= f.imp === 'must'; warnings.push(k === 'current' ? `${exp.current.why} - please confirm` : `${cap(label)} cannot be worked out from the resume - please confirm`); }
    else if (r === 'unsure') warnings.push(`${cap(label)} is about ${exp[k].years} years, needed ${need} - please confirm`);
    else if (r !== 'met') {
      const text = `${cap(label)} is ${exp[k].years} years, needed ${need}`;
      (f.imp === 'must' ? reasons : gaps).push(text);
    }
    if (exp[k].fromClaim && r !== 'unsure') warnings.push(`${cap(label)} is the candidate's own claim; some job details are missing`);
  }
  for (const r of reqs) {
    const must = job[r.field].imp === 'must';
    if (r.status === 'not_met') (must ? reasons : gaps).push(`${r.text} - not met${r.note ? ` (${r.note})` : ''}`);
    else if (r.status === 'not_mentioned') {
      if (must) { incomplete = true; warnings.push(`${r.text} - not mentioned, please confirm`); } else gaps.push(`${r.text} - not mentioned`);
    } else if (r.status === 'partial') (must ? warnings : gaps).push(`${r.text} - partly met${r.note ? ` (${r.note})` : ''}`);
  }
  if (job.current.imp !== 'ignore' && hasContent(job, 'current') && exp.current.several) warnings.push('More than one job is marked as current - please confirm');
  // A lower job level is a warning, never a rejection: job titles differ a lot between companies.
  const wantLevel = levelOf(job.title), related = an.jobs.filter((j) => j.relevance !== 'none'), topLevel = Math.max(0, ...related.map((j) => levelOf(j.title)));
  if (wantLevel >= 3 && topLevel && topLevel < wantLevel) warnings.push(`This position is ${LEVEL_WORD[wantLevel]} level; the highest related job found is ${LEVEL_WORD[topLevel]} level`);
  if (exp.info.badDates) warnings.push('Some job dates do not make sense - please check');
  if (an.hidden_instructions) warnings.push('This resume contains text that tries to instruct the screening tool. It was ignored.');
  if (an.scanned) warnings.push('Read from a scan or photo - check the name, phone and email against the resume');
  if (!an.name && !an.phone && !an.email) warnings.push('No name or contact details found');

  let group = 'matched', groupReason = an.profile_reason;
  const relevantJobs = an.jobs.filter((j) => j.relevance !== 'none').length;
  if (!an.is_resume) [group, groupReason] = ['review', 'This does not look like a resume'];
  else if (an.people_count > 1) [group, groupReason] = ['review', `This file seems to contain ${an.people_count} different people's resumes`];
  else if (an.profile_match === 'unclear') [group, groupReason] = ['review', `Profile is unclear: ${an.profile_reason}`];
  else if (an.profile_match === 'different' && exp.relevant.known && exp.relevant.years >= 1) [group, groupReason] = ['review', `Looks like ${an.profession || 'another profession'}, but has ${exp.relevant.years} years of related work`];
  else if (an.profile_match === 'different') [group, groupReason] = ['other', `${an.profession || 'Different profession'}: ${an.profile_reason}`];
  else if (an.profile_match === 'match' && an.jobs.length && !relevantJobs) [group, groupReason] = ['review', 'Presented as a match, but none of the listed jobs are related'];
  else if (reasons.length) [group, groupReason] = ['rejected', reasons.join('; ')];
  if (group === 'matched' && an.profile_match === 'partial') warnings.unshift(`Mixed profile: ${an.profile_reason}`);

  // Score
  const itemAvg = (field) => {
    const list = reqs.filter((r) => r.field === field);
    return list.length ? list.reduce((s, r) => s + (POINTS[r.status] ?? 0), 0) / list.length : null;
  };
  const ratios = {
    relevant: yearsRatio(exp.relevant, job.relevant, 5), total: yearsRatio(exp.total, job.total, 10), gcc: yearsRatio(exp.gcc, job.gcc, 5),
    current: yearsRatio(exp.current, job.current, 5), level: topLevel >= wantLevel ? 1 : topLevel === wantLevel - 1 ? 0.5 : 0,
    duties: itemAvg('duties'), software: itemAvg('software'), work: itemAvg('work'), skills: itemAvg('skills'),
    education: avg([itemAvg('education'), itemAvg('certificates')].filter((x) => x !== null)),
  };
  const keys = activeWeights(job);
  const sum = keys.reduce((s, k) => s + Number(job.weights[k]), 0);
  const parts = keys.map((k) => ({ key: k, label: WEIGHT_LABELS[k], weight: (Number(job.weights[k]) / sum) * 100, ratio: ratios[k] ?? 0 }));
  const raw = parts.reduce((s, p) => s + (p.weight / 100) * p.ratio, 0);
  const score = Math.round((1 + 9 * raw) * 10) / 10;
  return { group, reason: groupReason, reasons, warnings, gaps: dedupe([...gaps, ...(an.gaps || [])]), strengths: an.strengths || [], exp, reqs, parts, score, incomplete };
}

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const dedupe = (a) => [...new Set(a)];

/** Rejects AI replies that skipped a requirement or contain impossible values. */
export function checkAnalysis(an, job) {
  if (!an || typeof an !== 'object' || !Array.isArray(an.jobs) || !Array.isArray(an.requirements)) return 'incomplete reply';
  if (!['match', 'partial', 'different', 'unclear'].includes(an.profile_match)) return 'missing profile check';
  for (const r of requirementList(job)) {
    const hit = an.requirements.filter((x) => x.id === r.id);
    if (hit.length !== 1 || !(hit[0].status in POINTS)) return `requirement ${r.id} was not checked`;
  }
  return '';
}

// ---------- Whole batch ----------

export const normPhone = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 7 ? d.slice(-9) : ''; };
const normEmail = (e) => String(e || '').trim().toLowerCase();
const nameTokens = (n) => String(n || '').toLowerCase().split(/[^\p{L}]+/u).filter((t) => t.length > 2);
const sameName = (a, b) => { const A = nameTokens(a), B = nameTokens(b); return !A.length || !B.length || A.some((t) => B.includes(t)); };
const GROUP_RANK = { matched: 0, review: 1, rejected: 2, other: 3 };

/** Works out the group, rank and score of every resume from the saved readings and your manual changes. */
export function assign(records, job, today = new Date()) {
  const rows = records.map((rec) => {
    const row = { rec, id: rec.id, group: 'pending', reason: '', warnings: [], score: null, ev: null, an: null, dupOf: null, checked: !!rec.a2 };
    if (rec.status === 'failed') { row.group = 'failed'; row.reason = rec.error || 'Could not be read'; }
    return row;
  });
  const byId = new Map(rows.map((r) => [r.id, r]));

  // Same file content: borrow the reading from the copy that was read.
  const source = new Map();
  for (const r of rows) if (r.rec.a1 && !source.has(r.rec.hash)) source.set(r.rec.hash, r.rec);
  for (const r of rows) {
    const src = r.rec.a1 ? r.rec : source.get(r.rec.hash);
    if (!src || r.group === 'failed') continue;
    r.an = src.a1;
    r.checked = !!src.a2;
    const e1 = evaluate(src.a1, job, today);
    Object.assign(r, { ev: e1, group: e1.group, reason: e1.reason, warnings: [...e1.warnings] });
    if (src.a2) {
      const e2 = evaluate(src.a2, job, today);
      if (e2.group !== e1.group) {
        r.group = 'review';
        r.reason = `The two checks disagree. First: ${GROUP_WORD[e1.group]} (${e1.reason}). Second: ${GROUP_WORD[e2.group]} (${e2.reason}).`;
      } else if (e1.group === 'matched' && Math.abs(e1.score - e2.score) >= 1) {
        r.group = 'review';
        r.reason = `Close to the shortlist limit and the two checks gave different ratings (${e1.score} and ${e2.score})`;
      }
    } else if (src.a2error && ['rejected', 'other', 'matched'].includes(r.group)) {
      r.group = 'review';
      r.reason = `The second check could not be completed (${src.a2error}). First check: ${GROUP_WORD[e1.group]} (${e1.reason})`;
    }
  }

  // Duplicates
  const parent = new Map(rows.map((r) => [r.id, r.id]));
  const root = (x) => (parent.get(x) === x ? x : root(parent.get(x)));
  const why = new Map();
  const live = rows.filter((r) => r.group !== 'failed' && !r.rec.notDup);
  const seen = new Map();
  for (const r of live) {
    const keys = [`file:${r.rec.hash}`];
    if (r.an && r.an.is_resume && r.an.people_count <= 1) {
      if (normPhone(r.an.phone)) keys.push(`phone:${normPhone(r.an.phone)}`);
      if (normEmail(r.an.email)) keys.push(`email:${normEmail(r.an.email)}`);
    }
    for (const k of keys) {
      const kind = k.split(':')[0];
      for (const other of seen.get(k) || []) {
        if (kind === 'file' || sameName(r.an.name, other.an?.name)) {
          if (root(r.id) !== root(other.id)) parent.set(root(r.id), root(other.id));
          for (const x of [r, other]) why.set(x.id, kind === 'file' ? 'identical file' : `same ${kind}`);
        } else {
          const w = (n) => `Same ${kind} as ${n}, but the names differ - please check`;
          r.warnings.push(w(other.an.name)); other.warnings.push(w(r.an.name));
        }
      }
      seen.set(k, [...(seen.get(k) || []), r]);
    }
  }
  const families = new Map();
  for (const r of live) { const k = root(r.id); families.set(k, [...(families.get(k) || []), r]); }
  for (const fam of families.values()) {
    if (fam.length < 2) continue;
    const best = [...fam].sort((a, b) =>
      (b.rec.keep || 0) - (a.rec.keep || 0) || (GROUP_RANK[a.group] ?? 9) - (GROUP_RANK[b.group] ?? 9) ||
      (b.rec.modified || 0) - (a.rec.modified || 0) || a.rec.order - b.rec.order)[0];
    for (const r of fam) {
      if (r === best) { r.warnings.push(`${fam.length - 1} duplicate resume${fam.length > 2 ? 's' : ''} found - see the Duplicate group`); continue; }
      r.dupOf = best.id; r.group = 'duplicate';
      r.reason = `${cap(why.get(r.id) || 'duplicate')} as ${byId.get(best.id).an?.name || best.rec.fileName}`;
    }
  }

  // Your manual moves always win.
  for (const r of rows) {
    if (!r.rec.manual) continue;
    if (r.rec.manual === 'matched' && !r.ev) continue;
    r.autoGroup = r.group; r.group = r.rec.manual; r.dupOf = null;
    r.reason = `Moved by you. Before: ${r.reason || GROUP_WORD[r.autoGroup]}`;
  }

  // Rank and shortlist
  const nat = job.nationality;
  for (const r of rows) {
    r.outsideNat = !!(nat.on && nat.items.length && r.an?.nationality && !nat.items.some((n) => n.toLowerCase() === r.an.nationality.toLowerCase()));
    if (r.group === 'matched') r.score = r.ev.score;
  }
  const ranked = rows.filter((r) => r.group === 'matched').sort(compareRows);
  ranked.forEach((r, i) => { r.rank = i + 1; });
  const limit = Number(job.shortlist);
  const eligible = ranked.filter((r) => !r.outsideNat);
  let cut = Math.min(limit, eligible.length);
  while (cut > 0 && cut < eligible.length && tied(eligible[cut], eligible[cut - 1])) cut++;
  const auto = new Set(eligible.slice(0, cut).map((r) => r.id));
  for (const r of ranked) {
    if (r.outsideNat) r.warnings.push('Outside your nationality filter, so not selected automatically');
    if (r.rec.pick ?? auto.has(r.id)) r.group = 'shortlisted';
  }

  const counts = Object.fromEntries([...Object.keys(GROUPS), 'pending'].map((g) => [g, rows.filter((r) => r.group === g).length]));
  const sum = Object.values(counts).reduce((a, b) => a + b, 0);
  return { rows, ranked, counts, uploaded: records.length, balanced: sum === records.length && counts.pending === 0, tiedAtLimit: cut > limit ? cut - limit : 0 };
}

export const GROUP_WORD = { matched: 'Matched', shortlisted: 'Shortlisted', review: 'Needs Review', rejected: 'Rejected', other: 'Other Profile', duplicate: 'Duplicate', failed: 'Failed to Read', pending: 'Not screened yet' };

const rankKeys = (r) => [r.ev.score, r.ev.exp.relevant.years, r.ev.exp.gcc.years];
const tied = (a, b) => rankKeys(a).every((v, i) => v === rankKeys(b)[i]);
export function compareRows(a, b) {
  const A = rankKeys(a), B = rankKeys(b);
  for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return B[i] - A[i];
  return a.rec.order - b.rec.order;
}

/** Resumes that still need the independent second check. */
export function needsRecheck(result, job) {
  const open = (r) => r.rec.a1 && !r.rec.a2 && !r.rec.a2error && !r.rec.manual;
  const out = result.rows.filter((r) => open(r) && ['rejected', 'other'].includes(r.group));
  const below = Math.max(3, Math.ceil(Number(job.shortlist) * 0.3));
  const waiting = result.ranked.filter((r) => r.group === 'matched' && !r.outsideNat).slice(0, below);
  return [...out, ...waiting.filter(open)].map((r) => r.rec);
}

export const safeName = (s) => String(s || '').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 80);

export function shortlistNames(rows) {
  const width = Math.max(2, String(rows.length).length);
  return rows.map((r, i) => {
    const ext = (/\.[a-z0-9]+$/i.exec(r.rec.fileName) || [''])[0];
    const name = safeName(r.an?.name) || safeName(r.rec.fileName.replace(/\.[^.]+$/, '')) || 'Candidate';
    return `${String(i + 1).padStart(width, '0')}_${r.score.toFixed(1)}_${name}${ext}`;
  });
}
