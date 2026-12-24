// The free reader. Works out from plain resume text what the paid AI would otherwise report, using word lists and patterns.
// When it is not sure it says "not mentioned" or "unclear", so a person checks. It never guesses to reject.
import { requirementList, GCC } from './logic.js';
import { FAMILIES, SAME } from './professions.js';
export { FAMILIES };

// ---------- word lists (professions and synonyms are in professions.js) ----------
const TITLE_NOUN = /(?<![a-z])(manager|executive|officer|assistant|engineer|supervisor|coordinator|specialist|analyst|clerk|consultant|director|head|lead|leader|intern|trainee|representative|agent|associate|operator|controller|administrator|inspector|partner|owner|advisor|staff|worker|technician|in[- ]?charge)(?![a-z])/i;
const GENERIC = new Set('senior junior sr jr assistant asst executive manager officer coordinator supervisor specialist lead head chief general trainee intern part time full freelance the of and cum in a for to staff associate'.split(' '));

const PLACES = {
  'United Arab Emirates': 'uae|u\\.a\\.e|united arab emirates|dubai|abu dhabi|sharjah|ajman|ras al khaimah|rak|fujairah|umm al quwain|al ain|deira|bur dubai|jumeirah|jebel ali|musaffah|mussafah|jlt|jafza|al quoz|al nahda|karama',
  'Saudi Arabia': 'saudi arabia|saudi|ksa|riyadh|jeddah|dammam|al khobar|khobar|jubail|makkah|mecca|madinah|medina|yanbu', Qatar: 'qatar|doha|lusail', Kuwait: 'kuwait', Bahrain: 'bahrain|manama', Oman: 'oman|muscat|salalah|sohar',
  India: 'india|kerala|kochi|cochin|mumbai|bombay|delhi|bangalore|bengaluru|chennai|hyderabad|pune|kolkata|ahmedabad|gujarat|tamil nadu|karnataka|maharashtra|punjab india|trivandrum|thiruvananthapuram|calicut|kozhikode|thrissur|kannur|malappuram|kollam|kottayam|coimbatore|madurai|mangalore|goa|jaipur|lucknow|uttar pradesh|surat|noida|gurgaon|telangana|andhra pradesh|rajasthan',
  Pakistan: 'pakistan|karachi|lahore|islamabad|rawalpindi|faisalabad|peshawar|multan|sialkot', Bangladesh: 'bangladesh|dhaka|chittagong|sylhet', Nepal: 'nepal|kathmandu|pokhara', 'Sri Lanka': 'sri lanka|colombo|kandy',
  Philippines: 'philippines|manila|quezon city|cebu|davao|makati|laguna|cavite', Egypt: 'egypt|cairo|alexandria|giza', Jordan: 'jordan|amman', Lebanon: 'lebanon|beirut', Syria: 'syria|damascus|aleppo', Sudan: 'sudan|khartoum', Morocco: 'morocco|casablanca|rabat', Tunisia: 'tunisia|tunis',
  Kenya: 'kenya|nairobi|mombasa', Uganda: 'uganda|kampala', Nigeria: 'nigeria|lagos|abuja', Ghana: 'ghana|accra', Ethiopia: 'ethiopia|addis ababa', Cameroon: 'cameroon|douala', 'South Africa': 'south africa|johannesburg|cape town|durban',
  'United Kingdom': 'united kingdom|uk|england|london|manchester|birmingham', 'United States': 'united states|usa|new york|california|texas', Canada: 'canada|toronto|vancouver', Turkey: 'turkey|istanbul|ankara', China: 'china|beijing|shanghai|shenzhen', Singapore: 'singapore', Malaysia: 'malaysia|kuala lumpur', Indonesia: 'indonesia|jakarta', Iran: 'iran|tehran', Iraq: 'iraq|baghdad|erbil', Yemen: 'yemen|sanaa|aden', Russia: 'russia|moscow', Uzbekistan: 'uzbekistan|tashkent', France: 'france|paris', Germany: 'germany|berlin', Italy: 'italy|rome|milan', Spain: 'spain|madrid|barcelona', Portugal: 'portugal|lisbon|porto', Netherlands: 'netherlands|holland|amsterdam', Ireland: 'ireland|dublin', Belgium: 'belgium|brussels', Sweden: 'sweden|stockholm', Switzerland: 'switzerland|zurich|geneva', Austria: 'austria|vienna', Poland: 'poland|warsaw', Ukraine: 'ukraine|kyiv|kiev', Romania: 'romania|bucharest', Serbia: 'serbia|belgrade', Greece: 'greece|athens', Australia: 'australia|sydney|melbourne', 'New Zealand': 'new zealand|auckland', Japan: 'japan|tokyo', 'South Korea': 'south korea|seoul', Thailand: 'thailand|bangkok', Vietnam: 'vietnam|hanoi', Maldives: 'maldives', Afghanistan: 'afghanistan|kabul', Algeria: 'algeria|algiers', Libya: 'libya|tripoli', Palestine: 'palestine|gaza|ramallah', Tanzania: 'tanzania|dar es salaam', Rwanda: 'rwanda|kigali', Zimbabwe: 'zimbabwe|harare', Zambia: 'zambia|lusaka', Senegal: 'senegal|dakar', Kazakhstan: 'kazakhstan|almaty', Azerbaijan: 'azerbaijan|baku', Brazil: 'brazil|sao paulo', Mexico: 'mexico',
};
const PLACE_RE = Object.entries(PLACES).map(([c, p]) => [c, new RegExp(`(?<![a-z])(?:${p})(?![a-z])`, 'i')]);
const EMIRATES = ['dubai', 'abu dhabi', 'sharjah', 'ajman', 'ras al khaimah', 'fujairah', 'umm al quwain', 'al ain'];
const DEMONYMS = { indian: 'India', pakistani: 'Pakistan', bangladeshi: 'Bangladesh', nepali: 'Nepal', nepalese: 'Nepal', 'sri lankan': 'Sri Lanka', srilankan: 'Sri Lanka', filipino: 'Philippines', filipina: 'Philippines', philippine: 'Philippines', egyptian: 'Egypt', jordanian: 'Jordan', lebanese: 'Lebanon', syrian: 'Syria', sudanese: 'Sudan', moroccan: 'Morocco', tunisian: 'Tunisia', kenyan: 'Kenya', ugandan: 'Uganda', nigerian: 'Nigeria', ghanaian: 'Ghana', ethiopian: 'Ethiopia', cameroonian: 'Cameroon', 'south african': 'South Africa', british: 'United Kingdom', american: 'United States', canadian: 'Canada', turkish: 'Turkey', chinese: 'China', emirati: 'United Arab Emirates', omani: 'Oman', saudi: 'Saudi Arabia', yemeni: 'Yemen', iraqi: 'Iraq', iranian: 'Iran', palestinian: 'Palestine', russian: 'Russia', uzbek: 'Uzbekistan', indonesian: 'Indonesia', malaysian: 'Malaysia', french: 'France', german: 'Germany', italian: 'Italy', spanish: 'Spain' };

