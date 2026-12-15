// Emberwick Saga: measures of the world that change nothing in it. The state hash, the golden digest and its projection,
// the world's counts for the ensemble and the benches, and the profile by domain (only when createSim is given
// opts.prof). Nothing here draws on the sim's dice, writes to S, or runs unless asked.
//
// sim.hash()   FNV-1a (32 bits, over the UTF-8 bytes) of the save text, pack(S): two worlds with the same hash are the
//              same world, byte for byte. Every determinism test uses it. (tools/saga-bench.mjs --hash-only keeps its
//              own, stronger state hash: the save text and everything a watcher reads, which is the proof that a change
//              meant to be invisible is.)
// digest(S)    FNV-1a over an explicit projection of S: DIGEST_KEYS is the behavioural state it covers (people, animals,
//              buildings, the land's kinds and wear, the dice and the clock); DIGEST_SKIP is bookkeeping it never reads
//              (versions, timers, counters, caches, indexes, and every reason kept for a card: any key named why, swhy,
//              dwhy or ending in Why, at any depth). So a build that only adds bookkeeping, or records reasons in a new
//              way, keeps every golden digest. DIGEST_OUT names the rest of the world, left out of the projection: it
//              follows from what the people, the animals and the dice do (and a change in what is drawn shows at once
//              in the dice). A new top-level key in S goes into one of the three lists.
// worldStats   the counts the perturbation ensemble and the benches compare: people, births, deaths by cause, buildings,
//              tales and tellings, sickness, paths.
// profiler     time per domain inside stepMs: each function an installX(C) puts on C (or C.FX, C.inc) is timed under its
//              domain, as are the core's decide, walking and path finding, the fire's lines and the hour's round, and
//              what is left of the step is 'rest'. The time is exclusive (a call from one domain into another is
//              charged to the one it went into), so the domains add up to the whole step.

// ---- FNV-1a -----------------------------------------------------------------------------------------------------------
const OFFSET = 0x811c9dc5, PRIME = 0x01000193;
// (a string is hashed as its UTF-8 bytes, worked out as it goes: no copy of a save is made)
export function fnvText(s, h = OFFSET) {
  for (let i = 0, n = s.length; i < n; i++) {
    let c = s.charCodeAt(i);
    if (c < 0x80) { h = Math.imul(h ^ c, PRIME); continue; }
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < n) { const d = s.charCodeAt(i + 1); if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } }
    if (c < 0x800) { h = Math.imul(h ^ (0xc0 | (c >> 6)), PRIME); }
    else if (c < 0x10000) { h = Math.imul(h ^ (0xe0 | (c >> 12)), PRIME); h = Math.imul(h ^ (0x80 | ((c >> 6) & 63)), PRIME); }
    else { h = Math.imul(h ^ (0xf0 | (c >> 18)), PRIME); h = Math.imul(h ^ (0x80 | ((c >> 12) & 63)), PRIME); h = Math.imul(h ^ (0x80 | ((c >> 6) & 63)), PRIME); }
    h = Math.imul(h ^ (0x80 | (c & 63)), PRIME);
  }
  return h;
}
export function fnvBytes(a, h = OFFSET) { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], PRIME); return h; }
export const hex8 = (h) => (h >>> 0).toString(16).padStart(8, '0');
export const hashText = (s) => hex8(fnvText(s));

// ---- the golden digest ------------------------------------------------------------------------------------------------
// What the digest reads: top-level keys of S whole (with DIGEST_SKIP's dotted keys taken out at every depth), and of the land
// only its kinds and its wear.
export const DIGEST_KEYS = ['t', 'rng', 'people', 'animals', 'buildings', 'land.kind', 'land.wear'];
// Bookkeeping, never read by the digest: top-level keys of S (the save's version and the migrations it has had, the
// clock's queue counter and next number, the hour's and the fire's timers, the clock in ms, which t already is, revision
// counters and caches), and, written with a leading dot, keys skipped at any depth inside what it reads (the queue's
// sequence number of a waking, and every reason kept for a card: why, whyT, swhy, dwhy and any key ending in Why).
export const DIGEST_SKIP = ['naps', 'version', 'ver', 'seq', 'next', 'hourAt', 'fireAt', 'ms', 'loreRev', 'yards', 'groves', 'bushRoom', '.wseq', '.why', '.whyT', '.swhy', '.dwhy', '.*Why'];
// The rest of the world, outside the projection (covered whole by sim.hash()).
export const DIGEST_OUT = ['seed', 'N', 'frRec', 'dear', 'land.fert', 'land.occ', 'land.burnt', 'land.trail', 'land.road', 'land.paved', 'sites', 'trees', 'nodes', 'items', 'packs', 'lamps', 'dead', 'bodies', 'villages', 'graves', 'fires',
  'events', 'tales', 'places', 'rumours', 'wars', 'courts', 'hist', 'weather', 'tension', 'lastInc', 'gods', 'ills', 'outbreaks', 'cond', 'blaze', 'cart', 'winterEv', 'firsts', 'hand', 'shel', 'trips'];
