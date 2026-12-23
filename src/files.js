// Turns each resume file into something the AI can read. Files that cannot be read raise a clear message.
import JSZip from 'jszip';
import WordExtractor from 'word-extractor';
import { Buffer } from 'buffer';

export const ACCEPTED = ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png'];
const MAX_BYTES = 20 * 1024 * 1024; // the API accepts 32 MB per request, and files grow by a third when sent
const SYSTEM_FILES = /^(thumbs\.db|desktop\.ini|\.ds_store|~\$.*|\._.*)$/i;
export const isSystemFile = (name) => SYSTEM_FILES.test(name);
export const extOf = (name) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] || '').toLowerCase();

export class UnreadableFile extends Error {}

export async function hashOf(blob) {
  const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const starts = (u8, ...sig) => sig.every((b, i) => u8[i] === b);
/** Uses the real content, because resumes are often saved with the wrong extension. */
function sniff(u8) {
  if (new TextDecoder('latin1').decode(u8.subarray(0, 1024)).includes('%PDF-')) return 'pdf';
  if (starts(u8, 0x50, 0x4b, 3, 4)) return 'docx';
  if (starts(u8, 0xd0, 0xcf, 0x11, 0xe0)) return 'doc';
  if (starts(u8, 0xff, 0xd8, 0xff)) return 'image';
  if (starts(u8, 0x89, 0x50, 0x4e, 0x47)) return 'image';
  return '';
}

export function toBase64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

async function imageBlock(blob) {
  let bmp;
  try { bmp = await createImageBitmap(blob); } catch { throw new UnreadableFile('The picture is damaged and cannot be opened'); }
  const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)));
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const jpg = await c.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
  return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: toBase64(new Uint8Array(await jpg.arrayBuffer())) } };
}

/** Reads body, tables, text boxes, headers and footers. Contact details are often in the header. */
export function wordXmlText(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new UnreadableFile('The Word file is damaged and cannot be opened');
  let out = '';
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType !== 1) continue;
      const t = c.localName;
      if (t === 'Fallback' || t === 'del' || t === 'instrText') continue; // Fallback repeats the text box above it
      if (t === 't') out += c.textContent;
      else if (t === 'tab') out += '\t';
      else if (t === 'br' || t === 'cr') out += '\n';
      else { walk(c); if (t === 'p') out += '\n'; else if (t === 'tc') out = out.replace(/\n$/, '') + ' | '; else if (t === 'tr') out = out.replace(/ \| $/, '') + '\n'; }
    }
  };
  walk(doc);
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function docxBlocks(buf, plain) {
  let zip;
  try { zip = await JSZip.loadAsync(buf); } catch { throw new UnreadableFile('The Word file is damaged and cannot be opened'); }
  if (!zip.file('word/document.xml')) throw new UnreadableFile('This is not a Word document');
  const names = Object.keys(zip.files);
  const order = [...names.filter((n) => /^word\/header\d*\.xml$/.test(n)).sort(), 'word/document.xml', ...names.filter((n) => /^word\/(footer|footnotes)\d*\.xml$/.test(n)).sort()];
  const parts = [];
  for (const n of order) { const t = wordXmlText(await zip.file(n).async('string')); if (t && !parts.includes(t)) parts.push(t); }
  const text = parts.join('\n\n');
  const blocks = text ? [{ type: 'text', text }] : [], pictures = [];
  if (text.length < 300) { // a scan pasted into Word
    const pics = names.filter((n) => /^word\/media\/.+\.(png|jpe?g)$/i.test(n)).slice(0, 8);
    for (const n of pics) { const b = new Blob([await zip.file(n).async('uint8array')]); pictures.push(b); if (!plain) blocks.push(await imageBlock(b)); }
  }
  if (!blocks.length && !pictures.length) throw new UnreadableFile('The Word file is empty');
  return { blocks, text, pictures };
}

async function docBlocks(u8) {
  let d;
  try { d = await new WordExtractor().extract(Buffer.from(u8)); } catch { throw new UnreadableFile('This old Word file (.doc) cannot be opened. Open it in Word, save it as PDF and add it again'); }
  const text = [d.getHeaders?.({ includeFooters: false }), d.getTextboxes?.(), d.getBody(), d.getFooters?.()].filter((t) => t && t.trim()).join('\n\n').trim();
  if (text.length < 40) throw new UnreadableFile('No text found in this old Word file (.doc). Save it as PDF and add it again');
  return { blocks: [{ type: 'text', text }], text };
}

/** Checks and opens a file. plain = text only, for the free reader. Returns { kind, blocks, text, pictures } */
export async function prepare(blob, fileName, plain = false) {
  if (!blob || blob.size === 0) throw new UnreadableFile('The file is empty');
  const u8 = new Uint8Array(await blob.arrayBuffer());
  const kind = sniff(u8);
  if (!kind) throw new UnreadableFile(ACCEPTED.includes(extOf(fileName)) ? 'The file is damaged and cannot be opened' : `This file type (${extOf(fileName) || 'unknown'}) is not supported. Use PDF, Word, JPG or PNG`);
  if (plain && (kind === 'pdf' || kind === 'image')) return { kind, blocks: [], text: '' };
  if (kind === 'image') return { kind, blocks: [await imageBlock(blob)], text: '' };
  if (kind === 'docx') return { kind, ...(await docxBlocks(u8, plain)) };
  if (kind === 'doc') return { kind, ...(await docBlocks(u8)) };
  if (u8.length > MAX_BYTES) throw new UnreadableFile('The PDF is larger than 20 MB. Save a smaller copy and add it again');
  return { kind, blocks: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: toBase64(u8) } }], text: '' };
}
export const mimeOf = (name) => ({ pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' })[extOf(name)] || 'application/octet-stream';
