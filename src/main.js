import { blankJob, upgradeJob, EXP_KEYS, LIST_KEYS, validateJob, aiSignature, assign, GROUPS, GROUP_WORD, WEIGHT_LABELS, DEFAULT_WEIGHTS } from './logic.js';
import * as store from './store.js';
import { hashOf, prepare, isSystemFile, extOf, mimeOf, ACCEPTED } from './files.js';
import { Reader, MODELS, DEFAULT_MODEL, costOf, estimateCost } from './ai.js';
import { LocalReader } from './local.js';
import { Runner } from './runner.js';
import { bundle, saveToFolder, saveAsZip, inReportOrder } from './export.js';
import { clientPack, CLIENT, PRIVATE } from './pack.js';
import { suggestionsFor } from './rules.js';
import { INDUSTRIES } from './professions.js';

// ---------- small helpers ----------
const $ = (id) => document.getElementById(id);
/** Builds elements from plain text only, so nothing written in a resume can run as code. */
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (['value', 'checked', 'disabled', 'open'].includes(k)) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
  return e;
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const money = (n) => `$${n < 1 ? n.toFixed(2) : n.toFixed(n < 10 ? 2 : 0)}`;
let toastTimer;
function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 5000); }
function dialog(content, big) {
  const d = $('dialog');
  d.className = big ? 'big' : ''; d.replaceChildren(...[content].flat());
  if (!d.open) d.showModal();
  return d;
}
const closeDialog = () => $('dialog').close();
function ask(title, text, yes, onYes, danger) {
  dialog([h('h2', {}, title), h('p', {}, text), h('div', { class: 'row' },
    h('button', { class: danger ? 'danger' : 'main', onclick: () => { closeDialog(); onYes(); } }, yes), h('button', { onclick: closeDialog }, 'Cancel'))]);
}

// ---------- state ----------
const S = { view: 'job', job: blankJob(), screened: null, jobs: [], records: [], engine: 'free', model: DEFAULT_MODEL, spent: 0, saved: true, runner: null, adding: null, group: 'all', search: '', nat: '', sort: null, showErrors: false, stop: '' };
const running = () => !!S.runner;
const activeJob = () => (S.screened && aiSignature(S.screened) !== aiSignature(S.job) ? S.screened : S.job);
const stale = () => !!S.screened && aiSignature(S.screened) !== aiSignature(S.job);
let result = null;
const compute = () => (result = assign(S.records, activeJob()));
let jobTimer;
function jobChanged() { S.job.engine = S.engine; if (S.view === 'job') drawSuggestions(); clearTimeout(jobTimer); jobTimer = setTimeout(() => store.setMeta('job', S.job), 250); drawSteps(); }

// ---------- steps ----------
const VIEWS = { job: '1. Requirements', files: '2. Resumes', run: '3. Screening', results: '4. Results' };
const canOpen = (v) => ({ job: true, files: validateJob(S.job).length === 0, run: validateJob(S.job).length === 0 && S.records.length > 0, results: S.records.some((r) => r.a1 || r.status === 'failed') })[v];
function drawSteps() {
  $('steps').replaceChildren(...Object.entries(VIEWS).map(([k, t]) => h('button', { 'aria-current': S.view === k ? 'step' : null, disabled: S.view !== k && !canOpen(k), onclick: () => go(k) }, t)));
}
function go(v) { S.view = v; draw(); scrollTo(0, 0); }
function draw() {
  drawSteps();
  $('main').replaceChildren(...[welcome(), { job: jobView, files: filesView, run: runView, results: resultsView }[S.view]()].flat().filter(Boolean));
  if (S.view === 'job') drawSuggestions();
}
/** Shown until an API key is saved, so a new person knows exactly what to do. */
function welcome() {
  if (S.engine === 'free' || store.keyStore.get()) return null;
  return h('section', { class: 'card first' }, h('h2', {}, 'Claude AI needs an API key'),
    h('ol', {}, h('li', {}, 'Get a Claude API key. If a colleague invited you, ask them for a key made for you. Otherwise sign in to the ', h('a', { href: 'https://platform.claude.com', target: '_blank', rel: 'noopener noreferrer' }, 'Claude Console'), ', add credit, open API keys and create one.'),
      h('li', {}, 'Press the button below, paste the key, tick "Remember on this computer" if only you use it, then press "Check and save".'),
      h('li', {}, 'Enter your requirements, add the resumes and start.')),
    h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => settings() }, 'Add my API key'), h('button', { onclick: () => useEngine('free') }, 'Use the free reader instead')));
}
async function useEngine(k) { S.engine = k; await store.setMeta('engine', k); jobChanged(); draw(); }
const help = () => dialog([h('h2', {}, 'How it works'),
  h('ol', {}, ['Requirements: say who you are hiring. Mark each requirement Must Have, Nice to Have or Ignore.', 'Resumes: drop all files or a whole folder. PDF, Word, JPG and PNG.', 'Screening: press Start and keep the tab open.', 'Results: check Needs Review and Failed to Read yourself, then press Save Shortlist. Press Client Pack for profiles without contact details. Do this before you close the tab.'].map((t) => h('li', {}, t))),
  h('p', {}, 'It is free. Resumes are read on your own computer and are not uploaded. They disappear when you close or refresh the tab, and nobody else who uses this link can see them.'),
  h('p', {}, 'The tool can make mistakes. Always read the resume before you decide about a person.'),
  h('p', { class: 'mute small' }, 'Use Chrome or Edge on a computer, in a normal window and not a private one.'), h('button', { class: 'main', onclick: closeDialog }, 'Close')]);