const DEEP = new Set(DIGEST_SKIP.filter((k) => k[0] === '.' && k[1] !== '*').map((k) => k.slice(1)));
const SUFFIX = DIGEST_SKIP.filter((k) => k.startsWith('.*')).map((k) => k.slice(2));
const skipKey = (k) => DEEP.has(k) || SUFFIX.some((x) => k.length > x.length && k.endsWith(x));
const skipper = (k, v) => (k && skipKey(k) ? undefined : v);
// (typed arrays inside what the digest reads, if any ever are, are read as their numbers)
const plain = (k, v) => (k && skipKey(k) ? undefined : ArrayBuffer.isView(v) ? Array.from(v) : v);
export function digest(S) {
  let h = OFFSET;
  for (const key of DIGEST_KEYS) {
    const [a, b] = key.split('.'), v = b ? S[a] && S[a][b] : S[a];
    h = fnvText(`|${key}=`, h);
    if (ArrayBuffer.isView(v)) h = fnvBytes(v, h);
    else { const s = JSON.stringify(v === undefined ? null : v, typeof v === 'object' && v ? plain : skipper); h = fnvText(s === undefined ? 'null' : s, h); }
  }
  return hex8(h);
}

// ---- the world's counts -----------------------------------------------------------------------------------------------
// What a death was of, in a few kinds (the sickness by name).
export function deathKind(cause) {
  const c = String(cause || '');
  if (/^of (?:the |a |wound-)/.test(c) && !/^of the cold$/.test(c)) return c.replace(/^of /, '');
  if (c === 'of hunger') return 'hunger'; if (c === 'of thirst') return 'thirst'; if (c === 'of the cold') return 'cold';
  if (c === 'of old age') return 'old age'; if (c === 'in childbirth') return 'childbirth'; if (c === 'in the cradle') return 'cradle';
  if (c === 'under a falling tree') return 'falling tree'; if (c === 'in the water' || c === 'through the ice') return 'drowned';
  return 'wounds';
}
// Counts of the world as it stands, and of births and deaths since t0 (hours; all of them by default). Read-only.
export function worldStats(S, t0 = -Infinity) {
  let pop = 0, adults = 0, kids = 0, births = 0, deaths = 0, left = 0; const by = {};
  for (const p of S.people) { if (p.gone) continue; pop++; if (p.age >= 16) adults++; else kids++; if (p.born >= t0 && (p.mother || p.father)) births++; }
  for (const id in S.dead) {
    const d = S.dead[id]; if (d.born >= t0 && (d.mother || d.father) && !d.left) births++;
    if (!(d.died >= t0)) continue; if (d.left) { left++; continue; }
    deaths++; const k = deathKind(d.cause); by[k] = (by[k] || 0) + 1;
  }
  let built = 0, homes = 0, fields = 0, monuments = 0; for (const b of S.buildings) if (b.prog >= 1) { built++; if (b.kind === 'field') fields++; else if (b.kind === 'hut' || b.kind === 'tent') homes++; else if (b.kind === 'monument') monuments++; }
  let tellings = 0; for (const t of S.tales) for (const v in t.told || {}) tellings += t.told[v];
  let cases = 0; for (const s of S.ills || []) cases += s.n || 0;
  const obs = S.outbreaks || [], L = S.land; let worn = 0, roads = 0; for (let i = 0; i < L.wear.length; i++) { if (L.wear[i] >= 40) worn++; if (L.road && L.road[i]) roads++; }
  return {
    t: S.t, pop, adults, kids, villages: S.villages.filter((v) => v.pop > 0).length, births, deaths, left, byCause: by,
    buildings: built, homes, fields, monuments, graves: (S.graves || []).length, lamps: (S.lamps || []).length, roads, worn,
    tales: S.tales.length, tellings, cases, outbreaks: obs.length, outbreaks2: obs.filter((o) => o.n >= 2).length, sick: S.people.filter((p) => !p.gone && p.sick).length,
    animals: S.animals.filter((a) => !a.gone).length, events: S.events.length,
  };
}
// C.stats(): the counts and the digest, for tests and benches.
export function installStats(C) { C.stats = (t0) => ({ digest: digest(C.S), ...worldStats(C.S, t0) }); }

