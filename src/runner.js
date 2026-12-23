// Runs the screening: first check for every resume, then the independent second check.
import { assign, needsRecheck, aiSignature } from './logic.js';
import { prepare, UnreadableFile } from './files.js';
import { StopBatch, SlowDown, FileProblem } from './ai.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Runner {
  /** deps: { reader, job, records, getFile, save(record), onChange() } */
  constructor(deps) { Object.assign(this, deps); this.parallel = deps.parallel || 4; this.paused = false; this.slowWait = deps.slowWait ?? 15000; this.active = 0; }
  pause() { this.paused = true; }

  /** Drops readings made for different requirements, so old answers are never mixed with new ones. */
  async reset() {
    const sig = aiSignature(this.job);
    for (const r of this.records) {
      if (r.sig === sig && r.status !== 'pending') continue;
      if (r.status === 'failed' && r.unreadable) continue;
      if (r.a1 || r.status !== 'pending') {
        Object.assign(r, { status: 'pending', a1: null, a2: null, a2error: '', error: '', manual: '', pick: undefined, sig: '' });
        await this.save(r);
      }
    }
  }

  async run() {
    await this.reset();
    const sig = aiSignature(this.job);
    // Identical files are read once; the copies borrow the result.
    const firstOf = new Map();
    for (const r of this.records) if (r.status !== 'failed' && (!firstOf.has(r.hash) || (r.a1 && !firstOf.get(r.hash).a1))) firstOf.set(r.hash, r);
    const todo = this.records.filter((r) => r.status === 'pending' && firstOf.get(r.hash) === r);
    this.phase = 'first';
    this.onChange();
    const first = async (r) => {
      const { blocks } = await prepare(await this.getFile(r.id), r.fileName);
      r.a1 = await this.reader.readResume(this.job, blocks, false);
      r.status = 'done'; r.sig = sig; r.error = '';
      await this.save(r);
    };
    // One resume goes first, so the shared instructions are stored and cheaper for the rest.
    if (todo.length > 1) await this.pool([todo.shift()], first);
    await this.pool(todo, first);
    if (this.paused) return this.finish();
    for (const r of this.records) {
      if (r.status !== 'pending') continue;
      const src = firstOf.get(r.hash);
      r.status = src.status === 'done' ? 'done' : 'failed'; r.sig = sig; r.error = src.error || ''; r.unreadable = src.unreadable;
      await this.save(r);
    }
    this.phase = 'second';
    for (;;) {
      const list = needsRecheck(assign(this.records, this.job), this.job);
      if (!list.length || this.paused) break;
      this.secondLeft = list.length;
      this.onChange();
      await this.pool(list, async (r) => {
        const { blocks } = await prepare(await this.getFile(r.id), r.fileName);
        r.a2 = await this.reader.readResume(this.job, blocks, true);
        await this.save(r); this.secondLeft--;
      }, true);
    }
    return this.finish();
  }

  finish() { this.phase = this.paused ? 'paused' : 'finished'; this.onChange(); return this.phase; }

  async pool(items, work, second = false) {
    const queue = [...items];
    const tries = new Map();
    let limit = this.parallel, pauseUntil = 0;
    const worker = async (n) => {
      while (queue.length && !this.paused) {
        if (n >= limit) return;
        const gap = pauseUntil - Date.now();
        if (gap > 0) { await wait(Math.min(gap, 500)); continue; }
        const r = queue.shift();
        r.busy = true; this.onChange();
        try { await work(r); } catch (e) {
          if (e instanceof StopBatch) { this.paused = true; this.stopReason = e.message; }
          else if (e instanceof SlowDown && (tries.get(r) || 0) < 8) {
            tries.set(r, (tries.get(r) || 0) + 1); queue.push(r); limit = Math.max(1, limit - 1); pauseUntil = Date.now() + this.slowWait;
          } else {
            const msg = e instanceof UnreadableFile || e instanceof FileProblem ? e.message : e instanceof SlowDown ? 'The API stayed busy. Press Retry' : `Unexpected problem: ${e.message}`;
            if (second) r.a2error = msg;
            else Object.assign(r, { status: 'failed', error: msg, unreadable: e instanceof UnreadableFile, sig: aiSignature(this.job) });
            await this.save(r);
          }
        } finally { delete r.busy; this.onChange(); }
      }
    };
    while (queue.length && !this.paused) await Promise.all(Array.from({ length: limit }, (_, n) => worker(n)));
  }
}
