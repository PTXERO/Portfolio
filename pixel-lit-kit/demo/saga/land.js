// Emberwick Saga: the land in pieces (build 53). The land has no edge: the valley is the first few pieces of it, and any
// piece anywhere is worked out from the seed and its place alone (world.js landRules), the same now or in a year, here
// or on the server. Nothing beyond the valley is kept: a piece is worked out when somebody looks at it and forgotten
// again (a few hundred are remembered for whoever keeps looking at the same ground).
//
// Inside the valley each piece also sleeps (naps, below). Pure data and functions with no rendering, like world.js.
import { landRules, regrowRect, WATER, GRASS } from './world.js?b=53';

export const CH = 20;                  // a piece of land is 20 metres (tiles) square; the valley of 120 is six by six
export const MARGIN = 10;              // a villager this near a piece (metres from its edge) keeps it awake
export const pieceOf = (x) => Math.floor(x / CH);

// --- pieces beyond the valley, worked out from position alone ------------------------------------------------------------
// One world's land (its seed, and the valley's size N, which is the scale its river is measured on). piece(cx, cz) gives a
// piece's tiles (kind, fert: CH*CH, row by row) and what first grows on it (trees, nodes, in the valley's own coordinates),
// exactly as generate() would have put them had the valley been that much larger. home(cx, cz): the piece is the valley's.
const KEEP = 160;
export function landOf(seed, N) {
  const R = landRules(seed, N), cache = new Map();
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
  return { seed, N, CH, home, piece, tileAt, cached: () => cache.size };
}

// --- the known world -----------------------------------------------------------------------------------------------------
// What the living know of the land: today, the valley they were born in (nobody has yet gone past its rim and come back
// to tell of it: scouts, build 50 of the plan, will widen it). As pieces: [cx0, cz0, cx1, cz1], the last exclusive.
export function knownPieces(S) { const n = Math.ceil(S.N / CH); return [0, 0, n, n]; }
export const knownAt = (S, x, z) => x >= 0 && z >= 0 && x < S.N && z < S.N;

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
  const S = C.S, N = S.N, L = S.land, n = Math.ceil(N / CH), count = n * n;
  if (!S.naps || !S.naps.since || S.naps.since.length !== count) S.naps = { since: new Int32Array(count).fill(-1) };
  const since = S.naps.since, still = new Uint8Array(count), near = new Uint8Array(count);
  for (let c = 0; c < count; c++) still[c] = since[c] >= 0 ? 1 : 0;           // (asleep is always still: see day)
  const dec = new Uint8Array(256);
  // something has touched tile i: its piece is no longer still, and if it slept it is awake
  const stir = (i) => { const c = (((i / N) | 0) / CH | 0) * n + ((i % N) / CH | 0); still[c] = 0; since[c] = -1; };
  // somebody's walk ends (or begins) at (x, z): every piece within MARGIN of it is awake (its ground stays still: being
  // near does not change it); so a piece sleeps only while nobody comes near, not merely nobody at the day's end
  const seen = (x, z) => { const a = Math.max(0, pieceOf(x - MARGIN)), b = Math.min(n - 1, pieceOf(x + MARGIN)), e = Math.max(0, pieceOf(z - MARGIN)), f = Math.min(n - 1, pieceOf(z + MARGIN)); for (let q = e; q <= f; q++) for (let p = a; p <= b; p++) since[q * n + p] = -1; };
  // The day's pass (wild.js): the grass takes back a tau-th of the wear and ash cools by a step, piece by piece where
  // anything can change; then which pieces sleep. Returns the tiles whose reading changed (as regrow does).
  function day(tau, dirty) {
    const changed = [];
    if (tau) for (let w = 0; w < 256; w++) dec[w] = w - ((w + tau - 1) / tau | 0);
    for (let cz = 0, c = 0; cz < n; cz++) for (let cx = 0; cx < n; cx++, c++) {
      if (still[c]) continue;
      const x0 = cx * CH, z0 = cz * CH, x1 = Math.min(N, x0 + CH), z1 = Math.min(N, z0 + CH);
      let fading = regrowRect(L, N, tau, dirty, x0, z0, x1, z1, changed, dec);
      for (let z = z0; z < z1; z++) for (let i = z * N + x0, e = z * N + x1; i < e; i++) if (L.burnt[i]) { L.burnt[i] -= 1; if (L.burnt[i] < 8) { L.burnt[i] = 0; dirty.add(i); } else fading = true; }
      if (!fading) still[c] = 1;
    }
    // who is near which piece (where each living person stands, and where a walk in hand ends)
    near.fill(0);
    const mark = (x, z) => { const a = Math.max(0, pieceOf(x - MARGIN)), b = Math.min(n - 1, pieceOf(x + MARGIN)), e = Math.max(0, pieceOf(z - MARGIN)), f = Math.min(n - 1, pieceOf(z + MARGIN)); for (let q = e; q <= f; q++) for (let p = a; p <= b; p++) near[q * n + p] = 1; };
    for (const p of S.people) { if (p.gone) continue; mark(p.x, p.z); if (p.leg) mark(p.leg[3], p.leg[4]); }
    const hour = Math.floor(S.t);
    for (let c = 0; c < count; c++) { if (near[c] || !still[c]) since[c] = -1; else if (since[c] < 0) since[c] = hour; }
    return changed;
  }
  // a piece's state, for whoever tells of it: { piece, asleep, since (hours), still }
  const at = (x, z) => { const cx = pieceOf(x), cz = pieceOf(z); if (cx < 0 || cz < 0 || cx >= n || cz >= n) return null; const c = cz * n + cx; return { cx, cz, asleep: since[c] >= 0, since: since[c], still: !!still[c] }; };
  const counts = () => { let asleep = 0, quiet = 0; for (let c = 0; c < count; c++) { if (since[c] >= 0) asleep++; if (still[c]) quiet++; } return { pieces: count, asleep, still: quiet }; };
  return { stir, seen, day, at, counts, n };
}
export { WATER, GRASS };
