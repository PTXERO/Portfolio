// Emberwick Saga: keeping the world. Nobody has to press Save. Every few seconds, and whenever the page is hidden
// or left, the page puts the whole world away in this browser together with the moment it did so. The next visit
// finds the world, and knows how long it has been.
//
// The world goes into IndexedDB, which takes it as it is (typed arrays and all, with no text to make) and has room
// for it however old it grows. Where that is not allowed, the world's own save text goes into localStorage instead,
// for as long as it fits. Where neither is allowed, nothing is kept, and the page says so.
const DB = 'emberwick', STORE = 'kept', LOCAL = 'emberwick-kept';
// (a small mark in localStorage, set whenever the database has opened: where it is set and the database then fails to
// open, by an error or by not being there, a valley may well lie in it, and what is kept is "not known", not "nothing")
const SEEN = `${LOCAL}-db`;                                                        // (not a valley's name: those are `${LOCAL}-${slot}`, and no slot is called 'db')

const asked = (request) => new Promise((ok, no) => { request.onsuccess = () => ok(request.result); request.onerror = () => no(request.error); });
const within = (ms, promise) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error('no answer')), ms))]);
//
// Since build 31 a valley is never written over without a copy of it being kept first (plan F1, kept-bNN). Each record
// put away carries the build of the page that wrote it (the note's `b`; the builds before 31 wrote none) and the world's
// hour (`t`). A copy is the record as it was, under a name of its own, with a mark that says when and why it was made:
//   'update'   before a page first opens a record an older build wrote. The machine keeps the last two of these and lets
//              the older go: they are the only copies ever let go without the watcher being asked.
//   'back'     the valley that was on the screen when the watcher went back to a copy, so that going back can be undone
//   'new'      the valley that was on the screen when the watcher began a new world, or loaded a saved one
//   'found'    a valley that lay here and that this page had not opened, found by the first write (see write)
// The last three are the watcher's own valleys, put aside by something the watcher did. At most three of them are kept
// (OWN); a fourth is refused, unless the caller names the one to let go for it (`drop`: the page asks first).
// `back(key)` makes a copy the valley; a copy an older build wrote stays kept as well (`same` names it: the record is
// that copy, untouched, until the next write; `from` names it for as long as it is kept, with the hour the valley then
// stood at, so that the page can tell that the valley on the screen is that copy and little more; `undo` names the copy
// that holds the valley last gone back from). A record a newer
// build wrote is not opened, a record that could not be read is not taken for no record, and `hold` stops this keeper
// writing at all. Everything stays in the one database and store the older builds know (they read their own record,
// 'saga', and nothing else), and each change is one transaction: it happens whole or not at all, so a write that fails
// leaves the record and its copies as they were.
const KEEP = 2, OWN = 3;

