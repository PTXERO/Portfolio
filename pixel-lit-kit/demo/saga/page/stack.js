// Emberwick Saga, the shell (UI-0): what sits over the picture, as one snapshot, and the history rule.
//   state = { book: {id, page} | null, menu: false | segment, stack: [ref], full: bool, sheet: 'peek'|'open'|'full', d, bd }
//   d   how many history entries stand above the bare picture;   bd  the depth of the book's entry
// Hash routes are plain names (the hosted copy passes only a plain #name):
//   #card-<ref>   the card on top        #card-<ref>-full   a work's picture full size (the lightbox)
//   #book-<id>[-<page>]   a book and page             #clock   the clock menu            none: the picture alone
// The history rule (ui.md 2.5):
//   the first layer over the bare picture (a card, a book, the menu)           push (d = 1)
//   a link followed from a card or a book                                       push (the sheet rises to open)
//   a fresh card from the picture while one is open; an Also chip (a sibling)  replace the top entry
//   another book while a book is open; a book opened from a card               replace (a book is a root)
//   the menu over a card or book                                                push; closing it is Back
//   folding, the sheet's state, scrolling, the camera                           none (replace, for the sheet)
//   x (close everything)                                                        go(-d): one step to the bare picture
// Back, the browser's Back, Esc, the phone's back gesture and the card bar's '<' all end in history.back(), so they agree;
// the state a step back shows is the snapshot that history entry holds (pop). The stack keeps at most 16.
// reduce() is pure: it returns a new state (frozen) and the history operations to make, and never changes what it is given.

export const MAX = 16;
const SHEETS = ['peek', 'open', 'full'];
const freeze = (s) => { Object.freeze(s.stack); if (s.book) Object.freeze(s.book); return Object.freeze(s); };
export const BARE = freeze({ book: null, menu: false, stack: [], full: false, sheet: 'peek', d: 0, bd: 0 });
const make = (s, patch) => freeze({ ...s, ...patch, stack: (patch.stack ?? s.stack).slice(-MAX), book: patch.book !== undefined ? (patch.book && { ...patch.book }) : s.book && { ...s.book } });
// a snapshot as kept in a history entry (plain data), and one read back from an entry (anything malformed is the picture)
export const snap = (s) => ({ book: s.book && { id: s.book.id, page: s.book.page ?? null }, menu: s.menu, stack: [...s.stack], full: !!s.full, sheet: s.sheet, d: s.d, bd: s.bd });
export function unsnap(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.stack)) return null;
  const book = o.book && typeof o.book.id === 'string' ? { id: o.book.id, page: o.book.page ?? null } : null;
  return make(BARE, { book, menu: o.menu || false, stack: o.stack.filter((r) => typeof r === 'string'), full: !!o.full && o.stack.length > 0, sheet: SHEETS.includes(o.sheet) ? o.sheet : 'peek', d: Math.max(0, o.d | 0), bd: Math.max(0, o.bd | 0) });
}
const top = (s) => s.stack[s.stack.length - 1] ?? null;
const bare = (s) => !s.stack.length && !s.book && !s.menu;