// ---------- 1. requirements ----------
function importance(key) {
  const f = S.job[key];
  return h('div', { class: 'imp', role: 'radiogroup', 'aria-label': `Importance: ${LABELS[key][0]}` }, [['must', 'Must Have'], ['nice', 'Nice to Have'], ['ignore', 'Ignore']].map(([v, t]) =>
    h('label', {}, h('input', { type: 'radio', name: `imp-${key}`, value: v, checked: f.imp === v, disabled: running(), onchange: () => { f.imp = v; jobChanged(); } }), t)));
}
const LABELS = {
  relevant: ['Relevant experience', 'In this same kind of job'], current: ['Years in current company', 'For clients who want long-term staff'], total: ['Total experience', 'All jobs together'], gcc: ['GCC experience', 'All six Gulf countries'],
  work: ['Work background', 'Fields and companies they must have worked in'], duties: ['Responsibilities', 'Daily tasks they should have done'], skills: ['Skills', 'What they are good at'], software: ['Software skills', 'Programs they can use'], education: ['Education', 'Lowest level you accept'], certificates: ['Certificates', 'Licences and courses'],
  visa: ['Visa status', 'Any one of these is accepted'], location: ['Current location', 'Where they live now'], other: ['Other requirements', 'Anything else'],
};
const HINTS = {
  title: 'Write the position as the client says it. Examples: Accountant, HSE Manager, Senior Sales Executive.',
  similar: 'Write other names for the same job, so good people with another title are not missed. Press Enter after each one.',
  shortlist: 'How many people you want to send. Example: 5.',
  relevant: 'Years in the same kind of job. Example: at least 3.',
  current: 'How long they have stayed with their present employer. Example: the client asks for a loyal person, so write at least 4. Promotions in the same company are counted together.',
  total: 'Years in all jobs together. Example: at least 5, at most 12.',
  gcc: 'Years in UAE, Saudi Arabia, Qatar, Kuwait, Bahrain or Oman. Example: at least 2.',
  work: 'The app looks for this inside the jobs, not only in the skills list. Examples: VAT related, logistics companies, management, improved business, daily lead generation.',
  duties: 'Examples: VAT return filing, bank reconciliation, client visits, site inspections.',
  skills: 'Examples: communication, leadership, negotiation, team management, problem solving.',
  software: 'Examples: Tally, Excel, SAP, AutoCAD, CRM.',
  education: "Write one line. Examples: Bachelor's degree in accounting, Diploma in engineering, High school.",
  certificates: 'Examples: ACCA, NEBOSH, PMP, UAE VAT certificate, DHA licence.',
  visa: 'Examples: Personal visa, Visit visa, Cancelled visa, Employment visa. Add all the types the client accepts.',
  location: 'Examples: Based in UAE, Dubai, Abu Dhabi.',
  other: 'Examples: UAE driving licence, Arabic, English, own car.',
};
function chips(list, label, placeholder, change = jobChanged) {
  const input = h('input', { 'aria-label': label, placeholder, disabled: running() });
  const box = h('div', { class: 'chips' });
  const paint = (focus) => {
    box.replaceChildren(...list.map((t, i) => h('span', { class: 'chip' }, t, h('button', { type: 'button', 'aria-label': `Remove ${t}`, disabled: running(), onclick: () => { list.splice(i, 1); change(); paint(true); } }, '×'))), input);
    if (focus) input.focus();
  };
  box.addItem = (t) => { if (!list.some((y) => y.toLowerCase() === t.toLowerCase())) { list.push(t); change(); paint(); } };
  const add = (focus) => {
    const items = input.value.split(/[,;\n]/).map((x) => x.trim()).filter((x) => x && !list.some((y) => y.toLowerCase() === x.toLowerCase()));
    input.value = '';
    if (items.length) { list.push(...items); change(); paint(focus); }
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(true); }
    else if (e.key === 'Backspace' && !input.value && list.length) { list.pop(); change(); paint(true); }
  });
  input.addEventListener('paste', (e) => { const t = e.clipboardData.getData('text'); if (/\n/.test(t)) { e.preventDefault(); input.value = t; add(true); } });
  input.addEventListener('blur', () => add(false));
  paint();
  return box;
}
const hint = (key) => h('p', { class: 'hint', id: `hint-${key}` }, HINTS[key]);
const field = (key, control) => h('div', { class: `field${key === 'current' ? ' key' : ''}` }, h('div', { class: 'lab' }, LABELS[key][0], key === 'current' ? h('span', { class: 'tag review' }, 'Often asked by clients') : null, h('small', {}, LABELS[key][1])), h('div', {}, control, hint(key), SUGGEST[key] ? h('div', { class: 'sugg', 'data-for': key }) : null), importance(key));
/** Filling in a box that is set to Ignore would do nothing, so it becomes a Must Have. */
function wake(key) {
  const f = S.job[key];
  if (f.imp !== 'ignore' || !(f.min || f.max || f.text?.trim() || f.items?.length)) return;
  f.imp = 'must'; const r = document.querySelector(`input[name="imp-${key}"][value=must]`); if (r) r.checked = true;
}
// Suggestions for the job title, for example VAT return filing for an accountant.
const SUGGEST = { similar: (p) => p?.similar, work: (p) => [...(p?.areas || []), ...INDUSTRIES], duties: (p) => p?.tasks, skills: (p) => p?.skills || ['Communication', 'Leadership', 'Team management', 'Problem solving', 'Negotiation'], software: (p) => p?.software, certificates: (p) => p?.certs, visa: () => ['Personal visa', 'Visit visa', 'Cancelled visa', 'Employment visa'], other: () => ['UAE driving licence', 'English', 'Arabic'] };
function drawSuggestions() {
  const p = suggestionsFor(S.job.title);
  for (const box of document.querySelectorAll('.sugg')) {
    const key = box.dataset.for, list = key === 'similar' ? S.job.similar : S.job[key].items, have = new Set([S.job.title, ...list].map((x) => x.trim().toLowerCase()));
    const items = [...new Set(SUGGEST[key](p) || [])].filter((x) => !have.has(x.toLowerCase())).slice(0, 7);
    box.replaceChildren(...(items.length && !running() ? [h('span', { class: 'mute' }, 'Add:'), ...items.map((x) => h('button', { type: 'button', 'aria-label': `Add ${x}`, onclick: () => box.parentElement.querySelector('.chips').addItem(x) }, `+ ${x}`))] : []));
  }
}
function yearsInput(key) {
  const f = S.job[key];
  const one = (k, t) => h('label', { class: 'row' }, t, h('input', { type: 'number', min: 0, max: 50, step: 0.5, value: f[k], disabled: running(), 'aria-label': `${LABELS[key][0]}: ${t} years`, oninput: (e) => { f[k] = e.target.value; wake(key); jobChanged(); } }));
  return h('div', { class: 'row' }, one('min', 'At least'), one('max', 'At most'), h('span', { class: 'mute' }, 'years (leave empty for no limit)'));
}
const textInput = (obj, key, label, placeholder) => h('input', { class: 'wide', 'aria-label': label, placeholder, value: obj[key], disabled: running(), oninput: (e) => { obj[key] = e.target.value; if (key === 'text') wake(Object.keys(HINTS).find((k) => S.job[k] === obj)); jobChanged(); if (key === 'title') drawSuggestions(); } });

