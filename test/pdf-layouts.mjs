// Prints designed resumes to real PDF files with Chrome, then reads them back the way the app does.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pageLines } from '../src/page.js';
import { readText } from '../src/rules.js';
import { evaluate } from '../src/logic.js';
import { JOB } from './fixtures.mjs';
const side = `<h3>CONTACT</h3><p>+971 50 123 9876</p><p>noura.s@example.com</p><p>Deira, Dubai, UAE</p><h3>SKILLS</h3><p>Tally Prime</p><p>MS Excel</p><p>QuickBooks</p><h3>LANGUAGES</h3><p>English</p><p>Arabic</p><h3>PERSONAL DETAILS</h3><p>Nationality: Jordanian</p><p>Visa Status: Father's visa</p>`;
const jobHtml = (t, c, d, items) => `<div class="j"><b>${t}</b><span>${d}</span></div><p><i>${c}</i></p><ul>${items.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const main = `<h3>WORK EXPERIENCE</h3>${jobHtml('Senior Accountant', 'Palm Crescent Trading LLC, Dubai, UAE', 'Mar 2020 - Present', ['Manage daily accounts, ledgers and bank reconciliation', 'Prepare VAT documentation and file returns with the authority every quarter', 'Supervise invoicing for three branches'])}${jobHtml('Accountant', 'Petra Stone Works, Amman, Jordan', 'Jun 2016 - Feb 2020', ['Accounts payable and receivable', 'Monthly payroll for sixty staff'])}<h3>EDUCATION</h3><p>Bachelor of Accounting, University of Jordan, 2016</p>`;
const css = `body{font:12px Arial;margin:24px}.j{display:flex;justify-content:space-between}h1{margin:0}h3{margin:14px 0 4px}p{margin:3px 0}`;
const name = '<h1>NOURA SALEH</h1><p>Senior Accountant</p>';
const pages = {
  'side column left': `<style>${css}.g{display:grid;grid-template-columns:200px 1fr;gap:28px}</style>${name}<div class="g"><div>${side}</div><div>${main}</div></div>`,
  'side column right': `<style>${css}.g{display:grid;grid-template-columns:1fr 180px;gap:28px}</style>${name}<div class="g"><div>${main}</div><div>${side}</div></div>`,
  'one column, dates on the right': `<style>${css}</style>${name}${side}${main}`,
  'coloured side bar, name inside': `<style>${css}.g{display:grid;grid-template-columns:210px 1fr;gap:20px}.s{background:#234;color:#fff;padding:12px}</style><div class="g"><div class="s">${name}${side}</div><div>${main}</div></div>`,
  'side bar left, name on the right': `<style>${css}.g{display:grid;grid-template-columns:200px 1fr;gap:28px}</style><div class="g"><div>${side}</div><div>${name}${main}</div></div>`,
  'table with borders': `<style>${css}td{border:1px solid;padding:4px}</style>${name}${side}<h3>WORK EXPERIENCE</h3><table><tr><td>Company</td><td>Position</td><td>Period</td></tr><tr><td>Palm Crescent Trading LLC, Dubai, UAE</td><td>Senior Accountant</td><td>03/2020 - Present</td></tr><tr><td>Petra Stone Works, Amman, Jordan</td><td>Accountant</td><td>06/2016 - 02/2020</td></tr></table><h3>EDUCATION</h3><p>Bachelor of Accounting, 2016</p>`,
  'letters spaced apart': `<style>${css}h1,h3{letter-spacing:4px}</style>${name}${side}${main}`,
};
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage(); let bad = 0;
for (const [k, html] of Object.entries(pages)) {
  await p.setContent(html); const d = await pdfjs.getDocument({ data: new Uint8Array(await p.pdf({ format: 'A4', printBackground: true })), verbosity: 0 }).promise; let text = '';
  for (let n = 1; n <= d.numPages; n++) { const g = await d.getPage(n); text += `${pageLines((await g.getTextContent()).items, g.getViewport({ scale: 1 }).width).join('\n')}\n`; }
  const an = readText(text, JOB), e = evaluate(an, JOB, new Date(2026, 11, 23));
  try {
    assert.equal(e.group, 'matched', e.reason); assert.equal(an.name, k.startsWith('letters') ? 'Nourasaleh' : 'Noura Saleh'); assert.equal(an.email, 'noura.s@example.com'); assert.equal(an.nationality, 'Jordan'); assert.ok(e.exp.relevant.years > 10.3 && e.exp.relevant.years < 10.8, `years ${e.exp.relevant.years}`);
    for (const id of ['visa', 'location', 'education', 'soft1', 'soft2']) assert.equal(an.requirements.find((r) => r.id === id).status, 'met', id);
    console.log('PASS', k);
  } catch (x) { bad++; console.log('FAIL', k, x.message.split('\n')[0], '\n', text.slice(0, 900), JSON.stringify(an.jobs)); }
}
await b.close(); process.exit(bad ? 1 : 0);
