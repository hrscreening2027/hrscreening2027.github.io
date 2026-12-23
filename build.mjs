import { build } from 'esbuild';
import { cp, mkdir, writeFile } from 'node:fs/promises';
// The old-Word reader also supports files on disk and .docx through extra libraries. The app does not use those parts.
const unused = { name: 'unused', setup(b) {
  b.onResolve({ filter: /^(yauzl|saxes|fs|path)$/ }, (a) => (a.importer.includes('word-extractor') ? { path: a.path, namespace: 'unused' } : undefined));
  b.onLoad({ filter: /.*/, namespace: 'unused' }, () => ({ contents: 'module.exports = {};' }));
} };
await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'app.js', alias: { stream: 'stream-browserify' }, inject: ['src/shim.js'], define: { global: 'globalThis' }, plugins: [unused], legalComments: 'linked' });
for (const f of ['index.html', 'styles.css', 'icon.svg']) await cp(`src/${f}`, f);
// Parts used by the free reader. They are served with the app, so no other website is contacted.
await mkdir('vendor', { recursive: true });
const M = 'node_modules/';
for (const [a, b] of [['pdfjs-dist/build/pdf.worker.min.mjs', 'pdf.worker.min.mjs'], ['pdfjs-dist/wasm/jbig2.wasm', 'jbig2.wasm'], ['pdfjs-dist/wasm/openjpeg.wasm', 'openjpeg.wasm'], ['pdfjs-dist/wasm/qcms_bg.wasm', 'qcms_bg.wasm'],
  ['tesseract.js/dist/worker.min.js', 'ocr-worker.min.js'], ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'ocr-core.wasm.js'], ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
  ['pdfjs-dist/LICENSE', 'LICENSE-pdfjs.txt'], ['tesseract.js/LICENSE.md', 'LICENSE-tesseract.txt']]) await cp(M + a, `vendor/${b}`);
await writeFile('.nojekyll', '');
console.log('Built');