function jobView() {
  const j = S.job, errors = validateJob(j);
  const weights = Object.keys(DEFAULT_WEIGHTS).map((k) => h('label', { class: 'row between' }, WEIGHT_LABELS[k], h('span', {}, h('input', { type: 'number', min: 0, max: 100, value: j.weights[k], disabled: running(), oninput: (e) => { j.weights[k] = e.target.value; jobChanged(); } }), ' %')));
  return [
    h('div', { class: 'row between' }, h('div', {}, h('h1', {}, 'Who are you hiring?'), h('p', { class: 'mute' }, 'Set the requirements first. Every resume is compared with what you enter here.')),
      h('div', { class: 'row' },
        S.jobs.length ? h('select', { 'aria-label': 'Open a saved position', disabled: running(), onchange: (e) => openJob(e.target.value) }, h('option', { value: '' }, 'Open a saved position…'), S.jobs.map((x) => h('option', { value: x.id }, x.title))) : null,
        S.engine === 'ai' ? h('button', { onclick: pasteJD, disabled: running() }, 'Fill from job description') : null)),
    running() ? h('div', { class: 'note' }, 'Screening is running. Pause it to change the requirements.') : null,
    h('section', { class: 'card' },
      h('div', { class: 'field' }, h('div', { class: 'lab' }, 'Job title'), h('div', {}, textInput(j, 'title', 'Job title', 'e.g. Accountant'), hint('title')), h('span', { class: 'mute small' }, 'Required')),
      h('div', { class: 'field' }, h('div', { class: 'lab' }, 'Similar titles'), h('div', {}, chips(j.similar, 'Similar titles', 'e.g. Accounts Executive, then Enter'), hint('similar'), h('div', { class: 'sugg', 'data-for': 'similar' })), h('span', { class: 'mute small' }, 'Also accepted as this profile')),
      h('div', { class: 'field' }, h('div', { class: 'lab' }, 'Shortlist'), h('div', {}, h('label', { class: 'row' }, h('input', { type: 'number', min: 1, value: j.shortlist, disabled: running(), 'aria-label': 'Number of candidates to shortlist', oninput: (e) => { j.shortlist = e.target.value; jobChanged(); } }), 'best candidates'), hint('shortlist')), h('span', { class: 'mute small' }, 'You can change the selection later'))),
    h('section', { class: 'card' }, h('h2', {}, 'Requirements'),
      h('p', { class: 'mute small' }, 'Must Have: rejected only if the resume clearly fails it. If it is not mentioned, the candidate is still rated and you see a warning. Nice to Have: never a reason to reject.'),
      field('relevant', yearsInput('relevant')), field('current', yearsInput('current')), field('total', yearsInput('total')), field('gcc', yearsInput('gcc')),
      field('work', chips(j.work.items, 'Work background', 'e.g. Logistics company, then Enter', () => { wake('work'); jobChanged(); })),
      field('duties', chips(j.duties.items, 'Responsibilities', 'e.g. VAT documentation, then Enter', () => { wake('duties'); jobChanged(); })),
      field('skills', chips(j.skills.items, 'Skills', 'e.g. Negotiation, then Enter', () => { wake('skills'); jobChanged(); })),
      field('software', chips(j.software.items, 'Software skills', 'e.g. Tally, then Enter', () => { wake('software'); jobChanged(); })),
      field('education', textInput(j.education, 'text', 'Education', "e.g. Bachelor's degree in accounting or commerce")),
      field('certificates', chips(j.certificates.items, 'Certificates', 'e.g. UAE VAT certificate, then Enter', () => { wake('certificates'); jobChanged(); })),
      field('visa', chips(j.visa.items, 'Visa status', 'e.g. Personal visa, Visit visa, then Enter', () => { wake('visa'); jobChanged(); })),
      field('location', textInput(j.location, 'text', 'Current location', 'e.g. Based in UAE')),
      field('other', chips(j.other.items, 'Other requirements', 'e.g. UAE driving licence, then Enter', () => { wake('other'); jobChanged(); }))),
    h('details', { class: 'card', open: j.nationality.on }, h('summary', {}, 'Nationality filter and rating weights'),
      h('h3', {}, 'Nationality filter'),
      h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: j.nationality.on, disabled: running(), onchange: (e) => { j.nationality.on = e.target.checked; jobChanged(); } }), 'Only select these nationalities automatically'),
      h('p', { class: 'mute small' }, 'Off by default. It never changes a rating or rejects anyone, and it is not used when reading resumes. UAE law restricts discrimination by national origin, so check that you have a lawful reason before using it.'),
      chips(j.nationality.items, 'Nationalities, as country names', 'Country name, e.g. India, then Enter'),
      h('p', { class: 'hint' }, 'Write the country, not the people. Examples: India, Pakistan, Philippines. It works only when the box above is ticked.'),
      h('h3', {}, 'Rating weights'), h('p', { class: 'mute small' }, 'Requirements that are ignored or empty are left out, and the rest are balanced to 100%.'), h('div', { class: 'weights' }, weights)),
    S.showErrors && errors.length ? h('div', { class: 'note bad', role: 'alert' }, 'Before you continue:', h('ul', {}, errors.map((e) => h('li', {}, e)))) : null,
    h('div', { class: 'actions row' }, h('button', { class: 'main', onclick: () => { if (validateJob(S.job).length) { S.showErrors = true; draw(); $('main').querySelector('[role=alert]').scrollIntoView({ block: 'center' }); } else { S.showErrors = false; go(stale() ? 'run' : 'files'); } } }, 'Continue'),
      h('button', { onclick: saveTemplate, disabled: running() }, 'Save this position'),
      h('button', { disabled: running(), onclick: () => { S.job = blankJob(); jobChanged(); draw(); } }, 'Start a blank form'),
      S.jobs.some((x) => x.id === j.id) ? h('button', { class: 'danger', disabled: running(), onclick: () => ask('Delete saved position?', `"${j.title}" will be removed from your saved positions.`, 'Delete', async () => { await store.deleteJob(j.id); S.jobs = await store.allJobs(); j.id = ''; draw(); }, true) }, 'Delete saved position') : null),
  ];
}
async function saveTemplate() {
  if (!S.job.title.trim()) { S.showErrors = true; return draw(); }
  const same = S.jobs.find((x) => x.title.trim().toLowerCase() === S.job.title.trim().toLowerCase());
  S.job.id = same?.id || crypto.randomUUID();
  await store.saveJob(structuredClone(S.job)); S.jobs = await store.allJobs(); jobChanged(); draw(); toast(`Saved. Open "${S.job.title}" from the list next time.`);
}
function openJob(id) { const x = S.jobs.find((y) => y.id === id); if (x) { S.job = upgradeJob(structuredClone(x)); jobChanged(); draw(); } }
function pasteJD() {
  const t = h('textarea', { 'aria-label': 'Job description', placeholder: 'Paste the full job description here' });
  const msg = h('p', { class: 'bad-t', role: 'alert' });
  const btn = h('button', { class: 'main', onclick: async () => {
    if (!t.value.trim()) return;
    if (!store.keyStore.get()) return settings('Add your Claude API key first.');
    btn.disabled = true; btn.textContent = 'Reading…'; msg.textContent = '';
    try {
      const d = await reader().readJobDescription(t.value);
      const j = blankJob();
      const must = (k, has) => { if (has) j[k].imp = d.must_have.includes(k) ? 'must' : 'nice'; };
      Object.assign(j, { title: d.title, similar: d.similar });
      j.total.min = d.total_min ?? ''; j.total.max = d.total_max ?? ''; j.relevant.min = d.relevant_min ?? ''; j.gcc.min = d.gcc_min ?? ''; j.current.min = d.current_min ?? '';
      must('total', d.total_min || d.total_max); must('relevant', d.relevant_min); must('gcc', d.gcc_min); must('current', d.current_min);
      for (const k of ['visa', 'certificates', 'software', 'skills', 'work', 'duties', 'other']) { j[k].items = d[k]; must(k, d[k].length); }
      j.location.text = d.location; must('location', d.location); j.education.text = d.education; must('education', d.education);
      S.job = j; jobChanged(); closeDialog(); draw(); toast('Form filled in. Please check every field before you continue.');
    } catch (e) { msg.textContent = e.message; btn.disabled = false; btn.textContent = 'Fill in the form'; }
  } }, 'Fill in the form');
  dialog([h('h2', {}, 'Fill from job description'), h('p', { class: 'mute small' }, 'This replaces what is in the form now.'), t, msg, h('div', { class: 'row' }, btn, h('button', { onclick: closeDialog }, 'Cancel'))]);
}

