// Emberwick Saga: the people. Real time, one to one: a second is a second, a walk is
// 1.3 metres a second, a tree takes a quarter of an hour to fell and a child nine months to arrive.
// Nothing ticks. Every person (and animal) simply knows when they will next finish something,
// and the world jumps from one such moment to the next, so a quiet night costs nothing and
// the same world always unfolds the same way however fast it is played.
// The whole world is one plain object (sim.S): it can be saved, rewound and forked. No rendering in here.
import { rnd, pick, chance, between, best, dist, clamp, generate, tiles, retrail, boxOf, paceOn, lifeOf, givenName, houseName, GRASS, SAND, SHALLOW, WATER, ROCK, TRAIL } from './world.js?b=72';
import { MS, DAY, YEAR, WALKS, HELPS, ADULT, ELDER, sunrise, sunset } from './clock.js?b=72';
import { installLore } from './lore.js?b=72';
import { installLegends, num } from './legends.js?b=72';
import { installTown } from './town.js?b=72';
import { installNames } from './names.js?b=72';
import { installWork } from './work.js?b=72';
import { installWild } from './wild.js?b=72';
import { installSick, ILL } from './sick.js?b=72';
import { shapePerson, shapeTask, shapeWorld, shapeRel } from './shape.js?b=72';
import { installStats, profiler, within, hashText } from './stats.js?b=72';
import { installNaps, installKnown } from './land.js?b=72';
import { installStory } from './story.js?b=72';
import { installRoofs } from './roofs.js?b=72';
import { installFar } from './far.js?b=72';
import { installStanding } from './standing.js?b=72';
import { installWorks } from './works.js?b=72';
import { installMoot } from './moot.js?b=72';
import { installFireside } from './fireside.js?b=72';
import { installRuins } from './ruins.js?b=72';
import { installRim } from './rim.js?b=72';
import { growLand, liveRect, holds } from './grow.js?b=72';

export { DAY, YEAR, SEASON, WALKS, HELPS, ADULT, ELDER, MS } from './clock.js?b=72';
export { LEVELS, room, lvOf } from './standing.js?b=72';
export const FOODS = { stew: 1.15, bread: 1, meat: 0.7, fish: 0.6, berries: 0.5, grain: 0.3 };
export const SPEEDS = [1, 2, 4, 5, 10, 20, 50, 100, 200, 500, 1000];
const SKILLS = ['farm', 'wood', 'build', 'mine', 'craft', 'hunt', 'cook', 'heal', 'lore', 'herd', 'fish'];
const ROLE = { farm: 'Farmer', wood: 'Woodcutter', build: 'Builder', mine: 'Mason', mason: 'Mason', craft: 'Crafter', hunt: 'Hunter', cook: 'Baker', heal: 'Healer', lore: 'Lorekeeper', herd: 'Shepherd', fish: 'Fisher', forage: 'Forager', guard: 'Watchman', haul: 'Carrier', keep: 'Steward', join: 'Joiner', nets: 'Net-maker', shear: 'Shearer', gate: 'Gatekeeper' };
const PARTS = ['arm', 'leg', 'hand', 'eye', 'chest', 'head', 'foot', 'shoulder'];
const EAT = ['bread', 'berries', 'meat', 'fish', 'grain'];                    // from the store when the pot is empty: what needs no cooking first

// The save text. The land's arrays are mostly long runs of one number (water, untrodden ground), so a run of three or
// more is written as its length, negated, and the number: [-3000, 0, 5, 10, -14, 0] and so on.
const runs = (v) => { const r = []; for (let i = 0; i < v.length;) { let n = 1; while (i + n < v.length && v[i + n] === v[i]) n++; if (n > 2) r.push(-n, v[i]); else for (let k = 0; k < n; k++) r.push(v[i]); i += n; } return r; };
const pack = (S) => JSON.stringify(S, (k, v) => {
  if (!ArrayBuffer.isView(v)) return v;
  const name = v.constructor.name, r = name[0] === 'U' ? runs(v) : null;                  // only where no number is below nought
  return r && r.length < v.length ? { __t: name, n: v.length, r } : { __t: name, d: Array.from(v) };
});
// (build 67: read without a reviver, the typed arrays put back after, bottom up as a reviver would: JSON.parse with a
// reviver keeps a second tree of the source's every value while it reads, and a grown world's save is many megabytes)
const typed = (v) => {
  if (!v.r) return new globalThis[v.__t](v.d);
  const a = new globalThis[v.__t](v.n); for (let i = 0, o = 0; i < v.r.length; i++) { const x = v.r[i]; if (x < 0) { a.fill(v.r[++i], o, o - x); o -= x; } else a[o++] = x; }
  return a;
};
const revive = (v) => {
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const x = v[i]; if (x && typeof x === 'object') v[i] = revive(x); } return v; }
  for (const k in v) { const x = v[k]; if (x && typeof x === 'object') v[k] = revive(x); }
  return v.__t ? typed(v) : v;
};
const unpack = (text) => { const v = JSON.parse(text); return v && typeof v === 'object' ? revive(v) : v; };

