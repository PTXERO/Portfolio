// Emberwick Saga: the land in pieces (build 53). The land has no edge: the valley is the first few pieces of it, and any
// piece anywhere is worked out from the seed and its place alone (world.js landRules), the same now or in a year, here
// or on the server. Nothing beyond the valley is kept: a piece is worked out when somebody looks at it and forgotten
// again (a few hundred are remembered for whoever keeps looking at the same ground).
//
// Inside the valley each piece also sleeps (naps, below). Pure data and functions with no rendering, like world.js.
import { landRules, regrowRect, boxOf, WATER, GRASS } from './world.js?b=70';

export const CH = 20;                  // a piece of land is 20 metres (tiles) square; the valley of 120 is six by six
export const MARGIN = 10;              // a villager this near a piece (metres from its edge) keeps it awake
export const pieceOf = (x) => Math.floor(x / CH);

// --- pieces beyond the valley, worked out from position alone ------------------------------------------------------------
// One world's land (its seed, and the valley's size N, which is the scale its river is measured on). piece(cx, cz) gives a
// piece's tiles (kind, fert: CH*CH, row by row) and what first grows on it (trees, nodes, in the valley's own coordinates),
// exactly as generate() would have put them had the valley been that much larger. home(cx, cz): the piece is the valley's.
const KEEP = 160;
export function landOf(seed, N, gen = 1) {
  const R = landRules(seed, N, gen), cache = new Map();
  const home = (cx, cz) => cx >= 0 && cz >= 0 && cx * CH < N && cz * CH < N;
  function piece(cx, cz) {
    const key = cx * 65536 + cz; let p = cache.get(key);
    if (p) { cache.delete(key); cache.set(key, p); return p; }
    const x0 = cx * CH, z0 = cz * CH, kind = new Uint8Array(CH * CH), fert = new Uint8Array(CH * CH);
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) { const [k, f] = R.tile(x0 + x, z0 + z); kind[z * CH + x] = k; fert[z * CH + x] = f; }
    const at = (x, z) => (x >= x0 && z >= z0 && x < x0 + CH && z < z0 + CH ? kind[(z - z0) * CH + x - x0] : R.kindOf(x, z));
    const trees = [], nodes = [];
    for (let z = z0; z < z0 + CH; z++) for (let x = x0; x < x0 + CH; x++) { const g = R.growth(x, z, at); if (g) (g.type ? nodes : trees).push(g); }
    p = { cx, cz, x0, z0, kind, fert, trees, nodes };
    cache.set(key, p); if (cache.size > KEEP) cache.delete(cache.keys().next().value);
    return p;
  }
  // one tile anywhere: [kind, fert]
  const tileAt = (x, z) => R.tile(Math.floor(x), Math.floor(z));
  return { seed, N, gen, CH, home, piece, tileAt, cached: () => cache.size };
}

