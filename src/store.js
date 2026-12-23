// Everything is kept in this browser only (IndexedDB). Nothing here is ever sent anywhere.
const DB = 'accel-hr-screening';
let dbp;
const open = () => (dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('jobs', { keyPath: 'id' });
    r.result.createObjectStore('records', { keyPath: 'id' });
    r.result.createObjectStore('files', { keyPath: 'id' });
    r.result.createObjectStore('meta');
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
export const allRecords = () => tx('records', 'readonly', (s) => s.getAll());
export const saveRecord = (r) => tx('records', 'readwrite', (s) => s.put(r));
export const addRecord = (r, blob) => tx(['records', 'files'], 'readwrite', (s, f) => { f.put({ id: r.id, blob }); s.put(r); });
export const getFile = async (id) => (await tx('files', 'readonly', (s) => s.get(id)))?.blob;
export const clearBatch = () => tx(['records', 'files'], 'readwrite', (s, f) => { s.clear(); f.clear(); });
export const getMeta = (k) => tx('meta', 'readonly', (s) => s.get(k));
export const setMeta = (k, v) => tx('meta', 'readwrite', (s) => s.put(v, k));
export async function clearEverything() {
  await tx(['jobs', 'records', 'files', 'meta'], 'readwrite', (a, b, c, d) => { a.clear(); b.clear(); c.clear(); d.clear(); });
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
