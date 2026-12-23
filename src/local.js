// Free reading on this computer: takes the text out of PDF, Word and pictures. Nothing leaves the browser.
import * as pdfjs from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import { prepare, UnreadableFile } from './files.js';
import { readText } from './rules.js';
import { checkAnalysis } from './logic.js';
import { pageLines } from './page.js';

const at = (p) => new URL(`vendor/${p}`, document.baseURI).href;
pdfjs.GlobalWorkerOptions.workerSrc = at('pdf.worker.min.mjs');

export class LocalReader {
  constructor() { this.cache = new Map(); this.free = true; }
  async ocr(canvas) {
    // One scan at a time: reading pictures is heavy work for a normal office computer.
    this.queue = (this.queue || Promise.resolve()).catch(() => {}).then(async () => {
      try {
        this.worker ??= await createWorker('eng', 1, { workerPath: at('ocr-worker.min.js'), corePath: at('ocr-core.wasm.js'), langPath: at('').replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none', gzip: true });
      } catch (e) { this.worker = null; throw new Error('The part that reads scans could not be loaded. Check your internet connection and press Try again'); }
      return (await this.worker.recognize(canvas)).data.text;
    });
    return this.queue;
  }
  async picture(src) {
    const bmp = src instanceof Blob ? await createImageBitmap(src).catch(() => { throw new UnreadableFile('The picture is damaged and cannot be opened'); }) : src;
    const k = Math.max(0.2, Math.min(2.5, 2000 / Math.max(1, bmp.width))); // small photos are enlarged, large ones reduced
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.min(12000, Math.round(bmp.height * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, bmp.width * k, bmp.height * k);
    const t = await this.ocr(c); c.width = 0; return t;
  }
  async pdf(blob) {
    let doc;
    const task = pdfjs.getDocument({ data: await blob.arrayBuffer(), wasmUrl: at(''), isEvalSupported: false, useSystemFonts: true });
    try { doc = await task.promise; } catch (e) { throw new UnreadableFile(e.name === 'PasswordException' ? 'The PDF is protected with a password' : 'The PDF is damaged and cannot be opened'); }
    try {
      const out = []; let scanned = false;
      for (let n = 1; n <= Math.min(doc.numPages, 15); n++) {
        const page = await doc.getPage(n), view = page.getViewport({ scale: 1 });
        const lines = pageLines((await page.getTextContent()).items, view.width);
        const text = lines.join('\n');
        // no usable text on the page means it is a scan
        if (text.replace(/[^\p{L}]/gu, '').length >= 60) out.push(text);
        else {
          const v = page.getViewport({ scale: Math.min(3, 2000 / view.width) }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
          await page.render({ canvas: c, viewport: v }).promise;
          const seen = await this.ocr(c); c.width = 0;
          if (seen.trim().length > text.length) { out.push(seen); if (seen.trim().length > 60) scanned = true; } else out.push(text);
        }
        page.cleanup();
      }
      return { text: out.join('\n'), scanned };
    } finally { task.destroy(); }
  }
  async text(rec, blob) {
    if (this.cache.has(rec.hash)) return this.cache.get(rec.hash);
    const p = await prepare(blob, rec.fileName, true);
    let r;
    if (p.kind === 'pdf') r = await this.pdf(blob);
    else if (p.kind === 'image') r = { text: await this.picture(blob), scanned: true };
    else { r = { text: p.text, scanned: false }; for (const pic of p.pictures || []) { r.text += `\n${await this.picture(pic)}`; r.scanned = true; } }
    if (r.text.replace(/[^\p{L}]/gu, '').length < 40) throw new UnreadableFile('No readable text was found. Please open the file and check it yourself');
    this.cache.set(rec.hash, r);
    return r;
  }
  async read(job, rec, blob, second) {
    const { text, scanned } = await this.text(rec, blob);
    const an = readText(text, job, { second, scanned });
    const bad = checkAnalysis(an, job);
    if (bad) throw new Error(bad);
    return an;
  }
  close() { this.worker?.terminate(); this.worker = null; }
}
