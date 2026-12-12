// Emberwick Saga: the teller (build 37). The simulation's own answers to what the page asks: a card, a section of one, a
// book's page, the pages of a life, what a tap finds, what a ref is. It runs beside the simulation, wherever that runs:
// in the page (demo/saga.js makes one and hands it to the route, page/route.js serve), in the worker while the world runs
// ahead (demo/saga/runahead.js), on a server one day. The page sends a question by ref and gets back words: plain data
// (strings, numbers, lists, refs; the html of a card's sections and a book's pages; never a record of the world's), as a
// server would send them. Nothing here writes to the world.
// The cards and books are tell/cards.js, tell/lives.js and tell/book_*.js; what a tap finds and says, tell/lines.js; the
// world's refs and a tale's telling, tell/refs.js; what they share, tell/base.js.
//   const T = createTeller(); T.bind(sim); T.answer(req) -> the answer
// The questions (req.q):
//   ref {ref, want}           what a ref is: {ref, prefix, id, kind, family} and, wanted, name, short, at (where it is,
//                             [x, z] in tiles), mark; null if it does not resolve
//   prefixes                  the ref prefixes the teller knows
//   views                     the viewer's own as this teller holds them (tell/base.js keepView)
//   strip                     the strip's figures: {ms, cal, sky {kind, temp, dry}, pop, hungry [{id, name}], last {id, text}}
//   clock                     the clock pane's: the strip's, t, sun {h, up, down}, seed, events, gods, first {x, z}
//   line {id}                 a line's words
//   save                      the world as a save (a string)
//   loom {op, ...}            start {hours, weight} -> from; step {from, budget}: a copy of the world run ahead in secret
//   card {ref, via, also, folds, follow, open}   a card's model in the grammar's order (shell.js model), each link part
//                             already decided (one that may not be followed is words), every section with how it is drawn
//                             (row, heading, live, stamp, act); the names of its Also and link chips; the bodies of the
//                             sections the page holds open (open: [[key, stamp]]) whose words changed, or are live
//   body {ref, key, via}      a section's body: html, {why} or {graph, html}; and its stamp
//   act {ref, key, name, tap, via}   a tap in a section ('Why?', 'Show all N lines'): whether it took it, and the body again
//   books                     the books, in order, as the page lists them (label, key, question, help, swipe, bar, card)
//   book {id, op, page, ...}  op pages, first, draw ({html, stamp}; {same: true} when req.stamp is still the stamp),
//                             card (the card a page shows), act {name, tap}, why {x}, marks, find {value}
//   away {from}               the catch-up card for somebody coming back (tell/book_chronicle.js away)
//   tell {x, z}               what a tap that opens nothing says, or null
//   pick {kind, x, z, s}      a still picker's candidates (tell/lines.js pick)
//   list {kind}               a pickable kind's refs
//   map {op}                  the map's: key (when to ask for the land again), land ({N, rgba}), dots (fires, wolves,
//                             people), names (villages, places), stamp and pins (the pins of a span, and the words for
//                             the pin chosen: tell/map.js), why
//   founding                  the founding line, as html (the first visit's first step)
//   belt                      the weather's powers (build 39): each with its allowance left and what the last press came to
// A question may carry views (the viewer's own: what is unfolded, tell/base.js keepView), taken first; an answer that
// changed them hands them back (views).
import { UI, bindWorld, asked, views, elOf, sim, S } from './tell/base.js?b=42';
import * as cards from './tell/cards.js?b=42';
import * as lives from './tell/lives.js?b=42';
import * as village from './tell/book_village.js?b=42';
import * as people from './tell/book_people.js?b=42';
import * as chronicle from './tell/book_chronicle.js?b=42';
import * as lore from './tell/book_lore.js?b=42';
import * as lines from './tell/lines.js?b=42';
import * as map from './tell/map.js?b=42';
import { isLink } from './page/links.js?b=42';
import { MS } from './sim.js?b=42';

