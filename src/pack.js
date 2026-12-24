// The Client Pack: clean candidate profiles without contact details, a comparison sheet, and a private contact list for the recruiter.
import JSZip from 'jszip';
import { requirementList, safeName, EXP_KEYS } from './logic.js';
import { shortPlace, PERSONAL } from './rules.js';
import { workbook, stamp } from './export.js';

const esc = (s) => String(s ?? '').replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const EXP = { relevant: 'Relevant experience', current: 'Time in current company', total: 'Total experience', gcc: 'GCC experience' };
const STATUS = { met: 'Yes', partial: 'Partly', not_met: 'No', not_mentioned: 'To be confirmed' };

/** Removes everything that lets a client reach the person directly. hideName also removes the name. */
export function scrub(text, an, hideName) {
  let t = String(text || '');
  for (const x of [an.email, an.phone]) if (x) t = t.split(x).join(' ');
  t = t.replace(/[\w.+-]+\s?@\s?[\w-]+(?:\.[\w-]+)*/g, ' ').replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' ').replace(/\b[\w-]{3,}\.(?:com|net|org|ae|in|me|io|co)(?:\/\S*)?(?![\w])/gi, ' ').replace(/\b(?:linkedin|facebook|instagram|whatsapp|skype|telegram)\b\s*[:/-]?\s*\S*/gi, ' ')
    // Phone, passport and ID numbers. Years and date ranges such as 2018 - 2020 stay.
    .replace(/(?:\+|\b00)?\(?\d[\d ()./-]{5,}\d/g, (m) => { const d = m.replace(/\D/g, ''); return d.length >= 7 && !/^\s*(?:19|20)\d\d\s*[-/ ]+\s*(?:19|20)\d\d\s*$/.test(m) && !/^(?:\d{1,2}[./-])?\d{1,2}[./-](?:19|20)\d\d(?:\s*-\s*(?:\d{1,2}[./-])?\d{1,2}[./-](?:19|20)\d\d)?$/.test(m.trim()) ? ' ' : m; })
    .replace(/\b[A-Z]{1,2}\d{6,9}\b/g, ' ').replace(/\b(?:mobile|mob|phone|tel|telephone|cell|contact(?: no| number)?|e-?mail|passport(?: no| number)?)\b\.?\s*[:.-]?\s*(?=$|[|,;)\s])/gi, ' ');
  if (hideName) for (const w of String(an.name || '').split(/[^\p{L}]+/u).filter((x) => x.length > 2)) t = t.replace(new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, 'giu'), ' ');
  return t.replace(/\s*[|,;]\s*(?=[|,;]|$)/g, '').replace(/^[\s|,;:.-]+/, '').replace(/\s{2,}/g, ' ').trim();
}

