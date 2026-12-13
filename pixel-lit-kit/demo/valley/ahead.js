// Emberwick, the new page: the world run ahead, off the part of the browser that draws. Time let pass (an hour, a
// season, a year) and time away are lived in the Saga's own worker (demo/saga/runahead.js, the file saga.html uses, made
// here when first wanted; never a service worker), so the page goes on drawing and answering meanwhile. The page hands
// it the world as it stands and how far to live it; the worker hands back the world now and then (a moment), and
// in between only how far it has got. The last moment ends the run. The world comes out as the page itself would have
// lived it (the same strides; test/page/NF.cjs holds the worker to that).
// Where the worker cannot start (no module workers, the file would not load, no word within four seconds) or fails
// later, the page lives the time itself, a slice a frame, from the moment it shows: nothing is lost.
//   const ahead = createAhead({ off, send(), moment(m, job), failed(job) })
//   ahead.run(until, o)  start a run to `until` on the world's clock (o: secs, a watched time-lapse's length; every, the
//                        least ms between two moments; anything else is kept on the job). False: the page lives it.
//   ahead.stop()         let the run go: the world stays the moment shown
//   ahead.want()         the page is ready for the next moment (each frame; every two seconds while hidden)
export function createAhead({ off = false, send, moment, failed }) {
  let worker = null, ok = off ? false : null, job = null, ids = 0, wait = 0;
  function fail() { ok = false; clearTimeout(wait); try { worker?.terminate(); } catch { /* gone */ } worker = null; const j = job; job = null; if (j) failed?.(j); }
  function make() {
    if (ok !== null || worker) return;
    try { worker = new Worker(new URL(`../saga/runahead.js${new URL(import.meta.url).search}`, import.meta.url), { type: 'module' }); } catch { return fail(); }
    worker.onerror = worker.onmessageerror = (e) => { e.preventDefault?.(); fail(); };
    wait = setTimeout(fail, 4000);
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.k === 'ready') { clearTimeout(wait); ok = true; if (job && !job.sent) post(job); return; }
      if (m.k !== 'moment' || !job || m.id !== job.id) return;
      if (m.light) { job.ran = m.ms; return; }
      const j = job; j.ran = m.ms; if (m.done) job = null;
      moment(m, j);
    };
  }
  function post(j) { j.sent = true; worker.postMessage({ k: 'run', id: j.id, until: j.until, secs: j.secs || 0, marks: false, every: j.every ?? (j.secs ? 100 : 4000), ...send() }); }
  return {
    run(until, o = {}) {
      if (ok === false) return null;
      make(); if (ok === false) return null;
      job = { id: ++ids, until, sent: false, ran: null, ...o };
      if (ok) post(job);
      return job;
    },
    stop() { const j = job; if (!j) return; job = null; if (j.sent && worker) worker.postMessage({ k: 'stop', id: j.id }); },
    want() { if (job && job.sent && worker) worker.postMessage({ k: 'want', id: job.id, every: document.hidden ? 2000 : undefined }); },
    get job() { return job; }, get busy() { return !!job; }, get usable() { return ok !== false; }, get ready() { return ok === true; },
  };
}