export function hashOf(s) {
  if (s.menu) return '#clock';
  if (s.stack.length) return `#card-${top(s)}${s.full ? '-full' : ''}`;
  if (s.book) return `#book-${s.book.id}${s.book.page != null ? `-${s.book.page}` : ''}`;
  return '';
}
// parseHash('#card-p12') -> {card: 'p12', full}; '#book-lore-compare' -> {book: {id, page}}; '#clock' -> {menu: true}; else null
export function parseHash(hash) {
  const h = String(hash || '').replace(/^#/, '');
  let m;
  if (h === 'clock') return { menu: true };
  if ((m = /^card-([a-z]+\d[^\s#]*?)(-full)?$/.exec(h))) return { card: m[1], full: !!m[2] };
  if ((m = /^book-([a-z][a-z0-9]*)(?:-(.+))?$/.exec(h))) return { book: { id: m[1], page: m[2] ?? null } };
  return null;
}

const push = (s) => [{ op: 'push', hash: hashOf(s), snap: snap(s) }];
const replace = (s) => [{ op: 'replace', hash: hashOf(s), snap: snap(s) }];
const out = (state, hist, extra) => ({ state, hist, ...extra });

// reduce(s, action, ok) -> { state, hist: [{op: 'push'|'replace', hash, snap} | {op: 'go', n} | {op: 'back'}], refused?, again? }
// ok(ref) says whether a ref may be opened (it resolves). Actions:
//   {type: 'open', ref, fresh?, sibling?, push?}   a card: a link (push), a fresh card from the picture (fresh: replace),
//                                                  an Also chip (sibling: replace the top); push: false replaces instead
//   {type: 'full'}                                 the top card's picture full size (push)
//   {type: 'book', id, page}                       a book, or another page of the open book (replace)
//   {type: 'menu', segment}                        the clock menu (push); open already: Back
//   {type: 'sheet', sheet}                         the sheet's state (replace, no new entry)
//   {type: 'back'}                                 one step back (history.back(); the entry's snapshot comes back by pop)
//   {type: 'close'}                                x: everything, in one step (go(-d))
//   {type: 'closeCards'}                           the cards, back to the book under them if there is one
//   {type: 'pop', snap, hash}                      an entry came back (Back, Forward), or a hash was typed (no snapshot)
//   {type: 'load', hash}                           the page opened, perhaps at an address
export function reduce(s, a, ok = () => true) {
  switch (a.type) {
    case 'open': {
      const ref = a.ref;
      if (!ok(ref)) return out(s, [], { refused: true });
      if (top(s) === ref && !s.menu && !s.full && !a.sibling) return out(s, [], { again: true });       // their words again; no new entry
      if (bare(s)) {                                                                          // the first layer over the picture
        if (a.push === false) { const n = make(s, { stack: [ref], sheet: 'peek', full: false }); return out(n, replace(n)); }
        const n = make(s, { stack: [ref], sheet: 'peek', full: false, d: s.d + 1 }); return out(n, push(n));
      }
      if (s.menu || s.full) { const n = make(s, { stack: a.fresh || s.menu ? [ref] : [...s.stack, ref], book: s.menu ? null : s.book, menu: false, full: false, sheet: 'peek', bd: s.menu ? 0 : s.bd }); return out(n, replace(n)); }
      if (a.sibling && s.stack.length) { const n = make(s, { stack: [...s.stack.slice(0, -1), ref], sheet: 'peek' }); return out(n, replace(n)); }
      if (a.fresh) { const n = make(s, { stack: [ref], book: null, sheet: 'peek', bd: 0 }); return out(n, replace(n)); }
      const sheet = s.sheet === 'full' ? 'full' : 'open';
      if (a.push === false) { const n = make(s, { stack: [...s.stack, ref], sheet }); return out(n, replace(n)); }
      const n = make(s, { stack: [...s.stack, ref], sheet, d: s.d + 1 }); return out(n, push(n));
    }
    case 'full': {
      if (!s.stack.length || s.full || s.menu) return out(s, []);
      const n = make(s, { full: true, d: s.d + 1 }); return out(n, push(n));
    }
    case 'book': {
      const book = { id: a.id, page: a.page ?? null };
      if (s.book && s.book.id === book.id && s.book.page === book.page && !s.stack.length && !s.menu) return out(s, []);
      if (bare(s)) { const n = make(s, { book, stack: [], sheet: 'open', d: s.d + 1, bd: s.d + 1 }); return out(n, push(n)); }
      const n = make(s, { book, stack: [], menu: false, full: false, sheet: 'open', bd: s.d }); return out(n, replace(n));        // a book is a root
    }
    case 'menu': {
      if (s.menu) return out(s, [{ op: 'back' }]);
      const n = make(s, { menu: a.segment || 'speed', d: s.d + 1 }); return out(n, push(n));
    }
    case 'sheet': {
      if (!SHEETS.includes(a.sheet) || a.sheet === s.sheet) return out(s, []);
      const n = make(s, { sheet: a.sheet }); return out(n, replace(n));
    }
    case 'back': {
      if (s.d > 0) return out(s, [{ op: 'back' }]);
      if (bare(s)) return out(s, []);
      return out(BARE, replace(BARE));                                                      // (nothing below in history: put it all away here)
    }
    case 'close': {
      if (s.d > 0) return out(s, [{ op: 'go', n: -s.d }]);
      if (bare(s)) return out(s, []);
      return out(BARE, replace(BARE));
    }
    case 'closeCards': {
      if (!s.stack.length) return out(s, []);
      const n = s.d - (s.book ? s.bd : 0);
      if (n > 0) return out(s, [{ op: 'go', n: -n }]);
      const m = make(s, { stack: [], full: false, menu: false, sheet: s.book ? 'open' : 'peek' }); return out(m, replace(m));
    }
    case 'pop': {
      const back = unsnap(a.snap);
      if (back) return out(back, []);
      // no snapshot: a hash typed into the open page (the browser has made its entry already): that state over this one
      const r = route(s, a.hash, ok, s.d + 1);
      return r ? out(r, replace(r)) : out(BARE, []);
    }
    case 'load': {
      // the page opened: the entry it opened on becomes the bare picture, and an address in it opens over that, one step up
      const r = route(BARE, a.hash, ok, 1);
      return r ? out(r, [...replace(BARE), ...push(r)]) : out(BARE, replace(BARE));
    }
    default: throw new Error(`no such stack action: ${a.type}`);
  }
}
// what an address opens over state s, at depth d (null: nothing it names)
function route(s, hash, ok, d) {
  const h = parseHash(hash); if (!h) return null;
  if (h.menu) return make(s, { menu: 'speed', d });
  if (h.book) return make(s, { book: h.book, stack: [], menu: false, full: false, sheet: 'open', d, bd: d });
  if (h.card && ok(h.card)) return make(s, { stack: top(s) === h.card ? s.stack : [...s.stack, h.card], menu: false, full: h.full, sheet: s.stack.length || s.book ? 'open' : 'peek', d });
  return null;
}

// createStack({history, ok, win, url}) -> the stack as the page holds it: dispatch(action) reduces, makes the history
// operations on `history` (window.history with win = window, or createMemoryHistory() in node) and tells onChange
// (state, before, result). It listens for win's popstate (or the memory history's). url(hash) is the address an entry
// is written with: the hash, or for the bare picture the page's path and query.
export function createStack({ history, ok = () => true, win = null, url = (hash) => hash || (win ? win.location.pathname + win.location.search : '') } = {}) {
  let state = BARE;
  const onChange = [];
  // (a browser's popstate, or the memory history's)
  if (win && win.addEventListener) win.addEventListener('popstate', (e) => dispatch({ type: 'pop', snap: e.state ? e.state.ui : null, hash: win.location.hash }));
  else if (history.onpop) history.onpop((e) => dispatch({ type: 'pop', snap: e.state ? e.state.ui : null, hash: e.hash }));
  function run(ops) {
    for (const o of ops) {
      if (o.op === 'push') history.pushState({ ui: o.snap }, '', url(o.hash));
      else if (o.op === 'replace') history.replaceState({ ui: o.snap }, '', url(o.hash));
      else if (o.op === 'go') history.go(o.n);
      else if (o.op === 'back') history.back();
    }
  }
  // A browser makes a step back later, as a task of its own: what is asked meanwhile (a tap straight after x) waits for
  // that step's pop and is done after it, so it lands on the entry the step came back to. (A browser that never answers,
  // as with a step past the start of history, is waited on for at most a second: the next action carries on from here.)
  let waiting = 0; const queue = [];
  const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function dispatch(action) {
    if (waiting && action.type !== 'pop') {
      if (clock() - waiting < 1000) { queue.push(action); return { state, hist: [], queued: true }; }
      waiting = 0; queue.length = 0;
    }
    const before = state, r = reduce(state, action, ok);
    state = r.state;
    run(r.hist.filter((o) => o.op === 'push' || o.op === 'replace'));
    if (state !== before || r.again) for (const f of onChange) f(state, before, r);
    const travel = r.hist.filter((o) => o.op === 'go' || o.op === 'back');
    if (travel.length && win) waiting = clock() || 1;
    run(travel);                                                                    // (a step back comes back as a pop)
    if (action.type === 'pop' && waiting) { waiting = 0; for (const a of queue.splice(0)) dispatch(a); }
    return r;
  }
  return {
    get state() { return state; }, onChange, dispatch, get waiting() { return !!waiting; },
    top: () => top(state),
  };
}

// createMemoryHistory() -> a stand-in for window.history in node (and the tests): entries of {state, url}, pushState,
// replaceState, back, go, length, state, and onpop(fn) for what a browser would send as popstate (sent at once here).
export function createMemoryHistory(start = '') {
  const entries = [{ state: null, url: start }], pops = [];
  let i = 0;
  const go = (n) => { const j = Math.max(0, Math.min(entries.length - 1, i + n)); if (j === i) return; i = j; for (const f of pops) f({ state: entries[i].state, hash: entries[i].url.replace(/^[^#]*/, '') }); };
  return {
    entries, get index() { return i; }, get length() { return entries.length; }, get state() { return entries[i].state; }, get url() { return entries[i].url; },
    pushState(state, _t, url) { entries.splice(i + 1); entries.push({ state: structuredClone(state), url: url ?? entries[i].url }); i++; },
    replaceState(state, _t, url) { entries[i] = { state: structuredClone(state), url: url ?? entries[i].url }; },
    back: () => go(-1), forward: () => go(1), go,
    type(hash) { entries.splice(i + 1); entries.push({ state: null, url: hash }); i++; for (const f of pops) f({ state: null, hash }); },   // a hash typed into the address bar
    onpop: (f) => pops.push(f),
  };
}