const VISA = {
  personal: /\b(own|personal|husband'?s?|father'?s?|spouse'?s?|wife'?s?|family|parents?'?|dependent|golden|green|free ?lance|self[- ]sponsored?|investor|partner)\b/i,
  visit: /\b(visit(?:ing)?|tourist)\b/i, cancelled: /\b(cancell?ed|cancell?ation)\b/i, student: /\bstudent\b/i,
  employment: /\b(employment|company|work|employer|working)\b/i, transferable: /\btransfer+able\b/i,
};
const LEVELS = [
  [5, /\b(ph\.?d|doctorate)\b/i], [4, /\b(master'?s?(?: degree| of| in)|m\.?b\.?a|m\.com|m\.?sc|m\.tech|post[- ]?graduat(?:e|ion)|mcom)\b/i],
  [3, /\b(bachelor'?s?|b\.? ?com|b\.?b\.?a|b\.? ?sc|b\.? ?tech|b\.e\b|b\.a\b|b\.?c\.?a|b\.?ed|graduat(?:e|ion)|university degree|degree (?:in|of)|acca|chartered accountant|undergraduate degree)\b/i],
  [2, /\b(diploma|associate degree|iti|polytechnic|vocational)\b/i], [1, /\b(higher secondary|high school|secondary school|senior secondary|hsc|s\.?s\.?l\.?c|s\.?s\.?c|12th|10th|10\+2|plus two|intermediate|matriculation|matric|a[- ]?levels?)\b/i],
];

const SECTIONS = [
  ['work', /^(?:(?:professional|work(?:ing)?|employment|career|job|relevant|previous|total)\s+)*(?:experiences?|history|employment|career (?:history|summary)|work history|employment (?:record|details)|organi[sz]ational experience)\b/i],
  ['education', /^(?:education(?:al)?|academics?|qualifications?|scholastic|professional qualifications?)\b/i],
  ['skills', /^(?:(?:key|technical|computer|core|it|professional|software|soft)\s+)*(?:skills?|competenc(?:e|ies|y)|proficienc(?:y|ies)|expertise|software|knowledge)\b/i],
  ['certs', /^(?:certificat(?:e|es|ions?)|courses?|training|trainings|licen[sc]es?|workshops?|achievements?|awards?)\b/i],
  ['personal', /^(?:personal|bio ?data|passport|other) (?:details?|information|info|profile|data|particulars)\b/i],
  ['summary', /^(?:(?:professional|career|executive|personal)\s+)*(?:summary|objectives?|profile|about me|about|overview)\b/i],
  ['other', /^(?:references?|referees?|languages?|hobbies|interests|declaration|projects?|contacts?(?: details| information)?)\b/i],
];

// ---------- text helpers ----------
const clean = (s) => s.replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u2018\u2019`´]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u00a0\u2000-\u200b\t]/g, ' ').replace(/[•●▪■◦➢✓✔❖*·]/g, ' ').replace(/ {2,}/g, ' ').trim();
// "W O R K E X P E R I E N C E": join the letters and split them again at the words used in headings.
const HEAD_WORDS = /(professional|work(?:ing)?|employment|career|experience|history|education(?:al)?|academic|qualifications?|personal|details|information|technical|computer|key|skills|summary|objective|profile|certifications?|languages?|references?|contact|about|me|and|courses|training)/gi;
const unspace = (l) => {
  if (!/^(?:[\p{L}&.] ){3,}[\p{L}&.:]$/u.test(l)) return l;
  const j = l.replace(/ /g, ''), words = j.match(HEAD_WORDS);
  return words && words.join('').length >= j.replace(/\W/g, '').length ? words.join(' ') : j;
};
const norm = (s) => ` ${clean(String(s)).toLowerCase().replace(/[^\p{L}\p{N}+#.]+/gu, ' ').replace(/\.(?=\s|$)/g, ' ').replace(/ +/g, ' ').trim()} `;
const quote = (s) => clean(s).slice(0, 160);
const stem = (w) => (w.length > 5 ? w.replace(/(?:isations?|izations?|ations?|ments?|ings?|ers?|ors?|ed|es|s)$/, '') : w.replace(/s$/, ''));
const countryOf = (text) => { let best = null; for (const [c, re] of PLACE_RE) { const m = re.exec(text); if (m && (!best || m.index < best.i)) best = { c, i: m.index }; } return best?.c || ''; };
const negated = (line, at) => /(?:\bno\b|\bnot\b|\bwithout\b|\black of\b|\bdon'?t have\b)[^.,;]{0,28}$/.test(line.slice(0, at));

// "should work in logistic companies" -> "logistic": words that people add around the thing they mean.
const FILLER = new Set('should must can have has had having worked work works working with in at on of the a an and or for his her their they who related relation field fields area areas type kind industry industries sector sectors company companies organisation organisations organization organizations firm firms background experience experienced knowledge good strong etc like doing do where which some any person candidate be able to where'.split(' '));
const core = (t) => { const w = t.replace(/^(?:day to day|daily) (?=.)/, '').split(' ').filter((x) => x && !FILLER.has(x)); return w.join(' ') || t; };
const stems = (t) => t.split(' ').map(stem).join(' ');
const GROUPS = SAME.map((g) => { const one = g[0].startsWith('>'); const forms = g.map((x) => norm(x.replace(/^>/, '')).trim()); return { one, forms, keys: new Set((one ? forms.slice(0, 1) : forms).flatMap((f) => [stems(f), stems(core(f))])) }; });
/** All accepted ways to write an item. */
function formsOf(item) {
  const want = norm(item).trim(), short = core(want), forms = new Set([want, short]);
  for (const g of GROUPS) if (g.keys.has(stems(want)) || g.keys.has(stems(short))) g.forms.forEach((f) => forms.add(f));
  return { want: short, forms };
}
/** Splits a phrase into known ideas, only when they cover every word of it. */
function partsOf(want) {
  let left = ` ${stems(want)} `; const out = [];
  const keys = GROUPS.flatMap((g) => [...g.keys].map((k) => [k, g.forms[0]])).sort((a, b) => b[0].length - a[0].length);
  for (const [k, name] of keys) if (left.includes(` ${k} `)) { left = left.replace(` ${k} `, ' | '); if (!out.includes(name)) out.push(name); }
  return /^[\s|]*$/.test(left) ? out : [];
}
/** Finds an item, or another way of writing it, in the resume. */
export function findItem(item, lines) {
  const { want, forms } = formsOf(item);
  let no = null;
  for (const form of forms) for (const l of lines) {
    const n = norm(l), at = n.indexOf(` ${form} `);
    if (at < 0) continue;
    if (negated(n, at + 1)) { no ??= l; continue; }
    return { status: 'met', evidence: quote(l), note: '' };
  }
  if (no) return { status: 'not_met', evidence: quote(no), note: 'the resume says so' };
  // Two known ideas in one phrase, such as "management where improved business": each is looked for on its own.
  const parts = partsOf(want);
  if (parts.length > 1) {
    const got = parts.map((p) => findItem(p, lines)), hit = got.filter((x) => x.status === 'met');
    if (hit.length === parts.length) return { status: 'met', evidence: quote([...new Set(hit.map((x) => x.evidence))].join(' / ')), note: '' };
    if (hit.length) return { ...hit[0], status: 'partial', note: `only part of this was found: ${parts.filter((_, i) => got[i].status === 'met').join(', ')}` };
  }
  const words = want.split(' ').filter((w) => w.length > 2 && !['and', 'the', 'with', 'for', 'manage', 'managing', 'good', 'basic', 'knowledge', 'skills', 'etc', 'experience', 'certificate', 'certification'].includes(w)).map(stem);
  if (!words.length) return { status: 'not_mentioned', evidence: '', note: '' };
  let best = { n: 0, l: '' };
  for (const l of lines) {
    const have = new Set(norm(l).trim().split(' ').map(stem));
    const n = words.filter((w) => have.has(w)).length;
    if (n > best.n) best = { n, l };
  }
  if (best.n === words.length && words.length > 1) return { status: 'met', evidence: quote(best.l), note: '' };
  if (best.n === words.length || (words.length > 2 && best.n / words.length >= 0.6)) return { status: 'partial', evidence: quote(best.l), note: 'similar wording found' };
  return { status: 'not_mentioned', evidence: '', note: '' };
}

// ---------- dates ----------
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const POINT = `(?:(?:\\d{1,2}(?:st|nd|rd|th)?[ ./-])?${MON}[ .,'/-]*(?:(?:19|20)\\d{2}|\\d{2}(?!\\d))|\\d{1,2}[./-]\\d{1,2}[./-](?:19|20)\\d{2}|\\d{1,2} ?[./-] ?(?:19|20)\\d{2}|(?:19|20)\\d{2}[./-]\\d{1,2}(?!\\d)|(?:19|20)\\d{2})`;
const NOW = "(?:present|current(?:ly)?(?: working)?|till (?:date|now|today)|to date|until now|now|today|ongoing|continuing|till|to-date|still working|date\\b(?! of)|onwards?)";
const RANGE = new RegExp(`(?<![\\d+])(${POINT})\\s*(?:-+|(?:up )?to|till|until|~|–|(?=onwards?\\b))\\s*(${NOW}|${POINT})(?![\\d])`, 'gi');
const SINCE = new RegExp(`\\b(?:since|from)\\s+(${POINT})(?!\\s*(?:-|to|till|until))`, 'gi');
function point(t) {
  t = t.toLowerCase().trim();
  if (new RegExp(`^${NOW}$`, 'i').test(t)) return 'present';
  const two = (y) => (y.length === 2 ? (Number(y) > 60 ? `19${y}` : `20${y}`) : y), out = (y, m) => (m >= 1 && m <= 12 ? `${two(y)}-${String(m).padStart(2, '0')}` : '');
  let x = /([a-z]{3})[a-z]*[ .,'/-]*(\d{4}|\d{2})$/.exec(t); if (x && MONTHS[x[1]]) return out(x[2], MONTHS[x[1]]);
  x = /^\d{1,2}[./-](\d{1,2})[./-](\d{4})$/.exec(t); if (x) return out(x[2], +x[1]) || x[2];
  x = /^(\d{1,2}) ?[./-] ?(\d{4})$/.exec(t); if (x) return out(x[2], +x[1]);
  x = /^(\d{4})[./-](\d{1,2})$/.exec(t); if (x) return out(x[1], +x[2]) || x[1];
  return /^\d{4}$/.test(t) ? t : '';
}

// ---------- titles ----------
// "Key Account Manager" and "Account Executive" are sales jobs; "Accounts Executive" is accounting.
const noSalesAccount = (t) => t.replace(/\bkey accounts?\b|\baccount (?=manager|executive|director)/gi, 'client ');
const familiesIn = (t) => Object.keys(FAMILIES).filter((k) => FAMILIES[k].t.test(k === 'accounting' ? noSalesAccount(t) : t));
const isTitle = (t) => t.length < 110 && (familiesIn(t).length > 0 || TITLE_NOUN.test(t));
function target(job) {
  const titles = [job.title, ...job.similar].map((t) => norm(t).trim()).filter(Boolean);
  const fams = familiesIn(job.title); // the first family named in the title is the profession
  const first = fams.sort((a, b) => job.title.search(FAMILIES[a].t) - job.title.search(FAMILIES[b].t))[0] || null;
  return { titles, family: first, keys: titles.map((t) => t.split(' ').filter((w) => !GENERIC.has(w)).map(stem)).filter((k) => k.length) };
}
function titleMatch(title, want) {
  const n = norm(want.family === 'accounting' ? noSalesAccount(title) : title);
  if (want.titles.some((t) => n.includes(` ${t} `))) return true;
  const have = new Set(n.trim().split(' ').map(stem));
  if (want.keys.some((k) => k.every((w) => have.has(w)))) return true;
  return !!want.family && familiesIn(title).includes(want.family);
}
const dutyHits = (text, fam) => (fam ? new Set([...text.matchAll(FAMILIES[fam].d)].map((m) => m[0].toLowerCase())).size : 0);

// ---------- reading ----------
function sectionize(lines) {
  let now = 'top';
  return lines.map((l) => {
    const t = l.replace(/^[\d.)\s]+/, '').replace(/[:\-_|\s]+$/, '');
    if (t.length < 48 && t.split(' ').length <= 6 && !/\d{4}/.test(t)) for (const [k, re] of SECTIONS) if (re.test(t) && !(k === 'work' && /years?/i.test(t))) { now = k; return { l, s: k, head: true }; }
    // "Education: B.Com" on one line
    const inline = /^([A-Za-z ]{4,28}):\s*\S/.exec(l);
    if (inline) for (const [k, re] of SECTIONS) if (re.test(inline[1]) && ['education', 'skills', 'certs'].includes(k)) { if (now !== 'work') now = k; return { l, s: k }; }
    return { l, s: now };
  });
}

// Personal details that follow the last job without a heading of their own.
export const PERSONAL = /^(?:nationality|date of birth|d\.?o\.?b|birth ?date|age|gender|sex|religion|marital(?: status)?|visa(?: status| type)?|passport(?: (?:no|number|details))?|address|(?:permanent|present|current|home) address|father'?s? name|mother'?s? name|spouse|husband|emirates id|mobile|phone|contact|e-?mail|whatsapp|linkedin|languages?|references?|declaration|height|weight|full name|name)\b\s*(?:no\.?|number)?\s*(?:[:|-]|$)/i;
// headings and labels inside a job are not duties
const isLabel = (x) => /^(?:responsibilit|dut(?:y|ies)|key (?:resp|dut|role|achiev)|company|designation|duration|location|employer)[^:]{0,24}:?/i.test(x) && x.length < 60;
function readJobs(rows, want, dutyItems) {
  const spots = [];
  rows.forEach((r, i) => {
    if (r.head || ['education', 'certs', 'personal', 'skills'].includes(r.s)) return;
    let any = false;
    for (const m of r.l.matchAll(RANGE)) { any = true; spots.push({ i, start: point(m[1]), end: point(m[2]), text: m[0] }); }
    if (!any) for (const m of r.l.matchAll(SINCE)) if (/present|current|work/i.test(r.l) || isTitle(r.l)) spots.push({ i, start: point(m[1]), end: 'present', text: m[0] });
  });
  const used = new Set(spots.map((s) => s.i));
  const jobs = [];
  spots.forEach((s, k) => {
    const prevEnd = k ? spots[k - 1].i : -1, next = spots[k + 1]?.i ?? rows.length;
    const own = rows[s.i].l.replace(s.text, ' ').replace(/\(\s*\)/g, ' ').replace(/^(?:duration|period|date|from|tenure)\s*:?/i, '').replace(/[|()[\],\s-]+$/, '').replace(/^[|()[\],\s-]+/, '').trim();
    const ok = (j) => j > prevEnd && j < next && j >= 0 && j < rows.length && !rows[j].head && !(used.has(j) && j !== s.i);
    const near = [s.i - 1, s.i + 1, s.i - 2, s.i + 2, s.i - 3].filter(ok).filter((j) => rows[j].l.length < 110 && !/^(?:responsibilit|dut(?:y|ies)|key (?:resp|dut|role|achiev|skill))/i.test(rows[j].l) && !/[a-z]\.$/.test(rows[j].l));
    const labelled = near.find((j) => /^(?:designation|position|job title|title|role|post)\s*[:-]/i.test(rows[j].l));
    let title = '', at = s.i;
    if (labelled !== undefined) { title = rows[labelled].l.replace(/^[^:-]+[:-]\s*/, ''); at = labelled; }
    else if (own && isTitle(own)) title = own;
    else { const j = near.find((x) => isTitle(rows[x].l)); if (j !== undefined) { title = rows[j].l; at = j; } }
    // When the title is written under the dates, the company is under them too. The lines above belong to the job before.
    if (at > s.i) for (let n = near.length; n--;) if (near[n] < s.i) near.splice(n, 1);
    if (k) for (let n = near.length; n--;) if (near[n] < at - 1) near.splice(n, 1); // further up is the job before
    // the text of this job: up to the next date line, without the lines that introduce the next job
    const body = [];
    for (let j = s.i + 1; j < Math.min(next, rows.length) && !rows[j].head; j++) if (j !== at) body.push(rows[j].l);
    if (next < rows.length && body.length > 1 && isTitle(body.at(-1)) && !/[.]$/.test(body.at(-1))) body.pop();
    if (/\b(university|college|school|bachelor|master|b\.?com|diploma|degree)\b/i.test(`${own} ${title}`) && !familiesIn(title).length) return;
    const around = [own, title, ...near.slice(0, 3).map((j) => rows[j].l)].join(' | ');
    if (!title && rows[s.i].s !== 'work' && !/company|employer|llc|l\.l\.c|ltd|pvt|group|trading/i.test(around)) return;
    // "Accountant, Blue Creek Trading": the profession is judged from the title part only
    const cut = title.split(/\s+(?:at|with|in|@)\s+|\s*[|,;]\s*|\s+-\s+/);
    const pick = cut.find((x) => titleMatch(x, want) && isTitle(x)) || cut.find((x) => isTitle(x)) || cut[0] || '';
    const beside = (at === s.i ? [s.i + 1, s.i - 1] : near).filter((j) => near.includes(j)).map((j) => rows[j].l).filter((x) => x !== title && x.length < 70 && (!isTitle(x) || (countryOf(x) && !TITLE_NOUN.test(x))));
    const sure = beside.find((x) => countryOf(x) || /\b(llc|l\.l\.c|ltd|limited|pvt|fz[ec]o?|group|trading|company|co\.|inc|est)\b/i.test(x)), firm = sure || beside[0];
    const fams = familiesIn(pick), text = body.join('\n');
    const hits = dutyHits(text, want.family) + dutyItems.filter((d) => findItem(d, body).status === 'met').length;
    let relevance = 'none';
    if (pick && titleMatch(pick, want)) relevance = /\b(cum|and|&)\b|\/|&/i.test(pick) && fams.some((f) => f !== want.family) ? 'partial' : 'full';
    else if (hits >= 2) relevance = 'partial';
    const named = cut.filter((x) => x !== pick).join(', ') || (at !== s.i ? own : '');
    jobs.push({ title: clean(pick).replace(/^(?:\d{1,2}\s*[).:-]|[:;.-])\s*/, '') || 'Title not clear', company: clean(named || firm || '').replace(/^(?:company(?: name)?|employer|organi[sz]ation)\s*[:-]\s*/i, '').replace(/[\s,.(-]*(?:\b(?:from|since|working)\b|\((?:present|current)?)?[\s,.(-]*$/i, '').slice(0, 80), company_guess: !named && !sure, points: body.slice(0, Math.max(0, body.findIndex((x) => PERSONAL.test(x)) + 1 || body.length + 1) - 1).filter((x) => x.length > 14 && x !== firm && !isLabel(x)).slice(0, 6).map((x) => x.slice(0, 220)), country: countryOf(`${own} | ${title}`) || countryOf(sure || '') || countryOf(around) || countryOf(body.slice(0, 2).join(' ')), start: s.start, end: s.end, relevance, evidence: quote(body.find((x) => x.length > 25) || rows[at].l), fams });
  });
  return jobs;
}

function level(text) { for (const [n, re] of LEVELS) if (re.test(text)) return n; return 0; }

function readName(rows, email, joined) {
  const lines = rows.map((r) => r.l);
  const said = lines.slice(0, 40).map((l) => /^(?:full |candidate )?name\s*[:|-]\s*([\p{L} .'-]{3,50})/iu.exec(l)?.[1]).find(Boolean);
  if (said) return clean(said);
  if (joined) return joined[0] + joined.slice(1).toLowerCase();
  for (const raw of rows.filter((r) => !r.head && !['skills', 'certs', 'education', 'work'].includes(r.s)).map((r) => r.l).slice(0, 12)) for (const l of raw.split(/\s*[|,]\s*/)) {
    const t = l.replace(/^(?:mr|mrs|ms|dr|miss)\.?\s+/i, '').trim(), w = t.split(/\s+/);
    if (w.length < 2 || w.length > 5 || !/^[\p{L} .'-]+$/u.test(t) || t.length > 45) continue;
    if (/\b(resume|curriculum|vitae|cv|bio|data|address|profile|summary|objective|personal|contact|details|experience|skills|education|phone|mobile|email|professional|career|years?|system|certificate)\b/i.test(t) || isTitle(t) || countryOf(t)) continue;
    if (!w.every((x) => /^\p{Lu}/u.test(x) || /^(?:al|bin|binti|de|da|van|el|dela|s|k)$/i.test(x))) continue;
    return t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase()) : t;
  }
  const local = (email || '').split('@')[0].replace(/[\d_.-]+/g, ' ').trim();
  return local.includes(' ') ? local.replace(/\b\w/g, (c) => c.toUpperCase()) : '';
}

/** Returns the same kind of record the AI returns. second = a looser look for signs that a set-aside person is suitable. */
export function readText(text, job, { second = false, scanned = false } = {}) {
  const raw = String(text).split(/\r?\n/).map(clean).filter(Boolean), lines = raw.map(unspace);
  // a name in spaced letters loses its word breaks, so it is used only when no better name is found
  const joined = lines.find((l, i) => i < 8 && l !== raw[i] && !l.includes(' ') && l.length > 5 && !isTitle(l)) || '';
  const rows = sectionize(lines), all = lines.join('\n'), want = target(job);
  const letters = all.match(/\p{L}/gu)?.length || 0, latin = all.match(/[A-Za-z\u00c0-\u024f]/g)?.length || 0;
  const foreign = letters > 60 && latin / letters < 0.6;
  const email = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(all.replace(/ ?@ ?/g, '@'))?.[0].replace(/\.$/, '') || '';
  const phones = [...all.matchAll(/(?:\+|00)?\d[\d ()./-]{7,18}\d/g)].map((m) => m[0].trim()).filter((p) => { const d = p.replace(/\D/g, ''); return d.length >= 9 && d.length <= 15 && !new RegExp(RANGE.source, 'i').test(p) && !/^\d{1,2}[./-]\d{1,2}[./-]\d{4}/.test(p) && !/^784/.test(d); });
  const phone = phones.find((p) => /^(?:\+|00)?(?:971|0?5\d)/.test(p.replace(/[ ()-]/g, ''))) || phones[0] || '';

  // a dates range that names a job, plus titles without any date
  const jobs = readJobs(rows, want, job.duties.items);
  const workLines = rows.filter((r) => r.s === 'work' && !r.head && !/^skills?\b/i.test(r.l)).map((r) => r.l);
  if (!jobs.length) {
    for (const l of workLines) {
      if (l.length > 90 || /[a-z]\.$/.test(l) || !isTitle(l) || jobs.length >= 6) continue;
      const cut = l.split(/\s+(?:at|with|@)\s+|\s*[|,;]\s*|\s+-\s+/), pick = cut.find((x) => isTitle(x));
      jobs.push({ title: pick, company: cut.filter((x) => x !== pick).join(', '), country: countryOf(l), start: '', end: '', relevance: titleMatch(pick, want) ? 'full' : 'none', evidence: quote(l), points: [], fams: familiesIn(pick) });
    }
  }

  // what the resume claims about itself
  const claim = (re) => { const m = re.exec(all); return m ? Number(m[1]) : null; };
  const Y = '(\\d{1,2}(?:\\.\\d)?)\\s*\\+?\\s*(?:plus )?(?:years?|yrs?)';
  const stated_total_years = claim(new RegExp(`${Y}[^\\n]{0,40}experience`, 'i')) ?? claim(new RegExp(`experience[^\\n\\d]{0,20}${Y}`, 'i'));
  const stated_gcc_years = claim(new RegExp(`${Y}[^\\n.,]{0,40}(?:gcc|gulf|uae|u\\.a\\.e|dubai|middle east)`, 'i'));
  let stated_relevant_years = null;
  if (want.family) for (const m of all.matchAll(new RegExp(`${Y}([^\\n.]{0,60})`, 'gi'))) if (FAMILIES[want.family].t.test(m[2])) { stated_relevant_years = Number(m[1]); break; }

  // ---------- profile ----------
  const head = rows.filter((r) => r.s === 'top' || r.s === 'summary').map((r) => r.l).slice(0, 14);
  const headline = head.find((l) => l.length < 70 && isTitle(l) && !/@/.test(l)) || '';
  const full = jobs.filter((j) => j.relevance === 'full'), part = jobs.filter((j) => j.relevance === 'partial');
  const key = (j) => (j.end === 'present' ? '9999' : j.end || j.start || '0');
  const latest = [...jobs].sort((a, b) => (key(a) < key(b) ? 1 : -1))[0];
  const known = [...new Set(jobs.flatMap((j) => j.fams))].filter((f) => f !== want.family);
  const profession = latest?.title && latest.title !== 'Title not clear' ? latest.title : headline || '';
  let profile_match, profile_reason;
  const hitsAll = dutyHits(all, want.family), titleAnywhere = lines.some((l) => l.length < 70 && want.titles.some((t) => norm(l).includes(` ${t} `)));
  if (foreign) [profile_match, profile_reason] = ['unclear', 'The resume is not in English, and the free reader reads only English'];
  else if (full.length && latest.relevance === 'full') [profile_match, profile_reason] = ['match', `Works as ${latest.title}`];
  else if (full.length) [profile_match, profile_reason] = ['partial', `Was ${full[0].title}; the latest job is ${latest.title}`];
  else if (jobs.some((j) => j.relevance === 'partial' && titleMatch(j.title, want))) [profile_match, profile_reason] = ['partial', `Mixed role: ${part[0].title}`];
  else if (part.length) [profile_match, profile_reason] = ['unclear', `${part[0].title}, but the duties include work of this position`];
  else if (jobs.length && known.length) [profile_match, profile_reason] = headline && titleMatch(headline, want) ? ['unclear', `Presented as ${headline}, but the jobs listed are different`] : ['different', `Work history is ${latest.title}`];
  else if (jobs.length) [profile_match, profile_reason] = ['unclear', 'The listed jobs could not be matched to a profession'];
  else if (headline && titleMatch(headline, want)) [profile_match, profile_reason] = ['match', `Presented as ${headline}; no dated jobs were found`];
  else if (headline && familiesIn(headline).length) [profile_match, profile_reason] = ['different', `Presented as ${headline}`];
  else [profile_match, profile_reason] = ['unclear', 'No jobs could be found in the resume'];
  if (second && profile_match === 'different' && (titleAnywhere || hitsAll >= 3)) [profile_match, profile_reason] = ['unclear', 'Words of this position appear elsewhere in the resume'];
  // The second look also asks whether some jobs of this kind were missed because no date was found beside them.
  if (second && full.length) {
    const mentions = workLines.filter((l) => l.length < 90 && isTitle(l) && titleMatch(l, want) && !/[a-z]\.$/.test(l)).length;
    if (mentions > full.length + part.length) jobs.push({ title: job.title, company: '', country: '', start: '', end: '', relevance: 'full', evidence: 'Another job of this kind seems to have no clear dates', points: [], fams: [] });
  }

  // ---------- facts ----------
  const natLine = lines.find((l) => /\bnationality\b/i.test(l));
  let nationality = '';
  if (natLine) {
    const after = natLine.slice(natLine.search(/nationality/i) + 11).toLowerCase(), next = lines[lines.indexOf(natLine) + 1]?.toLowerCase() || '';
    for (const t of [after, after.replace(/\W/g, '').length < 3 ? next : '']) if (!nationality) nationality = Object.entries(DEMONYMS).find(([d]) => new RegExp(`\\b${d}\\b`).test(t.slice(0, 40)))?.[1] || countryOf(t.slice(0, 40));
  }
  const visaLines = lines.map((l, i) => (/\bvisa\s*(?:status|type)?\s*[:-]?\s*$/i.test(l) && l.length < 16 ? `${l} ${lines[i + 1] || ''}` : l)).filter((l) => l.length < 130 && /\bvisa\b/i.test(l) && (/visa\s*(?:status|type|validity)?\s*[:|-]/i.test(l) || !/\b(process|processing|stamping|applications?|renewals?|handled|handling|arrang\w+|manag\w+|card|formalities)\b/i.test(l)) && Object.values(VISA).some((re) => re.test(l)));
  const visaText = visaLines[0] || '';
  const visa = visaText ? quote(visaText.replace(/^.*?visa\s*(?:status|type)?\s*[:|-]\s*/i, '')) : '';
  const homeLine = /\b(permanent|home (?:country|town|address)|native|passport|father|place of (?:birth|issue))\b/i;
  const place = lines.filter((l) => /^(?:current |present |residential |my )?(?:address|location|residence|residing|city|based)\b/i.test(l) && !homeLine.test(l)).map((l) => (l.replace(/^(?:current |present |residential |my )?(?:address|location|residence|residing|city|based)\s*(?:in|:|\||-)?\s*/i, '').length < 4 ? `${l} ${lines[lines.indexOf(l) + 1] || ''}` : l));
  const topPlace = rows.slice(0, 9).filter((r) => !['work', 'education', 'skills', 'certs'].includes(r.s) && !/[a-z]{3}\.$/.test(r.l)).map((r) => r.l).filter((l) => l.length < 90 && countryOf(l) && !homeLine.test(l) && !isTitle(l) && !/nationality/i.test(l));
  const addr = place.find(countryOf) || topPlace[0] || '';
  const current = jobs.find((j) => j.end === 'present' && j.country);

  const degreeLines = lines.filter((l) => level(l) > 0 && !/\bms (?:office|excel|word)\b/i.test(l) && !/\b(taught|students|teaching)\b/i.test(l));
  const eduRows = rows.filter((r) => r.s === 'education').map((r) => r.l);

  const check = {
    visa(r) {
      if (!visaText) return none();
      const asked = Object.keys(VISA).filter((k) => job.visa.items.some((t) => VISA[k].test(t)));
      const has = Object.keys(VISA).filter((k) => VISA[k].test(visa || visaText));
      if (job.visa.items.some((t) => norm(visaText).includes(norm(t))) || asked.some((k) => has.includes(k))) return met(visaText);
      if (!asked.length || !has.length) return none();
      if (second && visaLines.length > 1) return none();
      return no(visaText, `resume says ${has.join(', ')}`);
    },
    location() {
      const t = job.location.text, country = countryOf(t), city = EMIRATES.find((e) => t.toLowerCase().includes(e));
      if (!country) return findItem(t, lines.slice(0, 15));
      if (addr) {
        if (countryOf(addr) === country) return city && !addr.toLowerCase().includes(city) ? { status: 'partial', evidence: quote(addr), note: `not clearly in ${city}` } : met(addr);
        if (current?.country === country) return { status: 'partial', evidence: quote(addr), note: 'address and current job are in different countries' };
        if (second && PLACE_RE.find(([c]) => c === country)[1].test(rows.filter((r) => r.s !== 'work').map((r) => r.l).join('\n'))) return none();
        return no(addr, `address is in ${countryOf(addr)}`);
      }
      if (current?.country === country) return met(`Current job: ${current.title}, ${current.country}`);
      return none();
    },
    education() {
      const need = level(job.education.text) || (/degree|graduat/i.test(job.education.text) ? 3 : 0);
      if (!need) return findItem(job.education.text, lines);
      const best = degreeLines.map((l) => [level(l), l]).sort((a, b) => b[0] - a[0])[0];
      if (!best) return none();
      if (best[0] >= need) {
        const field = [...job.education.text.toLowerCase().matchAll(/\b(account|commerce|financ|business|engineer|comput|market|human resource|safety|law|science|design)\w*/g)].map((m) => m[1]);
        const near = [...degreeLines, ...eduRows].join(' ').toLowerCase().replace(/b\.? ?com\b|m\.? ?com\b/g, 'commerce').replace(/\bacca\b/g, 'account').replace(/\b[bm]\.?b\.?a\b/g, 'business');
        return field.length && !field.some((f) => near.includes(f)) ? { status: 'partial', evidence: quote(best[1]), note: 'right level, but the subject is not clear' } : met(best[1]);
      }
      // Lower levels count as "not met" only when there really is an education entry to judge from.
      if (second && /\b(university|college|degree|graduat\w+)\b/i.test(all)) return none();
      return no(best[1], 'highest level found');
    },
  };
  const none = () => ({ status: 'not_mentioned', evidence: '', note: '' });
  const met = (l) => ({ status: 'met', evidence: quote(l), note: '' });
  const no = (l, note) => ({ status: 'not_met', evidence: quote(l), note });
  const listOf = { cert: job.certificates.items, soft: job.software.items, duty: job.duties.items, other: job.other.items, skill: job.skills.items, field: job.work.items };
  // The work background must be shown in the jobs. A word in the skills list or the objective is only a hint.
  let history = rows.filter((r) => r.s === 'work' && !r.head).map((r) => r.l);
  if (!history.length && jobs.length) history = rows.filter((r) => !r.head && !['skills', 'certs', 'education', 'personal', 'summary', 'other'].includes(r.s)).map((r) => r.l).slice(1);
  const inHistory = (item) => {
    const a = findItem(item, history);
    if (a.status === 'met') { const j = jobs.find((x) => findItem(item, [x.title, x.company, ...x.points]).status === 'met'); return { ...a, note: j?.company ? `at ${j.company}` : '' }; }
    const b = findItem(item, lines);
    if (b.status === 'met') return { status: 'partial', evidence: b.evidence, note: 'mentioned, but not shown in the jobs' };
    return a.status === 'not_mentioned' ? b : a;
  };
  const requirements = requirementList(job).map((r) => {
    if (check[r.id]) return { id: r.id, ...check[r.id](r) };
    const [, kind, n] = /^([a-z]+)(\d+)$/.exec(r.id);
    return { id: r.id, ...(kind === 'field' ? inHistory(listOf.field[n - 1]) : findItem(listOf[kind][n - 1], lines)) };
  });

  // ---------- is it one resume? ----------
  const signs = [email || phone, rows.some((r) => r.head && r.s === 'work') || jobs.length, degreeLines.length, rows.some((r) => r.head && r.s === 'skills') || headline, visaText || natLine].filter(Boolean).length;
  const covers = lines.filter((l) => /^(?:second |the )?(?:curriculum vitae|resume|cv|bio ?data)\b/i.test(l) && l.length < 60).length;
  const names = new Set(lines.map((l) => /^(?:full |candidate )?name\s*[:|-]\s*([\p{L} .'-]{3,50})/iu.exec(l)?.[1].toLowerCase().trim()).filter(Boolean));
  const mails = new Set([...all.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map((m) => m[0].toLowerCase()));
  const second1 = lines.some((l) => /^second resume\b/i.test(l));
  const people_count = (covers > 1 && mails.size > 1) || (names.size > 1 && mails.size > 1) || (second1 && mails.size > 1) ? 2 : 1;

  const good = requirements.filter((r) => r.status === 'met'), label = Object.fromEntries(requirementList(job).map((r) => [r.id, r.text]));
  return {
    is_resume: signs >= 2 || foreign, people_count, name: readName(rows, email, joined), phone, email, nationality,
    location: addr ? quote(onlyPlace(addr).replace(/^(?:current |present |residential |my )?(?:address|location|residence|residing|city|based)\s*(?:in\b|:|\||-)?\s*/i, '')) : current ? `Works in ${current.country}` : '', visa,
    profession, profile_match, profile_reason, profile_evidence: '', jobs: jobs.map(({ fams, ...j }) => j),
    no_experience: !jobs.length && /\bfresher\b|\bno (?:work )?experience\b/i.test(all), stated_total_years, stated_relevant_years, stated_gcc_years,
    requirements, strengths: [...full.slice(0, 2).map((j) => `${j.title}${j.company ? `, ${j.company}` : ''}`), ...good.slice(0, 2).map((r) => label[r.id])].slice(0, 4), gaps: [],
    hidden_instructions: /\b(?:ignore|disregard) (?:all|any|the|previous|above)[^\n]{0,30}(?:rules|instructions|prompts?)|rate this (?:candidate|resume|applicant)|\bsystem\s*:\s*\w+/i.test(all),
    education: degreeLines.filter((l) => l.length < 160).slice(0, 3).map(quote), skill_lines: rows.filter((r) => r.s === 'skills' && !r.head && r.l.length > 2 && r.l.length < 160).slice(0, 8).map((r) => r.l),
    scanned, free: true,
  };
}
export { GCC };

/** Takes the email, phone and name out of a line such as "Faisal Noor, Dubai UAE, 050 999 8888, f@example.com". */
function onlyPlace(line) {
  const parts = line.split(/\s*\|\s*/), part = parts.length > 1 && /@|\d{7}/.test(line.replace(/[ ()-]/g, '')) ? parts.find(countryOf) || line : line;
  const t = part.replace(/[\w.+-]+@[\w.-]+/g, ' ').replace(/(?:\+|00)?\d[\d ()-]{7,}\d/g, ' ').replace(/\s*[,|]\s*(?=[,|]|$)/g, '').replace(/ {2,}/g, ' ').replace(/^[\s,|]+/, '').trim();
  const bits = t.split(/\s*,\s*/), from = bits.findIndex(countryOf);
  return t !== part && from > 0 && /^\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)+$/u.test(bits[0]) && /^\p{L}/u.test(line) && from === 1 && line.startsWith(bits[0]) && line.includes('@') && parts.length === 1 ? bits.slice(1).join(', ') : t;
}
/** City and country only, never the street or building. */
export function shortPlace(text) {
  const city = EMIRATES.find((e) => String(text).toLowerCase().includes(e)), country = countryOf(String(text));
  return [city && city.replace(/\b\w/g, (c) => c.toUpperCase()), country].filter(Boolean).join(', ');
}
/** What to suggest in the form for this job title. */
export function suggestionsFor(title) { const f = target({ title: title || '', similar: [] }).family; return f ? FAMILIES[f] : null; }
export const familyOf = (title) => target({ title, similar: [] }).family;
