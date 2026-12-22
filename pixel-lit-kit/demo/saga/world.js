// Emberwick Saga: the land. Terrain generation, tiles, path finding and names.
// Pure data and functions with no rendering, so the whole world can be saved,
// copied and run headless. All randomness comes from the state's own seed.

export const WATER = 0, SHALLOW = 1, SAND = 2, GRASS = 3, ROCK = 4;
// Footprints are kept on a grid this many times as fine as the tiles (a quarter of a metre): fine enough for a trodden
// line to be drawn as a line.
export const TRAIL = 4;
// How worn a tile reads underfoot: the mean of its four most worn footprint cells. One walker crossing a tile treads
// four to six of its cells, so a line reads at its full value; one stray deep footprint does not make the tile a path.
export function trodden(L, N, i) {
  const M = TRAIL * N, row = ((i / N) | 0) * TRAIL * M + (i % N) * TRAIL, t = L.trail; let a = 0, b = 0, c = 0, d = 0;      // the four largest, a >= b >= c >= d
  for (let q = 0; q < TRAIL; q++) for (let n = 0, j = row + q * M; n < TRAIL; n++, j++) {
    const w = t[j]; if (w <= d) continue;
    if (w > c) { d = c; if (w > b) { c = b; if (w > a) { b = a; a = w; } else b = w; } else c = w; } else d = w;
  }
  return (a + b + c + d) >> 2;
}
// Grass taking back the trails, once a day: every worn footprint cell not laid with stone loses a tau-th of its wear (none
// when tau is 0), and each tile is read again where any of its cells is worn or it read as worn before (ground nobody
// walks reads nought and is skipped; a row of four cells is checked as one word). The tiles whose look changed are added
// to dirty. Returns the tiles whose reading changed.
// (A tile's cells are decayed and read in the one pass: the four most worn are kept as they go, which is what trodden()
// reads afterwards, so the reading is the same; what a cell loses is looked up, worked out once for each wear by the
// same sum; and a tile goes into dirty once, at the end of its cells, which is where it went in before, tiles being
// taken in the same order.)
export function regrow(L, N, tau, dirty) { const changed = []; regrowRect(L, N, tau, dirty, 0, 0, N, N, changed); return changed; }
// (build 53: the same pass over a rectangle of tiles [x0, x1) x [z0, z1), the land's pieces being passed one at a time
// (land.js naps); the tiles whose reading changed are pushed to changed. Returns whether any cell off the laid stone is
// still worn after it, that is whether another pass could change anything. dec, if given, is the table of what a cell
// loses at this tau, worked out by the caller once for the day.)
export function regrowRect(L, N, tau, dirty, x0, z0, x1, z1, changed, dec = null) {
  const M = TRAIL * N, t = L.trail, pv = L.paved, wear = L.wear; let fading = false;
  const t4 = TRAIL === 4 && (t.byteOffset & 3) === 0 ? new Uint32Array(t.buffer, t.byteOffset, t.length >> 2) : null;
  if (t4) {
    if (!dec) { dec = new Uint8Array(256); if (tau) for (let w = 0; w < 256; w++) dec[w] = w - ((w + tau - 1) / tau | 0); }
    for (let z = z0, r0 = z0 * 4 * N; z < z1; z++, r0 += 4 * N) for (let x = x0; x < x1; x++) {
      const i = z * N + x, a0 = t4[r0 + x], a1 = t4[r0 + N + x], a2 = t4[r0 + 2 * N + x], a3 = t4[r0 + 3 * N + x];
      if (!(a0 | a1 | a2 | a3)) { if (wear[i]) { wear[i] = 0; changed.push(i); } continue; }      // (no cell worn: it reads nought)
      let a = 0, b = 0, c = 0, d = 0, marked = false;                                                    // the four largest, a >= b >= c >= d
      for (let q = 0; q < 4; q++) {
        if (!(q === 0 ? a0 : q === 1 ? a1 : q === 2 ? a2 : a3)) continue;
        for (let j = (r0 + q * N + x) * 4, e = j + 4; j < e; j++) {
          let w = t[j]; if (!w) continue;
          if (tau && !pv[j]) { const to = dec[w]; t[j] = to; if ((w >> 3) !== (to >> 3)) marked = true; w = to; }
          if (w && !pv[j]) fading = true;
          if (w <= d) continue;
          if (w > c) { d = c; if (w > b) { c = b; if (w > a) { b = a; a = w; } else b = w; } else c = w; } else d = w;
        }
      }
      if (marked) dirty.add(i);
      const now = (a + b + c + d) >> 2; if (wear[i] !== now) { wear[i] = now; changed.push(i); }
    }
    return fading;
  }
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const i = z * N + x; let worn = false;
    for (let q = 0; q < TRAIL; q++) {
      const j0 = (z * TRAIL + q) * M + x * TRAIL;
      let a = 0; for (let k = 0; k < TRAIL; k++) a |= t[j0 + k]; if (!a) continue;
      worn = true;
      for (let j = j0; j < j0 + TRAIL; j++) { const w = t[j]; if (w && !pv[j]) { if (!tau) { fading = true; continue; } const to = w - ((w + tau - 1) / tau | 0); t[j] = to; if ((w >> 3) !== (to >> 3)) dirty.add(i); if (to) fading = true; } }
    }
    const was = wear[i];
    if (worn || was) { const now = trodden(L, N, i); if (was !== now) { wear[i] = now; changed.push(i); } }
  }
  return fading;
}
// How worn ground looks, for whoever draws it: grass pressed flat from a wear of 8 (fully by 68, about three passes a
// day kept up), then bare earth from 30 to 210 (about ten passes a day). A walk adds 2 (3 in the wet) and grass takes a
// twelfth back each growing day, so the look follows how many feet go that way, not how many ever did.
export const TROD = [8, 68], BARE = [30, 210];
export const trodOf = (w) => (w <= TROD[0] ? 0 : w >= TROD[1] ? 1 : (w - TROD[0]) / (TROD[1] - TROD[0]));
export const bareOf = (w) => (w <= BARE[0] ? 0 : w >= BARE[1] ? 1 : (w - BARE[0]) / (BARE[1] - BARE[0]));
// Footprints from an older world, kept on a coarser grid, carried over to this one. Each worn cell becomes the fine cell
// at its middle, and neighbours that were both worn are joined, so that a trodden line stays a line and does not turn
// into a row of squares.
// How firm the ground is underfoot: nought on grass nobody walks, one where a path is beaten bare. It takes many
// feet: the first dozen passes leave nothing anyone would call a path.
export const firmOf = (wear) => (wear <= 16 ? 0 : wear >= 200 ? 1 : (wear - 16) / 184);
// How much faster than over rough grass somebody walks: up to a fifth on a beaten path (most of that is lost when it
// is mud), a quarter on gravel, three tenths on cobbles, wet or dry.
export const paceOn = (L, i, mud = false) => { const r = L.road[i]; return r === 2 ? 1.3 : r === 1 || r === 3 ? 1.25 : 1 + 0.2 * firmOf(L.wear[i]) * (mud ? 0.35 : 1); };
// How long a tree may live, settled by its number: a pine a century or so, an oak two or three. (A tree's age counts
// growing seasons at five to three: thirty is a grown tree of eighteen years.)
export function lifeOf(t) { const h = Math.imul(t.id, 0x85ebca6b) >>> 0, u = ((h >>> 7) & 1023) / 1023; t.span = Math.round(t.kind ? 330 + u * 200 : 170 + u * 120); return t; }
export function retrail(old, N) {
  const M = TRAIL * N, out = new Uint8Array(M * M), K = old ? Math.round(Math.sqrt(old.length) / N) : 0, m = N * K, s = TRAIL / K;
  if (!K || K === TRAIL) return K ? old : out;
  const put = (x, z, w) => { if (x >= 0 && z >= 0 && x < M && z < M && out[z * M + x] < w) out[z * M + x] = w; };
  for (let z = 0; z < m; z++) for (let x = 0; x < m; x++) {
    const w = old[z * m + x]; if (!w) continue;
    const cx = Math.floor((x + 0.5) * s), cz = Math.floor((z + 0.5) * s); put(cx, cz, w);
    for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      const nx = x + dx, nz = z + dz, v = nx >= 0 && nx < m && nz < m ? old[nz * m + nx] : 0; if (!v) continue;
      for (let k = 1; k < s; k++) put(cx + dx * k, cz + dz * k, Math.min(w, v));
    }
  }
  return out;
}