/** Everything the client may see about one candidate. Both the profile and the comparison use only this. */
export function clientView(row, i, job, opt) {
  const { an, ev } = row, clean = (t) => (PERSONAL.test(String(t || '').trim()) ? '' : scrub(t, an, !opt.names)), no = `Candidate ${String(i + 1).padStart(2, '0')}`;
  const y = (k) => (ev.exp[k].known ? `${ev.exp[k].years} years` : 'To be confirmed');
  return {
    no, name: opt.names && an.name ? an.name : no, profession: clean(an.profession),
    facts: [...EXP_KEYS.map((k) => [EXP[k], y(k)]), ['Present location', shortPlace(an.location) || 'To be confirmed'], ['Visa', scrub(an.visa, an, true) || 'To be confirmed'], ...(opt.nationality ? [['Nationality', an.nationality || 'To be confirmed']] : []), ...(opt.rating && row.score !== null ? [['Match with your requirements', `${row.score.toFixed(1)} / 10`]] : [])],
    reqs: ev.reqs.filter((r) => !['visa', 'location'].includes(r.id) || r.status !== 'not_mentioned').map((r) => [r.text.replace(' in the jobs:', ':'), STATUS[r.status]]),
    jobs: an.jobs.map((j) => ({ title: clean(j.title), company: [clean(j.company), j.country && !j.company?.includes(j.country) ? j.country : ''].filter(Boolean).join(', '), dates: [when(j.start), when(j.end)].filter(Boolean).join(' - '), points: (j.points?.length ? j.points : [j.evidence]).map(clean).filter((x) => x.length > 8) })),
    education: (an.education || ev.reqs.filter((r) => r.id === 'education' && r.status !== 'not_mentioned').map((r) => r.evidence)).map(clean).filter((x) => x.length > 2),
    skills: [...new Set([...ev.reqs.filter((r) => ['skills', 'software', 'certificates'].includes(r.field) && r.status === 'met').map((r) => r.text.replace(/^[^:]+: /, '')), ...(an.skill_lines || []).map(clean).map((x) => x.replace(/^[\w ]{0,20}skills\s*:\s*/i, ''))].filter((x) => x.length > 1))],
  };
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const when = (d) => (d === 'present' ? 'Present' : /^\d{4}-\d{2}$/.test(d || '') ? `${MON[+d.slice(5) - 1]} ${d.slice(0, 4)}` : d || '');

// ---------- Word document ----------
const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? '<w:b/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}${o.size ? `<w:sz w:val="${o.size}"/>` : ''}</w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
const para = (inner, style = '') => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${inner}</w:p>`;
const table = (rows, widths) => `<w:tbl><w:tblPr><w:tblStyle w:val="Grid"/><w:tblW w:w="${widths.reduce((a, b) => a + b)}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.map((r) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((c, i) => `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${i === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="EAEEF2"/>' : ''}</w:tcPr>${para(run(c, { b: i === 0 }), 'Cell')}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
export async function profileDoc(v, job, today = new Date()) {
  const body = [
    para(run(v.name), 'Title'), para(run([v.profession, `Proposed for: ${job.title}`].filter(Boolean).join('  |  '), { color: '586676' })),
    para(run('Key facts'), 'Heading1'), table(v.facts, [3400, 6200]),
    v.reqs.length ? para(run('Your requirements'), 'Heading1') + table(v.reqs, [7200, 2400]) : '',
    v.jobs.length ? para(run('Work experience'), 'Heading1') + v.jobs.map((j) => `<w:p><w:pPr><w:pStyle w:val="Job"/></w:pPr>${run(j.title, { b: true })}${j.dates ? `<w:r><w:tab/></w:r>${run(j.dates, { color: '586676' })}` : ''}</w:p>${j.company ? para(run(j.company, { color: '1C6B62' }), 'Company') : ''}${j.points.map((x) => para(run(x), 'Bullet')).join('')}`).join('') : '',
    v.education.length ? para(run('Education'), 'Heading1') + v.education.map((x) => para(run(x), 'Bullet')).join('') : '',
    v.skills.length ? para(run('Skills'), 'Heading1') + para(run(v.skills.join(', '))) : '',
    para(''), // Word needs a paragraph after a final table
  ].join('');
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', T = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  const st = (id, name, ppr, rpr, based = 'Normal') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${id === 'Normal' ? '' : `<w:basedOn w:val="${based}"/>`}<w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const z = new JSZip();
  z.file('[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${T}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${T}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${T}.numbering+xml"/><Override PartName="/word/header1.xml" ContentType="${T}.header+xml"/><Override PartName="/word/footer1.xml" ContentType="${T}.footer+xml"/></Types>`);
  z.file('_rels/.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="word/document.xml"/></Relationships>`);
  z.file('word/_rels/document.xml.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${O}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${O}/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="${O}/header" Target="header1.xml"/><Relationship Id="rId4" Type="${O}/footer" Target="footer1.xml"/></Relationships>`);
  z.file('word/document.xml', `${X}<w:document ${W}><w:body>${body}<w:sectPr><w:headerReference w:type="default" r:id="rId3"/><w:footerReference w:type="default" r:id="rId4"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1150" w:bottom="1000" w:left="1150" w:header="560" w:footer="480" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  z.file('word/header1.xml', `${X}<w:hdr ${W}><w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="A8660C"/></w:pBdr></w:pPr>${run('ACCEL HR', { b: true, color: '17324D', size: 28 })}${run('   Candidate profile', { color: '586676' })}</w:p></w:hdr>`);
  z.file('word/footer1.xml', `${X}<w:ftr ${W}><w:p>${run(`Prepared by ACCEL HR on ${today.toLocaleDateString('en-GB')}. Please contact ACCEL HR to arrange an interview.`, { color: '586676', size: 17 })}</w:p></w:ftr>`);
  z.file('word/numbering.xml', `${X}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="260"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`);
  z.file('word/styles.xml', `${X}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/><w:color w:val="1D2733"/><w:sz w:val="20"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault></w:docDefaults>
${st('Normal', 'Normal', '<w:spacing w:after="80"/>', '').replace('w:type="paragraph"', 'w:type="paragraph" w:default="1"')}${st('Title', 'Title', '<w:spacing w:before="60" w:after="20"/>', '<w:b/><w:color w:val="17324D"/><w:sz w:val="36"/>')}${st('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="260" w:after="90"/><w:outlineLvl w:val="0"/>', '<w:b/><w:color w:val="17324D"/><w:sz w:val="24"/>')}${st('Cell', 'Cell', '<w:spacing w:before="40" w:after="40"/>', '')}${st('Job', 'Job', '<w:keepNext/><w:tabs><w:tab w:val="right" w:pos="9600"/></w:tabs><w:spacing w:before="140" w:after="0"/>', '')}${st('Company', 'Company', '<w:keepNext/><w:spacing w:after="40"/>', '')}${st('Bullet', 'Bullet', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="30"/>', '')}
<w:style w:type="table" w:styleId="Grid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="D5DCE3"/>`).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="110" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`);
  return z.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: `${T}.document` });
}

export const CLIENT = 'For the client', PRIVATE = 'PRIVATE - do not send';
export async function clientPack(job, result, opt, today = new Date()) {
  const rows = result.ranked.filter((r) => r.group === 'shortlisted'), views = rows.map((r, i) => clientView(r, i, job, opt)), files = [];
  for (const v of views) files.push({ name: `${CLIENT}/${opt.names && v.name !== v.no ? `${v.no.replace('Candidate ', '')} ${safeName(v.name)}` : v.no} - ${safeName(job.title)}.docx`, blob: await profileDoc(v, job, today) });
  // side by side: one column for each candidate
  const facts = views[0].facts.map(([k], n) => [k, ...views.map((v) => v.facts[n][1])]);
  const reqs = requirementList(job).map((q) => [q.text.replace(' in the jobs:', ':'), ...rows.map((r) => STATUS[r.ev.reqs.find((x) => x.id === q.id)?.status] || '')]);
  const compare = [['', ...views.map((v) => v.name)], ['Present job', ...views.map((v) => v.profession)], ...facts, ...reqs, ['Education', ...views.map((v) => v.education.join('\n') || 'To be confirmed')], ['Skills', ...views.map((v) => v.skills.join(', '))]];
  files.push({ name: `${CLIENT}/Comparison - ${safeName(job.title)}.xlsx`, blob: await workbook([{ name: 'Comparison', rows: compare, widths: [38, ...views.map(() => 30)], table: true }]) });
  const own = [['No.', 'Name', 'Phone', 'Email', 'Rating (1-10)', 'Confirm before sending', 'Resume file'], ...rows.map((r, i) => [views[i].no, r.an.name || '', r.an.phone || '', r.an.email || '', r.score, r.warnings.join('\n'), r.rec.path || r.rec.fileName])];
  files.push({ name: `${PRIVATE}/Contact details - only for me.xlsx`, blob: await workbook([{ name: 'Contacts', rows: own, widths: [14, 28, 20, 32, 12, 60, 40], table: true }]) });
  return { folder: `${safeName(job.title)} client pack ${stamp(today)}`, files, count: rows.length };
}
