// Emberwick Saga: keeping the world. Nobody has to press Save. Every few seconds, and whenever the page is hidden
// or left, the page puts the whole world away in this browser together with the moment it did so. The next visit
// finds the world, and knows how long it has been.
//
// The world goes into IndexedDB, which takes it as it is (typed arrays and all, with no text to make) and has room
// for it however old it grows. Where that is not allowed, the world's own save text goes into localStorage instead,
// for as long as it fits. Where neither is allowed, nothing is kept, and the page says so.
const DB = 'emberwick', STORE = 'kept', LOCAL = 'emberwick-kept';

const asked = (request) => new Promise((ok, no) => { request.onsuccess = () => ok(request.result); request.onerror = () => no(request.error); });
const within = (ms, promise) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error('no answer')), ms))]);
//
// Since build 31 a copy is kept before an update (plan F1, kept-bNN). Each record put away carries the build of the page
// that wrote it (the note's `b`; the builds before 31 wrote none). When a page first opens a record an older build wrote,
// it first keeps a copy of that record as it was, under a name of its own, marked with the old build and the day, before
// anything new is written; `back(key)` puts today's valley aside as a copy in its turn and makes the copy the valley, so
// going back can be undone. The last two copies are kept. A record a newer build wrote is not opened, and `hold` stops this
// keeper writing over it. Everything stays in the one database and store the older builds know (they read their own
// record, 'saga', and nothing else), and each change is one transaction: it happens whole or not at all, so a write that
// fails leaves the record and its copies as they were.
const KEEP = 2;