// --- randomness: one integer of state, kept in S.rng -----------------------------
export function rnd(S) {
  S.rng = (S.rng + 0x6D2B79F5) | 0;
  let t = Math.imul(S.rng ^ (S.rng >>> 15), 1 | S.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
// (build 73, the second land) a stream of its own for one matter (S.rs[key]: made the first time it is drawn from, from the
// world's seed and that hour), so that what is drawn for it never moves the dice of anything else, nor theirs its own
export function rndOf(S, key) {
  const rs = S.rs || (S.rs = {}); let h = rs[key];
  if (h == null) { h = (Math.imul(S.seed | 0, 0x9e3779b1) ^ Math.imul(Math.floor(S.t) + 0x632be5ab, 0x85ebca6b)) | 0; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) | 0; }
  h = (h + 0x6D2B79F5) | 0; rs[key] = h;
  let t = Math.imul(h ^ (h >>> 15), 1 | h);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const pick = (S, list) => list[Math.floor(rnd(S) * list.length)];
export const chance = (S, p) => rnd(S) < p;
export const between = (S, a, b) => a + rnd(S) * (b - a);
// The best item by score; ties go to the first. Never sorts, so it is deterministic.
export function best(list, score) { let b = null, bs = -Infinity; for (const x of list) { const s = score(x); if (s > bs) { bs = s; b = x; } } return b; }
export const dist = (ax, az, bx, bz) => Math.sqrt((ax - bx) * (ax - bx) + (az - bz) * (az - bz));
export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);

// --- value noise -----------------------------------------------------------------
const hash2 = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => noise(x, y, s) * 0.5 + noise(x * 2.1, y * 2.1, s + 7) * 0.3 + noise(x * 4.3, y * 4.3, s + 13) * 0.2;

// --- generation ------------------------------------------------------------------
// The land is worked out from position alone (build 53): what a tile is, how rich, and what first grows on it, are
// functions of the seed and the tile's place, so the valley is the first stretch of a land with no edge, and land far
// off is the same whether it is worked out now or in a year, here or on the server. `scale` is the first valley's width:
// the river's slant and swing are measured on it (a valley made any other size is its own land, as before).
export function landRules(seed, scale = 120, gen = 1) {
  if (gen >= 2) return landRules2(seed, scale);
  const S = { rng: seed | 0 }, N = scale;
  const phase = rnd(S) * 6.28, swing = 0.12 + rnd(S) * 0.1, drift = (rnd(S) - 0.5) * 0.3;
  const riverX = (z) => N * (0.5 + drift * (z / N - 0.5)) + Math.sin(z / 19 + phase) * N * swing + (noise(z / 9, 3.3, seed) - 0.5) * 8;
  const height = (x, z) => fbm(x / 38, z / 38, seed);
  // what one tile is (WATER .. ROCK), and how rich its soil (0..255, nought off grass)
  function tile(x, z) {
    const h = height(x, z), r = Math.abs(x - riverX(z)), ford = noise(z / 7, 9.1, seed + 3) > 0.7;
    let k = GRASS;
    if (h < 0.3) k = WATER; else if (h < 0.325) k = SHALLOW; else if (h < 0.35) k = SAND;
    if (r < 1.1) k = ford || k === SHALLOW ? SHALLOW : WATER; else if (r < 2.1 && k === GRASS) k = SHALLOW; else if (r < 3 && k === GRASS && hash2(x, z, seed) < 0.5) k = SAND;
    if (k === GRASS && h > 0.6 && fbm(x / 9, z / 9, seed + 21) > 0.56) k = ROCK;
    const wet = clamp(1 - Math.min(r, 14) / 14) * 0.5 + clamp((0.5 - h) * 3) * 0.4;
    return [k, k === GRASS ? Math.round(255 * clamp(0.25 + 0.5 * fbm(x / 16, z / 16, seed + 5) + wet * 0.5)) : 0];
  }
  const kindOf = (x, z) => tile(x, z)[0];
  // What first grows on a tile, given what the tiles round it are (at): a tree, a bush, reeds, a rock or ore, or nothing.
  function growth(x, z, at) {
    const k = at(x, z), f = fbm(x / 13, z / 13, seed + 31), u = hash2(x, z, seed + 41);
    if (k === GRASS) {
      const dense = clamp((f - 0.47) * 5);
      if (u < dense * 0.42) return { x: x + 0.2 + hash2(x, z, 1) * 0.6, z: z + 0.2 + hash2(x, z, 2) * 0.6, kind: height(x, z) > 0.52 ? 0 : 1, age: 3 + hash2(x, z, 3) * 45 };
      if (f > 0.4 && f < 0.5 && u > 0.965) return { type: 'bush', x: x + 0.5, z: z + 0.5, n: 6, max: 8 };
    } else if ((k === SAND || k === SHALLOW) && u > 0.72 && (at(x + 1, z) <= SHALLOW || at(x - 1, z) <= SHALLOW || at(x, z + 1) <= SHALLOW || at(x, z - 1) <= SHALLOW) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a, z + b) >= SAND)) {
      return { type: 'reed', x: x + 0.5, z: z + 0.5, n: 6, max: 6 };
    } else if (k === ROCK) {
      if (u > 0.9) return { type: 'rock', x: x + 0.5, z: z + 0.5, n: 30 + Math.floor(u * 400) % 20 };
      if (u < 0.035) return { type: 'ore', x: x + 0.5, z: z + 0.5, n: 14 + Math.floor(u * 900) % 12 };
    }
    return null;
  }
  return { seed, scale, gen: 1, tile, kindOf, growth };
}
// --- the second land (build 54): rivers that run downhill, join and end in lakes ------------------------------------------
// A world made with generation 2 (S.gen = 2) is born of these rules instead; a world of generation 1 keeps the land above
// to the tile. Still from position and seed alone. The land is laid out in cells RC metres square, each with one point
// somewhere in it and a height of its own (broad noise). From each point the water runs to the lowest of its eight
// neighbours, if any is lower; a point with none lower is a hollow and holds a lake. A point is a spring by its number;
// a river runs from a spring, or from a point fed by one upstream, down from point to point, so rivers meet and run on
// together (wider for every spring above them), and each ends only in a lake. Between two points
// the river winds (a bend fixed by the upper point's number, nought at both ends, so it runs on unbroken through every
// cell and piece). It is deep in its middle and shallow at its banks; where the shallows noise is high the whole width
// is shallow: a ford. Small ponds lie in the lowest ground as before.
const RC = 40;
function landRules2(seed, scale = 120) {
  const N = scale, height = (x, z) => fbm(x / 38, z / 38, seed), memo = new Map();
  const key = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
  const elev = (cx, cz) => fbm(cx / 4.3, cz / 4.3, seed + 91) + hash2(cx, cz, seed + 93) * 0.04;
  // one cell's point: where it is, where its water goes, how many springs feed it, how wide the river is there
  function node(cx, cz) {
    const k = key(cx, cz); let n = memo.get(k); if (n) return n;
    if (memo.size > 40000) memo.clear();
    const e = elev(cx, cz); let down = null, low = e;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const f = elev(cx + dx, cz + dz); if (f < low) { low = f; down = [cx + dx, cz + dz]; } }
    n = { cx, cz, e, down, x: (cx + 0.2 + 0.6 * hash2(cx, cz, seed + 95)) * RC, z: (cz + 0.2 + 0.6 * hash2(cx, cz, seed + 97)) * RC, spring: hash2(cx, cz, seed + 99) < 0.42, flow: -1,
      a1: (hash2(cx, cz, seed + 101) - 0.5) * 0.34, a2: (hash2(cx, cz, seed + 103) - 0.5) * 0.18, lake: 7 + 12 * hash2(cx, cz, seed + 105) };
    memo.set(k, n); return n;
  }
  // how many springs feed a point, all the way upstream (water only runs downhill, so this ends; a hollow's catchment is
  // a few dozen cells at most), so that a river once begun runs on to its lake
  function flowOf(n) {
    if (n.flow >= 0) return n.flow; let f = n.spring ? 1 : 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const m = node(n.cx + dx, n.cz + dz); if (m.down && m.down[0] === n.cx && m.down[1] === n.cz) f += flowOf(m); }
    return (n.flow = f);
  }
  const half = (n) => 0.7 + 0.4 * Math.min(flowOf(n), 5);
  // How far (x, z) is from the water's edge of the nearest river (below nought: in it), and from the nearest lake (as a
  // share of its reach: below 0.85, in it).
  function water(x, z) {
    const cx = Math.floor(x / RC), cz = Math.floor(z / RC); let rv = 1e9, lk = 1e9;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const a = node(cx + dx, cz + dz);
      if (!a.down) { if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) { const d = dist(x, z, a.x, a.z) / a.lake + (noise(x / 6, z / 6, seed + 107) - 0.5) * 0.35; if (d < lk) lk = d; } continue; }
      if (flowOf(a) < 1) continue;
      const b = node(a.down[0], a.down[1]), ux = b.x - a.x, uz = b.z - a.z, len = Math.sqrt(ux * ux + uz * uz), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      if (dist(x, z, mx, mz) > len * 0.75 + 6) continue;
      const vx = x - a.x, vz = z - a.z, t = (vx * ux + vz * uz) / (len * len), s = (vx * -uz + vz * ux) / len;
      let d;
      if (t <= 0) d = dist(x, z, a.x, a.z); else if (t >= 1) d = dist(x, z, b.x, b.z);
      else { const w = Math.sin(Math.PI * t), o = len * (a.a1 * w + a.a2 * Math.sin(2 * Math.PI * t)) + w * (noise(t * len / 9, 0.5, a.cx * 31 + a.cz + seed) - 0.5) * 3; d = Math.abs(s - o); }
      const hw = t <= 0 ? half(a) : t >= 1 ? half(b) : half(a); if (d - hw < rv) rv = d - hw;
    }
    return [rv, lk];
  }
  function tile(x, z) {
    const h = height(x, z), [rv, lk] = water(x, z), ford = noise(x / 7, z / 7, seed + 3) > 0.7;
    let k = GRASS;
    if (h < 0.27) k = WATER; else if (h < 0.29) k = SHALLOW; else if (h < 0.31) k = SAND;
    if (lk < 0.85) k = WATER; else if (lk < 0.95 && k > SHALLOW) k = SHALLOW; else if (lk < 1.04 && k === GRASS) k = SAND;
    if (rv < 0) k = ford || k === SHALLOW ? SHALLOW : WATER; else if (rv < 0.9 && k === GRASS) k = SHALLOW; else if (rv < 1.8 && k === GRASS && hash2(x, z, seed) < 0.5) k = SAND;
    if (k === GRASS && h > 0.6 && fbm(x / 9, z / 9, seed + 21) > 0.56) k = ROCK;
    const near = Math.min(Math.max(rv, 0), Math.max(0, (lk - 1) * 12)), wet = clamp(1 - Math.min(near, 14) / 14) * 0.5 + clamp((0.5 - h) * 3) * 0.4;
    return [k, k === GRASS ? Math.round(255 * clamp(0.25 + 0.5 * fbm(x / 16, z / 16, seed + 5) + wet * 0.5)) : 0];
  }
  const kindOf = (x, z) => tile(x, z)[0];
  // open meadow: grass the woods leave alone, where herds graze
  const meadow = (x, z) => fbm(x / 24, z / 24, seed + 111) > 0.58;
  // How near water a tile is, nought to one (one at the water's edge, nought 12 m off).
  const wetOf = (x, z) => { const [rv, lk] = water(x, z); return clamp(1 - Math.min(Math.max(rv, 0), Math.max(0, (lk - 1) * 12)) / 12); };
  // What first grows: as the first land, but woods grow thicker near water and leave the meadows open.
  function growth(x, z, at) {
    const k = at(x, z), f = fbm(x / 13, z / 13, seed + 31), u = hash2(x, z, seed + 41);
    if (k === GRASS) {
      const m = meadow(x, z), dense = m ? 0 : clamp((f - 0.47) * 5 + wetOf(x, z) * 0.45);
      if (u < dense * 0.42) return { x: x + 0.2 + hash2(x, z, 1) * 0.6, z: z + 0.2 + hash2(x, z, 2) * 0.6, kind: height(x, z) > 0.52 ? 0 : 1, age: 3 + hash2(x, z, 3) * 45 };
      if ((m ? u > 0.985 : f > 0.4 && f < 0.5 && u > 0.965)) return { type: 'bush', x: x + 0.5, z: z + 0.5, n: 6, max: 8 };
    } else if ((k === SAND || k === SHALLOW) && u > 0.72 && (at(x + 1, z) <= SHALLOW || at(x - 1, z) <= SHALLOW || at(x, z + 1) <= SHALLOW || at(x, z - 1) <= SHALLOW) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a, z + b) >= SAND)) {
      return { type: 'reed', x: x + 0.5, z: z + 0.5, n: 6, max: 6 };
    } else if (k === ROCK) {
      if (u > 0.9) return { type: 'rock', x: x + 0.5, z: z + 0.5, n: 30 + Math.floor(u * 400) % 20 };
      if (u < 0.035) return { type: 'ore', x: x + 0.5, z: z + 0.5, n: 14 + Math.floor(u * 900) % 12 };
    }
    return null;
  }
  return { seed, scale, gen: 2, tile, kindOf, growth, meadow, wetOf, node, RC, water, height };
}
// Returns the land layers plus where the trees, bushes, rocks and herds start. (The valley's own rule at its rim: nothing
// grows on its outermost tiles, and past them it reads water, so the valley is the very one it was before build 53.)
export function generate(seed, N = 120, gen = 1) {
  const kind = new Uint8Array(N * N), fert = new Uint8Array(N * N), wear = new Uint8Array(N * N), occ = new Int32Array(N * N), burnt = new Uint8Array(N * N);
  const R = landRules(seed, N, gen);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const i = z * N + x, [k, f] = R.tile(x, z); kind[i] = k; fert[i] = f; }
  const trees = [], nodes = [];
  const at = (x, z) => (x < 0 || z < 0 || x >= N || z >= N ? WATER : kind[z * N + x]);
  for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) { const g = R.growth(x, z, at); if (g) (g.type ? nodes : trees).push(g); }
  // Where the first people stop: good soil, near water, wood and stone, not at the map's edge.
  const count = (cx, cz, r, test) => { let n = 0; for (let z = cz - r; z <= cz + r; z += 2) for (let x = cx - r; x <= cx + r; x += 2) if (test(x, z)) n++; return n; };
  const sites = [];
  for (let z = 14; z < N - 14; z += 3) for (let x = 14; x < N - 14; x += 3) {
    if (count(x, z, 5, (a, b) => at(a, b) !== GRASS) > 2) continue;
    const water = count(x, z, 11, (a, b) => at(a, b) <= SHALLOW), stone = count(x, z, 22, (a, b) => at(a, b) === ROCK), f = fert[z * N + x] / 255;
    const wood = trees.reduce((n, t) => n + (Math.abs(t.x - x) < 14 && Math.abs(t.z - z) < 14 ? 1 : 0), 0), near = trees.reduce((n, t) => n + (Math.abs(t.x - x) < 5 && Math.abs(t.z - z) < 5 ? 1 : 0), 0);
    if (!water || wood < 12) continue;
    const centre = 1 - dist(x, z, N / 2, N / 2) / N;
    sites.push({ x, z, score: f * 2 + Math.min(water, 12) / 12 + Math.min(wood, 60) / 60 + Math.min(stone, 10) / 14 + centre - near * 0.08, soil: f, water: Math.min(water, 12) / 12, wood: Math.min(wood, 60) / 60, stone: Math.min(stone, 10) / 10 });
  }
  if (!sites.length) sites.push({ x: N >> 1, z: N >> 1, score: 0 });
  sites.sort((a, b) => b.score - a.score || a.x - b.x || a.z - b.z);
  return { N, kind, fert, wear, occ, burnt, trees, nodes, sites, R };
}

