// Emberwick Saga (build 67): the land lived on grows. A world of the second land only.
//
// The land has no edge (build 53: any piece anywhere is worked out from the seed and its place alone, world.js
// landRules). What the world keeps tile by tile, and lives on hour by hour (the ground underfoot, its wear and paths, what
// is built on it, its trees, bushes, reeds and rock, the deer and the wolves on it), is a box of that land: at first the
// valley, [0, 0, N, N]. When people make for ground beyond the box (a scout walking out to the ground a party is to found on, town.js), the box grows
// outward by whole pieces until it holds that ground and the land about it (LIVE metres every way from the fire), and the
// new ground is laid down exactly as the valley was: its tiles from the land's rules, what first grows on it from the
// land's rules (less what was felled there while it lay past the rim: far.js keeps that), its meadows for the deer, and a
// wolf pack's den in the wood. From then on it is lived like the valley, by the same rules, to the tile.
//
// Every place keeps its metres (the valley stays [0, N)); only the grid's box grows (S.land.box: [x0, z0, W, H], always on
// whole pieces), so nothing in the record moves. The grown land's arrays are the old ones, copied to their place in the
// larger box. What the world remembers by piece goes with them: who knows each piece (S.known), which sleep (S.naps), and
// a far piece's record (S.far.pc) whose ground is now inside the box is handed to S.known (its rememberers stay its
// rememberers) and let go. Land nobody is near sleeps (land.js naps), so a large box of quiet land costs little.
//
// growLand is a pure step on the world's data: it is run between two moments, and the sim is built again on the grown
// world (sim.js createSim), as a world is when it is opened, so the server, a phone catching up, and a save opened later
// all live on the same.
import { landRules, boxOf, lifeOf, dist, GRASS, WATER, TRAIL } from './world.js?b=71';
import { CH, KNOW, farKey, pieceBox } from './land.js?b=71';
import { landOf } from './land.js?b=71';
import { farTrees } from './far.js?b=71';

export const LIVE = 60;                    // metres every way from a fire that are lived on tile by tile
export const GROW = { LIVE, DEER: 2 };     // deer the land holds for each meadow it has (the valley: seven meadows, fourteen)

// the box that holds box b and the rectangle [x0, z0, x1, z1], on whole pieces
export function boxFor(b, want) {
  const x0 = Math.min(b[0], Math.floor(want[0] / CH) * CH), z0 = Math.min(b[1], Math.floor(want[1] / CH) * CH);
  const x1 = Math.max(b[0] + b[2], Math.ceil(want[2] / CH) * CH), z1 = Math.max(b[1] + b[3], Math.ceil(want[3] / CH) * CH);
  return [x0, z0, x1 - x0, z1 - z0];
}
// is the rectangle inside the box already?
export const holds = (b, want) => want[0] >= b[0] && want[1] >= b[1] && want[2] <= b[0] + b[2] && want[3] <= b[1] + b[3];
// the rectangle a fire at (x, z) needs lived about it
export const liveRect = (x, z) => [x - LIVE, z - LIVE, x + LIVE + 1, z + LIVE + 1];

