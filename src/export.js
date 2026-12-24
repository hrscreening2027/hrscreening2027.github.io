// Saves the shortlisted resumes and an Excel report covering every candidate.
import JSZip from 'jszip';
import { GROUP_WORD, GROUPS, shortlistNames, requirementList, safeName, WEIGHT_LABELS, EXP_KEYS } from './logic.js';

const esc = (s) => String(s ?? '').replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').slice(0, 32000);
const col = (i) => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
function sheetXml(rows, widths, table) {
  const cell = (v, r, c) => {
    const ref = `${col(c)}${r + 1}`, style = r === 0 && table ? 1 : 2;
    return typeof v === 'number' && Number.isFinite(v) ? `<c r="${ref}" s="${style}"><v>${v}</v></c>` : `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  };
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${table ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : ''}<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cell(v, i, c)).join('')}</row>`).join('')}</sheetData>${table ? `<autoFilter ref="A1:${col(rows[0].length - 1)}${rows.length}"/>` : ''}</worksheet>`;
}
export async function workbook(sheets) {
  const z = new JSZip();
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const main = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  z.file('[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${main}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${main}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${main}.worksheet+xml"/>`).join('')}</Types>`);
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  z.file('_rels/.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  z.file('xl/workbook.xml', `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  z.file('xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`);
  z.file('xl/styles.xml', `${X}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF17324D"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`);
  sheets.forEach((s, i) => z.file(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.rows, s.widths, s.table)));
  return z.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: `${main}.sheet` });
}

const ORDER = Object.keys(GROUPS);
export const inReportOrder = (rows) => [...rows].sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || (a.rank || 0) - (b.rank || 0) || a.rec.order - b.rec.order);

export function buildReport(job, result, today = new Date()) {
  const y = (r, k) => (r.ev?.exp[k].known ? r.ev.exp[k].years : r.an ? 'Not clear' : '');
  const said = (r, k) => (r.an ? r.an[k] || 'Not mentioned' : '');
  const reqs = requirementList(job);
  const WORD = { met: 'Yes', partial: 'Partly', not_met: 'No', not_mentioned: 'Not mentioned' };
  const head = ['Group', 'Rank', 'Rating (1-10)', 'Name', 'Phone', 'Email', 'Profession found', 'Relevant years', 'Total years', 'GCC years', 'Years in current company', 'Visa', 'Location', 'Nationality', 'Reason', 'Please confirm', 'Strengths', 'Gaps', 'Checked twice', ...reqs.map((r) => r.text), 'File name'];
  const rows = inReportOrder(result.rows).map((r) => [
    GROUP_WORD[r.group], r.rank ?? '', r.score ?? '', r.an?.name || '', r.an?.phone || '', r.an?.email || '', r.an?.profession || '', y(r, 'relevant'), y(r, 'total'), y(r, 'gcc'), y(r, 'current'),
    said(r, 'visa'), said(r, 'location'), said(r, 'nationality'), r.reason, r.warnings.join('\n'), (r.ev?.strengths || []).join('\n'), (r.ev?.gaps || []).join('\n'), r.checked ? 'Yes' : 'No',
    ...reqs.map((q) => WORD[r.ev?.reqs.find((x) => x.id === q.id)?.status] || ''), r.rec.path || r.rec.fileName,
  ]);
  const widths = [16, 7, 12, 24, 18, 28, 22, 10, 10, 10, 12, 18, 20, 14, 44, 44, 36, 36, 10, ...reqs.map(() => 18), 36];
  const IMP = { must: 'Must Have', nice: 'Nice to Have', ignore: 'Ignored' };
  const setup = [['ACCEL HR - Resume screening report'], ['Position', job.title], ['Date', today.toLocaleDateString('en-GB')], ['Resumes uploaded', result.uploaded],
    ...ORDER.map((g) => [GROUPS[g], result.counts[g]]), [''], ['Requirement', 'Importance'],
    ...EXP_KEYS.filter((k) => job[k].imp !== 'ignore').map((k) => [`${WEIGHT_LABELS[k]}: ${[job[k].min && `at least ${job[k].min} years`, job[k].max && `at most ${job[k].max} years`].filter(Boolean).join(', ') || 'any'}`, IMP[job[k].imp]]),
    ...reqs.map((r) => [r.text, IMP[job[r.field].imp]]), [''], ['Ratings help you decide. Please read the resume before making a decision about a person.']];
  return workbook([{ name: 'All candidates', rows: [head, ...rows], widths, table: true }, { name: 'Summary', rows: setup, widths: [50, 22] }]);
}

export async function bundle(job, result, getFile) {
  const rows = result.ranked.filter((r) => r.group === 'shortlisted');
  const names = shortlistNames(rows);
  const files = [];
  for (let i = 0; i < rows.length; i++) {
    const blob = await getFile(rows[i].id);
    if (!blob) throw new Error(`The original file for ${names[i]} is missing`);
    files.push({ name: names[i], blob });
  }
  files.push({ name: 'Screening report - all candidates.xlsx', blob: await buildReport(job, result) });
  return { folder: `${safeName(job.title)} shortlist ${stamp(new Date())}`, files, count: rows.length };
}

export const stamp = (d, p = (n) => String(n).padStart(2, '0')) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}`;

const exists = async (dir, name) => { try { await dir.getDirectoryHandle(name); return true; } catch (e) { if (e.name === 'NotFoundError') return false; if (e.name === 'TypeMismatchError') return true; throw e; } };

/** Always writes into a new subfolder, so nothing is ever overwritten. Reads each file back to be sure. */
export async function saveToFolder(dir, { folder, files }) {
  let name = folder;
  for (let i = 2; await exists(dir, name); i++) name = `${folder} (${i})`;
  const sub = await dir.getDirectoryHandle(name, { create: true });
  for (const f of files) {
    const path = f.name.split('/'), file = path.pop();
    let at = sub;
    for (const d of path) at = await at.getDirectoryHandle(d, { create: true });
    const h = await at.getFileHandle(file, { create: true });
    const w = await h.createWritable();
    await w.write(f.blob); await w.close();
    if ((await h.getFile()).size !== f.blob.size) throw new Error(`${f.name} was not saved completely`);
  }
  return name;
}

export async function saveAsZip({ folder, files }) {
  const z = new JSZip();
  for (const f of files) z.file(`${folder}/${f.name}`, f.blob);
  download(await z.generateAsync({ type: 'blob' }), `${folder}.zip`);
  return `${folder}.zip`;
}
export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