// --- tiles -----------------------------------------------------------------------
// (build 67, the second land: the land has no edge, and the ground lived on tile by tile grows with the people on it.
// The grid of tiles kept (S.land's arrays) is a box of the land, [x0, z0, W, H] in the world's own metres (S.land.box),
// that grows outward by whole pieces as people go further (land.js growBox). Every place keeps the metres it always had:
// the valley is still [0, N) both ways, and land to its west or north lies at metres below nought. A world whose land has
// never grown, and every world of the first land, has the valley's own box, [0, 0, N, N], and is read exactly as before.)
export const boxOf = (S) => S.land.box || [0, 0, S.N, S.N];
export function tiles(S) {
  const L = S.land, [X0, Z0, W, H] = boxOf(S), X1 = X0 + W, Z1 = Z0 + H, N = W, AREA = W * H;
  const inside = (x, z) => x >= X0 && z >= Z0 && x < X1 && z < Z1;
  const idx = (x, z) => (Math.floor(z) - Z0) * W + Math.floor(x) - X0;
  const xOf = (i) => (i % W) + X0, zOf = (i) => ((i / W) | 0) + Z0;
  const kindAt = (x, z) => (inside(x, z) ? L.kind[idx(x, z)] : WATER);
  // (build 54: a finished bridge's deck, L.road 3, is laid over water and walked like gravel: see town.js bridges)
  const open = (x, z) => inside(x, z) && (L.kind[idx(x, z)] !== WATER || L.road[idx(x, z)] === 3) && L.occ[idx(x, z)] <= 0;
  // Some ground is simply nicer to walk on (firm, dry, level). It is fixed per patch, so routes meander around the same soft spots.
  const SN = S.N, rough = (i) => { const x = xOf(i), z = zOf(i), h = Math.imul((z >> 2) * 131 + (x >> 2) + 7, 2246822519) >>> 0, h2 = Math.imul(z * SN + x + 3, 3266489917) >>> 0; return 0.8 + ((h >>> 9) & 255) / 255 * 0.5 + ((h2 >>> 11) & 255) / 255 * 0.12; };
  // What a step on a tile costs somebody choosing a way: the time it takes, and less again where there is a path to
  // follow (nobody wades through long grass beside a road).
  // (Worked out for every tile at once, and again only when the ground has changed: see flush.)
  // (Grass pressed flat by others is taken as a way too, before it is firm: people follow a line they can see. That
  // is what draws scattered walkers onto one line instead of side by side.)
  let costs = null;
  const price = (i) => { const k = L.kind[i], r = L.road[i], w = r ? 0 : L.wear[i], f = firmOf(w), g = trodOf(w); return (k === SHALLOW && r !== 3 ? 4 : k === ROCK ? 1.5 : 1) * rough(i) * (r === 2 ? 0.29 : r === 1 || r === 3 ? 0.36 : (1 - 0.2 * g - 0.3 * f) / (1 + 0.2 * f)); };
  const layer = () => { if (!costs) { costs = new Float32Array(AREA); for (let j = 0; j < AREA; j++) costs[j] = price(j); } return costs; };
  const cost = (i) => layer()[i];
  // What a straight walk costs: the same sum, along the line.
  function lineCost(ax, az, bx, bz) { const d = dist(ax, az, bx, bz), n = Math.max(1, Math.ceil(d * 2)); let c = 0; for (let q = 0; q < n; q++) { const f = (q + 0.5) / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f; c += inside(x, z) ? cost(idx(x, z)) : 1; } return c * d / n; }
  // Is the straight line walkable (no water, no walls)?
  function clear(ax, az, bx, bz) {
    const d = dist(ax, az, bx, bz), n = Math.ceil(d * 2);
    for (let s = 1; s < n; s++) { const x = ax + (bx - ax) * s / n, z = az + (bz - az) * s / n; if (!open(x, z) || (L.kind[idx(x, z)] === SHALLOW && L.road[idx(x, z)] !== 3)) return false; }
    return true;
  }
  // A* over the tile grid. Worn paths are cheaper, so traffic gathers into roads.
  const g = new Float32Array(AREA), from = new Int32Array(AREA), stamp = new Uint32Array(AREA); let gen = 0;
  // (the open list: a binary heap of [cost, tile] kept in two flat arrays, hn long, so that a search makes no garbage.
  // It moves entries exactly as a heap of pairs swapped one step at a time would, so routes come out the same.)
  let hf = new Float64Array(4096), hi = new Int32Array(4096), hn = 0;
  const push = (i, f) => {
    if (hn === hf.length) { const f2 = new Float64Array(hn * 2), i2 = new Int32Array(hn * 2); f2.set(hf); i2.set(hi); hf = f2; hi = i2; }
    let n = hn++; while (n > 0) { const p = (n - 1) >> 1; if (hf[p] <= f) break; hf[n] = hf[p]; hi[n] = hi[p]; n = p; } hf[n] = f; hi[n] = i;
  };
  const pop = () => {
    const top = hi[0]; hn--;
    if (hn > 0) { const lf = hf[hn], li = hi[hn]; let n = 0; for (;;) { const a = n * 2 + 1, b = a + 1; let m = n, mf = lf; if (a < hn && hf[a] < mf) { m = a; mf = hf[a]; } if (b < hn && hf[b] < mf) m = b; if (m === n) break; hf[n] = hf[m]; hi[n] = hi[m]; n = m; } hf[n] = lf; hi[n] = li; }
    return top;
  };
  // The tile-level route between two tiles is remembered until the ground changes (flush): most walks repeat.
  const routes = new Map();
  function route(start, goal) {
    if (!(start >= 0 && start < AREA && goal >= 0 && goal < AREA)) return null;      // one end is off the map: there is no way
    const key = start * AREA + goal; let r = routes.get(key); if (r !== undefined) return r;
    const gx = goal % N, gz = (goal / N) | 0; gen++; hn = 0;
    // (open() and cost() read straight from the ground's arrays as they stand, the tiles here being whole numbers: this
    // loop is most of the work of finding a way, and it asks the same questions in the same order)
    if (!costs) cost(0); const K = L.kind, O = L.occ, CO = costs, RD = L.road;
    g[start] = 0; stamp[start] = gen; from[start] = -1; push(start, 0);
    let seen = 0, hit = false;
    while (hn && seen++ < 9000) {
      const i = pop(); if (i === goal) { hit = true; break; }
      const x = i % N, z = (i / N) | 0, gi = g[i];
      for (let dz = -1; dz <= 1; dz++) {
        const nz = z + dz; if (nz < 0 || nz >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue; const nx = x + dx; if (nx < 0 || nx >= N) continue;
          const j = nz * N + nx; if ((K[j] === WATER && RD[j] !== 3) || O[j] > 0) continue;
          if (dx && dz) { const a = z * N + nx, b = nz * N + x; if ((K[a] === WATER && RD[a] !== 3) || O[a] > 0 || (K[b] === WATER && RD[b] !== 3) || O[b] > 0) continue; }
          const ng = gi + CO[j] * (dx && dz ? 1.414 : 1);
          if (stamp[j] === gen && ng >= g[j]) continue;
          g[j] = ng; stamp[j] = gen; from[j] = i;
          const hx = Math.abs(nx - gx), hz = Math.abs(nz - gz); push(j, ng + (Math.max(hx, hz) + 0.414 * Math.min(hx, hz)) * 0.35);
        }
      }
    }
    r = null;
    if (hit) {                                                            // the tiles where the route turns, from the start to the goal
      const out = []; let i = goal, ddx = 0, ddz = 0, first = true, left = AREA;
      while (from[i] >= 0 && left-- > 0) { const p = from[i], ex = (p % N) - (i % N), ez = ((p / N) | 0) - ((i / N) | 0); if (first || ex !== ddx || ez !== ddz) { out.push(i); ddx = ex; ddz = ez; first = false; } i = p; }
      r = from[i] < 0 ? out.reverse() : null;                             // a trail that never gets back to the start is no route
      if (r) r.cost = g[goal];
    }
    if (routes.size > 30000) routes.clear();
    routes.set(key, r); return r;
  }
  // Nobody walks off the edge of the world: a place outside it is taken to mean the nearest place inside.
  const keepX = (a) => (a < X0 + 0.05 ? X0 + 0.05 : a > X1 - 0.05 ? X1 - 0.05 : a), keepZ = (a) => (a < Z0 + 0.05 ? Z0 + 0.05 : a > Z1 - 0.05 ? Z1 - 0.05 : a);
  // Is there a worn way (a tile read at 40 or more) within a metre or so of the straight line?
  const PATHY = 40;
  function wornNear(ax, az, bx, bz) {
    const d = dist(ax, az, bx, bz), n = Math.max(1, Math.ceil(d * 2));
    for (let s = 0; s <= n; s++) {
      const x = Math.floor(ax + (bx - ax) * s / n), z = Math.floor(az + (bz - az) * s / n);
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const tx = x + a, tz = z + b; if (tx >= X0 && tz >= Z0 && tx < X1 && tz < Z1 && L.wear[(tz - Z0) * W + tx - X0] >= PATHY) return true; }
    }
    return false;
  }
  // Where on a tile somebody turning there puts their feet: on the line already worn through it if there is one (the
  // middle of its worn footprints, the deepest counting most), so that walkers keep to one line and it deepens instead
  // of spreading; on grass nobody walks, a little off the middle, the same for everyone.
  function turnAt(x, z) {
    const tx = Math.floor(x), tz = Math.floor(z), i = (tz - Z0) * W + tx - X0;
    if (L.wear[i] > PATHY) {
      const M = TRAIL * W, MH = TRAIL * H, t = L.trail; let sw = 0, sx = 0, sz = 0;
      for (let cz = (tz - Z0) * TRAIL - 1; cz <= (tz - Z0) * TRAIL + TRAIL; cz++) for (let cx = (tx - X0) * TRAIL - 1; cx <= (tx - X0) * TRAIL + TRAIL; cx++) {
        if (cx < 0 || cz < 0 || cx >= M || cz >= MH) continue; const w = t[cz * M + cx] - 16; if (w <= 0) continue;
        const k = w * w; sw += k; sx += k * (cx + 0.5); sz += k * (cz + 0.5);
      }
      if (sw > 0) { const px = sx / sw / TRAIL + X0, pz = sz / sw / TRAIL + Z0; if (open(px, pz)) return [px, pz]; }
    }
    const h = Math.imul(tz * SN + tx + 1, 2654435761) >>> 0; return [x + ((h & 255) / 255 - 0.5) * 0.6, z + (((h >>> 8) & 255) / 255 - 0.5) * 0.6];
  }
  function path(ax, az, bx, bz) {
    bx = keepX(bx); bz = keepZ(bz);
    // A short walk over open ground goes straight there; so does a longer one where no worn way runs near the line (the
    // first feet across fresh grass go the direct way). Otherwise the way is thought out, and the straight line kept
    // only if it is as good going as the way found, to within a fiftieth.
    const d = dist(ax, az, bx, bz), straight = d < 14 && clear(ax, az, bx, bz);
    if (straight && (d < 2.5 || !wornNear(ax, az, bx, bz))) return [bx, bz];
    const start = idx(keepX(ax), keepZ(az)); let goal = idx(bx, bz); const exact = open(bx, bz);
    if (!exact) {                                                         // aim beside a blocked target
      let found = -1;
      for (let r = 1; r < 5 && found < 0; r++) for (let dz = -r; dz <= r && found < 0; dz++) for (let dx = -r; dx <= r; dx++) if (open(bx + dx, bz + dz)) { found = idx(bx + dx, bz + dz); break; }
      if (found < 0) return [bx, bz]; goal = found;
    }
    const r = start === goal ? [] : route(start, goal); if (!r) return [bx, bz];
    if (straight && !r.length) return [bx, bz];
    const n = r.length, pts = new Array(n * 2);
    // (each turning point put on the worn line through its tile; the last is where the walk is going, if it can be stood on)
    for (let k = 0; k < n; k++) { const [x, z] = k < n - 1 ? turnAt(xOf(r[k]) + 0.5, zOf(r[k]) + 0.5) : [xOf(r[k]) + 0.5, zOf(r[k]) + 0.5]; pts[k * 2] = x; pts[k * 2 + 1] = z; }
    if (exact && n) { pts[n * 2 - 2] = bx; pts[n * 2 - 1] = bz; } else if (exact) return [bx, bz];
    if (straight) { let c = 0, px = ax, pz = az; for (let k = 0; k < n; k++) { c += lineCost(px, pz, pts[k * 2], pts[k * 2 + 1]); px = pts[k * 2]; pz = pts[k * 2 + 1]; } if (lineCost(ax, az, bx, bz) <= 1.02 * c) return [bx, bz]; }
    // Cut corners where the short way is open, no more than six metres, and hardly worse going than the way round; but a
    // turn on a worn way is never cut: a path is followed round its bends.
    const smooth = []; let cx = ax, cz = az;
    for (let k = 0; k < n;) {
      let j = k, round = 0, px = cx, pz = cz;
      const upto = Math.min(n - 1, k + 5), legs = []; for (let q = k; q <= upto; q++) { round += lineCost(px, pz, pts[q * 2], pts[q * 2 + 1]); legs.push(round); px = pts[q * 2]; pz = pts[q * 2 + 1]; }
      let reach = upto; for (let q = k; q < upto; q++) if (L.wear[idx(pts[q * 2], pts[q * 2 + 1])] >= PATHY) { reach = q; break; }
      for (let q = reach; q > k; q--) if (dist(cx, cz, pts[q * 2], pts[q * 2 + 1]) <= 6 && clear(cx, cz, pts[q * 2], pts[q * 2 + 1]) && lineCost(cx, cz, pts[q * 2], pts[q * 2 + 1]) <= 1.05 * legs[q - k]) { j = q; break; }
      smooth.push(pts[j * 2], pts[j * 2 + 1]); cx = pts[j * 2]; cz = pts[j * 2 + 1]; k = j + 1;
    }
    return smooth;
  }
  // The ground changed: every remembered way is forgotten. flush() works out what every tile costs afresh when next asked;
  // flush(changed) says only those tiles changed underfoot, so only they are priced again (a tile's price reads nothing
  // but its own kind, road and wear, so the costs come out exactly as worked out afresh).
  const flush = (changed) => { routes.clear(); if (!changed || !costs) costs = null; else for (let k = 0; k < changed.length; k++) costs[changed[k]] = price(changed[k]); };
  // The nearest tile to (cx, cz) that passes the test, searching outward in rings.
  function near(cx, cz, maxR, test, minR = 0) {
    cx = Math.floor(cx); cz = Math.floor(cz);
    for (let r = minR; r <= maxR; r++) {
      let found = null, bd = 1e9;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const x = cx + dx, z = cz + dz; if (!inside(x, z) || !test(x, z)) continue;
        const d = dx * dx + dz * dz; if (d < bd) { bd = d; found = [x, z]; }
      }
      if (found) return found;
    }
    return null;
  }
  return { N: S.N, X0, Z0, W, H, X1, Z1, AREA, xOf, zOf, inside, idx, kindAt, open, clear, path, near, flush, cost, lineCost };
}