// ---------- 2. resumes ----------
async function addFiles(list) {
  if (S.adding || running()) return;
  const skipped = list.filter((x) => isSystemFile(x.file.name));
  const files = list.filter((x) => !isSystemFile(x.file.name));
  if (!files.length) { toast('No resumes found there.'); return; }
  S.adding = { done: 0, total: files.length }; draw();
  let order = Math.max(0, ...S.records.map((r) => r.order + 1)), again = 0, lost = [];
  const known = new Set(S.records.map((r) => `${r.path}|${r.hash}`));
  for (const { file, path } of files) {
    try {
      const hash = await hashOf(file);
      if (known.has(`${path}|${hash}`)) again++;
      else {
        known.add(`${path}|${hash}`);
        const rec = { id: crypto.randomUUID(), fileName: file.name, path, size: file.size, modified: file.lastModified, hash, order: order++, status: 'pending', a1: null, a2: null };
        // Kept in memory only, and gone when the tab closes.
        store.addFile(rec.id, new Blob([await file.arrayBuffer()], { type: mimeOf(file.name) }));
        S.records.push(rec);
      }
    } catch (e) { lost.push(`${path} (${e.message})`); }
    if (++S.adding.done % 10 === 0) draw();
  }
  S.adding = null; S.lost = lost; S.saved = false;
  draw();
  toast([`${plural(files.length - again - lost.length, 'resume')} added.`, again && `${again} already in the list.`, skipped.length && `${plural(skipped.length, 'Windows system file')} left out.`].filter(Boolean).join(' '));
}
async function fromDrop(items) {
  const out = [];
  const walk = async (entry, base) => {
    if (entry.isFile) out.push({ file: await new Promise((ok, no) => entry.file(ok, no)), path: base + entry.name });
    else {
      const rd = entry.createReader();
      for (;;) { const part = await new Promise((ok, no) => rd.readEntries(ok, no)); if (!part.length) break; for (const e of part) await walk(e, `${base}${entry.name}/`); }
    }
  };
  const entries = [...items].filter((i) => i.kind === 'file').map((i) => i.webkitGetAsEntry());
  for (const e of entries) if (e) await walk(e, '');
  return out;
}
function filesView() {
  const pick = (dir) => { const i = h('input', { type: 'file', multiple: true, webkitdirectory: dir }); i.onchange = () => addFiles([...i.files].map((file) => ({ file, path: file.webkitRelativePath || file.name }))); i.click(); };
  const drop = h('div', { class: 'drop', ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'),
    ondrop: async (e) => { e.preventDefault(); drop.classList.remove('over'); try { addFiles(await fromDrop(e.dataTransfer.items)); } catch { toast('Some files could not be opened. Please try again.'); } } },
  h('h2', {}, S.adding ? `Adding ${S.adding.done} of ${S.adding.total}…` : 'Drop resumes or a whole folder here'), h('p', { class: 'mute' }, 'PDF, Word, JPG and PNG, including scans. 200 or more at once is fine.'),
  h('div', { class: 'row center' }, h('button', { class: 'main', disabled: !!S.adding || running(), onclick: () => pick(false) }, 'Choose files'), h('button', { disabled: !!S.adding || running(), onclick: () => pick(true) }, 'Choose a folder')));
  const odd = S.records.filter((r) => !ACCEPTED.includes(extOf(r.fileName)));
  return [h('h1', {}, `Resumes for ${S.job.title}`), h('p', { class: 'mute' }, S.engine === 'free' ? 'Resumes stay on this computer. They are not uploaded, and they disappear when you close or refresh this tab.' : 'Resumes are sent to the Claude API for reading. The app forgets them when you close or refresh this tab.'), running() ? h('div', { class: 'note' }, 'Screening is running. Pause it to add more resumes.') : null, drop, h('br'),
    S.lost?.length ? h('div', { class: 'note bad', role: 'alert' }, `${plural(S.lost.length, 'file')} could not be added:`, h('ul', {}, S.lost.map((x) => h('li', {}, x)))) : null,
    odd.length ? h('div', { class: 'note' }, `${plural(odd.length, 'file')} may not be a supported type. The app will check and list any it cannot read.`) : null,
    S.records.length ? h('section', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, `${plural(S.records.length, 'file')} uploaded`), h('button', { class: 'danger', disabled: running() || !!S.adding, onclick: clearBatch }, 'Remove all and start a new batch')),
      h('ul', { class: 'list' }, S.records.map((r) => h('li', {}, r.path, h('span', { class: 'mute' }, `${Math.max(1, Math.round(r.size / 1024))} KB`))))) : null,
    h('div', { class: 'actions row' }, h('button', { class: 'main', disabled: !S.records.length || !!S.adding, onclick: () => go('run') }, 'Continue'), h('button', { onclick: () => go('job') }, 'Back'))];
}
const clearBatch = () => ask('Remove all resumes?', 'This removes the resumes and results from the app. Your original files and saved positions are not touched. Save your shortlist first if you need it.', 'Remove all', async () => {
  store.clearBatch(); S.local?.close(); S.local = null; S.records = []; S.screened = null; S.spent = 0; S.stop = ''; S.saved = true; go('files');
}, true);

