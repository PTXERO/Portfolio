// Emberwick Saga, the page: the one route by which it asks the world (build 37). A card, a section of one, a book's page,
// a life, what a tap finds and what a ref is: each is asked for by ref, and the answer comes back as words (plain data:
// strings, numbers, lists, refs; never a record of the world's), from the simulation's teller (demo/saga/tell.js)
// wherever the simulation runs:
//   here    the teller in this page, bound to the world the picture shows (demo/saga.js serve): when the world runs in
//           the page, the answer is given at once, as build 36's cards were read at once
//   away    the worker, while it runs the world ahead (page/ahead.js runs, runAway): its answers come a moment later, of
//           the world as it has got to; a server would answer the same questions the same way (build 38)
// ask(req, done, where) sends a question; where 'live' (the default: cards and books, of the world as it runs) goes away
// while a run goes on and here otherwise, 'here' (what a tap finds on the picture, where a thing is drawn) always here.
// done(answer) is told at once when answered here, later when answered away. askNow(req) is the answer here, at once.
// What the page holds of the viewer's own (a story unfolded, a 'Why?' shown, a name looked for: tell/base.js keepView) is
// handed to whichever teller is asked next, so that both show the same.
// Nothing here reads the world: the page shell's refs (askedRefs) are what the route says of them.
let here = null, away = null;
const facts = new Map();                                                           // what the worker said of refs, while it runs
const views = { v: 0, data: null }, told = new Map();                              // the viewer's own, and which teller has which
// serve(teller): the teller in this page (demo/saga.js, when a world is bound); runAway(port): the worker's (or null)
export function serve(t) { here = t; told.delete(t); }
// (when the run ends, what the worker had not yet answered is asked here)
export function runAway(port) {
  if (port === away) return;
  const was = away; if (was) told.delete(was); away = port; facts.clear();
  if (was && was.drain) for (const [req, done] of was.drain()) ask(req, done, 'here');
}
export const isAway = () => !!away;
function hand(req, who) { if (views.data && told.get(who) !== views.v) { req.views = views.data; told.set(who, views.v); } return req; }
export const answered = { here: 0, away: 0 };                                     // (how many answers each way: the tests count them)
function took(a, who) { answered[who === here ? 'here' : 'away']++; if (a && a.views) { views.v++; views.data = a.views; told.set(who, views.v); } if (a && a.facts && who === away) for (const r in a.facts) facts.set(r, a.facts[r]); return a; }
export function ask(req, done = null, where = 'live') {
  if (where === 'live' && away) { const who = away; who.send(hand({ ...req, ...(req.q === 'card' ? { facts: true } : {}) }, who), (a) => { took(a, who); done?.(a); }); return undefined; }
  if (!here) { done?.(null); return null; }
  const a = took(here.answer(hand(req, here)), here); done?.(a); return a;
}
export const askNow = (req) => ask(req, null, 'here');
// live(req, key, later): the answer of the world as it runs, now: given here at once while the world runs here; while it
// runs away, the last answer it gave for this key (asked again, and later(answer) told when the new one comes), or until
// it has given one, what the world the picture shows says.
const lastAway = new Map();
export function live(req, key, later) {
  if (!away) { lastAway.clear(); return ask(req); }
  ask(req, (a) => { const was = lastAway.get(key); lastAway.set(key, a); if (later && JSON.stringify(a) !== JSON.stringify(was)) later(a); });   // (told only of a change)
  return lastAway.has(key) ? lastAway.get(key) : askNow(req);
}

// --- the page shell's refs: what the route says a ref is (page/shell.js createShell({refs})) -------------------------------
// A ref the worker has spoken of (in a card it gave) is as it said while it runs; any other, as the world shown has it.
// Links come already decided (the teller hands only links that may be followed), so any well-formed ref is one here.
const parse = (ref) => { const m = /^([a-z]+)(\d.*)$/.exec(typeof ref === 'string' ? ref : ''); return m ? { prefix: m[1], id: m[2] } : null; };
function fact(ref, want) {
  if (!parse(ref)) return null;
  const f = away ? facts.get(ref) : null;
  if (f && (!want || want in f)) return f;
  return here ? here.answer({ q: 'ref', ref, want }) : null;
}
export const askedRefs = {
  refKind() { throw new Error('the page registers no refs: the world\'s are the teller\'s (demo/saga/tell/refs.js)'); },
  parse,
  resolve: (ref) => fact(ref),
  nameOf: (ref) => fact(ref, 'name')?.name ?? null,
  shortOf: (ref) => fact(ref, 'short')?.short ?? [],
  posOf: (ref) => fact(ref, 'at')?.at ?? null,
  markOf: (ref) => fact(ref, 'mark')?.mark ?? null,
  linkable: (ref) => !!parse(ref),
  kindOf: (ref) => fact(ref)?.kind ?? null,
  spec: () => null,
  prefixes: () => (here ? here.answer({ q: 'prefixes' }) : []),
};

// tapOf(el): a tap handed to the teller that drew what was tapped: its own data, whether it is checked, its value, its
// aria-expanded, and the data of what holds it, up to the section or page that drew it (tell/base.js elOf)
export function tapOf(el, top = null) {
  const up = []; for (let e = el; e && e !== top && e.nodeType === 1; e = e.parentElement) up.push({ ...e.dataset });
  return { dataset: { ...el.dataset }, checked: !!el.checked, value: el.value ?? '', attrs: { 'aria-expanded': el.getAttribute?.('aria-expanded') ?? null }, up };
}