// --- names -----------------------------------------------------------------------
const GIVEN_A = ['A', 'Bra', 'Ce', 'Da', 'E', 'Fe', 'Ga', 'Ha', 'I', 'Jo', 'Ka', 'Li', 'Mae', 'No', 'O', 'Pe', 'Ro', 'So', 'Ta', 'U', 'Ve', 'Wre', 'Y', 'Ze', 'Bri', 'Co', 'Du', 'Fa', 'Gwe', 'He', 'Ke', 'Lo', 'Mi', 'Ne', 'Pi', 'Ru', 'Si', 'To', 'Ty', 'Ael', 'Ei', 'Oa'];
const GIVEN_B = ['ric', 'dric', 'ra', 'la', 'rel', 'bin', 'wen', 've', 'ry', 'na', 'len', 'rin', 'da', 'mund', 'sa', 'ren', 'ka', 'vin', 'lia', 'gar', 'nna', 'wyn', 'ris', 'bel', 'ston', 'ya', 'mer', 'lin', 'dor', 'tha', 'sel', 'ran'];
const HOUSE_A = ['Ash', 'Oak', 'Stone', 'Reed', 'Black', 'Hazel', 'Wold', 'Marsh', 'Thorn', 'Elder', 'Fern', 'Hollow', 'Bright', 'Grey', 'Barley', 'Wren'];
const HOUSE_B = ['wood', 'brook', 'field', 'by', 'croft', 'wick', 'ford', 'hale', 'low', 'mere', 'well', 'bank', 'ridge', 'moor'];
const TOWN_A = ['Ember', 'Fox', 'Alder', 'Cold', 'Honey', 'Mill', 'Raven', 'Sun', 'Winter', 'Dun', 'Whit', 'Long', 'Otter', 'Thistle', 'Marl', 'Hart'];
const TOWN_B = ['wick', 'stead', 'ham', 'ford', 'holt', 'combe', 'rest', 'by', 'den', 'thorpe', 'mouth', 'well'];
export function givenName(S, taken) { for (let i = 0; i < 40; i++) { const n = pick(S, GIVEN_A) + pick(S, GIVEN_B); if (!taken.has(n)) return n; } return pick(S, GIVEN_A) + pick(S, GIVEN_B) + pick(S, ['a', 'o', 'e']); }
export const houseName = (S) => pick(S, HOUSE_A) + pick(S, HOUSE_B);
export const townName = (S, first) => (first ? 'Emberwick' : pick(S, TOWN_A) + pick(S, TOWN_B));
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
