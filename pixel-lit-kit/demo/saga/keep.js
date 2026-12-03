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

// createKeeper(slot) -> { ready, read(), write(note, world, text), aside(), clear(), how, last }
//   ready            resolves to where things are kept: 'database', 'local' or 'none'
//   read()           resolves to what was last put away: the note with `state` added (an object, or save text), or null
//   write(note, world, text)   puts away `note` (small, plain) with the world: `world` is the simulation's state object,
//                    copied on the spot; `text()` makes its save text, and is only called if the text is needed.
//                    Resolves to whether it was kept.
//   aside()          moves what is kept out of the way, under another name, so that the next write does not replace it:
//                    for a world that could not be brought back, which somebody may yet want
//   how, last        where things are kept, and when (Date.now()) something last was
export function createKeeper(slot = 'saga') {
  let db = null, how = 'none', last = 0;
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
  const names = [`${LOCAL}-${slot}`, `${LOCAL}-${slot}-world`];
  const forget = () => { for (const n of names) try { localStorage.removeItem(n); } catch { /* not allowed */ } };

  async function read() {
    await ready;
    if (db) try { const kept = await within(4000, asked(db.transaction(STORE).objectStore(STORE).get(slot))); if (kept && kept.state) return kept; } catch { /* look in the other place */ }
    try { const note = JSON.parse(localStorage.getItem(names[0]) || 'null'), state = note && localStorage.getItem(names[1]); return note && state ? { ...note, state } : null; } catch { return null; }
  }
  function write(note, world, text) {
    if (db) try {
      const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put({ ...note, state: world }, slot);      // copied here and now
      return new Promise((ok) => { tx.oncomplete = () => { last = Date.now(); ok(true); }; tx.onerror = tx.onabort = () => ok(false); });
    } catch { /* the database has gone, or will not take it: try the other place */ }
    if (how !== 'none') try { localStorage.setItem(names[1], text()); localStorage.setItem(names[0], JSON.stringify(note)); last = Date.now(); return Promise.resolve(true); } catch { forget(); }
    return Promise.resolve(false);
  }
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
  return { ready, read, write, aside, clear, get how() { return how; }, get last() { return last; } };
}