// A world kept by an older build is given what newer ones have: roads to lay, lamps to set, and for every animal a
// sex and a day it was born (worked out from its number, so the same world always gets the same answer).
function grownUp(S) {
  const [, , BW, BH] = boxOf(S), A = BW * BH; if (!S.land.road) S.land.road = new Uint8Array(A); if (!S.land.paved) S.land.paved = new Uint8Array(TRAIL * TRAIL * A); if (!S.lamps) S.lamps = [];
  for (const a of S.animals) if (a.born == null) { const h = Math.imul(a.id, 0x9e3779b1) >>> 0; a.born = S.t - (1.2 + (h >>> 8) % 1000 / 1000 * (a.type === 'sheep' ? 5 : a.type === 'deer' ? 7 : 4)) * YEAR; a.sex = a.type === 'wolf' ? ((h >>> 3) & 1 ? 'f' : 'm') : (h >>> 3) % 3 ? 'f' : 'm'; }
  for (const t of S.trees) if (t.span == null) lifeOf(t);
  // (build 33: the hour the truth came out about a naming, read from its line, so that blame held since is known to rest on it)
  for (const r of S.rumours || []) if (!r.open && r.out == null && r.about !== r.truth) { const e = S.events.find((x) => x.type === 'truth' && x.because[0] === r.say); r.out = e ? e.t : r.t; }
  // (build 59: a friendship already made when a world kept by an older build is opened is marked as begun before records
  // were kept, 'old', at the hour it was opened; kin, who begin fond, are left as they are)
  if (!S.frRec) { S.frRec = 1; const P = new Map(); for (const p of S.people) P.set(p.id, p);
    for (const p of S.people) { if (p.gone) continue; for (const k in p.rel) { const r = p.rel[k], q = P.get(+k); if (r.a > 0.3 && !r.goodWhy && q && !kinOf(p, q)) r.goodWhy = [Math.round(S.t * 100) / 100, 'old', 0, 0]; } } }
  for (const n of S.nodes) if (n.type === 'bush' && n.born == null) n.born = S.t - (3 + (Math.imul(n.id, 0x9e3779b1) >>> 12) % 1000 / 1000 * 10) * YEAR;
  // (hotfix 59: a young child and the mother and father raising them hold each other dear; a world kept before that is
  // given it once, as it is opened: see dear below)
  if (!S.dear) { S.dear = 1; const P = new Map(); for (const p of S.people) P.set(p.id, p); for (const c of S.people) if (!c.gone && c.age < YOUNG) dear(c, (id) => P.get(id)); }
}
// (hotfix 59) A child under YOUNG (12) and each living mother or father of the same village (the ones raising them, fed,
// carried and housed together) hold each other at DEAR (0.65, "close to") at the least: set as they are born or come with
// their family (newPerson), kept up each day and on opening an older world, and nothing a day brings takes it lower (sim
// like). Past YOUNG it is theirs to keep.
export const YOUNG = 12, DEAR = 0.65;
export const raising = (a, b) => a.village === b.village && ((b.age < YOUNG && (b.mother === a.id || b.father === a.id)) || (a.age < YOUNG && (a.mother === b.id || a.father === b.id)));
function hold(a, b, touch) {
  const r = a.rel[b.id]; if (r && r.a >= DEAR) return;
  if (!r) a.rel[b.id] = shapeRel({ a: DEAR }); else { r.a = DEAR; r.badWhy = undefined; r.gWhy = undefined; }
  if (touch) touch(a);
}
function dear(c, get, touch) {
  for (const id of [c.mother, c.father]) { if (!id) continue; const q = get(id); if (!q || q.gone || q.village !== c.village) continue; hold(q, c, touch); hold(c, q, touch); }
}
const kinOf = (a, b) => a.mother && (a.mother === b.mother || a.mother === b.id || b.mother === a.id) || a.father && (a.father === b.father || a.father === b.id || b.father === a.id) || false;
// opts.prof: time each domain inside stepMs (C.prof, see stats.js); off by default, and the world is the same either way.
// opts.cap (build 45, for tests and benches only): how many peopled villages the valley may have (five unless told). It
// is not kept with the world, and the page never sets it: tools/crowd.mjs lifts it to measure a valley of 400.
// opts.keepYears (build 48, for tests only): how many whole years before this one keep their lines in the living world
// (one unless told; Infinity: no year is ever sealed, every line kept, as before build 48). The world lives the same
// either way (test/saga/AN.cjs): only the record is moved.
// gen (build 54): which rules a new world's land is born of. 1, the first land (every world before build 54, and still
// the default); 2, the second (world.js landRules2: rivers that join and end in lakes, woods thick by the water, open
// meadows), and with it the known land kept piece by piece (land.js installKnown) and bridges built where people keep
// wading (town.js). Kept with the world as S.gen only when 2, so a world of the first generation is as it always was.
// (build 67) The world, and the land it lives on growing: createSim builds the sim (makeSim) and, whenever the world asks for
// more land than its box holds (S.grow, a rectangle: a party making for ground past it, town.js), grows the land between two
// moments (grow.js growLand) and builds the sim again on the grown world, as a world is built when it is opened, then lives
// on. The handle it gives (sim) stays the same object throughout: what it holds is the sim built last. While the page
// listens it is told ('grown', with the new box) and handed a fresh picture.
export function createSim(opts = {}) {
  const opened = !!opts.state;
  let inner = makeSim(opts), rimTaken = null, rebuilt = null; const api = {}, held = [];
  opts = { ...opts, state: null };      // (build 67: the text a world was opened from is not held: in a grown world it is the largest thing in memory)
  const stepMs = (ms) => {
    const S = inner.S, target = S.ms + Math.max(0, Math.round(ms));
    for (let n = 0; ; n++) { if (S.grow && n < 64) regrow(); else if (S.grow) S.grow = undefined; inner.stepMs(target - S.ms); if (!S.grow) break; }
  };
  const takeNews = () => { const o = inner.news(); if (!held.length) return o; const all = held.splice(0); for (const m of o) all.push(m); return all; };
  function bind() {
    for (const k of Object.keys(api)) delete api[k];
    Object.defineProperties(api, Object.getOwnPropertyDescriptors(inner));
    api.stepMs = stepMs; api.step = (seconds) => stepMs(seconds * 1000); api.news = takeNews; api.rimTaken = rimTaken;
    api.takeUpRim = () => (rimHeld(inner.S) ? (api.rimTaken = rimTaken = takeUpRim()) : null);      // (the server's live(), for a world that has them still)
    api.takeUpSplits = () => inner.C.splitTakeUp();      // (build 68: the server's live(), for a world kept before build 68: town.js splitTakeUp)
    api.onRebuilt = (fn) => { rebuilt = fn; };      // (tests that listen in on the world's inner calls: told when it is made anew over grown land)
  }
  function regrow() {
    const S = inner.S, want = S.grow, listening = inner.listening, was = boxOf(S); S.grow = undefined;
    const left = inner.news(); for (const m of left) held.push(m);
    const added = growLand(S, want); if (!added) return;
    inner = makeSim({ ...opts, state: S, seed: S.seed });
    inner.C.grown(added, was);
    if (listening) { held.push({ k: 'grown', box: added.box.slice(), ms: S.ms }); inner.listen(true); }
    bind(); if (rebuilt) rebuilt(api);
  }
  // (build 67) a world of the second land kept by build 65.1 with settlements past the rim kept as records takes them up as
  // it opens: the land grows to hold each, and each becomes lived land (town.js rimTakeUp). What was done: api.rimTaken.
  function takeUpRim() {
    const S = inner.S; let want = null;
    const rims = S.rim || [], goneTo = new Set(rims.map((R) => R.trip)), spots = [...rims.filter((R) => R.lit || R.folk.length || S.people.some((q) => !q.gone && q.settling === R.id)), ...(S.trips || []).filter((t) => t.rim && !goneTo.has(t.id) && !t.end)];
    for (const R of spots) {
      const w = liveRect(R.x, R.z); want = want ? [Math.min(want[0], w[0]), Math.min(want[1], w[1]), Math.max(want[2], w[2]), Math.max(want[3], w[3])] : w;
    }
    if (want && !holds(boxOf(S), want)) { S.grow = want; regrow(); }
    return inner.C.rimTakeUp();
  }
  bind();
  const rimHeld = (S) => (S.gen || 1) >= 2 && ((S.rim && S.rim.length) || (S.trips || []).some((t) => t.rim));
  if (rimHeld(inner.S) && !opts.rimAsIs) api.rimTaken = rimTaken = takeUpRim();
  // (build 68) a world of the second land kept before build 68: each settlement a party founded has its founding written as
  // its last split where none is on record, so it waits a year from its founding before it sends founders (town.js)
  if (opened) api.splitsTaken = inner.C.splitTakeUp();
  if (inner.S.grow) stepMs(0);
  return api;
}
function makeSim({ seed = 1, state = null, N = 120, prof = false, cap = 5, keepYears = 1, gen = 1 } = {}) {
  const fresh = !state;
  let S;
  if (state) { S = typeof state === 'string' ? unpack(state) : state; shapeWorld(S); if (!S.land.box && (!S.land.trail || S.land.trail.length !== (TRAIL * S.N) ** 2)) S.land.trail = retrail(S.land.trail, S.N); grownUp(S); }
  else {
    const g = generate(seed, N, gen);
    S = { version: 3, seed, rng: (seed * 7919 + 13) | 0, ms: 6 * MS, t: 6, N, next: 1, seq: 0, hourAt: 7 * MS, fireAt: 0,
      land: { kind: g.kind, fert: g.fert, wear: g.wear, occ: g.occ, burnt: g.burnt, trail: new Uint8Array(TRAIL * TRAIL * N * N), road: new Uint8Array(N * N), paved: new Uint8Array(TRAIL * TRAIL * N * N) }, sites: g.sites.slice(0, 60),
      trees: [], nodes: [], items: [], animals: [], packs: [], lamps: [], people: [], dead: {}, bodies: [], villages: [], buildings: [], graves: [], fires: [], events: [], tales: [], places: [], rumours: [], hist: [],
      weather: { kind: 'clear', dry: 0, temp: 5, base: 5, dev: 0, cold: 0, settled: 0 }, tension: 0, lastInc: 0, gods: 0 };
    if (gen >= 2) S.gen = gen;
    for (const t of g.trees) S.trees.push(lifeOf({ id: S.next++, ...t }));
    for (const n of g.nodes) S.nodes.push({ id: S.next++, ...n });
    grownUp(S);
  }
  const T = tiles(S), L = S.land;
  const byId = new Map(); for (const p of S.people) byId.set(p.id, p);
  const aniById = new Map(); for (const a of S.animals) aniById.set(a.id, a);
  const C = { S, T, inc: {}, FX: {}, dirty: new Set(), flash: [], stalls: 0, aniById, prof: prof ? profiler(S) : null, CAP: cap, KEEPY: keepYears };
  // (build 53: the land's pieces, and which of them sleep: land.js. stir(i): something touched tile i's ground)
  C.naps = installNaps(C); C.stir = C.naps.stir;
  C.known = installKnown(C);                                               // (build 54: second generation only)
  C.living = (id) => byId.get(id) || null;
  C.anyone = (id) => byId.get(id) || S.dead[id] || null;
  C.unlist = (id) => byId.delete(id);      // (build 65.1: one who went over the rim is no longer among the living: rim.js)
  installNames(C);                                                         // (build 63: names, in the second land)
  C.members = (v) => S.people.filter((p) => p.village === v.id && !p.gone);
  C.adults = (v) => S.people.filter((p) => p.village === v.id && p.age >= ADULT && !p.gone);
  Object.assign(C, installLore(C));
  within(C, 'legends', installLegends);
  const { emit, nm, calendar, village } = C;
  // Where the sun is: the hour, the day of the year, and whether there is light to work by.
  const sun = () => { const t = S.ms / MS, h = t % 24, doy = Math.floor(t / 24) % 365, up = sunrise(doy), down = sunset(doy); return { h, doy, up, down, dark: h < up - 0.4 || h > down + 0.5 }; };
  C.sun = sun;
  // how far one sees another plainly (m): 30 by day, 15 in the dark (worked out once a moment, from the clock alone)
  let sightMs = -1, sightR = 15;
  const sight = () => { if (S.ms !== sightMs) { sightMs = S.ms; sightR = sun().dark ? 15 : 30; } return sightR; };

  // --- the clock: a heap of the moments at which somebody will next do something ---------
  const heap = [], less = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  function hpush(e) { let n = heap.length; heap.push(e); while (n > 0) { const m = (n - 1) >> 1; if (!less(heap[n], heap[m])) break; const t = heap[m]; heap[m] = heap[n]; heap[n] = t; n = m; } }
  function hpop() { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let n = 0; for (;;) { const a = n * 2 + 1, b = a + 1; let m = n; if (a < heap.length && less(heap[a], heap[m])) m = a; if (b < heap.length && less(heap[b], heap[m])) m = b; if (m === n) break; const t = heap[m]; heap[m] = heap[n]; heap[n] = t; n = m; } } return top; }
  // Ask to be woken at a time. A newer request replaces an older one (the old entry is skipped when it surfaces).
  // (build 35, the first messages: while the page listens, every act begun is noted as it is asked to be woken from it,
  // who, what, from where to where, when and for how long, and sent once the moment it began in is done: see news, below)
  const news = { on: false, acts: [], touch: [], out: [] };
  C.touch = (o, kind = 0) => { if (news.on) news.touch.push(o, kind); };                  // (a change to how one looks, made in another's moment)
  C.sky = (what, x, z) => { if (news.on) news.out.push({ k: 'sky', what, x, z, t0: S.ms }); };   // (a stroke from the sky, for the page to draw)
  const wake = (o, kind, t) => { o.wake = t; o.wseq = ++S.seq; hpush([t, o.wseq, kind, o.id]); if (news.on) news.acts.push(o, kind, S.ms, t, o.act, o.leg, o.x, o.z); };
  C.wake = (p, t) => wake(p, 0, t); C.wakeAnimal = (a, t) => wake(a, 1, t);
  C.fireAt = (t) => { S.fireAt = t; hpush([t, -1, 3, 0]); };
  C.handAt = (t) => { S.hand.at = t; hpush([t, -3, 4, 0]); };                    // (build 39: a god's act waiting its turn, wild.js)

  // --- making people --------------------------------------------------------------
  const GENES = ['str', 'wit', 'warm', 'nerve', 'dil', 'zest', 'honest', 'skin', 'hair', 'red', 'style', 'tall', 'bulk', 'eye'];
  const randomGenes = () => Object.fromEntries(GENES.map((k) => [k, rnd(S)]));
  const inherit = (a, b) => Object.fromEntries(GENES.map((k) => [k, clamp((chance(S, 0.5) ? a[k] : b[k]) * 0.6 + (a[k] + b[k]) * 0.2 + (rnd(S) - 0.5) * 0.16)]));
  const names = () => new Set(S.people.map((p) => p.name));
  function newPerson(o) {
    const age = o.age ?? 0;
    // (build 63: in the second land a name is the village's own, and no full name comes twice: names.js)
    // (the first land draws its names as it always did, in the same order: name, family, then sex)
    const two = (S.gen || 1) >= 2, name1 = two ? '' : o.name || givenName(S, names()), fam = two ? o.family || C.newFamily(o.village, [], o.stranger) : o.family || houseName(S), sex = o.sex || (chance(S, 0.5) ? 'f' : 'm');
    const p = shapePerson({ id: S.next++, name: two ? o.name || C.firstName(o.village, fam, o.stranger) : name1, family: fam, sex, born: S.t - age * YEAR, age,
      mother: o.mother || 0, father: o.father || 0, spouse: 0, kids: [], home: 0, village: o.village, joined: S.t, g: o.g || randomGenes(),
      skill: Object.fromEntries(SKILLS.map((k) => [k, age >= ADULT ? rnd(S) * 3 : 0])), need: { food: 0.85, thirst: 0.8, rest: 0.85, warm: 0.8, social: 0.6, joy: 0.6 }, nt: S.ms, th: [], mood: 0.6, rel: {}, mem: [], mind: [], lore: {}, gripe: {}, seen: null,
      x: o.x ?? 0, z: o.z ?? 0, heading: 0, act: 'idle', leg: null, task: null, carry: null, in: 0, io: null, asleep: false, wake: 0, wseq: 0,
      wounds: [], marks: [], sick: null, preg: null, coat: 0, renown: 0, epithet: '', why: [], say: '', work: {}, role: '', hungry: 0, dry: 0, last: '', lk: 0, proj: 0 });
    if (age >= ADULT) { const a = pick(S, SKILLS), b = pick(S, SKILLS); p.skill[a] += 3; p.skill[b] += 2; }
    if (o.namedFor) p.namedFor = o.namedFor;
    S.people.push(p); byId.set(p.id, p); if (two) C.nameEntered(p); if (age < YOUNG && (p.mother || p.father)) dear(p, C.living, relTouch);      // (hotfix 59: born, or come with their family: held dear from the first)
    return p;
  }
  C.newPerson = newPerson; C.randomGenes = randomGenes;
  // (build 67) one who went over the rim (build 65.1, rim.js: kept since as a record, S.dead cause 'rim') living again, as
  // they are: the same person, their name, kin, looks and renown, of village vid at x, z; what they had learnt there is not
  // on record, and is drawn as a newcomer's is (newPerson). The take-up only: town.js rimTakeUp.
  C.revive = (d, vid, x, z) => {
    const age = Math.max(0, (S.t - d.born) / YEAR);
    const p = shapePerson({ id: d.id, name: d.name, family: d.family, sex: d.sex, born: d.born, age,
      mother: d.mother || 0, father: d.father || 0, spouse: d.spouse || 0, kids: (d.kids || []).slice(), home: 0, village: vid, joined: S.t, g: d.g || randomGenes(),
      skill: Object.fromEntries(SKILLS.map((k) => [k, age >= ADULT ? rnd(S) * 3 : 0])), need: { food: 0.85, thirst: 0.8, rest: 0.85, warm: 0.8, social: 0.6, joy: 0.6 }, nt: S.ms, th: [], mood: 0.6, rel: {}, mem: [], mind: [], lore: {}, gripe: {}, seen: null,
      x, z, heading: 0, act: 'idle', leg: null, task: null, carry: null, in: 0, io: null, asleep: false, wake: 0, wseq: 0,
      wounds: [], marks: [], sick: null, preg: null, coat: 1, renown: d.renown || 0, epithet: d.epithet || '', why: [], say: '', work: {}, role: d.role || '', hungry: 0, dry: 0, last: '', lk: 0, proj: 0 });
    if (age >= ADULT) { const a = pick(S, SKILLS), b = pick(S, SKILLS); p.skill[a] += 3; p.skill[b] += 2; }
    if (d.namedFor) p.namedFor = d.namedFor;
    delete S.dead[d.id]; let i = S.people.length; while (i > 0 && S.people[i - 1].id > p.id) i--; S.people.splice(i, 0, p); byId.set(p.id, p);      // (in the order of their ids, as the living are kept)
    return p;
  };

  // --- minds ----------------------------------------------------------------------
  // A thought colours the mood for a while. A note is what crosses the mind, in order. A gripe is a lived
  // annoyance that builds until the person does something about it (it is what gets buildings built).
  function think(p, key, v, hours, ev = 0) { const t = p.th.find((x) => x[0] === key); if (t) { t[1] = v; t[2] = S.t + hours; if (ev) t[3] = ev; } else p.th.push([key, v, S.t + hours, ev]); }
  function note(p, text) { const m = p.mind, last = m[m.length - 1]; if (last && last[1] === text) { last[0] = S.ms; return; } m.push([S.ms, text]); if (m.length > 16) m.shift(); }
  // (one note to a sitting: who is there is worked out again after each talk and as others come and go, and the note made
  // on sitting down is put right while it is still the last thought, not made again. Once other thoughts have come after it
  // it stands as it was, true when thought, and the line on the card says who is there now)
  function noteCompany(p, s) {
    const t = p.task; if (!t) { note(p, s); return; } const was = t.cn; if (was === s) return;
    const m = p.mind, last = m[m.length - 1];
    if (was) { if (!last || last[1] !== was) return; m.pop(); }
    t.cn = s; note(p, s);
  }
  function gripe(p, k, amount, ev = 0) { p.gripe[k] = Math.min(3, (p.gripe[k] || 0) + amount); if (ev) (p.gev || (p.gev = {}))[k] = ev; }
  // (relRev: how many times somebody's liking for others has changed, kept outside the world: see companyLine's ranks)
  const BAD = -0.3, WORDS = ['words'], WFLOOR = -0.5, GCAP = 4;
  const wordRecs = C.wordRecs = [];      // (build 59: tests listen in: each regard sour words moved, before and after)
  const relRev = new WeakMap(), relTouch = (a) => relRev.set(a, (relRev.get(a) || 0) + 1);
  // (build 49: where the bad blood began. The moment a's regard for b first falls under BAD, what did it is kept with the
  // regard, r.badWhy = [hour, how, line, more]: how is the reason the caller gives ('words': they had words, more being where
  // (talkPlace); 'blows'; 'tale': they argued over how a tale goes, more the tale; 'boast' or 'grudge': b told a tale to
  // look the better for it or out of a grudge, before a; 'slight': b made little of a in a telling, more the tale; 'blame':
  // word went round that b stole; 'thief': b was caught at the store, or the truth came out that b stole), line the line
  // of it on record (0: none). It is let go once the regard is back over nought, and kept only where a reason is given, so
  // a regard that fell before build 49 has none. Nothing is drawn; tests listen in C.badRecs.)
  const badRecs = C.badRecs = [];
  // (build 51: grudges. A regard under BAD is a grudge held. While it is held, or as it is let go, what moves it is kept with
  // it, the last four, r.gWhy = [[hour, how, line, sign, more], ...]: how the reason the caller gave, sign +1 where it
  // eased and -1 where it soured, more whoever else was in it (the one who made peace, the one whose side was taken, the
  // one who spoke ill) or the tale; 'time' when it began to cool by itself (see dailyPerson). r.tr is the hour of the last
  // trouble between them, any regard lowered for a reason: it cools only once ten days have gone by without any. Nothing
  // is drawn; the person page reads them (sim.story.grudges), and tests listen in C.gRecs.)
  const gRecs = C.gRecs = [];
  function gmark(a, b, r, how, line, sign, more = 0) {
    const g = r.gWhy || (r.gWhy = []), last = g[g.length - 1], t = Math.round(S.t * 100) / 100;
    if (last && last[1] === how && last[3] === sign && last[4] === more && S.t - last[0] < 24) { last[0] = t; last[2] = line; }      // (the same again within the day: the latest kept)
    else { g.push([t, how, line, sign, more]); if (g.length > 4) g.shift(); }
    for (const f of gRecs) f(a, b, r, how, sign);
  }
  // (build 59: words alone make a dislike, not an enemy. Sour words take a regard down to WFLOOR and no lower; only a real
  // offence (blows, theft, being spoken ill of, a slight, a side taken) takes it past that. One who already holds GCAP
  // grudges or more takes up another over words at half the pace. And words are not trouble that holds back a grudge's
  // cooling (r.tr): only a real offence is.)
  function like(a, b, delta, why = null, fr = null) {
    const r = a.rel[b.id] || (a.rel[b.id] = shapeRel({ a: kin(a, b) ? 0.35 : 0 })), was = r.a; relTouch(a);
    const words = delta < 0 && why === WORDS;
    if (words && was >= BAD && was + delta < BAD) { let n = 0; for (const k in a.rel) if (a.rel[k].a < BAD && ++n >= GCAP) { delta *= 0.5; break; } }
    r.a = clamp(r.a + delta, -1, 1); if (delta < 0 && r.a < DEAR && raising(a, b)) r.a = Math.max(r.a, Math.min(was, DEAR));
    if (words && r.a < WFLOOR) r.a = Math.min(was, WFLOOR); if (words) for (const f of wordRecs) f(a, b, was, r.a);
    if (why && delta < 0 && !words) r.tr = Math.round(S.t * 100) / 100;
    if (r.badWhy && r.a >= 0) { r.badWhy = undefined; r.gWhy = undefined; }
    else if (why && r.a < BAD && was >= BAD && !r.badWhy) { r.badWhy = [Math.round(S.t * 100) / 100, why[0], why[1] || 0, why[0] === 'words' ? talkPlace(a, b) : why[2] || 0]; for (const f of badRecs) f(a, b, r.badWhy); }
    if (why && delta && (r.a < BAD || was < BAD)) gmark(a, b, r, why[0], why[1] || 0, delta > 0 ? 1 : -1, why[0] === 'words' ? talkPlace(a, b) : why[2] || 0);
    if (r.gWhy && r.a >= 0) r.gWhy = undefined;
    if (delta > 0) { if (r.a > FR) befriend(a, b, r, was, fr || (why && FRWHY[why[0]] ? [FRWHY[why[0]], why[1] || 0, why[2] || 0] : null)); }
    else if (r.goodWhy && r.a < FRLO) { r.goodWhy = undefined; r.fWhy = undefined; }
    return r;
  }
  // (build 59: what made a friendship and what has kept it. The moment a's regard for b rises over FR (0.3), what did it is
  // kept, r.goodWhy = [hour, how, line, more]; and while it stays a friendship, each thing that warms it again, the last
  // two, r.fWhy = [[hour, how, more, n], ...] (the same again, n times in a row, is one entry, its hour the latest). It is let go once the
  // regard falls under FRLO (0.2). how is one of: 'talk' (a good talk; more where: 'f' at the fire, 'w' at their work, 't'
  // at a telling, 'p' at play, 'x' in passing, '' elsewhere), 'nursed' (b saw to a when ill, more 1, or hurt, more 2),
  // 'nurse' (a saw to b), 'wolf' (stood together against the wolves), 'peace' (more: the one who made it), 'sorry' (b said
  // sorry for a fight and a took it), 'forgiven' (a said sorry and b took it), 'walk' (walked out together, courting),
  // 'wed' (married), 'truth' (the truth came out that b did not steal), 'house' (came to the valley as one household).
  // 'old': already friends when a world kept by an older build was opened, before records were kept. Kin begin fond of
  // each other, at 0.35, and so have no record unless they fall out and make it up. Nothing is drawn; tests listen in
  // C.frRecs.)
  const FR = 0.3, FRLO = 0.2, FRWHY = { peace: 'peace', sorry: 'sorry', forgiven: 'forgiven', wolf: 'wolf', tend: 'nurse' };
  const frRecs = C.frRecs = [];
  function befriend(a, b, r, was, fr) {
    if (!fr) return; const t = Math.round(S.t * 100) / 100;
    if (was <= FR && !r.goodWhy) { r.goodWhy = [t, fr[0], fr[1] || 0, fr[2] || 0]; for (const f of frRecs) f(a, b, r.goodWhy.slice(1), 1); return; }
    const L = r.fWhy || (r.fWhy = []), last = L[L.length - 1], how = fr[0], more = fr[0] === 'talk' || fr[0] === 'nursed' || fr[0] === 'peace' ? fr[2] || 0 : 0;
    if (last && last[1] === how && last[2] === more) { last[0] = t; last[3]++; } else { L.push([t, how, more, 1]); if (L.length > 2) L.shift(); }
    for (const f of frRecs) f(a, b, fr, 0);
  }
  const kin = (a, b) => a.mother && (a.mother === b.mother || a.mother === b.id || b.mother === a.id) || a.father && (a.father === b.father || a.father === b.id || b.father === a.id) || false;
  const closeKin = (a, b) => { if (kin(a, b)) return true; const ga = [a.mother, a.father].map(C.anyone).filter(Boolean).flatMap((x) => [x.mother, x.father]).filter(Boolean), gb = [b.mother, b.father].map(C.anyone).filter(Boolean).flatMap((x) => [x.mother, x.father]).filter(Boolean); return ga.some((x) => gb.includes(x)); };
  function moodOf(p) { let m = 0.56 + (p.need.joy - 0.5) * 0.2; for (const t of p.th) m += t[1]; const n = p.need; if (n.food < 0.25) m -= 0.15; if (n.thirst < 0.2) m -= 0.1; if (n.rest < 0.2) m -= 0.07; if (n.warm < 0.25) m -= 0.12; if (n.social < 0.2) m -= 0.07; return clamp(m); }
  // (build 49) the darkest thing weighing on somebody now, as moodOf counts it: [key, line] of a thought (DARK and below,
  // not yet past), or of a need under moodOf's mark ('hungry', 'cold', 'thirsty', 'tired', 'lonely', line 0); null if none.
  // The thought wins a tie. A brawl keeps it as what set it off (town.js).
  const DARK = -0.07;
  function darkOf(p) {
    let k = null, m = DARK + 1e-9;
    for (const t of p.th) if (t[2] > S.t && t[1] < m) { m = t[1]; k = [t[0], t[3] || 0]; }
    const n = p.need, needs = [[n.food < 0.25, -0.15, 'hungry'], [n.warm < 0.25, -0.12, 'cold'], [n.thirst < 0.2, -0.1, 'thirsty'], [n.rest < 0.2, -0.07, 'tired'], [n.social < 0.2, -0.07, 'lonely']];
    for (const [on, v, key] of needs) if (on && v < m) { m = v; k = [key, 0]; }
    return k;
  }
  // (build 51) where the bad blood between x and y began, as like() kept it: x's record, else y's ([whose, hour, how, line,
  // more]), or null; a line that tells of a grudge keeps it as it stands (d.bad)
  // (build 58: only a record whose regard is bad blood still, under BAD. A record is kept until the regard is back over
  // nought, so one that has cooled to -0.2 still has it; a fight's line that told "the bad blood between them began
  // when ..." of it was false, as there was no bad blood left to begin: honest fight-bad, year-long runs)
  const held = (x, y) => { const r = x.rel[y.id]; return !!r && !!r.badWhy && r.a < BAD; };
  const badRec = (x, y) => (held(x, y) ? [x.id, ...x.rel[y.id].badWhy] : held(y, x) ? [y.id, ...y.rel[x.id].badWhy] : null);
  Object.assign(C, { think, note, gripe, like, kin, closeKin, moodOf, darkOf, gmark, BAD, badRec, FR });

  // --- saying only what is so ------------------------------------------------------------
  // When something was seen, in the words a person would use: by the calendar, not by the hours (a look at eight the
  // evening before is "last night" at six in the morning, not "earlier today").
  function ago(t) {
    const d = S.t - t; if (d < 0.6) return 'just now'; if (d < 1.5) return 'an hour ago';
    const days = Math.floor(S.t / 24) - Math.floor(t / 24), h = t - Math.floor(t / 24) * 24, doy = Math.floor(t / 24) % 365;
    if (days <= 0) return h >= sunrise(doy) - 1.5 && h < 12 ? 'this morning' : 'earlier today';
    if (days === 1) return h >= sunset(doy) - 0.5 ? 'last night' : 'yesterday';
    return days <= 6 ? 'a few days ago' : 'a while ago';
  }
  // The same, said so that it stays true for as long as a line or a reason can stay on the card (a job's line lasts the
  // whole job, a weighed reason as long as the choice it was weighed for, a night's sleep included): by the day, never
  // "just now" or "an hour ago". At midnight whatever is still showing is moved on a day (see dayTurns).
  function agoDay(t) {
    const days = Math.floor(S.t / 24) - Math.floor(t / 24), h = t - Math.floor(t / 24) * 24, doy = Math.floor(t / 24) % 365;
    if (days <= 0) return h >= sunrise(doy) - 1.5 && h < 12 ? 'this morning' : 'earlier today';
    if (days === 1) return h >= sunset(doy) - 0.5 ? 'last night' : 'yesterday';
    return days <= 6 ? 'a few days ago' : 'a while ago';
  }
  const DAYWORD = /\b(?:since this morning|since this afternoon|since this evening|since last night|since yesterday|this morning|earlier today|last night|yesterday)\b/g;
  const NEXTDAY = { 'since this morning': 'since yesterday', 'since this afternoon': 'since yesterday', 'since this evening': 'since yesterday', 'since last night': 'since yesterday', 'since yesterday': 'for days', 'this morning': 'yesterday', 'earlier today': 'yesterday', 'last night': 'a few days ago', yesterday: 'a few days ago' };
  const dayOn = (s) => (typeof s === 'string' ? s.replace(DAYWORD, (w) => NEXTDAY[w]) : s);
  // midnight: the lines and reasons still showing that say when something was seen, a day further off ("this morning"
  // is "yesterday" now). ("just now" and "an hour ago" are said only in lines that end within the hour: see decide.)
  function dayTurns() { for (const p of S.people) { if (p.gone) continue; if (p.say) p.say = dayOn(p.say); if (p.why) for (const r of p.why) if (typeof r[2] === 'string') r[2] = dayOn(r[2]); } }
  // Whose look a sighting of the store was: my own, or one passed on in talk (seen.by keeps who made it).
  const told = (p, seen) => seen.by != null && seen.by !== p.id;
  const seer = (p, seen) => (told(p, seen) ? C.anyone(seen.by)?.name ?? 'someone' : 'I');
  // (and who told me: the one I had it from, who may have had it from someone else again; seen.from, else the one who looked)
  const teller = (seen) => C.anyone(seen.from ?? seen.by)?.name ?? 'someone';
  // (a look made as they chose, a few minutes ago at most, is "when I looked", with no day word: the card says when they
  // chose, and "earlier today" of a look made that same minute misleads)
  const looked = (p, seen) => `when ${seer(p, seen)} looked${S.t - seen.t < 0.05 ? '' : ` ${agoDay(seen.t)}`}`;
  const never = (seen) => !seen || seen.t < -1e8;
  // A job's reason about the store, worded from this person's own sighting and in the past tense, so that it stays true
  // for the whole job ("the woodpile was down to 6 when I looked this morning"). A sighting older than yesterday, or one
  // that does not bear the job out, makes no claim of a figure: the job is posted, and that is all they know.
  const STORE_SAYS = [[/the water jar is (?:dry|low)/, 'water'], [/the woodpile is (?:down to|at) \d+/, 'wood'], [/the store will not last the fortnight|the store is thinner than I like|there is a winter to lay in for/, 'food'], [/the pot is empty and people will be hungry|the pot is nearly empty/, 'stew']];
  const HEARSAY = { water: 'the jar wants filling, they say', wood: 'they say the woodpile is low', timber: 'they say more wood is wanted', food: 'they say the store wants filling', stew: 'they say the pot wants filling', winter: 'they say we should lay in for the winter' };
  function sawFor(p, v, what, seen, posted = '') {
    if (never(seen) || Math.floor(S.t / 24) - Math.floor(seen.t / 24) > 1) return HEARSAY[what === 'food' && posted.includes('winter') ? 'winter' : what === 'wood' && posted.includes(' at ') ? 'timber' : what];
    const w = looked(p, seen), pop = Math.max(1, v.pop);
    if (what === 'water') return seen.water < 1 ? `the water jar was dry ${w}` : seen.water < 2 ? `the water jar was nearly dry ${w}` : seen.water < Math.max(8, pop) ? `the water jar was low ${w}` : HEARSAY.water;
    if (what === 'wood') return `the woodpile was ${seen.wood < C.woodFor() ? 'down to' : 'at'} ${seen.wood} ${w}`;      // ("down to" only when short of what the fire wants laid by)
    if (what === 'stew') return seen.stew < 1 ? `the pot was empty ${w}` : seen.stew < pop * 0.8 ? `the pot was nearly empty ${w}` : HEARSAY.stew;
    const days = seen.food / (Math.max(1, S.people.reduce((n, q) => n + (q.village === v.id && !q.gone && q.age >= WALKS ? 1 : 0), 0)) * 3.05);
    // (a full store is no reason to stop: the winter is, and what they saw of the store is said as seen, like the rest)
    return days < 12 ? `there was not a fortnight's food in the store ${w}` : days < 60 ? `the store was thinner than I like ${w}` : `there is a winter to lay in for, though the store was well stocked ${w}`;
  }
  const sayIn = new Map();                                               // (reason -> which of STORE_SAYS it holds, -1 for none: words only)
  // The line a job is taken up with: its label, and why, once. A label that already names its place ("Daub the walls
  // with clay: Faston's hut") is not followed by a why that begins by naming it again ("Faston's hut is ready for the next
  // stage"): that read "...: Faston's hut: Faston's hut is ready...". The why is kept in the record (p.why) as it was.
  const sayWhy = (label, w) => { const i = label.lastIndexOf(': '); return w && i > 0 && w.startsWith(label.slice(i + 2)) ? '' : w; };
  const whyFor = (p, v, why, seen) => {
    if (!why) return why; let i = sayIn.get(why);
    if (i === undefined) { i = STORE_SAYS.findIndex(([re]) => re.test(why)); if (sayIn.size > 2000) sayIn.clear(); sayIn.set(why, i); }
    if (i < 0) return why; const [re, what] = STORE_SAYS[i]; return why.replace(re, (m) => sawFor(p, v, what, seen, m));
  };
  // Whether they really have hardly spoken to anyone: company low, and no talk in the last two hours (read from their own mind).
  const TALKED = /^(?:Had a good talk with|Had a word with|Had words with|A good talk with|Words with|.+ stopped to talk|.+ had (?:a word|words) with me|.+ and I did not see eye to eye)/;
  const lonely = (p) => { if (p.need.social > 0.5) return false; for (let i = p.mind.length - 1; i >= 0; i--) { const e = p.mind[i]; if (S.ms - e[0] > 2 * MS) break; if (TALKED.test(e[1])) return false; } return true; };
  // "What they chose": a reason is a record of how things stood when the choice was made, kept in the past tense so that it
  // stays true for as long as it is on the card ("15 were sitting by the fire", "the fire was out"), and the card says when
  // they chose (p.whyT). Reasons are worked out in the present, as they are weighed, and turned here: words only. The time
  // words ("this morning", "earlier today") are left as they are: midnight moves them on (see dayTurns). "Today" and
  // "tonight" become "that day" and "that night", which stay true when the night is over.
  const PAST = { am: 'was', is: 'was', are: 'were', has: 'had', have: 'had', cannot: 'could not', can: 'could', will: 'would', may: 'might', must: 'had to', need: 'needed', needs: 'needed',
    keep: 'kept', miss: 'missed', wants: 'wanted', say: 'said', rains: 'rained', bears: 'bore', deserve: 'deserved', presses: 'pressed', stands: 'stood', washes: 'washed', today: 'that day', tonight: 'that night', now: 'then', lies: 'lay' };
  const PASTRE = new RegExp(`(?<!earlier )\\b(?:${Object.keys(PAST).join('|')})\\b`, 'g');
  // (the same few hundred reasons are turned again and again as choices are weighed: each is turned once and kept, words only)
  const pastOf = new Map();
  const past = (s) => { if (typeof s !== 'string' || !s) return s; let r = pastOf.get(s); if (r === undefined) { r = s.replace(PASTRE, (x) => PAST[x]); if (pastOf.size > 4000) pastOf.clear(); pastOf.set(s, r); } return r; };
  function setWhy(p, rows) { p.whyT = S.t; p.why = rows; }
  Object.assign(C, { ago, whyFor, past });

  // --- needs: nothing is counted down. Each need is brought up to date when somebody looks at it. ------
  function settle(p) {
    const dt = (S.ms - p.nt) / MS; if (dt <= 0) return; p.nt = S.ms;
    const n = p.need, v = village(p.village), temp = S.weather.temp;
    if (p.age < WALKS) {                                                  // a babe in arms lives off whoever carries it
      const c = carer(p); if (c) { p.x = c.x; p.z = c.z; p.in = c.in; n.warm = Math.max(n.warm, Math.min(0.9, c.need.warm + 0.3)); }
      if (c && c.need.food > 0.12) { n.food = 0.85; p.hungry = Math.max(0, p.hungry - dt * 2); } else { n.food = Math.max(0, n.food - dt / 10); if (n.food <= 0) p.hungry += dt; }
      n.thirst = 0.85; n.rest = 0.85; return;
    }
    const rate = (p.asleep ? 0.6 : 1) / (p.age < ADULT ? 22 : 19);
    n.food -= dt * rate; if (n.food <= 0) { p.hungry += Math.min(dt, -n.food / rate); n.food = 0; } else if (p.hungry > 0) p.hungry = Math.max(0, p.hungry - dt * 2);
    const sip = (p.asleep ? 0.45 : 1) * (temp > 22 ? 1.4 : 1) / 7.5;
    n.thirst -= dt * sip; if (n.thirst <= 0) { p.dry += Math.min(dt, -n.thirst / sip); n.thirst = 0; } else if (p.dry > 0) p.dry = Math.max(0, p.dry - dt * 6);
    if (p.asleep) n.rest = Math.min(1, n.rest + dt / 7.5); else { n.rest = Math.max(0, n.rest - dt / 17); n.social = Math.max(0, n.social - dt / 45); }
    n.joy = Math.max(0, n.joy - dt / 130);
    const byFire = v && v.fuel > 0 && Math.abs(p.x - v.x - 0.5) < 4.5 && Math.abs(p.z - v.z - 0.5) < 4.5;
    if (p.in || byFire) n.warm = Math.min(1, n.warm + dt * 0.6);
    else if (temp < 12) n.warm = Math.max(0, n.warm - dt * (12 - temp) / 70 * (p.coat > 0 ? 0.4 : 1) * (S.weather.kind === 'clear' ? 1 : 1.5) * (p.asleep ? 1.3 : 1));
    else n.warm = Math.min(1, n.warm + dt * 0.3);
    if (p.far) { n.food = Math.max(n.food, 0.3); n.thirst = Math.max(n.thirst, 0.35); n.warm = Math.max(n.warm, 0.3); }      // (build 60: out past the rim they eat from the pack, drink from the streams and sleep by a fire)
  }
  const carer = (p) => C.living(p.mother) || C.living(p.guardian) || C.living(p.father);
  C.settle = settle; C.carer = carer;

  // --- moving: a walk is a line and two moments. Where someone is right now is worked out, not stored. ---
  const speed = (p, mode) => 1.3 * (p.age < 5 ? 0.5 : p.age < ADULT ? 0.8 : p.age > ELDER + 10 ? 0.65 : p.age > ELDER ? 0.8 : 1) * (p.marks.includes('leg') || p.marks.includes('foot') ? 0.6 : 1) * (p.sick ? 0.7 : 1)
    * (p.carry ? (HEAVY[p.carry[0]] ? 0.78 : 0.94) : 1) * (mode === 'run' && !(p.carry && HEAVY[p.carry[0]]) ? 2.5 : mode === 'sneak' ? 0.3 : 1);
  const HEAVY = { wood: 1, stone: 1, ore: 1, water: 1, body: 1, sheaf: 1, cart: 1, sledge: 1 };
  const FARRY = { cart: 1, sledge: 1, pack: 1 };                           // (build 60: what is carried out past the rim and back)
  function locate(o) { const g = o.leg; if (g) { const f = clamp((S.ms - g[2]) / (g[5] - g[2])); o.x = g[0] + (g[3] - g[0]) * f; o.z = g[1] + (g[4] - g[1]) * f; } return o; }
  // Feet wear the ground exactly where they fall.
  function tread(x0, z0, x1, z1) {
    C.naps.seen(x0, z0); C.naps.seen(x1, z1);                           // (build 53: whoever walks wakes the land near them)
    const d = dist(x0, z0, x1, z1), n = Math.max(1, Math.ceil(d * TRAIL / 0.9)), M = TRAIL * T.W, FX0 = TRAIL * T.X0, FZ0 = TRAIL * T.Z0, step = S.weather.kind === 'clear' ? 2 : 3; let was = -1;      // one pass bends the grass; wet ground cuts up faster
    for (let k = 0; k <= n; k++) {
      const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; if (!T.inside(x, z)) continue;
      const i = T.idx(x, z); if (L.kind[i] !== GRASS) continue;
      const j = (Math.floor(z * TRAIL) - FZ0) * M + Math.floor(x * TRAIL) - FX0; if (j === was) continue; was = j;
      const w = L.trail[j]; if (w < 250) { const to = Math.min(250, w + step); L.trail[j] = to; C.stir(i); if ((w >> 3) !== (to >> 3)) C.dirty.add(i); }
    }
  }
  function halt(o) { const g = o.leg; if (!g) return; locate(o); tread(g[0], g[1], o.x, o.z); o.leg = null; }
  function startLeg(p, x1, z1, mode) {
    const dx = x1 - p.x, dz = z1 - p.z, d = Math.sqrt(dx * dx + dz * dz); if (d < 1e-4) return false;
    const v = speed(p, mode), n = Math.max(1, Math.ceil(d / 0.5)), mud = S.weather.kind !== 'clear' || !!S.weather.wet; let secs = 0, wade = false, wx = 0, wz = 0;
    for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, x = p.x + dx * f, z = p.z + dz * f, i = T.inside(x, z) ? T.idx(x, z) : -1, kd = i < 0 ? GRASS : L.kind[i] === SHALLOW && L.road[i] === 3 ? SAND : L.kind[i]; if (kd === SHALLOW && !wade) { wade = true; wx = x; wz = z; } secs += d / n / (v * (kd === SHALLOW ? 0.45 : kd === ROCK ? 0.8 : i < 0 ? 1 : paceOn(L, i, mud))); }
    if (wade) { C.sickSoak(p, 'river'); if (C.known.on) C.waded(p, wx, wz); }      // (wading the shallows in the cold: wet for hours after; build 54: and a ford noted)
    if (C.known.on) { C.known.been(p, p.x, p.z); C.known.been(p, x1, z1); }        // (build 54: the land a walker has seen)
    p.heading = Math.atan2(dx, dz); p.leg = [p.x, p.z, S.ms, x1, z1, S.ms + Math.max(1, Math.round(secs * 1000))]; p.act = mode === 'run' ? 'run' : mode === 'sneak' ? 'sneak' : 'walk'; wake(p, 0, p.leg[5]);
    if (waiting.size) watchFor(p);                                       // (anyone waiting at their door sees them come into sight)
    { const t = p.task; if (t && t.game && !t.here) gamesStirred.add(t.game); }      // (one walking over to a game: those there waiting for them look again; see playLine)
    return true;
  }
  Object.assign(C, { locate, halt: (o) => { halt(o); C.touch(o, o.type ? 1 : 0); }, tread });      // (stopped by another's hand: the page is told)

  // --- plans: a list of small real steps, so a plan survives being saved -----------------
  //   ['go', x, z, 'run'?]   walk there        ['face', x, z]   turn to it       ['do', seconds, act]   spend that long doing it
  //   ['in', building]  ['out']   through the door      ['sleep']      ['fx', name, ...args]   something happens
  const building = (id) => S.buildings.find((b) => b.id === id);
  // --- places with room for one --------------------------------------------------------
  // A place to sit by the fire, at the fire's tend spot, on the bank, at a door, a gate, the well, the store, at the edge
  // of the green: each has room for one person. Whoever is handed one holds it in their plan (task.spot: [key, slot,
  // x, z]) for as long as the plan lasts, so that nobody is sent to stand inside somebody else. `slots` lists
  // [slot, x, z, ...] in the order they are wanted; the first that nobody else holds, and that is not within three
  // quarters of a metre of a place somebody holds of another kind (a door beside a bench, say: two bodies sitting
  // closer than that read as one heap), is handed out; or null when there is none. (Places of one kind are laid out
  // apart already, 0.9 m in a row at a door or on a bench, some closer; half a metre still guards those.)
  let spotNext = null;                                                     // (the place just handed out, for the plan being made)
  // (build 45) Everyone who may hold a place, kept outside the world: all who held one when the world was opened, and
  // whoever is handed one since; one found holding none any more, or gone, is let go from it. Whether a place is free
  // looks only at what each holds, in no order, so this finds the same as a look along everybody.
  let holders = null;
  const holdersNow = () => { if (!holders) { holders = new Set(); for (const q of S.people) if (q.task && q.task.spot) holders.add(q); } return holders; };
  const holding = (q) => { if (holders) holders.add(q); };
  // (clear: how far a place must be from one of another kind; a child at play wants a metre. same: from one of the same kind)
  // (the first of the slots nobody else holds, nor stands within clear of: only looked at, nothing held; see claim)
  function freeSlot(p, key, slots, clear = 0.75, same = 0.5) {
    // (a place held near none of the slots, and not of the same key, can rule none out: only the others are looked at)
    if (!slots.length) return null;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const c of slots) { if (c[1] < x0) x0 = c[1]; if (c[1] > x1) x1 = c[1]; if (c[2] < z0) z0 = c[2]; if (c[2] > z1) z1 = c[2]; }
    const r0 = Math.max(clear, same); x0 -= r0; x1 += r0; z0 -= r0; z1 += r0;
    // (build 45: looked for among those who may hold a place, not among everybody: see holders)
    const held = []; for (const q of holdersNow()) { const s = q.task && q.task.spot; if (!s || q.gone) { holders.delete(q); continue; } if (q !== p && (s[0] === key || (s.length > 3 && s[2] > x0 && s[2] < x1 && s[3] > z0 && s[3] < z1))) held.push(s); }
    for (const c of slots) {
      let free = true;
      for (const s of held) {
        if (s[0] === key && s[1] === c[0]) { free = false; break; }
        const r = s[0] === key ? same : clear; if (s.length > 3 && Math.abs(s[2] - c[1]) < r && Math.abs(s[3] - c[2]) < r && (s[2] - c[1]) ** 2 + (s[3] - c[2]) ** 2 < r * r) { free = false; break; }
      }
      if (free) return c;
    }
    return null;
  }
  function claim(p, key, slots, clear = 0.75, same = 0.5) { const c = freeSlot(p, key, slots, clear, same); if (c) spotNext = [p.id, key, c[0], S.ms, c[1], c[2]]; return c; }
  const byNear = (slots, x, z) => slots.sort((a, b) => (a[1] - x) ** 2 + (a[2] - z) ** 2 - ((b[1] - x) ** 2 + (b[2] - z) ** 2) || a[0] - b[0]);
  // Ground somebody can sit or stand on a while: open grass or sand, with nothing built or sown on it.
  const roomAt = (x, z) => { if (!T.inside(x, z)) return false; const i = T.idx(x, z), k = L.kind[i]; return (k === GRASS || k === SAND) && L.occ[i] === 0; };
  // A row of places along a line through (x, z) in the direction (ux, uz), `gap` apart: the middle first, then out to
  // either side by turns. [slot, x, z]
  const row = (x, z, ux, uz, gap, n, id0 = 0) => { const out = []; for (let k = 0; k < n; k++) { const o = (k & 1 ? -1 : 1) * Math.ceil(k / 2) * gap, sx = x + ux * o, sz = z + uz * o; if (roomAt(sx, sz)) out.push([id0 + k, sx, sz]); } return out; };
  // Where somebody sits or stands at the fire. Close in (up to 1.3 m) is the one spot the fire is tended from, on the
  // store side, with room for a few side by side: the cook stands there, the pot is served there, the fire is fed and
  // tales are told from there. Further out, a free place at one of the village's sitting places, the one nearest the
  // side they come from; and only when every one is taken, a place on the grass round about, 3.2 m out. So the fire is
  // come at by a few ways, not from every side at once. While there is room, people sit a good stride apart (the two
  // ends of a sitting place, a metre and more from anyone else), so that a watcher can count them: three side by side at
  // half a metre are one heap on the screen. As more come the ring widens: with every end taken, the next sit in a
  // second ring behind the sitting places, 3.2 m out (still inside the 3.6 m within which the fire's lines count those
  // sitting at it), at places 0.9 m apart and 0.9 m or more from anyone already sitting, not squeezed into the middle of
  // a sitting place half inside a neighbour. Only when every such place is taken do they sit closer.
  const SEATS = 3;
  const seatAt = (B, k) => { const b = B[(k / SEATS) | 0], s = ((k % SEATS) - 1) * 0.55; return [k, b[1] - Math.sin(b[0]) * s, b[2] + Math.cos(b[0]) * s]; };
  C.tendAt = (v) => { const fx = v.x + 0.5, fz = v.z + 0.5, dx = v.sx - fx, dz = v.sz - fz, d = Math.hypot(dx, dz) || 1; return [fx + dx / d * 1.15, fz + dz / d * 1.15, dx / d, dz / d]; };
  // (nx, nz: the side they come at it from, or the one they want to sit near: by default where they stand)
  // (build 45) Keeping apart from the sick. Whom p keeps apart from at v's fire: those p knows to be sick with something
  // catching (they saw it, or were told: C.knowsSick), sitting there or holding a place there, unless they are p's own
  // (husband or wife, mother or father, son or daughter, brother or sister: they sit by them all the same, and say so).
  // [q, x, z] for each, where they sit or are to sit; null for none. A place APART or more from each of them is taken if
  // there is one free: further than the 3 m within which breath carries at the fire (sick.js R).
  const APART = 3.2;
  const kinWord = (p, q) => (p.spouse === q.id ? (q.sex === 'f' ? 'wife' : 'husband') : p.mother === q.id ? 'mother' : p.father === q.id ? 'father' : q.mother === p.id || q.father === p.id ? (q.sex === 'f' ? 'daughter' : 'son')
    : (p.mother && p.mother === q.mother) || (p.father && p.father === q.father) ? (q.sex === 'f' ? 'sister' : 'brother') : '');
  C.kinWord = kinWord;
  function sickAt(p, v) {
    let out = null; const fx = v.x + 0.5, fz = v.z + 0.5, key = `seat:${v.id}`;
    for (const q of S.people) {
      if (!q.sick || !q.sick.s || q === p || q.gone || q.village !== v.id || !C.knowsSick(p, q) || kinWord(p, q)) continue;
      const s = q.task && q.task.spot;
      // (a seat they hold at the fire, where they will sit; else where they sit now. A place held by the pot, for a bowl, or
      // to be tended, is not where they will sit: they are kept apart from once they are there)
      if (s && s.length > 3 && s[0] === key) (out || (out = [])).push([q, s[2], s[3]]);
      else if (seatedHere(q, v, fx, fz)) (out || (out = [])).push([q, q.x, q.z]);
    }
    return out;
  }
  const apartFrom = (avoid) => (c) => { for (const a of avoid) if ((c[1] - a[1]) ** 2 + (c[2] - a[2]) ** 2 < APART * APART) return false; return true; };
  let apartNext = null;                                                    // (those the place just handed out keeps apart from: see plan)
  function seat(p, v, r = 1.9, nx = p.x, nz = p.z) {
    if (r <= 1.3) { const t = C.tendAt(v), s = claim(p, `tend:${v.id}`, row(t[0], t[1], -t[3], t[2], 0.55, 5)); if (s) return [s[1], s[2]]; const o = ((p.id % 3) - 1) * 0.3; return [t[0] - t[3] * o, t[1] + t[2] * o]; }
    const B = C.benches(v), key = `seat:${v.id}`, fx = v.x + 0.5, fz = v.z + 0.5, here = [];
    for (let i = 0; i < B.length * SEATS; i++) here.push(seatAt(B, i));
    const avoid = sickAt(p, v);
    if (avoid) {
      // (the same places in the same order, those too close to one of them left out: the first free is taken)
      const ok = apartFrom(avoid), wide = [], ring = [];
      for (let k = 0; k < 22; k++) { const a = k * Math.PI / 11, x = fx + Math.cos(a) * 3.2, z = fz + Math.sin(a) * 3.2; if (roomAt(x, z)) wide.push([2000 + k, x, z]); }
      for (let k = 0; k < 28; k++) { const a = k * Math.PI / 14, x = fx + Math.cos(a) * 3.2, z = fz + Math.sin(a) * 3.2; if (roomAt(x, z)) ring.push([1000 + k, x, z]); }
      const s = claim(p, key, byNear(here.filter((c) => c[0] % SEATS !== 1 && ok(c)), nx, nz), 0.75, 0.9) || claim(p, key, byNear(wide.filter(ok), nx, nz), 0.75, 0.9) || claim(p, key, byNear(here.filter(ok), nx, nz)) || claim(p, key, byNear(ring.filter(ok), nx, nz));
      if (s) { apartNext = [p.id, S.ms, avoid.map((a) => a[0].id)]; return [s[1], s[2]]; }
    }
    let s = claim(p, key, byNear(here.filter((c) => c[0] % SEATS !== 1), nx, nz), 0.75, 0.9);
    // (the wider ring: 22 places round, 0.91 m apart; ids from 2000, apart from those of the closer ring below)
    if (!s) { const wide = []; for (let k = 0; k < 22; k++) { const a = k * Math.PI / 11, x = fx + Math.cos(a) * 3.2, z = fz + Math.sin(a) * 3.2; if (roomAt(x, z)) wide.push([2000 + k, x, z]); } s = claim(p, key, byNear(wide, nx, nz), 0.75, 0.9); }
    if (!s) s = claim(p, key, byNear(here, nx, nz));
    if (!s) { const ring = []; for (let k = 0; k < 28; k++) { const a = k * Math.PI / 14, x = fx + Math.cos(a) * 3.2, z = fz + Math.sin(a) * 3.2; if (roomAt(x, z)) ring.push([1000 + k, x, z]); } s = claim(p, key, byNear(ring, nx, nz)); }
    if (s) return [s[1], s[2]];
    const a = p.id * 2.399, rr = Math.min(3.4, Math.max(3, r)); return [fx + Math.cos(a) * rr, fz + Math.sin(a) * rr];
  }
  const door = (b) => [b.x + b.w / 2, b.z + b.d + 0.45];
  // Places to sit at a door: two side by side just in front of it, either side of the doorway, for those who live there
  // (three more further along), and two a step further out, facing it, for whoever has come to call; and one at each front corner, for when
  // something (a field, say) has been laid right up to the door. [x, z], or null when all are taken.
  function doorSeats(b, caller = false) {
    // (0.9 m apart, as at the benches: two sitting side by side closer than that are drawn one inside the other. Those who live
    // there sit either side of the doorway first, then further along; a caller a step further out, between and in front)
    const cx = b.x + b.w / 2, z0 = b.z + b.d + 0.7, own = [[0, -0.45], [1, 0.45], [2, -1.35], [3, 1.35], [4, -2.25]].filter(([, o]) => roomAt(cx + o, z0)).map(([k, o]) => [k, cx + o, z0]);
    const call = [[11, 0.9], [12, -0.9]].filter(([, o]) => roomAt(cx + o, z0 + 0.9)).map(([k, o]) => [k, cx + o, z0 + 0.9]), sides = row(cx, b.z + b.d - 0.3, 1, 0, b.w / 2 + 0.6, 3, 20).filter((s) => s[0] !== 20);
    return caller ? [...call, ...own.filter((o) => o[0] >= 3), ...sides] : [...own, ...sides];
  }
  // (off: a village whose ring round the fire the places must be outside: sitting at one's own door to sit at one's door,
  // not at the fire, which is weighed as a choice of its own)
  function atDoor(p, b, caller = false, off = null) { let c = doorSeats(b, caller); if (off) c = c.filter((o) => offFire(off, o[1], o[2])); const s = claim(p, `door:${b.id}`, c); return s ? [s[1], s[2]] : null; }
  // (whether a door has a place to sit outside the ring round the fire: a door 7 m or more from the hearth has, without looking)
  const doorOffFire = (b, v) => {
    const d = door(b); if ((d[0] - v.x - 0.5) ** 2 + (d[1] - v.z - 0.5) ** 2 >= 49) return true;
    // (the same places as doorSeats, looked at one by one, the first found enough)
    const cx = b.x + b.w / 2, z0 = b.z + b.d + 0.7; for (const o of [-0.45, 0.45, -1.35, 1.35, -2.25]) if (roomAt(cx + o, z0) && offFire(v, cx + o, z0)) return true;
    for (const o of row(cx, b.z + b.d - 0.3, 1, 0, b.w / 2 + 0.6, 3, 20)) if (o[0] !== 20 && offFire(v, o[1], o[2])) return true;
    return false;
  };
  const home = (p) => { const b = p.home && building(p.home); return b && b.prog >= 1 ? b : null; };
  Object.assign(C, { seat, door, home, building, claim, byNear, roomAt, row, atDoor });

  // --- who is sitting at the fire, and the lines that say so --------------------------------------
  // A line that says who is at the fire names them, from who is really sitting there this instant: no walk under way,
  // sitting, warming, eating, listening or talking, awake, within 3.6 m of it. "With the others" is never said: nobody
  // watching could tell who that is. The line is set when they sit down and worked out again whenever somebody sits
  // down at that fire or gets up, or the fire goes out or is lit. Only words change here: positions are read as they
  // stand (a walk is worked out, not finished), and nothing is drawn at random.
  const SEATED = new Set(['sit', 'warm', 'eat', 'listen', 'talk']);
  // (one who holds a place of another kind close by is at that place, not at the fire: on the bank, at the well... But a
  // place at a house door inside the ring round the fire, 3.6 m from the hearth, the same ring inside which the fire's
  // lines count anyone sitting as at the fire, is a seat at the fire for everyone: whoever sits there is plainly one of
  // those round it (the first tent's door seats are a metre from the hearth, closer in than the fire's own benches, at
  // 2.3 m). Their own line says they are by the fire, and the fire's lines name them; see atRing. Every caller of this
  // has already found them within that ring.)
  const fireSpot = (q) => { const s = q.task && q.task.spot; return !s || s[0].startsWith('seat:') || s[0].startsWith('tend:') || s[0].startsWith('door:'); };
  // (a place held at a door, inside that ring: a seat at the fire, whatever plan brought them to it)
  const atRing = (q) => { const s = q.task && q.task.spot; if (!s || s.length < 4 || !s[0].startsWith('door:')) return false; const v = village(q.village); return !!v && (s[2] - v.x - 0.5) ** 2 + (s[3] - v.z - 0.5) ** 2 < 12.96; };
  // (where they stand is asked first: most people are nowhere near the fire, and that is the quickest thing to rule out)
  // (one stopped on their way past for a word, standing in the ring a moment, is not one of those sitting there: see talkStep)
  const stood = (q) => { const t = q.task, st = t && t.steps[t.i]; return !!st && st[0] === 'do' && st[3] === 1; };
  const seatedHere = (q, v, fx, fz) => { const dx = q.x - fx, dz = q.z - fz; return dx * dx + dz * dz < 12.96 && !q.leg && SEATED.has(q.act) && !q.gone && !q.in && !q.io && !q.asleep && q.village === v.id && q.age >= WALKS && fireSpot(q) && !(q.act === 'talk' && stood(q)); };
  function seatedAt(v, but = null) {
    const fx = v.x + 0.5, fz = v.z + 0.5, out = [];
    for (const q of S.people) if (q !== but && seatedHere(q, v, fx, fz)) out.push(q);
    return out;
  }
  // (how many, when only the number is wanted)
  function seatedN(v, but = null) { const fx = v.x + 0.5, fz = v.z + 0.5; let n = 0; for (const q of S.people) if (q !== but && seatedHere(q, v, fx, fz)) n++; return n; }
  const listed = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
  // How somebody names another in their lines: a child calls their own mother and father "Mother" and "Father" in every
  // line that names them (at play, by the fire, at the door, in talk, at a tale or a lesson), the same word each time, so
  // a watcher reading one line after another can tell it is the same person; anyone else by name.
  const callName = (p, q) => (p.age < ADULT && q.id === p.mother ? 'Mother' : p.age < ADULT && q.id === p.father ? 'Father' : q.name);
  C.callName = callName;
  // "Sitting by the fire with Asa and Ivo." / "... with Asa, Ivo and three others." / "Sitting by the fire." (alone), and
  // "at the hearth" while the fire is out. Those named first are the ones this person cares for most.
  // (one sat further out than the circle, at the end of a bench, is near it, and names nobody: from there they are not of the circle)
  // (ring: when fireLines asks, what changed at that fire since it last asked, so that each one's first three are carried
  // over from last time with only those who sat down weighed against them; see rankAt)
  function companyLine(p, v, seated, verb = 'Sitting', ring = null) {
    const at = p.leg || p.io ? pos(p, [0, 0, -1]) : null, ax = at ? at[0] : p.x, az = at ? at[1] : p.z; if ((ax - v.x - 0.5) ** 2 + (az - v.z - 0.5) ** 2 >= 12.96) return `${verb} ${v.fuel > 0 ? 'near the fire' : 'near the hearth'}.`;
    const where = v.fuel > 0 ? 'by the fire' : 'at the hearth';
    const R = ring ? rankAt(p, v, seated, ring) : rank(p, seated), n = R[0], q1 = R[1], q2 = R[2], q3 = R[3];
    if (!n) return `${verb} ${where}.`;
    const n1 = callName(p, q1), n2 = q2 && callName(p, q2);
    if (n === 1) return `${verb} ${where} with ${n1}.`;
    if (n === 2) return `${verb} ${where} with ${n1} and ${n2}.`;
    return n === 3 ? `${verb} ${where} with ${n1}, ${n2} and ${callName(p, q3)}.` : `${verb} ${where} with ${n1}, ${n2} and ${num(n - 2)} others.`;
  }
  // (the first named: liked most, then the lower number; with more than three only the first two are named. The first
  // three are found in one look along those seated. [how many others, the first, second and third])
  function rank(p, seated) {
    const rel = p.rel; let n = 0, q1 = null, q2 = null, q3 = null, a1 = 0, a2 = 0, a3 = 0;
    for (const q of seated) {
      if (q === p) continue; n++; const r = rel[q.id], a = r ? r.a ?? 0 : 0;
      if (!q1 || a > a1 || (a === a1 && q.id < q1.id)) { q3 = q2; a3 = a2; q2 = q1; a2 = a1; q1 = q; a1 = a; }
      else if (!q2 || a > a2 || (a === a2 && q.id < q2.id)) { q3 = q2; a3 = a2; q2 = q; a2 = a; }
      else if (!q3 || a > a3 || (a === a3 && q.id < q3.id)) { q3 = q; a3 = a; }
    }
    return [n, q1, q2, q3];
  }
  // (build 45) The same first three, worked out again for everybody at a fire each time one sits down or gets up, cost the
  // square of those sitting there. They are carried over instead from the last time this fire's lines were worked out, if
  // this person's liking for anyone has not changed since (relRev) and none of their three has got up: then only those
  // who sat down since are weighed against the three, by the same order (liked most, then the lower number). Otherwise
  // they are found afresh. Kept outside the world, by person: a world loaded or forked finds them afresh, the same.
  const ranks = new WeakMap();
  function rankAt(p, v, seated, ring) {
    const rv = relRev.get(p) || 0, c = ranks.get(p); let R = null;
    if (c && c[0] === v.id && c[1] === ring.was && c[2] === rv && !(ring.gone.has(c[4]) || ring.gone.has(c[5]) || ring.gone.has(c[6]))) {
      const rel = p.rel; let n = c[3], q1 = c[4], q2 = c[5], q3 = c[6], a1 = q1 ? rel[q1.id]?.a ?? 0 : 0, a2 = q2 ? rel[q2.id]?.a ?? 0 : 0, a3 = q3 ? rel[q3.id]?.a ?? 0 : 0;
      for (const q of ring.gone) if (q !== p) n--;                        // (themselves never counted among the others)
      for (const q of ring.came) {
        if (q === p) continue; n++; const r = rel[q.id], a = r ? r.a ?? 0 : 0;
        if (!q1 || a > a1 || (a === a1 && q.id < q1.id)) { q3 = q2; a3 = a2; q2 = q1; a2 = a1; q1 = q; a1 = a; }
        else if (!q2 || a > a2 || (a === a2 && q.id < q2.id)) { q3 = q2; a3 = a2; q2 = q; a2 = a; }
        else if (!q3 || a > a3 || (a === a3 && q.id < q3.id)) { q3 = q; a3 = a; }
      }
      R = [n, q1, q2, q3];
    } else R = rank(p, seated);
    ranks.set(p, [v.id, ring.now, rv, R[0], R[1], R[2], R[3]]);
    return R;
  }
  const rings = new Map();                                                 // (village id -> [turn, the set seated]: see fireLines)
  const SETOUT = /^(?:Going to sit (?:by the fire|at the hearth)\.|(?:Nothing pressing\. )?Going to sit (?:by the fire|at the hearth) a while\.|(?:Nothing pressing\. )?Going over to sit with \S+ (?:by the fire|at the hearth)\.)$/, SITTING = /^(Sitting|Eating) (?:by the fire|at the hearth|near the fire|near the hearth)(?: with .+)?\.$/, BEDDED = /^No roof of my own\. Sleeping by (?:the fire|the cold hearth)\.$/;
  const GATHER = /^(\S+ is teaching|Going to tell .+?) (?:by the fire|at the hearth)([.:].*)$/;      // (on the way to a lesson or a telling)
  const PLAYON = /^Going over by the (?:fire|hearth) to play on\.$/;
  const DOORNEAR = /^Sitting at .+ door.*, near the (?:fire|hearth)\.$/;      // (a door seat near the fire: see nearFire)
  const bedLine = (v) => (v.fuel > 0 ? 'No roof of my own. Sleeping by the fire.' : 'No roof of my own. Sleeping by the cold hearth.');
  // (worked out only when who is seated, or whether it burns, has changed since last time: v.linesFor, kept with the world
  // so that a saved world goes on saying the same)
  function fireLines(v) {
    // (who is seated first: when that and whether it burns are as they were, nothing here has changed. Then one look along
    // everybody for those whose line says where the fire is, as every line below does)
    const seated = [], lit = v.fuel > 0, fx = v.x + 0.5, fz = v.z + 0.5; let m, key = lit ? 'lit' : 'out';
    for (const q of S.people) if (seatedHere(q, v, fx, fz)) { seated.push(q); key += ',' + q.id; }
    if (v.linesFor === key) return;
    // (with the fire as it was when last worked out, burning or out, only a line within 6 m of it can have changed: one
    // seated there, or sitting near it. Further off, a line says where the fire is as it did, by the fire or at the hearth)
    const flip = !v.linesFor || v.linesFor.slice(0, 3) !== key.slice(0, 3); v.linesFor = key;
    // (who sat down and who got up since this fire's lines were last worked out: see rankAt)
    const last = rings.get(v.id), set = new Set(seated), was = last ? last[0] : 0, gone = new Set(), came = [];
    if (last) { for (const q of last[1]) if (!set.has(q)) gone.add(q); for (const q of seated) if (!last[1].has(q)) came.push(q); }
    const ring = { was: last ? was : -1, now: was + 1, gone, came }; rings.set(v.id, [was + 1, set]);
    for (const q of S.people) {
      if (!flip && (q.x - fx) ** 2 + (q.z - fz) ** 2 >= 36) continue;
      const s = q.say; if (!s || q.village !== v.id || q.gone || (s.indexOf(' the fire') < 0 && s.indexOf(' hearth') < 0)) continue;
      if (SETOUT.test(s)) {
        if (seated.includes(q)) { q.say = companyLine(q, v, seated, 'Sitting', ring); if (q.say.includes(' with ')) noteCompany(q, q.say); }        // sat down: who is here
        else { const t = lit ? s.replace('at the hearth', 'by the fire') : s.replace('by the fire', 'at the hearth'); if (t !== s) q.say = t; }
      } else if ((m = SITTING.exec(s))) { if (!q.leg && !q.in && (q.x - fx) ** 2 + (q.z - fz) ** 2 < 36) { const t = companyLine(q, v, seated, m[1], ring); if (t !== s) q.say = t; } }
      else if (BEDDED.test(s)) { const t = bedLine(v); if (t !== s) q.say = t; }
      else if ((m = GATHER.exec(s))) { const t = `${m[1]} ${lit ? 'by the fire' : 'at the hearth'}${m[2]}`; if (t !== s) q.say = t; }
      else if (PLAYON.test(s)) { const t = lit ? s.replace('by the hearth', 'by the fire') : s.replace('by the fire', 'by the hearth'); if (t !== s) q.say = t; }      // (a game moving over by the fire)
      else if (DOORNEAR.test(s)) { const t = lit ? s.replace(/near the hearth\.$/, 'near the fire.') : s.replace(/near the fire\.$/, 'near the hearth.'); if (t !== s) q.say = t; }
    }
  }
  // Villages whose fireside lines want working out again, at the end of the moment being run (see stepMs).
  const stirred = new Set();
  function stir(p) {
    if (p.in || p.age < WALKS) return; const v = village(p.village); if (!v || stirred.has(v)) return;
    let x = p.x, z = p.z; const g = p.leg; if (g) { const f = clamp((S.ms - g[2]) / (g[5] - g[2])); x = g[0] + (g[3] - g[0]) * f; z = g[1] + (g[4] - g[1]) * f; }
    if ((x - v.x - 0.5) ** 2 + (z - v.z - 0.5) ** 2 < 30) stirred.add(v);
  }
  const stirFire = (v) => { if (v) stirred.add(v); };
  // (and the doors where somebody sat down or got up: see doorLines)
  const doorsStirred = new Set();
  // (and calls whose host's plan ended this moment, whether the host stays or goes being known only once their next plan
  // is made: see unvisit; and games somebody left, whose players' lines are worked out once that one has a line of their
  // own again: see unplay)
  const partings = [], gamesStirred = new Set(), leftGame = new Set();      // (leftGame: who left a game this moment; see FX.playing)
  const waiting = new Map();                                               // (who waits at whose door: see watchFor)
  const unsettled = () => stirred.size || doorsStirred.size || partings.length || gamesStirred.size;
  function settleLines() {
    if (partings.length) settlePartings();
    // (one whose game is over this instant too is about to think again: nothing to think first, though what they say is put
    // right, not left naming one who has gone; build 45. Every game stirred has its
    // lines worked out before any of them is thought, so that one gone over from one game to another is not thought to
    // play without a child whose line, in the game they left, is yet to be worked out and still names them; build 45)
    if (gamesStirred.size) {
      const re = []; for (const g of gamesStirred) { const game = gameOf(g); for (const q of game) if (q.task.here) { const was = q.say, s = playLine(q, game); if (s !== was) { q.say = s; if (playLeft(q) > 0) re.push(q, was, s); } } }
      gamesStirred.clear(); leftGame.clear(); for (let i = 0; i < re.length; i += 3) if (bare(re[i + 2]) !== bare(re[i + 1])) notePlay(re[i], re[i + 2]);
    }
    for (const v of stirred) fireLines(v); stirred.clear(); if (doorsStirred.size) { for (const k of doorsStirred) doorLines(k); doorsStirred.clear(); }
  }
  // The fire has gone out: whoever was warming at it, or on the way to, finds so and thinks again (a line tied to a state
  // ends with it); the lines that say "by the fire" are worked out again at the end of the moment.
  C.fireOut = (v) => {
    stirFire(v);
    for (const q of S.people.slice()) { const t = q.task; if (q.gone || q.village !== v.id || q.in || q.asleep || !t || t.k !== 'warm' || t.steps.some((x) => x[0] === 'in')) continue; note(q, 'The fire has gone out.'); drop(q); }
  };
  Object.assign(C, { seatedAt, seatedHere, companyLine, fireLines, stirFire });

  // --- plans ---------------------------------------------------------------------------------------
  // "What they chose": the first row is what they are doing. A plan made while somebody weighs their own choices is
  // written up by decide(); a plan set going by anything else (a tale begun, a lesson, wolves, a falling star, the
  // festival, a sulk) writes one row naming what set it going, in the words they said.
  let deciding = null, made = null;
  const SETBY = { shelter: 'go in out of the storm', away: 'leave the valley', listen: 'go and listen', flee: 'run for shelter', fight: 'face the wolf', star: 'go and see what fell', trade: 'go visiting', found: 'go and settle', sulk: 'go off alone', settle: 'go and settle', play: 'play', feast: 'join in', tended: 'be seen to' };
  const setBy = (k, say) => [[SETBY[k] || k, 0, say ? past(say.replace(/\.$/, '')) : '']];
  // A game, a visit: something done with others is left whenever the plan it was part of ends, however it ends (a new
  // plan, a failed step, a drop, death, or simply its last step), and those still in it have their lines worked out again.
  // A carer setting off on something new may no longer be beside a child at play, so that child's line is looked at too.
  let taskNext = null;                                                     // ([id, fields] for the plan about to be made: a game, a visit)
  const leave = (p) => { const t = p.task; if (!t) return; if (t.k === 'play' && t.game) unplay(p); if (t.with || t.host) unvisit(p); if (t.talk) untalk(p); if (t.holds) release(p, broke(p)); if (t.held) letGo(p); if (t.tender) tenderLooks(p); stirDoor(p); };
  // Somebody kept by another's plan (a pupil at a lesson, a listener at a tale, a patient being seen to: task.held, the
  // one keeping them) is let go when that plan ends, however it ends, with the line it ended on: "Uston taught us The
  // Salt Road.", or "Uston stopped teaching." when he was called away first. And when the one kept goes first, the one
  // keeping them is told: a healer does not go on tending empty ground (see FX.tendee).
  const hold = (p, q) => { q.task.held = p.id; p.task.holds = 1; };
  // the rest of a plan cut short: a moment more at what they are doing (or the walk under way finished), then think again
  function cutShort(q, k = 3 + (q.id % 6)) {
    const t = q.task; if (!t) return; const st = t.steps[t.i];
    if (st && st[0] === 'do' && t.t1 > S.ms + k * 1000) { t.steps.splice(t.i, t.steps.length, ['do', k, st[2]]); t.t0 = S.ms; t.t1 = S.ms + k * 1000; wake(q, 0, t.t1); }
    else t.steps.splice(t.i + 1);
  }
  function release(p, said, short = true) {
    if (p.task) p.task.holds = 0; const kept = []; for (const q of S.people) if (!q.gone && q.task && q.task.held === p.id) kept.push(q);
    for (const q of kept) { q.task.held = 0; if (q.asleep) continue; const s = said ? said(q) : ''; if (s) { note(q, s); q.say = s; } if (short) cutShort(q); }      // (one seen to in their sleep sleeps on, none the wiser)
  }
  // (what those kept are told when the one keeping them is called away before the end)
  const broke = (p) => {
    const k = p.task.k;
    if (k === 'tell') { const v = village(p.village), tg = v && v.telling; if (tg && tg.by === p.id && tg.until > S.t) tg.until = S.t; return () => `${p.name} broke off the tale.`; }
    if (k === 'teach') return () => `${p.name} stopped teaching.`;
    // (a healer called away: whether they have gone is known only once their next plan is made, at the end of the moment:
    // "Noda went off." or "Noda went in." if they go, "Noda stopped seeing to me." if they stay where they are; see settlePartings)
    return (q) => { partings.push([q, q.task, p, 1]); return ''; };
  };
  function letGo(q) {
    const h = C.living(q.task.held), t = h && h.task; q.task.held = 0; if (!t || !t.holds || t.k !== 'heal') return;
    const st = t.steps[t.i]; if (st && st[0] === 'do' && st[2] === 'tend' && t.t1 > S.ms) { t.t1 = S.ms; wake(h, 0, S.ms); }      // (the patient got up and went: the healer looks up)
  }
  // One seen to while at something they would not break off (putting out a fire, telling a tale) has finished it, and may
  // now walk off: whoever is still tending them looks up and sees where they are, and begins again from there (FX.tendee),
  // since what was begun was not finished. A healer does not go on tending empty ground.
  function tenderLooks(q) {
    const h = C.living(q.task.tender), t = h && h.task; q.task.tender = 0; if (!t || t.k !== 'heal') return;
    const st = t.steps[t.i], nx = t.steps[t.i + 1]; if (!st || st[0] !== 'do' || st[2] !== 'tend' || !(t.t1 > S.ms) || !nx || nx[0] !== 'fx' || nx[1] !== 'heal' || nx[2] !== q.id) return;
    t.steps.splice(t.i + 1, 1, ['fx', 'tendee', q.id]); t.t1 = S.ms; wake(h, 0, S.ms);
  }
  // (the fireside lines are worked out again only when this plan seats them at the fire or gets them up from it: see satAt)
  let planWhy = null;                                                        // (build 41: the reason a plan made outside decide is given, when it is not its line)
  C.planWhy = (w) => { planWhy = w; };                                       // (build 43: the same, for a plan made in town.js)
  function plan(p, k, steps, say = '', stay = false) {
    const was = satAt(p), v0 = p.village;
    const up = p.asleep; leave(p); settle(p); halt(p); p.asleep = false;
    if (p.io) { p.in = p.io[1] > 0 ? p.io[0] : 0; p.io = null; }
    if (up) wokeIn(p);
    if (p.far && !p.lost && !steps.some((x) => x[0] === 'far')) steps = [['far', p.far[1], p.far[2]], ['fx', 'farin', p.far[0]], ...steps];      // (build 60: out past the rim, any other plan begins with the walk back in)
    p.task = shapeTask({ k, steps: p.in && !stay ? [['out'], ...steps] : steps, i: 0, path: null, pi: 0, t0: 0, t1: 0 }); p.say = say; if (say) note(p, say); p.act = 'idle';
    if (deciding === p) { if (!made) made = p.task; } else setWhy(p, planWhy || setBy(k, say));
    planWhy = null;
    if (spotNext && spotNext[0] === p.id && spotNext[3] === S.ms) { p.task.spot = [spotNext[1], spotNext[2], spotNext[4], spotNext[5]]; holding(p); } spotNext = null;      // the place is held for as long as the plan lasts
    if (apartNext && apartNext[0] === p.id && apartNext[1] === S.ms) p.task.apart = apartNext[2]; apartNext = null;
    if (taskNext && taskNext[0] === p.id) Object.assign(p.task, taskNext[1]); taskNext = null;
    advance(p); sat(p, was, v0); if (p.age >= ADULT) playBy(p);
  }
  // Something in the plan could not be done. Stand a moment, then think again. What they said they would do gives way
  // to what they found ("The jar is dry."), or to nothing.
  function fail(p) {
    const was = satAt(p); leave(p); const last = p.mind[p.mind.length - 1], said = last && last[0] === S.ms && last[1] !== p.say;
    p.failed = true; p.task = shapeTask({ k: 'idle', steps: [['do', 12 + (p.id % 9), 'idle']], i: 0, path: null, pi: 0, t0: 0, t1: 0 }); p.act = 'idle'; p.say = said ? last[1] : ''; sat(p, was, p.village); if (p.age >= ADULT) playBy(p);
    if (deciding !== p) setWhy(p, [['stand a moment and think again', 0, said ? past(last[1].replace(/\.$/, '')) : 'what I set out to do could not be done']]);
  }
  // (build 58) the work itself: the labour of a plan's own steps, which a task hastened and a village blessed go through
  // faster. Never a wait, a rest, a talk, a meal or a prayer, the fishing (the fish bite when they bite), a hunt, a sick
  // one's tending, a watch kept, a telling, a look about. What the work takes and gives (its fx steps) is never changed.
  const WORK = C.WORK = new Set(['lift', 'dig', 'pick', 'hammer', 'carve', 'reap', 'raise', 'limb', 'cook', 'buck', 'weave', 'thresh', 'sow', 'mine', 'chop', 'bind', 'daub', 'thatch', 'strip', 'split', 'nail', 'haul', 'heave']);      // (daub and thatch: a building's walls and roof; strip, split, nail: build 57's roofing)
  const BLESS_K = C.BLESS_K = 1.15;                                         // (a blessed village's work goes 15% faster: a step takes its time / 1.15)
  const blessedNow = (p) => { const v = village(p.village); return !!v && !!v.bless && S.ms < v.bless.until; };
  C.blessedNow = blessedNow;
  function advance(p) {
    for (let guard = 0; guard < 200; guard++) {
      if (p.gone) return;
      const task = p.task; if (!task) return decide(p);
      const st = task.steps[task.i];
      if (!st) { leave(p); p.task = null; p.act = 'idle'; return decide(p); }
      const kind = st[0];
      if (kind === 'go') {
        if (!task.path) { if (p.in) { task.steps.splice(task.i, 0, ['out']); continue; } task.path = T.path(p.x, p.z, st[1], st[2]); task.pi = 0; if (p.age >= ADULT) playBy(p); goneOff(p, st); }      // (a carer setting off within a plan, too; and whoever was coming over to them sees them go)
        if (task.pi >= task.path.length) { task.path = null; task.i++; if (waiting.size) watchFor(p); continue; }      // (got where they were going: one who saw them coming looks again)
        const x = task.path[task.pi], z = task.path[task.pi + 1]; task.pi += 2;
        if (startLeg(p, x, z, st[3])) return; continue;
      }
      if (kind === 'do') {
        if (task.t1) { if (S.ms >= task.t1) { task.t0 = task.t1 = 0; task.i++; continue; } wake(p, 0, task.t1); return; }
        task.t0 = S.ms; task.t1 = S.ms + Math.max(1, Math.round(st[1] * 1000 / (WORK.has(st[2]) && blessedNow(p) ? BLESS_K : 1)));      // (build 58: a blessed village's work)
        { const nx = task.steps[task.i + 1]; if (nx && nx[0] === 'fx' && nx[1] === 'call' && nx[6] && rewait(p, task, nx)) { task.t0 = task.t1 = 0; task.i++; continue; } }      // (a wait at a friend's door, taken up again: see rewait)
        p.act = st[2] || 'work'; if (st[4] || p.gest) p.gest = st[4] || undefined;      // (build 72: the gesture a turn of talk is made with, for the page: fireside.js)
        wake(p, 0, task.t1); if (carers.has(p.id)) playBy(p); return;      // (a carer settling beside a little one at play: "by Mother" now)
      }
      // (build 60) a straight walk over land the valley's paths do not reach: out past the rim
      if (kind === 'far') { task.i++; if (startLeg(p, st[1], st[2], st[3])) return; continue; }
      if (kind === 'face') { p.heading = Math.atan2(st[1] - p.x, st[2] - p.z); task.i++; continue; }
      if (kind === 'in') {
        const b = building(st[1]);
        if (task.t1) { p.io = null; task.t0 = task.t1 = 0; task.i++; if (b) { p.in = b.id; p.x = b.x + b.w / 2; p.z = b.z + b.d / 2; seenHome(p); sawIn(p, b); } continue; }
        if (!b || b.prog < 1) { fail(p); continue; }
        p.io = [b.id, 1, S.ms, S.ms + 2200]; p.act = 'walk'; p.heading = Math.PI; task.t0 = S.ms; task.t1 = S.ms + 2200; wake(p, 0, task.t1); if (p.age >= ADULT) playBy(p); return;
      }
      if (kind === 'out') {
        if (task.t1) { p.io = null; task.t0 = task.t1 = 0; task.i++; if (waiting.size) watchFor(p); continue; }
        const b = p.in && building(p.in); if (b) sawIn(p, b); p.in = 0; if (!b) { task.i++; continue; }      // (who was asleep in there, as they go out: see sawIn)
        const d = door(b); p.x = d[0]; p.z = d[1]; p.heading = 0; p.io = [b.id, -1, S.ms, S.ms + 2200]; p.act = 'walk'; task.t0 = S.ms; task.t1 = S.ms + 2200; wake(p, 0, task.t1); return;
      }
      if (kind === 'sleep') {
        settle(p);
        // (asleep: the line that took them to bed has done its work; one with no roof says where they lie, as before)
        if (!p.asleep) { p.asleep = true; p.act = 'sleep'; if (!BEDDED.test(p.say || '')) p.say = task.abed && p.sick ? (p.in ? C.abedLine(p) : !p.home && village(p.village) ? bedLine(village(p.village)) : 'Asleep.') : 'Asleep.'; if (p.age >= ADULT) playBy(p); }      // (back to sleep after a drink brought or fetched: the line they lay down with)
        else if (rouse(p)) { p.asleep = false; p.act = 'idle'; task.i++; wokeIn(p); if (!p.in && waiting.size) watchFor(p); continue; }
        wake(p, 0, S.ms + 1800000); return;
      }
      const fx = C.FX[st[1]], n = st.length, ok = n === 2 ? fx(p) : n === 3 ? fx(p, st[2]) : n === 4 ? fx(p, st[2], st[3]) : fx(p, ...st.slice(2));      // 'fx' (no copy made of the step for the commonest)
      if (p.task !== task || p.gone) return;
      if (ok === false) { fail(p); continue; }
      task.i++;
    }
    fail(p); advance(p);
  }
  // Time to get up? Checked every half hour of sleep.
  // Sick and parched (PARCHED), with nobody on the way with water, and somewhere to drink that they know of: one lying abed
  // gets up once for it (see decide), drinks, and lies down again. Whom rouse got up so is kept only until they choose,
  // which they do at once, the moment the sleep that woke them ends (it is the last step of a plan to lie abed).
  // PARCHED: twice the 0.06 at which one well wakes to drink (below): fever and the flux take water faster and leave
  // them slow on their feet, so they get up with an hour's sleep of thirst (0.06 an hour) still in hand.
  const PARCHED = 0.12;
  // (asleep, as rouse asks it, from what they last saw of the jar and whether there is water to go to at all: no look
  // taken and no place by the water held in their sleep; awake, as decide asks it, from a look and the place itself)
  const parched = (p, v) => p.need.thirst < PARCHED && !!p.sick && !!v && !C.waterComing(p) && (p.asleep ? (p.seen?.water || 0) > 0 || C.waterKnown(v) : look(p, v).water > 0 || !!C.waterFor(p, v));
  let upParched = 0;
  function rouse(p) {
    const c = sun(), n = p.need, v = village(p.village), early = c.up - 0.2 + (1 - p.g.dil) * 1.3, day = c.h > early && c.h < Math.max(c.down + 1.5, 20.5);
    if (n.rest > 0.93 && day) return true;
    if (n.rest > 0.5 && c.h > early && c.h < early + 4) return true;
    if (n.rest > 0.45 && day && c.h > 10) return true;                    // a nap, not a night
    if (p.task && p.task.abed && parched(p, v)) { upParched = p.id; return true; }      // (lying sick and parched, with nobody bringing water: up to fetch it, however tired)
    if ((n.thirst < 0.06 || (n.food < 0.05 && v && C.foodOf(v) > 1)) && n.rest > 0.3) return true;
    if (!p.in && n.warm < 0.12 && v && (v.fuel > 0 || home(p))) return true;
    return false;
  }
  // Stop whatever it is and think again, now.
  function drop(p) { const was = satAt(p), v0 = p.village, up = p.asleep; leave(p); settle(p); halt(p); p.asleep = false; if (p.io) { p.in = p.io[1] > 0 ? p.io[0] : 0; p.io = null; } if (up) wokeIn(p); p.task = null; p.act = 'idle'; decide(p); sat(p, was, v0); }
  // (the fireside lines want working out again only when somebody sits down there or gets up: a plan begun or ended
  // there says so itself, and so does a moment that finds them seated who were not, or the other way about)
  function satAt(p) { if (p.leg || !SEATED.has(p.act) || p.gone || p.in || p.io || p.asleep || p.age < WALKS) return false; const v = village(p.village); return !!v && (p.x - v.x - 0.5) ** 2 + (p.z - v.z - 0.5) ** 2 < 12.96 && fireSpot(p); }      // (the walking and the busy ruled out first: most are)
  // (after something that may have seated somebody or got them up: if it did, the lines at that fire want working out again)
  function sat(p, was, v0) { if (satAt(p) !== was || p.village !== v0) { stirFire(village(v0)); if (p.village !== v0) stirFire(village(p.village)); } }
  function wakePerson(p) {
    const was = satAt(p);
    if (p.leg) { const g = p.leg; p.x = g[3]; p.z = g[4]; tread(g[0], g[1], g[3], g[4]); p.leg = null; C.passing(p); if (p.gone || p.wake) { if (satAt(p) !== was) stirFire(village(p.village)); return; } }
    advance(p); if (satAt(p) !== was) stirFire(village(p.village));
  }
  Object.assign(C, { plan, drop, fail, hold, release, cutShort, pos: (o) => pos(o, [0, 0, -1]) });

  // What somebody believes is in the store is what they last saw there, or were last told (and by whom: seen.by).
  function look(p, v, sure = false) { if (sure || (Math.abs(p.x - v.sx) < 7 && Math.abs(p.z - v.sz) < 7)) { const st = v.stock; p.seen = { t: S.t, food: Math.floor(C.foodOf(v)), stew: Math.floor(st.stew), water: Math.floor(st.water), wood: Math.floor(st.wood), grain: Math.floor(st.grain), by: p.id }; } return p.seen || (p.seen = { t: -1e9, food: 1, stew: 0, water: 0, wood: 1, grain: 0 }); }
  C.look = look;

  // An event by its number (they are kept in the order they happened), and whose death a grief is for.
  const eventById = (id) => { const E = S.events; let lo = 0, hi = E.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1, x = E[m].id; if (x === id) return E[m]; if (x < id) lo = m + 1; else hi = m - 1; } return null; };
  const mourned = (ev) => { const e = ev ? eventById(ev) : null; return e && e.type === 'death' && e.who.length ? e.who[0] : 0; };
  C.eventById = eventById;

  // --- deciding: every choice is one person weighing what they know, feel and care about -----
  const ONLY = 'nothing else I can do now';                               // (said of sitting down when a need presses and nothing for it could be done)
  // Hurt or sick enough to want seeing to (the same mark the healer's job is posted at): something presses, though not a need.
  const hurt = (p) => (!!p.sick && p.sick.sev > 0.3) || p.wounds.some((w) => w.sev > 0.35);
  // (something now presses, or they are hurt: a line that said nothing did says so no longer)
  function unpressed(p) { const s = p.say; if (!s) return; if (s.startsWith('Nothing pressing. ')) p.say = s.slice(18); else if (s.startsWith('Warm sun and nothing pressing. ')) p.say = 'Warm sun. ' + s.slice(31); }
  // (one already in the very place a plan sends them to sits on there: no "Going to sit ..." thought, since they are not
  // going anywhere; the arrival step says where they are and who with, as at any arrival)
  const sitOn = (p, s, say) => (!p.leg && !p.in && !p.io && Math.abs(s[0] - p.x) < 0.05 && Math.abs(s[1] - p.z) < 0.05 ? '' : say);
  // Why sit at my own door: who is at it, if I can see it (or am inside, and hear them); or that it is quiet there. Those
  // at it are those settled there this instant: holding a place at that door, or holding no place at all and standing
  // within 3 m of it (and not in the ring round the fire), at something done in place, awake and out of doors. One who holds
  // a place of another kind close by, a seat at the fire a stride from a tent's door, say, is sitting there, not at my
  // door: their own line says so, and the line I will have at my door will not name them either (see doorLine). With the
  // door out of sight nothing is claimed about it.
  function doorWhy(p, hm) {
    const d = door(hm), k = `door:${hm.id}`, v = village(p.village);
    if (p.in ? p.in !== hm.id : p.io || gapTo(p, d) > sight()) return 'to sit a while at my own door';
    const o = [];
    for (const c of S.people) {
      const t = c.task, s = t && t.spot; if (s ? s[0] !== k : Math.abs(c.x - d[0]) >= 3 || Math.abs(c.z - d[1]) >= 3) continue;      // (the quickest ruled out first: a place held elsewhere, or none and not near)
      if (c === p || c.gone || c.asleep || c.in || c.io || c.leg || c.age < WALKS || !atDo(c)) continue;
      if (s ? !atRing(c) : gapTo(c, d) < 3 && (!v || offFire(v, c.x, c.z))) o.push(c);      // (one at a place of this door inside the ring round the fire is at the fire: see atRing)
    }
    // (nobody at the door, but a door close by the fire with people sitting round it, a stride or two from it: "quiet" would
    // mislead whoever sees them there, so nothing is claimed of the door, as when it is out of sight)
    if (!o.length) {
      let by = false; if (v && (d[0] - v.x - 0.5) ** 2 + (d[1] - v.z - 0.5) ** 2 < 43.56) { const fx = v.x + 0.5, fz = v.z + 0.5; for (const c of S.people) if (c !== p && seatedHere(c, v, fx, fz) && gapTo(c, d) < 3) { by = true; break; } }
      return by ? 'to sit a while at my own door' : 'it is quiet at my own door';
    }
    o.sort((a, b) => (p.rel[b.id]?.a ?? 0) - (p.rel[a.id]?.a ?? 0) || a.id - b.id);
    return `${names3(o, p)} ${o.length > 1 ? 'are' : 'is'} at my door`;
  }
  // The hour the fire goes out: its fuel burns down by one on each hour (C.hourly), so a fire with fuel f is out on the f-th
  // hour from now (a part of one counting whole), whatever minute of the hour it is; a cold fire, now. A log put on within
  // this hour adds six hours to it, a cold fire's first log six from this hour. (Read from the fire and the clock.)
  const burnsTo = (v) => Math.floor(S.t + 1e-9) + (v.fuel > 0 ? Math.ceil(v.fuel - 1e-9) : 0);
  C.burnsTo = burnsTo;
  // Whether a gathering's fire wants feeding now: from an hour before it begins until it ends, the village has a hearth
  // and wood in the store, and the fire, with the logs already on their way to it, will be out by the time the gathering
  // ends (burnsTo): fed so that it outlasts it, and the evening after it is not left to a dying fire. One goes (two in a
  // village of thirty or more), and a second only while the log on its way will not see the gathering out; p aside. Read
  // from the fire, the store, the clock and the plans: nothing drawn at random.
  function gatherFire(v, g, p) {
    if (!v.has.hearth || !(v.stock.wood >= 1) || S.t < g.at - 1 || S.t >= g.until) return false;
    const to = burnsTo(v); if (to > g.until) return false;
    let on = 0; for (const q of S.people) if (q !== p && q.village === v.id && !q.gone && q.task && q.task.k === 'stoke' && q.task.steps.some((st, i) => i >= q.task.i && st[0] === 'fx' && st[1] === 'stoke')) on++;
    return on < (v.pop >= 30 ? 2 : 1) && to + 6 * on <= g.until;
  }
  C.gatherFire = gatherFire;
  function decide(p) {
    const v = village(p.village);
    if (!v || p.age < WALKS) { if (p.age >= WALKS) { p.task = shapeTask({ k: 'idle', steps: [['do', 600, 'idle']], i: 0, path: null, pi: 0, t0: 0, t1: 0 }); setWhy(p, [['take it easy', 0, '']]); advance(p); } return; }
    settle(p);
    if ((p.far || (p.carry && FARRY[p.carry[0]])) && C.farDecide(p)) return;      // (build 60: out past the rim, or home with a load from there)
    if (p.away) return awayPlan(p, v);                                     // (build 41: a household the lightning drove away is leaving)
    if (S.ms - (v.jobsAt || 0) > 600000) C.postJobs(v);                   // what needs doing is looked at afresh every ten minutes
    const seen = look(p, v), n = p.need, c = sun(), h = c.h, dark = c.dark, late = h >= Math.max(c.down + 1.5, 20.5) || h < c.up - 0.4, opts = [];
    const add = (s, label, go, why = '') => { if (s > 0) opts.push({ s, label, go, why }); };
    const hm = home(p), storm = shelOn(p);                                  // (build 41: in out of the storm, until it passes)
    const toBed = (say) => (hm && p.in === hm.id ? plan(p, 'sleep', [['sleep']], say, true) : plan(p, 'sleep', hm ? [['go', ...door(hm)], ['in', hm.id], ['sleep']] : [['go', ...seat(p, v, 2.4)], ['sleep']], say));
    if (p.carry && p.carry[0] === 'body') {                                 // (the dead are not put down at the store: the burial goes on, unless a need will not wait)
      const id = p.carry[2], d = C.anyone(id), name = d ? d.name : 'the dead', press = n.thirst < 0.15 ? 'I must drink first' : n.food < 0.15 ? 'I must eat first' : n.warm < 0.2 ? 'I am too cold to go on' : '';
      if (press) add(2, 'put down what I am carrying', () => plan(p, 'haul', [['do', 4, 'lift'], ['fx', 'setDown']], `Setting ${name} down for now.`), press);
      else add(2, `bury ${name}`, () => { const steps = C.burial(p, v, id); if (!steps) return false; plan(p, 'bury', steps, `Taking ${name} to be buried.`); }, 'the dead cannot be left lying');
    }
    else if (p.carry && !storm) add(2, 'put down what I am carrying', () => plan(p, 'haul', [['go', v.sx, v.sz], ['fx', 'give']], 'Carrying this back to the store.'));
    const g = v.gather;
    // (the fire first: from an hour before a gathering until it ends, a fire that will not last to its end is fed before
    // anyone joins in, by one who can (two at most in a big village), with wood from the store; never by a child, the
    // sick, or one carrying the dead, nor by one with a need that will not wait (parched, starving, frozen) or a sick one
    // lying parched to bring water to. Not held back by the late hour, nor by the fire having a little in it: see gatherFire)
    if (storm) add(late ? 0.5 : 1.4, shelLabel(inRoof(p)), () => shelterPlan(p, v, false), shelWhy(p));
    if (g && !storm && p.age >= HELPS && !p.sick && !p.carry && n.thirst >= 0.15 && n.food >= 0.15 && n.warm >= 0.2 && gatherFire(v, g, p) && !(v.thirsty && C.waterDue(p, v))) {
      const before = S.t < g.at, out = !(v.fuel > 0), why = `the ${g.kind} is ${before ? 'about to begin' : 'on'} and the fire ${out ? 'is out' : 'will not last it'}`;
      add(1.75, `feed the fire for the ${g.kind}`, () => { if (!gatherFire(v, g, p)) return false; plan(p, 'stoke', [['go', ...C.yardAt(v, 0.8, 0.3)], ['do', 4, 'lift'], ['fx', 'take', 'wood', 1], ['go', ...seat(p, v, 1.2)], ['face', v.x + 0.5, v.z + 0.5], ['do', 40, 'tend'], ['fx', 'stoke']], `The ${g.kind} is ${before ? 'about to begin' : 'on'}, and the fire ${out ? 'is out' : 'will not last it'}. Seeing to it.`); }, why);
    }
    // (build 69, the second land) A feast or a festival in rain, snow or deep cold is kept under the settlement's great
    // roof, once it has one, while there is a place there (it seats 48): the reason and the line say so.
    const gin = g && (S.gen || 1) >= 2 && (g.kind === 'feast' || g.kind === 'festival') && !storm && S.t >= g.at && S.t < g.until ? C.indoors(v) : null;
    if (gin && (p.in === gin.b.id || !C.roofFull(gin.b, p))) add(1.6, `join the ${g.kind}`, () => { const inside = p.in === gin.b.id, act = [['do', between(S, 240, 600), 'cheer'], ['fx', 'feast']]; plan(p, 'feast', inside ? act : [['go', ...door(gin.b)], ['in', gin.b.id], ...act], `${g.say} In the ${gin.word}, ${gin.out}.`, inside); }, `all ${v.name} is gathering in the ${gin.word}, ${gin.out}`);
    else if (g && g.kind === 'market') C.marketOption(p, v, add, g);      // (build 71: a market is walked round, not danced at: moot.js)
    else if (g && !storm && S.t >= g.at && S.t < g.until) add(1.6, `join the ${g.kind}`, () => plan(p, 'feast', [['go', ...seat(p, v, 2.2 + (p.id % 3) * 0.7)], ['do', between(S, 240, 600), chance(S, 0.6) ? 'dance' : 'cheer'], ['fx', 'feast']], g.say), `all ${v.name} is gathering`);
    // (late is the small hours too: before dawn the day is not done, it has not begun; and one already at home is not going there)
    const bedSay = () => { const inside = p.in === hm.id; if (!late) return inside ? 'Worn out. Lying down.' : 'Worn out. Going to lie down.'; if (h < c.up - 0.4) return inside ? 'It is still dark. Sleeping till it is light.' : 'It is still dark. Going home to sleep till it is light.'; return inside ? 'The day is done. Time to sleep.' : 'The day is done. Going home to sleep.'; };
    // (sick: the worse, the more they lie abed; when the sickness weighs most it is what the choice says, naming the illness)
    const sickW = p.sick ? 0.35 + 1.6 * p.sick.sev : 0, restW = (1 - n.rest) * 1.05, abed = sickW > restW && sickW > (late ? 0.6 : 0), ill = abed ? ILL[p.sick.k] : null;
    const abedSay = () => (!hm ? bedLine(v) : p.in === hm.id ? C.abedLine(p) : `Sick with ${ill.name}. Going home to lie abed.`);
    const abedS = restW + (late ? 0.6 : 0) + sickW - (!late && n.rest > 0.3 ? 0.5 : 0);
    add(abedS, abed ? 'lie abed' : 'sleep', () => { if (abed) taskNext = [p.id, { abed: 1 }]; return toBed(abed ? abedSay() : hm ? bedSay() : bedLine(v)); }, abed ? `I am sick with ${ill.name}` : late ? 'it is night' : 'I am worn out');
    // (lying sick and parched, with nobody bringing water: up once to drink, at the jar if I believe it has water in it or
    // else at the water, and straight back to bed; never woken by thirst only to lie down again as thirsty)
    const rose = upParched === p.id; upParched = 0;
    if (rose && parched(p, v)) {
      const jar = seen.water > 0, w = jar ? null : C.waterFor(p, v);
      if (jar || w) add(Math.max(abedS, (1 - n.thirst) * 1.7) + 0.3, 'get up to fetch water', () => {
        const at = jar ? null : C.waterFor(p, v) || w, back = [['fx', 'say', hm ? 'Going back to bed.' : 'Going back to lie down.'], ...(hm ? [['go', ...door(hm)], ['in', hm.id], ['sleep']] : [['go', ...seat(p, v, 2.4)], ['sleep']])];
        if (abed) taskNext = [p.id, { abed: 1 }];
        return plan(p, 'drink', [...(jar ? [['go', ...C.yardAt(v, -0.9, 0.5)], ['face', ...C.yardAt(v, -0.9, -1)], ['do', 35, 'drink'], ['fx', 'drink', 1]] : [['go', at.x, at.z], ['face', at.fx, at.fz], ['do', 50, 'drink'], ['fx', 'drink', 0, Math.round(dist(p.x, p.z, at.x, at.z))]]), ...back], jar ? 'Parched. Getting up to drink from the jar.' : 'Parched, and the jar is empty. Getting up to drink at the water.');
      }, 'I am parched');
    }
    // thirst: the jar by the fire if I believe it has water in it, otherwise the nearest water I know
    if (n.thirst < 0.55) {
      const jar = seen.water > 0, w = jar ? null : C.waterFor(p, v);
      if (jar) add((1 - n.thirst) * 1.7, 'drink from the jar', () => plan(p, 'drink', [['go', ...C.yardAt(v, -0.9, 0.5)], ['face', ...C.yardAt(v, -0.9, -1)], ['do', 35, 'drink'], ['fx', 'drink', 1]], told(p, seen) ? `Thirsty. ${teller(seen)} said the jar had water in it ${ago(seen.t)}.` : `Thirsty. The jar had water in it ${ago(seen.t)}.`), 'I am thirsty');
      else if (w) add((1 - n.thirst) * 1.7, w.well ? 'drink at the well' : 'drink at the water', () => { const at = C.waterFor(p, v) || w; plan(p, 'drink', [['go', at.x, at.z], ['face', at.fx, at.fz], ['fx', 'company', 'drink', at.well ? 'well' : 'water'], ['do', 50, 'drink'], ['fx', 'drink', 0, Math.round(dist(p.x, p.z, at.x, at.z))]], at.well ? 'Thirsty. Going to the well.' : 'Thirsty, and the jar is empty. Walking down to the water.'); }, 'I am thirsty');
    }
    if (v.thirsty && p.age >= HELPS) C.waterOption(p, v, add);           // someone lying sick and thirsty whom I should bring water to
    // hunger: when the store is thin people put the meal off
    const thin = seen.food < v.pop * 12, eatAt = thin ? 0.4 : 0.6;
    if (n.food < eatAt) {
      if (seen.food > 0) add((1 - n.food) * 1.5 + (n.food < 0.2 ? 0.5 : 0), 'eat', () => plan(p, 'eat', [...(seen.stew > 0 ? [['go', ...seat(p, v, 1.25)], ['face', v.x + 0.5, v.z + 0.5], ['fx', 'ladle'], ['do', 20, 'lift']] : [['go', ...C.yardAt(v, ((p.id % 5) - 2) * 0.35, 0.2)], ['fx', 'serve', 'store']]), ['go', ...seat(p, v, 2 + (p.id % 4) * 0.45)], ['face', v.x + 0.5, v.z + 0.5], ['fx', 'company', 'eat'], ['do', between(S, 700, 1080), 'eat'], ['fx', 'ate']], thin ? `Hungry, and I have waited as long as I can. Going to the ${seen.stew > 0 ? 'pot' : 'store'}.` : never(seen) ? 'Hungry. I think there is food in the store.' : told(p, seen) ? `Hungry. ${teller(seen)} said there was food in the store ${ago(seen.t)}.` : `Hungry. There was food in the store ${ago(seen.t)}.`), thin ? 'I cannot put it off longer' : 'I am hungry');
      else if (p.age >= HELPS) { const j = C.selfFeed(p, v); if (j) add((1 - n.food) * 1.6, 'find food: the store is empty', j, `the store was empty ${looked(p, seen)}`); }
    }
    if (n.warm < 0.5) {
      const s = (0.62 - n.warm) * 2.2;
      if (storm) { /* (in out of the storm: warming is done indoors, where they are) */ }
      else if (v.fuel > 0) add(s, 'get warm by the fire', () => plan(p, 'warm', [['go', ...seat(p, v, 1.6)], ['face', v.x + 0.5, v.z + 0.5], ['fx', 'company', 'warm'], ['do', between(S, 1500, 2700), 'warm']], 'Cold to the bone. Going to the fire.'), 'I am cold');
      else if (hm) add(s, 'get warm indoors', () => plan(p, 'warm', p.in === hm.id ? [['fx', 'company', 'indoors'], ['do', 2400, 'sit']] : [['go', ...door(hm)], ['in', hm.id], ['fx', 'company', 'indoors'], ['do', 2400, 'sit']], p.in === hm.id ? 'Cold, and the fire is out. Staying in where it is warmer.' : 'Cold, and the fire is out. Going indoors.', p.in === hm.id), 'I am cold and the fire is out');
      else if (seen.wood > 0 && p.age >= HELPS) add(s, 'light the fire', () => plan(p, 'stoke', [['go', ...C.yardAt(v, 0.8, 0.3)], ['fx', 'take', 'wood', 1], ['go', ...seat(p, v, 1.2)], ['face', v.x + 0.5, v.z + 0.5], ['do', 40, 'tend'], ['fx', 'stoke']], 'Cold, and the fire is out. I will light it myself.'), 'I am cold and the fire is out');
    }
    if (storm) { /* (nothing out of doors, at play or at work, until the storm has passed) */ }
    else if (p.age < HELPS) C.playOption(p, v, add);                            // the little ones play by their carer, the bigger ones on the green: see play below
    else {
      const evening = h >= c.down - 0.5 && !late, workday = !dark && h < c.down - 0.5;
      // (in rain, snow or a storm nobody chooses to sit out of doors: not at the fire, nor at a door, nor by the water; one
      // who went in out of the wet does not come out again to sit in it. Warming at a fire when cold is another matter)
      if (S.weather.kind === 'clear') add((1 - n.social) * 0.7 + (evening ? 0.4 : 0) - (workday ? 0.25 : 0), 'sit with the others', () => { const s = seat(p, v); plan(p, 'social', [['go', ...s], ['face', v.x + 0.5, v.z + 0.5], ['fx', 'company', 'fire'], ['do', between(S, 500, 1300), 'sit'], ['fx', 'mingle'], ['do', between(S, 300, 900), 'sit']], sitOn(p, s, v.fuel > 0 ? 'Going to sit by the fire.' : 'Going to sit at the hearth.')); }, evening ? 'the work is done for the day' : lonely(p) ? 'I have hardly spoken to anyone' : n.social < 0.7 ? 'I could do with company' : 'there may be someone to talk to');
      C.tellOption(p, v, c, late, add);                                    // stand up and tell a tale, if there is one worth telling to those at the fire
      // (the grave of the one being grieved, if they lie here; if not, the graves, and the one grieved remembered there)
      const grief = p.th.find((t) => t[0] === 'grief'); if (grief && !dark && p.lastMourn !== calendar().day) {
        const who = mourned(grief[3]), mine = who ? S.graves.find((x) => x.who === who && x.v === p.village) : null, d = who ? C.anyone(who) : null;
        const gr = mine || best(S.graves.filter((x) => x.v === p.village), (x) => (p.rel[x.who]?.a ?? 0) + (kin(p, C.anyone(x.who) || {}) ? 1 : 0));
        if (gr) add(0.55, 'visit the grave', () => { p.lastMourn = calendar().day; plan(p, 'mourn', [['go', gr.x + 0.5, gr.z + 1.1], ['face', gr.x + 0.5, gr.z], ['fx', 'company', 'grave', mine ? who : 0], ['do', between(S, 420, 900), 'pray'], ['fx', 'mourn', d ? who : 0]], mine && d ? `Going to ${d.name}'s grave.` : 'Going to the graves.'); }, d ? `I miss ${d.name}` : 'I miss them');
      }
      if (p.age >= ADULT) C.projects(p, v, add, c);
      if (!late) {
        // (how many are at each job now: by kind, then by which one; no key strings made for each person each time)
        const on = new Map(); for (const q of S.people) if (q.village === v.id && q !== p && q.task && !q.gone) { const k = q.task.k, j = q.task.j || 0; let m = on.get(k); if (!m) on.set(k, (m = new Map())); m.set(j, (m.get(j) || 0) + 1); }
        for (const job of v.jobs) {
          if ((p.age < ADULT && !job.light) || (dark && !job.night) || (job.adult && p.age < ADULT)) continue;
          if (job.k === 'heal' && job.id === p.id) continue;
          if (job.k === 'share' && !C.shareFor(p, job)) continue;            // (build 65: a household's share is carried by one of its own: works.js)                 // (nobody weighs tending themselves as a job: the one in a bad way is them)
          const busy = on.get(job.k)?.get(job.key ?? job.id ?? 0) || 0; if (busy >= job.n) continue;
          // (the jobs are looked at every ten minutes, and a fire can be fed in less: one fed since then wants nothing, and one
          // still wanting it is said as it is now, from the fire itself, which anyone in the village can see)
          if (job.k === 'stoke' && v.fuel >= C.fireLow()) continue;
          // (and the same for the jar and the pot: one filled, or cooked, since the jobs were looked at is no longer a job, as
          // it would not be posted now; so nobody weighs filling a jar that somebody has just filled, they themselves even)
          if ((job.k === 'water' && v.stock.water >= Math.max(8, v.pop)) || (job.k === 'cook' && v.stock.stew >= v.pop * 0.8)) continue;
          // (and food for a starving neighbour: none once what is there and on its way will see them through; see giftOpen)
          if (job.k === 'gift' && !C.giftOpen(v, village(job.id))) continue;
          // (and no raid on a store where one of theirs was seen tonight, in a war: see C.warned)
          if (job.k === 'raid' && C.warned(v, village(job.id))) continue;
          // (and no watch kept for a war that has ended since the jobs were posted, nor an offer of peace carried with a raid or
          // blow between them since: see C.peaceOpen)
          if ((job.k === 'peace' && !C.peaceOpen(v, job.id)) || (job.foe && !C.warOf(v.id, job.foe))) continue;
          // (build 71, the second land: nor a tent somebody has patched since the jobs were posted)
          if (job.k === 'patch' && (S.gen || 1) >= 2) { const tb = building(job.id); if (!tb || tb.patch) continue; }
          const jwhy = job.k === 'stoke' ? C.fireWhy(v) : job.why;
          const sk = job.skill ? p.skill[job.skill] : 3, old = p.age > ELDER && !job.light && !(job.k === 'share' && (S.gen || 1) >= 2) ? 0.6 : 1, mine = job.owner ? C.cares(p, job) : 1;
          const s = job.prio * (0.5 + 0.06 * sk + 0.3 * p.g.dil + (p.last === job.k ? 0.14 : 0)) * old * (0.6 + 0.4 * p.mood) * mine * (1 - 0.3 * busy / job.n) * (p.sick ? Math.max(0, 1 - p.sick.sev) : 1) - dist(p.x, p.z, job.x, job.z) / 400 + rnd(S) * 0.06;
          // (about the store: what this person saw, and when; worked out only for a job that is taken or shown on the card)
          let jw = null; const jwf = () => (jw === null ? (jw = whyFor(p, v, jwhy, p.seen || seen) || '') : jw);      // (from their latest sighting: a word had as a plan was set going may have brought news)
          add(s, job.label, () => { const steps = C.jobPlan(p, v, job); if (!steps) return false; p.last = job.k; const w = sayWhy(job.label, jwf()), j = job.key ?? job.id ?? 0, apart = workApart(p, v, job.k, j, steps); plan(p, job.k, steps, job.say || `${job.label.charAt(0).toUpperCase()}${job.label.slice(1)}${w ? `: ${w}` : ''}.`); if (p.task && !p.failed) { p.task.j = j; if (apart) { p.task.apart = apart.map((q) => q.id); note(p, `Working apart from ${apart[0].name}: ${C.sickSince(p, apart[0])}.`); } } }, jwf);
        }
      }
    }
    if (!storm) leisure(p, v, p.age >= HELPS ? 0.16 + 0.22 * (1 - p.g.dil) + (n.rest < 0.4 ? 0.12 : 0) : 0.12, add, dark, hm, seen);
    opts.sort((a, b) => b.s - a.s || (a.label < b.label ? -1 : 1));
    // What they weighed, as the card shows it: what they set out to do first, then the rest by how much each was wanted,
    // anything they tried first and found could not be done marked so. (Left alone if the plan, carried out at once,
    // already led to a fresh choice; and if it at once set another plan going, that one is what they are doing.)
    const line = (o, took) => { const w = typeof o.why === 'function' ? o.why() : o.why; return [o.no ? `${o.label} (could not)` : o.label, Math.round(o.s * 100) / 100, past(w === ONLY && o !== took ? 'if nothing else can be done' : w)]; }, why = p.why = [];
    const top = (first, took) => { const out = [first]; for (const o of opts) { if (out.length >= 5) break; if (o !== took) out.push(line(o, took)); } return out; };
    const was = deciding, wasMade = made; deciding = p;
    try {
      for (const o of opts) {
        leave(p); p.failed = false; p.task = null; spotNext = null; apartNext = null; taskNext = null; made = null;
        if (o.go() !== false && p.task && !p.failed) { if (p.why === why) setWhy(p, p.task === made ? top(line(o, o), o) : setBy(p.task.k, p.say)); return; }
        o.no = true; if (p.gone) return;
      }
      if (p.why === why) setWhy(p, top(['stand a moment and think again', 0, 'nothing I wanted to do could be done'], null));
      if (!p.task) fail(p);
    } finally { deciding = was; made = wasMade; }
    if (!p.wake || p.wake <= S.ms) advance(p);
  }

  // --- free time: nobody wanders about for nothing ------------------------------------------
  // With nothing pressing there is still always somewhere to go and a reason to go there: a seat by the fire, one's own
  // door, a friend's, the crops, the flock, the water, the store, the well, the edge of the wood. Each is weighed like
  // any other choice, and the best of them comes to about what taking it easy was always worth. Real places, walked to
  // again and again, are what wear the ways between them.
  // How long since a look or a drink, said as "since ...": by the calendar, like ago(). The same day: before sunrise is last
  // night, then the morning until noon, the afternoon until sunset, and the evening. (Repair round of build 24: a drink at
  // one in the afternoon was said to be "since this morning".)
  const sinceWhen = (t) => { const d = Math.floor(t / 24), days = Math.floor(S.t / 24) - d, h = t - d * 24; return days <= 0 ? (h < sunrise(d % 365) + 0.5 ? 'since last night' : h < 12 ? 'since this morning' : h < sunset(d % 365) ? 'since this afternoon' : 'since this evening') : days === 1 ? 'since yesterday' : 'for days'; };
  C.sinceWhen = sinceWhen;
  function leisure(p, v, ease, add, dark, hm, seen) {
    // (a warm sun is one that is up: from half an hour after sunrise to half an hour before sunset, not in the dusk once it
    // has gone down, nor in its last half hour, when the lamps are being lit for the dark coming on. Lying in it is over
    // before it sets: see the green below)
    const sn = sun(), n = p.need, fx = v.x + 0.5, fz = v.z + 0.5, warm = S.weather.temp > 13 && S.weather.kind === 'clear' && !dark && sn.h >= sn.up + 0.5 && sn.h < sn.down - 0.5;
    const opt = (w, label, go, why) => add(ease * (0.7 + 0.15 * w + 0.15 * rnd(S)), label, go, why);
    // (each place below is handed out when the plan is made, and is held while it lasts: see claim)
    // (who is sitting there now, not who holds a seat: a seat is held from the moment somebody sets out for it)
    const where = v.fuel > 0 ? 'by the fire' : 'at the hearth', press = n.food < 0.2 || n.thirst < 0.15 || n.warm < 0.25;
    // ("Nothing pressing." only while nothing does: one who sits down because what presses could not be seen to, the store
    // they counted on found bare, says where they are going and no more; their reasons say why)
    // (nor while they are hurt or sick enough to want seeing to: see hurt)
    const np = press || hurt(p) ? '' : 'Nothing pressing. ';
    // (by the fire while it burns, at the hearth when it is out: offered either way, as it always was. Who sits where is who
    // finds whom to talk to: with nobody at a cold hearth, those who come to mingle find fewer to choose from, and more of
    // their words are with people they do not get on with)
    // (how many sit there is counted again as the card is written: taking another choice may already have called somebody away)
    const sitWhy = () => { const k = seatedN(v, p); return k ? `${num(k)} ${k > 1 ? 'are' : 'is'} sitting ${where}` : press ? ONLY : hurt(p) ? 'I am hurt' : 'nothing presses'; };
    const dry = S.weather.kind === 'clear';      // (out of doors to sit only in dry weather: see 'sit with the others')
    // (build 69, the second land) Under the great roof in rain, snow or deep cold, once the settlement has raised one,
    // while there is a place (it seats 48): the choice, its reason and its line all say the weather that is so.
    const ind = (S.gen || 1) >= 2 && p.age >= WALKS ? C.indoors(v) : null;
    if (ind && (p.in === ind.b.id || !C.roofFull(ind.b, p))) opt(0.6 + 0.45 * (1 - n.social), `sit in the ${ind.word} a while`, () => { const inside = p.in === ind.b.id, sit = [['fx', 'company', 'roof'], ['do', between(S, 900, 2400), 'sit']]; plan(p, 'idle', inside ? sit : [['go', ...door(ind.b)], ['in', ind.b.id], ...sit], inside ? '' : `${np}Going to sit in the ${ind.word}, ${ind.out}.`, inside); }, `${ind.why === 'rain' ? 'it is raining' : ind.why === 'snow' ? 'it is snowing' : 'it is bitter cold'}, and the ${ind.word} has a roof`);
    if (dry) opt(0.55 + 0.45 * (1 - n.social), v.fuel > 0 ? 'sit by the fire a while' : 'sit at the hearth a while', () => { const s = seat(p, v, 2.3); plan(p, 'idle', [['go', ...s], ['face', fx, fz], ['fx', 'company', 'fire'], ['do', between(S, 600, 1800), 'sit']], sitOn(p, s, `${np}Going to sit ${where} a while.`)); }, sitWhy);
    // (whether it is quiet at my door is said only of a door I can see, or hear from inside it: who is there, by name,
    // when somebody is; with my door out of sight, no more than that I mean to sit there a while)
    // (in rain, snow or a storm, not out at the door: in at home a while instead, out of the wet; weighed the same)
    // (a door with no place to sit outside the ring round the fire is at the fire: sitting there is sitting by the fire, the
    // choice above, and it is not weighed as sitting at one's door; see atRing)
    if (hm && !dark && S.weather.kind === 'clear') { if (doorOffFire(hm, v)) opt(0.5 + 0.4 * (1 - p.g.zest), 'sit at my own door', () => { const d = atDoor(p, hm, false, v); if (!d) return false; plan(p, 'idle', [['go', d[0], d[1]], ['face', hm.x + hm.w / 2, hm.z + hm.d + 3], ['fx', 'company', 'door'], ['do', between(S, 900, 2400), 'sit']], sitOn(p, d, `${np}Going to sit at my own door a while.`)); }, () => doorWhy(p, hm)); }
    // (in the wet after dark, too, until bedtime: with no fire to sit at out of doors, there is still home to sit in. Only in
    // the wet: its reason and its line say the rain or the snow, and in a clear dusk neither is so)
    else if (hm && !dry) { const wet = S.weather.kind === 'snow' ? 'snow' : 'rain'; opt(0.5 + 0.4 * (1 - p.g.zest), 'sit indoors a while', () => { const inside = p.in === hm.id; plan(p, 'idle', inside ? [['fx', 'company', 'dry'], ['do', between(S, 900, 2400), 'sit']] : [['go', ...door(hm)], ['in', hm.id], ['fx', 'company', 'dry'], ['do', between(S, 900, 2400), 'sit']], inside ? '' : `${np}Going in out of the ${wet}.`, inside); }, wet === 'snow' ? 'it is snowing' : S.weather.kind === 'storm' ? 'there is a storm' : 'it is raining'); }
    if (p.age < HELPS) return;
    const gr = C.green(v);
    if (warm && n.rest < 0.8 && gr) opt(0.4 + 0.6 * (1 - n.rest), 'lie in the sun on the green', () => { const s = C.sunAt(v, p); if (!s) return false; plan(p, 'idle', [['go', s[0], s[1]], ['face', s[2], s[3]], ['fx', 'company', 'sun'], ['do', Math.min(between(S, 1200, 2700), Math.max(900, Math.round((sn.down - sn.h) * 3600) - 600)), 'sleep']], press || hurt(p) ? 'Warm sun. Lying down in the grass at the edge of the green.' : 'Warm sun and nothing pressing. Lying down in the grass at the edge of the green.'); }, 'the sun is warm');
    // walking out (build 34): the one I am courting, in plain sight and at their ease, is gone over to, and the two walk out
    // together, down to the water by day or to sit at the fire after dark (FX.court); not in the wet, and not again within
    // twenty hours of the last walk (once a day at most)
    const ct = C.courtOf(p), cq = ct && C.living(ct.a === p.id ? ct.b : ct.a);
    if (cq && dry && S.t - ct.last >= 20 && !p.in && !p.io && inSight(cq, spot(p)) && courtFree(cq) && (dark ? v.fuel > 0 : !!C.landing(v))) {
      opt(0.6 + 0.5 * clamp(p.rel[cq.id]?.a ?? 0), `walk out with ${cq.name}`, () => { const b = besideAt(p, cq); if (!b) return false; const a = spot(cq); plan(p, 'idle', [['go', b[1], b[2]], ['face', a[0], a[1]], ['fx', 'court', cq.id]], `${np}Going over to ${cq.name}.`); }, `${cq.name} and I are walking out together`);
    }
    // (build 51) a word of sorry owed after a fight (town.js sorryDue): the other in plain sight and at their ease, gone over
    // to, within four days of it and not in the first hour (still sore)
    const so = p.sorry, sy = so && S.t - so[1] >= 1 && S.t - so[1] < 4 * DAY && C.living(so[0]);
    if (sy && dry && sy.village === p.village && !p.in && !p.io && inSight(sy, spot(p)) && courtFree(sy)) {
      opt(0.5 + 0.7 * p.g.warm, `say sorry to ${sy.name}`, () => { const b = besideAt(p, sy); if (!b) return false; const a = spot(sy); plan(p, 'idle', [['go', b[1], b[2]], ['face', a[0], a[1]], ['fx', 'sorry', sy.id]], `${np}Going over to ${sy.name}, to say sorry.`); }, `${sy.name} and I came to blows`);
    }
    if (S.gen >= 2 && C.amendsOption && dry && !p.in && !p.io) C.amendsOption(p, v, opt, np, { besideAt, inSight, courtFree, spot });      // (build 72: a gift, or a word of sorry, to mend a grudge held against me: fireside.js)
    if (dark) return;
    // a friend's door: the one I like best who has a home of their own here
    // (a call is a visit, not a habit: none within three hours of the last, and not the same friend twice in half a day)
    // (a friend in plain sight is not looked for at home: gone over to if at ease, let be if busy; see goOver. One indoors sees nobody.)
    let fr = null, fa = 0.3; const sees = !p.in && !p.io, me = sees ? spot(p) : null;
    if (!p.call || S.t - p.call[1] >= 3) for (const id in p.rel) {
      const a = p.rel[id].a; if (a <= fa || (p.call && p.call[0] === +id && S.t - p.call[1] < 10)) continue;
      const q = C.living(+id), h = q && q.village === v.id && home(q); if (!h || h === hm) continue;
      const eye = sees && inSight(q, me); if (eye && !joinable(q, h)) continue;
      // (nor called on at home when last seen asleep there, that night or within four hours: let sleep; see sawIn)
      if (!eye && p.slept && p.slept[id] != null && stillAsleep(p.slept[id])) continue;
      fr = [q, h]; fa = a;
    }
    if (fr) {
      const [q, h] = fr, at = q.in === h.id, seen = sees && inSight(q, me), where = seen ? placeOf(q) : '';      // (where they were, as seen when weighed: the reason stays what it was, whatever the choice sets going)
      if (seen && (doorKey(q) !== `door:${h.id}` || atRing(q))) { if (dry) opt(0.3 + 0.6 * fa, `go over to ${q.name}`, () => { const r = goOver(p, q, h, np); if (r !== false) p.call = [q.id, S.t]; return r; }, () => `${q.name} is a friend, and ${where}`); }      // (not to sit out with them in the wet)
      else opt(0.3 + 0.6 * fa + (at ? 0.1 : 0), `call on ${q.name}`, () => { const d = atDoor(p, h, true), dd = door(h); if (!d) return false; p.call = [q.id, S.t]; plan(p, 'idle', [['go', d[0], d[1]], ['face', dd[0], dd[1]], ['fx', 'call', q.id, h.id, between(S, 600, 1800), between(S, 300, 900)]], `${np}Calling on ${q.name}.`); }, seen ? () => `${q.name} is a friend, and ${where}` : `${q.name} is a friend${at ? ', and at home' : ''}`);
    }
    const fields = []; let pen = null, well = null;
    for (const b of S.buildings) { if (b.v !== v.id || b.prog < 1) continue; if (b.kind === 'field') { if (b.stage === 'grow' || b.stage === 'ripe') fields.push(b); } else if (b.kind === 'pen') pen = pen || b; else if (b.kind === 'well') well = well || b; }
    // (nor, in the wet, out to the field gate or the pen to look things over for the sake of it: the wet sends people in, and
    // one who has just gone in out of it does not come straight out again to stand at a gate in it; see 'sit indoors a while')
    if (fields.length && dry) { const ripe = fields.some((b) => b.stage === 'ripe'); opt(0.25 + 0.45 * Math.min(1, p.skill.farm / 8) + (ripe ? 0.15 : 0), 'look over the crops', () => { const b = pick(S, fields), gt = C.gateAt(p, v, b); if (!gt) return false; plan(p, 'idle', [['go', gt[0], gt[1]], ['face', b.x + b.w / 2, b.z + b.d / 2], ['fx', 'company', 'crops'], ['do', between(S, 120, 420), 'idle']], `${np}Going to look over the corn.`); }, ripe ? 'the corn is ripe' : 'to see how the corn is coming on'); }
    if (pen && dry) opt(0.25 + 0.45 * Math.min(1, p.skill.herd / 8), 'look in on the sheep', () => { const gt = C.gateAt(p, v, pen); if (!gt) return false; plan(p, 'idle', [['go', gt[0], gt[1]], ['face', pen.x + pen.w / 2, pen.z + pen.d / 2], ['fx', 'company', 'flock'], ['do', between(S, 120, 420), 'tend']], `${np}Going to see the flock is all there.`); }, 'to see the flock is all there');
    const ld = C.landing(v);
    if (ld && dry) {                                                       // (quiet: nobody else, or one, down at the landing; it is where water is drawn and fish caught)
      // (company down by the water is people at the water, not those round the fire when the landing is close to it:
      // within 6 m of the landing and outside the fire's circle; with only the fire's people near, neither is said)
      // (counted only when the reason is written, which is in the same instant: most choices are never shown)
      const wetWhy = () => {
        if (warm) return 'it is a warm day';
        let by = 0, wet = 0; const lx = ld[0] + 0.5, lz = ld[1] + 0.5, at = [0, 0, -1];
        for (const q of S.people) { if (q === p || q.gone || q.asleep || q.in || q.age < WALKS) continue; pos(q, at); if ((at[0] - lx) ** 2 + (at[1] - lz) ** 2 < 36) { by++; if ((at[0] - fx) ** 2 + (at[1] - fz) ** 2 >= 12.96) wet++; } }
        return wet > 1 ? 'there is company down by the water' : by <= 1 ? 'it is quiet by the water' : 'to sit by the water a while';
      };
      opt(0.3 + (warm ? 0.25 : 0), 'walk down to the water', () => { const w = C.toWater(p, v); if (!w) return false; plan(p, 'idle', [['go', w.x, w.z], ['face', w.fx, w.fz], ['fx', 'company', 'water'], ['do', between(S, 300, 900), 'sit']], `${np}Walking down to sit by the water.`); }, wetWhy);
    }
    const since = S.t - seen.t;
    if (since > 12) opt(0.2 + 0.5 * clamp(since / 72), 'see what is in the store', () => { const s = claim(p, `store:${v.id}`, row(...C.yardAt(v, 0, 1.7), ...C.yardAlong(v), 0.6, 5)); if (!s) return false; plan(p, 'idle', [['go', s[1], s[2]], ['face', v.sx, v.sz], ['fx', 'company', 'store'], ['do', between(S, 30, 120), 'idle']], `${np}Going to see what is left in the store.`); }, never(seen) ? 'I have never looked in the store' : `I have not looked in the store ${sinceWhen(seen.t)}`);
    // (nor, in the wet, out to stand about at the well or the edge of the wood: see 'sit indoors a while')
    if (well && dry) opt(0.25 + 0.45 * (1 - n.social), 'pass the time at the well', () => { const w = C.atWell(p, well); if (!w) return false; plan(p, 'idle', [['go', w.x, w.z], ['face', w.fx, w.fz], ['fx', 'company', 'well'], ['do', between(S, 150, 400), 'idle'], ['fx', 'mingle'], ['do', between(S, 100, 300), 'idle']], `${np}A word with whoever is at the well.`); }, 'there is often somebody at the well');
    if (dry && C.woodEdges(v).length) opt(0.2 + 0.35 * p.g.zest + (n.social > 0.7 ? 0.15 : 0), 'walk out to the edge of the wood', () => { const e = C.woodEdge(v, p, n.social > 0.7); if (!e) return false; plan(p, 'idle', [['go', e[0], e[1]], ['face', e[2], e[3]], ['fx', 'company', 'wood'], ['do', between(S, 300, 800), 'idle']], `${np}Walking out to the edge of the wood.`); }, n.social > 0.7 ? 'to be on my own a while' : 'to see how the wood stands');
  }

  // --- everyday effects -----------------------------------------------------------
  const FX = C.FX;
  // (again: one sent on to the store by a pot found empty is not sent back to the pot from there)
  FX.serve = (p, where, again = 0) => {                                  // a bowl from the pot, or whatever the store has
    const v = village(p.village), st = v.stock; look(p, v, true);
    // (at the store the pot is in sight: one who sees stew in it goes over and takes a bowl, as if they had gone to it first)
    if (where === 'store' && !again && st.stew >= 1 && p.task) { const t = C.tendAt(v), o = ((p.id % 3) - 1) * 0.3; p.task.steps.splice(p.task.i + 1, 0, ['go', t[0] - t[3] * o, t[1] + t[2] * o], ['face', v.x + 0.5, v.z + 0.5], ['fx', 'ladle'], ['do', 20, 'lift']); return; }
    if (where === 'pot' && p.task && p.task.bowl) return;                // (a bowl already taken at the pot: see FX.ladle)
    let f = where !== 'store' && st.stew >= 1 ? 'stew' : null;
    if (!f && where === 'pot' && EAT.some((k) => st[k] >= 1)) { note(p, 'The pot is empty.'); p.say = 'The pot is empty.'; p.task.steps.splice(p.task.i + 1, 0, ['go', ...C.yardAt(v, ((p.id % 5) - 2) * 0.35, 0.2)], ['fx', 'serve', 'store', 1]); return; }
    if (!f) f = EAT.find((k) => st[k] >= 1);
    if (!f) { note(p, 'There is nothing left in the store.'); think(p, 'hungry', -0.12, 20, v.cond.famine); return false; }
    st[f] -= bowl(v); p.meal = f;
  };
  // At the pot (it is in plain sight from where it is served): a bowl is taken out there and then, if there is a bowl in it,
  // and "Taking a bowl from the pot." is said while it is lifted out; so the line is never said over a pot with less than a
  // bowl in it, nor left on the card while they go off to the store. A pot found empty is said so ("The pot is empty."), the
  // lifting is not done, and they go on to the store for something that needs no cooking. (A plan made by an older build
  // says the line with an fx say step and serves after the lifting: see FX.say, and FX.serve's task.bowl.)
  const BOWL = 'Taking a bowl from the pot.';
  // (build 63, the second land) on lean rations a bowl is two thirds of one (wild.js C.lean)
  const bowl = (v) => ((S.gen || 1) >= 2 && v.cond.ration ? C.LEAN : 1);
  FX.ladle = (p) => {
    const v = village(p.village), st = v.stock, t = p.task; look(p, v, true);
    let k = t.i + 1; const lift = [];
    for (; k < t.steps.length; k++) { const s = t.steps[k]; if (s[0] === 'do' && s[2] === 'lift') lift.push(s); else if (!(s[0] === 'fx' && s[1] === 'serve' && s[2] === 'pot')) break; }
    if (st.stew >= 1) { st.stew -= bowl(v); p.meal = 'stew'; t.bowl = 1; p.say = BOWL; t.steps.splice(t.i + 1, k - t.i - 1, ...lift); return; }
    t.steps.splice(t.i + 1, k - t.i - 1);
    if (!EAT.some((x) => st[x] >= 1)) { note(p, 'There is nothing left in the store.'); think(p, 'hungry', -0.12, 20, v.cond.famine); return false; }
    note(p, 'The pot is empty.'); p.say = 'The pot is empty.'; t.steps.splice(t.i + 1, 0, ['go', ...C.yardAt(v, ((p.id % 5) - 2) * 0.35, 0.2)], ['fx', 'serve', 'store', 1]);
  };
  FX.ate = (p) => {
    const v = village(p.village), f = p.meal || 'grain'; settle(p); p.meal = null; C.sickAte(p, f);
    p.need.food = Math.min(1, p.need.food + 0.3 + 0.08 * FOODS[f]);
    if ((S.gen || 1) >= 2 && v.cond.ration) { think(p, 'lean', -0.05, 20, v.cond.ration); note(p, 'A thin bowl. We are on lean rations till the harvest.'); }
    if (f === 'stew') { if (v.porridge > 0.75) { if (v.stock.grain > 40) gripe(p, 'bread', 0.035); } else think(p, 'meal', 0.04, 14); }
    else if (f === 'bread') think(p, 'meal', 0.04, 14);
    // ("Nobody had cooked." only when the pot is empty and none has been cooked since sunrise: those eating by the fire see a pot made)
    else if (f !== 'berries') { think(p, 'meal', -0.04, 14); const c = sun(), up = Math.floor(S.t / 24) * 24 + c.up - (c.h < c.up ? 24 : 0), none = v.stock.stew < 1 && !(v.cooked >= up); note(p, f === 'grain' ? (none ? 'Raw grain, soaked. Nobody had cooked.' : 'Raw grain, soaked.') : none ? `Cold ${f}. Nobody had cooked.` : `Cold ${f} from the store.`); }
    look(p, v);
  };
  FX.drink = (p, jar, walked = 0) => {
    const v = village(p.village); settle(p);
    if (jar) { if (v.stock.water < 1) { look(p, v, true); note(p, 'The jar is dry.'); gripe(p, 'water', 0.12); return false; } v.stock.water--; }
    else if (walked > 28) { gripe(p, 'water', 0.1 + walked / 400); note(p, `A long way to walk for a drink.`); }
    p.need.thirst = Math.min(1, p.need.thirst + 0.6); drankNow(p);
    C.sickDrink(p, jar);
  };
  // A drink, and which of their household saw it: awake under the same roof, or out of doors within 10 m of them. Only one
  // who saw the last drink says when it was (sick.js waterWhy). (Repair round of build 24: a housemate who had been out all
  // day said "nothing to drink since yesterday" of a drink taken at night while they slept.)
  function drankNow(p) {
    p.drank = S.t; let by;
    if (p.home) { const a = pos(p, DRA); for (const c of S.people) { if (c === p || c.home !== p.home || c.gone || c.asleep) continue; if (p.in ? c.in === p.in : !c.in && !c.io && near10(a, pos(c, DRB))) (by || (by = [])).push(c.id); } }
    p.drankBy = by;
  }
  const DRA = [0, 0, -1], DRB = [0, 0, -1], near10 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 <= 100;
  C.drankNow = drankNow;
  FX.give = (p) => { const v = village(p.village); if (p.carry) { const [res, k] = p.carry; if (res === 'pot') { v.stock.meat += p.carry[2]; v.stock.fish += p.carry[3]; v.stock.grain += p.carry[4]; } else if (res === 'body') { const b = S.bodies.find((x) => x.id === p.carry[2]); if (b) { b.held = 0; b.x = p.x; b.z = p.z; } } else if (res === 'brand') C.brandOut(p); else v.stock[res] = (v.stock[res] || 0) + k; p.carry = null; look(p, v, true); } };
  FX.setDown = (p) => { if (!p.carry || p.carry[0] !== 'body') return; const b = S.bodies.find((x) => x.id === p.carry[2]); if (b) { b.held = 0; b.x = p.x; b.z = p.z; } p.carry = null; };      // (where they stand, to come back for)
  FX.play = (p) => { settle(p); p.need.joy = clamp(p.need.joy + 0.12); p.need.social = clamp(p.need.social + 0.1); };

  // --- children's play: one game, played by everyone in it, and each of them knows who with -----------------
  // A game is the children whose play plan carries the same task.game. The bigger children play on the green, all in the
  // one game there (it is only a few strides across); the little ones play by their carer while she is settled somewhere,
  // or by the fire. A child who wants to play joins a game going within sight, or asks the free children within call to
  // come (they are told, and their plan becomes the game: "Asa asked me to play."), or plays alone. Each has a place of
  // their own in the game (claimed, like a seat). Their line names only those who have got there and are within reach,
  // and "by Mother" only while she is settled close by; it is set as they arrive and worked out again whenever one comes or
  // goes, or the carer sets off. Only words change in those workings: positions are read, never moved, and nothing is
  // drawn at random. (CV2 replaces this block through C.playOption; FX.playing must stay defined for saved plans.)
  const PLAYFUL = new Set(['idle', 'play']), HEX = [[1, 0], [0.5, 0.866], [-0.5, 0.866], [-1, 0], [-0.5, -0.866], [0.5, -0.866]];
  const spot = (q) => pos(q, [0, 0, -1]), gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // (how far somebody is from a place, without making a new spot each time: the same sum as gap(spot(q), at))
  const SPOT = [0, 0, -1], gapTo = (q, at) => { const a = pos(q, SPOT); return Math.hypot(a[0] - at[0], a[1] - at[1]); };
  const gameOf = (g) => { const out = []; for (const q of S.people) { const t = q.task; if (t && t.game === g && t.k === 'play' && !q.gone) out.push(q); } return out; };
  // a carer is beside a child only while settled: out of doors, awake, at something done in place, with no walk to come in that plan
  function settledAt(c) {
    if (!c || c.gone || c.in || c.io || c.leg || c.asleep) return false;
    const t = c.task, st = t && t.steps[t.i]; if (!st || st[0] !== 'do') return false;
    for (let i = t.i + 1; i < t.steps.length; i++) { const k = t.steps[i][0]; if (k === 'go' || k === 'in' || k === 'out') return false; }
    return true;
  }
  const carerWord = (p, c) => (c.id === p.mother ? 'Mother' : c.id === p.father ? 'Father' : c.name);
  // (with nobody there yet, one of their own game still walking over, a few strides off, is waited for: one asked, or who
  // asked, or who is plainly coming; they are named until they get there, and then played with). A few strides off for the
  // whole of the stretch they are walking: a leg is straight, so it is near enough if both its ends are, and each new leg
  // of one walking over has the lines of those waiting worked out again (see startLeg), so that one whose way round a
  // pond or a hut takes them off out of reach is not waited for by name while they are over there.
  function playLine(p, game = gameOf(p.task.game)) {
    const t = p.task, me = spot(p), mates = [];
    for (const q of game) if (q !== p && q.task.here && !q.leg && gapTo(q, me) < 4) mates.push(q);
    mates.sort((a, b) => (p.rel[b.id]?.a ?? 0) - (p.rel[a.id]?.a ?? 0) || a.id - b.id);
    const c = t.by ? C.living(t.by) : null, by = c && settledAt(c) && gapTo(c, me) < 6 ? ` by ${carerWord(p, c)}` : '';
    if (!mates.length) {
      const coming = []; for (const q of game) if (q !== p && !q.task.here && !q.in && !q.io && gapTo(q, me) < 8 && (!q.leg || gap([q.leg[3], q.leg[4]], me) < 8)) coming.push(q);
      if (coming.length) return `Waiting for ${listed(coming.sort((a, b) => a.id - b.id).map((q) => q.name))} to play.`;
      return by ? `Playing${by}.` : 'Playing on my own.';
    }
    return `Playing with ${listed(mates.map((q) => q.name))}${by || (t.green ? ' on the green' : '')}.`;
  }
  // (a thought only when who they play with changes, not each time the carer comes or goes)
  const bare = (s) => (s || '').replace(/ (?:by \S+|on the green)\.$/, '.');
  // A thought about play that is soon overtaken by another (who has come, who has gone, setting out again) takes the
  // place of the last one instead of piling up: the newest play thought written in the last three minutes gives way.
  const PLAYNOTE = /^(?:Playing\b|Going to play\.|Going to join in\.|Waiting for .+ to play\.)/;
  function unsay(q) { const m = q.mind, last = m[m.length - 1]; if (last && PLAYNOTE.test(last[1]) && S.ms - last[0] < 180000) m.pop(); }
  function notePlay(q, s) { const m = q.mind, last = m[m.length - 1]; if (last && last[1] === s) return note(q, s); unsay(q); note(q, s); }
  function reline(q, game) { const was = q.say, s = playLine(q, game); if (s === was) return; q.say = s; if (bare(s) !== bare(was)) notePlay(q, s); }
  // (one leaving a game: those still in it have their lines worked out at the end of the moment, once the one leaving has
  // a line of their own again, so that nobody is said to play alone beside a child whose line still names them; see settleLines)
  function unplay(p) { const g = p.task.game; p.task.game = 0; gamesStirred.add(g); leftGame.add(p); }
  // (carers: who has a little one at play by them, so that the many plans of everyone else look at nobody's game. Not
  // kept with the world: worked out afresh from it when it is loaded, and a name stays until a look finds no such child.)
  const carers = new Set();
  // (one on the way over to play by a carer who has now got up: no longer said to be going by her; see FX.played)
  const MOVING = /^Going over by (.+) to play on\.$/;
  function playBy(c) {
    if (!carers.has(c.id)) return; let any = false; const off = !settledAt(c), at = off ? null : spot(c);
    for (const q of S.people) {
      const t = q.task; if (!t || t.k !== 'play' || q.gone) continue;
      if (t.by === c.id) { any = true; if (t.here) reline(q); }
      // (got up, or settled again somewhere else, 7.5 m or more from where the child is going: no longer "by" her)
      if (!t.here) { const m = (q.say || '').match(MOVING), s = t.spot; if (m && m[1] === carerWord(q, c) && (off || !s || s.length < 4 || gap([s[2], s[3]], at) >= 7.5)) q.say = 'Going over to play on.'; }
    }
    if (!any) carers.delete(c.id);
  }
  // How long somebody's game has left to run (ms): what is left of the go they are at, and the goes after it. A game ends for
  // everyone in it at once: one who gets there after it has begun plays till it ends (FX.playing fits their goes to it),
  // so a game that is about to end is not one to join, and those in it are about to be free.
  // A game's middle is kept out of the ring of seats round the fire: 4.8 m from it, so that every place in the game (1.2 m
  // round its middle) is 3.6 m or more from it, outside the ring where people sit. One that would fall inside is moved out
  // to the side of the fire where the game was meant to be (by the carer, or the fire's own side), so that nobody is drawn
  // playing in the flames or in among the seated. (Worked out from where things are: nothing drawn at random.)
  const FIRECLEAR = 4.8, offFire = (v, x, z) => (x - v.x - 0.5) ** 2 + (z - v.z - 0.5) ** 2 >= 12.96;
  function clearOfFire(v, at, base) {
    const fx = v.x + 0.5, fz = v.z + 0.5, dx = at[0] - fx, dz = at[1] - fz, d = Math.hypot(dx, dz); if (d >= FIRECLEAR) return at;
    let ux = d > 1e-6 ? dx / d : 0, uz = d > 1e-6 ? dz / d : 0; const bx = base[0] - fx, bz = base[1] - fz, bd = Math.hypot(bx, bz);
    if (bd > 1e-6) { ux += 2 * bx / bd; uz += 2 * bz / bd; } else if (d <= 1e-6) uz = 1;
    const u = Math.hypot(ux, uz) || 1; return [fx + ux / u * FIRECLEAR, fz + uz / u * FIRECLEAR];
  }
  // A new game's middle is kept 6 m or more from the middle of every other game going, and 4.8 m from every place held in
  // one: each place in it, 1.2 m (1.3 on the green) round its middle, is then 3.4 m or more from any place in another
  // game, further than any two in one game can be from each other (2.6 m), so who is playing with whom is plain to see.
  // One that would be closer is moved, to the first place round about where it was meant to be, nearest first, that is
  // clear of the other games and of the fire and has ground to stand on (nothing drawn at random); with none, it stays
  // where it was.
  const GAMEGAP = 4.8, MIDGAP = 6;
  // (reach: how far from base the middle may go; a little one plays by their carer, within sight and call of them)
  function clearOfGames(v, at, base, key, reach = Infinity) {
    const held = [], mids = [];
    for (const q of S.people) { const t = q.task, s = t && t.spot; if (q.gone || !t) continue; if (s && s.length > 3 && s[0] !== key && s[0].startsWith('play:')) held.push(s); if (t.k === 'play' && t.game && t.at && `play:${t.game}` !== key) mids.push(t.at); }
    const ok = (c) => { for (const s of held) if ((s[2] - c[0]) ** 2 + (s[3] - c[1]) ** 2 < GAMEGAP * GAMEGAP) return false; for (const m of mids) if ((m[0] - c[0]) ** 2 + (m[1] - c[1]) ** 2 < MIDGAP * MIDGAP) return false; return true; };
    if (ok(at)) return at;
    for (const r of [1.5, 3, 4.5, 6, 7.5]) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, c = clearOfFire(v, [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r], base); if (ok(c) && Math.hypot(c[0] - base[0], c[1] - base[1]) <= reach && HEX.some(([hx, hz]) => roomAt(c[0] + hx * 1.2, c[1] + hz * 1.2) && offFire(v, c[0] + hx * 1.2, c[1] + hz * 1.2))) return c; }
    return at;
  }
  // (whether a game has a place free for this child: the places round its middle a child can stand on, out of the ring
  // round the fire, one of them held by nobody else; only looked at, see freeSlot)
  function placeFor(p, g, at, r) {
    const v = village(p.village), open = []; for (let k = 0; k < 6; k++) { const x = at[0] + HEX[k][0] * r, z = at[1] + HEX[k][1] * r; if (roomAt(x, z) && (!v || offFire(v, x, z))) open.push([k, x, z]); }
    return !!open.length && !!freeSlot(p, `play:${g}`, open, 1);
  }
  const playLeft = (q) => { const t = q.task; let ms = 0; for (let i = t.i; i < t.steps.length; i++) { const st = t.steps[i]; if (st[0] === 'do') ms += i === t.i && t.t1 ? Math.max(0, t.t1 - S.ms) : Math.round(st[1] * 1000); } return ms; };
  function fitGoes(p, ms) {
    const t = p.task, dos = []; let sum = 0; for (let i = t.i + 1; i < t.steps.length; i++) if (t.steps[i][0] === 'do') { dos.push(t.steps[i]); sum += Math.round(t.steps[i][1] * 1000); }
    if (!dos.length || !sum) return; let used = 0;
    for (let k = 0; k < dos.length; k++) { const m = k < dos.length - 1 ? Math.floor(Math.round(dos[k][1] * 1000) * ms / sum) : ms - used; dos[k][1] = m / 1000; used += m; }
  }
  FX.playing = (p) => {
    const t = p.task; if (!t || !t.game) return; t.here = 1; const game = gameOf(t.game);
    let end = 0; for (const q of game) if (q !== p && q.task.here) end = Math.max(end, S.ms + playLeft(q));
    if (end > S.ms + 30000) fitGoes(p, end - S.ms);
    // (the first there of a game begun this moment: whoever they ask along is asked in this same moment, after they are
    // there, so what they are playing, and with whom, is said at the end of it: not "Playing on my own." as the one asked
    // comes over; see settleLines)
    if (!game.some((q) => q !== p)) { gamesStirred.add(t.game); return; }
    // (one come straight from another game this same moment says who they play with now at its end, once the lines of the
    // game they left are worked out again: not while a child there still names them; build 45)
    if (leftGame.has(p)) { gamesStirred.add(t.game); for (const q of game) if (q !== p && q.task.here) reline(q, game); return; }
    reline(p, game); for (const q of game) if (q !== p && q.task.here) reline(q, game);
  };
  // The game is over for all of them at once (FX.played, the last step of each player's plan, met first by whichever of them
  // comes to it first). If every one of them at play there would choose to play again, as decide would weigh it (nothing
  // pressing: not hungry for what they know is in the store, not thirsty, not cold, not worn out, not night, no gathering),
  // the game goes on: more goes for each, the same for all, and no word said or thought, since who plays with whom has not
  // changed. The card says why ("play · Oary and Adric were playing"). Little ones play by their carer while she is settled,
  // and by the fire while she is not, as decide would have it: if she has settled somewhere else, or got up and gone, the game
  // moves over by her (or to the fire) instead of ending there and being begun afresh by the same children, all of them going
  // at once when the last one's go is over ("Going over by Mother to play on."). Two carers settled far apart end it.
  function playOn(q) {
    if (q.gone || q.asleep || q.in || q.io || q.sick || q.carry || q.age >= HELPS) return false;
    const v = village(q.village), t = q.task; if (!v) return false; settle(q);
    const c = sun(), late = c.h >= Math.max(c.down + 1.5, 20.5) || c.h < c.up - 0.4, n = q.need, seen = q.seen || { food: 1 }, g = v.gather;
    if (late || n.rest <= 0.3 || n.thirst < 0.55 || n.warm < 0.5 || (n.food < (seen.food < v.pop * 12 ? 0.4 : 0.6) && seen.food > 0)) return false;
    if (g && S.t >= g.at && S.t < g.until) return false;
    if (t.green && !C.green(v)) return false;
    return true;
  }
  // where the game goes on: true where it is; [x, z, 'by', carer] by a carer settled somewhere else; [x, z, 'fire'] by the
  // fire, no carer being settled; null nowhere. Their carers settled together (or none settled): by them, as decide would
  // have it. Settled apart, or one settled and another not: where the one whose turn it is (p, the first at the game's end)
  // would play, by their carer or by the fire, as decide would have it for them, if the others are near enough to be
  // asked along (within call, 10 m, as in C.playOption), and close enough to it (6 m)
  function playWhere(p, on, v) {
    const at = p.task.at, f = [v.x + 0.5, v.z + 2]; let cs = null, lead = null, off = 0, apart = false;
    for (const q of on) {
      const id = q.task.by; if (!id) continue; const c = C.living(id); if (!c || c.village !== v.id) return null;
      if (!settledAt(c)) { off++; continue; }
      const s = spot(c); if (cs && gap(s, cs) >= 6) apart = true; if (!cs) { cs = s; lead = c; }
    }
    if (!cs && !off) return true;
    if (apart || (cs && off)) {
      const c = p.task.by ? C.living(p.task.by) : null, mine = c && settledAt(c) ? spot(c) : null, to = mine || f, me = spot(p);
      for (const q of on) { if (q === p) continue; const s = spot(q); if (gap(s, me) >= 10 || gap(s, to) >= 6) return null; }
      if (gap(at, to) < (mine ? 3.5 : 5)) return true;
      return mine ? [mine[0], mine[1], 'by', c] : [f[0], f[1], 'fire'];
    }
    if (!cs) return gap(at, f) < 5 ? true : [f[0], f[1], 'fire'];
    for (const q of on) { const c = q.task.by && C.living(q.task.by); if (c && gapTo(c, at) >= 6) return [cs[0], cs[1], 'by', lead]; }
    return true;
  }
  FX.played = (p) => {
    const t = p.task; if (!t || !t.game || t.extAt === S.ms || (t.alignAt && S.ms < t.alignAt - 1500)) return;
    const game = gameOf(t.game).filter((q) => q.task.here).sort((a, b) => a.id - b.id); if (game.length < 2 || !game.includes(p)) return;
    // (all whose game ends within half a minute of this are at its end together: a game ending that moment is no game to name)
    const on = game.filter((q) => playLeft(q) <= 30000); if (!on.length) return;      // (one who came late plays on past the end anyway)
    for (const q of on) if (!playOn(q)) return;
    const v = village(p.village), where = playWhere(p, on, v); if (!where) return;
    if (where !== true) {
      // (to go over together, those still at their last go finish it first, the others playing on till then; then it is
      // looked at again, as it is then)
      let end = 0; for (const q of on) end = Math.max(end, playLeft(q));
      if (end > 1500) {
        for (const q of on) { const qt = q.task, w = end - playLeft(q); let act = 'cheer'; for (let i = qt.steps.length - 1; i >= 0; i--) if (qt.steps[i][0] === 'do') { act = qt.steps[i][2]; break; } qt.alignAt = S.ms + end; if (w > 0) qt.steps.push(['do', w / 1000, act]); qt.steps.push(['fx', 'played']); }
        return;
      }
      const at = clearOfFire(v, [where[0] + between(S, -3.5, 3.5), where[1] + between(S, -3.5, 3.5)], where), g2 = `${on[0].id}:${S.ms}`, key = `play:${g2}`;
      const open = []; for (let k = 0; k < 6; k++) { const x = at[0] + HEX[k][0] * 1.2, z = at[1] + HEX[k][1] * 1.2; if (roomAt(x, z) && offFire(v, x, z)) open.push([k, x, z]); }
      const ss = [], used = new Set();
      for (const q of on) { const s = claim(q, key, byNear(open.filter((o) => !used.has(o[0])), ...spot(q)), 1); if (!s) break; used.add(s[0]); ss.push(s); }
      spotNext = null; if (ss.length < on.length) return;                    // (no room there for them all: the game is over)
      const D = [between(S, 60, 300), between(S, 60, 300), between(S, 60, 300)], old = t.game, lw = where[3] || null;
      on.forEach((q, i) => {
        const qt = q.task, s = ss[i];
        qt.extAt = S.ms; qt.alignAt = 0; qt.game = g2; qt.at = at; qt.here = 0; qt.spot = [key, s[0], s[1], s[2]]; holding(q);
        qt.steps.push(['go', s[1], s[2], null], ['fx', 'playing']); for (const d of D) qt.steps.push(['do', d, pick(S, ['cheer', 'dance', 'sit', 'dance', 'cheer'])], ['fx', 'play']); qt.steps.push(['fx', 'played']);
      });
      // (what each says and why, once all of them have their goes: none of them is at a game's end now)
      on.forEach((q, i) => {
        // (by their own carer if she is settled within a few strides of the place they are going to, else by the one gone to)
        const qt = q.task, c = qt.by ? C.living(qt.by) : null, s = [ss[i][1], ss[i][2]], w = where[2] === 'by' ? carerWord(q, c && c !== lw && settledAt(c) && gap(spot(c), s) < 7.5 ? c : lw) : '';
        const mates = on.filter((x) => x !== q).map((x) => x.name), cw = c ? carerWord(q, c) : '';
        // (the fire, or the hearth when it is out: as it is now, and put right if it is lit or goes out on the way, see fireLines)
        const fw = village(q.village)?.fuel > 0 ? 'the fire' : 'the hearth';
        q.say = w ? `Going over by ${w} to play on.` : `Going over by ${fw} to play on.`;
        // (one alone whose go is over, the others come late and playing on where they are: why they go is where they go)
        const there = w ? `${w} is over there` : cw ? `${cw} is not by ${mates.length ? 'us' : 'me'}` : `${fw} is over there`;
        setWhy(q, [['play', 0.6, past(mates.length ? `${listed(mates)} ${mates.length > 1 ? 'are' : 'is'} playing, and ${there}` : there)]]);
      });
      gamesStirred.add(old);                                                   // (any who came late play on where it was)
      return;
    }
    const D = [between(S, 60, 300), between(S, 60, 300), between(S, 60, 300)];
    for (const q of on) { const qt = q.task; qt.extAt = S.ms; qt.alignAt = 0; for (const d of D) qt.steps.push(['do', d, pick(S, ['cheer', 'dance', 'sit', 'dance', 'cheer'])], ['fx', 'play']); qt.steps.push(['fx', 'played']); }
    // (who is still there to play with may have changed as the game ran out, one or another going off: said now)
    for (const q of on) { const mates = game.filter((x) => x !== q).map((x) => x.name); setWhy(q, [['play', 0.6, past(`${listed(mates)} ${mates.length > 1 ? 'are' : 'is'} playing`)]]); reline(q, game); }
  };
  // (size: how many are in each game now, counted once for the choice being weighed; one whose game ends this moment is free)
  const freeToPlay = (q, v, size) => !q.gone && !q.asleep && !q.in && !q.io && q.village === v.id && q.age >= WALKS && q.age < ADULT && q.need.food > 0.25 && q.need.thirst > 0.25
    && (!q.task || (PLAYFUL.has(q.task.k) && !(q.task.k === 'play' && q.task.game && (size.get(q.task.game) || 0) > 1 && playLeft(q) > 5000)));
  C.playOption = (p, v, add) => {
    const size = new Map(), inPlay = []; for (const q of S.people) { const t = q.task; if (t && t.game && t.k === 'play' && !q.gone) { size.set(t.game, (size.get(t.game) || 0) + 1); inPlay.push(q); } }
    const little = p.age < 5, me = spot(p), c = little ? carer(p) : null, byC = c && c.village === v.id && settledAt(c) ? c : null, cs = byC ? spot(byC) : null;
    // (a game is joined only while it has a place free: one with every place in it taken is no game to join, and a child
    // who set out for it would find nowhere to stand; see placeFor)
    const gr = little ? null : C.green(v), green = gr ? `g${v.id}` : null, onGreen = green ? size.get(green) || 0 : 0, useGreen = !!gr && onGreen < 6 && (!onGreen || placeFor(p, green, gr, 1.3));
    // where they would play: by the carer; on the green; or a few strides from the fire
    const home = cs ? [cs[0], cs[1], 3.5] : little ? [v.x + 0.5, v.z + 2, 3.5] : useGreen ? [gr[0], gr[1], 0] : [v.x + 0.5, v.z + 2, 8], reach = little ? 6 : useGreen ? 40 : 15;
    // a game already going, with room: on the green the one game there; elsewhere the nearest in sight, of their own kind
    // (only a game that will still be going when they get there: the walk, and a minute's play at least)
    const lasts = (q, to) => playLeft(q) > (gap(me, to) / (little ? 0.65 : 1.04) + 60) * 1000;
    let game = null, at = useGreen ? [gr[0], gr[1]] : null;
    if (useGreen) { if (onGreen) for (const q of inPlay) if (q.task.game === green && q !== p && lasts(q, at)) { game = green; break; } }
    else {
      let bd = 25;
      for (const q of inPlay) {
        const t = q.task; if (q === p || !t.here || t.green || q.village !== v.id || !!t.little !== little || gap(t.at, home) >= reach || !lasts(q, t.at)) continue;
        const d = gapTo(q, me); if (d < bd && size.get(t.game) < 5 && placeFor(p, t.game, t.at, 1.2)) { bd = d; game = t.game; at = t.at; }
      }
    }
    const players = []; if (game) for (const q of inPlay) if (q.task.game === game && q !== p && gapTo(q, me) < 25 && lasts(q, at)) players.push(q);
    // the free children within call (and near enough to where they would play) are asked along: by one out of doors, who
    // can see who is about (one indoors goes out to play, and whoever is free may come and join in)
    const pals = [];
    if ((!game || game === green) && !p.in && !p.io) {
      for (const q of S.people) { if (q === p || !freeToPlay(q, v, size) || (little ? q.age >= 7 : q.age < 5) || (q.task && q.task.game && q.task.game === game)) continue; const s = spot(q), d = gap(s, me); if (d < 10 && gap(s, home) < reach) pals.push([d, q]); }
      pals.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id); pals.length = Math.max(0, Math.min(pals.length, 2, 5 - (game ? size.get(game) || 0 : 0)));
    }
    const tail = useGreen ? ', and there is the green' : '', are = (a) => `${listed(a.map((q) => q.name))} ${a.length > 1 ? 'are' : 'is'}`;
    add(0.5 + (players.length || pals.length ? 0.1 : 0), 'play', () => {
      // a game is a few goes at one thing and another (each its own act: a cheer, a dance, a sit, a stand about), some
      // minutes in all, not a new game every minute or two; each go ends with the good of it (FX.play)
      const D = [between(S, 60, 300), between(S, 60, 300), between(S, 60, 300)], g = game || (useGreen ? green : null) || `${p.id}:${S.ms}`;
      if (!at) at = clearOfGames(v, clearOfFire(v, [home[0] + between(S, -home[2], home[2]), home[1] + between(S, -home[2], home[2])], home), home, `play:${g}`, little ? 5.5 : Infinity);
      // (places a good stride apart, and clear of anyone else's place by a metre: children standing closer than that are
      // drawn one inside another. Only places a child can stand on: one sent to ground that cannot be stood on, a wall or a
      // field, stops on the nearest that can, in the middle of it, where any other sent there stops too. With none, no game here.)
      const r = useGreen ? 1.3 : 1.2, open = []; for (let k = 0; k < 6; k++) { const x = at[0] + HEX[k][0] * r, z = at[1] + HEX[k][1] * r; if (roomAt(x, z) && offFire(v, x, z)) open.push([k, x, z]); }
      const join = (q, say) => {
        if (!open.length) return false; const s = claim(q, `play:${g}`, byNear(open.slice(), ...spot(q)), 1); if (!s) return false;
        const cq = q.age < 5 ? carer(q) : null, goes = [];
        for (const d of D) goes.push(['do', d, pick(S, ['cheer', 'dance', 'sit', 'dance', 'cheer'])], ['fx', 'play']); goes.push(['fx', 'played']);
        taskNext = [q.id, { game: g, at, by: cq ? cq.id : 0, here: 0, little: little ? 1 : 0, green: g === green ? 1 : 0 }]; if (cq) carers.add(cq.id);
        // (setting out again straight after a game: the thought of it gives way to this one, so a small child's mind is not
        // a list of games; see notePlay)
        if (/^Going to (?:play|join in)\.$/.test(say)) unsay(q);
        plan(q, 'play', [['go', s[1], s[2], chance(S, 0.5) ? 'run' : null], ['fx', 'playing'], ...goes], say); return true;
      };
      if (!join(p, game ? 'Going to join in.' : 'Going to play.')) return false;
      const asked = []; for (const [, q] of pals) if (join(q, `${p.name} asked me to play.`)) asked.push(q);
      if (asked.length) note(p, `Asked ${listed(asked.map((q) => q.name))} to play.`);
    }, players.length ? `${are(players)} playing${tail}` : pals.length ? `${are(pals.map((x) => x[1]))} free to play${tail}` : `nothing to do but play${tail}`);
  };
  FX.mourn = (p, who) => { const t = p.th.find((x) => x[0] === 'grief'); if (t) t[1] *= 0.92; p.say = `Remembering ${C.anyone(who)?.name ?? 'the dead'}.`; gripe(p, 'dead', 0.2); };
  FX.feast = (p) => { const v = village(p.village); settle(p); p.need.joy = clamp(p.need.joy + 0.25); p.need.social = clamp(p.need.social + 0.3); think(p, 'feast', 0.1, 4 * DAY, v.gather?.ev); if (p.need.food < 0.8 && FX.serve(p) !== false) FX.ate(p); };
  // (who is about: out of doors. One in their doorway, going in or coming out, is half indoors and not about yet: a word
  // with them would be with somebody already through the door, or not yet out of it)
  const around = (p, r, test) => S.people.filter((q) => q !== p && !q.gone && !q.in && !q.io && Math.abs(locate(q).x - p.x) < r && Math.abs(q.z - p.z) < r && test(q));
  C.around = around;
  // --- a chat you can see --------------------------------------------------------------------------
  // A word with somebody takes some seconds, and both are seen to talk: whoever starts it puts the talk before what they
  // do next; the other, sitting or standing about at something of their own, breaks off to answer and then takes it up
  // again for whatever time is left. While it lasts each says who with ("Talking with Asa."); after it their line goes
  // back to where they are and who is there (the plan's arrival step, worked out afresh), or to what it was. Somebody
  // walking past, working, or across the fire is still spoken to, as before, but not seen to talk.
  const TALKS = new Set(['social', 'idle', 'warm', 'eat']), STILL = new Set(['sit', 'idle', 'warm', 'eat']);
  function canTalk(q) { if (q.gone || q.asleep || q.in || q.io || q.leg || !q.task || !TALKS.has(q.task.k) || !(q.task.t1 > S.ms + 2000)) return false; const st = q.task.steps[q.task.i]; return !!st && st[0] === 'do' && STILL.has(st[2]); }
  // A word, where a good talk is not to be had (the other is busy, or walking past, or a little way off): still both are
  // seen at it. They turn to each other and talk a few seconds, one walking stopping where they are, one at work breaking
  // off, and each takes up what they were at after it. So a word is had only with one who can stop for it: awake, out of
  // doors and not in a doorway, at a step that lasts a while yet, or walking (not running); not one telling a tale or
  // listening to one, teaching, at play, fighting, fleeing, putting out a fire, on a hunt or a raid, gone off alone, or
  // talking already. And only within talking distance, 4.6 m: across the ring of benches round a fire (2.3 m out), no
  // farther. (Build 19 had words with anyone within 5 m each way, up to 7 m off, and showed none of them.)
  const TALK_D = 4.6, NOWORD = new Set(['tell', 'listen', 'teach', 'play', 'fight', 'flee', 'douse', 'hunt', 'raid', 'sulk', 'tended']);
  function canWord(q) {
    if (q.gone || q.asleep || q.in || q.io || !q.task || NOWORD.has(q.task.k)) return false;
    const t = q.task, st = t.steps[t.i]; if (!st) return false;
    if (st[0] === 'do') return t.t1 > S.ms + 1000 && st[2] !== 'talk' && st[2] !== 'fight';
    return st[0] === 'go' && !!q.leg && !!t.path && st[3] !== 'run';
  }
  const wordable = (p, q) => canWord(q) && gapTo(q, spot(p)) < TALK_D;
  C.wordable = wordable;
  const backStep = (x) => { const t = x.task; for (let i = t.i; i >= 0; i--) { const s = t.steps[i]; if (s[0] === 'fx' && s[1] === 'company') return s.slice(); } return ['fx', 'say', x.say]; };
  // x is at an fx step (the talk goes in after it) or partway through a do step (split round the talk). What the talk
  // came to ("Had a good talk with Asa.") crosses their mind when it is over, not as it begins (the step after it).
  // (the two turn to each other for it, and back after to where they were facing; one stopped on a walk goes on along the
  // same way, from where they stopped, without a new reckoning of it)
  // (build 72: more turns of the same talk may follow the first, extra: [['fx', 'fturn', line], ['do', secs, 'talk', 0, gesture], ...],
  // and the first may have a gesture of its own, gest: fireside.js. all: the seconds of every turn together)
  function talkStep(x, secs, act, line, other, after, extra = null, gest = '') {
    const t = x.task, st = t.steps[t.i], back = backStep(x), done = after ? [['fx', 'talked', after]] : []; t.talk = other.id;
    const first = gest ? ['do', secs, act, 0, gest] : ['do', secs, act], more = extra || [], all = secs + more.reduce((n, e) => n + (e[0] === 'do' ? e[1] : 0), 0);
    const o = spot(other);
    // (one stopped on a walk stands for it: their talk step is marked 1, and they are not counted as sitting; see seatedHere)
    if (st[0] === 'go' && x.leg) { halt(x); t.pi = Math.max(0, t.pi - 2); x.heading = Math.atan2(o[0] - x.x, o[1] - x.z); t.steps.splice(t.i, 0, ['do', secs, act, 1], ...done, back); t.t0 = S.ms; t.t1 = S.ms + secs * 1000; x.act = act; wake(x, 0, t.t1); x.say = line; return; }
    const h0 = x.heading, turn = ['face', x.x + Math.sin(h0) * 2, x.z + Math.cos(h0) * 2]; x.heading = Math.atan2(o[0] - x.x, o[1] - x.z);
    if (st[0] === 'do' && t.t1 > S.ms) { const left = (t.t1 - S.ms) / 1000, was = satAt(x); t.steps.splice(t.i, 1, first, ...more, ...done, back, turn, ['do', Math.max(1, Math.round(left - all)), st[2]]); t.t0 = S.ms; t.t1 = S.ms + secs * 1000; x.act = act; if (gest || x.gest) x.gest = gest || undefined; wake(x, 0, t.t1); if (satAt(x) !== was) stirFire(village(x.village)); }      // (one stopped beside the fire to talk is seated there while they talk: the lines there count them)
    else { let j = t.i + 1; while (t.steps[j] && t.steps[j][0] === 'fx' && t.steps[j][1] === 'talked') j++; const nx = t.steps[j]; t.steps.splice(j, 0, first, ...more, ...done, ...(nx && nx[0] === 'fx' && nx[1] === 'company' ? [] : [back]), turn); }      // (after what a talk just ended came to, which stays right after that talk)
    x.say = line; stirDoor(x);                                             // (one talking at a door is sitting there: the lines there name them)
  }
  // a chat, and if the other is free to talk and close (3.4 m: across a fire is too far to be seen talking) both are seen at it
  // (a word with somebody busy, walking past or at their work, is said as just that: not a good talk had with them; and a
  // word with somebody at their ease that was not seen, across the fire, or as they were getting up, is "a word" too:
  // "Had a good talk with Asa." is said only of a talk both were seen to have)
  const LEISURE = new Set(['social', 'idle', 'warm', 'play', 'feast', 'mourn', 'eat']);
  const busyAt = (q) => (q.leg ? 'walk' : !q.task ? '' : q.task.k === 'tell' ? 'tell' : q.task.k === 'listen' ? 'listen' : LEISURE.has(q.task.k) ? '' : 'work');
  // (seen: a good talk. Else a word, had only with one who can stop for it within talking distance, and seen too, for
  // fewer seconds: see canWord. With nobody to have it with, nothing is said and nothing thought: false is returned)
  function talk(p, q, seen) {
    if (!p.task || !q.task || (!seen && !wordable(p, q))) return false;
    const later = []; const fought = chat(p, q, later, seen ? '' : busyAt(q) || 'near'), said = (x) => later.find((l) => l[0] === x)?.[1];
    if (p.gone || q.gone || !p.task || !q.task) { for (const [x, text] of later) if (!x.gone) note(x, text); return true; }      // (one killed in the fight: the other thinks of it there and then)
    const secs = fought ? 4 : seen ? 10 + (p.id % 5) * 2 : 4 + (p.id % 3), act = fought ? 'fight' : 'talk';
    const line = (x, y) => fought ? `Came to blows with ${callName(x, y)}.` : seen ? `Talking with ${callName(x, y)}.` : `Having a word with ${callName(x, y)}.`;
    // (build 72, the second land: two sitting at their own fire say what is on their minds, in turns: fireside.js)
    const ft = S.gen >= 2 && seen && !fought && C.fireTalk ? C.fireTalk(p, q) : null;
    if (ft) { talkStep(p, ft.secs, 'talk', ft.p[0], q, said(p), ft.p[1], ft.p[2]); talkStep(q, ft.secs, 'talk', ft.q[0], p, said(q), ft.q[1], ft.q[2]); return true; }
    talkStep(p, secs, act, line(p, q), q, said(p)); talkStep(q, secs, act, line(q, p), p, said(q));
    return true;
  }
  // the talk is over: what it came to, in the past tense (true once they have parted). The one who began it says so too.
  FX.talked = (p, text) => { if (/^Had /.test(text)) p.say = text; note(p, text); if (p.gest) p.gest = undefined; };
  // (a word with somebody met on an errand: seen as a talk if they are beside me and free to stop, else said in passing)
  C.talkTo = (p, q) => talk(p, q, canTalk(q) && gapTo(q, spot(p)) < 3.4);
  Object.assign(C, { talkStep, canTalk, gapTo, spot, setWhy, talkPlaceOf: (p, q) => talkPlace(p, q) });      // (build 72: fireside.js)
  // one of the two is called away in the middle of it: the other's talk ends there and then, and they take up what they were at
  function untalk(p) {
    const x = C.living(p.task.talk); p.task.talk = 0; if (!x || !x.task || x.task.talk !== p.id) return; x.task.talk = 0;
    const t = x.task, st = t.steps[t.i]; if (st && st[0] === 'do' && (st[2] === 'talk' || st[2] === 'fight') && t.t1 > S.ms) { t.t1 = S.ms; wake(x, 0, S.ms); }
  }
  FX.say = (p, text) => { if (text === BOWL && p.task && p.task.k === 'eat') return FX.ladle(p); p.say = text; };      // (an older build's plan: the bowl is taken as the line is said)
  // --- arriving: the line a plan sets out with ("Going to ...") gives way, once there, to what they are doing there --------
  // Worked out from how things stand at that instant (positions read, nothing drawn at random, nobody moved). The same
  // step gives them their line back after a talk. ['fx', 'company', kind, ref] is the step CV1 will use to join them to a
  // conversation where they sit. Written into the mind only when it names somebody.
  const ARRIVED = { warm: 'Warming my hands at the fire.', indoors: 'Warming up indoors.', wood: 'Standing at the edge of the wood.', water: 'Sitting by the water.', crops: 'Looking over the corn.',
    flock: 'Looking over the flock.', store: 'Seeing what is left in the store.', well: 'Passing the time at the well.', sun: 'Lying in the grass at the edge of the green.', dry: 'Sitting indoors.' };
  FX.company = (p, kind, ref) => {
    const v = village(p.village); let s = ARRIVED[kind];
    if (kind === 'fire' || kind === 'eat') { if (!v) return; s = companyLine(p, v, seatedAt(v, p), kind === 'eat' ? 'Eating' : 'Sitting'); }
    else if (kind === 'drink') s = ref === 'well' ? 'Drinking at the well.' : 'Drinking at the water.';
    else if (ROWS[kind]) { s = rowLine(p, kind); stirDoor(p); }
    else if (kind === 'grave') { const d = C.anyone(ref); s = d ? `At ${d.name}'s grave.` : 'At the graves.'; }
    else if (kind === 'roof') { const b = p.in ? building(p.in) : null; if (!b || !C.WORKS[b.kind]) return; s = `Sitting in the ${C.WORKS[b.kind].word}.`; }      // (build 69: under the great roof)
    else if (kind === 'shelter') s = p.in ? 'Sheltering indoors from the wolves.' : 'Keeping away from the wolves.';
    else if (kind === 'storm') { s = p.in ? `Sheltering indoors from the ${S.weather.kind === 'storm' ? 'storm' : 'lightning'}.` : 'Out of doors, with nowhere to go in.'; C.shelIn(p); }      // (build 41)
    else if (kind === 'door') { s = doorLine(p); stirDoor(p); seenHome(p); }
    else if (kind === 'host') {                                            // (come out to the caller: the two talk)
      s = doorLine(p); stirDoor(p);
      if (!p.task.met) { p.task.met = 1; const x = C.living(p.task.with); if (beside(x, p) && x.task.with === p.id) { p.say = s; return talk(x, p, canTalk(x)); } }
    }
    else if (kind === 'step') {                                            // (come out on the step to a caller in the wet: a word, and back in)
      const x = C.living(p.task.with); s = x ? `At my door with ${callName(p, x)}.` : 'At my door.';
      if (!p.task.met) { p.task.met = 1; if (beside(x, p) && x.task.with === p.id) { p.say = s; return talk(x, p, canTalk(x)); } }
    }
    else if (kind === 'visit') { s = visitLine(p); stirDoor(p); }
    else if (kind === 'lesson') { const t = C.living(ref); s = t && t.task && t.task.k === 'teach' ? `Listening to ${callName(p, t)} teach.` : `${t ? callName(p, t) : 'The teacher'} has stopped teaching.`; }
    else if (kind === 'tale' && v && v.telling && (v.telling.debate || v.telling.moot)) { const t = C.living(ref), tg = v.telling, on = t && tg.by === ref && tg.until > S.t; s = tg.moot ? (on ? `At the moot of ${v.name}.` : 'The moot was over when I got there.') : on ? `Hearing ${callName(p, t)} out at the fire.` : 'It was over when I got there.'; }      // (build 71: a work put to the settlement, or its moot)
    else if (kind === 'tale' && v && v.telling && v.telling.report) { const t = C.living(ref), tg = v.telling; s = t && tg.by === ref && tg.until > S.t ? `Listening to ${callName(p, t)} tell ${tg.why.slice(8)}.` : 'The telling was over when I got there.'; }      // (build 43: one back from new ground, telling of it)
    else if (kind === 'tale') { const t = C.living(ref), tg = v && v.telling, tale = tg && C.taleOf(tg.tale); s = t && tale && tg.by === ref && tg.until > S.t ? `Listening to ${callName(p, t)} tell ${C.title(tale)}.` : 'The tale was over when I got there.'; }
    else if (kind === 'guest') { const u = village(ref); s = u ? `Come to ${u.name} for the ${C.gatherWord(u)}.` : null; }
    if (s == null) return;
    p.say = s; if (s.includes(' with ')) noteCompany(p, s);
    if ((kind === 'fire' || kind === 'eat') && v) keepApart(p, v);
    if (kind === 'fire' && v) peaceAt(p, v);
  };
  // (build 51) Peace made at the fire. One who sits down at their own village's fire, grown, warm-hearted (over 0.45) and
  // well, may make peace between two sitting there of whom one or both hold a grudge (regard under BAD), where each of the
  // two has reason to heed them (kin, husband or wife, a friend (regard over 0.3), an elder, or the one the village looks
  // to), and neither they nor the peacemaker think ill of the other. The worst grudge there is the one taken up; at most
  // one try in ten days at a fire (v.peaceT), not again for the same grudge within twenty days (rel.pz), and not every
  // time it could be. Whether it takes rests on how warm the peacemaker
  // is, how well the two think of them, whether they are an elder or the head, and how deep the grudge runs. Taken, each of
  // the two thinks better of the other (0.25), and the reason is kept ('peace', the line, the peacemaker). Seen: the
  // peacemaker turns to them and talks a while; a word over each of the two. Said: a line in the record, and in the minds
  // of all three. (tests listen: C.grudgeActs 'peace')
  const PEACE_K = new Set(['idle', 'social', 'warm']);
  // (build 58: in the middle of a talk with somebody: its talk or fight step is under way, or what it came to is still to
  // cross their mind before they go back to what they were at. The peacemaker waits for it to end, and so do the two:
  // a peace talked over one under way cut it short for one of them only, and the other was left thinking "Had a word with
  // Mive." of a talk Mive was no longer at (honest word-seen, year-long runs: every break was this))
  const midTalk = (q) => {
    const t = q.task; if (!t) return false;
    for (let i = t.i; i < t.steps.length; i++) { const s = t.steps[i]; if (s[0] === 'fx' && s[1] === 'talked') return true; if (s[0] === 'do') { if (s[2] !== 'talk' && s[2] !== 'fight') return false; if (i === t.i && t.t1 > S.ms) return true; } }
    return false;
  };
  function peaceAt(p, v) {
    if (p.age < ADULT || p.g.warm <= 0.45 || p.sick || S.t - (v.peaceT ?? -1e9) < 240 || !p.task || !PEACE_K.has(p.task.k) || midTalk(p)) return;
    const seated = seatedAt(v, p); if (seated.length < 2) return;
    const head = v.head === p.id, old = p.age > ELDER, by = new Map(); for (const x of seated) if (x.age >= ADULT) by.set(x.id, x);
    const heeds = (x) => { const r = x.rel[p.id]?.a ?? 0; return r >= 0 && (p.rel[x.id]?.a ?? 0) >= 0 && (r > 0.3 || kin(x, p) || x.spouse === p.id || head || old); };
    // (only two seated near enough to be talked with: both within 4.4 m of the peacemaker, so all three are seen at it)
    const near = (x) => (x.x - p.x) ** 2 + (x.z - p.z) ** 2 < 19.36;
    let pair = null, depth = 0;
    for (const x of by.values()) {
      if (!near(x) || !heeds(x) || midTalk(x)) continue;
      for (const id in x.rel) { const r = x.rel[id], a = r.a; if (a >= BAD || -a <= depth || S.t - (r.pz ?? -1e9) < 20 * DAY) continue; const y = by.get(+id); if (y && near(y) && heeds(y) && !midTalk(y)) { depth = -a; pair = [x, y]; } }
    }
    if (!pair || !chance(S, 0.2)) return;
    const [x, y] = pair, ax = x.rel[y.id]?.a ?? 0, ay = y.rel[x.id]?.a ?? 0, z = ay < ax ? y : x;
    v.peaceT = S.t; x.rel[y.id].pz = S.t;
    const took = chance(S, clamp(0.25 + 0.4 * p.g.warm + 0.3 * Math.min(x.rel[p.id]?.a ?? 0, y.rel[p.id]?.a ?? 0) + (old || head ? 0.1 : 0) - 0.4 * Math.max(0, depth - 0.3), 0.05, 0.9));
    const X = x.name, Y = y.name, e = emit('mend', took ? `${p.name} made peace between ${X} and ${Y} at the fire.` : `${p.name} tried to make peace between ${X} and ${Y} at the fire, but ${z.name} would not hear of it.`,
      { who: [p.id, x.id, y.id], v: v.id, x: p.x, z: p.z, because: [x.rel[y.id]?.badWhy?.[2], y.rel[x.id]?.badWhy?.[2]], w: took ? 2 : 1, d: { mend: ['peace', took ? 1 : 0], ...(badRec(x, y) ? { bad: badRec(x, y) } : {}) } });
    act50('peace', { p, x, y, took, ax, ay, e });
    if (took) { like(x, y, 0.25, ['peace', e, p.id]); like(y, x, 0.25, ['peace', e, p.id]); }
    const said = took ? `Made peace between ${X} and ${Y}.` : `Tried to make peace between ${X} and ${Y}. ${z.name} would not hear of it.`;
    note(p, said); note(x, took ? `${p.name} made peace between ${Y} and me.` : `${p.name} tried to make peace between ${Y} and me.`); note(y, took ? `${p.name} made peace between ${X} and me.` : `${p.name} tried to make peace between ${X} and me.`);
    C.flash.push({ p: p.id, icon: 'talk' }, { p: x.id, icon: 'talk' }, { p: y.id, icon: 'talk' });
    talkStep(p, 30, 'talk', said, x, null);
    for (const q of [x, y]) if (q.task && q.task.steps[q.task.i]) talkStep(q, 30, 'talk', `Hearing ${p.name} out.`, p, null);   // (the two talk back)
  }
  const act50 = (kind, o) => C.act50(kind, o);
  // (build 45) Sat down at the fire. One who chose a place apart from somebody sick says so, if they are there still. One
  // sitting by their own who is sick says why. And whoever sits within reach of one they know to be sick (sick.js R, 3 m),
  // not their own, gets up and moves to a place apart if there is one: one sick sitting down beside them, or they beside one
  // who sat down there after they chose their place. Only those at their ease move (sitting with the others, or warming).
  const SHIFTS = new Set(['social', 'warm']);
  const nearBy = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 9;
  function keepApart(p, v) {
    const t = p.task, fx = v.x + 0.5, fz = v.z + 0.5;
    if (t && t.apart) for (const id of t.apart) {
      const q = C.living(id), s = q && q.task && q.task.spot, held = !!s && s.length > 3 && s[0] === `seat:${v.id}`; if (!q || !C.knowsSick(p, q) || !(held || seatedHere(q, v, fx, fz))) continue;
      const a = held ? [s[2], s[3]] : pos(q); if ((p.x - a[0]) ** 2 + (p.z - a[1]) ** 2 >= 9) note(p, `Sitting apart from ${q.name}: ${C.sickSince(p, q)}.`);
    }
    if (p.sick && p.sick.s && C.knowsSick) {
      // (one sick sat down: those near who know it move, if they can)
      for (const q of S.people) if (q !== p && nearBy(p, q) && seatedHere(q, v, fx, fz) && C.knowsSick(q, p) && !kinWord(q, p)) stepAside(q, v);
    }
    for (const q of S.people) {
      if (q === p || !q.sick || !q.sick.s || !nearBy(p, q) || !seatedHere(q, v, fx, fz) || !C.knowsSick(p, q)) continue;
      const w = kinWord(p, q);
      if (w) { note(p, `Sitting by ${q.name} though ${C.sickSince(p, q)}: ${q.sex === 'f' ? 'she' : 'he'} is my ${w}.`); continue; }
      if (stepAside(p, v, true)) return;
    }
  }
  // (build 45) At work: one who takes up a job that somebody they know to be sick is at (the same job, as sick.js counts
  // working side by side), not their own, works where they can 3.2 m or more from them: each place in their plan closer to
  // where that one is, or is going, is moved straight away from it, if the ground there is of the same kind (the same
  // field, the same open grass). Those kept apart from, when any place was moved; else null.
  function workApart(p, v, k, j, steps) {
    let pts = null, who = null;
    for (const q of S.people) {
      if (!q.sick || !q.sick.s || q === p || q.gone || q.village !== v.id || !q.task || q.task.k !== k || q.task.j !== j || !C.knowsSick(p, q) || kinWord(p, q)) continue;
      const a = pos(q), l = pts || (pts = []); l.push([a[0], a[1], q]); for (let i = q.task.i; i < q.task.steps.length; i++) { const st = q.task.steps[i]; if (st[0] === 'go') l.push([st[1], st[2], q]); }
    }
    if (!pts) return null;
    const ok = (x, z, i0) => { if (!T.inside(x, z)) return false; const i = T.idx(x, z); if (L.kind[i] === WATER || L.occ[i] !== L.occ[i0]) return false; for (const a of pts) if ((a[0] - x) ** 2 + (a[1] - z) ** 2 < APART * APART) return false; return true; };
    for (const st of steps) {
      if (st[0] !== 'go' || !T.inside(st[1], st[2])) continue; let near = null, nd = APART * APART;
      for (const a of pts) { const d = (a[0] - st[1]) ** 2 + (a[1] - st[2]) ** 2; if (d < nd) { nd = d; near = a; } }
      if (!near) continue;
      const d = Math.sqrt(nd), ux = d > 0.01 ? (st[1] - near[0]) / d : 1, uz = d > 0.01 ? (st[2] - near[1]) / d : 0, i0 = T.idx(st[1], st[2]);
      for (const g of [APART + 0.1, APART + 0.6, APART + 1.2]) { const x = near[0] + ux * g, z = near[1] + uz * g; if (ok(x, z, i0)) { st[1] = x; st[2] = z; (who || (who = [])).includes(near[2]) || who.push(near[2]); break; } }
    }
    return who;
  }
  // (q sitting, or just sat down and about to: the time they meant to sit, or what is left of it, is sat out at the new place)
  // (one at a time: the new plan sets going at once, and one who reaches a place there and then sits down again (FX.company)
  // is not moved again within it: aside, while a move is being made)
  let aside = false;
  function stepAside(q, v, now = false) {
    if (aside) return false;
    aside = true; try { return stepAside1(q, v, now); } finally { aside = false; }
  }
  function stepAside1(q, v, now) {
    const t = q.task, st = t && t.steps[now ? t.i + 1 : t.i]; if (!t || deciding === q || !SHIFTS.has(t.k) || !st || st[0] !== 'do' || q.leg || q.asleep || q.in || q.io) return false;
    const left = now ? st[1] : Math.round((t.t1 - S.ms) / 1000); if (!(left > 60)) return false;
    const s = seat(q, v, 1.9, q.x, q.z); if (!(apartNext && apartNext[0] === q.id && apartNext[1] === S.ms)) { spotNext = null; apartNext = null; return false; }
    const who = apartNext[2].map(C.living).filter((x) => x && nearBy(q, x)), x = who[0]; if (!x) { spotNext = null; apartNext = null; return false; }
    const why = C.sickSince(q, x);
    planWhy = [[`sit apart from ${x.name}`, 0, why]];
    plan(q, t.k, [['go', ...s], ['face', v.x + 0.5, v.z + 0.5], ['fx', 'company', 'fire'], ['do', left, 'sit']], `Moving away from ${x.name}: ${why}.`);
    return true;
  }
  // (at: 'door', a caller sat down at a friend's door turning to whoever else is about there, the friend aside: the
  // household of whoever they call on, a neighbour at the next door, one passing; liked or not, as at any other door)
  // (two who came to blows within the hour do not turn to each other for a word: a good talk the moment the fight is over
  // would be thought of as just that, and what everyone saw was a fight)
  const sore = (p, q) => (!!p.blows && p.blows[0] === q.id && S.t - p.blows[1] < 1) || (!!q.blows && q.blows[0] === p.id && S.t - q.blows[1] < 1);
  FX.mingle = (p, at = '') => {
    // (only those a word can be had with: within talking distance, and able to stop for it; see canWord)
    const t = p.task, near = at === 'door' ? (t && t.with ? around(p, TALK_D, (q) => q.id !== t.with && q.age >= HELPS && wordable(p, q) && !sore(p, q)) : []) : around(p, TALK_D, (q) => q.age >= HELPS && wordable(p, q) && !sore(p, q)); settle(p);
    if (!near.length) { if (!at) p.need.social = clamp(p.need.social + 0.05); return; }
    // (whoever about they would most like a word with, as always, liked or not: who talks to whom is what makes friends
    // and quarrels; seen talking, both of them, when the other is beside them and free to stop, else a word in passing)
    // (at a friend's door the others about are not sought out, only met: a word is had with one of them, the best of them
    // weighed as ever, from all within 5 m, as when a call comes to nothing. A friend seen out of doors within sight is
    // gone over to, not looked for at home, so fewer calls come to nothing than in build 19; the word had at the door
    // once sat down makes up those words. Only the household sitting out there was weighed in round 2: a caller met the
    // one of them they could not abide every time they called, and quarrels came a third more often than in build 19;
    // weighed among all about, as build 19 weighed a caller turned away, they come about as often as they did)
    const free = p.age >= ADULT && !p.spouse && !p.betrothed;
    // (build 51: one held a grudge against counts twice as ill: kept away from, mostly, not always)
    const q = best(near, (x) => { const a = p.rel[x.id]?.a ?? 0; return a + (a < BAD ? a : 0) + (x.id === p.spouse ? 0.5 : 0) + (free && x.age >= ADULT && !x.spouse && x.sex !== p.sex && !kin(p, x) && Math.abs(p.age - x.age) < 16 ? 0.9 : 0) + rnd(S) * 0.8; });
    talk(p, q, canTalk(q) && gapTo(q, spot(p)) < 3.4);
  };
  // --- calling on a friend -------------------------------------------------------------------------
  // Knock first. A friend in and free comes out to their own door and the two sit there together; one already sitting out
  // at their door is sat down with; otherwise the call is short: "Nena was not at home." (or asleep, or could not come
  // out, or was busy), a moment's pause, and then something else. The caller holds who they came to (task.with), the
  // one at home is hosting (task.host) and may have more than one caller at once; whoever is named in a line is there
  // that instant. When a caller goes, the host's line is worked out again; when the host goes, the call is over.
  const hostFree = (q) => !q.asleep && !q.sick && q.need.warm > 0.35 && (!q.task || q.task.k === 'idle' || q.task.k === 'social' || (q.task.k === 'warm' && q.need.warm > 0.6));
  const beside = (x, me) => !!x && !x.gone && !!x.task && !x.in && !x.io && !x.leg && gapTo(x, spot(me)) < 3.4;
  const atDo = (x) => { const st = x.task && x.task.steps[x.task.i]; return !!st && st[0] === 'do'; };
  const doorKey = (q) => { const s = q.task && q.task.spot; return s && s[0].startsWith('door:') ? s[0] : null; };
  // (the places where people pass the time side by side, lying in the sun at the edge of the green, sitting on the bank, at
  // the well, looking over the corn or the store, standing at the edge of the wood, are kept the same way: those beside one
  // another at the same thing name one another, whatever place each holds there, a place in the row or one beside a friend
  // gone over to (by:<id>, see besideAt); see rowLine)
  const ROWS = { sun: 'Lying in the grass at the edge of the green', water: 'Sitting by the water', well: 'Passing the time at the well', crops: 'Looking over the corn',
    store: 'Seeing what is left in the store', wood: 'Standing at the edge of the wood' };
  const stirDoor = (q) => { const s = q.task && q.task.spot; if (s && s[0].startsWith('door:')) doorsStirred.add(s[0]); const k = companyOf(q); if (ROWS[k]) doorsStirred.add(`row:${k}`); };
  // who sits at my door with me: whoever holds a place at the same door (my own household, a caller), seated beside me
  // this instant
  // (folk: those at that door this instant, holding a place at it and at something done in place there: see doorFolk)
  const doorFolk = (k) => { const o = []; for (const c of S.people) { const t = c.task, s = t && t.spot; if (s && s[0] === k && !c.gone && !c.leg && atDo(c)) o.push(c); } return o; };      // (k is a door's key: see doorKey)
  // (those sitting at the same door beside me, the one named first first, then by how much I like them: up to three by name)
  // (one at a place of that door inside the ring round the fire is at the fire, and named by the fire's lines: see atRing)
  const near34 = (x, me) => !!x && !x.gone && !!x.task && !x.in && !x.io && !x.leg && (x.x - me[0]) ** 2 + (x.z - me[1]) ** 2 < 11.6 && gapTo(x, me) < 3.4;      // (beside, with where I am already worked out; the plainly far ruled out first, then measured as ever)
  const doorWith = (q, folk, first = null) => { const k = doorKey(q); if (!k) return []; const me = spot(q); return (folk || doorFolk(k)).filter((c) => c !== q && near34(c, me) && !atRing(c)).sort((a, b) => (b === first) - (a === first) || (q.rel[b.id]?.a ?? 0) - (q.rel[a.id]?.a ?? 0) || a.id - b.id); };
  const names3 = (o, p) => listed(o.length <= 3 ? o.map((x) => callName(p, x)) : [callName(p, o[0]), callName(p, o[1]), `${num(o.length - 2)} others`]);      // (as p names them: see callName)
  // (lying in the sun, sitting by the water, at the well...: whoever is at the same thing beside me, within 3.4 m, there and
  // at it, up to three by name; one on the bank drawing water or fishing is at something else)
  const rowFolk = (kind) => { const o = []; for (const c of S.people) if (!c.gone && !c.leg && !c.in && !c.io && atDo(c) && companyOf(c) === kind) o.push(c); return o; };
  function rowLine(q, kind, folk = null) {
    const me = spot(q), o = (folk || rowFolk(kind)).filter((c) => c !== q && near34(c, me)).sort((a, b) => (q.rel[b.id]?.a ?? 0) - (q.rel[a.id]?.a ?? 0) || a.id - b.id);
    return o.length ? `${ROWS[kind]} with ${names3(o, q)}.` : `${ROWS[kind]}.`;
  }
  // (one whose place at the door is inside the ring round the fire is sitting by the fire, and says so, as the fire's lines do)
  const ringLine = (q) => { const v = village(q.village); return companyLine(q, v, seatedAt(v, q)); };
  // (a door seat outside that ring but within 6 m of the hearth is at the door and near the fire, as the end of a bench out
  // there is: said so, the fire burning or out, and those round it not named, being at the fire and not at the door)
  const nearFire = (q) => { const v = village(q.village), s = spot(q); return v && (s[0] - v.x - 0.5) ** 2 + (s[1] - v.z - 0.5) ** 2 < 36 ? (v.fuel > 0 ? ', near the fire' : ', near the hearth') : ''; };
  function doorLine(q, folk = null) { if (atRing(q)) return ringLine(q); const o = doorWith(q, folk), nf = nearFire(q); return o.length ? `Sitting at my door with ${names3(o, q)}${nf}.` : `Sitting at my own door${nf}.`; }
  // a caller names everyone sitting at the door with them, the friend they came to first (while that friend is out to them)
  const visitLine = (p, folk = null) => {
    if (atRing(p)) return ringLine(p);
    const t = p.task, x = t && t.with ? C.living(t.with) : null, f = C.anyone(t && t.friend), whose = f ? `${callName(p, f)}'s` : 'a friend\'s';
    const o = doorWith(p, folk, x && x.task && x.task.host ? x : null), nf = nearFire(p); return o.length ? `Sitting at ${whose} door with ${names3(o, p)}${nf}.` : `Sitting at ${whose} door${nf}.`;
  };
  // the host has gone in or off: each caller sees so, and after a moment's pause thinks again ("Ivo went off.", "Ivo went
  // in.": what was seen, not why; nothing is said of one who has died: the village knows that otherwise)
  function parted(c, h) {
    const t = c.task, said = h.gone ? '' : wentOff(h, c), k = 5 + (c.id % 6); t.with = 0;
    // (in the middle of a word with somebody else at the door: that ends here too, for both, and what it came to is thought now)
    if (t.talk) { untalk(c); for (let i = t.i; i < t.steps.length; i++) if (t.steps[i][0] === 'fx' && t.steps[i][1] === 'talked') { FX.talked(c, t.steps[i][2]); break; } }
    if (said) note(c, said); c.say = said;
    if (atDo(c) && t.t1 > S.ms) { const was = satAt(c); t.steps.splice(t.i, t.steps.length, ['do', k, 'idle']); t.t0 = S.ms; t.t1 = S.ms + k * 1000; c.act = 'idle'; wake(c, 0, t.t1); sat(c, was, c.village); }
    else t.steps.splice(t.i + 1, t.steps.length, ['do', k, 'idle']);
  }
  // somebody sat down at a door or got up from it: the lines of those seated there are worked out again (words only)
  function doorLines(k) {
    if (k.startsWith('row:')) { const kind = k.slice(4), folk = rowFolk(kind); for (const c of folk) if ((c.say || '').startsWith(ROWS[kind])) c.say = rowLine(c, kind, folk); return; }
    const folk = doorFolk(k);
    for (const c of folk) { if (atRing(c)) continue; if (/^Sitting at my (?:own )?door/.test(c.say || '')) c.say = doorLine(c, folk); else if (c.task.friend && /^Sitting at .+ door/.test(c.say || '')) c.say = visitLine(c, folk); }      // (one inside the ring round the fire: the fire's lines have them)
  }
  // (the host's line, and the others' at that door, are worked out again at the end of the moment: see leave)
  // (the host's plan has ended: whether the call is over is known only once their next plan is made, at the end of the
  // moment, see settlePartings)
  function unvisit(p) {
    const t = p.task;
    if (t.host) { t.host = 0; t.with = 0; for (const c of S.people) if (c !== p && !c.gone && c.task && c.task.with === p.id) partings.push([c, c.task, p]); return; }
    const x = t.with ? C.living(t.with) : null; t.with = 0; if (x && x.task && x.task.with === p.id) x.task.with = 0;      // (a caller going: the host no longer waits on them)
  }
  // The host's next plan is made: one who goes off, or in, has gone ("Ivo went off."); one who stays where they were, sitting
  // on at the same door or standing there a moment, is still there, and the visit goes on (they host it still). Words and
  // who is with whom only: nothing is drawn at random, nobody is moved.
  function leaving(h, c) {
    if (h.gone || h.in || h.io || !h.task) return true;
    const t = h.task; let to = null;
    for (let i = t.i; i < t.steps.length; i++) { const st = t.steps[i]; if (st[0] === 'in' || st[0] === 'out') return true; if (st[0] === 'go' && !to) to = [st[1], st[2]]; }
    const at = spot(c), here = h.leg ? [h.leg[3], h.leg[4]] : spot(h);
    return gap(here, at) >= 3.4 || (!!to && gap(to, at) >= 3.4);
  }
  // (how they went, as one left behind saw it: indoors, or through their door with no more than a few steps first; else off)
  // (off: where they are, or where their walk takes them before they stop at something, is 8 m or more from the one left;
  // a few steps, to the jar by the door, is stepping away, in plain sight)
  function wentOff(h, c) {
    let inn = !!h.in || (!!h.io && h.io[1] > 0);
    const t = h.task; if (!inn && t) { const at = spot(h); for (let i = t.i; i < t.steps.length; i++) { const st = t.steps[i]; if (st[0] === 'in') { inn = true; break; } if (st[0] === 'go' && gap([st[1], st[2]], at) >= 4) break; } }
    if (inn) return `${h.name} went in.`;
    return `${h.name} ${farOff(h, c) ? 'went off' : 'stepped away'}.`;
  }
  const farOff = (h, c) => {
    const me = spot(c); if (gap(spot(h), me) >= 8 || (h.leg && gap([h.leg[3], h.leg[4]], me) >= 8)) return true;
    // (their first walk, after whatever moment they stand first, or the step out of their door that begins it: where it
    // takes them before they stop at something)
    let walked = false; const t = h.task; if (t) for (let i = t.i; i < t.steps.length; i++) { const st = t.steps[i]; if (st[0] === 'go') { walked = true; if (gap([st[1], st[2]], me) >= 8) return true; continue; } if (st[0] === 'face' || st[0] === 'fx' || (st[0] === 'out' && !walked)) continue; if (walked || st[0] === 'in' || st[0] === 'out') break; }
    return false;
  };
  function settlePartings() {
    for (const [c, ct, h, kept] of partings.splice(0)) {
      if (kept) { if (c.gone || c.asleep || c.task !== ct || h.gone) continue; const s = leaving(h, c) ? wentOff(h, c) : `${h.name} stopped seeing to me.`; note(c, s); c.say = s; continue; }      // (one kept: see broke)
      if (c.gone || c.task !== ct || ct.with !== h.id) continue;           // (already called away, or gone on to something else)
      if (leaving(h, c)) { parted(c, h); continue; }
      const ht = h.task; ht.host = 1; if (!ht.with) ht.with = c.id; stirDoor(c); stirDoor(h);
    }
  }
  // --- a friend in plain sight -------------------------------------------------------------------
  // A person knows what they can see: one awake and out of doors within 30 m by day, 15 m in the dark (sight()). A friend in
  // sight is not looked for at home.
  // At ease somewhere (sitting by the fire, by the water, at the well...), they are gone over to: a seat by them at the
  // fire, or a place beside them, and a word there (both seen to talk when both are free), and a while spent there; at
  // their own door, they are called on there; busy, walking, or off with somebody else, they are let be. One waiting at a
  // friend's door who sees them come into sight gets up and goes to them. ("X was not at home." is said only of one not
  // in sight.)
  const inSight = (q, at) => !!q && !q.gone && !q.asleep && !q.in && !q.io && q.age >= WALKS && gapTo(q, at) < sight() + 1e-4;
  // (the place a plan took them to, from its arrival step: 'fire', 'water', 'well', 'door', ...; '' when it had none)
  const companyOf = (q) => { const t = q.task; if (!t || q.leg) return ''; for (let i = Math.min(t.i, t.steps.length - 1); i >= 0; i--) { const s = t.steps[i]; if (s[0] === 'fx' && s[1] === 'company') return s[2]; } return ''; };
  const PLACE = { water: 'sitting by the water', well: 'at the well', crops: 'looking over the corn', store: 'at the store', wood: 'at the edge of the wood', eat: 'eating by the fire', warm: 'warming at the fire' };
  const BESIDE = new Set(['water', 'well', 'crops', 'store', 'wood']), ATFIRE = new Set(['fire', 'eat', 'warm']);
  // (settled at something done in place that a word can break into, and with nobody else: not calling on somebody, not at
  // somebody else's door)
  const joinable = (q, h) => settledAt(q) && TALKS.has(q.task.k) && STILL.has(q.act) && !(q.task.with && !q.task.host) && (!doorKey(q) || doorKey(q) === `door:${h.id}`);
  // where they are, in the words of the reason ("Rurin was a friend, and she was sitting by the water"). One holding a
  // seat at their own door is sitting out at it, whatever brought them there (sat out to be seen, or keeping a caller
  // company there): not "not far off", which left out the door they were plainly to be found at.
  function placeOf(q) {
    const k = companyOf(q), v = village(q.village), he = q.sex === 'f' ? 'she' : 'he', h = doorKey(q) && home(q);
    if (q.leg) return `${he} was out walking`;
    if (atRing(q)) return `${he} was sitting ${v && v.fuel > 0 ? 'by the fire' : 'at the hearth'}`;      // (a place at a door inside the ring round the fire: at the fire, as their own line says)
    if (k === 'door' || (h && doorKey(q) === `door:${h.id}`)) return `${he} was sitting out at ${q.sex === 'f' ? 'her' : 'his'} door`;
    if (k === 'fire') return `${he} was sitting ${v && v.fuel > 0 ? 'by the fire' : 'at the hearth'}`;
    return PLACE[k] ? `${he} was ${PLACE[k]}` : `${he} was not far off`;
  }
  // a place beside them, a stride off, on ground that can be stood on, held like any other place
  function besideAt(p, q, a = spot(q)) {
    const open = []; for (let k = 0; k < 6; k++) { const x = a[0] + HEX[k][0] * 1.1, z = a[1] + HEX[k][1] * 1.1; if (roomAt(x, z)) open.push([k, x, z]); }
    return open.length ? claim(p, `by:${q.id}`, byNear(open, p.x, p.z)) : null;
  }
  // The plan: at the fire, a seat as near them as there is one, and a while sitting there; at one of the places in BESIDE,
  // the place beside them, and a while there doing as they do; anywhere else, beside them, a word, and no more. (tries:
  // how many times more they will go after one who has moved on and is still in sight; set when they came into sight of
  // someone waiting at their door, who goes back and knocks if they went in at home)
  // (one walking is gone over to where their walk ends, if that is near where they are now and in sight of me: so whoever I
  // go over to is never far from where I am going; see FX.call)
  const walkEnd = (q) => { const t = q.task, st = q.leg && t && t.steps[t.i]; return st && st[0] === 'go' ? [st[1], st[2]] : null; };
  const metWalking = (q, me) => { const e = walkEnd(q); return !!e && gap(e, spot(q)) <= 7 && gap(e, me) < sight() ? e : null; };
  function goOver(p, q, h, np = '', tries = 0, secs = 0) {
    const v = village(p.village), k = companyOf(q), a = q.leg ? metWalking(q, spot(p)) : spot(q); if (!v || !a) return false;
    if (S.weather.kind !== 'clear' && (ATFIRE.has(k) || atRing(q) || (BESIDE.has(k) && q.act === 'sit'))) return false;      // (not to sit out with them in the wet: see leisure)
    const after = tries ? [h.id, tries, secs] : [];
    if (ATFIRE.has(k) || atRing(q)) {
      const where = v.fuel > 0 ? 'by the fire' : 'at the hearth', s = seat(p, v, 2.3, a[0], a[1]);
      return plan(p, 'idle', [['go', ...s], ['face', v.x + 0.5, v.z + 0.5], ['fx', 'company', 'fire'], ['fx', 'meet', q.id, 'fire', ...after], ['do', secs || between(S, 600, 1800), 'sit']], `${np}Going over to sit with ${q.name} ${where}.`);
    }
    const b = besideAt(p, q, a); if (!b) return false;
    const stay = BESIDE.has(k) ? [['fx', 'company', k], ['fx', 'meet', q.id, k, ...after], ['do', secs || between(S, 300, 900), q.act === 'sit' ? 'sit' : 'idle']] : [['fx', 'meet', q.id, '', ...after]];
    return plan(p, 'idle', [['go', b[1], b[2]], ['face', a[0], a[1]], ...stay], `${np}Going over to ${q.name}.`);
  }
  // --- walking out together (build 34) ------------------------------------------------------------------------------------
  // (one being courted can be gone to for a walk: out of doors, settled at their ease (sitting or standing about at
  // something of their own, not on a call nor kept by another's plan), awake and well)
  const courtFree = (q) => !q.gone && !q.asleep && !q.in && !q.io && !q.leg && !q.sick && !!q.task && TALKS.has(q.task.k) && STILL.has(q.act) && !q.task.with && !q.task.held && !q.task.holds && q.need.food > 0.2 && q.need.thirst > 0.2;
  // Beside the one I am courting: if they are still there and free, the two of us walk out together, side by side from
  // where we stand, down to the water by day (the landing, two places on the bank side by side) or to the fire after
  // dark (two seats side by side), and sit there together a while (FX.walked ends it, for me: the walk is counted)
  FX.court = (p, id) => {
    const q = C.living(id), v = village(p.village), ct = C.courtOf(p); settle(p);
    if (!q || !ct || C.courtOf(q) !== ct || !v) return;
    if (q.in || q.io || q.asleep || gapTo(q, spot(p)) >= 3.4) { note(p, q.in ? `${q.name} had gone in.` : `${q.name} had gone off.`); return; }
    if (!courtFree(q) || S.weather.kind !== 'clear') { note(p, `${q.name} was busy.`); return; }
    const fire = sun().dark || !C.landing(v); if (fire && !(v.fuel > 0)) { talk(p, q, beside(q, p) && canTalk(q)); return; }
    const secs = between(S, 900, 1800), k = fire ? 'fire' : 'water', how = fire ? 'to sit by the fire' : 'down to the water';
    const sp = fire ? seat(p, v, 2.3) : (() => { const w = C.toWater(p, v); return w ? [w.x, w.z, w.fx, w.fz] : null; })(); if (!sp) { talk(p, q, beside(q, p) && canTalk(q)); return; }
    const fx = fire ? [v.x + 0.5, v.z + 0.5] : [sp[2], sp[3]];
    plan(p, 'idle', [['go', sp[0], sp[1]], ['face', ...fx], ['fx', 'company', k], ['do', secs, 'sit'], ['fx', 'walked', q.id]], `Walking out with ${q.name}, ${how}.`);
    const sq = fire ? seat(q, v, 2.3, sp[0], sp[1]) : (() => { const w = C.toWater(q, v); return w ? [w.x, w.z, w.fx, w.fz] : null; })();
    if (!sq) return;
    plan(q, 'idle', [['go', sq[0], sq[1]], ['face', ...(fire ? fx : [sq[2], sq[3]])], ['fx', 'company', k], ['do', secs + 90, 'sit']], `Walking out with ${p.name}, ${how}.`);
    setWhy(q, [[`walk out with ${p.name}`, 0, `${p.name} came to walk out with me`]]);
    C.flash.push({ p: p.id, icon: 'heart' }, { p: q.id, icon: 'heart' });
  };
  // (build 51) Beside the one I came to blows with, to say sorry: if they are still there and free to stop, I say it, and
  // they take it or not (the warmer they are and the better they think of me, the likelier; kin and husband or wife more
  // so). Taken, each thinks better of the other (0.3 and 0.2; the reason kept, 'sorry' and the fight). Seen: the two talk a
  // while. Said: a line in the record, and in both minds. Either way it is said once (p.sorry is let go).
  FX.sorry = (p, id) => {
    const y = C.living(id), so = p.sorry; settle(p); if (!y || !so || so[0] !== id) return;
    if (y.in || y.io || y.asleep || gapTo(y, spot(p)) >= 3.4) { note(p, y.in ? `${y.name} had gone in.` : `${y.name} had gone off.`); return; }
    if (!canTalk(y)) { note(p, `${y.name} was busy.`); return; }
    p.sorry = undefined;
    const ay = y.rel[p.id]?.a ?? 0, took = chance(S, clamp(0.3 + 0.45 * y.g.warm + 0.4 * (ay + 0.3) + (kin(p, y) || y.spouse === p.id ? 0.2 : 0), 0.05, 0.95)), he = y.sex === 'f' ? 'she' : 'he';
    const e = emit('mend', took ? `${p.name} said sorry to ${y.name} for their fight, and ${y.name} took it.` : `${p.name} said sorry to ${y.name} for their fight, but ${y.name} would not hear it.`,
      { who: [p.id, y.id], v: p.village, x: p.x, z: p.z, because: [so[2]], w: took ? 2 : 1, d: { mend: ['sorry', took ? 1 : 0], ...(badRec(p, y) ? { bad: badRec(p, y) } : {}) } });
    act50('sorry', { p, y, took, ay, f: so[2], e });
    if (took) { like(y, p, 0.3, ['sorry', e, so[2]]); like(p, y, 0.2, ['forgiven', e, so[2]]); }
    C.flash.push({ p: p.id, icon: 'talk' }, { p: y.id, icon: 'talk' });
    talkStep(p, 12, 'talk', `Saying sorry to ${callName(p, y)}.`, y, took ? `Said sorry to ${callName(p, y)} for our fight, and ${he} took it.` : `Said sorry to ${callName(p, y)} for our fight, but ${he} would not hear it.`);
    talkStep(y, 12, 'talk', `Hearing ${callName(y, p)} out.`, p, took ? `${callName(y, p)} said sorry for our fight. I took it.` : `${callName(y, p)} said sorry for our fight. I would not hear it.`);
  };
  // the walk sat out: if they are still beside me it counts, and we have a word before we part
  FX.walked = (p, id) => {
    const q = C.living(id); settle(p); if (!q) return;
    if (q.in || q.io || q.asleep || gapTo(q, spot(p)) >= 3.4) { note(p, q.in ? `${q.name} had gone in.` : `${q.name} had gone off.`); return; }
    C.courtWalk(p, q); talk(p, q, beside(q, p) && canTalk(q));
  };
  // there: a word with them if they are still beside me (both seen to talk if they are free to), nothing to say if they sit
  // on at the fire further round; and if they have gone, so it is found ("Rurin had gone off.")
  FX.meet = (p, id, kind = '', hid = 0, tries = 0, secs = 0) => {
    const q = C.living(id); settle(p); if (!q) return;
    if (!q.in && !q.io && !q.asleep && gapTo(q, spot(p)) < 3.4) { if (talk(p, q, beside(q, p) && canTalk(q)) === false) note(p, `${q.name} was busy.`); return; }      // (still by me: a talk if they are free to stop, else a word if they can stop for one, both seen; or they are busy)
    const v = village(p.village);
    if (kind === 'fire' && v && seatedHere(q, v, v.x + 0.5, v.z + 0.5)) return;
    const h = hid ? building(hid) : null;
    if (tries > 0 && h && q.in === hid && !q.io) return knock(p, q, h, secs);
    if (tries > 0 && h && inSight(q, spot(p)) && joinable(q, h) && goOver(p, q, h, '', tries - 1, secs) !== false) { setWhy(p, [[`go over to ${q.name}`, 0, `I saw ${q.name} ${placeOf(q).replace(/^s?he was /, '')}`]]); return; }
    note(p, q.in ? `${q.name} had gone in.` : `${q.name} had gone off.`);
  };
  // q sets off for somewhere (st: the walk): whoever is on their way over to them and sees them go elsewhere stops there and
  // then and takes it as it is (FX.meet: a word if they are passing close, else "Asa had gone off.", or after them again if
  // they settle in sight), rather than walking on to where q was. A walk that ends near where the comer was going (a
  // stride along the bank, to the next seat) is let be. (Reads positions; the comer's walk is ended where it has got to.)
  function goneOff(q, st) {
    for (const c of S.people) {
      const t = c.task; if (!c.leg || c.gone || !t || c === q) continue;
      const go = t.steps[t.i]; if (!go || go[0] !== 'go') continue;
      let j = t.i + 1; while (j < t.steps.length && !(t.steps[j][0] === 'fx' && t.steps[j][1] === 'meet')) j++;
      const m = t.steps[j]; if (!m || m[2] !== q.id || Math.hypot(st[1] - go[1], st[2] - go[2]) < 4.5) continue;
      halt(c); t.path = null; t.steps.splice(t.i, t.steps.length, m); wake(c, 0, S.ms);
    }
  }
  // (back to their door, they having gone in at home: a knock, as at first)
  const knock = (p, q, h, secs) => { const d = atDoor(p, h, true), dd = door(h); if (!d) return; plan(p, 'idle', [['go', d[0], d[1]], ['face', dd[0], dd[1]], ['fx', 'call', q.id, h.id, secs || between(S, 600, 1800), 0, 0]], `Calling on ${q.name}.`); setWhy(p, [[`call on ${q.name}`, 0, `${q.name} had gone in at home`]]); };
  // Who waits at whose door, by the friend waited for: so that one coming into sight can be seen to at that instant. Kept
  // only to know whom to tell: worked out afresh from the plans when a world is loaded (see below), checked against the plan
  // before it is used, and gone through by the waiter's number, so that a world goes on the same however it was kept.
  // (waiting: declared with the other things settled at the end of a moment)
  const waitsFor = (c) => { const t = c.task; if (!t || c.gone) return 0; const st = t.steps[t.i], nx = t.steps[t.i + 1]; return st && st[0] === 'do' && nx && nx[0] === 'fx' && nx[1] === 'call' && nx[6] ? nx[2] : 0; };
  const waitOn = (c, id) => { const l = waiting.get(id); if (!l) waiting.set(id, [c.id]); else if (!l.includes(c.id)) { l.push(c.id); l.sort((a, b) => a - b); } };
  // When somebody walking, or coming out of doors, comes within sight of where c sits (ms), or null: from their walk as it
  // stands (a walk is a straight line between two moments). The first whole millisecond after they cross into sight.
  function sightAt(q, c) {
    if (q.gone || q.asleep || q.in || q.io || q.age < WALKS) return null;
    const g = q.leg, R2 = sight() ** 2, ex = (g ? g[0] : q.x) - c.x, ez = (g ? g[1] : q.z) - c.z;
    if (!g) return ex * ex + ez * ez < R2 ? S.ms : null;
    const dx = g[3] - g[0], dz = g[4] - g[1], A = dx * dx + dz * dz, B = 2 * (dx * ex + dz * ez), K = ex * ex + ez * ez - R2, f = clamp((S.ms - g[2]) / (g[5] - g[2]));
    if ((ex + dx * f) ** 2 + (ez + dz * f) ** 2 < R2) return S.ms;
    const D = B * B - 4 * A * K; if (!(A > 0) || D < 0) return null;
    const f1 = (-B - Math.sqrt(D)) / (2 * A); if (f1 < f || f1 > 1) return null;
    return Math.floor(g[2] + f1 * (g[5] - g[2])) + 1;
  }
  // (walking home to the door at, of building hid: their walk ends by it, or they go in at it when it ends)
  const homeward = (q, hid, at) => { const t = q.task, st = q.leg && t && t.steps[t.i], nx = t && t.steps[t.i + 1]; return !!st && st[0] === 'go' && (gap([st[1], st[2]], at) < 3.4 || (!!nx && nx[0] === 'in' && nx[1] === hid)); };
  // q has set off, or come out of doors: whoever waits at their door and will see them is woken as they come into sight;
  // one who saw them coming home is woken as soon as they are not (they have got there, or turned off somewhere else)
  function watchFor(q) {
    const l = waiting.get(q.id); if (!l) return;
    for (let i = 0; i < l.length; i++) {
      const c = C.living(l[i]); if (!c || waitsFor(c) !== q.id || !(c.task.t1 > S.ms)) { l.splice(i--, 1); continue; }
      if (c.task.coming === q.id) { const nx = c.task.steps[c.task.i + 1]; if (!homeward(q, nx[3], spot(c))) { c.task.t1 = S.ms; wake(c, 0, S.ms); } continue; }
      const at = sightAt(q, c); if (at != null && at < c.task.t1) { c.task.t1 = at; wake(c, 0, at); }
    }
    if (!l.length) waiting.delete(q.id);
  }
  C.watchFor = (q) => { if (waiting.size) watchFor(q); };
  // A wait at the friend's door taken up again after a word with somebody there: while the word was had nobody watched for
  // the friend (it was a talk, not a wait), so they are looked for afresh, as when the wait began. True if they are to be
  // seen to now: come into sight meanwhile, or, one seen coming home, no longer coming. (Reads positions only.)
  function rewait(p, t, nx) {
    const q = C.living(nx[2]); if (!q) return false; waitOn(p, q.id);
    if (t.coming === q.id) return !homeward(q, nx[3], spot(p));
    const at = sightAt(q, p); if (at == null || at >= t.t1) return false;
    if (at > S.ms) { t.t1 = at; return false; }
    return inSight(q, spot(p));
  }
  // (one come home, going in at their door or sitting out at it, is seen by whoever sits there waiting for them, and the
  // call goes on there and then rather than at the next minute's look)
  // Who one has seen asleep, and when: going in at a door, or coming out of it, one sees who is asleep in there and who is
  // not; a friend found asleep at home is let sleep, not called on, until that night is over or, by day, for four hours
  // (see leisure). Being with them awake since puts it right: seen awake in a house, seen to get up there (wokeIn), a word
  // with them (see chat), or tending them awake (C.sawAwake, work.js FX.heal).
  function sawIn(p, b) {
    if (p.asleep) return;
    for (const q of S.people) { if (q === p || q.gone || q.in !== b.id) continue; if (q.asleep) (p.slept || (p.slept = {}))[q.id] = S.t; else if (p.slept && p.slept[q.id] != null) delete p.slept[q.id]; }
    if (p.slept) for (const k in p.slept) if (S.t - p.slept[k] > 16) delete p.slept[k];
  }
  // (one who gets up under a roof is seen to by whoever is awake under it then: no longer taken to be asleep, whether they
  // stay in or go out, and they may be called on. Repair round of build 24: a healer who saw her patient get up and go out,
  // and tended her awake out of doors, still counted four hours from the moment she had come in and found her asleep)
  function wokeIn(p) { if (!p.in) return; for (const o of S.people) if (o !== p && o.slept && o.slept[p.id] != null && o.in === p.in && !o.asleep && !o.gone) delete o.slept[p.id]; }
  C.sawAwake = (p, q) => { if (p.slept && p.slept[q.id] != null && !q.asleep && !p.asleep) delete p.slept[q.id]; };
  // (still taken to be asleep: seen so within four hours; or seen so in the night, and it is not yet an hour past the sunrise
  // that ends that night)
  const stillAsleep = (t) => { if (S.t - t < 4) return true; const d = Math.floor(t / 24), h = t - d * 24, up = sunrise(d % 365), end = h >= sunset(d % 365) ? (d + 1) * 24 + sunrise((d + 1) % 365) : h < up ? d * 24 + up : -1; return end >= 0 && S.t < end + 1; };
  function seenHome(p) {
    for (const c of S.people) {
      const t = c.task; if (!t || t.friend !== p.id || c.gone || c.leg) continue;
      const st = t.steps[t.i], nx = t.steps[t.i + 1]; if (st && st[0] === 'do' && nx && nx[0] === 'fx' && nx[1] === 'call' && nx[6] && t.t1 > S.ms) { t.t1 = S.ms; wake(c, 0, S.ms); }
    }
  }
  // (one not at home, and not in sight, is waited for a while at their door, as callers always did, looked for again each
  // minute and seen at once if they come home or into sight: they may come home, or come and sit out at their door, and the
  // call goes on from there, or come into sight elsewhere and be gone to; if not, "Waited, but Nena did not come.")
  // (the visit: a word with whoever else sits at the friend's door with us as we sit down, and a while there)
  const visitSteps = (secs) => [['fx', 'company', 'visit'], ['fx', 'mingle', 'door'], ['do', secs, 'sit']];
  FX.call = (p, id, hid, secs, wait = 0, waited = 0) => {
    const q = C.living(id), h = building(hid), t = p.task; settle(p); t.coming = 0;
    // (a call planned by an older build, already sat down at the door: it goes on as one planned now would, with a visit of
    // a quarter of an hour and no waiting; a word through a shut door was had then, with nobody seen to have it)
    if (secs == null) return FX.call(p, id, hid, 900, 0, 0);
    // (no visit: a moment's pause, and a word with whoever is about, as before)
    const cut = (said) => { note(p, said); p.say = said; t.steps.splice(t.i + 1, t.steps.length, ['do', 5 + (p.id % 6), 'idle']); stirDoor(p); FX.mingle(p); };      // (standing a moment at that door: those sitting there name them)
    if (!q || !h) return cut(`${C.anyone(id)?.name ?? 'My friend'} was not at home.`);
    const me = spot(p); t.friend = q.id;
    // (in their own doorway, coming out or going in: at home, and seen to be; a moment, and the call goes on as they are then)
    if (q.io && q.io[0] === hid) { t.steps.splice(t.i + 1, t.steps.length, ['do', Math.max(1, q.io[3] - S.ms) / 1000, 'idle'], ['fx', 'call', id, hid, secs, wait, waited]); return; }
    if (q.in === hid && !q.io) {                                            // in: they come out, if they can
      if (q.asleep) { (p.slept || (p.slept = {}))[q.id] = S.t; return cut(`${q.name} was asleep.`); }      // (and let sleep: see sawIn)
      // (in rain, snow or a storm nobody comes out to sit at the door: the friend comes into the doorway and out onto the
      // step, the two have a word there, and the friend goes back in out of the wet; the caller is left at the door and
      // goes on their way, "Nena went in.", see settlePartings)
      if (S.weather.kind !== 'clear') {
        if (!hostFree(q)) return cut(`${q.name} could not come out.`);
        t.with = q.id; t.steps.splice(t.i + 1, t.steps.length, ['do', 60, 'idle']);
        taskNext = [q.id, { with: p.id, host: 1 }]; plan(q, 'idle', [['out'], ['face', me[0], me[1]], ['fx', 'company', 'step'], ['in', hid]], `${p.name} came to call.`);
        if (q.task && q.task.host) setWhy(q, [[`go to the door to ${p.name}`, 0, `${p.name} came to call`]]);
        return;
      }
      const d = hostFree(q) ? atDoor(q, h) : null; if (!d) return cut(`${q.name} could not come out.`);
      t.with = q.id; t.steps.splice(t.i + 1, t.steps.length, ...visitSteps(secs));
      taskNext = [q.id, { with: p.id, host: 1 }]; plan(q, 'idle', [['go', d[0], d[1]], ['face', me[0], me[1]], ['fx', 'company', 'host'], ['do', secs, 'sit']], `${p.name} came to call.`);
      if (q.task && q.task.host) setWhy(q, [[`go out to ${p.name}`, 0, `${p.name} came to call`]]);      // (what set it going: the knock)
      return;
    }
    if (!q.in && !q.io && gapTo(q, me) < 3.4) {                         // out, close by: at their door, sit down with them; elsewhere, a word in passing
      if (!canTalk(q) || (q.task.with && !q.task.host)) return cut(`${q.name} was busy.`);      // (not while they are calling on somebody themselves)
      // (not at their door, or in rain, snow or a storm: a word where they are, standing, and on my way; nobody sits down to
      // a visit out in the wet, see leisure)
      if (doorKey(q) !== `door:${hid}` || S.weather.kind !== 'clear') { t.steps.splice(t.i + 1, t.steps.length, ['do', 5 + (p.id % 6), 'idle']); talk(p, q, true); return; }
      t.with = q.id; q.task.host = 1; if (!q.task.with) q.task.with = p.id; t.steps.splice(t.i + 1, t.steps.length, ...visitSteps(secs));
      talk(p, q, true); stirDoor(p); return;                                // (sat down at that door: those sitting there name the one come)
    }
    // (walking home to this door, in sight: coming, so the call waits on here, and goes on as they get to it (seenHome), or
    // is looked at again as soon as their walk takes them anywhere else (watchFor))
    if (wait > 0 && inSight(q, me) && homeward(q, hid, me)) {
      const line = `${q.name} is coming home.`, k = Math.min(60, wait); if (p.say !== line) { note(p, line); p.say = line; }
      t.coming = q.id; t.steps.splice(t.i + 1, t.steps.length, ['do', k, 'sit'], ['fx', 'call', id, hid, secs, wait - k, 1]); waitOn(p, q.id); stirDoor(p); return;
    }
    if (inSight(q, me)) {                                                   // out, and in sight: gone to, at ease or walking; let be, if busy
      if ((joinable(q, h) || metWalking(q, me)) && goOver(p, q, h, '', 2, secs) !== false) { setWhy(p, [[`go over to ${q.name}`, 0, `I saw ${q.name} ${placeOf(q).replace(/^s?he was /, '')}`]]); return; }
      // (at their ease, but not gone over to only because it is wet: out in it, not busy; see goOver)
      return cut(joinable(q, h) && S.weather.kind !== 'clear' ? `${q.name} was out in the ${S.weather.kind === 'snow' ? 'snow' : 'rain'}.` : `${q.name} was out, and busy.`);
    }
    if (wait > 0) {
      // (not at home, and not in sight: first a word with whoever is about there, as when a call comes to nothing, and then
      // the waiting, looked at afresh once the word is had)
      if (!waited) { note(p, `${q.name} was not at home.`); p.say = `${q.name} was not at home.`; t.steps.splice(t.i + 1, t.steps.length, ['fx', 'mingle'], ['fx', 'call', id, hid, secs, wait, 1]); stirDoor(p); return; }
      p.say = `Waiting for ${q.name} at ${q.sex === 'f' ? 'her' : 'his'} door.`; let k = Math.min(60, wait);
      // (one already on their way into sight is seen as they come into it)
      const at = sightAt(q, p); if (at != null && at < S.ms + k * 1000) k = Math.max(1, at - S.ms) / 1000;
      t.steps.splice(t.i + 1, t.steps.length, ['do', k, 'sit'], ['fx', 'call', id, hid, secs, wait - Math.min(60, wait), 1]); waitOn(p, q.id); return;
    }
    cut(waited ? `Waited, but ${q.name} did not come.` : `${q.name} was not at home.`);
  };
  // (build 51) How likely words gone wrong come to blows: no cliff, a chance that rises smoothly with how ill p thinks of q
  // and q of p (after the words), with p's mood and whatever is weighing on them (darkOf), with temper (nerve, and warmth
  // against it), with how badly the words went and any fresh slight between them (the last thing between them, within
  // three days, a sour one), and falls with others about (grown, awake, within 5 m: they hold them back) and between kin
  // or husband and wife. Until build 51 it was 0.15 where p's regard was under -0.55 and their mood under 0.4, else none.
  // Two who hold no grudge seldom come to blows; two who do, far more often. Nothing is drawn here.
  const SOUR = 0.015, BLOWS = 0.15, FRESH = ['blows', 'slight', 'heard', 'caught', 'side', 'boast', 'grudge', 'tale'];
  function blowsP(p, q, a, b, delta) {
    const h = Math.max(0, -a.a) + 0.5 * Math.max(0, -b.a), h4 = h * h * h * h, R = h4 / (h4 + 0.0256);
    if (R < 0.004) return 0;
    const md = clamp(0.6 - p.mood, 0, 0.6) * 2 + (darkOf(p) ? 0.08 : 0) + 0.02, tp = clamp(0.3 + p.g.nerve - 0.45 * p.g.warm, 0.1, 1.2);
    const g = a.gWhy, last = g && g[g.length - 1], fresh = !!last && last[3] < 0 && S.t - last[0] < 72 && FRESH.includes(last[1]);
    let by = 0; const at = [0, 0, -1], me = pos(p, [0, 0, -1]);
    for (const x of S.people) { if (x === p || x === q || x.gone || x.asleep || x.in || x.age < ADULT) continue; pos(x, at); if ((at[0] - me[0]) ** 2 + (at[1] - me[1]) ** 2 < 25 && ++by >= 6) break; }
    const kn = kin(p, q) || p.spouse === q.id ? 0.35 : 1;
    return Math.min(0.6, BLOWS * R * md * tp * (1 - 10 * delta) * (fresh ? 1.5 : 1) * kn / (1 + 0.4 * by));
  }
  C.blowsP = blowsP;
  // (later: what each thinks of it is handed back, [person, thought], to be thought when the talk is over: see talk)
  function chat(p, q, later = null, busy = '') {
    settle(p); settle(q); C.sickTalk(p, q); C.sickNews(p, q); if (p.slept) delete p.slept[q.id]; if (q.slept) delete q.slept[p.id];      // (awake, both: see sawIn)
    p.need.social = clamp(p.need.social + 0.35); q.need.social = clamp(q.need.social + 0.25);
    // (build 51: a grudge sours talk. The worse either thinks of the other, the likelier it goes wrong; working side by side
    // it sours half as much: there is the work between them)
    const at = talkPlace(p, q), G = Math.max(0, -(p.rel[q.id]?.a ?? 0)) + Math.max(0, -(q.rel[p.id]?.a ?? 0));
    const fit = 1 - (Math.abs(p.g.warm - q.g.warm) + Math.abs(p.g.zest - q.g.zest) + Math.abs(p.g.honest - q.g.honest)) / 1.6, delta = ((fit - 0.32) * 0.26 + (rnd(S) - 0.38) * 0.16) * 0.5 - SOUR * G * (at === 'w' ? 0.5 : 1);
    // (build 59: a good talk, as a friendship's reason: where it was had; two children both at their play played together)
    const fr = delta > 0 ? ['talk', 0, at || (p.task?.k === 'play' && q.task?.k === 'play' ? 'p' : busy === 'walk' ? 'x' : '')] : null;
    const a = like(p, q, delta, WORDS, fr), b = like(q, p, delta * 0.9, WORDS, fr);
    const he = q.sex === 'f' ? 'she' : 'he', how = !busy || busy === 'near' ? '' : busy === 'walk' ? ' in passing' : busy === 'tell' ? ` as ${he} told a tale` : busy === 'listen' ? ` as ${he} listened to a tale` : ` at ${q.sex === 'f' ? 'her' : 'his'} work`;
    const me = !busy || busy === 'near' ? '' : busy === 'walk' ? ' in passing' : busy === 'tell' ? ' as I told a tale' : busy === 'listen' ? ' as I listened to a tale' : ' at my work';
    const qn = callName(p, q), pn = callName(q, p);      // (as each names the other: a child's "Mother")
    const words = (cross) => [cross ? `Had words with ${qn}${how}.` : busy ? `Had a word with ${qn}${how}.` : `Had a good talk with ${qn}.`,
      busy ? `${pn} had ${cross ? 'words' : 'a word'} with me${me}.` : cross ? `${pn} and I did not see eye to eye.` : `${pn} stopped to talk.`];
    let [ps, qs] = words(!(delta > 0)); p.say = ps;      // (said as done, so it stays true once they part)
    const icon = delta > 0.02 ? 'talk' : delta < -0.015 ? 'cross' : 'talk'; C.flash.push({ p: p.id, icon }); if (!q.asleep) C.flash.push({ p: q.id, icon });      // (both: the page shows each a bubble)
    // Talk carries news: what is in the store, and whatever each is sorest about.
    // (who looked stays as it was; who told them is the one just talked with)
    if (p.seen && q.seen) { if (p.seen.t > q.seen.t) q.seen = { ...p.seen, from: p.id }; else if (q.seen.t > p.seen.t) p.seen = { ...q.seen, from: q.id }; }
    for (const [a, b] of [[p, q], [q, p]]) if (b.news) { for (let i = b.news.length - 1; i >= 0; i--) if (b.news[i].v === a.village) hearNews(b, b.news.splice(i, 1)[0], a); if (!b.news.length) b.news = undefined; }      // (and a death or a birth at their fire)
    if (delta > 0) for (const [x, y] of [[p, q], [q, p]]) { const k = best(Object.keys(x.gripe), (g) => x.gripe[g]); if (k && x.gripe[k] > 0.6 && (y.gripe[k] || 0) < x.gripe[k]) { gripe(y, k, 0.06); } }
    if (delta > -0.02) C.gossip(p, q);                                     // and whatever tale one of them has that the other has not heard
    // (what each thinks of it, once it is known how it ended: a talk that came to blows was words, however it began)
    // (build 51: words that go wrong can come to blows, the likelier the worse they think of each other; see blowsP)
    const blows = delta < 0 && !q.asleep && p.age >= HELPS && q.age >= HELPS && chance(S, blowsP(p, q, a, b, delta));
    if (later) { later.push([p, ps]); if (!q.asleep) later.push([q, qs]); } else { note(p, ps); if (!q.asleep) note(q, qs); }
    if (blows) return C.brawl(p, q, 0, ['words', at]);
    // (build 51: two at odds who got on working side by side think better of each other for it; and one with a grudge,
    // talking at the fire with somebody else, may speak ill of the one they hold it against, see badMouth)
    if (delta > 0 && at === 'w') for (const [x, y, r] of [[p, q, a], [q, p, b]]) if (r.a < BAD) { like(x, y, 0.03, ['work']); note(x, `Worked beside ${callName(x, y)}, and we got on.`); }
    if (delta > 0 && at === 'f') C.badMouth(p, q);
    // Courtship: unattached, grown, not kin, and fond of each other. It takes many evenings. (build 34: each fond talk is
    // counted with where it was had, and the seventh, both fond enough, begins a courtship, which comes before any
    // promise: see town.js)
    if (C.courtable(p, q)) {
      if (a.a > 0.25 && b.a > 0.25) { a.c = (a.c || 0) + 1; b.c = a.c; C.flash.push({ p: p.id, icon: 'heart' }); C.courtNote(p, q, talkPlace(p, q)); if (a.c >= 7 && a.a > 0.36 && b.a > 0.32) C.courtBegin(p, q); }
    }
  }
  C.chat = chat;
  // (where a fond talk was had, for a courtship's reasons: 't' both at a telling, one telling and the other listening, or
  // both listening; 'w' both at work, neither at their ease nor at a telling; 'f' both sitting at their own village's fire;
  // '' anywhere else)
  const TELLS = new Set(['tell', 'listen']);
  function talkPlace(p, q) {
    const kp = p.task ? p.task.k : '', kq = q.task ? q.task.k : '';
    if (TELLS.has(kp) && TELLS.has(kq)) return 't';
    if (kp && kq && !LEISURE.has(kp) && !LEISURE.has(kq) && !TELLS.has(kp) && !TELLS.has(kq)) return 'w';
    if (p.village === q.village && (ATFIRE.has(companyOf(p)) || atRing(p)) && (ATFIRE.has(companyOf(q)) || atRing(q))) return 'f';
    return '';
  }
  C.talkPlace = talkPlace;

  // --- a day in a life: growing, healing, bearing, dying -----------------------------
  function role(p) { if (p.age < WALKS) return 'Infant'; if (p.age < ADULT) return 'Child'; { const cr = (S.gen || 1) >= 2 ? village(p.village)?.craft : null; if (cr) for (const k in cr) if (cr[k] === p.id) return ROLE[k]; }      // (build 71: the settlement's own joiner, net-maker, shearer, gatekeeper: whoever has given the craft most hours of late)
    const top = best(Object.keys(p.work), (k) => p.work[k]); return top && p.work[top] > 6 ? ROLE[top] || 'Villager' : p.age > ELDER ? 'Elder' : 'Villager'; }
  function wound(p, sev, cause, ev, part = pick(S, PARTS)) {
    p.wounds.push({ part, sev, ev }); if (sev > 0.55 && !p.marks.includes(part)) { p.marks.push(part); p.lk++; C.touch(p); }
    think(p, 'hurt', -0.12, 12 * DAY, ev); note(p, `Hurt in the ${part}.`); unpressed(p);
    if (sev > 0.92 && (part === 'head' || part === 'chest')) die(p, cause, ev);
    return part;
  }
  const years = (p) => { const a = Math.floor(p.age); return p.age < 1 ? `${Math.max(1, Math.floor(p.age * 12))} months` : `${a} year${a === 1 ? '' : 's'}`; };
  function die(p, cause, ev = 0, o = {}) {
    if (p.gone) return; leave(p); stir(p); settle(p); halt(p); p.gone = true; p.wake = 0; C.sweep = true;
    const v = village(p.village), text = o.text || `${nm(p)} died ${cause}, aged ${years(p)}.`;
    const notable = p.renown >= 2 || o.tale || p.id === v?.head;
    const e = emit('death', text, { who: [p.id], v: p.village, x: p.x, z: p.z, because: [ev, ...(o.because || [])], w: p.age < WALKS ? 2 : 3, d: o.taboo ? { taboo: o.taboo } : undefined,
      place: o.place ?? (p.age >= HELPS ? `${p.name}'s Rest` : null), tale: notable || o.taboo ? { kind: 'death', tone: 'sorrow', hero: p.id, x: o.verb || `died ${cause}` } : null });
    S.dead[p.id] = { id: p.id, name: p.name, family: p.family, sex: p.sex, born: p.born, died: S.t, age: p.age, mother: p.mother, father: p.father, spouse: p.spouse, kids: p.kids, village: p.village, epithet: p.epithet, cause, g: p.g, renown: p.renown, role: p.role, dead: true, ev: e, ...(p.namedFor ? { namedFor: p.namedFor } : null) };
    if (p.age >= WALKS) { const b = p.in && building(p.in), at = b ? door(b) : [p.x, p.z]; S.bodies.push({ id: p.id, x: at[0], z: at[1], v: p.village, t: S.t }); }
    C.sickDeath(p, e, cause);
    if (p.carry && p.carry[0] === 'body') { const b = S.bodies.find((x) => x.id === p.carry[2]); if (b) { b.held = 0; b.x = p.x; b.z = p.z; } }
    byId.delete(p.id); C.loreDies(p, e); if (p.age >= ADULT) playBy(p);
    // (a wedding one of the two will not live to see is called off; whoever was already keeping it is told)
    for (const u of S.villages) { const g = u.gather; if (!g || g.kind !== 'wedding' || (g.a !== p.id && g.b !== p.id)) continue; u.gather = null; for (const q of S.people) if (!q.gone && q !== p && q.village === u.id && q.task && q.task.k === 'feast') { note(q, 'There will be no wedding now.'); q.say = 'There will be no wedding now.'; cutShort(q); } }
    // (those in the same village, or close by, know at once; kin and friends elsewhere hear it from someone of that village: see chat)
    for (const q of S.people) {
      if (q.gone || q.id === p.id) continue;
      const near = q.spouse === p.id ? 1 : kin(q, p) ? 0.8 : (q.rel[p.id]?.a ?? 0);
      if (q.spouse === p.id) { q.spouse = 0; q.widowed = S.t; }
      if (q.betrothed === p.id) q.betrothed = 0;
      if (near > 0.3) { const x = { k: 'death', name: p.name, near, e, t: S.t, v: p.village }; if (knowsNow(q, p.village, p.x, p.z)) hearNews(q, x); else (q.news || (q.news = [])).push(x); }
      delete q.rel[p.id]; relTouch(q);
    }
    if (v) { v.pop = C.members(v).length; C.afterDeath(v, p, e); }
    return e;
  }
  Object.assign(C, { wound, die, role, years });
  // News of a death or a birth: known at once by those of the village where it happened, and by anyone close by and awake;
  // anyone else it touches (kin, a friend) has it from the first person of that village they talk with.
  const knowsNow = (q, vid, x, z) => { if (q.village === vid || q.asleep) return q.village === vid; const a = pos(q, [0, 0, -1]); return (a[0] - x) ** 2 + (a[1] - z) ** 2 < 900; };
  function hearNews(q, x, from = null) {
    const by = from ? ` ${from.name} told me.` : '';
    if (x.k === 'death') { think(q, 'grief', -0.32 * x.near, 50 * DAY * x.near, x.e); gripe(q, 'dead', 0.5 * x.near); note(q, `${x.name} is dead.${by}`); }
    else { think(q, 'child', 0.22, 60 * DAY, x.e); note(q, `${x.text}${by}`); }
  }

  function birth(m) {
    const v = village(m.village), f = C.anyone(m.preg.father), twins = chance(S, 0.03), born = [], first = !v.firsts.birth; let named = twins ? null : C.namesake(m, f && C.living(f.id));
    for (let i = 0; i < (twins ? 2 : 1); i++) {
      let fam = f && f.epithet && !f.epithet.startsWith('the') ? f.epithet : (f ? f.family : m.family), sex = '', name = named ? named.name : '', kin = null;
      if ((S.gen || 1) >= 2) {
        // (build 63) a family name of a father's deed only where nobody but his own children has it already; a tale's name only
        // where nobody of the family has had it; and, now and then, the name of a dead relative of the child's sex
        if (f && fam === f.epithet && fam !== f.family && C.nameLedger().fam.has(fam) && !S.people.concat(Object.values(S.dead)).every((r) => r.family !== fam || r.father === f.id)) fam = f.family;
        sex = chance(S, 0.5) ? 'f' : 'm';
        if (name && C.nameHolders(name, fam).length) name = '';
        if (!name) { kin = C.namedForKin(m, f, sex, fam); if (kin) name = kin.name; }
      }
      const c = newPerson({ age: 0, name, mother: m.id, father: f ? f.id : 0, family: fam, village: m.village, g: f ? inherit(m.g, f.g) : inherit(m.g, randomGenes()), x: m.x, z: m.z, ...(sex ? { sex } : null), ...(kin ? { namedFor: kin.namedFor } : null) });
      if (named && c.name !== named.name) named = null;
      if (named) c.named = named.tale;
      // (build 65.1: a child born on the way goes with its mother's party)
      c.home = m.home; m.kids.push(c.id); if (S.gen >= 2 && m.settling != null) c.settling = m.settling; const fl = f && C.living(f.id); if (fl) fl.kids.push(c.id); born.push(c);
    }
    m.preg = null; m.lk++; v.pop = C.members(v).length;
    const e = emit('birth', (twins ? `${nm(m)} bore twins: ${born[0].name} and ${born[1].name}` : `${born[0].name} ${born[0].family} was born to ${m.name}${f ? ` and ${f.name}` : ''}${named ? `, named after the ${named.name} of ${named.title}` : ''}${born[0].namedFor ? `, named for ${born[0].sex === 'f' ? 'her' : 'his'} ${born[0].namedFor.kin} ${born[0].name}` : ''}`) + (first ? `: the first child born in ${v.name}.` : '.'),
      { who: [m.id, ...(f ? [f.id] : []), ...born.map((c) => c.id)], v: m.village, x: m.x, z: m.z, w: first ? 3 : 2, tale: first ? { kind: 'firstborn', tone: 'wonder', hero: born[0].id, x: v.name } : null });
    v.firsts.birth = v.firsts.birth || e;
    for (const q of [m, f && C.living(f.id)]) if (q) { const x = { k: 'birth', text: twins ? `${m.name} bore twins.` : `${born[0].name} is born.`, e, t: S.t, v: m.village }; if (q === m) { think(q, 'child', 0.22, 60 * DAY, e); note(q, twins ? 'Twins!' : x.text); } else if (knowsNow(q, m.village, m.x, m.z)) hearNews(q, x); else (q.news || (q.news = [])).push(x); }
    if (chance(S, 0.012)) return die(m, 'in childbirth', e, { verb: 'died giving birth' });
    if (v.customs.some((c) => c.k === 'plant')) v.plantDue = (v.plantDue || 0) + born.length;
  }
  // (build 51) Time cools ill feeling, slowly: once ten days have gone by with no trouble between them (r.tr), a regard
  // under nought rises each day by 0.0025, half that again for the warm-hearted and half as much for the coldest, so a
  // grudge at -0.6 takes a season and more to fall back over -0.3. As a grudge begins to cool it is marked so ('time').
  const COOL = 0.0025, QUIET = 10 * DAY;
  function cool(p) {
    if (p.sorry && S.t - p.sorry[1] >= 4 * DAY) p.sorry = undefined;
    const rel = p.rel, k = COOL * (0.5 + p.g.warm); let n = 0;
    for (const id in rel) {
      const r = rel[id]; if (!(r.a < -0.05) || S.t - (r.tr ?? -1e9) < QUIET) continue;
      const was = r.a; r.a = Math.min(0, r.a + k); n++;
      if (r.a >= 0) { r.badWhy = undefined; r.gWhy = undefined; continue; }
      // (marked once as it begins to cool: since build 59 words do not stop it, so words had since are not a new beginning)
      if (was < BAD) { const g = r.gWhy; let on = false; if (g) for (let i = g.length - 1; i >= 0; i--) if (g[i][1] === 'time') { on = g[i][0] >= (r.tr ?? -1e9); break; } else if (g[i][1] !== 'words') break; if (!on) { const q = C.living(+id); if (q) gmark(p, q, r, 'time', 0, 1); } }
    }
    if (n) relTouch(p);
  }
  function dailyPerson(p) {
    const v = village(p.village), was = p.age; settle(p); p.age = (S.t - p.born) / YEAR;
    if (was < ADULT && p.age >= ADULT) { p.lk++; emit('age', `${p.name} ${p.family} came of age.`, { who: [p.id], v: p.village }); }
    if ((was < 5 && p.age >= 5) || (was < HELPS && p.age >= HELPS) || (was < ELDER && p.age >= ELDER) || (was < 12 && p.age >= 12)) p.lk++;
    if (was < WALKS && p.age >= WALKS) { p.lk++; p.in = 0; wake(p, 0, S.ms + 1000); }
    p.th = p.th.filter((t) => t[2] > S.t); p.mood = moodOf(p);
    if (p.news) { p.news = p.news.filter((x) => S.t - x.t < YEAR); if (!p.news.length) p.news = undefined; }
    const r = role(p); if (r !== p.role) { p.role = r; p.lk++; }
    for (const k in p.work) p.work[k] *= 0.985;
    for (const k in p.gripe) { p.gripe[k] *= 0.985; if (p.gripe[k] < 0.02) delete p.gripe[k]; }
    cool(p); if (p.age < YOUNG) dear(p, C.living, relTouch);
    if (p.coat > 0) { p.coat -= 1 / 800; if (p.coat <= 0) { p.coat = 0; p.lk++; note(p, 'My coat has fallen to rags.'); } }
    // wounds heal; sickness runs its course, and a deep wound left untended can fester (sick.js)
    let healer = null; const heals = () => (healer ??= !!v && C.adults(v).some((q) => q.skill.heal > 4));     // (asked only of the hurt)
    for (const w of p.wounds) w.sev -= heals() ? 0.045 : 0.03;
    p.wounds = p.wounds.filter((w) => w.sev > 0);
    C.sickDaily(p); if (p.gone) return;
    if (p.sick && hurt(p)) unpressed(p);                                   // (worse: a line saying nothing pressed says so no longer)
    // Starving takes weeks, and not the same number of weeks for everyone.
    if (p.hungry > (p.age < HELPS ? 380 : p.age > ELDER ? 480 : 720) * (0.8 + 0.5 * (((p.id * 2654435761) >>> 0) / 4294967296))) return die(p, 'of hunger', v?.cond.famine);
    if (p.dry > 60) return die(p, 'of thirst');
    if (p.need.warm < 0.05 && chance(S, 0.25)) { if (chance(S, 0.3) || p.age > ELDER) return die(p, 'of the cold', v?.cond.cold); wound(p, 0.5, 'of the cold', v?.cond.cold, pick(S, ['hand', 'foot'])); }
    if (p.age < 1 && chance(S, 0.00016 * (S.weather.temp < 0 ? 2 : 1) * (v && v.cond.famine ? 2.5 : 1))) return die(p, 'in the cradle', v?.cond.famine, { text: `Little ${p.name} ${p.family} did not live to see a second season.` });
    if (p.age > 50 && chance(S, 0.02 * Math.exp((p.age - 60) / 9.5) / 365)) return die(p, 'of old age', 0, { text: `${nm(p)} died in ${p.sex === 'f' ? 'her' : 'his'} sleep, full of years (${Math.floor(p.age)}).`, place: null });
    // new life: nine months, and a mother nurses a year and a half before the next
    if (p.preg && S.t >= p.preg.due) return birth(p);
    const sp = p.spouse && C.living(p.spouse), young = p.kids.reduce((m, id) => { const k = C.living(id); return k ? Math.min(m, k.age) : m; }, 99);
    // (build 65, the second land: no ceiling on the valley's people; births slow only past a settlement's room, which is
    // what its common works were raised to hold: standing.js. The first land keeps its 150 and its 30)
    if (p.sex === 'f' && sp && !p.preg && p.age >= 17 && p.age < 44 && sp.village === p.village && p.mood > 0.35 && v && !v.cond.famine && young > 1.5 && (S.gen >= 2 || S.people.length < 150) && chance(S, 0.008 * (p.age > 35 ? 0.5 : 1) * (v.pop > (S.gen >= 2 ? C.room(v) : 30) ? 0.6 : 1))) {
      p.preg = { father: sp.id, due: S.t + (262 + rnd(S) * 16) * DAY }; think(p, 'expecting', 0.1, 60 * DAY);
    }
    if (p.preg && !p.preg.told && p.preg.due - S.t < 180 * DAY) { p.preg.told = true; p.lk++; note(p, 'I am with child.'); const f = C.living(p.preg.father); if (f) note(f, `${p.name} is with child.`); }
    // breaking points and bright days
    if (p.age >= ADULT && p.mood < 0.24 && chance(S, 0.03)) C.breakdown(p, v);
    else if (p.age >= ADULT && p.mood > 0.86 && chance(S, 0.012)) C.inspired(p, v);
  }

  // Each hour everyone's needs are brought up to date, and anyone who has somehow stopped is set going again.
  function hourlyPerson(p) {
    if (p.gone) return; settle(p); if (p.age < WALKS) return;
    if (!p.wake || p.wake < S.ms) { C.stalls++; drop(p); return; }
    const v = village(p.village), k = p.task?.k; if (!v) return;
    if (p.far) return;                                                     // (build 60: out past the rim: nothing at home calls them back, and the pack feeds them)
    const g = v.gather; if (g && g.kind !== 'market' && S.t >= g.at && S.t < g.at + 1 && k !== 'feast' && k !== 'tell' && k !== 'listen' && k !== 'fight' && k !== 'flee' && k !== 'douse' && k !== 'stoke' && !p.sick) return drop(p);
    const n = p.need; if (k !== 'eat' && k !== 'drink' && k !== 'sleep' && k !== 'fight' && k !== 'flee' && k !== 'warm' && (n.thirst < 0.08 || n.warm < 0.1 || (n.food < 0.08 && (p.seen?.food ?? 1) > 0))) drop(p);
    // (a line that said nothing was pressing, when something now is, says no more than where they are going: words only)
    if (p.say && (n.food < 0.2 || n.thirst < 0.15 || n.warm < 0.25 || hurt(p))) unpressed(p);
  }
  // Wolves! Everyone awake and out of doors near (x, z) either faces them or runs.
  C.alarm = (v, wolf) => {
    for (const p of S.people) {
      if (p.gone || p.village !== v.id || p.age < WALKS || p.in || p.asleep) continue; const k = p.task?.k; if (k === 'fight' || k === 'flee') continue;
      locate(p); if (dist(p.x, p.z, wolf.x, wolf.z) > 14) continue;
      if (p.age >= ADULT && p.age < ELDER + 6 && p.g.nerve > 0.42 && !p.wounds.some((w) => w.sev > 0.4)) plan(p, 'fight', [['go', wolf.x, wolf.z, 'run'], ['do', 4, 'fight'], ['fx', 'fight', wolf.id]], 'A wolf. Somebody has to face it.');
      else flee(p, v, wolf);
    }
  };
  // Rain (or snow) has come on out of a clear sky: whoever was lying in the sun on the green, or on the way there, sees so and
  // thinks again ("It has come on to rain."): a warm sun is no longer there to lie in.
  // So does anyone sitting out of doors at their ease, at the fire, at a door, by the water, at a visit: nobody chooses to sit
  // out in the wet, and those sitting out as it comes on go in, or elsewhere (see leisure).
  const SITOUT = new Set(['sun', 'fire', 'door', 'water', 'visit', 'host']);
  C.rainCame = () => {
    const word = S.weather.kind === 'snow' ? 'snow' : 'rain';
    for (const p of S.people.slice()) {
      const t = p.task; if (p.gone || p.in || p.asleep || !t || (t.k !== 'idle' && t.k !== 'social') || !t.steps.some((x) => x[0] === 'fx' && x[1] === 'company' && SITOUT.has(x[2]))) continue;
      note(p, `It has come on to ${word}.`); drop(p);
    }
  };
  // Running from wolves: in at home; with no home, in at the nearest roof of the village (a hut, a tent, the store) that is
  // not where the wolf is; with none, away from the wolf, a good way off, and keeping away there. (Not to the fire: the
  // wolves come in among the huts, and one standing by the fire stands by them.)
  const SHELTERS = new Set(['hut', 'tent', 'store']);
  function flee(p, v, wolf) {
    const hm = home(p);
    if (hm) return plan(p, 'flee', [['go', ...door(hm), 'run'], ['in', hm.id], ['fx', 'company', 'shelter'], ['do', 1500, 'sit']], 'Wolves! Running for shelter.');
    let b = null, bd = 45;
    for (const x of S.buildings) { if (x.v !== v.id || x.prog < 1 || !SHELTERS.has(x.kind)) continue; const d = door(x), dd = dist(p.x, p.z, d[0], d[1]); if (dd < bd && dist(d[0], d[1], wolf.x, wolf.z) > 3) { bd = dd; b = x; } }
    if (b) return plan(p, 'flee', [['go', ...door(b), 'run'], ['in', b.id], ['fx', 'company', 'shelter'], ['do', 1500, 'sit']], 'Wolves! Running for shelter.');
    const dx = p.x - wolf.x, dz = p.z - wolf.z, d = Math.hypot(dx, dz) || 1;
    let x = p.x + (dx / d) * 25, z = p.z + (dz / d) * 25; if (!T.inside(x, z)) { x = clamp(x, T.X0 + 2, T.X1 - 3); z = clamp(z, T.Z0 + 2, T.Z1 - 3); }
    plan(p, 'flee', [['go', x, z, 'run'], ['fx', 'company', 'shelter'], ['do', 900, 'idle']], 'Wolves! Running away from them.');
    if (p.task && p.task.k === 'flee') setWhy(p, [['run from the wolves', 0, 'there was nowhere near to get in']]);
  }
  // A wolf has set on somebody: one asleep wakes, and anyone not facing it runs (again, if the wolf has come up with them
  // where they ran to; not while they are still on their way in).
  C.mauled = (p, wolf) => {
    if (p.gone || p.in || p.io) return; const v = village(p.village), t = p.task; if (!v || (t && t.k === 'fight')) return;
    if (t && t.k === 'flee' && !p.asleep && t.steps.slice(t.i).some((x) => x[0] === 'go' || x[0] === 'in')) return;
    flee(p, v, wolf);
  };

  // --- (build 41) they answer the sky: in out of the storm, and a household the lightning drives away ----------------------
  // A storm a god gathered, or lightning called down: whoever of the villages under it is awake and out of doors looks up
  // at it (turned to where it was seen, the 'lookup' pose) and goes in, at home or, with none, under the nearest roof of
  // their village (a hut, a tent, the store) that is not alight, and stays in until it has passed: the storm over, and an
  // hour gone since the last bolt called down. Each says what they saw, where and when. A storm of the world's own sends
  // nobody in: its lightning takes trees, never a person, so going in would answer nothing, and every world nobody pressed
  // in would live otherwise. Except in a village that holds that storms come to carry off the dead (the belief
  // 'storm-dead'): there the doors are barred whenever it thunders, as they say, a storm of the world's own too (skyWatch).
  //   S.shel: { vs (the villages sent in), t, x, z, ev, how ('gather', 'bolt', 'barred'), until, n, in (who went in, or was in) }
  //   p.shel: [t, ev, how, where, roof, under it (1), seen out of doors (1)] (when, its event, how, the words for where, ...)
  const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const compass = (dx, dz) => COMPASS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];      // (north is up the map: -z)
  const hhmm = (t) => { const m = Math.floor((((t % 24) + 24) % 24) * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  // (where in the sky, in words: a named place under it; else the village under it, its field, or which side of it)
  function skyWhere(x, z) {
    const pl = C.placeAt(x, z); if (pl) return `over ${pl.name}`;
    const u = best(S.villages.filter((w) => w.pop > 0 && dist(w.x, w.z, x, z) < 45), (w) => -dist(w.x, w.z, x, z)); if (!u) return 'over the valley';
    if (dist(u.x + 0.5, u.z + 0.5, x, z) < 8) return `over ${u.name}`;
    const dir = compass(x - u.x - 0.5, z - u.z - 0.5), f = S.buildings.find((b) => b.kind === 'field' && b.v === u.id && x >= b.x - 1 && x <= b.x + b.w + 1 && z >= b.z - 1 && z <= b.z + b.d + 1);
    return f ? `over the ${dir} field of ${u.name}` : `${dir} of ${u.name}`;
  }
  C.skyWhere = skyWhere; C.hhmm = hhmm; C.compass = compass;
  // (under a roof that is not alight, as a plan made now would find them: in a doorway, on the side they are going to)
  const inRoof = (p) => { const id = p.io ? (p.io[1] > 0 ? p.io[0] : 0) : p.in, b = id && building(id); return !!b && !alight(b); };
  const alight = (b) => S.fires.some((f) => f.x >= b.x && f.x < b.x + b.w && f.z >= b.z && f.z < b.z + b.d);
  C.alight = alight;
  // (a roof to go in under: home, if it stands and is not alight; else the nearest of the village's that will do)
  function roofFor(p, v, not = 0) {
    const hm = home(p); if (hm && hm.id !== not && !alight(hm)) return hm;
    let b = null, bd = 45; for (const x of S.buildings) { if (x.v !== v.id || x.prog < 1 || x.id === not || !SHELTERS.has(x.kind) || alight(x)) continue; const d = door(x), dd = dist(p.x, p.z, d[0], d[1]); if (dd < bd) { bd = dd; b = x; } }
    return b;
  }
  // (what they say and give as their reason: what they saw, or the custom; as said, and as weighed after)
  // (seen out of doors: the storm gathering, where; or the bolt coming down, where. Indoors or asleep as it came: the storm
  // came on, or the thunder was heard, and when; where is not said, not having been seen)
  // (build 42: 'warn', a white heron sent over the village, seen by those out of doors: [3] the village, [7] the harm it
  // was taken for, as it stood: "a storm was gathering", "the storm was on us")
  const shelSaw = (s) => (s[2] === 'warn' ? `a white heron circled over ${s[3]} at ${hhmm(s[0])}, and ${s[7]}` : s[2] === 'barred' ? `it thundered, and in ${s[3]} we bar the doors when it thunders` : !s[6] ? (s[2] === 'gather' ? `the storm came on at ${hhmm(s[0])}` : `I heard the thunder at ${hhmm(s[0])}`)
    : s[2] === 'gather' ? `I saw the storm gather ${s[3]} at ${hhmm(s[0])}` : `I saw lightning come down ${s[3]} at ${hhmm(s[0])}`);
  const shelWhy = (p) => shelSaw(p.shel);
  const shelLabel = (stay, how) => `${stay ? 'stay' : 'go'} in ${S.weather.kind === 'storm' ? 'out of the storm' : how === 'warn' ? 'before the storm' : 'out of the lightning'}`;      // (a bolt from a clear sky is no storm)
  const shelLine = (s) => (s[2] === 'warn' ? `A white heron circled over ${s[3]} at ${hhmm(s[0])}: ${s[7]}.` : s[2] === 'barred' ? `Thunder. In ${s[3]} the doors are barred when it thunders.` : !s[6] ? (s[2] === 'gather' ? `The storm came on at ${hhmm(s[0])}.` : `Heard the thunder at ${hhmm(s[0])}.`)
    : s[2] === 'gather' ? `Saw the storm gather ${s[3]} at ${hhmm(s[0])}.` : `Saw lightning come down ${s[3]} at ${hhmm(s[0])}.`);
  const shelSay = (p, roof) => `${shelLine(p.shel)} ${!roof ? 'Nowhere to get in.' : roof === home(p) ? 'Going in.' : 'Going in under the nearest roof.'}`;
  const shelOn = (p) => { if (!p.shel) return false; if (S.shel && S.shel.vs.includes(p.village)) return true; p.shel = undefined; return false; };
  C.shelOn = shelOn;
  // (the plan: looking up first when it is first seen; in at the door; sat down inside until it passes)
  function shelterPlan(p, v, first) {
    if (p.io) { p.in = p.io[1] > 0 ? p.io[0] : 0; p.io = null; }                 // (in the doorway: on the side they were going to)
    const look = first && S.shel ? [['face', S.shel.x, S.shel.z], ['do', 2.4, 'lookup']] : [];
    // (sent in outside decide: its reason, as decide would weigh it)
    if (p.in) { const b = building(p.in); if (b && !alight(b)) { planWhy = [[shelLabel(true, p.shel[2]), 0, shelWhy(p)]]; return plan(p, 'shelter', [['fx', 'company', 'storm'], ['do', 1200, 'sit']], `${shelLine(p.shel)} Staying in.`, true); } }
    planWhy = [[shelLabel(false, p.shel[2]), 0, shelWhy(p)]];
    const roof = roofFor(p, v, p.in || 0);
    if (!roof) return plan(p, 'shelter', [...look, ['fx', 'company', 'storm'], ['do', 900, 'idle']], shelSay(p, null));
    plan(p, 'shelter', [...look, ['go', ...door(roof), 'run'], ['in', roof.id], ['fx', 'company', 'storm'], ['do', 1200, 'sit']], shelSay(p, roof));
  }
  // Sent in: those of the villages vs, at what was seen (how, x, z, its event).
  const KEEPS = new Set(['away', 'fight', 'flee', 'douse', 'bury', 'settle', 'shelter', 'far']);
  C.shelter = (how, x, z, ev, vs) => {
    if (!vs.length) return;
    const sh = S.shel || (S.shel = { vs: [], t: S.t, x, z, ev, how, until: S.t, n: 0, in: [] });
    sh.x = x; sh.z = z; sh.ev = ev; sh.how = how; sh.t = S.t; sh.until = Math.max(sh.until, how === 'bolt' ? S.t + 1 : how === 'warn' ? S.t + 2 : S.t); for (const id of vs) if (!sh.vs.includes(id)) sh.vs.push(id); if (S.weather.kind === 'storm') sh.storm = 1;
    const where = how === 'barred' || how === 'warn' ? '' : skyWhere(x, z);
    for (const p of S.people.slice()) {
      if (p.gone || p.age < WALKS || !vs.includes(p.village) || (p.shel && p.shel[1] === ev && p.shel[2] === how)) continue;
      const k = p.task?.k, v = village(p.village); if (!v || (k && KEEPS.has(k) && k !== 'shelter') || (p.carry && p.carry[0] === 'body') || p.away) continue;
      const inside = !!p.in || !!(p.io && p.io[1] > 0);
      if (how === 'warn' && (inside || p.asleep || p.shel || !warnSaw.has(p.id))) continue;      // (build 42: only those who saw the heron)
      p.shel = [S.t, ev, how, how === 'barred' || how === 'warn' ? v.name : where, p.in || 0, 0, inside || p.asleep ? 0 : 1];
      if (how === 'warn') p.shel.push(warnHarm);
      if (inside && !sh.in.includes(p.id)) { sh.in.push(p.id); sh.n = sh.in.length; }
      if (p.asleep) continue;                                              // (asleep: they wake to it, and stay in: see decide)
      if (k === 'shelter' && (p.in || p.task.steps.some((s) => s[0] === 'in'))) continue;      // (in already, or on the way in)
      locate(p);
      shelterPlan(p, v, !inside);
    }
  };
  // The hour's round, after the weather: a storm over a village that bars its doors when it thunders sends its people in;
  // a storm passed (and an hour gone since the last bolt called down) lets everyone out again. (With no shelter on and
  // no storm, nothing at all is done: a world nobody pressed in, and no village of that belief, lives as it did.)
  C.skyWatch = () => {
    const W = S.weather; let sh = S.shel;
    if (W.kind === 'storm') { const vs = []; for (const v of S.villages) if (v.pop > 0 && C.believes(v, 'storm-dead') && !(sh && sh.vs.includes(v.id))) vs.push(v.id); if (vs.length) { const v = village(vs[0]); C.shelter('barred', v.x + 0.5, v.z + 0.5, 0, vs); } }
    sh = S.shel; if (sh && W.kind === 'storm') sh.storm = 1; if (!sh || W.kind === 'storm' || S.t < sh.until) return;
    delete S.shel;
    for (const p of S.people) {
      if (!p.shel) continue; p.shel = undefined; if (p.gone || p.asleep) continue;
      note(p, sh.storm ? 'The storm has passed.' : 'The sky is quiet again.'); if (p.task && p.task.k === 'shelter') drop(p);
    }
    if (sh.n) { const n = num(sh.n); emit('sheltered', `${sh.storm ? 'The storm passed' : 'The sky was quiet again'}. ${n[0].toUpperCase()}${n.slice(1)} had gone in out of it.`, { because: sh.ev ? [sh.ev] : [], w: 1, d: { n: sh.n, storm: sh.storm ? 1 : 0 } }); }
  };
  // (in under the roof: counted once a shelter, and the roof kept)
  C.shelIn = (p) => { const sh = S.shel; if (!p.shel || !sh || !p.in) return; p.shel[4] = p.in; p.shel[5] = 1; if (!sh.in.includes(p.id)) { sh.in.push(p.id); sh.n = sh.in.length; } };
  // --- (build 42) blessings: a storm calmed, a village warned, the sick eased ---------------------------------------------
  // Each answers a harm, and only a harm that is there: wild.js's bless() asks here what a press would come to ({no: why}
  // when there is nothing to answer, and the press is not spent; else {go}, which acts). All of it after a press only: a
  // world nobody pressed in never comes here.
  const nearV = (x, z) => best(S.villages.filter((u) => u.pop > 0 && dist(u.x, u.z, x, z) < 45), (u) => -dist(u.x, u.z, x, z));
  const Cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  // Calm a storm. A storm on breaks up (the weather is the valley's: the storm becomes a light rain), or one gathering from
  // pointing lightning fades (the measure that gathers it is spent); either way the lightning's measure is eased to
  // nothing and the sky holds calm six hours (no storm gathers from pointing lightning: bolts called still fall), and those
  // sent in come out, saying why. With neither, nothing to calm.
  C.calmAt = (x, z) => {
    const W = S.weather, l = C.handNow('lightning'), storm = W.kind === 'storm', gathering = !!l && l.m >= 1 && !(l.calm > S.t);
    if (!storm && !gathering) return { no: `there was no storm${S.weather.kind === 'rain' ? ' (only rain)' : ''}, nor one gathering, to calm` };
    return { go: () => {
      const v = nearV(x, z), T = hhmm(S.t), name = v ? v.name : 'the valley', h = S.hand.lightning;
      if (h) { h.m = 0; h.tm = S.t; h.calm = S.t + 6; }      // (the measure eased to nothing, and for six hours no storm gathers from it)
      if (storm) { W.kind = C.fallsAs({ kind: 'rain', temp: W.temp }); W.wet = true; }
      const out = calmOut(T, storm);
      const e = emit('calm', `${storm ? `The storm over ${name} broke up at ${T}, calmed by your hand, and only a light ${C.fallsAs({ kind: 'rain', temp: S.weather.temp }) === 'snow' ? 'snow' : 'rain'} was left.` : `The storm gathering over ${name} faded at ${T}, calmed by your hand.`}${out ? ` ${Cap(num(out))} came out from under their roofs.` : ''}`, { v: v?.id, x, z, w: 2, d: { storm: storm ? 1 : 0, out } });
      C.sky('calm', x, z);
      return e;
    } };
  };
  // (those in out of it come out: each sent in and awake, in or on the way, leaves the shelter, out of doors, and looks up)
  function calmOut(T, storm) {
    const sh = S.shel; if (!sh) return 0; delete S.shel; let n = 0;
    const say = storm ? `The storm broke up at ${T}. Coming out.` : `The storm that was gathering faded at ${T}. Coming out.`;
    for (const p of S.people) {
      if (!p.shel) continue; p.shel = undefined; if (p.gone || p.asleep || !p.task || p.task.k !== 'shelter') continue;
      planWhy = [['come out', 0, storm ? `the storm broke up at ${T}` : `the storm that was gathering faded at ${T}`]];
      plan(p, 'calmed', [['do', 3, 'lookup'], ['do', 12, 'idle']], say); n++;
    }
    return n;
  }
  // Warn a village. A white heron circles three times over the village nearest the press, and whoever of it sees it (awake,
  // out of doors, within 60 m) takes it as a warning of the harm the world knows is coming to it, the first of: a fire
  // burning within 40 m; wolves within 40 m; the storm on them, or one gathering (pointing lightning: its measure at one
  // or more); the store under a fortnight's food. And they act on it: in out of the storm; the grown keep watch toward the
  // wolves, or run to fight the fire, while the children go in; those who can gather go to the bushes. With no harm coming,
  // they look up at it and say that nobody can say what it meant, and the Chronicle says they found none.
  let warnHarm = '', warnSaw = new Set();
  C.harmAt = (v) => {
    const cx = v.x + 0.5, cz = v.z + 0.5;
    let f = null, fd = 40; for (const o of S.fires) { const d = dist(o.x + 0.5, o.z + 0.5, cx, cz); if (d < fd) { fd = d; f = o; } }
    if (f) return { k: 'fire', x: f.x + 0.5, z: f.z + 0.5, fx: f.x, fz: f.z, n: Math.round(fd), was: 'a fire was burning near', full: `a fire was burning ${Math.round(fd)} m from ${v.name}` };
    let w = null, wd = 40, wa = null; for (const a of S.animals) { if (a.type !== 'wolf' || a.gone) continue; const at = C.pos(a), d = dist(at[0], at[1], cx, cz); if (d < wd) { wd = d; w = a; wa = at; } }
    if (w) return { k: 'wolves', x: wa[0], z: wa[1], n: Math.round(wd), was: 'wolves were near', full: `wolves were ${Math.round(wd)} m from ${v.name}` };
    if (S.weather.kind === 'storm') return { k: 'storm', on: 1, n: 0, was: 'the storm was on us', full: 'the storm was on them' };
    const l = C.handNow('lightning'); if (l && l.m >= 1 && !(l.calm > S.t)) return { k: 'storm', on: 0, n: 0, was: 'a storm was gathering', full: 'a storm was gathering' };
    const days = C.foodDays(v); if (days < 14) return { k: 'hunger', n: Math.floor(days), was: 'the store was low', full: `the store held ${Math.floor(days) === 1 ? 'one day\'s' : `${num(Math.floor(days))} days'`} food` };
    return null;
  };
  C.warnAt = (x, z) => {
    const v = nearV(x, z); if (!v) return { no: 'no settlement was near enough to see it' };
    return { go: () => {
      const T = hhmm(S.t), hz = C.harmAt(v), seen = [];
      for (const p of S.people) {
        if (p.gone || p.village !== v.id || p.age < WALKS || p.asleep || p.in || (p.io && p.io[1] > 0) || p.away) continue;
        const k = p.task?.k; if ((k && KEEPS.has(k)) || (p.carry && p.carry[0] === 'body')) continue;
        const a = C.pos(p); if (dist(a[0], a[1], x, z) > 60) continue; seen.push(p);
      }
      const e = emit('warned', `A white heron circled three times over ${v.name} at ${T}, sent by your hand. ${hz ? `${v.name} took it as a warning: ${hz.full}.` : `${v.name} could find no harm coming, and wondered what it meant.`}`, { v: v.id, x, z, w: 2, d: { harm: hz ? hz.k : '', on: hz ? hz.on || 0 : 0, n: hz ? hz.n : 0, seen: seen.length } });
      C.sky('heron', x, z);
      const look = [['face', x, z], ['do', 2.4, 'lookup']], said = `A white heron circled over ${v.name} at ${T}`, saw = `a white heron circled over ${v.name} at ${T}`;
      if (!hz) { for (const p of seen) { locate(p); planWhy = [['wonder at the heron', 0, `${saw}, and nobody could say what harm it meant`]]; plan(p, 'wonder', [...look, ['do', 20, 'idle']], `${said}. Nobody can say what it meant.`); } return e; }
      if (hz.k === 'storm') { warnHarm = hz.was; warnSaw = new Set(seen.map((p) => p.id)); C.shelter('warn', x, z, e.id ?? e, [v.id]); warnSaw = new Set(); return e; }
      const why = `${saw}, and ${hz.k === 'hunger' ? `the store held ${hz.n} days' food` : hz.k === 'fire' ? `a fire was burning ${hz.n} m from ${v.name}` : `wolves were ${hz.n} m from ${v.name}`}`;
      for (const p of seen) {
        locate(p); const grown = p.age >= ADULT;
        if (hz.k === 'hunger') {
          const n = p.age >= HELPS ? best(S.nodes.filter((o) => o.type === 'bush' && o.n >= 3 && !(o.res > S.t) && dist(o.x, o.z, p.x, p.z) < 44), (o) => -dist(o.x, o.z, p.x, p.z)) : null;
          if (n) { n.res = S.t + 0.5; const k = Math.min(Math.floor(n.n), grown ? 8 : 5); planWhy = [['gather food against hunger', 0, why]]; plan(p, 'warned', [...look, ['go', n.x + 0.1, n.z + 0.5], ['face', n.x, n.z], ['do', 150 * k, 'pick'], ['fx', 'gather', n.id, k], ['fx', 'bring']], `${said}: ${hz.was}. Gathering what there is.`); }
          else { planWhy = [['heed the heron', 0, why]]; plan(p, 'warned', [...look, ['do', 20, 'idle']], `${said}: ${hz.was}.${p.age >= HELPS ? ' Nothing left to gather near.' : ''}`); }
          continue;
        }
        if (grown && hz.k === 'wolves') { const d = Math.max(1, dist(hz.x, hz.z, v.x + 0.5, v.z + 0.5)), r = Math.min(6, d * 0.5), gx = clamp(v.x + 0.5 + (hz.x - v.x - 0.5) / d * r + ((p.id % 3) - 1), T.X0 + 2, T.X1 - 3), gz = clamp(v.z + 0.5 + (hz.z - v.z - 0.5) / d * r, T.Z0 + 2, T.Z1 - 3);
          planWhy = [['keep watch for the wolves', 0, why]]; plan(p, 'warned', [...look, ['go', gx, gz, 'run'], ['face', hz.x, hz.z], ['do', 1800, 'guard'], ['fx', 'guard']], `${said}: ${hz.was}. Keeping watch.`); continue; }
        if (grown && hz.k === 'fire') { planWhy = [['go and fight the fire', 0, why]]; plan(p, 'warned', [...look, ['go', hz.fx + 0.5, hz.fz + 1.2, 'run'], ['face', hz.fx + 0.5, hz.fz + 0.5], ['do', 60, 'throw'], ['fx', 'douse', hz.fx, hz.fz]], `${said}: ${hz.was}. Going to fight it.`); continue; }
        const roof = roofFor(p, v, 0); planWhy = [[`go in from the ${hz.k === 'fire' ? 'fire' : 'wolves'}`, 0, why]];
        if (roof) plan(p, 'warned', [...look, ['go', ...door(roof), 'run'], ['in', roof.id], ['do', 1200, 'sit']], `${said}: ${hz.was}. ${roof === home(p) ? 'Going in.' : 'Going in under the nearest roof.'}`);
        else plan(p, 'warned', [...look, ['do', 20, 'idle']], `${said}: ${hz.was}. Nowhere to get in.`);
      }
      return e;
    } };
  };
  // --- (build 58) a hand to the work: hasten one person's task, bless a village --------------------------------------------
  // Hasten (aimed at a person: w, their id; else whoever stands nearest the press within 2.5 m). What is left of the work of
  // the task in hand (its WORK steps) takes half the time, an hour less at the most: each of those steps, the one under way
  // and those to come, is cut by the same share. Labour and time only: what the task takes, carries and gives (its fx
  // steps) is as it was. A task is hastened once (t.hx = [line, seconds of work taken off, the share]). Nothing to hasten
  // (asleep, at their ease or with five minutes of work or less left, or hastened already): nothing happens, and the press
  // is not spent. Said: a line in the record, and in their mind; the card says it while the task lasts (story hastened).
  const HASTE = 0.5, HASTE_MAX = 3600, HASTE_MIN = 300;
  // (build 58) how far somebody stands from a spot, or from somebody else. (C.pos gives [x, z, a building's id or -1], so
  // dist(...C.pos(p), x, z) measured from (z, -1): Help the sick found nobody out of doors, and nobody saw it, since b42)
  const dP = (p, x, z) => { const a = C.pos(p); return dist(a[0], a[1], x, z); }, dPP = (p, q) => { const b = C.pos(q); return dP(p, b[0], b[1]); };
  const workLeft = (p) => { const t = p.task; let s = 0; if (!t) return 0; for (let i = t.i; i < t.steps.length; i++) { const st = t.steps[i]; if (st[0] !== 'do' || !WORK.has(st[2])) continue; s += i === t.i && t.t1 ? Math.max(0, t.t1 - S.ms) / 1000 : st[1]; } return s; };
  C.workLeft = workLeft;
  const mins = (s) => { const m = Math.max(1, Math.round(s / 60)); return m >= 55 ? 'an hour' : m === 1 ? 'a minute' : `${num(m)} minutes`; };
  C.hastenAt = (x, z, w) => {
    const near = () => best(S.people.filter((q) => !q.gone && !q.in && !q.away && q.age >= WALKS && dP(q, x, z) < 2.5), (q) => -dP(q, x, z));
    const p = w ? C.living(w) : near();
    if (!p || p.gone || p.away) return { no: w ? 'nobody of that name was in the valley' : 'there was nobody there to hasten' };
    const t = p.task, left = workLeft(p);
    if (p.asleep) return { no: `${p.name} was asleep` };
    if (t && t.hx) return { no: `${p.name}'s work had been hastened already, and a task is hastened once` };
    if (left <= HASTE_MIN) return { no: left > 0 ? `${p.name}'s work was all but done` : `${p.name} was not at work` };
    return { go: () => {
      const saved = Math.min(left * HASTE, HASTE_MAX), k = 1 - saved / left, he = p.sex === 'f' ? 'her' : 'his';
      for (let i = t.i; i < t.steps.length; i++) {
        const st = t.steps[i]; if (st[0] !== 'do' || !WORK.has(st[2])) continue;
        if (i === t.i && t.t1) { if (t.t1 > S.ms) { t.t1 = S.ms + Math.max(1, Math.round((t.t1 - S.ms) * k)); C.wake(p, t.t1); } }
        else t.steps[i] = ['do', st[1] * k, ...st.slice(2)];          // (a new step: a plan may hold the same step twice)
      }
      const share = k <= 0.5 + 1e-9 ? 'in half the time' : `in ${Math.round(k * 100)}% of the time`, a = C.pos(p);
      const e = emit('hastened', `By your hand, ${p.name}'s work went faster: what was left of it will be done ${share}, ${mins(saved)} of work taken off.`, { who: [p.id], v: p.village, x: a[0], z: a[1], w: 1, d: { hx: [Math.round(saved), Math.round(k * 1000) / 1000, Math.round(left)] } });
      t.hx = [e.id ?? e, Math.round(saved), Math.round(k * 1000) / 1000];
      note(p, `My work is going faster than it should. Done ${share}.`);
      C.sky('hasten', a[0], a[1]); C.touch(p);
      return e;
    } };
  };
  // A blessing (aimed at a village: the nearest with people, within 45 m). For six hours the work of its people goes 15%
  // faster (advance: a WORK step begun by one of them while it holds takes its time / BLESS_K). Not laid on a village
  // blessed already (no stacking): nothing happens, and the press is not spent. It begins and ends with a line, each on
  // the minute; the end is woken like an act waiting its turn (wild.js due). v.bless = { e: its line, from, until (ms) }.
  const BLESS_H = C.BLESS_H = 6;
  C.blessAt = (x, z) => {
    const v = nearV(x, z);
    if (!v) return { no: 'there was no settlement there to bless' };
    if (v.bless && S.ms < v.bless.until) return { no: `${v.name} was blessed already, until ${hhmm(v.bless.until / MS)}, and a blessing is not laid on another` };
    return { go: () => {
      const until = S.ms + BLESS_H * MS;
      const e = emit('blessed', `By your hand, a blessing came down on ${v.name} at ${hhmm(S.t)}: until ${hhmm(until / MS)} the work there goes 15% faster.`, { v: v.id, x: v.x + 0.5, z: v.z + 0.5, w: 2, d: { until, k: BLESS_K } });
      v.bless = { e: e.id ?? e, from: S.ms, until };
      for (const p of S.people) if (!p.gone && !p.away && p.village === v.id && !p.asleep && p.age >= WALKS && dP(p, v.x + 0.5, v.z + 0.5) < 30) note(p, `A blessing came down on ${v.name}. Our work goes faster until ${hhmm(until / MS)}.`);      // (those who saw it come down, within 30 m)
      C.sky('bless', v.x + 0.5, v.z + 0.5);
      return e;
    } };
  };
  // the blessings whose time is up (wild.js handDue, at that very moment): a line, and the village as it was
  C.blessEnds = () => {
    for (const v of S.villages) {
      if (!v.bless || S.ms < v.bless.until) continue;
      const b = v.bless; v.bless = undefined;
      emit('blessend', `The blessing on ${v.name} passed at ${hhmm(S.t)}: its work goes at its own pace again.`, { v: v.id, x: v.x + 0.5, z: v.z + 0.5, because: [b.e], w: 1, d: { from: b.from } });
      C.sky('unbless', v.x + 0.5, v.z + 0.5);
    }
  };
  // Help the sick. Every one lying sick under the roof pressed on (five at the most), or else the one sick nearest the press
  // within 4 m: the sickness eases (sick.js sickEase: its peak and how bad it is now both halved, or near it, and kept with
  // the case), a warm glow over them; one lying abed sits up, and whoever is awake beside them sees it. With nobody sick
  // there, nothing to ease.
  C.healAt = (x, z) => {
    const ill = (p) => !p.gone && !!p.sick && !p.away;
    const b = S.buildings.find((o) => SHELTERS.has(o.kind) && o.prog >= 1 && x >= o.x - 0.3 && x <= o.x + o.w + 0.3 && z >= o.z - 0.3 && z <= o.z + o.d + 0.3);
    let ps = b ? S.people.filter((p) => ill(p) && (p.in === b.id || (p.io && p.io[0] === b.id && p.io[1] > 0))).slice(0, 5) : [];
    if (!ps.length) { const q = best(S.people.filter((p) => ill(p) && !p.in && dP(p, x, z) < 4), (p) => -dP(p, x, z)); if (q) ps = [q]; }
    if (!ps.length) return { no: b ? 'nobody under that roof lay sick' : 'nobody sick was within reach of where you pressed' };
    return { go: () => {
      const T = hhmm(S.t), who = ps.map((p) => `${p.name}'s ${C.illWord(p.sick.k)}`);
      const by = S.people.filter((c) => !c.gone && !c.asleep && !ps.includes(c) && ps.some((p) => (p.in ? c.in === p.in && !c.io : !c.in && !c.io && dPP(c, p) < 4)));
      const list = who.length === 1 ? who[0] : `${who.slice(0, -1).join(', ')} and ${who[who.length - 1]}`;
      const e = emit('eased', `At ${T}, by your hand, ${list} eased${by.length ? `. ${by[0].name}${by.length > 1 ? ` and ${num(by.length - 1)} ${by.length > 2 ? 'others' : 'other'}` : ''} saw it` : ''}.`, { who: [...ps.map((p) => p.id), ...by.map((c) => c.id)], v: ps[0].village, x, z, w: 2, d: { ill: ps.map((p) => p.id), by: by.map((c) => c.id) } });
      for (const p of ps) {
        const k = p.sick.k; C.sickEase(p, e.id ?? e); const a = C.pos(p); C.sky('heal', a[0], a[1]);
        const w = C.illWord(k);
        if (p.asleep) { planWhy = [['sit up', 0, `my ${w} eased at ${T}`]]; plan(p, 'eased', [['do', 600, 'sit']], `My ${w} eased at ${T}. Sitting up.`, true); }
        else note(p, `My ${w} eased at ${T}.`);
        for (const c of by) if (p.in ? c.in === p.in : dPP(c, p) < 4) note(c, `Saw ${p.name}'s ${w} ease at ${T}.`);
      }
      return e;
    } };
  };
  // A roof struck and set alight: those under it get out, unhurt by the bolt, and under another roof if there is one.
  C.roofAlight = (b, at) => {
    for (const p of S.people) {
      if (p.gone || !(p.in === b.id || (p.io && p.io[0] === b.id && p.io[1] > 0))) continue; const v = village(p.village); if (!v) continue;
      const roof = roofFor(p, v, b.id), say = `Lightning struck the roof over us at ${hhmm(at)} and set it alight. Getting out.`;
      planWhy = [['get out from under a burning roof', 0, `lightning struck the roof over me at ${hhmm(at)} and set it alight`]];
      if (roof) plan(p, 'flee', [['go', ...door(roof), 'run'], ['in', roof.id], ['fx', 'company', p.shel ? 'storm' : 'indoors'], ['do', 1200, 'sit']], say);
      else { const d = door(b); plan(p, 'flee', [['go', clamp(d[0] + 4, T.X0 + 2, T.X1 - 3), clamp(d[1] + 3, T.Z0 + 2, T.Z1 - 3), 'run'], ['do', 600, 'idle']], say); }
    }
  };
  // Struck again and again: a household whose home or people the lightning has struck three times within a season (91
  // days) packs up and leaves the valley by the road, and the Chronicle says how often, in how many days. The strikes are
  // kept with the hand (S.hand.struck: household -> [[t, event, what struck: 'b<id>' or 'p<id>'], ...]): only lightning
  // called down strikes a home or a person.
  const SEASON_H = YEAR / 4;
  const timesW = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${num(n)} times`);
  C.struck = (top, ev) => {
    const hs = new Set(); if (top.p) hs.add(top.p.hh || top.p.id);
    else if (top.b) for (const q of S.people) if (!q.gone && q.home === top.b.id && q.age >= ADULT) hs.add(q.hh || q.id);
    if (!hs.size) return;
    const H = S.hand.struck || (S.hand.struck = {});
    for (const h of hs) {
      const L = (H[h] || []).filter((x) => S.t - x[0] < SEASON_H); L.push([S.t, ev, top.p ? `p${top.p.id}` : `b${top.b.id}`]); H[h] = L;
      if (L.length >= 3) moveAway(h, L);
    }
    for (const h in H) if (!H[h].some((x) => S.t - x[0] < SEASON_H)) delete H[h];
  };
  function moveAway(h, L) {
    const kin = S.people.filter((q) => !q.gone && (q.id === h || q.hh === h) && !q.away), ids = new Set(kin.map((q) => q.id));
    const folk = kin.concat(S.people.filter((q) => !q.gone && !q.away && !ids.has(q.id) && q.age < ADULT && (ids.has(q.mother) || ids.has(q.father)) && kin.some((k) => k.home && k.home === q.home)));      // (and their little ones)
    const walkers = folk.filter((q) => q.age >= WALKS); if (!walkers.length) return;
    const v = village(walkers[0].village); if (!v) return;
    delete S.hand.struck[h];
    const head = C.living(h) || walkers.find((q) => q.age >= ADULT) || walkers[0], days = Math.max(1, Math.ceil((S.t - L[0][0]) / DAY - 1e-9));
    const nh = L.filter((x) => x[2][0] === 'b').length, byP = new Map(); for (const x of L) if (x[2][0] === 'p') byP.set(x[2], (byP.get(x[2]) || 0) + 1);
    const parts = []; if (nh) parts.push(`their home ${timesW(nh)}`); for (const [r, n] of byP) parts.push(`${C.anyone(+r.slice(1))?.name ?? 'one of them'} ${timesW(n)}`);
    const inD = days === 1 ? 'one day' : `${num(days)} days`, list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}: ${num(L.length)} times in ${inD}` : `${parts[0]} in ${inD}`;
    const road = C.roadEnd(v), out = road || [v.x + 0.5, v.z + 0.5];
    const e = emit('moved', `The ${head.family} household packed up and left ${v.name} for good by the road: lightning had struck ${list}.`, { who: folk.map((q) => q.id), v: v.id, x: out[0], z: out[1], because: L.map((x) => x[1]), w: 3, d: { hh: h, n: L.length, days, home: nh, struck: L.map((x) => x[2]), go: folk.map((q) => [q.id, q.age >= ADULT ? `lightning had struck our household ${num(L.length)} times in ${inD}` : 'my family goes']) } });
    for (const q of folk) q.away = e;
    for (const q of walkers) awayPlan(q, v);
    C.sky('road', out[0], out[1]);
  }
  // (packing what they can carry, the grown ones, and out by the road to the edge of the land; again if anything stops them)
  function awayPlan(p, v) {
    const e = C.eventById(p.away), d = e && e.d, road = C.roadEnd(v), from = road || [v.x + 0.5, v.z + 0.5], rim = C.rimOf(from[0], from[1]);
    const steps = []; if (!p.carry && p.age >= HELPS) steps.push(['do', 6, 'lift'], ['fx', 'pack']);
    if (road) steps.push(['go', road[0], road[1]]);
    steps.push(['go', rim[0] + 0.5, rim[1] + 0.5], ['fx', 'away']);
    // (build 43: one who could bear the village no longer, walking out alone: their own reason, as the line of it keeps it)
    const mine = e && e.type !== 'moved' && d && d.go ? d.go.find((x) => x[0] === p.id) : null;
    if (mine) { planWhy = [['leave the valley', 0, C.past(mine[1])]]; return plan(p, 'away', steps, `Leaving ${v.name} for good: ${mine[1]}.`); }
    const why = d ? `lightning had struck our household ${num(d.n)} times in ${d.days === 1 ? 'one day' : `${num(d.days)} days`}` : 'the lightning would not leave us be';
    planWhy = [['leave the valley', 0, why]];
    plan(p, 'away', steps, p.age >= ADULT ? `Lightning has struck us ${d ? `${num(d.n)} times in ${d.days === 1 ? 'one day' : `${num(d.days)} days`}` : 'again and again'}. We are leaving ${v.name}.` : `Leaving ${v.name} with my family.`);
  }
  FX.pack = (p) => { p.carry = ['goods', 1]; };
  C.awayPlan = awayPlan;
  FX.away = (p) => {
    const v = village(p.village);
    const gone = (q) => { S.dead[q.id] = { id: q.id, name: q.name, family: q.family, sex: q.sex, born: q.born, died: S.t, age: q.age, mother: q.mother, father: q.father, spouse: q.spouse, kids: q.kids, village: q.village, epithet: q.epithet, cause: 'left', g: q.g, renown: q.renown, role: q.role, dead: true, left: true, ...(q.namedFor ? { namedFor: q.namedFor } : null) }; C.halt(q); q.gone = true; q.wake = 0; q.carry = null; };
    gone(p);
    // (the last of them on their feet over the edge: the little ones too small to walk go with them)
    if (!S.people.some((q) => !q.gone && q.away === p.away && q.age >= WALKS)) for (const q of S.people) if (!q.gone && q.away === p.away) gone(q);
    C.sweep = true; if (v) v.pop = C.members(v).length;
  };

  within(C, 'town', installTown);
  within(C, 'work', installWork);
  within(C, 'town', installRoofs);
  within(C, 'wild', installWild);
  within(C, 'work', installFar);                                           // (build 60, the second land: past the rim)
  within(C, 'sickness', installSick);
  installStats(C);
  installStory(C);                                                           // (sim.story: the record read as stories; a reader, like stats)
  installStanding(C);                                                        // (build 64: standings and the lean, read only: standing.js)
  installWorks(C);
  installMoot(C);                                                            // (build 71, the second land: the moot, the crafts under the great roof, keeping a standing: moot.js)                                                           // (build 65, the second land: the first common work, by culture: works.js)
  installFireside(C);                                                        // (build 72, the second land: talk at the fire in turns, and more ways out of a grudge: fireside.js)
  installRuins(C);                                                           // (build 72, the second land: empty huts and dead settlements fall to ruins: ruins.js)
  installRim(C);                                                             // (build 65.1, the second land: settlements past the rim, and the way of life as a reason to found: rim.js)
  if (!fresh && !(S.version >= 3)) C.migrateLegends();                     // a world saved when tales still belonged to villages
  if (!S.yards) { if (!fresh) C.yards(); S.yards = 1; }                    // a world saved before the goods yard was kept
  C.roofRecords();                                                         // (build 57, the second land) huts from before roofs were chosen

  // --- time -----------------------------------------------------------------------
  const setNow = (ms) => { S.ms = ms; S.t = ms / MS; };
  function hourly() {
    const hr = Math.round(S.ms / MS);
    if (hr % DAY === 0) dayTurns();                                      // (first of all at midnight: the hour runs before anything else due then)
    C.hourly(hr);
    const people = S.people; for (let i = 0; i < people.length; i++) hourlyPerson(people[i]);
    C.sickHour();                                                        // (chills, and who was close to whoever is catching)
    if (hr % DAY === 5) { for (const p of people.slice()) if (!p.gone) dailyPerson(p); C.daily(); }
  }
  // Advance the world by this many milliseconds: run every moment that falls due, in order.
  function stepMs(ms) {
    const target = S.ms + Math.max(0, Math.round(ms));
    while (heap.length && heap[0][0] <= target) {
      const e = hpop(), kind = e[2];
      if (kind === 0) { const p = byId.get(e[3]); if (!p || p.gone || p.wseq !== e[1]) continue; setNow(e[0]); p.wake = 0; wakePerson(p); }
      else if (kind === 1) { const a = aniById.get(e[3]); if (!a || a.gone || a.wseq !== e[1]) continue; setNow(e[0]); a.wake = 0; C.animalWakes(a); }
      else if (kind === 2) { if (e[0] !== S.hourAt) continue; setNow(e[0]); S.hourAt += MS; hpush([S.hourAt, -2, 2, 0]); hourly(); }
      else if (kind === 3) { if (e[0] !== S.fireAt) continue; setNow(e[0]); S.fireAt = 0; C.burn(); }
      else { if (!S.hand || e[0] !== S.hand.at) continue; setNow(e[0]); S.hand.at = 0; C.handDue(); if (news.on) { for (const p of S.people) news.touch.push(p, 0); for (const a of S.animals) news.touch.push(a, 1); } }
      if (unsettled()) settleLines();                                      // whoever sat down or got up at a fire or a door: the lines there worked out again
      if (news.on) { if (kind === 2) for (const p of S.people) news.touch.push(p, 0); if (news.acts.length || news.touch.length) flush(); }      // (the hour's round: ages, looks, sickness, for everyone)
      if (C.sweep) { C.sweep = false; if (news.on) { for (const p of S.people) if (p.gone) news.out.push({ k: 'gone', of: 'p', who: p.id }); for (const a of S.animals) if (a.gone) news.out.push({ k: 'gone', of: 'a', who: a.id }); } S.people = S.people.filter((p) => !p.gone); const gone = S.animals.filter((a) => a.gone); if (gone.length) { for (const a of gone) aniById.delete(a.id); S.animals = S.animals.filter((a) => !a.gone); } }
      if (S.grow) return;                                                  // (build 67: the land is to grow first: createSim)
    }
    setNow(target);
  }

  // (with opts.prof, the core's own parts timed under their names: see stats.js)
  if (C.prof) {
    const P = C.prof; decide = P.wrap('decide', decide); startLeg = P.wrap('paths', startLeg); C.tread = tread = P.wrap('paths', tread); P.by(T, ['path', 'flush', 'lineCost', 'clear', 'near'], 'paths');
    settleLines = P.wrap('lines', settleLines); hourly = P.wrap('hours', hourly); stepMs = P.root(stepMs);
  }
  if (fresh) { C.begin(); settleLines(); }
  // (Re)build the heap from what everybody is waiting for. After a save or a fork this gives exactly the same order.
  for (const p of S.people) if (p.wake) hpush([p.wake, p.wseq, 0, p.id]);
  for (const p of S.people) if (p.task && p.task.k === 'play' && p.task.by) carers.add(p.task.by);
  for (const p of S.people) { const id = waitsFor(p); if (id && p.task.t1 > S.ms) waitOn(p, id); }
  for (const a of S.animals) if (a.wake) hpush([a.wake, a.wseq, 1, a.id]);
  hpush([S.hourAt, -2, 2, 0]); if (S.fireAt) hpush([S.fireAt, -1, 3, 0]); if (S.hand?.at) hpush([S.hand.at, -3, 4, 0]);

  // Where a person or animal is at this instant, without disturbing anything: [x, z, how far through a doorway (0..1 or -1)].
  function pos(o, out = [0, 0, -1]) {
    const g = o.leg; out[2] = -1;
    if (g) { const f = clamp((S.ms - g[2]) / (g[5] - g[2])); out[0] = g[0] + (g[3] - g[0]) * f; out[1] = g[1] + (g[4] - g[1]) * f; return out; }
    out[0] = o.x; out[1] = o.z;
    if (o.io) { const b = building(o.io[0]), f = clamp((S.ms - o.io[2]) / (o.io[3] - o.io[2])); if (b) { const d = door(b), cx = b.x + b.w / 2, cz = b.z + b.d / 2 + 0.2, k = o.io[1] > 0 ? f : 1 - f; out[0] = d[0] + (cx - d[0]) * k; out[1] = d[1] + (cz - d[1]) * k; out[2] = k; } }
    return out;
  }
  // --- the first messages (build 35) -------------------------------------------------------------------------------
  // The page is to be shown only what messages bring (the plan's rehearsal for a server). While it listens (listen(true)),
  // each moment lived sends a small message for every act begun in it ('act': who, of a person 'p' or an animal 'a', what,
  // at, to (where a walk ends, or null), t0 and dur in ms), carrying, for the last act of each, what the page needs to draw
  // them as they now are (s: see shot). The hour's round sends each person as they are ('state'), and a god's hand everyone;
  // one taken out of the world sends 'gone'; a stroke from the sky sends 'sky' (what: bolt, star, bloom, at x, z). Nothing
  // is noted while it does not listen (a skip, a catch-up: nothing is spent on it there), and once it listens again one
  // fresh full picture goes first ('picture': everyone and every animal as they are). news() hands over what has been sent
  // since it was last asked. None of it is in the world or its save: a world lives the same whether it is listened to or not.
  const shotPerson = (p) => {
    const t = p.task, nx = t && t.steps[t.i + 1], v = village(p.village), g = p.g;
    return { id: p.id, name: p.name, x: p.x, z: p.z, heading: p.heading, act: p.act, leg: p.leg && p.leg.slice(), io: p.io && p.io.slice(), in: p.in, asleep: p.asleep,
      carry: p.carry ? p.carry[0] : null, task: t ? { k: t.k, t0: t.t0, t1: t.t1, next: nx ? nx[0] : null } : null, lk: p.lk, sick: !!p.sick, age: p.age, sex: p.sex, kids: p.kids.slice(),
      g: { skin: g.skin, hair: g.hair, red: g.red, style: g.style, tall: g.tall, bulk: g.bulk, eye: g.eye }, family: p.family, village: p.village, color: v ? v.color : -1, head: !!v && v.head === p.id, role: p.role, coat: p.coat, ...(p.far ? { far: 1 } : null), ...(p.lost ? { lost: 1 } : null), ...(p.carry && (p.carry[0] === 'cart' || p.carry[0] === 'sledge') && p.carry[1] > 0 ? { load: p.carry[1] } : null) };
  };
  const shotAnimal = (a) => ({ id: a.id, type: a.type, x: a.x, z: a.z, heading: a.heading, act: a.act, leg: a.leg && a.leg.slice(), born: a.born, gone: !!a.gone });
  const picture = () => ({ k: 'picture', ms: S.ms, people: S.people.map(shotPerson), animals: S.animals.map(shotAnimal) });
  function flush() {
    const a = news.acts, t = news.touch, out = news.out, last = new Map();
    for (let i = 0; i < a.length; i += 8) { const g = a[i + 5], m = { k: 'act', of: a[i + 1] ? 'a' : 'p', who: a[i].id, what: a[i + 4], at: g ? [g[0], g[1]] : [a[i + 6], a[i + 7]], to: g ? [g[3], g[4]] : null, t0: a[i + 2], dur: a[i + 3] - a[i + 2] }; out.push(m); last.set(a[i], m); }
    for (let i = 0; i < t.length; i += 2) if (!last.has(t[i])) { const m = { k: 'state', of: t[i + 1] ? 'a' : 'p', who: t[i].id }; out.push(m); last.set(t[i], m); }
    for (const [o, m] of last) m.s = m.of === 'a' ? shotAnimal(o) : shotPerson(o);
    a.length = 0; t.length = 0;
  }
  const NONE = [];
  function listen(on) { on = !!on; if (on && !news.on) { news.acts.length = 0; news.touch.length = 0; news.out.push(picture()); } news.on = on; }
  function takeNews() { if (!news.out.length) return NONE; const o = news.out; news.out = []; return o; }
  const summary = () => ({ t: S.t, pop: S.people.length, villages: S.villages.filter((v) => v.pop > 0).map((v) => ({ id: v.id, name: v.name, pop: v.pop })), dead: Object.keys(S.dead).length, events: S.events.length, tales: S.tales.length });
  return {
    S, C, stepMs, step: (seconds) => stepMs(seconds * 1000), summary, calendar, nm, moodOf, home, pos, sun, years,
    get dirty() { return C.dirty; }, get flash() { return C.flash; }, get pending() { return heap.length; },
    save: () => pack(S),
    hash: () => hashText(pack(S)),
    fork: () => createSim({ state: structuredClone(S) }),
    person: C.anyone, village, why: C.why, story: C.story, taleText: C.taleText, title: C.title, held: C.held, saga: C.saga, placeAt: C.placeAt,
    god: (kind, x, z, w = 0) => { const e = C.god(kind, x, z, w); if (unsettled()) settleLines(); if (news.on) { for (const p of S.people) news.touch.push(p, 0); for (const a of S.animals) news.touch.push(a, 1); flush(); } return e; },
    listen, news: takeNews, get listening() { return news.on; }, ms: () => S.ms,
    foodDays: (v) => C.foodDays(v),
    // (build 39) the hand: each power's allowance and measure as they stand now, and what the last press came to (wild.js)
    hand: () => Object.fromEntries(Object.entries(C.HAND).map(([k, [max, wait, storm, per = 24]]) => { const h = C.handNow(k); return [k, { max, wait, storm, per, a: h ? h.a : max, m: h ? h.m : 0, n: h ? h.n : 0, from: h ? h.from : null, q: h ? h.q.length : 0, how: h ? h.how : '', tp: h ? h.tp : null, last: h ? h.last : null, no: h ? h.no || '' : '', tn: h ? h.tn ?? null : null, calm: h ? h.calm ?? null : null, next: h && h.q.length ? Math.max(S.ms, h.last + wait * 1000) : null, ready: h ? Math.max(S.ms, h.last + wait * 1000) : S.ms }]; })),
    said: (e) => C.said(e),
    // (build 53) the land's pieces: which sleep, and since when (land.js naps)
    naps: () => C.naps.counts(), napAt: (x, z) => C.naps.at(x, z),
    customSaid: (c) => C.customSaid(c),
    // (build 64) a settlement's standing, room and lean, read only; standings taken up once (standing.js)
    standing: (v) => C.standing(v), lean: (v) => C.leanOf(v), takeUp: (fresh = false) => C.takeUp(fresh),
    // (build 65) a settlement's common work, read: the raising (steps, waits, who gave) and the raised work (works.js)
    works: (v) => C.worksRead(v), voiceWords: (c, V, w, o) => C.voiceText(c, V, w, o),                                      // (build 41: a custom as it is told: a dropped saying left out)
  };
}