// ---- the dice -----------------------------------------------------------------------------------------------------------
// How many draws on the dice lie between two values of S.rng: each draw (world.js rnd) adds 0x6D2B79F5 to it, which is
// odd, so the count is the difference times that number's inverse, modulo 2^32. Nothing is drawn to find it.
const RNG_STEP_INV = 0xdc58aa5d;                                    // (0x6D2B79F5 * 0xdc58aa5d = 1, modulo 2^32)
export const drawsBetween = (a, b) => Math.imul((b - a) | 0, RNG_STEP_INV) >>> 0;

// ---- the profile by domain --------------------------------------------------------------------------------------------
const clock = typeof performance !== 'undefined' && performance.now ? () => performance.now() : () => Date.now();
// C.prof: { ms: {domain: ms}, draws: {domain: draws on the dice}, calls: {domain: calls into it}, out: {domain: calls
// out of it into another}, total, steps, wrap(domain, fn), root(fn), by(obj, keys, domain), reset(), report(), onCall }.
// Time and draws are charged to the domain running when they happen. Each call from one domain into another reads the
// clock twice, and that cost (some 0.2 us, more where a small function is called very often) falls about half on each
// side: the bench measures it against an unprofiled run and takes it off (calls and out say how many there were).
// onCall, if set to a function, is told of every timed call as it ends: onCall(domain, args, draws made inside it).
export function profiler(S) {
  const P = { ms: Object.create(null), draws: Object.create(null), calls: Object.create(null), out: Object.create(null), total: 0, steps: 0, cur: null, t: 0, r: 0, onCall: null };
  const charge = (t) => { const c = P.cur; P.ms[c] = (P.ms[c] || 0) + (t - P.t); P.t = t; const r = S.rng; if (r !== P.r) { P.draws[c] = (P.draws[c] || 0) + drawsBetween(P.r, r); P.r = r; } };
  // (outside a step nothing is timed, and a call within the domain already running is not timed again)
  P.wrap = (dom, fn) => {
    if (typeof fn !== 'function' || fn.profDomain) return fn;
    const w = function (...a) {
      if (P.cur === null || P.cur === dom) return fn.apply(this, a);
      const was = P.cur, r0 = S.rng; charge(clock()); P.cur = dom; P.calls[dom] = (P.calls[dom] || 0) + 1; P.out[was] = (P.out[was] || 0) + 1;
      try { return fn.apply(this, a); } finally { charge(clock()); P.cur = was; if (P.onCall) P.onCall(dom, a, drawsBetween(r0, S.rng)); }
    };
    w.profDomain = dom; return w;
  };
  // stepMs: the whole step, what no domain claims charged to 'rest'
  P.root = (fn) => function (...a) {
    if (P.cur !== null) return fn.apply(this, a);
    const t0 = clock(); P.cur = 'rest'; P.t = t0; P.r = S.rng;
    try { return fn.apply(this, a); } finally { const t = clock(); charge(t); P.total += t - t0; P.steps++; P.cur = null; }
  };
  P.by = (obj, keys, dom) => { for (const k of keys) if (typeof obj[k] === 'function') obj[k] = P.wrap(dom, obj[k]); };
  P.reset = () => { for (const o of [P.ms, P.draws, P.calls, P.out]) for (const k in o) o[k] = 0; P.total = 0; P.steps = 0; };
  P.report = () => ({ total: P.total, steps: P.steps, ms: { ...P.ms }, draws: { ...P.draws }, calls: { ...P.calls }, out: { ...P.out } });
  return P;
}
// Run an install under its domain: whatever functions it puts on C, C.FX and C.inc are timed as that domain. Without
// opts.prof it is simply install(C).
export function within(C, dom, install) {
  const P = C.prof; if (!P) return install(C);
  const k0 = new Set(Object.keys(C)), f0 = new Set(Object.keys(C.FX)), i0 = new Set(Object.keys(C.inc));
  const r = install(C);
  P.by(C, Object.keys(C).filter((k) => !k0.has(k)), dom);
  P.by(C.FX, Object.keys(C.FX).filter((k) => !f0.has(k)), dom);
  P.by(C.inc, Object.keys(C.inc).filter((k) => !i0.has(k)), dom);
  return r;
}
// The domains a report holds, in the order the bench prints them.
export const DOMAINS = ['decide', 'paths', 'lines', 'hours', 'work', 'town', 'wild', 'legends', 'sickness', 'rest'];