let made = false;
export function createTeller() {
  if (!made) { made = true; for (const m of [cards, village, people, chronicle, lore, lives]) m.install(); }
  return { bind: bindWorld, answer, UI };
}
// a link part that may be followed stays one; any other is its words (the page draws every link it is handed). (A link
// part is {ref, text} and nothing else: a card's model, which has a ref too, is not one.)
const linkPart = (x) => isLink(x) && Object.keys(x).every((k) => k === 'ref' || k === 'text');
function decided(x) {
  if (Array.isArray(x)) return x.map(decided);
  if (x && typeof x === 'object') {
    if (linkPart(x)) return UI.linkable(x.ref) ? { ref: x.ref, text: x.text } : x.text;
    const o = {}; for (const k in x) o[k] = decided(x[k]); return o;
  }
  return x;
}
const valOf = (x) => (typeof x === 'function' ? x() : x);
const specOf = (kind, key) => UI.sectionsOf(kind).find((s) => s.key === key) || null;
const ctxOf = (ref, via) => { const r = UI.resolve(ref); return r ? { ref, rec: r.rec, r, kind: r.kind, via: via ?? null } : null; };
const wire = (b) => (b == null || typeof b === 'string' ? b ?? null : decided(b));
function bodyOf(ref, key, via) {
  const c = ctxOf(ref, via), s = c && specOf(c.kind, key); if (!s || !s.body) return null;
  return { body: wire(s.body(c)), stamp: s.stamp ? s.stamp(c) : null };
}
function fact(ref, want) {
  const r = UI.resolve(ref); if (!r) return null;
  const f = { ref, prefix: r.prefix, id: r.id, kind: r.kind, family: r.family };
  if (want === 'name' || want === 'all') f.name = UI.nameOf(ref);
  if (want === 'short') f.short = UI.shortOf(ref);
  if (want === 'at' || want === 'all') f.at = UI.posOf(ref);
  if (want === 'mark') f.mark = UI.markOf(ref);
  return f;
}
function card(req) {
  asked.follow = req.follow || 0;
  const m = UI.model(req.ref, { via: req.via ?? null, also: req.also || [], folds: req.folds || {} });
  if (!m) return null;
  if (!m.head.pic) m.head.pic = cards.glyphSvg(m.kind);
  const c = ctxOf(req.ref, req.via), out = decided(m);
  for (const s of out.sections) {
    const sp = specOf(m.kind, s.key) || {};
    Object.assign(s, { heading: !!sp.heading, row: !!(sp.row || !sp.body), live: !!sp.live, stamp: !!sp.stamp, act: !!sp.act });
  }
  const names = {}; for (const r of [...m.also, ...m.links]) names[r] = UI.nameOf(r);
  const bodies = {};
  for (const [key, was] of req.open || []) {
    const sp = specOf(m.kind, key); if (!sp || !sp.body || !out.sections.some((s) => s.key === key)) continue;
    const st = sp.stamp ? sp.stamp(c) : null;
    if (sp.live || !sp.stamp || st !== was) bodies[key] = { body: wire(sp.body(c)), stamp: st };
  }
  const a = { m: out, names, bodies };
  if (req.facts) { a.facts = {}; for (const r of [req.ref, ...m.also, ...m.links, ...refsIn(out)]) a.facts[r] ||= fact(r, 'all'); }
  return a;
}
// the refs a card's words link to (so that a page asking away knows them when they are followed)
function refsIn(x, out = []) {
  if (Array.isArray(x)) { for (const y of x) refsIn(y, out); return out; }
  if (x && typeof x === 'object') { if (linkPart(x)) out.push(x.ref); else for (const k in x) refsIn(x[k], out); return out; }
  if (typeof x === 'string' && x.includes('data-ref="')) for (const m of x.matchAll(/data-ref="([a-z]+\d[^"]*)"/g)) out.push(m[1]);
  return out;
}
function act(req) {
  const c = ctxOf(req.ref, req.via), s = c && specOf(c.kind, req.key); if (!s || !s.act) return { ok: false };
  if (s.body) s.body(c);                                                           // (its rows numbered as the page has them)
  if (!s.act(c, req.name, elOf(req.tap))) return { ok: false };
  return { ok: true, ...bodyOf(req.ref, req.key, req.via), views: views.get() };
}
const bookOf = (id) => UI.books().find((b) => b.id === id) || null;
function book(req) {
  const b = bookOf(req.id); if (!b) return null;
  switch (req.op) {
    case 'pages': return b.pages ? b.pages() : [];
    case 'first': return valOf(b.first) ?? null;
    case 'card': return b.card ? b.card(req.page) : null;
    case 'draw': { const st = b.stamp ? b.stamp(req.page) : null; if (st != null && req.stamp === st) return { same: true, stamp: st }; return { html: b.draw(req.page), stamp: st }; }
    case 'act': { if (b.draw) b.draw(req.page); const ok = !!b.act?.(req.name, elOf(req.tap)); return { ok, views: views.get() }; }
    case 'why': { if (b.draw) b.draw(req.page); const ok = !!b.why?.(req.x); return { ok, views: views.get() }; }
    case 'marks': return b.marks ? b.marks() : null;
    case 'find': return { html: b.find ? b.find(req.value) : '', views: views.get() };
    default: return null;
  }
}
const books = () => UI.books().map((b) => ({ id: b.id, order: b.order, label: b.label, key: b.key, question: b.question, help: b.help, swipe: !!b.swipe, bar: b.bar, card: !!b.card, why: !!b.why, act: !!b.act, marks: !!b.marks, find: !!b.find }));
// the strip's figures (page/furniture.js second): the clock, the day, the sky, how many live, who is hungry, what last happened
function strip() {
  const w = S.weather, e = S.events[S.events.length - 1];
  return { ms: S.ms, cal: sim.calendar(), sky: { kind: w.kind, temp: w.temp, dry: w.dry }, pop: S.people.length,
    hungry: S.villages.filter((v) => v.pop && v.cond.famine).map((v) => ({ id: v.id, name: v.name })), last: e ? { id: e.id, text: sim.said(e) } : null };
}
// the clock pane's figures (page/clockpane.js): the strip's, the sun, the world's seed, how many lines are remembered and
// acts of god, and where the first village stands
function clock() {
  const c = sim.sun(), v = S.villages[0];
  return { ...strip(), t: S.t, sun: { h: c.h, up: c.up, down: c.down }, seed: S.seed, events: S.events.length, gods: S.gods, first: v ? { x: v.x, z: v.z } : null };
}
// the loom (page/clockpane.js foresee): a copy of the world run ahead in secret, a slice at a time; never the world itself
let loom = null;
function weave(req) {
  if (req.op === 'start') {
    const f = sim.fork(), hours = req.hours;
    loom = { f, from: f.S.t, until: f.S.ms + Math.round(hours * MS), hours, weight: req.weight, lastId: f.S.next, pop0: f.S.people.length, dead0: Object.keys(f.S.dead).length };
    return loom.from;
  }
  const l = loom; if (!l || l.from !== req.from) return null;
  const f = l.f, t0 = performance.now(); while (f.S.ms < l.until && performance.now() - t0 < (req.budget || 12)) f.stepMs(Math.min(l.until - f.S.ms, 600000));
  const progress = 1 - (l.until - f.S.ms) / (l.hours * MS);
  if (f.S.ms < l.until) return { done: false, progress };
  loom = null;
  return { done: true, progress, events: f.S.events.filter((e) => e.id >= l.lastId && e.w >= l.weight).map((e) => ({ t: e.t, text: e.text, w: e.w })), pop0: l.pop0, pop1: f.S.people.length, births: f.S.events.filter((e) => e.id >= l.lastId && e.type === 'birth').length, deaths: Object.keys(f.S.dead).length - l.dead0 };
}
// the belt (page/belt.js): each power, how much of its allowance is left, and what the last press came to, from the
// world's own record of it (sim.hand: wild.js). Said only of what is so: 'now' it was answered then; 'wait' it waits its
// turn behind the god's own wait; 'spent' none was left, and it went only to what is gathering, which fades by the hour.
const POWERS = [['rain', 'Rain', 'Rain', 'Breaks a drought, puts out fires, swells the crops.'], ['lightning', 'Lightning', 'Bolt', 'Strikes the tallest thing near where you point. Trees and roofs burn.'], ['wolves', 'Wolves', 'Pack', 'A hungry pack comes in from the wild toward where you point. It hunts what is there, and goes back to the hills when nothing is left.'], ['stranger', 'Stranger', 'Guest', 'A household comes up the road, a week at the most. A village that cannot feed them to the harvest sends them on.'], ['bounty', 'Bounty', 'Bloom', 'Feeds the hungry, in any season: the land about a village short of food bears. Elsewhere, rich soil and heavy bushes.'], ['star', 'Falling star', 'Star', 'Sky-iron lands where you point. Whoever finds it carries it to a smith.'],
  // (build 42) the blessings: each answers a harm, and with none where it is pressed it does nothing, and is not spent
  ['calm', 'Calm the storm', 'Calm', 'Breaks up the storm, or one gathering from your lightning. Those sheltering come out. Two a day.'], ['warn', 'Warn a village', 'Omen', 'A white heron circles over the village nearest you. They act on the harm truly coming (fire, wolves, a storm, hunger), or wonder at it if none is. Three a day.'], ['heal', 'Help the sick', 'Heal', 'Eases the sick one nearest where you press, or all the sick under a roof you press on. Three a day.']];
