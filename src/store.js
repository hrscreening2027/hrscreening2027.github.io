// Only the position forms and settings are kept in this browser. Resumes are never written to disk by the app.
const DB = 'accel-hr-screening';
let dbp;
const open = () => (dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open(DB, 2);
  r.onupgradeneeded = () => {
    const db = r.result, has = (n) => db.objectStoreNames.contains(n);
    if (!has('jobs')) db.createObjectStore('jobs', { keyPath: 'id' });
    if (!has('meta')) db.createObjectStore('meta');
    // The first version stored resumes. Remove anything it left behind.
    for (const n of ['records', 'files']) if (has(n)) db.deleteObjectStore(n);
    for (const k of ['screened', 'spent']) r.transaction.objectStore('meta').delete(k);
  };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; ok(r.result); };
  r.onerror = () => no(r.error);
}));
async function tx(stores, mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(stores, mode);
    const req = fn(...[].concat(stores).map((s) => t.objectStore(s)));
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
export const allJobs = () => tx('jobs', 'readonly', (s) => s.getAll());
export const saveJob = (j) => tx('jobs', 'readwrite', (s) => s.put(j));
export const deleteJob = (id) => tx('jobs', 'readwrite', (s) => s.delete(id));
// Resumes and results live in memory only. They are gone as soon as the tab is closed or refreshed.
const files = new Map();
export const addFile = (id, blob) => files.set(id, blob);
export const getFile = async (id) => files.get(id);
export const clearBatch = () => files.clear();
export const getMeta = (k) => tx('meta', 'readonly', (s) => s.get(k));
export const setMeta = (k, v) => tx('meta', 'readwrite', (s) => s.put(v, k));
export async function clearEverything() {
  await tx(['jobs', 'meta'], 'readwrite', (a, b) => { a.clear(); b.clear(); });
  files.clear();
  for (const s of [localStorage, sessionStorage]) for (const k of Object.keys(s)) if (k.startsWith('accel-hr-')) s.removeItem(k);
}
export const keyStore = {
  get: () => sessionStorage.getItem('accel-hr-key') || localStorage.getItem('accel-hr-key') || '',
  remembered: () => !!localStorage.getItem('accel-hr-key'),
  set(key, remember) {
    this.clear();
    if (key) (remember ? localStorage : sessionStorage).setItem('accel-hr-key', key);
  },
  clear() { localStorage.removeItem('accel-hr-key'); sessionStorage.removeItem('accel-hr-key'); },
};