// ---------- 3. screening ----------
const reader = () => new Reader(store.keyStore.get(), S.model, (u, m) => { S.spent += costOf(u, m); });
const makeReader = () => (S.engine === 'free' ? (S.local ??= new LocalReader()) : reader());
const summary = (job) => {
  const IMP = { must: 'Must Have', nice: 'Nice to Have' };
  const exp = EXP_KEYS.filter((k) => job[k].imp !== 'ignore' && (k !== 'current' || job.current.min || job.current.max)).map((k) => [LABELS[k][0], [job[k].min && `at least ${job[k].min} years`, job[k].max && `at most ${job[k].max} years`].filter(Boolean).join(', ') || 'more is better', job[k].imp]);
  const rest = LIST_KEYS.filter((k) => job[k].imp !== 'ignore' && (job[k].items?.length || job[k].text?.trim())).map((k) => [LABELS[k][0], job[k].items ? job[k].items.join(k === 'visa' ? ' or ' : ', ') : job[k].text, job[k].imp]);
  return h('div', { class: 'scroll' }, h('table', {}, h('tbody', { class: 'plain' }, [...exp, ...rest].map(([a, b, c]) => h('tr', {}, h('th', {}, a), h('td', {}, b), h('td', {}, h('span', { class: `tag ${c === 'must' ? 'shortlisted' : ''}` }, IMP[c])))))));
};
async function start() {
  if (running()) return;
  if (S.engine === 'ai' && !store.keyStore.get()) return settings('Add your Claude API key to start.');
  launch();
}
async function launch() {
  S.stop = '';
  S.job.engine = S.engine; S.screened = structuredClone(S.job); S.saved = false;
  let last = 0, timer = null;
  const refresh = () => { timer = null; last = Date.now(); if (S.view === 'run') draw(); else drawSteps(); };
  S.runner = new Runner({ reader: makeReader(), parallel: S.engine === 'free' ? 3 : 4, job: S.screened, records: S.records, getFile: store.getFile, save: async () => {}, onChange: () => { timer ??= setTimeout(refresh, Math.max(0, 400 - (Date.now() - last))); } });
  draw();
  let end = 'paused';
  try { end = await S.runner.run(); S.stop = S.runner.stopReason || ''; } catch (e) { S.stop = `Screening stopped: ${e.message}`; }
  clearTimeout(timer); S.runner = null;
  if (end === 'finished') { S.group = 'all'; if (S.view === 'run') go('results'); else draw(); toast('Screening finished.'); } else draw();
}
async function retryFailed() {
  for (const r of S.records) {
    if (r.status === 'failed' && !r.unreadable) { r.status = 'pending'; r.error = ''; }
    if (r.a2error) { r.a2error = ''; }
  }
  S.view = 'run'; start(); draw();
}
function runView() {
  const total = S.records.length, waiting = S.records.filter((r) => r.status === 'pending').length, done = total - waiting;
  const again = stale(), todo = again ? S.records.filter((r) => !r.unreadable).length : waiting;
  const [low, high] = estimateCost(todo, S.model);
  const jobErrors = validateJob(S.job);
  if (running()) {
    const p = S.runner, second = p.phase === 'second';
    const bad = S.records.filter((r) => r.status === 'failed').length;
    return [h('h1', {}, second ? 'Second check' : 'Reading resumes'), h('p', { class: 'mute' }, second ? 'Checking rejected, other-profile and nearly shortlisted resumes again, so nobody suitable is missed.' : 'Keep this tab open. Closing or refreshing it removes the resumes and results.'),
      h('section', { class: 'card' }, h('progress', { max: total, value: second ? total : done, 'aria-label': 'Resumes read' }), h('p', {}, second ? `All ${total} read. ${p.secondLeft} left to check again.` : `${done} of ${total} read`, bad ? `, ${bad} could not be read` : ''),
        h('p', { class: 'mute small' }, S.records.filter((r) => r.busy).map((r) => r.fileName).join(', ')), S.engine === 'ai' ? h('p', {}, `Cost so far: ${money(S.spent)}`) : null,
        h('button', { disabled: p.paused, onclick: () => { p.pause(); draw(); } }, p.paused ? 'Pausing after the current resumes…' : 'Pause'))];
  }
  const started = !again && done > 0;
  return [h('h1', {}, waiting === 0 && !again ? 'Screening is finished' : started ? 'Screening is paused' : 'Check before you start'),
    S.stop ? h('div', { class: 'note bad', role: 'alert' }, S.stop) : null,
    again ? h('div', { class: 'note' }, 'The requirements changed, so all resumes will be read again. You do not need to upload them again. Changes you made by hand to the last results will be cleared.') : null,
    h('section', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, `${S.job.title}: ${plural(total, 'resume')}, shortlist ${S.job.shortlist}`), h('button', { onclick: () => go('job') }, 'Edit requirements')), summary(S.job), S.job.nationality.on && S.job.nationality.items.length ? h('p', { class: 'mute small' }, `Nationality filter: ${S.job.nationality.items.join(', ')}`) : null),
    S.engine === 'free' ? h('section', { class: 'card' }, h('h2', {}, 'Free'), h('p', {}, 'No cost and no API key. The resumes are read on this computer and are not uploaded. Scans and photos take a few seconds each.'), h('p', { class: 'mute small' }, 'The free reader works with word lists and patterns, so it can misread some resumes. Unclear ones go to Needs Review, but always open a resume before you decide.')) : h('section', { class: 'card' }, h('h2', {}, 'Cost'), todo ? h('p', {}, `About ${money(low)} to ${money(high)} for ${plural(todo, 'resume')}, charged to your Claude API account. This is an estimate; long resumes cost more.`) : h('p', {}, 'Nothing left to read.'), S.spent ? h('p', { class: 'mute' }, `Spent on this batch so far: ${money(S.spent)}`) : null, h('p', { class: 'mute small' }, `Using ${MODELS[S.model].label}. Change it in Settings.`)),
    h('div', { class: 'actions row' }, h('button', { class: 'main', disabled: jobErrors.length > 0, onclick: start }, started ? (waiting ? 'Resume' : 'Check again for anything unfinished') : 'Start screening'), canOpen('results') ? h('button', { onclick: () => go('results') }, 'See results') : null, h('button', { onclick: () => go('files') }, 'Back'))];
}

