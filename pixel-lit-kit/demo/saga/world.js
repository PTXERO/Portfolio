// Emberwick Saga: the land. Terrain generation, tiles, path finding and names.
// Pure data and functions with no rendering, so the whole world can be saved,
// copied and run headless. All randomness comes from the state's own seed.

export const WATER = 0, SHALLOW = 1, SAND = 2, GRASS = 3, ROCK = 4;
// Footprints are kept on a grid this many times as fine as the tiles (a quarter of a metre): fine enough for a trodden
// line to be drawn as a line.
export const TRAIL = 4;
// The most worn footprint cell of a tile.
export function trodden(L, N, i) {
  const M = TRAIL * N, row = ((i / N) | 0) * TRAIL * M + (i % N) * TRAIL; let m = 0;
  for (let b = 0; b < TRAIL; b++) for (let a = 0, j = row + b * M; a < TRAIL; a++, j++) if (L.trail[j] > m) m = L.trail[j];
  return m;
}
// Footprints from an older world, kept on a coarser grid, carried over to this one. Each worn cell becomes the fine cell
// at its middle, and neighbours that were both worn are joined, so that a trodden line stays a line and does not turn
// into a row of squares.
// How firm the ground is underfoot: nought on grass nobody walks, one where a path is beaten bare. It takes many
// feet: the first dozen passes leave nothing anyone would call a path.
export const firmOf = (wear) => (wear <= 16 ? 0 : wear >= 200 ? 1 : (wear - 16) / 184);
// How much faster than over rough grass somebody walks: up to a fifth on a beaten path (most of that is lost when it
// is mud), a quarter on gravel, three tenths on cobbles, wet or dry.
export const paceOn = (L, i, mud = false) => { const r = L.road[i]; return r === 2 ? 1.3 : r === 1 ? 1.25 : 1 + 0.2 * firmOf(L.wear[i]) * (mud ? 0.35 : 1); };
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
// Returns the land layers plus where the trees, bushes, rocks and herds start.
export function generate(seed, N = 120) {
  const kind = new Uint8Array(N * N), fert = new Uint8Array(N * N), wear = new Uint8Array(N * N), occ = new Int32Array(N * N), burnt = new Uint8Array(N * N);
  const S = { rng: seed | 0 };
  const phase = rnd(S) * 6.28, swing = 0.12 + rnd(S) * 0.1, drift = (rnd(S) - 0.5) * 0.3;
  const riverX = (z) => N * (0.5 + drift * (z / N - 0.5)) + Math.sin(z / 19 + phase) * N * swing + (noise(z / 9, 3.3, seed) - 0.5) * 8;
  const height = (x, z) => fbm(x / 38, z / 38, seed);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x, h = height(x, z), r = Math.abs(x - riverX(z)), ford = noise(z / 7, 9.1, seed + 3) > 0.7;
    let k = GRASS;
    if (h < 0.3) k = WATER; else if (h < 0.325) k = SHALLOW; else if (h < 0.35) k = SAND;
    if (r < 1.1) k = ford || k === SHALLOW ? SHALLOW : WATER; else if (r < 2.1 && k === GRASS) k = SHALLOW; else if (r < 3 && k === GRASS && hash2(x, z, seed) < 0.5) k = SAND;
    if (k === GRASS && h > 0.6 && fbm(x / 9, z / 9, seed + 21) > 0.56) k = ROCK;
    kind[i] = k;
    const wet = clamp(1 - Math.min(r, 14) / 14) * 0.5 + clamp((0.5 - h) * 3) * 0.4;
    fert[i] = k === GRASS ? Math.round(255 * clamp(0.25 + 0.5 * fbm(x / 16, z / 16, seed + 5) + wet * 0.5)) : 0;
  }
  const trees = [], nodes = [];
  const at = (x, z) => (x < 0 || z < 0 || x >= N || z >= N ? WATER : kind[z * N + x]);
  for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) {
    const k = at(x, z), f = fbm(x / 13, z / 13, seed + 31), u = hash2(x, z, seed + 41);
    if (k === GRASS) {
      const dense = clamp((f - 0.47) * 5);
      if (u < dense * 0.42) trees.push({ x: x + 0.2 + hash2(x, z, 1) * 0.6, z: z + 0.2 + hash2(x, z, 2) * 0.6, kind: height(x, z) > 0.52 ? 0 : 1, age: 3 + hash2(x, z, 3) * 45 });
      else if (f > 0.4 && f < 0.5 && u > 0.965) nodes.push({ type: 'bush', x: x + 0.5, z: z + 0.5, n: 6, max: 8 });
    } else if ((k === SAND || k === SHALLOW) && u > 0.72 && (at(x + 1, z) <= SHALLOW || at(x - 1, z) <= SHALLOW || at(x, z + 1) <= SHALLOW || at(x, z - 1) <= SHALLOW) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a, z + b) >= SAND)) {
      nodes.push({ type: 'reed', x: x + 0.5, z: z + 0.5, n: 6, max: 6 });
    } else if (k === ROCK) {
      if (u > 0.9) nodes.push({ type: 'rock', x: x + 0.5, z: z + 0.5, n: 30 + Math.floor(u * 400) % 20 });
      else if (u < 0.035) nodes.push({ type: 'ore', x: x + 0.5, z: z + 0.5, n: 14 + Math.floor(u * 900) % 12 });
    }
  }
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
  return { N, kind, fert, wear, occ, burnt, trees, nodes, sites };
}