// createKeeper(slot) -> { ready, read(), write(note, world, text), copy(why), back(key, build), hold(why), aside(), clear(),
//                         how, last, copies, same, held }
//   ready            resolves to where things are kept: 'database', 'local' or 'none'
//   read()           resolves to what was last put away: the note with `state` added (an object, or save text), or null;
//                    it also learns which copies are kept
//   write(note, world, text)   puts away `note` (small, plain) with the world: `world` is the simulation's state object,
//                    copied on the spot; `text()` makes its save text, and is only called if the text is needed.
//                    Resolves to whether it was kept (never, while held).
//   copy(why)        keeps a copy of the record as it is now; resolves to whether it was kept
//   back(key, build) makes the copy `key` the record, the record that was becoming a copy (why: 'back'); the copy itself
//                    stays kept while its record is an older build's than `build` (`same` names it: the record is that
//                    copy, untouched, until the next write). Resolves to whether it was done.
//   hold(why)        from now on nothing is written (a newer build's record lies here)
//   aside()          moves what is kept out of the way, under another name, so that the next write does not replace it:
//                    for a world that could not be brought back, which somebody may yet want
//   how, last        where things are kept, and when (Date.now()) something last was
//   copies           what is kept beside the record, oldest first: { key, at (when it was copied), b (the build that wrote
//                    it, or null: one before 31), saved (when it was last put away), t (the world's hour), why }
export function createKeeper(slot = 'saga') {
  let db = null, how = 'none', last = 0, copies = [], same = null, held = null;
  const ready = (async () => {
    try {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      db = await within(2500, new Promise((ok, no) => { open.onsuccess = () => ok(open.result); open.onerror = () => no(open.error); open.onblocked = () => no(new Error('blocked')); }));
      db.onversionchange = () => { db.close(); db = null; };                        // another page wants a newer database: let it
      db.onclose = () => { db = null; };
      how = 'database';
    } catch {
      db = null;
      try { localStorage.setItem(`${LOCAL}-try`, '1'); localStorage.removeItem(`${LOCAL}-try`); how = 'local'; } catch { how = 'none'; }
    }
    return how;
  })();
  const names = [`${LOCAL}-${slot}`, `${LOCAL}-${slot}-world`], INDEX = `${slot}-copies`, LINDEX = `${LOCAL}-${slot}-copies`;
  const forget = () => { for (const n of names) try { localStorage.removeItem(n); } catch { /* not allowed */ } };
  const done = (tx) => new Promise((ok) => { tx.oncomplete = () => ok(true); tx.onerror = tx.onabort = () => ok(false); });
  const markOf = (key, at, rec, why) => ({ key, at, b: Number.isFinite(rec.b) ? rec.b : null, saved: rec.at || 0, t: rec.state && Number.isFinite(rec.state.t) ? rec.state.t : null, why });
  // the newest KEEP of `list` (never dropping `stay`); `drop(key)` is told each one let go
  const newest = (list, stay, drop) => { const out = list.slice().sort((x, y) => x.at - y.at); while (out.length > KEEP) { const i = out.findIndex((m) => m.key !== stay); if (i < 0) break; drop(out.splice(i, 1)[0].key); } return out; };
  const local = { get: (k) => localStorage.getItem(k), put: (k, v) => localStorage.setItem(k, v), del: (k) => { try { localStorage.removeItem(k); } catch { /* not allowed */ } } };

  async function read() {
    await ready;
    if (db) try {
      const store = db.transaction(STORE).objectStore(STORE), [kept, index] = await within(4000, Promise.all([asked(store.get(slot)), asked(store.get(INDEX))]));
      if (index) { copies = index.list || []; same = index.same && kept && kept.at === index.at ? index.same : null; }   // (same: unless another page has written since)
      if (kept && kept.state) return kept;
    } catch { /* look in the other place */ }
    try {
      const index = JSON.parse(localStorage.getItem(LINDEX) || 'null'), note = JSON.parse(localStorage.getItem(names[0]) || 'null'), state = note && localStorage.getItem(names[1]);
      if (index && !copies.length) { copies = index.list || []; same = index.same && note && note.at === index.at ? index.same : null; }
      return note && state ? { ...note, state } : null;
    } catch { return null; }
  }
  function write(note, world, text) {
    if (held) return Promise.resolve(false);
    if (db) try {
      const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE); store.put({ ...note, state: world }, slot);      // copied here and now
      if (same) store.put({ list: copies, same: null }, INDEX);                                 // (the record is no longer the copy it was opened from)
      return new Promise((ok) => { tx.oncomplete = () => { last = Date.now(); same = null; ok(true); }; tx.onerror = tx.onabort = () => ok(false); });
    } catch { /* the database has gone, or will not take it: try the other place */ }
    if (how !== 'none') try {
      localStorage.setItem(names[1], text()); localStorage.setItem(names[0], JSON.stringify(note)); last = Date.now();
      if (same) { same = null; try { localStorage.setItem(LINDEX, JSON.stringify({ list: copies, same })); } catch { /* it is only a note */ } }
      return Promise.resolve(true);
    } catch { forget(); }
    return Promise.resolve(false);
  }
  async function copy(why = 'update') {
    await ready; const at = Date.now(), key = `${slot}-kept:${at}`;
    if (db) try {
      const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE), got = store.get(slot); let list = null;
      got.onsuccess = () => { const rec = got.result; if (!rec || !rec.state) return; const mark = markOf(key, at, rec, why); store.put({ kept: mark, rec }, key); list = newest([...copies, mark], null, (k) => store.delete(k)); store.put({ list, same: null }, INDEX); };
      if (await done(tx) && list) { copies = list; same = null; return true; }
      if (list) return false;                                                                   // (the database would not take it: nothing was changed)
    } catch { /* the database has gone: look in the other place */ }
    if (how === 'none') return false;
    const k = `${LOCAL}-${key}`;
    try {
      const note = local.get(names[0]), world = local.get(names[1]); if (note == null || world == null) return false;
      local.put(`${k}-world`, world); local.put(k, note);
      const list = newest([...copies, markOf(key, at, JSON.parse(note), why)], null, (old) => { local.del(`${LOCAL}-${old}`); local.del(`${LOCAL}-${old}-world`); });
      local.put(LINDEX, JSON.stringify({ list, same: null })); copies = list; same = null; return true;
    } catch { local.del(k); local.del(`${k}-world`); return false; }
  }
  async function back(key, build = Infinity) {
    await ready; const at = Date.now(), put = `${slot}-kept:${at}`, older = (rec) => !(rec.b >= build);
    if (!copies.some((m) => m.key === key)) return false;
    if (db) try {
      const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE), now = store.get(slot), got = store.get(key); let list = null, stay = null, found = false;
      got.onsuccess = () => {
        const live = now.result, c = got.result; if (!c || !c.rec) return; found = true;
        list = copies.slice(); stay = older(c.rec) ? key : null;
        if (live && live.state) { const mark = markOf(put, at, live, 'back'); store.put({ kept: mark, rec: live }, put); list.push(mark); }
        store.put(c.rec, slot);
        if (!stay) { store.delete(key); list = list.filter((m) => m.key !== key); }
        list = newest(list, stay, (k) => store.delete(k)); store.put({ list, same: stay, at: c.rec.at }, INDEX);
      };
      if (await done(tx) && list) { copies = list; same = stay; return true; }
      if (found) return false;
    } catch { /* the database has gone: look in the other place */ }
    if (how === 'none') return false;
    const k = `${LOCAL}-${key}`, p = `${LOCAL}-${put}`;
    try {
      const note = local.get(k), world = local.get(`${k}-world`), liveNote = local.get(names[0]), liveWorld = local.get(names[1]); if (note == null || world == null) return false;
      let list = copies.slice(); const stay = older(JSON.parse(note)) ? key : null;
      if (liveNote != null && liveWorld != null) { try { local.put(`${p}-world`, liveWorld); local.put(p, liveNote); } catch { local.del(p); local.del(`${p}-world`); return false; } list.push(markOf(put, at, JSON.parse(liveNote), 'back')); }
      try { local.put(names[1], world); local.put(names[0], note); } catch { try { local.put(names[1], liveWorld); local.put(names[0], liveNote); local.del(p); local.del(`${p}-world`); } catch { /* today's valley stays in the copy just made */ } return false; }
      const gone = (old) => { local.del(`${LOCAL}-${old}`); local.del(`${LOCAL}-${old}-world`); };
      if (!stay) { gone(key); list = list.filter((m) => m.key !== key); }
      list = newest(list, stay, gone); try { local.put(LINDEX, JSON.stringify({ list, same: stay, at: JSON.parse(note).at })); } catch { /* it is only a note */ } copies = list; same = stay; return true;
    } catch { return false; }
  }
  const hold = (why) => { held = why || true; };
  async function aside() {
    await ready;
    if (db) try {
      const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE), got = store.get(slot);
      got.onsuccess = () => { if (got.result) { store.put(got.result, `${slot}-aside`); store.delete(slot); } };
      await new Promise((ok) => { tx.oncomplete = tx.onerror = tx.onabort = ok; });
    } catch { /* gone already */ }
    for (const n of names) try { const v = localStorage.getItem(n); if (v != null) { localStorage.removeItem(n); localStorage.setItem(`${n}-aside`, v); } } catch { /* not allowed */ }
  }
  async function clear() {
    await ready; forget();
    if (db) try { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(slot); await new Promise((ok) => { tx.oncomplete = tx.onerror = tx.onabort = ok; }); } catch { /* gone already */ }
  }
  return { ready, read, write, copy, back, hold, aside, clear, get how() { return how; }, get last() { return last; }, get copies() { return copies; }, get same() { return same; }, get held() { return held; } };
}
