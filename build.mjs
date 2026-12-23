import { build } from 'esbuild';
import { cp, writeFile } from 'node:fs/promises';
// The old-Word reader also supports files on disk and .docx through extra libraries. The app does not use those parts.
const unused = { name: 'unused', setup(b) {
  b.onResolve({ filter: /^(yauzl|saxes|fs|path)$/ }, (a) => (a.importer.includes('word-extractor') ? { path: a.path, namespace: 'unused' } : undefined));
  b.onLoad({ filter: /.*/, namespace: 'unused' }, () => ({ contents: 'module.exports = {};' }));
} };
await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'app.js', alias: { stream: 'stream-browserify' }, inject: ['src/shim.js'], define: { global: 'globalThis' }, plugins: [unused], legalComments: 'linked' });
for (const f of ['index.html', 'styles.css', 'icon.svg']) await cp(`src/${f}`, f);
await writeFile('.nojekyll', '');
console.log('Built');
