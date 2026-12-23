import JSZip from 'jszip';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
export async function docx(lines, header) {
  const z = new JSZip(), W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const p = (t) => `<w:p><w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p>`;
  z.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  // contact details only in the page header, and the rest inside a table, as many real resumes do
  z.file('word/header1.xml', `<?xml version="1.0"?><w:hdr ${W}>${header.map(p).join('')}</w:hdr>`);
  z.file('word/document.xml', `<?xml version="1.0"?><w:document ${W}><w:body><w:tbl><w:tr><w:tc>${lines.map(p).join('')}</w:tc></w:tr></w:tbl></w:body></w:document>`);
  return z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