// ---------- 4. results ----------
const COLS = [
  ['Rank', (r) => r.rank ?? 1e9], ['Rating', (r) => r.score ?? -1], ['Name', (r) => (r.an?.name || r.rec.fileName).toLowerCase()], ['Group', (r) => Object.keys(GROUPS).indexOf(r.group)], ['Reason and warnings', (r) => r.reason],
  ['Relevant', (r) => r.ev?.exp.relevant.years ?? -1], ['Total', (r) => r.ev?.exp.total.years ?? -1], ['GCC', (r) => r.ev?.exp.gcc.years ?? -1], ['Current company', (r) => r.ev?.exp.current.years ?? -1],
  ['Visa', (r) => r.an?.visa || ''], ['Location', (r) => r.an?.location || ''], ['Nationality', (r) => r.an?.nationality || ''], ['Phone', (r) => r.an?.phone || ''], ['Email', (r) => r.an?.email || '']
];
function visibleRows() {
  const q = S.search.trim().toLowerCase();
  let rows = result.rows.filter((r) => (S.group === 'all' || r.group === S.group) && (!S.nat || (r.an?.nationality || 'Not mentioned') === S.nat)
    && (!q || [r.an?.name, r.an?.phone, r.an?.email, r.an?.profession, r.an?.location, r.an?.visa, r.an?.nationality, r.rec.fileName, r.reason].join(' ').toLowerCase().includes(q)));
  rows = inReportOrder(rows);
  if (S.sort) { const f = COLS[S.sort.i][1]; rows.sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * S.sort.dir; }); }
  return rows;
}
async function edit(rec, change) { Object.assign(rec, change); S.saved = false; }
function resultsView() {
  compute();
  const c = result.counts, job = activeJob();
  const box = h('div', { class: 'scroll' });
  const yrs = (r, k) => (!r.ev ? '' : r.ev.exp[k].known ? r.ev.exp[k].years : '?');
  const said = (r, k) => (!r.an ? '' : r.an[k] || h('span', { class: 'mute' }, 'Not mentioned'));
  const paint = () => {
    const rows = visibleRows();
    box.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Save'), COLS.map(([t], i) => h('th', { 'aria-sort': S.sort?.i === i ? (S.sort.dir > 0 ? 'ascending' : 'descending') : null }, h('button', { onclick: () => { S.sort = { i, dir: S.sort?.i === i ? -S.sort.dir : t === 'Rating' ? -1 : 1 }; paint(); } }, t, S.sort?.i === i ? (S.sort.dir > 0 ? ' ▲' : ' ▼') : ''))))),
      h('tbody', {}, rows.map((r) => h('tr', { onclick: (e) => { if (!e.target.closest('input,button')) details(r.id); } },
        h('td', {}, ['shortlisted', 'matched'].includes(r.group) ? h('input', { type: 'checkbox', 'aria-label': `Shortlist ${r.an.name || r.rec.fileName}`, checked: r.group === 'shortlisted', disabled: running(), onchange: async (e) => { await edit(r.rec, { pick: e.target.checked }); keepScroll(draw); } }) : ''),
        h('td', { class: 'num' }, r.rank ?? ''), h('td', { class: 'num' }, r.score !== null ? h('span', { class: 'score' }, r.score.toFixed(1)) : '', r.score !== null && r.ev.incomplete ? h('div', { class: 'warn small' }, 'incomplete') : ''),
        h('td', {}, h('button', { class: 'link', onclick: () => details(r.id) }, r.an?.name || r.rec.fileName), r.an?.profession ? h('div', { class: 'mute' }, r.an.profession) : ''),
        h('td', {}, h('span', { class: `tag ${r.group}` }, GROUP_WORD[r.group])),
        h('td', { class: 'why' }, r.reason, r.warnings.slice(0, 3).map((w) => h('div', { class: 'warn' }, w)), r.warnings.length > 3 ? h('div', { class: 'warn' }, `and ${r.warnings.length - 3} more`) : ''),
        h('td', { class: 'num' }, yrs(r, 'relevant')), h('td', { class: 'num' }, yrs(r, 'total')), h('td', { class: 'num' }, yrs(r, 'gcc')), h('td', { class: 'num' }, yrs(r, 'current')),
        h('td', {}, said(r, 'visa')), h('td', {}, said(r, 'location')), h('td', {}, said(r, 'nationality')), h('td', { class: 'num' }, r.an?.phone || ''), h('td', {}, r.an?.email || ''))))),
    rows.length ? '' : h('p', { class: 'pad mute' }, 'No candidates here.'));
  };
  paint();
  const tile = (k, t, n) => h('button', { 'aria-pressed': String(S.group === k), onclick: () => { S.group = k; draw(); } }, h('b', {}, n), t);
  const nats = [...new Set(result.rows.filter((r) => r.an).map((r) => r.an.nationality || 'Not mentioned'))].sort();
  const retry = S.records.filter((r) => (r.status === 'failed' && !r.unreadable) || r.a2error).length;
  const sum = Object.entries(GROUPS).filter(([k]) => c[k]).map(([k]) => c[k]).join(' + ');
  return [h('div', { class: 'row between' }, h('div', {}, h('h1', {}, `${job.title}: ${plural(c.shortlisted, 'candidate')} shortlisted`), h('p', { class: 'mute' }, `Asked for ${job.shortlist}. Tick or untick candidates to change the shortlist. Open a row to see the resume.`)), h('div', { class: 'row' }, h('button', { disabled: running() || !c.shortlisted, onclick: packDialog }, 'Client Pack'), h('button', { class: 'main', disabled: running() || !c.shortlisted, onclick: () => saveShortlist() }, 'Save Shortlist'))),
    stale() ? h('div', { class: 'note' }, 'These results are for the earlier requirements. ', h('button', { onclick: () => go('run') }, 'Screen again')) : null,
    result.balanced ? h('div', { class: 'note good' }, `All ${result.uploaded} resumes are accounted for: ${sum} = ${result.uploaded}.`) : h('div', { class: 'note bad', role: 'alert' }, c.pending ? `${plural(c.pending, 'resume')} not screened yet. ` : 'The groups do not add up to the number uploaded. ', running() ? 'Screening is still running.' : h('button', { onclick: () => go('run') }, 'Finish screening')),
    c.review || c.failed ? h('div', { class: 'note' }, [c.review && `${plural(c.review, 'resume')} in Needs Review`, c.failed && `${plural(c.failed, 'file')} could not be read`].filter(Boolean).join(' and '), '. Please check them yourself so nobody is missed. ', retry && !running() ? h('button', { onclick: retryFailed }, `Try ${retry} again`) : '') : null,
    result.tiedAtLimit ? h('div', { class: 'note' }, `${plural(result.tiedAtLimit, 'extra candidate')} selected because of an exact tie at the limit. Untick any you do not want.`) : null,
    h('div', { class: 'groups' }, tile('all', 'All', result.uploaded), Object.entries(GROUPS).map(([k, t]) => tile(k, t, c[k]))),
    h('div', { class: 'row filters' }, h('input', { type: 'search', 'aria-label': 'Search candidates', placeholder: 'Search name, phone, profession…', value: S.search, oninput: (e) => { S.search = e.target.value; paint(); } }),
      nats.length > 1 ? h('select', { 'aria-label': 'Show nationality', onchange: (e) => { S.nat = e.target.value; paint(); } }, h('option', { value: '' }, 'All nationalities'), nats.map((n) => { const o = h('option', { value: n }, n); o.selected = S.nat === n; return o; })) : null,
      S.records.some((r) => r.pick !== undefined) ? h('button', { disabled: running(), onclick: async () => { for (const r of S.records) if (r.pick !== undefined) await edit(r, { pick: undefined }); draw(); } }, `Select the top ${job.shortlist} again`) : null),
    box];
}
const keepScroll = (f) => { const x = $('main').querySelector('.scroll')?.scrollLeft, y = scrollY; f(); scrollTo(0, y); const s = $('main').querySelector('.scroll'); if (s) s.scrollLeft = x; };