const hm = (t) => { const m = Math.floor(((t % 24) + 24) % 24 * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const secs = (ms) => { const s = Math.max(1, Math.ceil(ms / 1000)); return s < 90 ? `${s} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`; };
function belt() {
  const all = sim.hand ? sim.hand() : {};
  return POWERS.map(([k, label, short, tip]) => {
    const H = all[k] || { max: 0, a: 0, q: 0, how: '' }, left = Math.max(0, Math.floor(H.a + 1e-9) - H.q), more = H.a < H.max ? S.t + (Math.floor(H.a + 1e-9) + 1 - H.a) * (H.per || 24) / H.max : null;
    const by = more == null ? '' : more - S.t >= 24 ? `in ${Math.ceil((more - S.t) / 24 - 1e-9)} days` : `by ${hm(more)}`;      // (build 40: a household a week fills over days)
    const of = `${left} of ${H.max} left${left < H.max && more != null ? `; one more ${by}` : ''}.`, fresh = H.tp != null && H.m >= 0.5;
    const why = H.how === 'wait' && H.q ? `${H.q} of your presses ${H.q > 1 ? 'wait' : 'waits'} ${H.q > 1 ? 'their' : 'its'} turn: the next in ${secs(H.next - S.ms)}. ${of}`
      : k === 'lightning' && H.calm > S.t && H.m >= 0.5 ? `The sky is calmed until ${hm(H.calm)}: no storm gathers before then. ${of}`
      : H.how === 'spent' && fresh ? `${k === 'lightning' ? 'The storm is gathering' : k === 'rain' ? 'The rain is gathering' : 'Nothing more comes of it now'}: ${H.n} of your presses since ${hm(H.from)}. ${of}`
        : H.how === 'none' && H.tn != null && S.t - H.tn < 1 ? `Nothing came of your press at ${hm(H.tn)}: ${H.no}. It was not spent. ${of}`
        : H.how === 'now' && H.last != null && S.ms - H.last < 3600000 ? `Your press was answered at ${hm(H.last / 3600000)}. ${of}` : `${tip} ${of}`;
    return { k, label, short, tip, left, max: H.max, frac: H.max ? Math.max(0, H.a - H.q) / H.max : 0, n: H.n || 0, how: H.how, why };
  });
}
function answer(req) {
  if (req.views) views.set(req.views);
  switch (req.q) {
    case 'ref': return fact(req.ref, req.want);
    case 'prefixes': return UI.refPrefixes();
    case 'strip': return strip();
    case 'views': return views.get();
    case 'clock': return clock();
    case 'line': { const e = S.events.find((x) => x.id === req.id); return e ? sim.said(e) : null; }
    case 'save': return sim.save();
    case 'loom': return weave(req);
    case 'card': return card(req);
    case 'body': return bodyOf(req.ref, req.key, req.via);
    case 'act': return act(req);
    case 'books': return books();
    case 'book': return book(req);
    case 'away': return { ...chronicle.away(req.from), views: views.get() };
    case 'tell': return lines.tell(req.x, req.z);
    case 'pick': return lines.pick(req.kind, req.x, req.z, req.s);
    case 'list': return lines.list(req.kind);
    case 'map': switch (req.op) {                                                    // (page/map.js: tell/map.js)
      case 'key': return map.landKey();
      case 'land': return map.land();
      case 'dots': return map.dots();
      case 'names': return map.names();
      case 'stamp': return map.pinStamp();
      case 'pins': return map.pins(req);
      case 'why': return map.why(req);
      default: return null;
    }
    case 'belt': return belt();
    case 'founding': { const f = S.events.find((e) => e.type === 'founding'); return f ? cards.evText(f) : ''; }
    default: throw new Error(`the teller has no answer to '${req.q}'`);
  }
}