// createKeeper(slot) -> { ready, read(), carry(), write(note, world, text), copy(why, o), back(key, build, o), hold(why),
//                         free(), take(), fits(key, build), aside(), clear(), how, last, copies, same, from, held, unread, room }
//   ready            resolves to where things are kept: 'database', 'local' or 'none'
//   read()           resolves to what was last put away: the note with `state` added (an object, or save text), or null;
//                    it also learns which copies are kept. Where the database is there and did not answer, or answered
//                    with an error, `unread` is set: null then means "not known", not "nothing is kept". (So too where
//                    the database opened here before and now does not open at all.)
//   carry()          the page carries on the world it read here: writes may replace the record without looking first
//   write(note, world, text)   puts away `note` (small, plain) with the world: `world` is the simulation's state object,
//                    copied on the spot; `text()` makes its save text, and is only called if the text is needed.
//                    Resolves to whether it was kept (never, while held). The first write of a world the page did not
//                    read here looks, in the same transaction, for a valley lying in its place, and keeps that as a copy
//                    ('found') before writing over it; where that copy cannot be kept, nothing is written and the keeper
//                    holds. take() then says 'found' once. A write the database will not take goes to localStorage as
//                    text, marked as following the database's record; read() then gives that text, the later of the
//                    two, and the database's record is kept as a copy before the next write there. A write
//                    localStorage refuses leaves the text and note it had.
//   copy(why, o)     keeps a copy of the record as it is now; resolves to whether it was kept. o.drop: the key of one of
//                    the watcher's own copies to let go in the same change. A record that lies in localStorage while
//                    the database is there is copied into the database, where there is room for it.
//   back(key, build, o)   makes the copy `key` the record. The record that was is put aside as a copy first (why:
//                    'back') unless o.aside is false; o.drop as for copy. The copy itself stays kept while its record is
//                    an older build's than `build`. Resolves to whether it was done.
//   hold(why)        from now on nothing is written; free() lifts it
//   aside()          moves what is kept out of the way, under another name, so that the next write does not replace it:
//                    for a world that could not be brought back, which somebody may yet want
//   how, last        where things are kept, and when (Date.now()) something last was
//   copies           what is kept beside the record, oldest first: { key, at (when it was copied), b (the build that wrote
//                    it, or null: one before 31), saved (when it was last put away), t (the world's hour), why }
//   room             whether one more of the watcher's own copies can be kept
export function createKeeper(slot = 'saga') {
  let db = null, how = 'none', last = 0, copies = [], same = null, from = null, undo = null, held = null, unread = '', carried = false, news = '', lying = false, dbAt = null;
  const ready = (async () => {
    try {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      db = await within(2500, new Promise((ok, no) => { open.onsuccess = () => ok(open.result); open.onerror = () => no(new Error('open error')); open.onblocked = () => no(new Error('blocked')); }));
      db.onversionchange = () => { db.close(); db = null; };                        // another page wants a newer database: let it
      db.onclose = () => { db = null; };
      how = 'database';
      try { localStorage.setItem(SEEN, '1'); } catch { /* not allowed: it is only a mark */ }
    } catch (error) {
      db = null;
      // (no answer: the database may well be there with a valley in it; what it holds is not known this time. The same
      // where it is there and answers with an error, unless this browser has only ever kept the valley as text; and
      // where it fails in any way, even by not being there, in a browser where it has opened before)
      const why = error ? String(error.message) : ''; let seen = false, text = false;
      try { seen = localStorage.getItem(SEEN) === '1'; text = localStorage.getItem(`${LOCAL}-${slot}`) != null; } catch { /* not allowed */ }
      if (seen || /no answer|blocked/.test(why) || (/open error/.test(why) && !text)) unread = 'silent';
      try { localStorage.setItem(`${LOCAL}-try`, '1'); localStorage.removeItem(`${LOCAL}-try`); how = 'local'; } catch { how = 'none'; }
    }
    return how;
  })();
  const nm = (key) => `${LOCAL}-${key}`, names = [nm(slot), `${nm(slot)}-world`], INDEX = `${slot}-copies`, LINDEX = nm(INDEX);
  const forget = () => { for (const n of names) try { localStorage.removeItem(n); } catch { /* not allowed */ } };
  // (the record as it lies in localStorage, where an earlier visit had no database to put it in)
  const localRec = () => { try { const note = JSON.parse(localStorage.getItem(names[0]) || 'null'), state = note && localStorage.getItem(names[1]); return note && state ? { ...note, state } : null; } catch { return null; } };
  // (the world's hour: on the note since build 31; before that in the world itself, which in localStorage is its save text)
  const hourOf = (rec) => { if (Number.isFinite(rec.t)) return rec.t; let w = rec.state; if (typeof w === 'string') try { w = JSON.parse(w); } catch { w = null; } return w && Number.isFinite(w.t) ? w.t : null; };
  const markOf = (key, at, rec, why) => ({ key, at, b: Number.isFinite(rec.b) ? rec.b : null, saved: rec.at || 0, t: hourOf(rec), why });
  const own = (list) => list.filter((m) => m.why !== 'update');
  // what stays of `list` once the machine has let go what it may: of the copies made before an update the newest KEEP
  // (never `stay`). A copy the watcher's own act made is never let go here. `drop(key)` is told each one let go.
  const thin = (list, stay, drop) => {
    const out = list.slice().sort((x, y) => x.at - y.at); let n = out.filter((m) => m.why === 'update').length;
    for (let i = 0; i < out.length && n > KEEP;) { const m = out[i]; if (m.why === 'update' && m.key !== stay) { drop(m.key); out.splice(i, 1); n--; } else i++; }
    return out;
  };
  const listOf = (box) => (box.index && Array.isArray(box.index.list) ? box.index.list : copies).slice();
  // one of the watcher's own copies let go because the watcher said so (never a copy made before an update, never `not`)
  const letGo = (box, list, key, not) => { const d = key && key !== not ? list.find((m) => m.key === key && m.why !== 'update') : null; if (!d) return list; box.del(d.key); return list.filter((m) => m !== d); };
  const learn = (now) => { copies = now.list; same = now.same; from = now.from; undo = now.undo; carried = true; return true; };
  const still = (list, key) => (key && list.some((m) => m.key === key) ? key : null);

  // --- a change, said once for both places: `box` holds what lies there (live: the record; copy: the copy asked for;
  // index) and takes what is to be written (put, putCopy, del, setIndex). A plan returns what the keeper then knows
  // ({ list, same, from }), or 'none' (nothing of the kind lies in this place) or 'full' (no room: nothing was written).
  const planCopy = (why, o, at) => (box) => {
    const rec = box.live; if (!rec || !rec.state) return 'none';
    let list = letGo(box, listOf(box), o.drop, null);
    if (why !== 'update' && own(list).length >= OWN) return 'full';
    const key = `${slot}-kept:${at}`, mark = markOf(key, at, rec, why);
    box.putCopy(key, mark, rec);
    list = thin([...list, mark], null, box.del);
    const now = { list, same: null, from: from && still(list, from.key) ? from : null, undo: still(list, undo) };
    box.setIndex({ list: now.list, same: null, from: now.from, undo: now.undo }); return now;
  };
  const planBack = (key, build, o, at) => (box) => {
    const c = box.copy; let list = listOf(box);
    if (!c || !c.state || !list.some((m) => m.key === key)) return 'none';
    const live = box.live, stay = !(c.b >= build) ? key : null; let put = null;
    list = letGo(box, list, o.drop, key);
    if (!stay) list = list.filter((m) => m.key !== key);                          // (it becomes the record)
    if (live && live.state && o.aside !== false) {
      if (own(list).length >= OWN) return 'full';
      put = `${slot}-kept:${at}`; const mark = markOf(put, at, live, 'back'); box.putCopy(put, mark, live); list.push(mark);
    }
    box.put(slot, c);
    if (!stay) box.del(key);
    list = thin(list, stay, box.del);
    // (undo: the copy that holds the valley gone back from: the one just made, or the one made before it, while it is kept)
    const now = { list, same: stay, from: stay ? { key, t: hourOf(c) } : null, undo: still(list, put || undo) };
    box.setIndex({ list: now.list, same: stay, at: c.at, from: now.from, undo: now.undo }); return now;
  };
  // in the database: the record, the copy asked for and the index are read and the plan's writes made in one transaction
  // (o.local: where the database holds no record, the one lying in localStorage is the record, so that a copy of it is
  // kept here, where there is room for it; in localStorage a second world of any age does not fit)
  const inDb = (key, plan, o = {}) => new Promise((ok) => {
    let out = null;
    try {
      const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE), g1 = store.get(slot), g2 = key ? store.get(key) : null, g3 = store.get(INDEX);
      g3.onsuccess = () => {
        const box = { live: g1.result || (o.local ? localRec() : null), copy: g2 && g2.result ? g2.result.rec : null, index: g3.result || null, put: (k, v) => store.put(v, k), putCopy: (k, mark, rec) => store.put({ kept: mark, rec }, k), del: (k) => store.delete(k), setIndex: (ix) => store.put(ix, INDEX) };
        try { out = plan(box); } catch { out = null; try { tx.abort(); } catch { /* it has failed already */ } }
      };
      tx.oncomplete = () => ok(out); tx.onerror = tx.onabort = () => ok(null);
    } catch { ok(null); }
  });
  // in localStorage: the same, each write noted so that a change that cannot be finished (no room) is taken back
  const inLocal = (key, plan) => {
    const undo = [], raw = (k) => localStorage.getItem(k), set = (k, v) => { undo.push([k, raw(k)]); if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); };
    const get = (k) => { const note = raw(nm(k)), world = raw(`${nm(k)}-world`); return note != null && world != null ? { ...JSON.parse(note), state: world } : null; };
    const putRec = (k, rec) => { const { state, ...note } = rec; set(`${nm(k)}-world`, state); set(nm(k), JSON.stringify(note)); };
    try {
      return plan({ live: get(slot), copy: key ? get(key) : null, index: JSON.parse(raw(LINDEX) || 'null'), put: putRec, putCopy: (k, mark, rec) => putRec(k, rec), del: (k) => { set(nm(k), null); set(`${nm(k)}-world`, null); }, setIndex: (ix) => set(LINDEX, JSON.stringify(ix)) });
    } catch {
      for (const [k, v] of undo.reverse()) try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* as much as will go back */ }
      return null;
    }
  };
  // a plan tried in the database and, if nothing of the kind lies there, in localStorage: whether it was done
  async function change(key, plan, o) {
    await ready;
    if (db) { const out = await inDb(key, plan, o); if (out !== 'none') return out && out !== 'full' ? learn(out) : false; }
    if (how === 'none') return false;
    const out = inLocal(key, plan); return out && out !== 'none' && out !== 'full' ? learn(out) : false;
  }

  async function read() {
    await ready;
    if (unread) return null;
    let inDbase = null;
    if (db) try {
      const store = db.transaction(STORE).objectStore(STORE), [kept, index] = await within(4000, Promise.all([asked(store.get(slot)), asked(store.get(INDEX))]));
      if (index) { copies = index.list || []; same = index.same && kept && kept.at === index.at ? index.same : null; from = index.from && still(copies, index.from.key) ? index.from : null; undo = still(copies, index.undo); }   // (same: unless another page has written since)
      if (kept && kept.state) { inDbase = kept; dbAt = kept.at; }
    } catch { unread = 'silent'; return null; }                                              // (the database is there and gave no answer: what it holds is not known)
    // (the valley as text in localStorage: all there is where there is no database, or where the database holds none. With
    // one in each place the database's is the valley, unless the text says it is that very valley carried on: a write the
    // database would not take goes to localStorage with `over`, the time of the database's record it follows (see
    // toLocal), and what was lived since is there. The older one, in the database, then lies in the way of the next
    // write there: it is kept as a copy first, as any valley this page did not open is (`lying`: carry does not lift it).
    // A text with no such mark, or one for another record, is left where it lies: an older build's, or a valley begun on
    // a visit when the database was not there at all.)
    try {
      const index = inDbase ? null : JSON.parse(localStorage.getItem(LINDEX) || 'null'), note = JSON.parse(localStorage.getItem(names[0]) || 'null'), state = note && localStorage.getItem(names[1]);
      if (index && !copies.length) { copies = index.list || []; same = index.same && note && note.at === index.at ? index.same : null; from = index.from && still(copies, index.from.key) ? index.from : null; undo = still(copies, index.undo); }
      const text = note && state ? { ...note, state } : null;
      if (inDbase && !(text && text.over != null && text.over === inDbase.at && text.at > inDbase.at)) return inDbase;
      if (inDbase) { lying = true; same = null; }
      return text;
    } catch { return inDbase; }
  }
  const carry = () => { carried = !lying; };
  // (the first write of a world this page did not read here: a valley lying in its place is kept as a copy before it is
  // written over: a record another page wrote meanwhile, one that could not be put aside, one a read did not show)
  const stranger = (box, at) => {
    const rec = box.live; if (!rec || !rec.state) return null;
    const list = listOf(box); if (own(list).length >= OWN) return 'full';
    const key = `${slot}-kept:${at}`, mark = markOf(key, at, rec, 'found'); box.putCopy(key, mark, rec); return [...list, mark];
  };
  // (the valley as text, into localStorage: the small note first, then the world's text. A write the browser refuses, for
  // want of room, leaves the text it had, and the note that goes with that text is put back, so that the valley last put
  // away stays whole. `mine`: the text lying there is this page's own valley, not a stranger's)
  function toLocal(note, text, mine = false) {
    if (how === 'none') return false;
    if (!carried && !mine) {
      const got = inLocal(null, (box) => { const l = stranger(box, Date.now()); if (l && l !== 'full') box.setIndex({ list: l, same: null, from, undo }); return l || 'none'; });
      if (got === 'full' || got === null) { held = { why: 'found' }; return false; }
      if (got !== 'none') { copies = got; news = 'found'; }
      carried = true;
    }
    let was = null, noted = false;
    try {
      was = localStorage.getItem(names[0]);
      localStorage.setItem(names[0], JSON.stringify(db && dbAt != null ? { ...note, over: dbAt } : note)); noted = true; localStorage.setItem(names[1], text()); last = Date.now();
      if (same) { same = null; try { localStorage.setItem(LINDEX, JSON.stringify({ list: copies, same, from, undo })); } catch { /* it is only a note */ } }
      return true;
    } catch { if (noted) try { if (was == null) localStorage.removeItem(names[0]); else localStorage.setItem(names[0], was); } catch { /* the text it had still opens with the newer note */ } }
    return false;
  }
  function write(note, world, text) {
    if (held) return Promise.resolve(false);
    if (db) try {
      const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE); let list = null, full = false;
      const put = () => { store.put({ ...note, state: world }, slot); if (same || list) store.put({ list: list || copies, same: null, from, undo }, INDEX); };      // copied here and now (the record is no longer the copy it was opened from)
      if (carried) { put(); tx.commit?.(); }                                       // (at once: the page may be being left)
      else {
        const g1 = store.get(slot), g3 = store.get(INDEX);
        g3.onsuccess = () => {
          const got = stranger({ live: g1.result || null, index: g3.result || null, putCopy: (k, mark, rec) => store.put({ kept: mark, rec }, k) }, Date.now());
          if (got === 'full') { full = true; tx.abort(); return; }
          list = got; put();
        };
      }
      return new Promise((ok) => {
        tx.oncomplete = () => { last = Date.now(); same = null; carried = true; lying = false; dbAt = note.at; if (list) { copies = list; news = 'found'; } ok(true); };
        // (no room for a copy of the valley lying in the way: nothing is written over it. Where this page's valley was
        // read as text, the later of the two, it goes on being kept as text, where it lies; otherwise the keeper holds)
        tx.onerror = tx.onabort = () => { if (full && lying) return ok(toLocal(note, text, true)); if (full) held = { why: 'found' }; ok(false); };
      });
    } catch { /* the database has gone, or will not take it: try the other place */ }
    return Promise.resolve(toLocal(note, text, lying));
  }
  const copy = (why = 'update', o = {}) => change(null, planCopy(why, o, Date.now()), { local: true });
  const back = async (key, build = Infinity, o = {}) => (copies.some((m) => m.key === key) ? change(key, planBack(key, build, o, Date.now())) : false);
  // fits(key, build): whether going back to `key`, the valley of now put aside first, needs none of the watcher's copies let go
  const fits = (key, build = Infinity) => own(copies).filter((m) => !(m.key === key && m.b >= build)).length < OWN;
  const hold = (why) => { held = why || true; };
  const free = () => { held = null; };
  const take = () => { const n = news; news = ''; return n; };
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
  // peek(key): a copy's record (its note, with `state`) as it is kept, read only: nothing is changed (build 55: an age
  // before, opened to be looked at). null if it is not kept, or cannot be read.
  async function peek(key) {
    await ready;
    if (!copies.some((m) => m.key === key)) return null;
    if (db) {
      const r = await new Promise((ok) => { try { const g = db.transaction(STORE, 'readonly').objectStore(STORE).get(key); g.onsuccess = () => ok(g.result ? g.result.rec : null); g.onerror = () => ok(null); } catch { ok(null); } });
      if (r) return r;
    }
    try { const note = localStorage.getItem(nm(key)), world = localStorage.getItem(`${nm(key)}-world`); return note != null && world != null ? { ...JSON.parse(note), state: world } : null; } catch { return null; }
  }
  return { ready, read, carry, write, copy, back, fits, hold, free, take, aside, clear, peek, get how() { return how; }, get last() { return last; }, get copies() { return copies; }, get same() { return same; }, get from() { return from; }, get undo() { return undo; }, get held() { return held; }, get unread() { return unread; }, get room() { return own(copies).length < OWN; } };
}