let openUrl = '';
async function details(id) {
  const r = result.rows.find((x) => x.id === id), { rec, an, ev } = r;
  const WORD = { met: 'Yes', partial: 'Partly', not_met: 'No', not_mentioned: 'Not mentioned' };
  const change = async (c) => { await edit(rec, c); keepScroll(draw); details(id); };
  const list = (t, a, cls) => (a?.length ? [h('h3', {}, t), h('ul', { class: cls }, a.map((x) => h('li', {}, x)))] : []);
  const move = h('select', { 'aria-label': 'Move to another group', disabled: running(), onchange: (e) => e.target.value && change({ manual: e.target.value, pick: undefined }) }, h('option', { value: '' }, 'Move to…'), ['matched', 'review', 'rejected', 'other'].filter((g) => g !== rec.manual && (g !== 'matched' || (ev && r.score === null))).map((g) => h('option', { value: g }, g === 'matched' ? 'Matched (will be rated)' : GROUPS[g])));
  const left = h('div', {}, h('div', { class: 'row between' }, h('h1', {}, an?.name || rec.fileName), h('button', { onclick: closeDialog, autofocus: true }, 'Close')),
    h('div', { class: 'row' }, h('span', { class: `tag ${r.group}` }, GROUP_WORD[r.group]), r.score !== null ? h('span', { class: 'score' }, `${r.score.toFixed(1)} / 10`) : null, r.rank ? h('span', { class: 'mute' }, `Rank ${r.rank}`) : null, r.checked ? h('span', { class: 'mute' }, 'Checked twice') : null),
    h('p', {}, h('br'), r.reason), h('div', { class: 'row' }, move, rec.manual ? h('button', { disabled: running(), onclick: () => change({ manual: '', pick: undefined }) }, 'Undo my move') : null,
      r.group === 'duplicate' ? [h('button', { disabled: running(), onclick: () => change({ keep: Date.now() }) }, 'Keep this one instead'), h('button', { disabled: running(), onclick: () => change({ notDup: true }) }, 'Not a duplicate')] : null),
    list('Please confirm', r.warnings, 'warn'),
    an ? [h('h3', {}, 'Details'), h('dl', { class: 'facts' }, [['Phone', an.phone], ['Email', an.email], ['Profession', an.profession], ['Location', an.location], ['Visa', an.visa], ['Nationality', an.nationality], ['Relevant experience', ev.exp.relevant.known ? `${ev.exp.relevant.years} years` : ''], ['Total experience', ev.exp.total.known ? `${ev.exp.total.years} years` : ''], ['GCC experience', ev.exp.gcc.known ? `${ev.exp.gcc.years} years` : ''], ['Current company', ev.exp.current.known ? `${ev.exp.current.years} years${ev.exp.current.company ? `, ${ev.exp.current.company}` : ''}` : '']].map(([a, b]) => [h('dt', {}, a), h('dd', {}, b || h('span', { class: 'mute' }, 'Not mentioned'))]))] : null,
    ev?.reqs.length ? [h('h3', {}, 'Your requirements'), ev.reqs.map((q) => h('div', { class: 'req' }, h('span', { class: `status-${q.status}` }, WORD[q.status]), ` ${q.text}`, q.note ? h('span', { class: 'mute' }, ` (${q.note})`) : '', q.evidence ? h('q', {}, q.evidence) : ''))] : null,
    r.score !== null ? [h('h3', {}, 'How the rating was made'), ev.parts.map((p) => h('div', { class: 'bar' }, p.label, h('meter', { min: 0, max: 1, value: p.ratio }), `${Math.round(p.ratio * 100)}% × ${Math.round(p.weight)}`))] : null,
    ev ? [list('Strengths', ev.strengths), list('Gaps', ev.gaps)] : null,
    an?.jobs.length ? [h('h3', {}, 'Work history'), an.jobs.map((j) => h('div', { class: 'req' }, h('b', {}, j.title), `, ${[j.company, j.country].filter(Boolean).join(', ')}`, h('div', { class: 'mute' }, `${j.start || 'no date'} to ${j.end || 'no date'} · ${{ full: 'Related', partial: 'Partly related', none: 'Not related' }[j.relevance]}`), j.evidence ? h('q', {}, j.evidence) : ''))] : null,
    h('p', { class: 'mute small' }, h('br'), `File: ${rec.path}`));
  const orig = h('div', { class: 'orig' });
  dialog(h('div', { class: 'split' }, left, orig), true);
  const blob = await store.getFile(id);
  URL.revokeObjectURL(openUrl);
  if (!blob) { orig.append(h('pre', {}, 'The original file is missing.')); return; }
  try {
    const p = await prepare(blob, rec.fileName);
    openUrl = URL.createObjectURL(p.kind === 'pdf' ? new Blob([blob], { type: 'application/pdf' }) : blob);
    orig.replaceChildren(p.kind === 'pdf' ? h('iframe', { src: openUrl, title: 'Original resume' }) : p.kind === 'image' ? h('img', { src: openUrl, alt: 'Original resume' }) : h('pre', {}, p.text || 'This Word file contains only pictures. Save the shortlist or open the original file to see them.'));
  } catch (e) { orig.replaceChildren(h('pre', {}, e.message)); }
}