// --- the known world -----------------------------------------------------------------------------------------------------
// What the living know of the land. In a world of the first generation that is the valley they were born in, all of it,
// and nothing past its rim (nobody has yet gone past it and come back to tell of it). In a world of the second (build 54,
// S.gen 2) it is kept piece by piece (S.known): each piece of the valley remembers the last few living people who walked
// on it or within MARGIN of it (KNOW of them, with the hour each was last there). A piece is known while one of them is
// alive and was there within FORGET hours: so the land closes again, slowly, over ground nobody living remembers. The
// first party know the land round where they stopped: they looked it over before they chose it (TOLD metres round the
// fire, recorded as each of them having been there that hour). The picture's clouds and the map show exactly this.
export const KNOW = 4, FORGET = 2 * 365 * 24, TOLD = 26;
const knownGen = (S) => (S.gen || 1) >= 2;
// (build 67: the pieces of the land's box, land.js and world.js boxOf: [px0, pz0, nw, nh], the box's first piece each way
// and how many pieces it is across and down; the valley's own n x n from nought until the land grows)
export const pieceBox = (S) => { const [x0, z0, w, h] = boxOf(S); return [Math.floor(x0 / CH), Math.floor(z0 / CH), Math.ceil(w / CH), Math.ceil(h / CH)]; };
// is piece c (of the box's nw x nh) known now? alive(id): is that person living
export function pieceKnown(S, c, alive) {
  const K = S.known; if (!K) return true;
  for (let k = 0; k < KNOW; k++) { const id = K.who[c * KNOW + k]; if (id > 0 && S.t - K.when[c * KNOW + k] < FORGET && alive(id)) return true; }
  return false;
}
const aliveIn = (S) => { const m = new Map(); for (const p of S.people) if (!p.gone) m.set(p.id, 1); return (id) => m.has(id); };
// The known pieces as a mask over [cx0, cz0, cx1, cz1] (the last exclusive), and that box: the pieces of the land's box
// (the valley's, until the land grows).
export function knownPieces(S) { const [a, b, w, h] = pieceBox(S); return [a, b, a + w, b + h]; }
export function knownMask(S) {
  const [, , w, h] = pieceBox(S), out = new Uint8Array(w * h);
  if (!knownGen(S) || !S.known) { out.fill(1); return out; }
  const alive = aliveIn(S); for (let c = 0; c < w * h; c++) out[c] = pieceKnown(S, c, alive) ? 1 : 0;
  return out;
}
export function knownAt(S, x, z, mask = null) {
  const [x0, z0, W, H] = boxOf(S);
  if (!(x >= x0 && z >= z0 && x < x0 + W && z < z0 + H)) return false;
  if (!knownGen(S) || !S.known) return true;
  const [a, b, w] = pieceBox(S), c = (pieceOf(z) - b) * w + pieceOf(x) - a;
  return mask ? !!mask[c] : pieceKnown(S, c, aliveIn(S));
}
// The record kept as the world goes (second generation only): been(p, x, z) at each end of every walk. Who first knew a
// piece and since when is not kept; who knows it now is.
export function installKnown(C) {
  const S = C.S, [PX, PZ, n, nh] = pieceBox(S), count = n * nh;
  if (!knownGen(S)) return { been: () => {}, told: () => {}, on: false };
  if (!S.known || !S.known.who || S.known.who.length !== count * KNOW) S.known = { who: new Int32Array(count * KNOW), when: new Int32Array(count * KNOW) };
  const K = S.known;
  // person id was at piece c at hour h: they take (or refresh) a place among its rememberers, pushing out the one there
  // longest ago (a dead one first)
  function put(c, id, h) {
    let slot = -1, old = Infinity;
    for (let k = 0; k < KNOW; k++) { const j = c * KNOW + k; if (K.who[j] === id) { slot = j; break; } const age = K.who[j] <= 0 || !C.living(K.who[j]) ? -Infinity : K.when[j]; if (age < old) { old = age; slot = j; } }
    K.who[slot] = id; K.when[slot] = h;
  }
  const been = (p, x, z) => {
    const h = Math.floor(S.t), a = Math.max(0, pieceOf(x - MARGIN) - PX), b = Math.min(n - 1, pieceOf(x + MARGIN) - PX), e = Math.max(0, pieceOf(z - MARGIN) - PZ), f = Math.min(nh - 1, pieceOf(z + MARGIN) - PZ);
    for (let q = e; q <= f; q++) for (let r = a; r <= b; r++) put(q * n + r, p.id, h);
  };
  // the party that chose a place had looked over the land round it
  const told = (folk, x, z) => { const h = Math.floor(S.t); for (let c = 0; c < count; c++) { const cx = (c % n + PX) * CH + CH / 2, cz = (((c / n) | 0) + PZ) * CH + CH / 2; if (Math.max(Math.abs(cx - x), Math.abs(cz - z)) <= TOLD + CH / 2) for (const p of folk.slice(0, KNOW)) put(c, p.id, h); } };
  return { been, told, on: true };
}

// --- the land past the rim (build 60) ------------------------------------------------------------------------------------
// A world of the second land keeps what its scouts have seen beyond the valley's rim (S.far, far.js): each piece they
// walked or looked over from where they stood is remembered, like the valley's own pieces, by the last few living people
// who were there or heard it told at the fire (FAR_KNOW of them), and forgotten when none of them is alive and there
// within FORGET hours. What grows there is still worked out from position alone (landOf); only what was cut is kept.
export const FAR_KNOW = 6;
export const farKey = (cx, cz) => `${cx},${cz}`;
// is the far piece record r known now? alive(id): is that person living
export function farKnownOf(S, r, alive) { for (let k = 0; k < r.who.length; k++) if (S.t - r.when[k] < FORGET && alive(r.who[k])) return true; return false; }
// every far piece known now, as a Set of farKey (empty in a world of the first generation, or one nobody has scouted from)
export function farKnownSet(S) {
  const out = new Set(); if (!knownGen(S) || !S.far || !S.far.pc) return out;
  const alive = aliveIn(S); for (const k in S.far.pc) if (farKnownOf(S, S.far.pc[k], alive)) out.add(k);
  return out;
}
// is the piece (cx, cz) known now, inside the valley or past its rim (far: farKnownSet, mask: knownMask, for many asks)
export function pieceKnownAt(S, cx, cz, mask = null, far = null) {
  const [a, b, n, nh] = pieceBox(S);
  if (cx >= a && cz >= b && cx < a + n && cz < b + nh) return mask ? !!mask[(cz - b) * n + cx - a] : knownAt(S, cx * CH + 1, cz * CH + 1);
  return (far || farKnownSet(S)).has(farKey(cx, cz));
}