// Grow the land of world S to hold the rectangle want. Returns what was added ({ box, tiles, trees, nodes, groves,
// den }) or null when the box held it already.
export function growLand(S, want) {
  const old = boxOf(S); if (holds(old, want)) return null;
  const nb = boxFor(old, want), [X0, Z0, W, H] = nb, [ox, oz, ow, oh] = old, L = S.land, N = S.N, gen = S.gen || 1;
  const R = landRules(S.seed, N, gen), A = W * H, M = TRAIL * W, OM = TRAIL * ow;
  const kind = new Uint8Array(A), fert = new Uint8Array(A), wear = new Uint8Array(A), occ = new Int32Array(A), burnt = new Uint8Array(A), road = new Uint8Array(A);
  const trail = new Uint8Array(TRAIL * TRAIL * A), paved = new Uint8Array(TRAIL * TRAIL * A);
  const inOld = (x, z) => x >= ox && z >= oz && x < ox + ow && z < oz + oh;
  // the old ground, row by row, to its place; the new from the land's rules
  for (let z = Z0; z < Z0 + H; z++) {
    const row = (z - Z0) * W;
    if (z >= oz && z < oz + oh) {
      const src = (z - oz) * ow, dst = row + ox - X0;
      kind.set(L.kind.subarray(src, src + ow), dst); fert.set(L.fert.subarray(src, src + ow), dst); wear.set(L.wear.subarray(src, src + ow), dst);
      occ.set(L.occ.subarray(src, src + ow), dst); burnt.set(L.burnt.subarray(src, src + ow), dst); road.set(L.road.subarray(src, src + ow), dst);
      for (let q = 0; q < TRAIL; q++) { const s = ((z - oz) * TRAIL + q) * OM, d = ((z - Z0) * TRAIL + q) * M + (ox - X0) * TRAIL; trail.set(L.trail.subarray(s, s + OM), d); paved.set(L.paved.subarray(s, s + OM), d); }
    }
    for (let x = X0; x < X0 + W; x++) { if (inOld(x, z)) continue; const [k, f] = R.tile(x, z); kind[row + x - X0] = k; fert[row + x - X0] = f; }
  }
  const at = (x, z) => (x >= X0 && z >= Z0 && x < X0 + W && z < Z0 + H ? kind[(z - Z0) * W + x - X0] : R.kindOf(x, z));
  // What first grows on the new ground, and on the valley's own outermost tiles where they now lie inside the land (the
  // valley's rule left them bare: its rim). Ground a far wood was cut on keeps its stumps and young growth (far.js farTrees).
  const far = S.far && S.far.pc ? S.far.pc : null, land = landOf(S.seed, N, gen), out = { box: nb, tiles: A - ow * oh, trees: 0, nodes: 0, groves: 0, den: null };
  const taken = new Set(); for (const t of S.trees) taken.add(Math.floor(t.z) * 65536 + Math.floor(t.x)); for (const n of S.nodes) taken.add(Math.floor(n.z) * 65536 + Math.floor(n.x));
  const rim = (x, z) => x >= 0 && z >= 0 && x < N && z < N && (x === 0 || z === 0 || x === N - 1 || z === N - 1) && (x === ox || z === oz || x === ox + ow - 1 || z === oz + oh - 1)
    && x > X0 && z > Z0 && x < X0 + W - 1 && z < Z0 + H - 1;
  const cutOf = new Map();       // far pieces cut in: what stands there now, by tile
  for (let cz = Z0 / CH; cz < (Z0 + H) / CH; cz++) for (let cx = X0 / CH; cx < (X0 + W) / CH; cx++) {
    const rec = far && far[farKey(cx, cz)]; if (!rec || !rec.cut || !rec.cut.length) continue;
    for (const t of farTrees(S, land.piece(cx, cz), rec)) if (t.cut) cutOf.set(Math.floor(t.z) * 65536 + Math.floor(t.x), t);
  }
  for (let z = Z0; z < Z0 + H; z++) for (let x = X0; x < X0 + W; x++) {
    const fresh = !inOld(x, z); if (!fresh && !rim(x, z)) continue;
    const key = z * 65536 + x; if (taken.has(key)) continue;
    const i = (z - Z0) * W + x - X0; if (!fresh && (occ[i] !== 0 || road[i])) continue;
    const g = R.growth(x, z, at); if (!g) continue;
    if (g.type) { S.nodes.push({ id: S.next++, ...g }); out.nodes++; if (g.type === 'bush') out.bushes = (out.bushes || 0) + 1; continue; }
    const c = cutOf.get(key);
    if (c) S.trees.push(lifeOf(c.age > 0 ? { id: S.next++, x: g.x, z: g.z, kind: g.kind, age: c.age } : { id: S.next++, x: g.x, z: g.z, kind: g.kind, age: 0, stump: Math.max(0, Math.floor(S.t) - 1), rot: 0 }));
    else S.trees.push(lifeOf({ id: S.next++, ...g }));
    out.trees++;
  }
  // what the world remembers by piece, to its place in the larger box
  const [px0, pz0, pw, ph] = pieceBox(S), npx = X0 / CH, npz = Z0 / CH, nw = W / CH, nh = H / CH;
  const since = new Int32Array(nw * nh).fill(Math.floor(S.t));                     // (new ground sleeps: nobody is near it yet)
  if (S.naps && S.naps.since) for (let b = 0; b < ph; b++) for (let a = 0; a < pw; a++) since[(b + pz0 - npz) * nw + a + px0 - npx] = S.naps.since[b * pw + a];
  S.naps = { since };
  if (S.known && S.known.who) {
    const who = new Int32Array(nw * nh * KNOW), when = new Int32Array(nw * nh * KNOW);
    for (let b = 0; b < ph; b++) for (let a = 0; a < pw; a++) { const s = (b * pw + a) * KNOW, d = ((b + pz0 - npz) * nw + a + px0 - npx) * KNOW; for (let k = 0; k < KNOW; k++) { who[d + k] = S.known.who[s + k]; when[d + k] = S.known.when[s + k]; } }
    // a far piece now inside the land: its rememberers are the piece's, the latest first, and its record is let go
    if (far) for (const k of Object.keys(far)) {
      const r = far[k]; if (r.cx < npx || r.cz < npz || r.cx >= npx + nw || r.cz >= npz + nh) continue;
      const c = (r.cz - npz) * nw + r.cx - npx, order = r.who.map((id, j) => [id, r.when[j]]).sort((p, q) => q[1] - p[1] || p[0] - q[0]);
      for (const [id, h] of order) {
        let mine = -1, empty = -1, oldest = -1; for (let q = 0; q < KNOW; q++) { const j = c * KNOW + q; if (who[j] === id) mine = j; else if (who[j] <= 0) { if (empty < 0) empty = j; } else if (oldest < 0 || when[j] < when[oldest]) oldest = j; }
        if (mine >= 0) { if (when[mine] < h) when[mine] = h; } else if (empty >= 0) { who[empty] = id; when[empty] = h; } else if (oldest >= 0 && when[oldest] < h) { who[oldest] = id; when[oldest] = h; }
      }
      delete far[k];
    }
    S.known = { who, when };
  }
  Object.assign(L, { kind, fert, wear, occ, burnt, road, trail, paved, box: nb });
  if (S.bushRoom != null && out.bushes) S.bushRoom += Math.ceil(out.bushes * 1.3);      // (room for the bushes the new ground bore: wild.js)
  // tile indices kept by settlements (their ways) are of the old box: worked out again when next wanted
  for (const v of S.villages) { v.ways = undefined; v.waysN = undefined; v.waysAt = undefined; }
  return out;
}