// ---------- save ----------
/** Asks for a folder and saves into it, or downloads a ZIP where the browser cannot choose folders. */
async function deliver(problem, make, done) {
  try {
    if (window.showDirectoryPicker) {
      let dir;
      try { dir = await window.showDirectoryPicker({ mode: 'readwrite', id: 'accel-hr' }); } catch (e) { if (e.name === 'AbortError') return; if (e.name !== 'SecurityError' && e.name !== 'NotAllowedError') throw e; }
      if (dir) { closeDialog(); toast('Saving…'); const b = await make(); const name = await saveToFolder(dir, b); return done(b.count, `the folder "${name}" inside "${dir.name}"`); }
    }
    closeDialog(); toast('Preparing the ZIP file…');
    const b = await make();
    done(b.count, `"${await saveAsZip(b)}" in your Downloads`);
  } catch (e) { dialog([h('h2', {}, problem), h('p', {}, `${e.message}. Please try again, or choose another folder.`), h('button', { onclick: closeDialog }, 'Close')]); }
}
function packDialog() {
  compute();
  const n = result.counts.shortlisted, check = (label, on) => { const i = h('input', { type: 'checkbox', checked: on }); return [i, h('label', { class: 'row pad' }, i, label)]; };
  const [names, a] = check('Show the candidate names (otherwise "Candidate 01")', false), [rating, b] = check('Show my rating', false), [nationality, c] = check('Show nationality', false);
  dialog([h('h2', {}, `Client Pack for ${plural(n, 'candidate')}`), h('p', {}, `You get a folder with two parts: "${CLIENT}" has one ACCEL HR profile for each ticked candidate and a comparison sheet. "${PRIVATE}" has the names, phones and emails, only for you.`),
    a, b, c, h('div', { class: 'note' }, 'Phone, email and links are taken out automatically. Still open every profile and read it before you send it, and send only the client part.'),
    h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => { const opt = { names: names.checked, rating: rating.checked, nationality: nationality.checked }; deliver('The Client Pack was not saved completely', () => clientPack(activeJob(), result, opt), packed); } }, 'Create the pack'), h('button', { onclick: closeDialog }, 'Cancel'))]);
}
const packed = (n, where) => dialog([h('h2', {}, 'Client Pack is ready'), h('p', {}, `${plural(n, 'profile')} and the comparison sheet are in ${where}.`), h('p', {}, `Read each profile, then send only what is inside "${CLIENT}". Keep "${PRIVATE}" for yourself, and delete it when you no longer need it.`), h('p', { class: 'mute' }, 'The original resumes are not in this pack. Use Save Shortlist to keep them.'), h('button', { class: 'main', onclick: closeDialog }, 'Done')]);
function saveShortlist() {
  compute();
  const c = result.counts;
  const doSave = () => deliver('The shortlist was not saved completely', () => bundle(activeJob(), result, store.getFile), saved);
  const open = [c.review && `${plural(c.review, 'resume')} in Needs Review`, c.failed && `${plural(c.failed, 'file')} that could not be read`, c.pending && `${plural(c.pending, 'resume')} not screened yet`].filter(Boolean);
  if (!open.length) return doSave();
  dialog([h('h2', {}, 'Some resumes still need you'), h('p', {}, `There are ${open.join(' and ')}. A suitable person could be among them. They are listed in the Excel report, but their resumes are not saved with the shortlist.`),
    h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => { closeDialog(); S.group = c.review ? 'review' : c.failed ? 'failed' : 'all'; draw(); } }, 'Check them first'), h('button', { onclick: doSave }, 'Save anyway'))]);
}
const saved = (n, where) => { S.saved = true; dialog([h('h2', {}, 'Shortlist saved'), h('p', {}, `${plural(n, 'resume')} and the Excel report for all candidates are in ${where}.`), h('p', { class: 'mute' }, 'You can close the tab now. The app will forget all the resumes; only the files you saved remain.'), h('button', { class: 'main', onclick: closeDialog }, 'Done')]); };

// ---------- settings ----------
function settings(message) {
  const key = h('input', { type: 'password', class: 'wide', id: 'api-key', autocomplete: 'off', spellcheck: 'false', value: store.keyStore.get(), placeholder: 'sk-ant-…' });
  const keep = h('input', { type: 'checkbox', checked: store.keyStore.remembered() });
  const model = h('select', { id: 'model' }, Object.entries(MODELS).map(([k, m]) => { const o = h('option', { value: k }, m.label); o.selected = k === S.model; return o; }));
  const msg = h('p', { role: 'alert', class: 'bad-t' }, message && typeof message === 'string' ? message : '');
  const btn = h('button', { class: 'main', onclick: async () => {
    const k = key.value.trim();
    if (method.value === 'free') { closeDialog(); await useEngine('free'); return; }
    S.model = model.value; await store.setMeta('model', S.model);
    if (!k) { msg.textContent = 'Enter an API key, or choose the free reader.'; return; }
    btn.disabled = true; msg.textContent = 'Checking the key…';
    try { await new Reader(k, S.model).testKey(); store.keyStore.set(k, keep.checked); closeDialog(); await useEngine('ai'); toast(keep.checked ? 'API key works and is saved on this computer.' : 'API key works. It is forgotten when you close this tab.'); } catch (e) { msg.textContent = e.message; btn.disabled = false; }
  } }, 'Save');
  const method = h('select', { id: 'method', onchange: () => { paid.hidden = method.value === 'free'; } }, [['free', 'Free reader, on this computer'], ['ai', 'Claude AI, paid by you (more accurate)']].map(([v, t]) => { const o = h('option', { value: v }, t); o.selected = v === (typeof message === 'string' ? 'ai' : S.engine); return o; }));
  const paid = h('div', {}, h('label', { for: 'api-key' }, 'Claude API key'), key, h('label', { class: 'row pad' }, keep, 'Remember on this computer (do not use on a shared computer)'),
    h('p', { class: 'mute small' }, 'The key is kept in this browser and sent only to Anthropic. Create one in the Claude Console (platform.claude.com) and set a monthly spending limit there.'),
    h('label', { for: 'model' }, 'AI model'), h('div', {}, model), h('p', { class: 'mute small' }, 'With this method, resumes are sent to Anthropic for reading. Anthropic can keep API data for up to 30 days.'));
  paid.hidden = method.value === 'free';
  dialog([h('h2', {}, 'Settings'), msg, h('label', { for: 'method' }, 'How resumes are read'), h('div', { class: 'pad' }, method), paid, h('div', { class: 'row' }, btn, h('button', { onclick: closeDialog }, 'Cancel')),
    h('h3', {}, 'Data on this computer'), h('button', { class: 'danger', disabled: running(), onclick: () => ask('Clear all data?', 'This removes all resumes, results, saved positions and settings from this browser. It cannot be undone. Your original files are not touched.', 'Clear all data', async () => { S.leaving = true; await store.clearEverything(); location.reload(); }, true) }, 'Clear all data')]);
}

// ---------- start ----------
$('settings').onclick = () => settings();
$('help').onclick = help;
// Closing the tab removes the resumes, so the browser asks first if the shortlist has not been saved.
addEventListener('beforeunload', (e) => { if (!S.saved && !S.leaving) e.preventDefault(); });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
for (const t of ['dragover', 'drop']) addEventListener(t, (e) => e.preventDefault()); // a file dropped outside the box must not replace the app
$('dialog').addEventListener('close', () => { if (!$('dialog').open) $('dialog').replaceChildren(); }); // a new message may already be showing
(async () => {
  try {
    S.jobs = await store.allJobs(); S.engine = await store.getMeta('engine') === 'ai' ? 'ai' : 'free';
    S.job = { ...upgradeJob(await store.getMeta('job')), engine: S.engine };
    S.model = MODELS[await store.getMeta('model')] ? await store.getMeta('model') : DEFAULT_MODEL;
  } catch (e) { toast('This browser is blocking storage (private window?). Work will not be kept.'); }
  draw();
})();