// --- tiles -----------------------------------------------------------------------
export function tiles(S) {
  const N = S.N, L = S.land;
  const inside = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
  const idx = (x, z) => Math.floor(z) * N + Math.floor(x);
  const kindAt = (x, z) => (inside(x, z) ? L.kind[idx(x, z)] : WATER);
  const open = (x, z) => inside(x, z) && L.kind[idx(x, z)] !== WATER && L.occ[idx(x, z)] <= 0;
  // Some ground is simply nicer to walk on (firm, dry, level). It is fixed per patch, so routes meander around the same soft spots.
  const rough = (i) => { const h = Math.imul((((i / N) | 0) >> 2) * 131 + ((i % N) >> 2) + 7, 2246822519) >>> 0, h2 = Math.imul(i + 3, 3266489917) >>> 0; return 0.8 + ((h >>> 9) & 255) / 255 * 0.5 + ((h2 >>> 11) & 255) / 255 * 0.12; };
  // What a step on a tile costs somebody choosing a way: the time it takes, and less again where there is a path to
  // follow (nobody wades through long grass beside a road).
  // (Worked out for every tile at once, and again only when the ground has changed: see flush.)
  let costs = null;
  const price = (i) => { const k = L.kind[i], r = L.road[i], f = r ? 0 : firmOf(L.wear[i]); return (k === SHALLOW ? 4 : k === ROCK ? 1.5 : 1) * rough(i) * (r === 2 ? 0.29 : r === 1 ? 0.36 : (1 - 0.45 * f) / (1 + 0.2 * f)); };
  const cost = (i) => { if (!costs) { costs = new Float32Array(N * N); for (let j = 0; j < N * N; j++) costs[j] = price(j); } return costs[i]; };
  // What a straight walk costs: the same sum, along the line.
  function lineCost(ax, az, bx, bz) { const d = dist(ax, az, bx, bz), n = Math.max(1, Math.ceil(d * 2)); let c = 0; for (let q = 0; q < n; q++) { const f = (q + 0.5) / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f; c += inside(x, z) ? cost(idx(x, z)) : 1; } return c * d / n; }
  // Is the straight line walkable (no water, no walls)?
  function clear(ax, az, bx, bz) {
    const d = dist(ax, az, bx, bz), n = Math.ceil(d * 2);
    for (let s = 1; s < n; s++) { const x = ax + (bx - ax) * s / n, z = az + (bz - az) * s / n; if (!open(x, z) || L.kind[idx(x, z)] === SHALLOW) return false; }
    return true;
  }
  // A* over the tile grid. Worn paths are cheaper, so traffic gathers into roads.
  const g = new Float32Array(N * N), from = new Int32Array(N * N), stamp = new Uint32Array(N * N), heap = []; let gen = 0;
  const push = (i, f) => { let n = heap.length; heap.push([f, i]); while (n > 0) { const p = (n - 1) >> 1; if (heap[p][0] <= heap[n][0]) break; [heap[p], heap[n]] = [heap[n], heap[p]]; n = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let n = 0; for (;;) { let a = n * 2 + 1, b = a + 1, m = n; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === n) break; [heap[m], heap[n]] = [heap[n], heap[m]]; n = m; } } return top; };
  // The tile-level route between two tiles is remembered until the ground changes (flush): most walks repeat.
  const routes = new Map();
  function route(start, goal) {
    if (!(start >= 0 && start < N * N && goal >= 0 && goal < N * N)) return null;      // one end is off the map: there is no way
    const key = start * N * N + goal; let r = routes.get(key); if (r !== undefined) return r;
    const gx = goal % N, gz = (goal / N) | 0; gen++; heap.length = 0;
    g[start] = 0; stamp[start] = gen; from[start] = -1; push(start, 0);
    let seen = 0, hit = false;
    while (heap.length && seen++ < 9000) {
      const [, i] = pop(); if (i === goal) { hit = true; break; }
      const x = i % N, z = (i / N) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const nx = x + dx, nz = z + dz; if (!open(nx, nz)) continue;
        if (dx && dz && (!open(x + dx, z) || !open(x, z + dz))) continue;
        const j = nz * N + nx, ng = g[i] + cost(j) * (dx && dz ? 1.414 : 1);
        if (stamp[j] === gen && ng >= g[j]) continue;
        g[j] = ng; stamp[j] = gen; from[j] = i;
        const hx = Math.abs(nx - gx), hz = Math.abs(nz - gz); push(j, ng + (Math.max(hx, hz) + 0.414 * Math.min(hx, hz)) * 0.35);
      }
    }
    r = null;
    if (hit) {                                                            // the tiles where the route turns, from the start to the goal
      const out = []; let i = goal, ddx = 0, ddz = 0, first = true, left = N * N;
      while (from[i] >= 0 && left-- > 0) { const p = from[i], ex = (p % N) - (i % N), ez = ((p / N) | 0) - ((i / N) | 0); if (first || ex !== ddx || ez !== ddz) { out.push(i); ddx = ex; ddz = ez; first = false; } i = p; }
      r = from[i] < 0 ? out.reverse() : null;                             // a trail that never gets back to the start is no route
      if (r) r.cost = g[goal];
    }
    if (routes.size > 30000) routes.clear();
    routes.set(key, r); return r;
  }
  // Nobody walks off the edge of the world: a place outside it is taken to mean the nearest place inside.
  const keep = (a) => (a < 0.05 ? 0.05 : a > N - 0.05 ? N - 0.05 : a);
  function path(ax, az, bx, bz) {
    bx = keep(bx); bz = keep(bz);
    // A short walk over open ground goes straight there, unless a path that leads the same way is worth the bend.
    const straight = clear(ax, az, bx, bz) && dist(ax, az, bx, bz) < 14;
    if (straight && dist(ax, az, bx, bz) < 5) return [bx, bz];
    const start = idx(keep(ax), keep(az)); let goal = idx(bx, bz); const exact = open(bx, bz);
    if (!exact) {                                                         // aim beside a blocked target
      let found = -1;
      for (let r = 1; r < 5 && found < 0; r++) for (let dz = -r; dz <= r && found < 0; dz++) for (let dx = -r; dx <= r; dx++) if (open(bx + dx, bz + dz)) { found = idx(bx + dx, bz + dz); break; }
      if (found < 0) return [bx, bz]; goal = found;
    }
    const r = start === goal ? [] : route(start, goal); if (!r) return [bx, bz];
    if (straight && (!r.length || lineCost(ax, az, bx, bz) <= 1.15 * r.cost)) return [bx, bz];
    const n = r.length, pts = new Array(n * 2);
    for (let k = 0; k < n; k++) { pts[k * 2] = r[k] % N + 0.5; pts[k * 2 + 1] = ((r[k] / N) | 0) + 0.5; }
    if (exact && n) { pts[n * 2 - 2] = bx; pts[n * 2 - 1] = bz; } else if (exact) return [bx, bz];
    // Cut corners where the way is open and let each turning point sit off-centre, so routes bend like footpaths, not like a grid.
    const smooth = []; let cx = ax, cz = az;
    for (let k = 0; k < n;) {
      // (a corner is cut only where the short way is not much worse going than the way round: a path is followed round its bends)
      let j = k, round = 0, px = cx, pz = cz;
      const upto = Math.min(n - 1, k + 5), legs = []; for (let q = k; q <= upto; q++) { round += lineCost(px, pz, pts[q * 2], pts[q * 2 + 1]); legs.push(round); px = pts[q * 2]; pz = pts[q * 2 + 1]; }
      for (let q = upto; q > k; q--) if (dist(cx, cz, pts[q * 2], pts[q * 2 + 1]) < 9 && clear(cx, cz, pts[q * 2], pts[q * 2 + 1]) && lineCost(cx, cz, pts[q * 2], pts[q * 2 + 1]) <= 1.12 * legs[q - k]) { j = q; break; }
      let x = pts[j * 2], z = pts[j * 2 + 1];
      if (j < n - 1) { const h = Math.imul(idx(x, z) + 1, 2654435761) >>> 0; x += ((h & 255) / 255 - 0.5) * 0.6; z += (((h >>> 8) & 255) / 255 - 0.5) * 0.6; }
      smooth.push(x, z); cx = x; cz = z; k = j + 1;
    }
    return smooth;
  }
  const flush = () => { routes.clear(); costs = null; };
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
  return { N, inside, idx, kindAt, open, clear, path, near, flush, cost, lineCost };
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