// The meadows of new ground, for the deer (as town.js meadows: open grass the land's rules keep as meadow, trees within
// 12 m and none within 3), and a den for a wolf pack in the thickest wood: in the box's new ground only, in a fixed order.
export function newGrounds(S, R, added, oldBox) {
  const [X0, Z0, W, H] = added.box, [ox, oz, ow, oh] = oldBox, L = S.land, out = [], inOld = (x, z) => x >= ox && z >= oz && x < ox + ow && z < oz + oh;
  for (let z = Z0 + 6; z < Z0 + H - 6; z += 5) for (let x = X0 + 6; x < X0 + W - 6; x += 5) {
    if (inOld(x, z) || L.kind[(z - Z0) * W + x - X0] !== GRASS || !R.meadow || !R.meadow(x, z)) continue;
    let near = 0, close = false; for (const t of S.trees) { if (Math.abs(t.x - x) > 13 || Math.abs(t.z - z) > 13) continue; const d = dist(t.x, t.z, x + 0.5, z + 0.5); if (d < 3) { close = true; break; } if (d < 12) near++; }
    if (!close && near >= 3) out.push({ x: x + 0.5, z: z + 0.5, k: (Math.imul(x * 73856093 ^ z * 19349663, S.seed | 1) >>> 0) });
  }
  out.sort((a, b) => a.k - b.k);
  let den = null, most = 0;
  for (let z = Z0 + 4; z < Z0 + H - 4; z += 8) for (let x = X0 + 4; x < X0 + W - 4; x += 8) {
    if (inOld(x, z) || L.kind[(z - Z0) * W + x - X0] === WATER) continue;
    let n = 0; for (const t of S.trees) if (Math.abs(t.x - x) < 8 && Math.abs(t.z - z) < 8 && t.age >= 10) n++;
    if (n > most) { most = n; den = [x + 0.5, z + 0.5]; }
  }
  return { meadows: out, den: most >= 12 ? den : null };
}