// --- land that sleeps ----------------------------------------------------------------------------------------------------
// Each day the grass takes back the footprints and ash cools (wild.js). That is the land's own daily work, and in a
// world without an edge it must not cost anything where nothing is happening. So a piece whose ground has nothing left to
// fade (no footprint off the laid stone, no ash) is still, and the day's pass skips it; and a still piece with no
// villager within MARGIN of it is asleep, since the day it fell asleep (S.naps.since, in the world's hours; -1 awake).
// It wakes the moment anything touches its ground (stir: a foot, a stone laid, a stroke of lightning) or a villager comes
// near. Skipping a still piece changes nothing: the pass would have left it exactly as it is (every cell nought or laid,
// every tile's reading already its cells'), so the world lives the same, to the bit, as when every tile was passed over.
// A watcher's camera wakes nothing: only the world's own people and acts do.
export function installNaps(C) {
  const S = C.S, L = S.land, [X0, Z0, W, H] = boxOf(S), [PX, PZ, n, nh] = pieceBox(S), count = n * nh;
  if (!S.naps || !S.naps.since || S.naps.since.length !== count) S.naps = { since: new Int32Array(count).fill(-1) };
  const since = S.naps.since, still = new Uint8Array(count), near = new Uint8Array(count);
  for (let c = 0; c < count; c++) still[c] = since[c] >= 0 ? 1 : 0;           // (asleep is always still: see day)
  const dec = new Uint8Array(256);
  // something has touched tile i: its piece is no longer still, and if it slept it is awake
  const stir = (i) => { const c = (((i / W) | 0) / CH | 0) * n + ((i % W) / CH | 0); still[c] = 0; since[c] = -1; };
  // somebody's walk ends (or begins) at (x, z): every piece within MARGIN of it is awake (its ground stays still: being
  // near does not change it); so a piece sleeps only while nobody comes near, not merely nobody at the day's end
  const seen = (x, z) => { const a = Math.max(0, pieceOf(x - MARGIN) - PX), b = Math.min(n - 1, pieceOf(x + MARGIN) - PX), e = Math.max(0, pieceOf(z - MARGIN) - PZ), f = Math.min(nh - 1, pieceOf(z + MARGIN) - PZ); for (let q = e; q <= f; q++) for (let p = a; p <= b; p++) since[q * n + p] = -1; };
  // The day's pass (wild.js): the grass takes back a tau-th of the wear and ash cools by a step, piece by piece where
  // anything can change; then which pieces sleep. Returns the tiles whose reading changed (as regrow does).
  function day(tau, dirty) {
    const changed = [];
    if (tau) for (let w = 0; w < 256; w++) dec[w] = w - ((w + tau - 1) / tau | 0);
    for (let cz = 0, c = 0; cz < nh; cz++) for (let cx = 0; cx < n; cx++, c++) {
      if (still[c]) continue;
      const x0 = cx * CH, z0 = cz * CH, x1 = Math.min(W, x0 + CH), z1 = Math.min(H, z0 + CH);      // (the grid's own tiles)
      let fading = regrowRect(L, W, tau, dirty, x0, z0, x1, z1, changed, dec);
      for (let z = z0; z < z1; z++) for (let i = z * W + x0, e = z * W + x1; i < e; i++) if (L.burnt[i]) { L.burnt[i] -= 1; if (L.burnt[i] < 8) { L.burnt[i] = 0; dirty.add(i); } else fading = true; }
      if (!fading) still[c] = 1;
    }
    // who is near which piece (where each living person stands, and where a walk in hand ends)
    near.fill(0);
    const mark = (x, z) => { const a = Math.max(0, pieceOf(x - MARGIN) - PX), b = Math.min(n - 1, pieceOf(x + MARGIN) - PX), e = Math.max(0, pieceOf(z - MARGIN) - PZ), f = Math.min(nh - 1, pieceOf(z + MARGIN) - PZ); for (let q = e; q <= f; q++) for (let p = a; p <= b; p++) near[q * n + p] = 1; };
    for (const p of S.people) { if (p.gone) continue; mark(p.x, p.z); if (p.leg) mark(p.leg[3], p.leg[4]); }
    const hour = Math.floor(S.t);
    for (let c = 0; c < count; c++) { if (near[c] || !still[c]) since[c] = -1; else if (since[c] < 0) since[c] = hour; }
    return changed;
  }
  // a piece's state, for whoever tells of it: { piece, asleep, since (hours), still }
  const at = (x, z) => { const cx = pieceOf(x), cz = pieceOf(z); if (cx < PX || cz < PZ || cx >= PX + n || cz >= PZ + nh) return null; const c = (cz - PZ) * n + cx - PX; return { cx, cz, asleep: since[c] >= 0, since: since[c], still: !!still[c] }; };
  const counts = () => { let asleep = 0, quiet = 0; for (let c = 0; c < count; c++) { if (since[c] >= 0) asleep++; if (still[c]) quiet++; } return { pieces: count, asleep, still: quiet }; };
  return { stir, seen, day, at, counts, n };
}
export { WATER, GRASS };
