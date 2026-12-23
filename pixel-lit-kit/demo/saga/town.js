// Emberwick Saga: villages, homes, and what people decide to build, where, and why.
// Nothing here is decided by "the village". A building exists because one person grew tired of
// something they lived through, walked out, weighed the ground, and marked a spot for their own reasons.
import { rnd, pick, chance, between, best, dist, clamp, townName, houseName, firmOf, landRules, boxOf, WATER, SHALLOW, SAND, GRASS, ROCK, TRAIL } from './world.js?b=73';
import { DAY, YEAR, WALKS, HELPS, ADULT, ELDER } from './clock.js?b=73';
import { BUILD } from './build.js?b=73';
import { num } from './legends.js?b=73';
import { shapeVillage, shapeBuilding } from './shape.js?b=73';
import { TENT, tentWear } from './far.js?b=73';
import { liveRect, holds } from './grow.js?b=73';
import { rimLifeKin } from './rim.js?b=73';
import { CH } from './land.js?b=73';

export const NAME = { tent: 'a tent', hearth: 'the fire', hut: 'a hut', store: 'a storehouse', field: 'a field', pen: 'a sheep pen', well: 'a well', oven: 'a bread oven', smithy: 'a smithy', loom: 'a weaving shed', shrine: 'a shrine', tower: 'a watchtower', monument: 'a standing stone', bridge: 'a bridge', granary: 'a granary', smokehouse: 'a smokehouse', fold: 'a hay barn and fold', hall: 'a hall', loft: 'a net loft', barn: 'a shearing barn', ruin: 'a ruin', cellar: 'a stone cellar', mootring: 'a moot ring' };
export const FOOD = ['stew', 'bread', 'meat', 'fish', 'berries', 'grain'];
// What moves somebody to build, said in their own words and in the chronicle's.
const MOTIVE = { ford: 'I am sick of wading the river', tent: 'We need somewhere to sleep tonight', roof: 'I am tired of sleeping under canvas', seed: 'The seed must go in the ground', sheep: 'The sheep keep straying', bread: 'I am sick of porridge', spoil: 'Good food is rotting in the open', water: 'It is too far to walk for water', wolves: 'The wolves will come again', cold: 'Nobody should shiver like this', tools: 'We cannot go on working with worn-out tools', dead: 'The dead deserve a place', glory: 'The old deeds should stand in stone' };
const BECAUSE = { ford: 'tired of wading the river', tent: 'needing a roof for the night', roof: 'tired of sleeping under canvas', seed: 'wanting seed in the ground', sheep: 'tired of chasing strays', bread: 'sick of porridge', spoil: 'after watching good food rot', water: 'tired of the long walk for water', wolves: 'after the wolves came', cold: 'after shivering through the cold', tools: 'for want of good tools', dead: 'for the dead', glory: 'so the old deeds would not be forgotten' };
const RANGE = { tent: 7, hut: 12, field: 17, pen: 10, well: 7, oven: 6, store: 9, smithy: 11, loom: 10, shrine: 11, tower: 12, monument: 8, granary: 8, smokehouse: 9, fold: 11, hall: 9, loft: 10, barn: 12, palisade: 13, moat: 14, dyke: 13, cellar: 8, mootring: 11 };
// How much each thing about a piece of ground matters, for each kind of building, to this particular person.
const WEIGH = {
  tent: (p) => ({ fire: 1.6, kin: 0.6 * (0.5 + p.g.warm), dry: 0.6, open: 0.5 }),
  hut: (p) => ({ fire: 0.9 * (0.4 + p.g.warm), water: 0.5, kin: 1.3 * (0.3 + p.g.warm), foe: 1.0, dry: 0.7, lean: 0.25 + 0.06 * p.skill.farm, path: 1.0, open: 0.4, edge: 0.9 * (1 - p.g.warm) * (1 - p.g.zest) }),
  field: () => ({ soil: 2.6, water: 0.7, fire: 0.6, open: 1.2, own: 0.5 }),
  pen: () => ({ soil: 0.7, own: 1.0, fire: 0.4, water: 0.4, open: 0.7 }),
  well: () => ({ homes: 1.5, water: 0.7, dry: 0.8, fire: 0.6, path: 0.6 }),
  oven: () => ({ fire: 1.0, store: 0.9, homes: 0.5, path: 0.5 }),
  store: () => ({ fire: 1.0, homes: 0.8, dry: 1.2, path: 1.1 }),
  smithy: () => ({ away: 1.1, path: 1.0, fire: 0.5, open: 0.4 }),
  loom: () => ({ pen: 0.8, homes: 0.6, fire: 0.5, own: 0.5, path: 0.7 }),
  shrine: () => ({ graves: 1.3, place: 0.9, edge: 0.5, open: 0.3 }),
  tower: () => ({ wolf: 1.6, edge: 0.9, open: 0.8 }),
  monument: () => ({ fire: 1.0, path: 1.0, homes: 0.5, place: 0.5 }),
  // (build 65, the second land: the first common works)
  granary: () => ({ fire: 0.8, store: 1.0, dry: 1.3, path: 0.8, homes: 0.4 }),
  smokehouse: () => ({ water: 1.4, away: 0.8, fire: 0.5, path: 0.6 }),
  fold: () => ({ pen: 1.2, open: 0.9, own: 0.5, dry: 0.6 }),
  // (build 69, the second land: the second common works)
  hall: () => ({ fire: 1.1, homes: 0.8, dry: 1.0, path: 0.8, open: 0.4 }),
  loft: () => ({ water: 1.4, fire: 0.7, path: 0.6, dry: 0.4 }),
  barn: () => ({ pen: 1.2, open: 0.9, fire: 0.5, dry: 0.6 }),
  // (build 71: the third common works)
  palisade: () => ({ fire: 1.0, pen: 0.8, open: 0.6, dry: 0.5 }),
  moat: () => ({ water: 1.4, fire: 0.8, pen: 0.5 }),
  dyke: () => ({ pen: 1.1, fire: 0.8, open: 0.6, dry: 0.5 }),
  // (build 73: the stone way's works)
  cellar: () => ({ fire: 0.8, store: 1.0, dry: 1.3, path: 0.8, homes: 0.4 }),
  mootring: () => ({ fire: 1.2, open: 1.0, path: 0.6, dry: 0.5 }),
};
const SAY = { fire: 'close to the fire', water: 'near the water', dry: 'on dry ground', kin: (c) => `beside ${c.kin}'s`, foe: (c) => `well away from ${c.foe}`, soil: 'on the best soil to be had', lean: 'on poor ground, leaving the good soil for crops', path: 'beside the path', open: 'where no trees need felling', edge: 'out at the quiet edge',
  homes: 'in the middle of the houses', own: 'near home', store: 'beside the store', pen: 'by the sheep', away: 'well clear of the thatch', wolf: 'on the side the wolves came from', graves: 'by the graves', place: (c) => `at ${c.place}` };

export function installTown(C) {
  const { S, T, FX, emit, nm, calendar, village, think, like, plan, note, gripe, building } = C, L = S.land, N = S.N;
  // (build 67: the land's box, world.js boxOf; a tile's index in it)
  const { X0: BX0, Z0: BZ0, W: BW, H: BH, X1: BX1, Z1: BZ1, AREA } = T, IX = (x, z) => (z - BZ0) * BW + x - BX0;
  const WED = ['wed'];                                                  // (build 59: a wedding, as a friendship's reason)
  C.treeRev = 0; C.buildRev = 0;                                          // (buildRev: a building raised, finished or razed; see sick.js's drinking places)
  const built = (v, kind) => S.buildings.filter((b) => b.v === v.id && b.kind === kind && b.prog >= 1);
  const foodOf = (v) => { let n = 0; for (const f of FOOD) n += v.stock[f] || 0; return n; };
  const eaters = (v) => Math.max(1, S.people.reduce((n, p) => n + (p.village === v.id && !p.gone && p.age >= WALKS ? 1 : 0), 0));
  const foodDays = (v) => foodOf(v) / (eaters(v) * 3.05);
  Object.assign(C, { foodOf, foodDays, eaters, built, NAME });

  // How far every tile is from open water, in steps: worked out once.
  const dW = new Uint8Array(AREA).fill(255); { const q = []; for (let i = 0; i < AREA; i++) if (L.kind[i] <= SHALLOW) { dW[i] = 0; q.push(i); } for (let h = 0; h < q.length; h++) { const i = q[h], x = i % BW, z = (i / BW) | 0, d = dW[i] + 1; if (d > 80) continue; if (x > 0 && dW[i - 1] > d) { dW[i - 1] = d; q.push(i - 1); } if (x < BW - 1 && dW[i + 1] > d) { dW[i + 1] = d; q.push(i + 1); } if (z > 0 && dW[i - BW] > d) { dW[i - BW] = d; q.push(i - BW); } if (z < BH - 1 && dW[i + BW] > d) { dW[i + BW] = d; q.push(i + BW); } } }
  C.distWater = dW;

  // --- founding -------------------------------------------------------------------
  function newVillage(x, z, parent = null, trip = null, named = null) {
    const two = (S.gen || 1) >= 2;
    const v = shapeVillage({ id: S.next++, name: two ? '' : townName(S, !S.villages.length), x, z, sx: x + 2.5, sz: z + 0.5, founded: S.t, parent: parent ? parent.id : null,
      stock: { wood: 0, stone: 0, ore: 0, thatch: 0, grain: 0, seed: 0, sheaf: 0, stew: 0, bread: 0, berries: 0, meat: 0, fish: 0, water: 0, wool: 0, cloth: 0, tools: 0, coats: 0 }, fuel: 0, pop: 0, head: 0, jobs: [], customs: [], cond: {}, has: {}, rel: {}, gather: null, alert: 0,
      px: x + 6, pz: z + 5, graves: 0, harvested: 0, color: S.villages.length % 6, attacks: 0, firsts: {} });
    // (build 68, the second land) a settlement founded by a party waits a year from its founding before it sends founders
    // of its own, as it waits a year after each party it sends: its founding is its last split (found(), splitWait)
    if (two && (parent || trip)) v.lastSplit = v.founded;
    if (named) Object.assign(v, named);                                       // (build 67: a settlement past the rim taken up keeps its name: rimTakeUp)
    else if (two) C.nameVillage(v, parent, trip);                             // (build 63: named for its ground: names.js)
    while (S.villages.some((u) => u !== v && u.name === v.name)) v.name = townName(S, false);
    S.villages.push(v); return v;
  }
  // (build 73, the second land) the walls of a settlement older than anyone's memory: a settlement on record that nobody
  // lives in, with its first fire and its last before this world's first (ruins.js). Nothing is drawn from the world's dice.
  C.oldVillage = (x, z, name, goneT) => {
    const v = shapeVillage({ id: S.next++, name, x, z, sx: x + 2.5, sz: z + 0.5, founded: goneT, parent: null,
      stock: { wood: 0, stone: 0, ore: 0, thatch: 0, grain: 0, seed: 0, sheaf: 0, stew: 0, bread: 0, berries: 0, meat: 0, fish: 0, water: 0, wool: 0, cloth: 0, tools: 0, coats: 0 }, fuel: 0, pop: 0, head: 0, jobs: [], customs: [], cond: {}, has: {}, rel: {}, gather: null, alert: 0,
      px: x + 6, pz: z + 5, graves: 0, harvested: 0, color: S.villages.length % 6, attacks: 0, firsts: {} });
    v.old = 1; v.goneT = goneT; S.villages.push(v); return v;
  };
  C.oldRuin = (v, x, z, was) => { const keep = S.rng, b = raise(v, 'ruin', x, z, true, {}); S.rng = keep; b.var = (x * 7 + z * 3) % 3; b.was = was; b.ruin = [Math.round(S.t * 100) / 100, 'dead', v.goneT]; return b; };
  // Put a building, or the marked ground for one, on the map.
  function raise(v, kind, x, z, done = true, o = {}) {
    const c = BUILD[kind], b = shapeBuilding({ id: S.next++, kind, v: v.id, x, z, w: c.w, d: c.d, prog: done ? 1 : 0, step: done ? c.steps.length : 0, work: 0, got: { wood: 0, stone: 0, thatch: 0 }, owner: o.owner || 0, why: o.why || '', ev: o.ev || 0, t: S.t, var: Math.floor(rnd(S) * 3), hp: 1, by: {}, ...(done ? {} : { last: S.t }) });
    if (kind === 'field') Object.assign(b, { stage: 'turf', sown: 0, grow: 0, health: 1, weeds: 0, reaped: 0, sheaves: 0, next: 0 });
    for (let dz = 0; dz < c.d; dz++) for (let dx = 0; dx < c.w; dx++) { const i = IX(x + dx, (z + dz)); L.occ[i] = c.block ? b.id : -b.id; C.dirty.add(i); }
    const inFoot = (o2) => o2.x >= x && o2.x < x + c.w && o2.z >= z && o2.z < z + c.d;
    for (const t of S.trees) if (inFoot(t)) { t.gone = true; if (!done && t.age >= 10 && !t.stump) b.got.wood += 1; }
    if (S.trees.some((t) => t.gone)) { S.trees = S.trees.filter((t) => !t.gone); C.treeRev++; }
    S.nodes = S.nodes.filter((n) => !inFoot(n));
    S.buildings.push(b); C.buildRev++; if (done) v.has[kind] = (v.has[kind] || 0) + 1;
    if (kind === 'store' || (kind === 'hearth' && !v.has.store)) markYard(yardRect(kind, x, z), b.id, true);
    T.flush(); return b;
  }
  function razed(b) { const v = village(b.v); if (b.kind === 'bridge') { for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) if (L.road[IX(b.x + dx, (b.z + dz))] === 3) L.road[IX(b.x + dx, (b.z + dz))] = 0; const f = (S.fords || []).find((o) => o.bridge === b.id); if (f) f.bridge = 0; T.flush(); } for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) { L.occ[IX(b.x + dx, (b.z + dz))] = 0; C.dirty.add(IX(b.x + dx, (b.z + dz))); } if (b.kind === 'store') for (let s = 0; s < 4; s++) markYard(yardRect('store', b.x, b.z, s), b.id, false); else if (b.kind === 'hearth') markYard(yardRect('hearth', b.x, b.z), b.id, false); S.buildings.splice(S.buildings.indexOf(b), 1); C.buildRev++; if (b.prog >= 1 && v.has[b.kind]) v.has[b.kind]--; for (const p of S.people) { if (p.in === b.id || (p.io && p.io[0] === b.id)) { p.in = 0; p.io = null; } if (p.proj === b.id) p.proj = 0; } T.flush(); }      // (in it, or in its doorway: out of doors now)
  // --- the goods yard -------------------------------------------------------------
  // Where a village piles its goods: before it has a storehouse, on the ground beside the fire; after, in front of the
  // storehouse door. That ground is kept: anyone may walk over it, but nothing is built, sown, planted or grown on it.
  // A storehouse whose front was taken before yards were kept (a world saved by an earlier build) piles its goods on
  // whichever other side is clear: side 0 in front (+z), 1 to the right (+x), 2 behind, 3 to the left.
  function yardRect(kind, x, z, side = 0) {
    if (kind === 'hearth') return { x: x + 1, z, w: 4, d: 3 };
    if (kind !== 'store') return null;
    const { w, d } = BUILD.store;                                          // the heaps take four tiles across and three deep
    return [{ x, z: z + d, w: w + 1, d: 3 }, { x: x + w, z: z - 1, w: 3, d: d + 2 }, { x: x - 1, z: z - 3, w: w + 1, d: 3 }, { x: x - 3, z: z - 1, w: 3, d: d + 2 }][side];
  }
  // Where the middle of the heap stands for a storehouse's yard on each side (the heap's layout, PILE, turns with it).
  const yardMid = (b, side) => [[b.x + b.w / 2, b.z + b.d + 0.6], [b.x + b.w + 0.6, b.z + 1.2], [b.x + b.w / 2, b.z - 0.6], [b.x - 0.6, b.z + 0.8]][side];
  // How many tiles of a yard are not open for it (not bare grass or sand, off the map, or somebody else's but its own).
  function yardBlocked(r, own = 0) {
    let n = 0;
    for (let b = 0; b < r.d; b++) for (let a = 0; a < r.w; a++) {
      const tx = r.x + a, tz = r.z + b; if (tx < BX0 + 2 || tz < BZ0 + 2 || tx > BX1 - 3 || tz > BZ1 - 3) { n++; continue; }
      const i = IX(tx, tz), k = L.kind[i]; if ((L.occ[i] !== 0 && L.occ[i] !== -own) || (k !== GRASS && k !== SAND)) n++;
    }
    return n;
  }
  const yardFree = (r, own = 0) => !yardBlocked(r, own);
  // Keep a yard's ground for a building (its open tiles only), or let it go.
  function markYard(r, id, keep) {
    if (!r) return;
    for (let b = 0; b < r.d; b++) for (let a = 0; a < r.w; a++) {
      const tx = r.x + a, tz = r.z + b; if (!T.inside(tx, tz)) continue; const i = IX(tx, tz), k = L.kind[i];
      if (keep ? L.occ[i] === 0 && (k === GRASS || k === SAND) : L.occ[i] === -id) { L.occ[i] = keep ? -id : 0; C.dirty.add(i); }
    }
  }
  // The buildings that keep a yard, for anything that must tell their ground from a field's.
  const yardKeepers = () => new Set(S.buildings.filter((b) => b.kind === 'store' || b.kind === 'hearth').map((b) => b.id));
  // A storehouse is finished, or a world from an earlier build is opened: put the goods where there is room for them.
  function settleYard(v, b) {
    // the clearest side; among sides as clear, the one in view: the front, then the right, the left, and last behind
    let side = 0, least = 1e9; for (const s of [0, 1, 3, 2]) { const n = yardBlocked(yardRect('store', b.x, b.z, s), b.id); if (n < least) { least = n; side = s; } }
    for (let s = 0; s < 4; s++) if (s !== side) markYard(yardRect('store', b.x, b.z, s), b.id, false);
    markYard(yardRect('store', b.x, b.z, side), b.id, true);
    [v.sx, v.sz] = yardMid(b, side); v.yr = side;
    const fire = S.buildings.find((h) => h.v === v.id && h.kind === 'hearth'); if (fire) markYard(yardRect('hearth', fire.x, fire.z), fire.id, false);
  }
  // Once, for a world saved before yards were kept: each village's heap goes where there is room, and the ground is kept.
  function yards() {
    for (const v of S.villages) {
      const stores = S.buildings.filter((b) => b.v === v.id && b.kind === 'store'), done = stores.filter((b) => b.prog >= 1);
      const goods = done.find((b) => Math.abs(b.x + 1.5 - v.sx) < 0.01 && Math.abs(b.z + b.d + 0.6 - v.sz) < 0.01) || done[done.length - 1];
      for (const b of stores) if (b !== goods) markYard(yardRect('store', b.x, b.z), b.id, true);
      if (goods) settleYard(v, goods);
      else { const fire = S.buildings.find((h) => h.v === v.id && h.kind === 'hearth'); if (fire) markYard(yardRect('hearth', fire.x, fire.z), fire.id, true); }
    }
  }

  // Could a building of this kind stand with its corner at (x, z)?
  function fits(kind, x, z) {
    const c = BUILD[kind], pad = c.gap ?? (c.block ? 1 : 0);
    if (kind === 'store' && !yardFree(yardRect('store', x, z))) return false;            // and its yard must be open ground
    for (let b = -pad; b < c.d + pad; b++) for (let a = -pad; a < c.w + pad; a++) {
      const tx = x + a, tz = z + b; if (tx < BX0 + 2 || tz < BZ0 + 2 || tx > BX1 - 3 || tz > BZ1 - 3) return false;
      const i = IX(tx, tz), k = L.kind[i], edge = a < 0 || b < 0 || a >= c.w || b >= c.d;
      if (L.occ[i] > 0 || (!edge && (L.occ[i] !== 0 || (k !== GRASS && k !== SAND)))) return false;
    }
    return true;
  }
  // The nearest free footprint to the fire, ring by ring: for things nobody much minds the place of.
  function ringSite(v, kind, minR, maxR) { for (let r = minR; r <= maxR; r++) { let spot = null, bs = -1e9; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r || !fits(kind, v.x + dx, v.z + dz)) continue; const s = -(L.wear[IX(v.x + dx, (v.z + dz))] > 40 ? 3 : 0) + rnd(S) * 0.5; if (s > bs) { bs = s; spot = [v.x + dx, v.z + dz]; } } if (spot) return spot; } return null; }

  // --- choosing ground ------------------------------------------------------------
  // One person looks over every place the thing could stand and weighs each by what they care about.
  // Returns the spot and, in words, what set it apart from the rest.
  const homes = (v, all = false) => S.buildings.filter((b) => b.v === v.id && BUILD[b.kind].home && (all ? !b.gave : b.prog >= 1) && !b.strike);      // (build 62: a tent to be struck is nobody's home)
  function chooseSite(p, v, kind) {
    const c = BUILD[kind], W = WEIGH[kind](p), keys = Object.keys(W), maxR = Math.round(Math.min(28, RANGE[kind] + Math.sqrt(v.pop) * 1.6)), minR = kind === 'field' ? 4 : 2;
    const hx = v.x + 0.5, hz = v.z + 0.5, hs = homes(v, true), own = C.home(p), liked = [], foes = [];
    for (const h of hs) { const o = C.living(h.owner); if (!o || o.id === p.id || o.id === p.spouse) continue; const a = (p.rel[o.id]?.a ?? 0) + (C.kin(p, o) ? 0.3 : 0); if (a > 0.3) liked.push([h, o]); else if (a < -0.15) foes.push([h, o]); }
    let mx = hx, mz = hz; if (hs.length) { mx = 0; mz = 0; for (const h of hs) { mx += h.x + 1; mz += h.z + 1; } mx /= hs.length; mz /= hs.length; }
    const tr = new Uint8Array(AREA); for (const t of S.trees) if (t.age >= 3 && !t.stump) tr[T.idx(t.x, t.z)]++;
    const gy = v.gx != null ? [v.gx + 2, v.gz + 1.5] : null, wolf = v.wolf || null;
    const near = (list, cx, cz) => { let bd = 1e9, who = null; for (const [h, o] of list) { const d = dist(h.x + 1, h.z + 1, cx, cz); if (d < bd) { bd = d; who = o; } } return [bd, who]; };
    const feat = (x, z, cx, cz, f) => {
      const dh = dist(cx, cz, hx, hz), i = IX(Math.floor(cx), Math.floor(cz)), w = dW[i];
      f.fire = 1 - clamp(dh / maxR); f.edge = clamp(dh / maxR); f.water = 1 - clamp(w / 25); f.dry = clamp(w / 4);
      if (W.kin != null) { const [d, who] = near(liked, cx, cz); f.kin = who ? 1 - clamp(d / 18) : 0; f.kinWho = who; }
      if (W.foe != null) { const [d, who] = near(foes, cx, cz); f.foe = who ? clamp(d / 18) : 0.5; f.foeWho = who; }
      if (W.soil != null || W.lean != null) { let s = 0; for (let b = 0; b < c.d; b++) for (let a = 0; a < c.w; a++) s += L.fert[IX(x + a, (z + b))]; f.soil = s / (c.w * c.d * 255); f.lean = 1 - f.soil; }
      if (W.path != null) { let m = 0; for (let b = -2; b < c.d + 2; b++) for (let a = -2; a < c.w + 2; a++) { const j = IX(x + a, (z + b)); if (j < 0 || j >= AREA) continue; const k = L.road[j] ? 1 : firmOf(L.wear[j]); if (k > m) m = k; } f.path = m; }
      if (W.open != null) { let n = 0; for (let b = -2; b < c.d + 2; b++) for (let a = -2; a < c.w + 2; a++) { const j = IX(x + a, (z + b)); if (j >= 0 && j < AREA) n += tr[j]; } f.open = 1 - clamp(n / 6); }
      f.homes = 1 - clamp(dist(cx, cz, mx, mz) / 14); f.own = own ? 1 - clamp(dist(cx, cz, own.x + 1, own.z + 1) / 14) : 0.5; f.store = 1 - clamp(dist(cx, cz, v.sx, v.sz) / 12); f.pen = 1 - clamp(dist(cx, cz, v.px, v.pz) / 14);
      if (W.away != null) { let bd = 30; for (const h of hs) bd = Math.min(bd, dist(h.x + 1, h.z + 1, cx, cz)); f.away = clamp(bd / 12); }
      if (W.wolf != null) f.wolf = wolf && dh > 0.5 ? 0.5 + 0.5 * ((cx - hx) * wolf[0] + (cz - hz) * wolf[1]) / dh : 0.5;
      if (W.graves != null) f.graves = gy ? 1 - clamp(dist(cx, cz, gy[0], gy[1]) / 16) : 0.5;
      if (W.place != null) { const pl = best(S.places, (q) => -dist(q.x, q.z, cx, cz)); f.place = pl ? 1 - clamp(dist(pl.x, pl.z, cx, cz) / 14) : 0; f.placeWho = pl; }
      return f;
    };
    let top = null, ts = -1e9, count = 0; const mean = {}, tf = {}; for (const k of keys) mean[k] = 0;
    const f = {};
    for (let dz = -maxR; dz <= maxR; dz++) for (let dx = -maxR; dx <= maxR; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) < minR) continue; const x = v.x + dx, z = v.z + dz; if (!fits(kind, x, z)) continue;
      feat(x, z, x + c.w / 2, z + c.d / 2, f); let s = rnd(S) * 0.06; for (const k of keys) { s += W[k] * f[k]; mean[k] += f[k]; } count++;
      { let on = 0; for (let b = 0; b < c.d; b++) for (let a = 0; a < c.w; a++) { const j = IX(x + a, (z + b)); if (L.road[j] || L.wear[j] > 60) on++; } s -= 3 * on / (c.w * c.d); }      // beside the path, never across it
      if (s > ts) { ts = s; top = [x, z]; Object.assign(tf, f); }
    }
    if (!top) return null;
    const ctx = { kin: tf.kinWho?.name, foe: tf.foeWho?.name, place: tf.placeWho?.name };
    const why = keys.map((k) => [k, W[k] * (tf[k] - mean[k] / count)]).filter(([k, d]) => d > 0.03 && (k !== 'kin' || ctx.kin) && (k !== 'foe' || ctx.foe) && (k !== 'place' || ctx.place)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 2).map(([k]) => (typeof SAY[k] === 'function' ? SAY[k](ctx) : SAY[k]));
    return { x: top[0], z: top[1], why, looked: count };
  }
  Object.assign(C, { raise, razed, fits, ringSite, chooseSite, homes, settleYard, yards, yardRect, yardKeepers });

  // --- sitting places and the green ----------------------------------------------------
  // The ways into the middle of a village, as bearings from its fire: to the store, and to each door and gate. (The key
  // changes whenever a building is begun or finished, so whatever is placed off these ways is looked at again then.)
  const TAU = Math.PI * 2, ang = (a, b) => { const d = Math.abs(a - b) % TAU; return d > Math.PI ? TAU - d : d; };
  function lanes(v) {
    const fx = v.x + 0.5, fz = v.z + 0.5, out = [Math.atan2(v.sz - fz, v.sx - fx)]; let key = 1;
    for (const b of S.buildings) {
      if (b.v !== v.id || b.kind === 'hearth') continue; key = (key * 31 + b.id * 2 + (b.prog < 1 ? 1 : 0)) % 1000003; if (b.prog < 1) continue;
      const d = BUILD[b.kind].block ? C.door(b) : C.gateOf(v, b); out.push(Math.atan2(d[1] - fz, d[0] - fx));
    }
    out.key = key * 64 + Math.min(63, out.length); return out;
  }
  // The places round the fire where people sit, 2.3 m out: five of them (six in a village of more than 24), each with
  // room for three side by side, set where nobody's way to the fire runs. They are places on the grass, nothing built
  // (nothing is drawn there yet). They are set once; one is moved only if a new door or gate puts a way through it, or
  // something is built on it. [bearing, x, z] each.
  function benches(v) {
    const ways = lanes(v), key = ways.key * 2 + (v.pop > 24 ? 1 : 0); if (v.benches && v.benchKey === key) return v.benches;
    const fx = v.x + 0.5, fz = v.z + 0.5, R = 2.3, want = v.pop > 24 ? 6 : 5, off = (a) => { let m = Math.PI; for (const l of ways) m = Math.min(m, ang(a, l)); return m; };
    const fitsAt = (a) => { for (const s of [-0.55, 0, 0.55]) if (!C.roomAt(fx + Math.cos(a) * R - Math.sin(a) * s, fz + Math.sin(a) * R + Math.cos(a) * s)) return false; return true; };
    const set = (v.benches || []).filter((b) => off(b[0]) > 0.35 && fitsAt(b[0])).slice(0, want);
    while (set.length < want) {
      let top = null, ts = -1e9;
      for (let k = 0; k < 24; k++) {                                       // (far enough apart that the end places of two are 0.7 m apart)
        const a = k * Math.PI / 12 - Math.PI; if (!fitsAt(a)) continue; let near = Math.PI; for (const b of set) near = Math.min(near, ang(a, b[0])); if (near < 0.8) continue;
        const s = Math.min(off(a), 0.9) + 0.3 * Math.min(near, 1.2); if (s > ts) { ts = s; top = a; }
      }
      if (top === null) break; set.push([top, fx + Math.cos(top) * R, fz + Math.sin(top) * R]);
    }
    v.benches = set; v.benchKey = key; return set;
  }
  // The green: a patch of open grass five to seven metres across, 7 to 13 m from the fire (best about 10, just past the huts), off the ways into the village and
  // clear of doors and trees, where the children play and whoever has time lies in the sun. It is set once, and again
  // only if something is built on it. [x, z, radius]
  const GREEN = [3.5, 2.5];                                               // (seven metres across where there is room, else five)
  const greenFree = (g) => { for (let z = Math.floor(g[1] - g[2]); z <= g[1] + g[2]; z++) for (let x = Math.floor(g[0] - g[2]); x <= g[0] + g[2]; x++) if (Math.hypot(x + 0.5 - g[0], z + 0.5 - g[1]) <= g[2] && (!T.inside(x, z) || L.occ[IX(x, z)] !== 0 || L.kind[IX(x, z)] !== GRASS)) return false; return true; };
  function green(v) {
    const key = `${S.next}.${S.buildings.length}.${v.gx}.${Math.floor(S.t / DAY)}`;    // (looked over again when something is built or laid, and each day)
    if (v.green && v.greenKey === key) return v.green;
    if (v.green && greenFree(v.green)) { v.greenKey = key; return v.green; }
    if (v.green === 0 && S.t - (v.greenAt || 0) < 10 * DAY) return null;
    const fx = v.x + 0.5, fz = v.z + 0.5, ways = lanes(v), tr = new Map(); for (const t of S.trees) if (!t.stump && Math.abs(t.x - fx) < 16 && Math.abs(t.z - fz) < 16) tr.set(T.idx(t.x, t.z), 1);
    const doors = S.buildings.filter((b) => b.v === v.id && b.kind !== 'hearth' && BUILD[b.kind].block).map(C.door);
    let top = null, ts = -1e9;
    for (const size of GREEN) { for (let z = v.z - 13; z <= v.z + 13; z++) for (let x = v.x - 13; x <= v.x + 13; x++) {
      const cx = x + 0.5, cz = z + 0.5, r = Math.hypot(cx - fx, cz - fz); if (r < 7 || r > 13) continue;
      const g = [cx, cz, size]; if (!greenFree(g)) continue; let trees = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (a * a + b * b <= size * size && tr.has(IX(x + a, (z + b)))) trees++; if (trees > 1) continue;
      let lane = Math.PI; const bear = Math.atan2(cz - fz, cx - fx); for (const l of ways) lane = Math.min(lane, ang(bear, l)); let dr = 9; for (const d of doors) dr = Math.min(dr, dist(d[0], d[1], cx, cz));
      const s = Math.min(lane, 0.8) + 0.4 * clamp((dr - 3.5) / 4) - 0.06 * Math.abs(r - 10) + (dW[IX(x, z)] >= 3 ? 0.1 : 0); if (s > ts) { ts = s; top = g; }
    } if (top) break; }
    v.green = top || 0; v.greenAt = S.t; return top;
  }
  // Somewhere to lie in the sun: in a row across the far edge of the green, six places a metre apart, the middle ones
  // first, all lying the same way so that nobody lies across anybody else. Each is handed to one person at a time
  // (C.claim); null when all six are taken. [x, z, and a point to face]
  const sunAt = (v, p) => {
    const g = green(v); if (!g) return null; const d = dist(g[0], g[1], v.x + 0.5, v.z + 0.5) || 1, ux = (g[0] - v.x - 0.5) / d, uz = (g[1] - v.z - 0.5) / d, R = g[2] - 0.7;
    const slots = []; for (let k = 0; k < 6; k++) { const o = (k & 1 ? -1 : 1) * (0.5 + (k >> 1)), x = g[0] + ux * R - uz * o, z = g[1] + uz * R + ux * o; if (C.roomAt(x, z)) slots.push([k, x, z]); }
    const s = C.claim(p, `sun:${v.id}`, slots); return s ? [s[1], s[2], s[1] + ux, s[2] + uz] : null;          // (a body lies along the way it faces: so across the row)
  };
  Object.assign(C, { benches, green, sunAt });

  function begin() {
    // The party: three couples (one with a child, one with a babe in arms, one expecting), a young woman, a young man and an elder.
    const two = (S.gen || 1) >= 2, houses = two ? [] : [houseName(S), houseName(S), houseName(S), houseName(S)], folk = [], heads = [];
    if (two) for (let i = 0; i < 5; i++) houses.push(C.newFamily(0, houses));      // (build 63: five families, no two alike)
    const mk = (o) => { const p = C.newPerson({ village: 0, ...o }); folk.push(p); return p; };
    for (let i = 0; i < 3; i++) {
      const a = mk({ sex: 'f', age: between(S, 19, 33), family: houses[i] }), b = mk({ sex: 'm', age: between(S, 20, 36), family: houses[i] });
      a.spouse = b.id; b.spouse = a.id; a.hh = b.hh = b.id; like(a, b, 0.7, null, ['house']); like(b, a, 0.7, null, ['house']); heads.push(b);
      if (i < 2) { const c = mk({ age: i ? between(S, 0.3, 0.9) : between(S, 5, 12), family: houses[i], mother: a.id, father: b.id }); a.kids.push(c.id); b.kids.push(c.id); c.hh = b.id; }
      else a.preg = { father: b.id, due: S.t + between(S, 25, 70) * DAY, told: true };
    }
    const w = mk({ sex: 'f', age: between(S, 17, 24), family: houses[3] }), m = mk({ sex: 'm', age: between(S, 17, 26), family: two ? houses[4] : houseName(S) }), e = mk({ age: between(S, 56, 63), family: houses[3] });
    e.skill.lore = 7; w.hh = e.hh = w.id; m.hh = m.id; heads.push(w, m); like(w, e, 0.5, null, ['house']); like(e, w, 0.5, null, ['house']);
    for (const p of folk) for (const q of folk) if (p !== q && !p.rel[q.id]) like(p, q, 0.15);
    // Whoever the others follow chooses where to stop, by what that person knows how to value.
    const head = best(folk.filter((p) => p.age >= ADULT), (p) => p.renown + p.age * 0.03 + p.g.wit), sites = S.sites.slice(0, 10), mean = { soil: 0, water: 0, wood: 0, stone: 0 };
    const W = { soil: 2 * (0.7 + 0.06 * head.skill.farm), water: 1.1, wood: 0.7 + 0.06 * head.skill.wood, stone: 0.5 + 0.06 * head.skill.mine };
    for (const s of sites) for (const k in mean) mean[k] += (s[k] || 0) / sites.length;
    const site = best(sites, (s) => W.soil * s.soil + W.water * s.water + W.wood * s.wood + W.stone * s.stone + s.score * 0.3);
    const SITE = { soil: 'the soil crumbled black in the hand', water: 'sweet water ran close by', wood: 'there was timber within reach', stone: 'there was stone on the hill' };
    const why = Object.keys(W).map((k) => [k, W[k] * (site[k] - mean[k] + 0.2 * site[k])]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => SITE[k]);
    const v = newVillage(site.x, site.z); v.head = head.id; v.pop = folk.length;
    Object.assign(v.stock, { wood: 6, grain: 2600, seed: 760, bread: 180, meat: 160, water: 14, tools: 3 });
    for (const p of folk) { p.village = v.id; p.x = v.x + between(S, -3.5, 3.5); p.z = v.z + between(S, 2, 5); p.joined = S.t; p.coat = p.age >= WALKS ? 1 : 0; Object.assign(p.need, { food: between(S, 0.5, 0.7), thirst: between(S, 0.45, 0.7), rest: between(S, 0.6, 0.8) }); C.look(p, v, true); }
    for (const h of heads) h.gripe.tent = 2;
    for (const p of folk.filter((q) => q.age >= ADULT).sort((a, b) => b.skill.farm - a.skill.farm || a.id - b.id).slice(0, 3)) p.gripe.seed = 1.3;
    const hearth = raise(v, 'hearth', v.x, v.z, false, { owner: head.id, why: 'where the party stopped' }); head.proj = hearth.id;
    for (let i = 0; i < 4; i++) C.spawn('sheep', v.px + between(S, -2, 2), v.pz + between(S, -2, 2), { v: v.id, sex: i ? 'f' : 'm' });          // three ewes and a ram
    // Deer in the woods, and one wolf pack well away from the first fire.
    // (build 54: in the second land the herds graze the open meadows, at the edge of the woods: the meadows the land's own
    // rules leave open, taken in an order fixed by place, so that no die is cast for it)
    const groves = (S.gen || 1) >= 2 ? meadows(v) : S.trees.filter((t, i) => i % 23 === 0 && dist(t.x, t.z, v.x, v.z) > 18).slice(0, 7); S.groves = groves.map((g) => [g.x, g.z]);
    for (const g of groves) for (let i = 0; i < 3; i++) C.spawn('deer', g.x + between(S, -2, 2), g.z + between(S, -2, 2), { hx: g.x, hz: g.z });
    const den = best(S.trees.filter((t, i) => i % 11 === 0), (t) => Math.min(dist(t.x, t.z, v.x, v.z), 60)); if (den) C.spawnPack(den.x, den.z, 3);
    C.oldTales(folk);                                                        // what they carried over the hills in their heads
    if (C.known.on) C.known.told(folk, v.x, v.z);                          // (build 54: the party knows the ground round where it stopped)
    v.firsts.fire = emit('founding', `${folk.length} people came over the hills with what they could carry. ${nm(head)} chose where to stop: ${why.join(', and ')}. They called the place ${v.name}.`, { who: [head.id], v: v.id, x: v.x, z: v.z, w: 5, tale: { kind: 'founding', tone: 'wonder', hero: head.id, n: folk.length, x: v.name } });
    for (const p of folk) note(p, p === head ? `This is the place: ${why[0]}.` : `${head.name} says this is the place.`);
    C.weatherDaily(); C.postJobs(v);
    folk.forEach((p, i) => { if (p.age >= WALKS) C.wake(p, S.ms + 800 + i * 900); });
  }
  C.begin = begin; C.newVillage = newVillage;

  // --- homes ----------------------------------------------------------------------
  const dwellers = (b) => S.people.filter((p) => p.home === b.id && !p.gone).length;
  const household = (p) => S.people.filter((q) => !q.gone && q.village === p.village && (q === p || q.id === p.spouse || (q.hh && q.hh === p.hh) || (q.age < ADULT && (q.mother === p.id || q.father === p.id || q.guardian === p.id || q.mother === p.spouse || q.father === p.spouse))));
  // (build 40) a home with room for n more, the emptiest (a household a god sends is taken in only under a roof, in the cold)
  const tentLast = (h) => ((S.gen || 1) >= 2 && h.kind === 'tent' ? 100 : 0);      // (build 62, the second land: under a roof before under canvas)
  C.roomFor = (v, n) => best(homes(v).filter((h) => BUILD[h.kind].cap - dwellers(h) >= n), (h) => -dwellers(h) * 10 - h.id / 1e6 - tentLast(h));
  function rehouse(v) {                                                     // put the homeless under any roof with room; returns how many are still without
    const hs = homes(v); let out = 0;
    for (const p of C.members(v)) {
      if (p.home && hs.some((b) => b.id === p.home)) continue; p.home = 0;
      const sp = C.living(p.spouse), par = C.living(p.mother) || C.living(p.father) || C.living(p.guardian);
      const want = (sp && sp.home && sp.village === v.id ? sp.home : 0) || (p.age < ADULT && par && par.village === v.id ? par.home : 0);
      const b = hs.find((h) => h.id === want && dwellers(h) < BUILD[h.kind].cap + 2) || (p.age < ADULT || p.age > ELDER ? best(hs.filter((h) => dwellers(h) < BUILD[h.kind].cap), (h) => -dwellers(h) - tentLast(h)) : null);
      if (b) p.home = b.id; else out++;
    }
    return out;
  }
  // A finished home goes to whoever built it, and everyone of their household.
  function moveIn(v, b, how = 'the new hut') {
    const who = C.living(b.owner); if (!who || who.village !== v.id) { rehouse(v); return null; }
    const old = new Set(); for (const p of household(who)) { if (p.home) old.add(p.home); p.home = b.id; p.hh = who.hh || who.id; p.lk++; C.touch(p); }
    if (b.kind === 'hut') for (const id of old) { const h = building(id); if (h && h.kind === 'tent' && !dwellers(h)) { if ((S.gen || 1) >= 2) toStrike(h, `${who.name}'s household moved into ${how}`); else strike(h); } }      // strike the empty tent (build 62, the second land: by hand)
    return who;
  }
  // (a tent nobody lives in any more is struck; whoever is still in it, or in its doorway, finds themselves out of doors and
  // thinks again, so that nobody sits on under the open sky saying they sit indoors)
  function strike(h) {
    const inside = S.people.filter((p) => !p.gone && (p.in === h.id || (p.io && p.io[0] === h.id))); razed(h);
    for (const p of inside) { if (p.gone || p.age < WALKS) continue; note(p, 'The tent has been taken down.'); C.drop(p); }
  }
  // (build 62, the second land) a tent nobody sleeps in is to be struck: a job for the village (work.js), with the reason;
  // one nobody gets to in TENT.FALL days falls in where it stands and is gone
  function toStrike(h, why) { if (h.strike) return; h.strike = S.t; h.sw = why; C.buildRev++; const v = village(h.v); if (v) C.postJobs(v); }
  C.strikeTent = (p, h) => { if (!h || h.kind !== 'tent') return false; const v = village(h.v); strike(h); if (v) C.postJobs(v); note(p, 'Struck the old tent and rolled up the canvas.'); C.learn(p, null, 'haul', 0.05); return true; };
  // once a day (townDaily): the tents of a village of the second land. An empty one is to be struck. A household under
  // canvas in a village that has grown past its first roofs (DEVELOPED huts standing) wants a house of its own first of
  // all: the wish for one grows as a household with no roof's does, and it may mark out ground whatever else is being
  // built (WANT roof). A worn tent is patched (work.js), and one worn through lets the weather in.
  const DEVELOPED = 3;
  C.developed = (v) => built(v, 'hut').length >= DEVELOPED;
  function tentsDaily(v, wet) {
    const dev = C.developed(v);
    for (const h of S.buildings.filter((b) => b.v === v.id && b.kind === 'tent' && b.prog >= 1)) {
      const n = dwellers(h);
      if (h.strike) { if (n) { h.strike = 0; h.sw = ''; } else if (S.t - h.strike > TENT.FALL * DAY) { strike(h); C.postJobs(v); continue; } }
      if (!n) { toStrike(h, 'nobody sleeps in it any more'); continue; }
      // a hut standing empty (its owner dead, gone, or under another roof) is better than canvas: the household moves in
      const head = S.people.find((q) => !q.gone && q.home === h.id && q.age >= ADULT && q.village === v.id), fam = head ? household(head) : [];
      const empty = head && fam.every((q) => q.home === h.id) && best(built(v, 'hut').filter((b) => !b.re && !dwellers(b) && !(C.living(b.owner) && C.living(b.owner).village === v.id && C.home(C.living(b.owner)) === b)), (b) => -dist(b.x, b.z, h.x, h.z));
      if (empty && fam.length <= BUILD.hut.cap) { const was = C.anyone(empty.owner), whose = was && was.id !== head.id ? `${was.name}'s hut` : 'a hut'; empty.owner = head.id; C.buildRev++; moveIn(v, empty, `${whose}, standing empty`); note(head, `Moved into ${whose}: it stood empty, and anything is better than canvas.`); continue; }
      if (tentWear(h, S.t) === 3) for (const q of S.people) if (!q.gone && q.home === h.id && q.age >= ADULT) { gripe(q, 'roof', wet ? 0.25 : 0.1); if (wet) note(q, 'The rain came through the worn canvas.'); }
      if (dev) for (const q of S.people) if (!q.gone && q.home === h.id && q.age >= ADULT && !(q.proj && building(q.proj)?.kind === 'hut')) gripe(q, 'roof', 0.3);
    }
  }
  C.underCanvas = (p, v) => (S.gen || 1) >= 2 && C.home(p)?.kind === 'tent' && C.developed(v);
  Object.assign(C, { rehouse, moveIn, dwellers, household });

  // --- projects: a gripe that has built up far enough makes somebody act ------------
  const WANT = [
    ['tent', 'tent', (p, v, X) => !C.home(p)],
    ['roof', 'hut', (p, v, X) => (X.homes < X.homeLimit || C.underCanvas(p, v)) && (!C.home(p) || C.home(p).kind !== 'hut' || (dwellers(C.home(p)) > BUILD.hut.cap && !((S.gen || 1) >= 2 && household(p).length >= dwellers(C.home(p)))) || (p.spouse && C.home(p).owner !== p.id && C.home(p).owner !== p.spouse))],
    ['seed', 'field', (p, v, X) => (X.doy >= 325 || X.doy <= 105) && X.fields < fieldsWanted(v) && X.fieldSites < 3],
    ['sheep', 'pen', (p, v, X) => !v.has.pen && !X.kinds.pen && X.sheep > 0 && X.other < X.limit],
    ['bread', 'oven', (p, v, X) => !v.has.oven && !X.kinds.oven && X.other < X.limit],
    ['spoil', 'store', (p, v, X) => (v.has.store || 0) < 1 + Math.floor(v.pop / 25) && !X.kinds.store && X.other < X.limit],
    ['water', 'well', (p, v, X) => !v.has.well && !X.kinds.well && X.other < X.limit],
    ['wolves', 'tower', (p, v, X) => !v.has.tower && !X.kinds.tower && X.other < X.limit],
    ['cold', 'loom', (p, v, X) => !v.has.loom && !X.kinds.loom && X.sheep >= 3 && X.other < X.limit],
    ['tools', 'smithy', (p, v, X) => !v.has.smithy && !X.kinds.smithy && X.other < X.limit && S.nodes.some((n) => n.type === 'ore' && dist(n.x, n.z, v.x, v.z) < 60)],
    ['dead', 'shrine', (p, v, X) => !v.has.shrine && !X.kinds.shrine && v.graves > 0 && v.pop >= 6 && X.other < X.limit],
    ['glory', 'monument', (p, v, X) => (v.has.monument || 0) < 2 && !X.kinds.monument && X.other < X.limit && S.t - (v.lastStone || -1e9) > YEAR * 2 && C.glory(v)],
    // (build 57, the second land) a hut's old thatch letting the rain in, and the wish for shingles once the needs are met
    ['leak', 'reroof', (p, v, X) => C.roofDue(p, v, 'leak')],
    ['shingle', 'reroof', (p, v, X) => X.other < X.limit && C.roofDue(p, v, 'shingle')],
    ['ford', 'bridge', (p, v, X) => (S.gen || 1) >= 2 && !X.kinds.bridge && X.other < X.limit && v.pop >= 6 && S.t - v.founded >= 10 * 24 && S.t - (v.firsts.plan_bridge || -1e9) > 30 * 24],      // (a month at least between one bridge marked and the next; build 55: and the village has stood ten days, so its own people's wadings are what is counted)
  ];
  // How much ground the village needs under corn: a year of meals and a margin, at what a bed gave last time.
  const fieldsWanted = (v) => Math.ceil(v.pop * 3.05 * 365 * 1.2 / (12 * (v.perBed || 130))) + Math.min(3, v.hungerYears || 0) + (C.says(v, 'store') || C.says(v, 'bread') || C.says(v, 'seed') ? 1 : 0);      // a village that says "sow more than you need" does
  C.fieldsWanted = fieldsWanted;
  // The wish for a roof, in the words of the one who has it, from where they sleep now: [their words, the chronicle's].
  const roofWish = (p) => {
    const h = C.home(p), we = !!(p.spouse || p.kids.some((id) => C.living(id))), own = p.sex === 'f' ? 'her' : 'his';
    if (!h) return we ? ['We have no roof of our own', 'having no roof of their own'] : ['I have no roof of my own', `having no roof of ${own} own`];
    if (h.kind === 'tent') return [MOTIVE.roof, BECAUSE.roof];
    if (dwellers(h) > BUILD.hut.cap) return ['We are packed in too tight', 'packed in too tight under one roof'];
    return ['We want a roof of our own', 'wanting a roof of their own'];
  };
  const motive = (p, k) => (k === 'roof' ? roofWish(p)[0] : MOTIVE[k]), because = (p, k) => (k === 'roof' ? roofWish(p)[1] : BECAUSE[k]);
  const lower = (s) => (/^I\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));      // (a reason begins in lower case, but "I" stays "I")
  C.projects = (p, v, add, c) => {
    const mine = p.proj && building(p.proj); if (mine && ((mine.prog < 1 && !mine.gave) || mine.re)) return; p.proj = 0;
    let X = null;
    for (const [k, kind, ok] of WANT) {
      const gr = p.gripe[k] || 0; if (gr < 1) continue;
      if (!X) { X = { doy: c.doy, kinds: {}, homes: 0, other: 0, fields: 0, fieldSites: 0, sheep: S.animals.reduce((n, a) => n + (a.type === 'sheep' && a.v === v.id && !a.gone ? 1 : 0), 0), homeLimit: Math.max(2, Math.ceil(v.pop / 4)), limit: 1 + Math.floor(v.pop / 9) }; for (const b of S.buildings) { if (b.v !== v.id || b.gave) continue; if (b.kind === 'field') { X.fields++; if (b.prog < 1) X.fieldSites++; } else if (b.prog < 1) { X.kinds[b.kind] = 1; if (b.kind === 'hut') X.homes++; else if (b.kind !== 'tent' && b.kind !== 'hearth') X.other++; } } }
      if (!ok(p, v, X)) continue;
      if (kind === 'reroof') { add(0.5 + 0.25 * gr, C.roofLabel(k), () => C.proposeRoof(p, v, k), k === 'leak' ? 'the old thatch lets the rain in' : 'we could have shingles now'); continue; }
      add(0.55 + 0.25 * gr, `mark out ground for ${NAME[kind]}`, () => propose(p, v, kind, k), lower(motive(p, k)));
    }
    // (build 65, the second land: the room gripe is put to the settlement at the fire, not marked out alone: works.js)
    if ((p.gripe.room || 0) >= 1) C.workOption(p, v, add, p.gripe.room, c);
    C.mootOption(p, v, add, c);                                            // (build 71, the second land: the moot called at dusk: moot.js)
  };
  function propose(p, v, kind, k) {
    if (kind === 'bridge') return proposeBridge(p, v);
    const s = chooseSite(p, v, kind), c = BUILD[kind];
    if (!s) { p.gripe[k] *= 0.6; note(p, `There is nowhere fit for ${NAME[kind]}.`); return false; }
    plan(p, 'found', [['go', s.x + c.w / 2, s.z + c.d + 0.5], ['face', s.x + c.w / 2, s.z], ['do', kind === 'tent' ? 45 : 200, 'hammer'], ['fx', 'mark', kind, s.x, s.z, k, s.why]], `${motive(p, k)}. I looked at ${s.looked} places. The one ${s.why[0] || 'that will do'} is best.`);
  }
  FX.mark = (p, kind, x, z, k, why) => {
    const v = village(p.village); if (!fits(kind, x, z)) { note(p, 'Someone has taken the ground I wanted.'); return false; }
    const first = !v.firsts['plan_' + kind]; v.firsts['plan_' + kind] = 1;
    const ev = emit('plan', `${nm(p)}, ${because(p, k)}, marked out ground for ${NAME[kind]}${why.length ? `: ${why.join(' and ')}` : ''}.`, { who: [p.id], v: v.id, x, z, because: [p.gev?.[k], k === 'roof' ? v.cond.crowd : 0], w: first && kind !== 'tent' ? 2 : 1 });
    const b = raise(v, kind, x, z, false, { owner: p.id, why: why.join(' and '), ev }); b.gripe = k; C.roofPlanned(p, v, b);
    p.proj = b.id; p.gripe[k] = 0; if (BUILD[kind].home) for (const q of household(p)) { q.gripe[k] = 0; if (q.age >= ADULT) q.proj = b.id; }
    if (kind === 'monument') v.lastStone = S.t;
    if (kind === 'pen') { v.px = x + 2; v.pz = z + 1.5; }
    C.postJobs(v);
  };
  // Seven meadows for the herds of a world of the second land: open grass the land's rules keep as meadow, with trees
  // within 12 m (the woods' edge, for cover) and none within 3, at least 18 m from the first fire.
  function meadows(v) {
    const R = landRules(S.seed, N, S.gen), out = [];
    for (let z = BZ0 + 6; z < BZ1 - 6; z += 5) for (let x = BX0 + 6; x < BX1 - 6; x += 5) {
      if (L.kind[IX(x, z)] !== GRASS || !R.meadow(x, z) || dist(x, z, v.x, v.z) < 18) continue;
      let near = 0, close = false; for (const t of S.trees) { const d = dist(t.x, t.z, x + 0.5, z + 0.5); if (d < 3) { close = true; break; } if (d < 12) near++; }
      if (!close && near >= 3) out.push({ x: x + 0.5, z: z + 0.5, k: (Math.imul(x * 73856093 ^ z * 19349663, S.seed | 1) >>> 0) });
    }
    out.sort((a, b) => a.k - b.k); return out.slice(0, 7);
  }
  // --- bridges (build 54, worlds of the second generation) -------------------------------------------------------------
  // Every time somebody wades shallow water the place is noted (S.fords: where, how often, and the hours of the wadings in the last ten days), and
  // the wader's gripe 'ford' grows, more when it is cold or wet. Once it has grown far enough they go and look at the
  // place their village wades most, and if enough people wade it and the water there is narrow enough, they mark out a
  // bridge across it, saying why: how often people waded there in the last ten days, how wide the water is, how many came
  // out soaked in the cold. The bridge is built like any building (build.js: steps, each with its work, the timber and
  // stone carried to it first, any builder taking up the next step), and once its last step is done its deck (L.road 3)
  // is walked like gravel over the water, so the way across is shorter and dry.
  const TEN = 240, SPAN = 9, WADE = 0.12;
  const fordOf = (id) => (S.fords || []).find((f) => f.id === id);
  const wadesIn = (f, hours) => f.log.reduce((n, h) => n + (S.t - h <= hours ? 1 : 0), 0);
  // (build 55) of those, the ones in the cold or wet (f.wet runs beside f.log; a ford kept before build 55 has none)
  const wetIn = (f, hours) => { const w = f.wet || [], o = f.log.length - w.length; return f.log.reduce((n, h, i) => n + (S.t - h <= hours && i >= o && w[i - o] ? 1 : 0), 0); };
  C.waded = (p, x, z) => {
    if (p.age < ADULT || !p.village) return;
    const F = S.fords || (S.fords = []); let f = best(F.filter((o) => dist(o.x, o.z, x, z) < 7), (o) => -dist(o.x, o.z, x, z));
    if (!f) { f = { id: S.next++, x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5, n: 0, cold: 0, log: [], bridge: 0 }; F.push(f); }
    const cold = S.weather.temp < 8 || S.weather.kind !== 'clear';
    f.n++; if (cold) f.cold++; f.log.push(S.t); (f.wet ||= []).push(cold ? 1 : 0); while (S.t - f.log[0] > TEN) f.log.shift(); while (f.wet.length > f.log.length) f.wet.shift();      // (f.wet: the last wadings' cold or not, aligned to the end of f.log)
    if (!f.bridge) { gripe(p, 'ford', WADE * (cold ? 1.6 : 1)); p.ford = f.id; }
  };
  // The water to span at (x, z): straight across along x or along z, from the last dry tile on one bank to the first on
  // the other, whichever is shorter, if it is no more than SPAN tiles and both banks are open ground inside the valley.
  function spanAt(x, z) {
    const tx = Math.floor(x), tz = Math.floor(z), wet = (a, b) => T.inside(a, b) && L.kind[IX(a, b)] <= SHALLOW, dry = (a, b) => a >= BX0 + 2 && b >= BZ0 + 2 && a <= BX1 - 3 && b <= BZ1 - 3 && L.kind[IX(a, b)] >= SAND && L.occ[IX(a, b)] <= 0;
    if (!wet(tx, tz)) return null;
    let out = null;
    for (const [ax, az] of [[1, 0], [0, 1]]) {
      let lo = 0, hi = 0; while (lo < SPAN && wet(tx - ax * (lo + 1), tz - az * (lo + 1))) lo++; while (hi < SPAN && wet(tx + ax * (hi + 1), tz + az * (hi + 1))) hi++;
      const len = lo + hi + 1, x0 = tx - ax * lo, z0 = tz - az * lo, x1 = tx + ax * hi, z1 = tz + az * hi;
      if (len > SPAN || !dry(x0 - ax, z0 - az) || !dry(x1 + ax, z1 + az)) continue;
      if (S.buildings.some((b) => b.kind === 'bridge' && b.x <= x1 + 2 && b.x + b.w >= x0 - 2 && b.z <= z1 + 2 && b.z + b.d >= z0 - 2)) continue;
      if (!out || len < out.len) out = { len, dir: ax ? 0 : 1, x: Math.min(x0, x1), z: Math.min(z0, z1), w: ax ? len : 1, d: ax ? 1 : len, ends: [[x0 - ax + 0.5, z0 - az + 0.5], [x1 + ax + 0.5, z1 + az + 0.5]] };
    }
    return out;
  }
  C.spanAt = spanAt;
  function proposeBridge(p, v) {
    const near = (S.fords || []).filter((f) => !f.bridge && dist(f.x, f.z, v.x, v.z) < 60), f = best(near, (o) => wadesIn(o, TEN) * 10 + (o.id === p.ford ? 1 : 0)), n = f ? wadesIn(f, TEN) : 0;
    if (!f || n < 12) { p.gripe.ford *= 0.5; note(p, 'Not enough of us wade there to need a bridge.'); return false; }
    const s = spanAt(f.x, f.z);
    if (!s) { p.gripe.ford *= 0.5; f.wide = (f.wide || 0) + 1; note(p, 'The water is too wide there to bridge.'); return false; }
    const [ex, ez] = s.ends[0];
    plan(p, 'found', [['go', ex, ez], ['face', s.ends[1][0], s.ends[1][1]], ['do', 240, 'dig'], ['fx', 'markBridge', f.id, s.x, s.z, s.w, s.d, s.dir]],
      `${MOTIVE.ford}. People waded across there ${num(n)} times in ten days, and the water is only ${num(s.len)} ${s.len === 1 ? 'stride' : 'strides'} wide.`);
  }
  FX.markBridge = (p, fid, x, z, w, d, dir) => {
    const v = village(p.village), f = fordOf(fid), s = f && spanAt(f.x, f.z);
    if (!f || f.bridge || !s || s.x !== x || s.z !== z || s.w !== w || s.d !== d) { note(p, 'The crossing is not as I thought. It will want looking at again.'); return false; }
    const n = wadesIn(f, TEN), cold = wetIn(f, TEN), first = !v.firsts.plan_bridge; v.firsts.plan_bridge = S.t;
    // (build 55) the cold ones are counted in the same ten days, and said with the count they belong to
    const wet = cold >= 3 ? (cold >= n ? ' (every one of them in the cold or wet)' : ` (${num(cold)} of them in the cold or wet)`) : '';
    const why = [`people waded across there ${num(n)} times in ten days${wet}`, `the water is only ${num(s.len)} ${s.len === 1 ? 'stride' : 'strides'} wide`];
    const ev = emit('plan', `${nm(p)}, ${BECAUSE.ford}, marked out a crossing for ${NAME.bridge}: ${why.join(' and ')}.`, { who: [p.id], v: v.id, x: x + w / 2, z: z + d / 2, w: first ? 2 : 1, d: { ford: f.id, wades: n, span: s.len } });
    const b = shapeBuilding({ id: S.next++, kind: 'bridge', v: v.id, x, z, w, d, prog: 0, step: 0, work: 0, got: { wood: 0, stone: 0, thatch: 0 }, owner: p.id, why: why.join(' and '), ev, t: S.t, var: dir, hp: 1, by: {}, last: S.t });
    b.ford = f.id; b.ends = s.ends; b.span = s.len; b.gripe = 'ford';
    S.buildings.push(b); C.buildRev++; f.bridge = b.id;
    p.proj = b.id; p.gripe.ford = 0;
    for (const q of S.people) if (q.village === v.id && q.ford === f.id) q.gripe.ford = Math.min(q.gripe.ford || 0, 0.5);      // (those who wade there know it is in hand)
    T.flush(); C.postJobs(v);
  };
  // A bridge finished: its deck is laid over the water (work.js complete calls this before telling of it).
  C.bridgeDone = (b) => { for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) { const i = IX(b.x + dx, (b.z + dz)); L.road[i] = 3; C.dirty.add(i); } T.flush(); };
  C.fordOf = fordOf; C.wadesIn = wadesIn;
  // How much somebody cares about work on another person's building: kin and friends turn out for each other.
  C.cares = (p, job) => {
    if (job.common) return job.owner === p.id || p.id === village(p.village)?.head ? 1.5 : 1.2;      // (build 65: a common work is everyone's)
    if (job.owner === p.id || job.owner === p.spouse) return 1.5;
    const o = C.living(job.owner); if (!o) return 1;
    return clamp(1 + 0.5 * (p.rel[o.id]?.a ?? 0) + (C.kin(p, o) ? 0.25 : 0) + (job.gripe && (p.gripe[job.gripe] || 0) > 0.4 ? 0.15 : 0), 0.55, 1.5);
  };

  // --- people being people ----------------------------------------------------------
  const rel = (v, u, d) => { v.rel[u.id] = clamp((v.rel[u.id] ?? 0) + d, -1, 1); };
  // (a war between them ends when their regard for each other rises over nought, as the feud does: a peace for a reason
  // on record, the line that raised it; see war, below)
  function feudCheck(v, u, ev = 0) {
    const key = `feud${Math.min(v.id, u.id)}_${Math.max(v.id, u.id)}`, r = Math.min(v.rel[u.id] ?? 0, u.rel[v.id] ?? 0); if (!S.firsts) S.firsts = {};
    const w = r > 0.05 ? warOf(v.id, u.id) : null;
    if (r < -0.5 && !S.firsts[key]) S.firsts[key] = emit('feud', `${v.name} and ${u.name} are no longer on speaking terms.`, { v: v.id, x: (v.x + u.x) / 2, z: (v.z + u.z) / 2, because: [ev], w: 4, tale: { kind: 'feud', tone: 'sorrow', name: v.name, x: u.name, also: [u.id] } });
    else if (r > 0.05 && (S.firsts[key] || w)) {
      const e = emit('peace', `${v.name} and ${u.name} have made their peace${w ? ', and the war between them is over' : ''}.`, { v: v.id, because: [ev, S.firsts[key], w ? w.ev : 0], w: 3, ...(w ? { d: { war: w.id, end: 'peace' } } : {}) }); S.firsts[key] = 0;
      if (w) endWar(w, 'peace', e);
    }
  }
  // (build 49: what set it off and where the bad blood began, kept with the line as it is written, d.set and d.bad:
  // set = [how, mood, line, at]: how 'words' (a talk between them went to blows; at where, as talkPlace has it), 'low'
  // (p was sick at heart and went for q), 'raid' (p caught q raiding their store); mood the darkest thing weighing on p
  // as it happened (C.darkOf: a thought, and the line it came of, or a need), '' where nothing did. bad = [whose, hour,
  // how, line, more]: the regard of p for q (else of q for p) as it first went bad, as like() kept it; none where no
  // reason was kept for it)
  const brawlRecs = C.brawlRecs = [];
  function brawl(p, q, ev = 0, how = null) {
    // (the last line the two share, within a year: build 48 gave the look back its limit, so a sealed year is never needed)
    let shared = null; for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (S.t - e.t > YEAR) break; if (e.who.includes(p.id) && e.who.includes(q.id)) { shared = e; break; } }
    const war = p.village !== q.village ? warOf(p.village, q.village) : null;
    if (war) war.last = S.t;                                                 // (a blow between their people is harm done in it)
    const dk = how && how[0] !== 'raid' ? C.darkOf(p) : null, rb = C.badRec(p, q);      // (build 58: bad blood that is still bad blood)
    // (build 51: whoever held a grudge against the other as the blow fell, d.grudge = [their ids]: the grudge fed it)
    const gr = [p, q].filter((x) => (x.rel[(x === p ? q : p).id]?.a ?? 0) < C.BAD).map((x) => x.id);
    const d = { ...(how ? { set: [how[0], dk ? dk[0] : '', dk ? dk[1] : 0, how[1] || ''] } : {}), ...(rb ? { bad: rb } : {}), ...(gr.length ? { grudge: gr } : {}), ...(war ? { war: war.id } : {}) };
    const e = emit('brawl', `${p.name} and ${q.name} came to blows.`, { who: [p.id, q.id], v: p.village, x: p.x, z: p.z, because: [ev, shared?.id, p.th.find((t) => t[1] < -0.1 && t[3])?.[3]], w: 2, place: p.village !== q.village ? 'Quarrel Stone' : null, ...(how || rb || war || gr.length ? { d } : {}) });
    for (const f of brawlRecs) f(p, q, e);                                    // (tests listen: the line as it is written)
    C.wound(p, between(S, 0.1, 0.45), 'in a fight', e); C.wound(q, between(S, 0.1, 0.45), 'in a fight', e); like(p, q, -0.3, ['blows', e]); like(q, p, -0.35, ['blows', e]);
    p.blows = [q.id, S.t]; q.blows = [p.id, S.t];                         // (who they last came to blows with, and when: see sore in sim.js)
    if (!p.gone && !q.gone && !war) { sides(p, q, e); sides(q, p, e); sorryDue(p, q, e); }
    if (p.court && p.court === q.court) C.courtBlows(p, q, e);              // (two walking out together who come to blows: build 34)
    if (p.village !== q.village) { const v = village(p.village), u = village(q.village); rel(v, u, -0.25); rel(u, v, -0.25); feudCheck(v, u, e); }
    return e;
  }
  Object.assign(C, { brawl: (p, q, ev, how) => brawl(p, q, ev, how), feudCheck, rel });

  // --- grudges (build 51): sides taken, a word of sorry owed, ill spoken at the fire ------------------------------------
  // (tests listen: C.grudgeActs, each act as it is done, (kind, o); nothing is drawn for them)
  const grudgeActs = C.grudgeActs = [];
  const act50 = (kind, o) => { for (const f of grudgeActs) f(kind, o); };
  C.act50 = act50;
  // After a fight, p's own who saw it (husband or wife, kin, or a close friend, regard over 0.6; grown, awake, out of doors
  // and within sight of it, 30 m, 15 in the dark), and are not as close to q, take p's side: each thinks a little worse of q (0.05), and the reason
  // is kept ('side', the fight, p). Four at most, the nearest first.
  function sides(p, q, e) {
    const o = [], far = C.sun().dark ? 225 : 900, me = C.pos(p);      // (as far as one sees another plainly: 30 m, 15 in the dark)
    for (const x of S.people) {
      if (x === p || x === q || x.gone || x.asleep || x.in || x.io || x.age < ADULT) continue;
      const mine = x.spouse === p.id || C.kin(x, p) || (x.rel[p.id]?.a ?? 0) > 0.6; if (!mine) continue;
      if (x.spouse === q.id || C.kin(x, q) || (x.rel[q.id]?.a ?? 0) > 0.6) continue;      // (torn between them: no side taken)
      const at = C.pos(x), d = (at[0] - me[0]) ** 2 + (at[1] - me[1]) ** 2; if (d < far) o.push([d, x]);
    }
    o.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id);
    for (const [, x] of o.slice(0, 4)) { like(x, q, -0.05, ['side', e, p.id]); note(x, `Saw ${p.name} and ${q.name} come to blows. I am on ${p.name}'s side.`); act50('side', { x, p, q, e }); }
  }
  // The gentler of the two (the warmer, warm-hearted enough, over 0.5) owes the other a word of sorry: for four days it is
  // one of their choices when the other is in sight and at their ease (sim.js leisure, FX.sorry). p.sorry = [whom, hour, line].
  function sorryDue(p, q, e) {
    const [x, y] = p.g.warm >= q.g.warm ? [p, q] : [q, p]; if (x.g.warm <= 0.5 || x.village !== y.village || x.age < ADULT || y.age < ADULT) return;
    x.sorry = [y.id, S.t, e];
  }
  // Speaking ill at the fire: of two at the fire who got on, the one who holds the worse grudge (regard under -0.45) against
  // somebody not there in the talk may speak ill of them to the other (the less honest and the less warm, the likelier; not twice in two days).
  // The listener thinks a little worse of them (not if kin or fond of them, over 0.5). If the one spoken of is close by
  // (within 6 m, awake, out of doors), they hear it: each thinks worse of the other (0.1 and 0.05). Seen: the one who hears
  // it is shown cross.
  C.badMouth = (p, q) => {
    let x = null, y = null, worst = -0.45;
    for (const [s, l] of [[p, q], [q, p]]) for (const id in s.rel) { const a = s.rel[id].a; if (a < worst && +id !== l.id) { const o = C.living(+id); if (o && o.age >= ADULT) { worst = a; x = [s, l]; y = o; } } }
    if (!x || S.t - (x[0].bm ?? -1e9) < 48 || !chance(S, 0.03 * (1.3 - x[0].g.honest) * (1.2 - x[0].g.warm))) return;
    const [s, l] = x, him = y.sex === 'f' ? 'her' : 'him'; s.bm = S.t;
    if (!C.kin(l, y) && l.spouse !== y.id && (l.rel[y.id]?.a ?? 0) <= 0.5) like(l, y, -0.04, ['badmouth', 0, s.id]);
    const a = C.pos(y), b = C.pos(s), heard = !y.asleep && !y.in && !y.io && (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 < 36;
    if (heard) {
      like(y, s, -0.1, ['heard', 0, l.id]); like(s, y, -0.05, ['caught', 0, l.id]); C.flash.push({ p: y.id, icon: 'cross' });
      note(y, `Heard ${s.name} speak ill of me to ${l.name}.`); note(s, `${y.name} heard me speak ill of ${him} to ${l.name}.`);
    } else note(s, `Spoke ill of ${y.name} to ${l.name}.`);
    note(l, `${s.name} spoke ill of ${y.name} to me.`);
    act50('badmouth', { s, l, y, heard });
  };

  // --- war (build 33): a run of raids between two villages, in the world's own terms ------------------------------------
  // A second raid between the same two villages, by either on the other, within thirty days of the first is a war. S.wars
  // keeps each: { id, a (the village that raided first), b, t (the hour it began), ev (the line that says so), cause (the
  // first raid's line: it hangs on the hunger that drove it), raids ([by a, by b], each raid counted once), last (the hour
  // of the last harm done: a raid, or a blow between their people), seen ([a, b]: the hour one of each side was last seen raiding the
  // other's store: nobody of theirs goes back to it that night, see C.warned), t1 (the hour it ended; 0 while it lasts),
  // end, endEv }.
  // Every raid while it lasts, and every blow between their people, is written as part of it (d.war on its line). It ends
  // for a stated reason, with a line that says it (end):
  //   peace  they made their peace: food carried to the other's store as an offer of peace and taken (FX.peace, work.js),
  //          or their regard for each other risen over nought for a reason on record (a wedding between them: feudCheck)
  //   gone   nobody is left in one of them
  //   weak   one of them has fewer than three grown people left
  //   quiet  120 days have gone by without a raid or a blow between them, and the grudge is let go (their regard for each
  //          other is raised to no worse than -0.2, below which nobody raids, and the feud between them is over)
  // (gone, weak and quiet are read at the morning round: warsDaily.) While it lasts a village raided in it keeps watch over
  // its store by night (postJobs, work.js), and a raid there is seen. Nothing here draws on the dice.
  const WAR_RUN = 30 * DAY, WAR_PEACE = 30 * DAY, WAR_QUIET = 120, WAR_WEAK = 3, WAR_LET = -0.2;
  const wars = () => S.wars || (S.wars = []);
  function warOf(a, b) { const W = S.wars; if (!W) return null; for (let i = W.length - 1; i >= 0; i--) { const w = W[i]; if (!w.t1 && ((w.a === a && w.b === b) || (w.a === b && w.b === a))) return w; } return null; }
  // the village a raid was made from: its line says (d.from, build 33), or the hunger it hangs on does
  const raidFrom = (e) => (e.d && e.d.from != null ? e.d.from : (C.eventById(e.because[0])?.v ?? 0));
  // (a raid made by a village going hungry: its line hangs on that village's hunger, and the hunger was still on)
  const hungry = (e, vid) => { const f = e.because.length ? C.eventById(e.because[0]) : null; return !!f && f.type === 'famine' && f.v === vid; };
  const pairOf = (w) => `${village(w.a)?.name ?? 'a village'} and ${village(w.b)?.name ?? 'a village'}`;
  function endWar(w, end, id) { w.t1 = S.t; w.end = end; w.endEv = id; }
  // A raid made (FX.raid, work.js), its line written: part of the war between the two, or the second within thirty days,
  // which begins one.
  C.warRaid = (v, u, id) => {
    const e = C.eventById(id); if (!e) return null;
    let w = warOf(v.id, u.id);
    if (!w) {
      let prev = null;
      for (let i = S.events.length - 1; i >= 0; i--) { const x = S.events[i]; if (S.t - x.t > WAR_RUN) break; if (x.type === 'raid' && x.id !== id && !(x.d && x.d.war) && ((x.v === u.id && raidFrom(x) === v.id) || (x.v === v.id && raidFrom(x) === u.id))) { prev = x; break; } }
      if (!prev) return null;
      const a = raidFrom(prev) === v.id ? v : u, b = a === v ? u : v, A = a.name, B = b.name;
      w = { id: S.next++, a: a.id, b: b.id, t: S.t, ev: 0, cause: prev.id, raids: [0, 0], last: S.t, seen: [0, 0], t1: 0, end: '', endEv: 0 };
      wars().push(w); prev.d = { ...(prev.d || {}), war: w.id }; w.raids[0]++;
      const same = a === v, h = S.t - prev.t, days = calendar().day - calendar(prev.t).day;
      const when = h < 12 ? 'in one night' : days === 1 ? 'on two nights running' : `in ${days} days`;
      const text = same
        ? `${A} and ${B} are at war: ${A}'s people${hungry(prev, a.id) && hungry(e, a.id) ? ', going hungry,' : ''} have taken food from ${B}'s store by night twice ${when}.`
        : `${A} and ${B} are at war: ${A}'s people${hungry(prev, a.id) ? ', going hungry,' : ''} took food from ${B}'s store by night, and ${B}'s people${hungry(e, b.id) ? ', going hungry themselves,' : ''} have now done the same to ${A}.`;
      const key = `feud${Math.min(a.id, b.id)}_${Math.max(a.id, b.id)}`;
      w.ev = emit('war', text, { v: a.id, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, because: [prev.id, id, S.firsts ? S.firsts[key] : 0], w: 4, d: { war: w.id, b: b.id } });
    }
    e.d = { ...(e.d || {}), war: w.id }; w.raids[w.a === v.id ? 0 : 1]++; w.last = S.t;
    return w;
  };
  // The open war a village is in where the other side has raided it (the latest begun), or null: it keeps watch.
  C.foeOf = (v) => { const W = S.wars; if (!W) return null; for (let i = W.length - 1; i >= 0; i--) { const w = W[i]; if (w.t1) continue; if (w.a === v.id && w.raids[1] > 0) return village(w.b); if (w.b === v.id && w.raids[0] > 0) return village(w.a); } return null; };
  // An offer of peace taken (FX.peace): food carried by p of v to u's store while they were at war.
  C.peaceTaken = (p, v, u, w) => {
    rel(v, u, Math.max(0, 0.1 - (v.rel[u.id] ?? 0))); rel(u, v, Math.max(0, 0.1 - (u.rel[v.id] ?? 0)));
    const key = `feud${Math.min(v.id, u.id)}_${Math.max(v.id, u.id)}`; if (!S.firsts) S.firsts = {};
    const e = emit('peace', `${nm(p)} of ${v.name} carried food to ${u.name}'s store as an offer of peace, and ${u.name} took it: the war between them is over.`, { who: [p.id], v: u.id, x: u.sx, z: u.sz, because: [w.ev, S.firsts[key]], w: 4, d: { war: w.id, end: 'peace' } });
    S.firsts[key] = 0; endWar(w, 'peace', e); return e;
  };
  C.warOf = (a, b) => warOf(a, b);
  // (an offer of peace from v to u can be carried now: they are at war, and no raid or blow between them for thirty days)
  C.peaceOpen = (v, uid) => { const w = warOf(v.id, uid); return !!w && S.t - w.last >= WAR_PEACE; };
  // (one of v's people was seen at u's store tonight, in a war between them: the store is watched, and nobody of v goes back
  // to it before the next night)
  C.warned = (v, u) => { const w = warOf(v.id, u.id), k = w ? (w.a === v.id ? 0 : 1) : 0; return !!w && w.seen[k] > 0 && S.t - w.seen[k] < 12; };
  // The morning round: a war ends where one side is gone or too weak, or where the harm has stopped long enough.
  C.warsDaily = () => {
    const W = S.wars; if (!W) return;
    for (const w of W) {
      if (w.t1) continue;
      const a = village(w.a), b = village(w.b), both = `between ${pairOf(w)}`;
      const gone = !a || a.pop < 1 ? a : !b || b.pop < 1 ? b : null;
      if (gone || !a || !b) { endWar(w, 'gone', emit('warend', `The war ${both} is over: nobody is left in ${gone ? gone.name : 'one of them'}.`, { v: gone ? gone.id : w.a, because: [w.ev], w: 3, d: { war: w.id, end: 'gone' } })); continue; }
      const na = C.adults(a).length, nb = C.adults(b).length, weak = na < WAR_WEAK ? a : nb < WAR_WEAK ? b : null;
      if (weak) { const n = weak === a ? na : nb; endWar(w, 'weak', emit('warend', `The war ${both} is over: ${weak.name} has ${n === 0 ? 'no grown people' : n === 1 ? 'only one grown person' : 'only two grown people'} left, too few to raid or to keep watch.`, { v: weak.id, because: [w.ev], w: 3, d: { war: w.id, end: 'weak' } })); continue; }
      const quiet = Math.floor((S.t - w.last) / DAY);
      if (quiet >= WAR_QUIET) {
        if ((a.rel[b.id] ?? 0) < WAR_LET) a.rel[b.id] = WAR_LET; if ((b.rel[a.id] ?? 0) < WAR_LET) b.rel[a.id] = WAR_LET;
        const key = `feud${Math.min(a.id, b.id)}_${Math.max(a.id, b.id)}`; if (S.firsts && S.firsts[key]) S.firsts[key] = 0;
        endWar(w, 'quiet', emit('warend', `The war ${both} is over: ${quiet} days have gone by without a raid or a blow between them, and the grudge is let go.`, { v: w.a, because: [w.ev], w: 3, d: { war: w.id, end: 'quiet', days: quiet } }));
      }
    }
  };
  C.betroth = (p, q) => {
    const v = village(p.village); if (v.gather) return;
    p.betrothed = q.id; q.betrothed = p.id; const h = S.t % DAY, at = Math.floor(S.t / DAY) * DAY + (h < 12 ? 17 : 41);
    v.gather = { kind: 'wedding', a: p.id, b: q.id, at, until: at + 4, ev: 0, say: `Celebrating the wedding of ${p.name} and ${q.name}.` };
    note(p, `${q.name} and I are to be wed.`); note(q, `${p.name} and I are to be wed.`);
  };
  function marry(v) {
    const g = v.gather, p = C.living(g.a), q = C.living(g.b); if (!p || !q) return;
    p.spouse = q.id; q.spouse = p.id; p.betrothed = q.betrothed = 0; like(p, q, 0.3, null, WED); like(q, p, 0.3, null, WED); think(p, 'wed', 0.25, 40 * DAY); think(q, 'wed', 0.25, 40 * DAY);
    const cross = p.village !== q.village;
    if (cross) { const u = village(q.village), mover = rehouse(v) <= rehouse(u) ? q : p, to = village(mover === q ? p.village : q.village), from = village(mover.village); mover.village = to.id; mover.home = 0; mover.joined = S.t; from.pop = C.members(from).length; to.pop = C.members(to).length; rel(v, u, 0.25); rel(u, v, 0.25); feudCheck(v, u); }
    const hp = C.home(p), hq = C.home(q); if (hp && dwellers(hp) < BUILD[hp.kind].cap) q.home = hp.id; else if (hq && dwellers(hq) < BUILD[hq.kind].cap) p.home = hq.id;
    q.hh = p.hh = p.hh || p.id; gripe(p, 'roof', 0.6); gripe(q, 'roof', 0.6);                 // a new household wants its own roof
    const first = !v.firsts.wedding, ct = courtFor(p, q);
    const e = emit('wedding', `${nm(p)} and ${nm(q)} were wed${cross ? `, joining ${village(p.village).name} and ${q.family}'s people` : ''}${first ? `: the first wedding at the fire of ${v.name}` : ''}.`, { who: [p.id, q.id], v: v.id, x: v.x, z: v.z, w: cross || first ? 3 : 2, tale: first ? { kind: 'wedding', tone: 'glory', hero: p.id, x: q.name, y: v.name } : null, ...(ct ? { because: [ct.ev], d: { court: ct.id } } : {}) });
    if (ct) courtOver(ct, 'wed', e);
    v.firsts.wedding = v.firsts.wedding || e;
    if (v.customs.some((c) => c.b === 'love-soil')) for (const b of built(v, 'field')) b.health = Math.min(1.3, b.health + 0.05);
    return e;
  }
  C.marry = marry;

  // --- courtship (build 34): two come to like each other for reasons on record, walk out together, and wed after it ------
  // Until build 33 two unattached grown people who were fond of each other were promised the moment their fourteenth fond
  // talk came, and wed that evening. Now a courtship comes first, kept on record (S.courts):
  //   { id, a, b, t (begun), ev (its line), why ({ w, f, t, ka, kb, n }: what they came to like each other over, counted
  //     talk by talk as each was had: fond talks working side by side, sitting at the fire, over a tale; ka, kb how often
  //     b saw to a, a to b, ill or hurt; n the fond talks in all), walks, last (the hour of the last walk, or the
  //     beginning), t1, end, endEv }
  // Fond talks between two who could wed (courtable) are counted on each one's regard for the other (rel.c, and rel.cw:
  // [work, fire, tale, kind: how often the other saw to me]); at the seventh, both fond enough, the courtship begins, its
  // line saying what they came to like each other over. They walk out together (sim.js, leisure: one goes over to the
  // other, and the two walk down to the water side by side, or to the fire after dark, and sit together a while); after
  // the second walk, a week or more on and fonder still, they are promised (C.betroth), and wed at the evening's gathering
  // (marry: the wedding line hangs on the courtship's). A courtship ends for a stated reason, with a line that says it:
  //   wed      the wedding
  //   blows    they came to blows (brawl)
  //   cooled   one has cooled toward the other (regard under 0.15), read at the morning round
  //   cold     forty days without a walk, read at the morning round
  //   dead / left / moved   one of them died, left the valley, or went to live in another village
  // Nothing here draws on the dice.
  const COURT_TALKS = 7, COURT_WALKS = 2, COURT_DAYS = 7, COURT_COLD = 40, COURT_COOL = 0.15;
  const courts = () => S.courts || (S.courts = []);
  // the open courtship of p (null: none)
  const courtOf = (p) => { const K = S.courts; if (!p || !p.court || !K) return null; for (let i = K.length - 1; i >= 0; i--) { const c = K[i]; if (c.id === p.court) return c.t1 ? null : c; } return null; };
  function courtFor(p, q) { const c = courtOf(p); return c && ((c.a === p.id && c.b === q.id) || (c.b === p.id && c.a === q.id)) ? c : null; }
  // two who could court: grown, unwed and unpromised, not courting anyone, man and woman, under sixteen years apart, not
  // kin, and neither widowed within nine months
  const courtable = (p, q) => p.age >= ADULT && q.age >= ADULT && !p.spouse && !q.spouse && !p.betrothed && !q.betrothed && !courtOf(p) && !courtOf(q) && p.sex !== q.sex && Math.abs(p.age - q.age) < 16 && !C.kin(p, q)
    && S.t - (p.widowed || -1e9) > YEAR * 0.75 && S.t - (q.widowed || -1e9) > YEAR * 0.75;
  const CW = { w: 0, f: 1, t: 2, k: 3 };
  // a fond talk between two who could court, where it was had (k: 'w' working side by side, 'f' sitting at the fire, 't'
  // over a tale, '' anywhere else); or (k 'k') q seeing to p, ill or hurt. Counted on both regards, as it happens.
  C.courtNote = (p, q, k) => {
    const a = p.rel[q.id], b = q.rel[p.id];
    if (k === 'k') { if (a) (a.cw || (a.cw = [0, 0, 0, 0]))[3]++; return; }
    if (!a || !b) return;
    if (k && CW[k] != null) { (a.cw || (a.cw = [0, 0, 0, 0]))[CW[k]]++; (b.cw || (b.cw = [0, 0, 0, 0]))[CW[k]]++; }
  };
  C.courtable = courtable;
  // What they came to like each other over, in words, from the counts: the commonest place their fond talks were had (and
  // the next, if it was had twice or more), and whoever saw to the other, ill or hurt. (w: the counts, as kept on the record.)
  const PLACE = ['working side by side', 'sitting at the fire', 'over a tale told at the fire'];
  function courtWhy(w, A, B, we = false) {
    const c = [w.w, w.f, w.t], order = [0, 1, 2].filter((i) => c[i] > 0).sort((x, y) => c[y] - c[x] || x - y), how = order.slice(0, order.length > 1 && c[order[1]] >= 2 ? 2 : 1).map((i) => PLACE[i]);
    const kind = [w.kb > 0 ? [A, B] : null, w.ka > 0 ? [B, A] : null].filter(Boolean).map(([x, y]) => `${x.name} saw to ${y.name} when ${y.sex === 'f' ? 'she' : 'he'} was ill or hurt`);
    const like = how.length ? `came to like each other ${how.join(' and ')}` : 'came to like each other talking together';
    return `${we ? `we ${like}` : `they ${like}`}${kind.length ? `, and ${kind.join(', and ')}` : ''}`;
  }
  C.courtWhy = courtWhy;
  // the seventh fond talk: the courtship begins, if both are fond enough (a: p's regard for q, b: q's for p)
  C.courtBegin = (p, q) => {
    const a = p.rel[q.id], b = q.rel[p.id], cw = a.cw || [0, 0, 0, 0], ck = b.cw || [0, 0, 0, 0];
    const why = { w: cw[0], f: cw[1], t: cw[2], ka: cw[3], kb: ck[3], n: a.c || 0 };
    const c = { id: S.next++, a: p.id, b: q.id, t: S.t, ev: 0, why, walks: 0, last: S.t, t1: 0, end: '', endEv: 0 };
    courts().push(c); p.court = q.court = c.id;
    c.ev = emit('court', `${nm(p)} and ${nm(q)} have begun walking out together: ${courtWhy(why, p, q)}.`, { who: [p.id, q.id], v: p.village, x: p.x, z: p.z, w: 2, d: { court: c.id } });
    note(p, `${q.name} and I are walking out together.`); note(q, `${p.name} and I are walking out together.`);
    C.flash.push({ p: p.id, icon: 'heart' }, { p: q.id, icon: 'heart' });
    return c;
  };
  function courtOver(c, end, id) {
    c.t1 = S.t; c.end = end; c.endEv = id;
    for (const x of [C.living(c.a), C.living(c.b)]) if (x && x.court === c.id) x.court = 0;
    if (end !== 'wed') { const p = C.anyone(c.a), q = C.anyone(c.b); if (p && p.rel && p.rel[c.b]) p.rel[c.b].c = 0; if (q && q.rel && q.rel[c.a]) q.rel[c.a].c = 0; }      // (fond talks are counted afresh)
  }
  const pairName = (c) => `${nm(C.anyone(c.a))} and ${nm(C.anyone(c.b))}`;
  const endLine = (c, end, why, o = {}) => { const id = emit('courtend', `${pairName(c)} are no longer walking out together: ${why}.`, { who: [c.a, c.b], v: o.v ?? C.anyone(c.a)?.village ?? null, because: [c.ev, ...(o.because || [])], w: 2, d: { court: c.id, end } }); courtOver(c, end, id); return id; };
  // a walk out together, sat out to its end (FX.walked, sim.js): counted, and both fonder; after enough of them, promised
  C.courtWalk = (p, q) => {
    const c = courtFor(p, q); if (!c) return null;
    c.walks++; c.last = S.t; like(p, q, 0.04, null, ['walk', c.ev || 0]); like(q, p, 0.04, null, ['walk', c.ev || 0]);
    think(p, 'court', 0.08, 4 * DAY, c.ev); think(q, 'court', 0.08, 4 * DAY, c.ev);
    const a = p.rel[q.id].a, b = q.rel[p.id].a;
    if (c.walks >= COURT_WALKS && S.t - c.t >= COURT_DAYS * DAY && a > 0.42 && b > 0.38 && !village(p.village)?.gather) C.betroth(p, q);
    return c;
  };
  C.courtOf = courtOf;
  // two who were walking out came to blows (brawl): that is the end of it
  C.courtBlows = (p, q, ev) => { const c = courtFor(p, q); if (c) endLine(c, 'blows', 'they came to blows', { v: p.village, because: [ev] }); };
  // The morning round: a courtship ends where one of them has died, left the valley or gone to live in another village,
  // where one has cooled toward the other, or where forty days have gone by without a walk.
  C.courtsDaily = () => {
    const K = S.courts; if (!K) return;
    for (const c of K) {
      if (c.t1) continue;
      const p = C.living(c.a), q = C.living(c.b);
      if (!p || !q) { const x = p ? C.anyone(c.b) : C.anyone(c.a), left = !!x && (x.cause === 'left' || x.cause === 'rim'); endLine(c, left ? 'left' : 'dead', `${x ? x.name : 'one of them'} ${left ? 'has left the valley' : 'has died'}`, { v: (p || q)?.village }); continue; }
      // (gone to live elsewhere since it began: one who lived apart from the first is no reason to end it; forty days
      // without a walk ends that one, if anything does)
      if (p.village !== q.village && !p.betrothed && Math.max(p.joined || 0, q.joined || 0) > c.t) { const [m, u] = (p.joined || 0) > (q.joined || 0) ? [p, village(p.village)] : [q, village(q.village)]; endLine(c, 'moved', `${m.name} has gone to live in ${u ? u.name : 'another village'}`, { v: m.village }); continue; }
      const a = p.rel[q.id]?.a ?? 0, b = q.rel[p.id]?.a ?? 0;
      if ((a < COURT_COOL || b < COURT_COOL) && !p.betrothed) { const x = a < b ? p : q, y = x === p ? q : p; endLine(c, 'cooled', `${x.name} has cooled toward ${y.name}`, { v: x.village }); continue; }
      const days = Math.floor((S.t - c.last) / DAY);
      if (days >= COURT_COLD && !p.betrothed) endLine(c, 'cold', `${days} days have gone by without their walking out`, { v: p.village });
    }
  };
  const LOW = ['low'];
  C.breakdown = (p, v) => {
    p.low = (p.low || 0) + 1; const because = p.th.filter((t) => t[1] < -0.08 && t[3]).map((t) => t[3]);
    const foe = best(S.people.filter((q) => q.id !== p.id && (p.rel[q.id]?.a ?? 0) < -0.3 && dist(q.x, q.z, p.x, p.z) < 12 && q.age >= ADULT), (q) => -(p.rel[q.id].a));
    if (foe && p.g.nerve > 0.5) return brawl(p, foe, 0, LOW);
    const other = best(S.villages.filter((u) => u.id !== v.id && u.pop > 2 && (v.rel[u.id] ?? 0) > -0.3), (u) => -dist(u.x, u.z, v.x, v.z));
    if (p.low >= 4 && !p.spouse && !p.kids.some(C.living) && p.id !== v.head) {
      // (build 43: their reason goes with them, as every leaving's does: d.go)
      const n = p.low, why = `I have been sick at heart in ${v.name} ${timesW(n)} over, and have no husband, wife or child to keep me`, go = [[p.id, why]]; p.low = 0;
      if (other) { emit('leaving', `${nm(p)} could bear ${v.name} no longer and left for ${other.name}.`, { who: [p.id], v: v.id, because, w: 2, d: { go, low: n, to: other.id } }); p.home = 0; p.village = other.id; p.joined = S.t; v.pop = C.members(v).length; other.pop = C.members(other).length; pw = [['go and live elsewhere', 0, why]]; return planW(p, 'settle', [['go', other.sx, other.sz], ['fx', 'join', other.id]], `Leaving ${v.name} for ${other.name}: ${why}.`); }
      // (walked out by the road to the edge of the land, alone, and gone: C.awayPlan, as a household the lightning drove off)
      const road = C.roadEnd(v), out = road || [v.x + 0.5, v.z + 0.5];
      p.away = emit('leaving', `${nm(p)} walked out of ${v.name} by the road one morning and did not come back.`, { who: [p.id], v: v.id, x: out[0], z: out[1], because, w: 2, d: { go, low: n } });
      C.awayPlan(p, v); C.sky('road', out[0], out[1]); return;
    }
    emit('sulk', `${p.name} walked off alone, sick at heart.`, { who: [p.id], v: v.id, because, w: 1 });
    plan(p, 'sulk', [['go', v.x + between(S, -14, 14), v.z + between(S, -14, 14)], ['do', between(S, 3600, 9000), 'sit'], ['fx', 'sulk']], 'I need to be away from everyone.');
  };
  C.inspired = (p, v) => {
    const stone = built(v, 'monument')[0];
    if (stone && (p.skill.craft > 3 || p.skill.lore > 3) && S.t - (v.lastCarve || -1e9) > YEAR) { const tale = C.carve(p, v); if (tale) { v.lastCarve = S.t; p.renown += 2; if (!p.epithet) p.epithet = 'the Carver'; emit('carving', `${p.name} cut ${C.title(tale)} into the standing stone at ${v.name}, as ${p.name} tells it: “${C.taleText(tale, tale.stone[v.id], true)}” In ${v.name} it will not change in the telling now.`, { who: [p.id], v: v.id, x: stone.x, z: stone.z, because: [tale.ev], w: 3, d: { tale: tale.id } }); plan(p, 'carve', [['go', stone.x + 0.5, stone.z + 1.4], ['face', stone.x + 0.5, stone.z + 0.5], ['do', 5400, 'carve']], 'Cutting the tale into the stone, so it cannot change.'); return; } }
    const top = best(Object.keys(p.skill), (k) => p.skill[k]); p.skill[top] = Math.min(10, p.skill[top] + 0.5); think(p, 'bright', 0.08, 6 * DAY); note(p, 'Everything comes easily today.');
  };
  C.afterDeath = (v, p, e) => {
    for (const id of p.kids) { const k = C.living(id); if (!k || k.age >= ADULT || C.living(k.mother) || C.living(k.father)) continue; const g = best(C.adults(v).filter((q) => q.id !== p.id && !q.gone), (q) => (C.kin(q, k) ? 1 : 0) + (q.rel[k.id]?.a ?? 0) + (q.rel[p.id]?.a ?? 0) + q.g.warm * 0.5); if (g) { k.guardian = g.id; k.home = g.home; k.hh = g.hh || g.id; emit('adoption', `${g.name} took in the orphan ${k.name}.`, { who: [g.id, k.id], v: v.id, because: [e], w: 2 }); } }
    if (v.head === p.id && v.pop > 0) { const h = best(C.adults(v).filter((q) => !q.gone), (q) => q.renown + q.age * 0.04 + q.g.wit); if (h) { v.head = h.id; C.touch(h); emit('head', `${v.name} now looks to ${nm(h)}.`, { who: [h.id], v: v.id, because: [e], w: 2 }); } }
    for (const b of S.buildings) if (b.owner === p.id) { const heir = C.living(p.spouse) || best(household(p).filter((q) => q !== p && q.age >= ADULT), (q) => q.age); b.owner = heir ? heir.id : 0; }
    if (v.pop === 0) emit('abandoned', `The last fire of ${v.name} went out.`, { v: v.id, x: v.x, z: v.z, because: [e], w: 5 });
    C.sweep = true;
  };

  // --- the village, once a day: what has changed that people will notice ---------------
  // --- streets -----------------------------------------------------------------------
  // A path that is walked bare and goes on being walked is worth laying: with gravel, once the village has built a
  // storehouse on stone footings and a well or an oven besides, and so knows the work; with cobbles, once it has a smithy's tools to dress them. Roads grow out
  // from the fire in one piece, gravel everywhere before cobbles anywhere. And once people have houses to walk home
  // to, lights are set beside the busiest paths: torches at first, iron lanterns when there is a smith to make them.
  const roadCraft = (v) => (v.has.smithy && v.stock.tools >= 1 ? 2 : (v.has.store && (v.has.well || v.has.oven)) || v.has.smithy ? 1 : 0);
  // How hard feet have worn a tile where no stone lies yet (stone is bare whether anyone walks on it or not).
  const footworn = (i) => { const M = TRAIL * BW, row = ((i / BW) | 0) * TRAIL * M + (i % BW) * TRAIL; let m = 0; for (let b = 0; b < TRAIL; b++) for (let a = 0, j = row + b * M; a < TRAIL; a++, j++) if (!L.paved[j] && L.trail[j] > m) m = L.trail[j]; return m; };
  // Stone for roads is stone not kept for walls: none is laid unless plenty is still in the ground within reach.
  const rockLeft = (v) => S.nodes.reduce((n, o) => n + (o.type === 'rock' && Math.abs(o.x - v.x) < 62 && Math.abs(o.z - v.z) < 62 ? o.n : 0), 0);
  C.rockLeft = rockLeft;
  // The ways that matter to a village: from its fire to each of its doors, and towards the next village. Stone is
  // laid only along these, so a road is a ribbon between places and the worn ground about the fire stays a green.
  // (Kept with the village and thought out again every few days, or when something new is finished.)
  function waysOf(v) {
    const done = S.buildings.filter((b) => b.v === v.id && b.prog >= 1 && BUILD[b.kind].block && b.kind !== 'hearth');
    if (v.ways && v.waysN === done.length && S.t - v.waysAt < 5 * DAY) return v.ways;
    const set = new Set(), fx = v.x + 0.5, fz = v.z + 0.5;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (T.inside(v.x + a, v.z + b)) set.add(IX(v.x + a, (v.z + b)));
    const to = (bx, bz) => {
      const pts = T.path(fx, fz, bx, bz); let px = fx, pz = fz;
      for (let k = 0; k < pts.length; k += 2) {
        const d = dist(px, pz, pts[k], pts[k + 1]), n = Math.max(1, Math.ceil(d * 3));
        for (let q = 1; q <= n; q++) { const x = px + (pts[k] - px) * q / n, z = pz + (pts[k + 1] - pz) * q / n; if (T.inside(x, z) && dist(x, z, fx, fz) <= 30) set.add(T.idx(x, z)); }
        px = pts[k]; pz = pts[k + 1];
      }
    };
    for (const b of done) to(b.x + b.w / 2, b.z + b.d + 0.5);
    for (const u of S.villages) if (u !== v && u.pop > 0) to(u.x + 0.5, u.z + 1.5);
    v.ways = [...set]; v.waysN = done.length; v.waysAt = S.t; return v.ways;
  }
  function streets(v) {
    v.pave = null; v.lampAt = null; if (v.pop < 4) return;
    const craft = roadCraft(v), R = 30;
    const day = Math.floor(S.t / DAY); if (v.laid?.[0] !== day) v.laid = [day, 0];
    if (craft && rockLeft(v) > 120 && v.laid[1] < 1 + Math.floor(v.pop / 10)) {       // an hour or two a day is what can be spared for it
      let top = null, bs = -1e9; const posts = new Set(S.lamps.map((l) => IX(Math.floor(l.x), Math.floor(l.z))));   // no stone where a post stands
      for (const i of waysOf(v)) {
        const x = T.xOf(i), z = T.zOf(i), dx = x - v.x, dz = z - v.z, r = L.road[i];
        if (L.kind[i] !== GRASS || L.occ[i] > 0 || r >= craft || posts.has(i) || (!r && (L.wear[i] < 200 || footworn(i) < 200))) continue;
        let joined = Math.abs(dx) <= 2 && Math.abs(dz) <= 2; for (let b = -1; b <= 1 && !joined; b++) for (let a = -1; a <= 1; a++) if (T.inside(x + a, z + b) && L.road[IX(x + a, (z + b))] > r) { joined = true; break; }
        const s = -Math.hypot(dx, dz) + (joined ? 14 : 0) - r * 100; if (s > bs) { bs = s; top = { x, z, level: r + 1 }; }
      }
      v.pave = top;
    }
    if (!(v.has.hut >= 2) || !v.firsts.road1 || S.t - (v.lampDay || 0) < 6 * DAY) return;
    const mine = S.lamps.filter((l) => l.v === v.id), kind = v.has.smithy ? 1 : 0, old = kind ? mine.find((l) => l.kind < kind) : null;
    if (old) { v.lampAt = { id: old.id, x: old.x, z: old.z, kind }; return; }
    if (mine.length >= Math.min(14, Math.floor(v.pop / 2))) return;
    const doors = S.buildings.filter((b) => b.v === v.id && b.prog >= 1 && BUILD[b.kind].block && b.kind !== 'hearth').map((b) => [b.x + b.w / 2, b.z + b.d + 0.5]);
    let top = null, bs = -1e9;
    for (let dz = -22; dz <= 22; dz++) for (let dx = -22; dx <= 22; dx++) {
      const x = v.x + dx, z = v.z + dz; if (!T.inside(x, z)) continue; const i = IX(x, z);
      if (L.kind[i] !== GRASS || L.occ[i] > 0 || !L.road[i] || Math.hypot(dx, dz) < 2.5) continue;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + a, nz = z + b; if (!T.inside(nx, nz)) continue; const j = IX(nx, nz);
        if (L.kind[j] !== GRASS || L.occ[j] !== 0 || L.road[j] || L.wear[j] > 60) continue;
        const lx = nx + 0.5 - a * 0.28, lz = nz + 0.5 - b * 0.28;
        if (S.lamps.some((l) => dist(l.x, l.z, lx, lz) < 6.5) || S.trees.some((t) => Math.abs(t.x - lx) < 0.8 && Math.abs(t.z - lz) < 0.8)) continue;
        let near = 30; for (const d of doors) near = Math.min(near, dist(d[0], d[1], lx, lz));
        const s = -near * 0.6 - Math.hypot(dx, dz) * 0.15 + (L.road[i] ? 2 : firmOf(L.wear[i])) + (b > 0 ? 0.3 : 0); if (s > bs) { bs = s; top = { x: lx, z: lz, kind, tile: j }; }
      }
    }
    v.lampAt = top;
  }
  // Stone goes down on one tile of path: on the worn line itself and a little to each side (a cobbled street is wider
  // than a gravelled path). What is laid stays bare and firm whether or not anyone walks it.
  function layRoad(v, x, z, level, p) {
    const M = TRAIL * BW, MH = TRAIL * BH, keepers = yardKeepers(), lay = (tx, tz) => {
      const i = IX(tx, tz), reach = level, src = [], gx = tx - BX0, gz = tz - BZ0;
      for (let b = 0; b < TRAIL; b++) for (let a = 0; a < TRAIL; a++) { const j = (gz * TRAIL + b) * M + gx * TRAIL + a; if (L.trail[j] >= 60 || L.paved[j]) src.push(j); }
      if (!src.length) for (let b = 1; b < 3; b++) for (let a = 1; a < 3; a++) src.push((gz * TRAIL + b) * M + gx * TRAIL + a);
      for (const j of src) { const cx = j % M, cz = (j / M) | 0; for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) {
        const qx = cx + a, qz = cz + b; if (qx < 0 || qz < 0 || qx >= M || qz >= MH || a * a + b * b > reach * reach + 1) continue;
        const t = ((qz / TRAIL) | 0) * BW + ((qx / TRAIL) | 0), o = L.occ[t]; if (L.kind[t] !== GRASS || (o !== 0 && !(o < -1 && keepers.has(-o)))) continue;
        const q = qz * M + qx; if (L.paved[q] < level) L.paved[q] = level; L.trail[q] = 250; C.stir(t); C.dirty.add(t);
      } }
      L.road[i] = level; L.wear[i] = 250; C.stir(i); C.dirty.add(i);
    };
    lay(x, z);
    T.flush(); const day = Math.floor(S.t / DAY); v.laid = [day, (v.laid?.[0] === day ? v.laid[1] : 0) + 1];
    const key = 'road' + level; if (!v.firsts[key]) v.firsts[key] = emit('road', level > 1 ? `${nm(p)} set the first cobbles in the road at ${v.name}: dressed stone, now that there is a smith.` : `${nm(p)} laid gravel on the path by the fire at ${v.name}: the first made road.`, { who: [p.id], v: v.id, x, z, w: 2 });
    streets(v);
  }
  // A light by the path: a torch on a post, or a lantern hung in place of one.
  function setLamp(v, at, p) {
    const was = at.id && S.lamps.find((l) => l.id === at.id);
    if (was) { was.kind = at.kind; was.lit = 0; }
    else { if (S.lamps.some((l) => dist(l.x, l.z, at.x, at.z) < 3)) return false; v.lampDay = S.t; S.lamps.push({ id: S.next++, v: v.id, x: at.x, z: at.z, kind: at.kind, lit: 0, by: p.id, t: S.t }); if (L.occ[at.tile] === 0) L.occ[at.tile] = -1; }
    C.treeRev++;
    const key = 'lamp' + at.kind; if (!v.firsts[key]) v.firsts[key] = emit('lamp', at.kind ? `${nm(p)} hung the first iron lantern by the road at ${v.name}.` : `${nm(p)} set a torch on a post beside the path at ${v.name}, so the way home could be found after dark.`, { who: [p.id], v: v.id, x: at.x, z: at.z, w: 2 });
    streets(v);
  }
  Object.assign(C, { streets, layRoad, setLamp });

  // How many trees stand about a village (within 46 tiles, and how many of them within 22), counted for every village in
  // one pass over the trees and kept for the rest of that moment: each village's count over every tree comes to the same,
  // the trees being the same for all of them unless one is felled or planted in between (then they are counted again).
  let woods = null;
  function woodsAbout(v) {
    const vs = S.villages;
    if (!woods || woods.ms !== S.ms || woods.trees !== S.trees || woods.n !== S.trees.length || woods.rev !== C.treeRev || woods.vs !== vs.length) {
      const near = new Int32Array(vs.length), all = new Int32Array(vs.length);
      for (const t of S.trees) if (!t.stump) for (let k = 0; k < vs.length; k++) { const u = vs[k], dx = Math.abs(t.x - u.x), dz = Math.abs(t.z - u.z); if (dx < 46 && dz < 46) { all[k]++; if (dx < 22 && dz < 22) near[k]++; } }
      woods = { ms: S.ms, trees: S.trees, n: S.trees.length, rev: C.treeRev, vs: vs.length, near, all };
    }
    const k = vs.indexOf(v); v.treesNear = woods.near[k]; v.woods = woods.all[k];
  }
  function townDaily(v) {
    v.pop = C.members(v).length; C.sitesDaily(v); if (!v.pop) return;
    C.worksDaily(v); C.mootDaily(v);                                                      // (build 65, the second land: the room gripe, the common work, its reserve: works.js)
    const st = v.stock, cal = calendar(), days = foodDays(v), se = cal.season, W = S.weather;
    woodsAbout(v);
    // conditions, each remembered as the event that began it
    if (days < 3 && S.t - v.founded > 3 * DAY && !v.cond.famine) v.cond.famine = emit('famine', `${v.name} is going hungry.`, { v: v.id, because: [v.cond.blight, v.cond.drought, se === 3 ? S.winterEv : 0, v.cond.crowd], w: 3 });
    else if (days > 10 && v.cond.famine) { emit('relief', `The hunger in ${v.name} has passed.`, { v: v.id, because: [v.cond.famine], w: 2 }); v.cond.famine = 0; }
    if (v.cond.famine && foodOf(v) < 1 && st.seed >= 1) { st.grain += st.seed; st.seed = 0; emit('seedcorn', `${v.name} ate its seed corn.`, { v: v.id, because: [v.cond.famine], w: 3 }); }
    if (v.cond.sick && !C.sickOpen(v)) delete v.cond.sick;                 // (while a catching sickness is going round: see sick.js)
    // who sleeps where, and how they feel about it this morning
    const homeless = rehouse(v), hs = homes(v), wet = W.rained || W.kind !== 'clear';
    const over = hs.reduce((n, h) => n + Math.max(0, dwellers(h) - BUILD[h.kind].cap), 0) + homeless;
    if (over > 0 && !v.cond.crowd) v.cond.crowd = emit('crowding', `${v.name} is short of roofs.`, { v: v.id, w: 1 }); else if (!over) v.cond.crowd = 0;
    const flock = S.animals.filter((a) => a.type === 'sheep' && a.v === v.id && !a.gone), farmers = C.adults(v).sort((a, b) => b.skill.farm - a.skill.farm || a.id - b.id).slice(0, Math.max(2, Math.ceil(v.pop / 5)));
    for (const p of C.adults(v)) {
      const h = C.home(p), sp = C.living(p.spouse);
      if (!h) gripe(p, hs.length ? 'roof' : 'tent', 0.3);
      else if (h.kind === 'tent') { gripe(p, 'roof', 0.05 + (wet ? 0.1 : 0) + (W.base < 3 ? 0.08 : 0)); if (wet) note(p, 'A wet night under canvas.'); }
      else if (dwellers(h) > BUILD[h.kind].cap) gripe(p, 'roof', 0.06);
      else if (sp && h.owner !== p.id && h.owner !== sp.id) gripe(p, 'roof', 0.04);
      if (sp && sp.village === v.id && sp.home !== p.home) gripe(p, 'roof', 0.1);
      if (flock.length && !v.has.pen && (p.skill.herd > 3 || p.work.herd > 2)) gripe(p, 'sheep', 0.08);
      if (v.spoiled > 2 && !v.has.store && p.seen && S.t - p.seen.t < 30) gripe(p, 'spoil', 0.07 + Math.min(0.1, v.spoiled / 200));
      if (p.coat <= 0 && W.base < 8) gripe(p, 'cold', 0.08);
    }
    C.roofDaily(v);
    if ((S.gen || 1) >= 2) { tentsDaily(v, wet); C.rationDaily(v); }
    if (cal.doy >= 330 || cal.doy <= 95) { const fields = S.buildings.filter((b) => b.v === v.id && b.kind === 'field').length; if (fields < fieldsWanted(v)) for (const p of farmers) { gripe(p, 'seed', 0.5); if (p.gripe.seed >= 1) note(p, `${fields} fields will not feed ${v.pop} of us. We need ${fieldsWanted(v)}.`); } }
    // feast days
    const fest = C.festivalToday(v);
    if (fest && !v.gather && days > 6) {
      // A feast outlives its reason: when nobody there carries the tale any more, the day is still kept.
      const at = cal.day * DAY + 17, ft = S.tales.find((t) => t.id === fest.tale), known = !!ft && !ft.lost && S.people.some((p) => !p.gone && p.village === v.id && p.lore[ft.id]);
      v.gather = { kind: 'festival', at, until: at + 4.5, tale: fest.tale, name: fest.name, say: `Keeping ${fest.name}.`, ev: emit('festival', known ? `${v.name} keeps ${fest.name} tonight.` : `${v.name} keeps ${fest.name} tonight, though nobody there can say any more what it is for.`, { v: v.id, because: [ft?.ev], w: 2 }) }; v.gather.guests = S.villages.filter((u) => u.id !== v.id && (u.rel[v.id] ?? 0) > 0.3 && u.pop > 3).map((u) => u.id);      // (asked; they set out in time to be there when it begins: see C.hourly)
    }
    if (W.dry >= 18 && C.believes(v, 'feast-rain') && !v.gather && days > 10 && S.droughtFeast !== S.cond?.drought) { const at = cal.day * DAY + 17; S.droughtFeast = S.cond?.drought; v.gather = { kind: 'feast', at, until: at + 4, say: 'Feasting to call the rain.', ev: emit('feast', `${v.name} feasts tonight to call the rain, as they believe they must.`, { v: v.id, because: [S.cond?.drought], w: 2 }) }; }
    // coats to those without, sheep in spring, and whether it is time for some to leave
    for (const p of C.members(v)) if (p.age >= WALKS && p.coat <= 0 && st.coats >= 1 && (se >= 2 || W.base < 8)) { st.coats--; p.coat = 1; p.lk++; C.touch(p); note(p, 'A new coat, and not before time.'); }
    if (cal.doy === 40) for (const a of flock) a.shorn = C.ageOf(a) < 0.8;                 // this year's lambs keep their wool
    // Hunger: one of the flock for the pot. A spare ram first, then the oldest; a ewe in lamb or with a lamb at her
    // heel last of all, and never a lamb of a few weeks, which would feed nobody.
    const meaty = v.cond.famine && days < 1 ? flock.filter((a) => C.ageOf(a) >= 0.3) : [];
    if (meaty.length) {
      const rams = meaty.filter((a) => a.sex === 'm' && C.ageOf(a) >= 1).length, nursing = new Set(flock.filter((a) => a.mum && C.ageOf(a) < 0.33).map((a) => a.mum));
      const a = best(meaty, (x) => (x.sex === 'm' && (rams > 1 || C.ageOf(x) < 1) ? 20 : 0) + (x.due ? -20 : 0) + (nursing.has(x.id) ? -12 : 0) + C.ageOf(x)), y = C.ageOf(a);
      a.gone = true; C.sweep = true; st.meat += y < 1 ? 15 : 40; emit('slaughter', `${v.name} killed ${y < 1 ? 'a lamb' : a.sex === 'm' ? 'a ram' : 'a ewe'} for the pot.`, { v: v.id, because: [v.cond.famine], w: 1 });
    }
    streets(v);
    if (S.gen >= 2) C.farDaily(v);                                       // (build 60: scouts sent out past the rim)
    // (build 73, the second land: weighed each week, not once in thirty days, so that a settlement pressed as the harvest
    // comes in does not wait a month to send somebody to look)
    if (S.gen >= 2 ? cal.day % 7 === v.id % 7 : cal.day % 30 === v.id % 30) found(v, over);
    thefts(v, days);
    for (const k in v.rel) v.rel[k] += (0.12 - v.rel[k]) * 0.0015;
    // Food does not keep for ever: slower in the cold, slower under a proper roof. Grain in the open goes to damp and mice.
    const cold = W.base < 4 ? 0.3 : 1, roof = v.has.store ? 0.5 : 1, lose = (k, r) => { const n = st[k] * r * roof; st[k] -= n; return n; };
    v.fishery = Math.min(1, (v.fishery ?? 1) + 0.06 * (1 - (v.fishery ?? 1)));   // the river fills again, slowly
    st.stew = st.stew < 1 ? 0 : st.stew * 0.35;                                  // yesterday's pot does not keep
    v.deadwood = Math.min(20, (v.deadwood ?? 8) + 0.012 * (v.woods || 0));         // windfall under the trees
    v.spoiled = lose('berries', 0.18) + lose('meat', 0.03 * cold) + lose('fish', 0.04 * cold) + lose('bread', 0.07) + lose('grain', v.has.store ? 0.0006 : 0.0016) + lose('sheaf', wet && !v.has.store ? 0.004 : 0.0006) * 30;
    for (const k of ['berries', 'meat', 'fish', 'bread']) if (st[k] < 0.5) st[k] = 0;
    if (v.alert && v.alert < S.t) v.alert = 0;
    if (cal.doy === 274) { if (v.pop && S.buildings.some((b) => b.v === v.id && b.kind === 'field' && b.prog >= 1)) { const thin = v.harvested < v.pop * 500, fat = v.harvested > v.pop * 1300, first = !v.firsts.harvest; v.firsts.harvest = emit('harvest', `${v.name} brought in ${Math.round(v.harvested)} measures of grain this year${thin ? ', not enough' : fat ? ', more than anyone remembers' : ''}${first ? ': its first harvest' : ''}.`, { v: v.id, x: v.x, z: v.z, because: [thin ? (v.cond.blight || S.cond?.drought) : 0], w: first ? 3 : 2, tale: first ? { kind: 'harvest', tone: thin ? 'sorrow' : 'glory', name: '', x: v.name, y: thin ? 'and it was not enough' : fat ? 'and it was more than anyone had hoped' : 'and it was enough' } : null }); } if (v.sownBeds > 0) v.perBed = clamp(0.5 * (v.perBed || 130) + 0.5 * v.harvested / v.sownBeds, 60, 180); v.sownBeds = 0; v.harvested = 0; v.cond.blight = 0; }
    if (cal.doy === 0 && cal.year > 1) { const lost = S.events.filter((e) => e.type === 'death' && e.v === v.id && S.t - e.t < 100 * DAY && (e.text.includes('hunger') || e.text.includes('cold'))); if (lost.length >= 2) { v.hungerYears = (v.hungerYears || 0) + 1; emit('winter', `${v.name} came through the hungry winter ${lost.length} fewer.`, { v: v.id, because: [lost[0].id, S.winterEv], w: 4, tale: { kind: 'winter', tone: 'sorrow', name: '', n: lost.length, x: v.name } }); } }
  }
  C.townDaily = townDaily; C.guests = (u, host) => guests(u, host);
  // A neighbour's festival: the young and unattached go, those of them who are free when it is time to set out.
  const BUSY = new Set(['flee', 'fight', 'douse', 'settle', 'found', 'star', 'tell', 'listen', 'bury', 'tended', 'heal']);
  // (build 67: a settlement's dedication of its first work asks its neighbours too, works.js: the walk says which it is)
  const gatherWord = (host) => (host.gather && host.gather.kind === 'raising' ? 'dedication' : 'festival');
  C.gatherWord = gatherWord;
  function guests(u, host) { for (const p of C.adults(u).filter((q) => !q.spouse && q.age < 40 && !q.asleep && !q.sick && !(q.task && BUSY.has(q.task.k))).slice(0, 3)) plan(p, 'trade', [['go', ...C.seat(p, host, 3)], ['fx', 'company', 'guest', host.id], ['do', 7200, 'dance'], ['fx', 'visit'], ['do', 1800, 'cheer'], ['fx', 'visit'], ['go', u.sx, u.sz]], `Walking to ${host.name} for the ${gatherWord(host)}.`); }
  function thefts(v, days) {
    if (days > 6 || foodOf(v) < 5) return;
    const t = best(C.adults(v).filter((p) => p.g.honest < 0.36 && p.need.food < 0.5 && !(C.believes(v, 'sky-thieves') && p.g.nerve < 0.6)), (p) => -p.g.honest); if (!t || !chance(S, 0.08)) return;
    let got = 0; for (const f of ['bread', 'meat', 'fish', 'grain', 'berries']) { const k = Math.min(12 - got, Math.floor(v.stock[f])); v.stock[f] -= k; got += k; } C.settle(t); t.need.food = 1; for (const id of t.kids) { const k = C.living(id); if (k) { C.settle(k); k.need.food = 1; } }
    // (a witness is somebody awake and out of doors within sight of the store at that hour, or nobody)
    const c = C.sun(), dark = c.dark, by = (p) => { if (p.asleep || p.in || p.io) return false; const a = C.pos(p); return Math.hypot(a[0] - v.sx, a[1] - v.sz) < 30; };
    const witness = chance(S, 0.35) && best(C.adults(v).filter((p) => p.id !== t.id && by(p)), (p) => p.g.nerve + rnd(S));
    if (witness) {
      const e = emit('theft', `${witness.name} caught ${t.name} taking food from the store ${dark ? 'by night' : 'at first light'}.`, { who: [t.id, witness.id], v: v.id, because: [v.cond.famine], w: 2 }); t.thief = true;
      const hard = C.believes(v, 'sky-thieves') ? 2 : 1; for (const q of C.adults(v)) if (q.id !== t.id) like(q, t, -0.22 * hard, ['thief', e]); think(t, 'shamed', -0.2 * hard, 20 * DAY, e);
    } else { const e = emit('theft', `Food went missing from the store in ${v.name}.`, { v: v.id, because: [v.cond.famine], w: 1 }); C.rumour(v, t, e, 'Food went missing from the store.'); }
  }
  // --- leaving has a reason (build 43) ------------------------------------------------------------------------------
  // A village does not split by itself. When it holds more people than its roofs, or more mouths than its store, or has
  // grown past thirty, and the harvest is in, somebody walks out to look at new ground: out to it, looking it over (the
  // lie of it, a spadeful of its soil), and back. That evening they tell of it at the fire, and those there come to
  // hear. A morning or two later a party leaves to found a village there, each who goes for reasons of their own, and
  // the reasons of those who stay are kept too: the journey, on the leaving's line (d.go and d.stay: [[id, words]]).
  // Every trip is kept (S.trips) with what was seen there and who was told of it: the ground the valley knows of.
  //   trip: { id, v, by (who walked out), x, z (the ground), where (its words), why ([[kind, words]]: why they went to
  //           look), brief (the why in a few words, no number), st ('due', 'out', 'back', 'telling', 'told', 'went',
  //           'off'), t (when it was decided), t0 (set out), back, saw ({ soil, water, wood, stone }), said (the words for
  //           what was seen), ev (the line of their setting out), told (the line of the telling), heard ([ids]), go (when
  //           the party is to set out), u (the village founded there), end (when it ended) }
  const TRIP = { 'due': 1, 'out': 1, 'back': 1, 'telling': 1, 'told': 1 };
  const tripOf = (id) => (S.trips || []).find((t) => t.id === id) || null;
  const timesW = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${num(n)} times`);
  // (the ground, in words: a named place there, or which side of the village it lies)
  function groundWords(v, x, z) {
    const pl = C.placeAt(x + 0.5, z + 0.5, 6); if (pl) return `at ${pl.name}`;
    return `${C.compass(x + 0.5 - v.x - 0.5, z + 0.5 - v.z - 0.5)} of ${v.name}`;
  }
  // Why a village sends somebody out to look, as things stand now: [[kind, words, cause]], the first the most pressing.
  // (null where nothing presses: it has fewer than 22, or fewer than 30 with roofs and food enough)
  const PLENTY = C.PLENTY = { pop: 18, days: 60 };
  function pressing(v, over, t = null) {
    const pop = C.members(v).length, fd = foodDays(v), out = [];
    // (build 65, the second land: plan 3.1 as the owner changed it, spreading early at any standing: pressed from eight
    // short of its room (never under 16, a Camp's own room) when short of roofs, hungry or low in store, and from its room
    // whatever else; and a trip the restless carried at the fire, works.js, goes on that cause. The first land keeps its
    // 22 and 30)
    // (build 69.1: the room read here is the founding room, never more than a Hamlet's 30: standing.js foundRoom. A hall
    // adds room for people; it does not make a Village wait until 40 or 48 to send founders. 22 and 30 at any standing
    // from a Hamlet up, 16 for a Camp)
    const deb = S.gen >= 2 && t && t.deb ? ['fire', `the restless at ${v.name} carried it at the fire`, t.deb, `the restless at ${v.name} carried it at the fire`] : null;
    const R = S.gen >= 2 ? C.foundRoom(v) : 30, lo = S.gen >= 2 ? Math.max(16, R - 8) : 22;
    // (build 65.1, the second land: what the settlement wants or whom it has, where the ground has it, is a reason too, from
    // the same eight short of its room, crowded or not: rim.js; the ground a trip goes to, as it is now)
    const sp = S.gen >= 2 && pop >= lo ? (t ? C.specNow(v, t) : foundGround(v)?.spec) || null : null;
    const base = !!deb || !(pop < lo || (pop < R && (S.gen >= 2 ? !v.cond.crowd : (over || 0) < 2) && fd > 30 && !v.cond.famine));
    // (build 73, the second land) a first party does not wait on a lucky count: a settlement that has never sent one, eighteen
    // strong, with seed to carry and food for sixty days put by, sends it on that plenty alone
    const plenty = S.gen >= 2 && !base && pop >= PLENTY.pop && fd >= PLENTY.days && v.stock.seed >= 200 && !v.cond.famine && (!v.lastSplit || v.lastSplit === v.founded);
    if (!base && !sp && !plenty) return null;
    if (plenty) out.push(['plenty', `${v.name} is ${num(pop)} strong with ${num(Math.floor(fd))} days' food put by and has never sent a party out`, 0, `${v.name} had food put by and had never sent a party out`]);
    if (base) {
      if (deb) out.push(deb);
      if (v.cond.famine) out.push(['hunger', `${v.name} is going hungry`, v.cond.famine, `${v.name} was going hungry`]);
      if (v.cond.crowd) out.push(['roofs', `${v.name} is short of roofs`, v.cond.crowd, `${v.name} was short of roofs`]);
      if (!v.cond.famine && fd <= 30) out.push(['store', `the store at ${v.name} holds ${num(Math.floor(fd))} days' food`, 0, `the store at ${v.name} was low`]);
      if (!out.length) out.push(['many', `${v.name} has grown to ${num(pop)} people`, 0, `${v.name} had grown crowded`]);
    }
    if (sp) out.push(['spec', sp.why, 0, C.past(sp.why)]);
    return out;
  }
  // When a village is full, the restless look for new ground: one of them walks out to see it (the scout is chosen as the
  // leader of a party always was: nerve and zest, one with a proper roof less keen).
  function found(v, crowd, restless = false) {
    if (S.gen >= 2) {
      // (build 65: the restless carried it at the fire, works.js: a scout walks out now, whatever the season, if there is
      // ground; the party itself still waits for the harvest and the seed as any party does, depart())
      if (restless) { if (S.t - lastSplitOf(v) < YEAR || settlingFrom(v) || (S.trips || []).some((t) => t.v === v.id && TRIP[t.st])) return null; }
      else
      // (build 65, the second land) no ceiling on settlements or people: a settlement pressed (pressing()) sends founders at any
      // standing, one trip at a time from each settlement, and never toward ground within APART of where another party
      // makes for (freeGround). A year between splits, the harvest and the seed, and the party of four grown ones stand.
      if (!pressing(v, crowd) || S.t - lastSplitOf(v) < YEAR || settlingFrom(v) || (S.trips || []).some((t) => t.v === v.id && TRIP[t.st])) return;
    } else {
      if (v.pop < 22 || S.villages.filter((u) => u.pop > 0).length >= C.CAP || S.people.some((p) => p.settling) || S.t - (v.lastSplit || 0) < YEAR) return;
      if (v.pop < 30 && crowd < 2 && foodDays(v) > 30) return;
      if ((S.trips || []).some((t) => TRIP[t.st])) return;                    // (one trip at a time in the valley, as one party at a time)
    }
    // Nobody sets out with empty sacks: they wait until the harvest is in and there is seed corn to carry, unless hunger drives them.
    // (build 72, the second land: a settlement that grew past its founding room after the harvest window had shut no longer
    // waits a whole year for the next one: with seed to carry and sixty days' food it may also send its party in spring,
    // days 75 to 140, in time to sow the new ground. Nothing else of the wait is changed.)
    const doy = calendar().doy, spring = S.gen >= 2 && doy >= 75 && doy <= 140 && foodDays(v) > 60;
    if (!restless && ((!spring && (doy < 200 || doy > 320)) || v.stock.seed < 200) && !v.cond.famine) return;
    const site = foundGround(v); if (!site) return null;
    const lead = leader(v, null); if (!lead) return null;
    const trips = S.trips || (S.trips = []);
    const t = { id: S.next++, v: v.id, by: lead.id, x: site.x, z: site.z, where: groundWords(v, site.x, site.z), why: null, brief: '', st: 'due', t: S.t, t0: 0, back: 0, saw: null, said: '', ev: 0, told: 0, heard: [], go: 0, u: 0, end: 0, over: crowd };
    if (S.gen >= 2) t.spec = site.spec || null;                           // (build 65.1: the reason the way of life gave)
    if (S.gen >= 2 && site.far) t.far = site.far;      // (build 67: ground beyond the land's box: the land grows to it when the scout goes, below)
    trips.push(t); v.trip = t.id;
    return t;
  }
  C.foundNow = (v) => found(v, 0, true) || null;
  C.pressing = pressing;      // (build 69.1: read only, for the checker's selftest)
  // (build 68, the second land) the last split of a settlement: the last party it sent, else, for one a party founded, its
  // founding (a world kept before build 68 holds 0 there until splitTakeUp writes it: the rule holds either way)
  const foundedBy = (v) => v.parent != null || !!v.came;
  function lastSplitOf(v) { return v.lastSplit || (S.gen >= 2 && foundedBy(v) ? v.founded || 0 : 0); }
  // A settlement a party founded under a year ago sends no founders (found()); what is said of it, in whole days since its
  // fire was lit: { days, young: true } while it is so, else null (works.js: the restless at its fire say so)
  C.splitWait = (v) => {
    if (!(S.gen >= 2) || !foundedBy(v) || lastSplitOf(v) !== (v.founded || 0) || S.t - (v.founded || 0) >= YEAR) return null;
    return { days: Math.max(0, Math.floor((S.t - (v.founded || 0)) / DAY)), young: true };
  };
  // (build 68) the take-up of a world kept before build 68: a settlement a party founded whose last split is not on record
  // (0) has its founding written as its last split. Returns the settlements so written, or null (the server's live(), and
  // sim.js createSim as a world is opened).
  C.splitTakeUp = () => {
    if (!(S.gen >= 2)) return null; const done = [];
    for (const v of S.villages) if (foundedBy(v) && !v.lastSplit && v.founded) { v.lastSplit = v.founded; done.push(v.name); }
    return done.length ? done : null;
  };
  const free0 = (v, s) => S.villages.every((u) => u.pop === 0 || dist(u.x, u.z, s.x, s.z) > 30) && dist(s.x, s.z, v.x, v.z) < 75 && L.occ[IX(s.x, s.z)] === 0 && T.path(v.sx, v.sz, s.x + 0.5, s.z + 0.5).length > 2;
  // (build 62, the second land) How far apart villages stand. A village's houses and fields reach out from its fire as it
  // grows: at five years nine in ten of a village's buildings lie within some 30 m of its fire (22 to 38 m over seeds 7,
  // 11 and 42, tools/valley-ahead.mjs), its farthest fields 45 to 58 m. Two villages want their own fields and the common
  // wood and pasture between them, never fields touching, so they stand two and a half of those reaches apart: 75 m from
  // fire to fire. That is also what open-field villages in fact kept (here 17 m of fields is about a kilometre there: 75 m
  // is some four and a half kilometres, near three miles). It holds against every village that stands, not only the one
  // the party leaves. The ground is looked for over the whole valley (not only the sixty best places it offered when it
  // was young, which lie together near its middle), up to APART_MAX from home; where none lies far enough from every
  // village, nobody goes and the village waits (or its scouts look past the rim: far.js). The valley is 120 m across: it
  // holds two to four villages at this reach.
  const APART = 75, APART_MAX = 160;
  C.APART = APART;
  const apart = (s) => S.villages.every((u) => u.pop === 0 || dist(u.x, u.z, s.x, s.z) >= APART) && (!S.rim || S.rim.every((R) => R.gone || dist(R.x, R.z, s.x, s.z) >= APART));      // (build 65.1: and from every fire past the rim)
  // (build 65) a party of another settlement making for ground, or a scout looking at it for one, holds it: no other party
  // makes for ground within APART of it (the trips still under way, and a party still walking to its new fire)
  const heldBy = (s, v) => (S.trips || []).find((t) => t.v !== v.id && !t.kind && (TRIP[t.st] || (t.st === 'went' && !t.end)) && dist(t.x, t.z, s.x, s.z) < APART) || null;
  const settlingFrom = (v) => S.people.some((p) => p.settling && !p.gone && (village(p.settling) || C.rimById(p.settling))?.parent === v.id);
  C.groundHeld = heldBy;
  let places = null;      // (every place in the valley a village could stand: grass, with water within 11 m; worked out once)
  const placesOf = () => {
    if (places) return places; places = [];
    const at = (x, z) => (x < BX0 || z < BZ0 || x >= BX1 || z >= BZ1 ? WATER : L.kind[IX(x, z)]), near = (cx, cz, r, test) => { let n = 0; for (let z = cz - r; z <= cz + r; z += 2) for (let x = cx - r; x <= cx + r; x += 2) if (test(x, z)) n++; return n; };
    for (let z = BZ0 + 11; z < BZ1 - 10; z += 3) for (let x = BX0 + 11; x < BX1 - 10; x += 3) if (near(x, z, 5, (a, b) => at(a, b) !== GRASS) <= 2 && near(x, z, 11, (a, b) => at(a, b) <= SHALLOW) > 0) places.push({ x, z });
    return places;
  };
  const free2 = (v, s) => apart(s) && dist(s.x, s.z, v.x, v.z) <= APART_MAX && (!T.inside(s.x, s.z) || L.occ[IX(s.x, s.z)] === 0) && !heldBy(s, v);      // (build 67: ground beyond the box has nothing built on it)
  C.freeGround = (v) => freeGround(v);
  // (build 65.1, the second land) the ground a party could make for: free ground in the valley, else past the rim (rim.js)
  const foundGround = (v) => freeGround(v) || (S.gen >= 2 ? C.rimGround(v) : null);
  // (build 67) ground that is to be lived on: the land's box is to hold it and LIVE metres about it (grow.js), grown
  // between this moment and the next (sim.js createSim)
  C.liveAt = (x, z) => { const w = liveRect(x, z), g = S.grow; if (holds(boxOf(S), w)) return false; S.grow = g ? [Math.min(g[0], w[0]), Math.min(g[1], w[1]), Math.max(g[2], w[2]), Math.max(g[3], w[3])] : w; return true; };
  C.foundGround = foundGround;
  // (build 67: ground beyond the box is free as other ground is, without a way thought out to it: the way finder gives up
  // past some 9000 tiles, and a walk it gives up on goes straight, as any long walk in the valley does)
  C.groundFree = (v, x, z) => free2(v, { x, z });
  // (build 60, the second land: the ground is weighed, not taken in the order the land first offered it: the wood about it
  // and a far wood the village knows near it, water, deer grazing, the soil; the best of those free, counted once a day)
  // (build 62: kept a day for each village; the wood about each place read off a table of grown trees by the metre)
  const groundMemo = new Map();
  const woodTable = () => {
    const W = BW + 1, WH = BH + 1, P = new Int32Array(W * WH);      // (in the box's own tiles)
    for (const o of S.trees) if (!o.stump && !o.dead && o.age >= 10) { const a = Math.floor(o.x) - BX0, b = Math.floor(o.z) - BZ0; if (a >= 0 && b >= 0 && a < BW && b < BH) P[(b + 1) * W + a + 1]++; }
    for (let b = 1; b < WH; b++) for (let a = 1; a < W; a++) P[b * W + a] += P[(b - 1) * W + a] + P[b * W + a - 1] - P[(b - 1) * W + a - 1];
    const clx = (k) => Math.max(0, Math.min(BW, k)), clz = (k) => Math.max(0, Math.min(BH, k));
    return (x, z) => { const a0 = clx(x - 14 - BX0), b0 = clz(z - 14 - BZ0), a1 = clx(x + 14 - BX0), b1 = clz(z + 14 - BZ0); return P[b1 * W + a1] - P[b0 * W + a1] - P[b1 * W + a0] + P[b0 * W + a0]; };
  };
  const freeGround = (v) => {
    if (!(S.gen >= 2)) return S.sites.find((s) => free0(v, s));
    const day = Math.floor(S.t / 24), m = groundMemo.get(v.id), tn = (S.trips || []).reduce((n, t) => n + (TRIP[t.st] || (t.st === 'went' && !t.end) ? t.id : 0), 0); if (m && m.day === day && m.n === S.villages.length && m.tn === tn) return m.s;
    const ok = placesOf().filter((s) => free2(v, s)), deer = S.animals.filter((a) => a.type === 'deer' && !a.gone).map((a) => C.pos(a)), woodAt = ok.length ? woodTable() : null;
    // (build 65.1: and what the settlement wants or whom it has, where the ground has it: rim.js)
    const W = ok.length ? C.specWants(v) : [];
    const weigh = (g, sp) => g.wood / 30 + g.far / 40 + (g.water <= 6 ? 0.6 : g.water <= 14 ? 0.3 : 0) + Math.min(3, g.game) * 0.15 + g.soil + (sp ? sp.w : 0);
    const rated = ok.map((q) => { const g = groundOf(v, q.x, q.z, deer, woodAt), sp = W.length ? C.specValley(v, q.x, q.z, g, W) : null; return [weigh(g, sp), q, sp]; });
    // (build 67: and ground beyond the land's box that one of its people knows of, weighed the same way: the box grows to
    // hold the one chosen, grow.js; rim.js farPlaces)
    for (const q of C.farPlaces(v)) rated.push([weigh(q.g, q.spec), q, q.spec]);
    rated.sort((a, b) => b[0] - a[0] || a[1].z - b[1].z || a[1].x - b[1].x);
    let s = null; for (const [, q, sp] of rated) if (q.far || T.path(v.sx, v.sz, q.x + 0.5, q.z + 0.5).length > 2) { s = { x: q.x, z: q.z, spec: sp, ...(q.far ? { far: q.far } : null) }; break; }      // (the best of them that can be walked to)
    if (groundMemo.size > 64) groundMemo.clear(); groundMemo.set(v.id, { day, n: S.villages.length, tn, s }); return s;
  };
  // what is about a piece of ground, for its weighing (second land): wood standing within 14 m, grown trees in a far wood
  // the village knows within 45 m of it, the walk to water, deer within 20 m, the soil
  C.groundOf = (v, x, z) => groundOf(v, x, z, S.animals.filter((a) => a.type === 'deer' && !a.gone).map((a) => C.pos(a)));
  function groundOf(v, x, z, deer, woodAt = null) {
    let wood = 0; if (woodAt) wood = woodAt(x, z); else for (const o of S.trees) if (!o.stump && !o.dead && o.age >= 10 && Math.abs(o.x - x) < 14 && Math.abs(o.z - z) < 14) wood++;
    const fw = C.farWoodNear ? C.farWoodNear(v, x, z, 45) : null;
    return { wood, far: fw ? fw.wood : 0, fw, water: C.distWater[IX(x, z)], game: deer.filter((d) => Math.abs(d[0] - x) < 20 && Math.abs(d[1] - z) < 20).length, soil: L.fert[IX(x, z)] / 255 };
  }
  const leader = (v, among) => best((among && among.length ? among : C.adults(v)).filter((p) => p.village === v.id && p.age >= ADULT && p.age < 42 && p.id !== v.head && p.spouse !== v.head && !p.sick && !p.gone), (p) => p.g.nerve + p.g.zest + (C.home(p)?.kind === 'hut' ? 0 : 0.6) - (p.kids.length > 2 ? 0.5 : 0));
  // (free to set out: awake, well, grown, at nothing that keeps them)
  const KEEP = new Set(['flee', 'fight', 'douse', 'bury', 'settle', 'shelter', 'away', 'tell', 'listen', 'tended', 'heal', 'star', 'haul', 'scout', 'warned', 'eased', 'far']);
  const free = (p) => !!p && !p.gone && !p.asleep && !p.sick && p.age >= ADULT && !(p.task && KEEP.has(p.task.k)) && !(p.carry && p.carry[0] === 'body') && !(p.need.food < 0.12 && (p.seen?.food ?? 1) > 0) && p.need.thirst >= 0.12 && p.need.warm >= 0.15;      // (fed and watered first, where there is food to be had: hunger would turn them back)
  // What the scout said, seeing it: the soil, the water, the wood and the stone about the ground, as they are now.
  function look(t) {
    const x = t.x, z = t.z, soil = L.fert[IX(x, z)] / 255, water = C.distWater[IX(x, z)];
    let wood = 0; for (const o of S.trees) if (!o.stump && !o.gone && Math.abs(o.x - x) < 14 && Math.abs(o.z - z) < 14) wood++;
    let stone = 0; for (let b = z - 22; b <= z + 22; b += 2) for (let a = x - 22; a <= x + 22; a += 2) if (T.inside(a, b) && L.kind[IX(a, b)] === ROCK) stone++;
    if (!(S.gen >= 2)) return { soil: Math.round(soil * 100) / 100, water, wood, stone };
    const g = groundOf(village(t.v), x, z, S.animals.filter((a) => a.type === 'deer' && !a.gone).map((a) => C.pos(a)));      // (build 60: deer, and a far wood near)
    return { soil: Math.round(soil * 100) / 100, water, wood, stone, game: g.game, far: g.fw ? { n: g.fw.wood, side: C.farSides(g.fw.cx * 20 + 10, g.fw.cz * 20 + 10) } : null };
  }
  const sawWords = (s) => list([s.soil >= 0.6 ? 'good dark soil' : s.soil >= 0.35 ? 'fair soil' : 'thin soil', s.water <= 6 ? 'water close by' : s.water <= 14 ? 'water within a short walk' : 'water a long walk off', s.wood >= 30 ? 'plenty of wood' : s.wood >= 12 ? 'wood enough' : 'little wood', ...(s.stone >= 4 ? ['stone to hand'] : []), ...(s.game >= 2 ? ['deer grazing near it'] : []), ...(s.far ? [`the wood past the rim to the ${s.far.side} close by`] : [])]);
  const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  // The scout's walk: out to the ground, looking over it from two places, a spadeful of the soil turned, and back home.
  function scoutPlan(p, t) {
    const v = village(t.v), x = t.x + 0.5, z = t.z + 0.5, here = !!t.saw;
    // (build 65.1: ground past the rim: out to the rim, over it and on, and back in the same way)
    const g = 'go', out = [];
    const steps = here ? [] : [...out, [g, x, z], ['fx', 'survey', t.id], ['face', x + 3, z - 2], ['do', 240, 'survey'], [g, x + 2.5, z + 1.5], ['face', x - 2, z + 3], ['do', 180, 'survey'], [g, x + 1, z + 3], ['face', x + 1, z + 4], ['do', 150, 'dig'], ['fx', 'scouted', t.id]];
    steps.push(['go', v.sx, v.sz], ['fx', 'scoutback', t.id]);
    pw = [['go and look at new ground', 0, t.why.map((r) => r[1]).join(', and ')]];
    planW(p, 'scout', steps, here ? `Walking back to ${v.name} to tell of the ground ${t.where}.` : `Walking out to look at the ground ${t.where}: ${t.why[0][1]}.`);
  }
  // (a plan made here gives its reason in its own words, as sim.js's own plans do: C.planWhy)
  // (the reason kept in the past tense, as every reason on a card is: C.past)
  let pw = null; const planW = (p, k, steps, say) => { C.planWhy(pw && pw.map((r) => [r[0], r[1], C.past(r[2])])); pw = null; plan(p, k, steps, say); };
  FX.survey = (p, id) => { const t = tripOf(id); if (t) p.say = `Out on the ground ${t.where}, looking it over.`; };      // (there: the line no longer says they are on their way)
  FX.scouted = (p, id) => {
    const t = tripOf(id); if (!t || t.saw) return;
    t.saw = look(t); t.said = sawWords(t.saw); C.note(p, `${cap(t.said)} here.`); p.say = `Walking back to ${village(t.v).name} to tell of the ground ${t.where}.`;
  };
  FX.scoutback = (p, id) => {
    const t = tripOf(id); if (!t || t.st !== 'out') return;
    t.st = 'back'; t.back = S.t; const v = village(t.v);
    C.note(p, `Back from the ground ${t.where}. I will tell of it at the fire this evening.`);
  };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // The telling: at the fire, of an evening, the scout on their feet as a teller is; those of the village about come to hear.
  function reportPlan(p, t) {
    const v = village(t.v), dur = Math.round(between(S, 300, 420));
    pw = [['tell of the new ground', 0, `I walked out to the ground ${t.where} and saw ${t.said}`]];
    planW(p, 'tell', [['go', ...C.seat(p, v, 1.3)], ['fx', 'report', t.id, dur], ['do', dur, 'tell'], ['fx', 'reported', t.id]], `Going to tell of the ground ${t.where} ${v.fuel > 0 ? 'by the fire' : 'at the hearth'}.`);
    t.st = 'telling';
  }
  const HEAR = new Set(['flee', 'fight', 'douse', 'bury', 'settle', 'shelter', 'away', 'tell', 'listen', 'tended', 'heal', 'star', 'haul', 'scout', 'eat', 'drink', 'sleep', 'warned', 'eased', 'stoke', 'far']);
  FX.report = (p, id, dur) => {
    const t = tripOf(id), v = village(p.village); if (!t || !v || t.st !== 'telling') return false;
    if (v.telling && v.telling.until > S.t && v.telling.by !== p.id) { C.note(p, `${C.living(v.telling.by)?.name ?? 'Somebody'} has begun a tale. Mine can wait.`); t.st = 'back'; return false; }
    C.settle(p);
    v.telling = { by: p.id, tale: 0, report: t.id, ver: 0, t: S.t, until: S.t + dur / 3600, why: `to tell of the ground ${t.where}`, note: '', how: '', out: [] };
    p.say = `Telling of the ground ${t.where}: ${t.said}.`; C.flash.push({ p: p.id, icon: 'tale' });
    const he = p.sex === 'f' ? 'she' : 'he';
    let n = 0;
    for (const q of S.people) {
      if (q === p || q.gone || q.village !== v.id || q.age < 4 || q.asleep || q.sick || q.io || (q.task && HEAR.has(q.task.k)) || (q.carry && q.carry[0] === 'body')) continue;
      C.locate(q); if (dist(q.x, q.z, v.x, v.z) > 40) continue;
      const pn = C.callName(q, p);
      pw = [['go and listen', 0, `${pn} walked out to look at new ground and is telling of it`]];
      planW(q, 'listen', [['go', ...C.seat(q, v, 2.4 + (q.id % 4) * 0.45)], ['face', p.x, p.z], ['fx', 'company', 'tale', p.id], ['do', dur + 20 + (q.id % 5) * 6, 'sit']], `${pn} is back from the ground ${t.where}. Going to hear what ${he} saw.`);
      if (q.task && q.task.k === 'listen') { C.hold(p, q); n++; }
    }
    C.note(p, n ? `Telling of the ground ${t.where} to ${num(n)} at the fire.` : `Telling of the ground ${t.where} at the fire.`);
  };
  FX.reported = (p, id) => {
    const t = tripOf(id), v = village(p.village), tg = v && v.telling; if (!t || !tg || tg.report !== id || tg.by !== p.id) return;
    const ears = S.people.filter((q) => !q.gone && q.task && q.task.k === 'listen' && q.task.held === p.id && !q.asleep && dist(C.pos(q)[0], C.pos(q)[1], p.x, p.z) < 9);
    C.release(p, (q) => (ears.includes(q) ? `${C.callName(q, p)} told of the ground ${t.where}: ${t.said}.` : ''), false);
    C.settle(p); tg.until = Math.min(tg.until, S.t);
    v.lastTold = { by: p.id, tale: 0, report: t.id, ver: 0, t: S.t, n: ears.length, sat: ears.length, why: tg.why, note: '', how: '', obj: 0 };
    t.heard = ears.map((q) => q.id); t.st = 'told';
    const cal = calendar(); t.go = (cal.day + 1 + (ears.length < 6 ? 1 : 0)) * DAY + 8;      // (packing takes a morning: the next, or the one after where few heard it)
    t.told = emit('scouted', `${nm(p)} came back from the ground ${t.where} and told of it at the fire in ${v.name}: ${t.said}. ${cap(num(ears.length))} heard it.`, { who: [p.id], v: v.id, x: t.x + 0.5, z: t.z + 0.5, because: [t.ev], w: 2, d: { trip: t.id, n: ears.length, saw: t.saw } });
    C.note(p, `I told of the ground ${t.where}. ${cap(num(ears.length))} heard it.`);
  };
  // Who goes, and why: each grown one's own reasons, as things are when the party is made up ([kind, words, weight]),
  // the weightiest first. Kin who go, a roof of their own, a quarrel, hunger, the harvests, a friend leading them, having
  // heard the telling, a founding tale they know.
  function reasons(q, v, t, lead, party) {
    const R = [], add = (k, w, s) => R.push([k, s, w]), sib = (a, b) => a.id !== b.id && ((a.mother && a.mother === b.mother) || (a.father && a.father === b.father));
    if (q.id === t.by) add('saw', 5, 'I walked out and saw the ground myself');
    const sp = C.living(q.spouse); if (sp && party.includes(sp)) add('kin', 3, `my ${sp.sex === 'f' ? 'wife' : 'husband'} ${sp.name} goes`);
    for (const r of party) if (r.age >= ADULT && sib(q, r)) { add('kin', 0.8, `my ${r.sex === 'f' ? 'sister' : 'brother'} ${r.name} goes`); break; }
    for (const r of party) if (r.age >= ADULT && (r.mother === q.id || r.father === q.id)) { add('kin', 0.7, `my ${r.sex === 'f' ? 'daughter' : 'son'} ${r.name} goes`); break; }
    const h = C.home(q);
    if (!h) add('roof', 0.9, `I have no roof of my own in ${v.name}`);
    else if (h.kind === 'tent') add('roof', 0.7, `I have only a tent in ${v.name}`);
    else { const n = dwellers(h), c = BUILD[h.kind].cap; if (n > c) add('roof', 0.6, `${num(n)} of us sleep in a ${h.kind === 'hut' ? 'hut' : 'house'} built for ${num(c)}`); }
    const foe = best(C.adults(v).filter((r) => r.id !== q.id && !party.includes(r) && (q.rel[r.id]?.a ?? 0) < -0.3), (r) => -q.rel[r.id].a);
    if (foe) add('foe', 0.6, `I cannot abide ${foe.name}, and ${foe.sex === 'f' ? 'she' : 'he'} stays`);
    if (v.cond.famine) add('hunger', 0.5, `${v.name} is going hungry`);
    else { const fd = foodDays(v); if (fd <= 30) add('store', 0.4, `the store at ${v.name} holds ${num(Math.floor(fd))} days' food`); }
    const thin = S.events.filter((e) => e.type === 'harvest' && e.v === v.id && S.t - e.t < 2 * YEAR && / not enough/.test(e.text)).length + ((S.past && S.past.thin[v.id]) || []).filter((t) => S.t - t < 2 * YEAR).length;      // (and those in a year since sealed: build 48)
    if (thin) add('harvest', 0.3 + 0.2 * thin, `the harvest at ${v.name} fell short ${timesW(thin)} in two years`);
    const a = lead && lead.id !== q.id && lead.id !== q.spouse ? q.rel[lead.id]?.a ?? 0 : 0; if (a > 0.3) add('friend', 0.3 + 0.5 * a, `${lead.name} leads it, and ${lead.sex === 'f' ? 'she' : 'he'} is my friend`);
    if (t.heard.includes(q.id) && q.id !== t.by) add('heard', 0.3, `I heard ${C.anyone(t.by)?.name ?? 'them'} tell of ${t.said}`);
    const ft = S.tales.find((x) => x.kind === 'founding' && !x.lost && q.lore[x.id]); if (ft) add('tale', 0.2, `I know the tale of ${C.title(ft)}`);
    // (build 65.1: one whose own work is what the new ground has, the trip having gone for it)
    if (t.spec && C.SPEC[t.spec.k].I && C.mineOf(q) === t.spec.k) add('spec', 0.7, `${C.SPEC[t.spec.k].I}, and there is ${C.SPEC[t.spec.k].noun} there`);
    return R.sort((x, y) => y[2] - x[2]);
  }
  const words = (R) => R.slice(0, 2).map((r) => r[1]).join(', and ');
  // Why one stays: the first that holds of these, as the party is made up
  function stays(q, v, lead, R, full) {
    const hd = C.living(v.head);
    if (q.id === v.head) return `I lead ${v.name}, and my place is here`;
    if (hd && q.spouse === hd.id) return `${hd.name} leads ${v.name}, and my place is beside ${hd.sex === 'f' ? 'her' : 'him'}`;
    if (q.age >= 46) return 'I am too old to begin again at a new fire';
    if (q.sick) return 'I am sick';
    if (lead && ((lead.rel[q.id]?.a ?? 0) < -0.1)) return `${lead.name} and I are not on good terms`;
    if (!R.length) return `nothing calls me away from ${v.name}`;
    return full ? 'the party was full without me' : `nothing calls me away from ${v.name}`;
  }
  // The party, made up on the morning they leave: the leader (the scout, if they are well and still here), their household,
  // then the grown ones with the most reason to go and their households, as many as a third of the village, eight at the most.
  function depart(t) {
    const v = village(t.v), end = (why) => { t.st = 'off'; t.end = S.t; v.trip = 0; if (why) emit('stayed', why, { who: [t.by], v: v.id, because: [t.told], w: 1, d: { trip: t.id } }); };
    if (S.gen >= 2 ? settlingFrom(v) : S.villages.filter((u) => u.pop > 0).length >= C.CAP || S.people.some((p) => p.settling)) return end('');
    const site = S.gen >= 2 ? (apart(t) && (!T.inside(t.x, t.z) || L.occ[IX(t.x, t.z)] === 0) && !heldBy(t, v) ? { x: t.x, z: t.z } : null) : S.sites.find((s) => s.x === t.x && s.z === t.z && S.villages.every((u) => u.pop === 0 || dist(u.x, u.z, s.x, s.z) > 30) && L.occ[IX(s.x, s.z)] === 0); if (!site) return end('');
    const sc = C.living(t.by), heard = t.heard.map(C.living).filter((p) => p && p.village === v.id);
    const lead = sc && sc.village === v.id && !sc.sick && sc.id !== v.head && sc.spouse !== v.head ? sc : leader(v, heard); if (!lead) return end('');
    const party = [lead], take = (p) => { if (p && !party.includes(p) && p.village === v.id && p.id !== v.head) party.push(p); };
    const kin = (p) => { take(C.living(p.spouse)); p.kids.forEach((id) => { const k = C.living(id); if (k && k.age < ADULT) take(k); }); };
    kin(lead);
    const cap = Math.min(8, Math.floor(v.pop / 3.2)), grown = () => party.filter((q) => q.age >= ADULT).length;
    const out = C.adults(v).filter((q) => q.age < 46 && !q.sick && q.spouse !== v.head && q.id !== v.head && !((lead.rel[q.id]?.a ?? 0) < -0.1));
    const weigh = new Map(); for (const q of out) { const R = reasons(q, v, t, lead, party); weigh.set(q, R.reduce((n, r) => n + r[2], 0) + 0.5 * Math.max(0, lead.rel[q.id]?.a ?? 0)); }
    for (const q of out.filter((r) => weigh.get(r) > 0).sort((a, b) => weigh.get(b) - weigh.get(a) || a.id - b.id)) { if (grown() >= cap) break; if (party.includes(q)) continue; take(q); kin(q); }
    if (grown() < 4) return end(`Too few would go with ${nm(lead)} to the ground ${t.where}, and ${v.name} stayed as it was.`);
    // (build 65.1: ground past the rim: a settlement kept as a record, rim.js; no flock is driven out over the rim)
    const u = newVillage(site.x, site.z, v, t); v.lastSplit = S.t;
    { u.why = v.cond.crowd || v.cond.famine || 0; u.came = t.id; u.rel[v.id] = 0.6; v.rel[u.id] = 0.6; u.customs = JSON.parse(JSON.stringify(v.customs.filter((c) => c.k !== 'taboo'))); if (S.gen >= 2 && t.spec) u.spec = { ...t.spec }; }
    const share = party.length / v.pop; for (const k in v.stock) { const n = Math.floor(v.stock[k] * share * 0.9); v.stock[k] -= n; u.stock[k] = n; }
    const flock = S.animals.filter((a) => a.type === 'sheep' && a.v === v.id && !a.gone); for (const a of flock.slice(0, Math.floor(flock.length * share))) { C.halt(a); a.v = u.id; a.x = site.x + 2; a.z = site.z + 2; }
    // each one's reasons, as the party stands: the children go with their own
    const go = [], stay = [], mine = new Map();
    for (const q of party) {
      if (q.age >= ADULT) { const R = reasons(q, v, t, lead, party); mine.set(q, R.length ? words(R) : `I go with ${lead.name}`); continue; }
      const par = [C.living(q.mother), C.living(q.father), C.living(q.guardian)].find((r) => r && party.includes(r));
      mine.set(q, par ? `my ${par.sex === 'f' ? 'mother' : 'father'} goes` : `I go with ${lead.name}`);
    }
    for (const q of party) go.push([q.id, mine.get(q)]);
    for (const q of C.adults(v)) if (!party.includes(q)) { const R = out.includes(q) ? reasons(q, v, t, lead, party) : []; stay.push([q.id, stays(q, v, lead, R, out.includes(q) && weigh.get(q) > 0)]); }
    t.st = 'went'; t.u = u.id; t.lead = lead.id; v.trip = 0;
    const ex = emit('exodus', `${nm(lead)} and ${party.length - 1 === 1 ? 'one other' : `${num(party.length - 1)} others`} packed what they could carry and left ${v.name} for the ground ${t.where}, to found a new settlement there${S.gen >= 2 && t.spec ? `, ${t.spec.to}` : ''}.${S.gen >= 2 ? carried(u, v) : ''}`, { who: party.map((q) => q.id), v: v.id, x: v.sx, z: v.sz, because: [t.told, u.why], w: 3, d: { trip: t.id, go, stay } });
    for (const p of party) {
      p.settling = u.id; p.proj = 0; if (p.age < WALKS) continue;
      pw = [['go and settle', 0, mine.get(p)]];
      planW(p, 'settle', [...(!p.carry && p.age >= HELPS ? [['do', 6, 'lift'], ['fx', 'pack']] : []), ...[['go', site.x + 0.5 + between(S, -2, 2), site.z + 2 + between(S, 0, 2)], ['fx', 'settle', u.id]]], p.age >= ADULT ? `Leaving ${v.name} for the ground ${t.where}: ${mine.get(p)}.` : `Leaving ${v.name} for new ground: ${mine.get(p)}.`);
    }
    for (const [id, why] of stay) { const q = C.living(id); if (q && t.heard.includes(id)) C.note(q, `Staying in ${v.name}: ${why}.`); }
    C.sky('road', v.sx, v.sz); u.went = ex;
  }
  // (build 67) The take-up of the settlements past the rim. Build 65.1 kept a settlement founded past the valley's rim as a
  // record: those who went to it were counted among the dead (cause 'rim'), and its life was reckoned (rim.js rimLife) and
  // told in the valley once a year by a visitor ('rimnews': so many live there now, so many born, these died). The land has
  // no rim now: it grows to hold every settlement (grow.js). Each record becomes a settlement like any other, as it stood
  // when word of it last came: the reckoning to that year (rimLifeKin), no further, so that every line the chronicle
  // already holds stays true. Those of the party who were living then live again, themselves (sim.js revive); those born
  // there, as told, are born (their mothers named, their fathers the mothers' husbands there); those who died there, as
  // told, stay dead, there, in the year the reckoning gave. A settlement whose fire was lit stands with its fire and what
  // its party carried; one still being walked to is walked to and its fire lit as any new ground's (FX.settle). Anyone
  // on the way over the rim to it, or visiting it, is on lived land now and goes on from where they are. The land must
  // already hold each one (sim.js createSim grows it first). Returns what was done, for the server's log and the tests.
  C.rimTakeUp = () => {
    const all = S.rim || []; if (!((S.gen || 1) >= 2) || (!all.length && !(S.trips || []).some((t) => t.rim))) return null;
    const done = { setts: [], back: 0, born: 0, died: 0, walking: 0, visitors: 0, trips: 0 };
    // a trip to ground past the rim not yet gone (a scout out, or the telling, or the party not yet left): ground beyond
    // the land lived on like any other now, in the words any ground has (the land already holds it: sim.js createSim)
    const goneTo = new Set(all.map((R) => R.trip));
    for (const t of S.trips || []) if (t.rim && !goneTo.has(t.id)) { const v = village(t.v); t.far = `${Math.floor(t.x / CH)},${Math.floor(t.z / CH)}`; if (v) t.where = groundWords(v, t.x, t.z); delete t.rim; done.trips++; }
    const rimFx = (q) => q.task && q.task.steps && q.task.steps.some((x) => x[0] === 'fx' && /^rim(visit|gift|back|past|settle)$/.test(x[1]));
    for (const R of all) {
      const t = tripOf(R.trip); if (t) delete t.rim;
      const on = S.people.filter((q) => !q.gone && q.settling === R.id);
      if (!R.lit && !R.folk.length && !on.length) continue;                          // (nobody came to it, nor is on the way)
      const mum = village(R.parent), years = R.lit && R.known ? R.known.years : 0, life = rimLifeKin(S.seed, R.id, R.folk, years);
      const v = newVillage(R.x, R.z, mum, t, { name: R.name, ...(R.named ? { named: R.named } : null), ...(R.tongue ? { tongue: R.tongue } : null) });
      v.founded = R.lit || S.t; v.lastSplit = v.founded; v.came = R.trip; v.went = R.went; v.why = 0; if (R.spec) v.spec = { ...R.spec };
      v.customs = mum ? JSON.parse(JSON.stringify(mum.customs.filter((c) => c.k !== 'taboo'))) : []; if (mum) { v.rel[mum.id] = 0.6; mum.rel[v.id] = 0.6; }
      for (const k in R.stock) v.stock[k] = (v.stock[k] || 0) + R.stock[k];
      if (t) t.u = v.id;
      const spot = (k) => [R.x + 0.5 + ((k % 5) - 2) * 1.1, R.z + 2.2 + Math.floor(k / 5) * 1.1], folk = []; let k = 0;
      for (const e of life.live) { if (!e.id || !S.dead[e.id]) continue; const [x, z] = spot(k++); e.p = C.revive(S.dead[e.id], R.lit ? v.id : (mum ? mum.id : 0), x, z); folk.push(e.p); done.back++; }
      for (const e of life.live) {
        if (e.id) continue;
        const m = e.mum && e.mum.p && !e.mum.p.gone ? e.mum.p : null, f = m && m.spouse ? folk.find((q) => q.id === m.spouse) || null : null, [x, z] = spot(k++);
        const age = Math.max(0, (S.t - (R.lit + (e.y - 0.5) * YEAR)) / YEAR);
        e.p = C.newPerson({ village: R.lit ? v.id : (mum ? mum.id : 0), age, sex: e.sex, mother: m ? m.id : 0, father: f ? f.id : 0, family: f ? f.family : m ? m.family : undefined, x, z });
        if (m) m.kids.push(e.p.id); if (f) f.kids.push(e.p.id);
        folk.push(e.p); done.born++;
      }
      for (const e of life.died) {
        const d = e.id && S.dead[e.id]; if (!d) continue;
        d.died = Math.min(S.t, R.lit + (e.y - 0.5) * YEAR); d.age = Math.max(0, (d.died - d.born) / YEAR); d.cause = `at ${R.name}, past the rim`; delete d.left; d.at = v.id; done.died++;
      }
      if (R.lit) {
        v.settled = true;
        for (const q of folk) { q.home = 0; q.joined = S.t; if (q.age >= ADULT && (!q.spouse || q.sex === 'm' || !C.living(q.spouse))) { q.hh = q.id; q.gripe.tent = 2; } }
        for (const q of folk) { const sp = C.living(q.spouse); if (sp && sp.hh) q.hh = sp.hh; else if (q.age < ADULT) { const par = C.living(q.father) || C.living(q.mother); if (par) q.hh = par.hh || par.id; } }
        const lead = (t && folk.find((q) => q.id === t.lead && q.age >= ADULT)) || folk.filter((q) => q.age >= ADULT).sort((a, b) => b.age - a.age || a.id - b.id)[0] || folk[0] || null;
        v.pop = folk.length; v.head = lead ? lead.id : 0;
        raise(v, 'hearth', v.x, v.z, true, { owner: lead ? lead.id : 0, why: 'where the party stopped' });
        v.firsts.fire = R.ev; if (t) t.end = t.end || R.lit;
        for (const q of folk) C.look(q, v, true);
      } else for (const q of folk) { q.settling = v.id; C.planWhy([['go and settle', 0, 'the ground they went to is lived land now']]); plan(q, 'settle', [['go', v.x + 0.5 + between(S, -2, 2), v.z + 2 + between(S, 0, 2)], ['fx', 'settle', v.id]], `Settling at ${v.name}.`); }
      // those still walking to it go on to it, over land that is lived on now
      for (const q of on) { q.settling = v.id; q.far = null; C.halt(q); done.walking++; }
      done.setts.push({ id: v.id, name: v.name, lit: !!R.lit, years, n: folk.length });
    }
    // a visitor out to one of them, or on the way back: on lived land, and they go on from where they are (any gift they
    // carry goes home with them as a load like any other)
    for (const q of S.people) if (!q.gone && !q.settling && rimFx(q)) { C.halt(q); q.far = null; done.visitors++; }
    for (const v of S.villages) if (v.pop > 0 || v.settled) v.pop = C.members(v).length;
    delete S.rim; C.sweep = true; C.buildRev++; C.treeRev++; T.flush();
    return done;
  };
  // (build 60, the second land) what a party carries to the new ground: its share of the seed corn, the store, the tools,
  // and the village's ways (customs but its taboos, which belong to the place: depart)
  const carried = (u, v) => { const st = u.stock, food = Math.floor(C.foodOf(u)), w = []; if (st.seed >= 1) w.push(`${num(Math.floor(st.seed))} measures of seed corn`); if (food >= 1) w.push(`${num(food)} measures of food`); if (st.tools >= 1) w.push(`${num(Math.floor(st.tools))} ${Math.floor(st.tools) === 1 ? 'tool' : 'tools'}`); if (u.customs.length) w.push(`the ways of ${v.name}`); return w.length ? ` They carried ${list(w)}.` : ''; };
  // Each hour: a trip set going, walked, told of, and the party sent off, each when its hour comes.
  C.tripHour = (c) => {
    for (const t of S.trips) {
      if (t.st === 'went' && !t.end) { regather(t); continue; }
      if (!TRIP[t.st]) continue;
      const v = village(t.v), p = C.living(t.by), off = () => { t.st = 'off'; t.end = S.t; if (v) v.trip = 0; };
      if (!v || !v.pop) { off(); continue; }
      if (t.st !== 'told' && (!p || p.village !== v.id)) { off(); continue; }
      if (t.st === 'due') {
        if (S.t - t.t > 6 * DAY) { off(); continue; }
        if (c.h < 7 || c.h > 14 || !free(p) || S.weather.kind === 'storm') continue;
        const why = pressing(v, t.over, t); if (!why) { off(); continue; }
        // (build 67: ground chosen beyond the land's box, which grew to hold it, is gone to while it is still free: weighed
        // again among the places of the grown box it would not come out the same)
        const g = t.far ? null : foundGround(v); if (t.far ? !C.groundFree(v, t.x, t.z) : !g || g.x !== t.x || g.z !== t.z) { off(); continue; }
        // (build 67: the scout walks out to ground the land's box does not hold yet: it grows to hold it and LIVE metres about
        // it first, between this moment and the next (grow.js, sim.js createSim), and the scout goes the hour after)
        if (t.far && C.liveAt(t.x, t.z)) continue;
        if (S.gen >= 2) t.spec = C.specNow(v, t);                         // (build 65.1: the way of life's reason, as it is now)
        t.why = why.map((r) => [r[0], r[1]]); t.brief = why[0][3]; t.st = 'out'; t.t0 = S.t;
        scoutPlan(p, t);
        t.ev = emit('scout', `${nm(p)} walked out from ${v.name} to look at the ground ${t.where}: ${why.map((r) => r[1]).join(', and ')}.`, { who: [p.id], v: v.id, x: t.x + 0.5, z: t.z + 0.5, because: why.map((r) => r[2]).filter(Boolean), w: 2, d: { trip: t.id, brief: t.brief, why: t.why } });
      } else if (t.st === 'out') {
        if (p.task && p.task.k === 'scout') continue;
        if (S.t - t.t0 > 3 * DAY) { off(); continue; }
        if (free(p) && c.h >= 6 && c.h < 19) scoutPlan(p, t);                // (called away, or stopped by something: they go on with it)
      } else if (t.st === 'back') {
        if (S.t - t.back > 5 * DAY) { off(); continue; }
        if (c.h >= c.down - 0.5 && c.h < 22 && free(p) && S.weather.kind !== 'storm' && !(v.telling && v.telling.until > S.t)) reportPlan(p, t);
      } else if (t.st === 'telling') {
        if (!(p.task && p.task.k === 'tell')) t.st = 'back';               // (broken off before the end: told again another evening)
      } else if (t.st === 'told') {
        if (S.t >= t.go && c.h >= 7 && c.h < 13) depart(t);
        else if (S.t - t.go > 6 * DAY) off();
      }
    }
  };
  // (one of the party turned aside on the way, to eat or drink or out of a storm, sets off for the new ground again)
  function regather(t) {
    const u = village(t.u), ex = C.eventById(u && u.went); if (!u || !ex) return;
    for (const q of S.people) {
      if (q.gone || q.settling !== u.id || q.age < WALKS || q.asleep || (q.task && KEEP.has(q.task.k)) || (q.need.food < 0.12 && (q.seen?.food ?? 1) > 0) || q.need.thirst < 0.12 || q.need.warm < 0.15) continue;
      const g = ex.d.go.find((x) => x[0] === q.id); if (!g) continue;
      pw = [['go and settle', 0, g[1]]];
      planW(q, 'settle', [['go', u.x + 0.5 + between(S, -2, 2), u.z + 2 + between(S, 0, 2)], ['fx', 'settle', u.id]], q.age >= ADULT ? `Leaving ${village(ex.v).name} for the ground ${t.where}: ${g[1]}.` : `Leaving ${village(ex.v).name} for new ground: ${g[1]}.`);
    }
  }
  // Arriving at the new ground: the leader rings a fire, and every household pitches its own tent where it likes.
  FX.settle = (p, vid) => {
    const v = village(vid); if (!v || v.settled) { if (v) { p.village = v.id; p.home = 0; } if (p.carry && p.carry[0] === 'goods') p.carry = null; return; }
    // (build 43: the one who led them out lights it: the first there waits for them a while, twelve hours from the leaving
    // at the most; after that, whoever is there lights it)
    const t = v.came ? tripOf(v.came) : null, ld = t && C.living(t.lead), ex = t && C.eventById(v.went), mine = ex && ex.d && ex.d.go && ex.d.go.find((x) => x[0] === p.id);
    if (ld && ld.settling === vid && ld !== p && mine && S.t - ex.t < 12) { pw = [['go and settle', 0, mine[1]]]; return planW(p, 'settle', [['do', 600, 'idle'], ['fx', 'settle', vid]], `Waiting for ${ld.name} at the new ground.`); }
    // (those waiting for the leader: the wait is over; and any of the party turned aside on the way, sitting or at work back
    // at the old village, stop: they think again once they are of the new one)
    const halt0 = S.people.filter((q) => q.settling === vid && q !== p && !q.gone && !q.asleep && q.task && (q.task.k === 'settle' ? q.task.steps[q.task.i]?.[0] === 'do' : !KEEP.has(q.task.k) && dist(q.x, q.z, v.x, v.z) > 12));
    v.settled = true; const folk = S.people.filter((q) => q.settling === vid && !q.gone); for (const q of folk) { C.touch(q); q.village = v.id; q.home = 0; q.joined = S.t; q.settling = undefined; if (q.age >= ADULT && (!q.spouse || q.sex === 'm' || !C.living(q.spouse))) { q.hh = q.id; q.gripe.tent = 2; } C.look(q, v, true); }
    for (const q of halt0) C.drop(q);
    for (const q of folk) { const sp = C.living(q.spouse); if (sp && sp.hh) q.hh = sp.hh; else if (q.age < ADULT) { const par = C.living(q.father) || C.living(q.mother) || C.living(q.guardian); if (par) q.hh = par.hh || par.id; } }
    if (p.carry && p.carry[0] === 'goods') p.carry = null;
    const from = village(v.parent); v.pop = folk.length; if (from) { from.pop = C.members(from).length; rehouse(from); if (halt0.length) C.stirFire(from); if (S.gen >= 2) C.postJobs(from); }      // (the old fire's company, without those who are of the new village now)
    const hearth = raise(v, 'hearth', v.x, v.z, false, { owner: p.id, why: 'where the party stopped' }); p.proj = hearth.id;
    v.head = p.id; p.renown += 3;
    const to = v.spec ? `, ${v.spec.to}` : '';                            // (build 65.1: the reason its way of life gave)
    const said = !t ? `${nm(p)} led ${folk.length} people out of ${from ? from.name : 'the wild'} and chose the ground for the first fire of ${v.name}.` : p.id === t.lead ? `${nm(p)} led ${folk.length} people out of ${from ? from.name : 'the wild'} to new ground and lit the first fire of ${v.name} there${to}.` : `${nm(p)} lit the first fire of ${v.name} on new ground, and ${folk.length} people of ${from ? from.name : 'the wild'} came out to it${to}.`;
    if (C.known.on) C.known.told(folk, v.x, v.z);
    v.firsts.fire = emit('founding', said, { who: [p.id], v: v.id, x: v.x, z: v.z, because: t ? [v.went, v.why] : [v.why], w: 5, d: t ? { trip: t.id } : undefined, tale: { kind: 'founding', tone: 'wonder', hero: p.id, n: folk.length, x: v.name, heard: from ? [from.id] : [] } });
    if (t) t.end = S.t;
    C.postJobs(v);
  };
  FX.join = (p, vid) => { const v = village(vid); p.village = vid; v.pop = C.members(v).length; if (!rehouse(v)) return; if (!C.home(p) && p.age >= ADULT) { p.hh = p.hh || p.id; gripe(p, 'tent', 2); } C.look(p, v, true); };
  FX.sulk = (p) => { think(p, 'alone', 0.12, 4 * DAY); };
  // At the fallen star: the first there is named in the chronicle now, and the tale is theirs. (A plan made by an older
  // build carries no place: the deed was written when it fell.)
  FX.star = (p, x, z, ev) => {
    p.renown += 2; if (x == null) return; const v = village(p.village);
    note(p, 'A lump of iron out of the sky, still warm.'); p.say = 'Looking at the lump of iron that fell out of the sky.';      // (what they stand looking at a while: the line that sent them running is over)
    const e = emit('starfall', `${nm(p)} was first to reach the star that fell${v ? ` near ${v.name}` : ''}: a lump of sky-iron, still warm.`, { who: [p.id], v: v?.id, x, z, because: [ev], w: 4, tale: { kind: 'starfall', tone: 'wonder', hero: p.id, all: true } });
    // (build 40) a star a god sent: its lump is dug out and carried to whoever can work it, at the smithy, or at the village
    // fire where there is none (C.forge); the village's best hands work it there (work.js, 'starwork'). (build 57) It lies
    // half buried, and comes out in steps: the earth dug back round it, the lump worked loose, then lifted. It stays where
    // it fell, in the world and in the picture, until it is lifted; how far the digging has got is kept on it (o.dug: 1 the
    // ring dug, 2 loose), so that if the one digging is called away, or dies, another can take it up (work.js 'stardig').
    const n = S.nodes.find((o) => o.hand && o.star && Math.abs(o.x - x - 0.5) < 0.6 && Math.abs(o.z - z - 0.5) < 0.6);
    if (n && v) {
      if (n.v == null) n.v = v.id;
      if (p.age < ADULT) { note(p, 'It is too heavy for me to lift. The grown-ups will have to dig it out.'); C.postJobs(v); return; }
      const q = starDigger(n);
      if (q && q !== p) { note(p, `${q.name} is digging it out already.`); return; }
      plan(p, 'haul', C.starSteps(p, v, n, e), (n.dug || 0) >= 2 ? 'The sky-iron is loose. Lifting it out.' : 'The sky-iron lies half buried. Digging it out of the ground.');
      n.by = p.id;
    }
  };
  // (build 57) the steps of freeing a fallen star's lump, from as far as the digging has got, and of carrying it in
  const STAR_DIG = 2400, STAR_LOOSE = 1800, STAR_LIFT = 240;
  C.STAR = { dig: STAR_DIG, loose: STAR_LOOSE, lift: STAR_LIFT };
  C.starSteps = (p, v, n, ev = 0) => {
    const f = C.forge(v), d = n.dug || 0, st = [['go', n.x, n.z + 1.1], ['face', n.x, n.z]];
    if (d < 1) st.push(['fx', 'stardig', n.id, 0], ['do', STAR_DIG, 'dig'], ['fx', 'stardug', n.id, 1]);
    if (d < 2) st.push(['fx', 'stardig', n.id, 1], ['do', STAR_LOOSE, 'mine'], ['fx', 'stardug', n.id, 2]);
    st.push(['fx', 'stardig', n.id, 2], ['do', STAR_LIFT, 'lift'], ['fx', 'starlift', n.id, v.id, ev], ['go', f.x, f.z], ['face', f.fx, f.fz], ['fx', 'starin', v.id, ev]);
    return st;
  };
  // Who is at the lump now: the one who last dug at it, while they live and their plan still has it to do.
  const starDigger = (n) => { const q = n.by && C.living(n.by); return q && q.task && q.task.steps.some((s, i) => i >= q.task.i && s[0] === 'fx' && (s[1] === 'stardig' || s[1] === 'starlift') && s[2] === n.id) ? q : null; };
  C.starDigger = starDigger;
  const STAR_SAY = ['Digging the earth back from round the lump of sky-iron.', 'Working the sky-iron loose with a pick.', 'Lifting the sky-iron out of the ground.'];
  // A step begun at the lump: gone already, or somebody else at it, the plan ends; a step already done by somebody else
  // is passed over, and they say whose work it was.
  FX.stardig = (p, id, stage) => {
    const n = S.nodes.find((o) => o.id === id && o.star);
    if (!n) { note(p, 'The sky-iron is gone from where it fell. Someone has lifted it already.'); return false; }
    const q = starDigger(n);
    if (q && q !== p) { note(p, `${q.name} is digging it out already.`); return false; }
    if (n.by && n.by !== p.id && (n.dug || 0) > 0 && !p.task.star) { const o = C.anyone(n.by); note(p, `${o ? o.name : 'Someone'} had begun digging it out. I will finish it.`); }
    p.task.star = n.id; n.by = p.id;
    const d = n.dug || 0;
    if (stage < d) { const i = p.task.i, s = p.task.steps; if (s[i + 1] && s[i + 1][0] === 'do' && s[i + 2] && s[i + 2][0] === 'fx' && s[i + 2][1] === 'stardug') s.splice(i + 1, 2); return; }
    p.say = STAR_SAY[stage];
  };
  FX.stardug = (p, id, level) => {
    const n = S.nodes.find((o) => o.id === id && o.star); if (!n) return false;
    if ((n.dug || 0) < level) { n.dug = level; C.treeRev++; C.dirty.add(IX(Math.floor(n.x), Math.floor(n.z))); }
    note(p, level === 1 ? 'The earth is dug back all round it.' : 'It has come loose of the ground.');
  };
  // Lifted at last: only now is it gone from where it fell, and in their arms.
  FX.starlift = (p, id, vid) => {
    const n = S.nodes.find((o) => o.id === id && o.star), v = village(vid);
    if (!n) { note(p, 'The sky-iron is gone from where it fell. Someone has lifted it already.'); return false; }
    if ((n.dug || 0) < 2 || !v) { note(p, 'It will not come up yet.'); return false; }
    S.nodes.splice(S.nodes.indexOf(n), 1); C.treeRev++; C.dirty.add(IX(Math.floor(n.x), Math.floor(n.z)));
    p.carry = ['star', 1]; v.stock.star = v.stock.star || 0; const f = C.forge(v);
    p.say = `Carrying the sky-iron to ${f.smithy ? 'the smithy' : 'the fire'} at ${v.name}. It wants a smith's hands.`; note(p, p.say);
  };
  // Where sky-iron is worked: the smithy, at its door, or with none the village fire (build 40)
  C.forge = (v) => { const b = built(v, 'smithy')[0]; return b ? { x: b.x + b.w / 2, z: b.z + b.d + 0.45, fx: b.x + b.w / 2, fz: b.z + b.d / 2, smithy: b.id } : { x: v.x + 0.5, z: v.z + 1.7, fx: v.x + 0.5, fz: v.z + 0.5, smithy: 0 }; };
  // the lump set down there, for the work (an older plan: nothing)
  FX.starin = (p, vid, ev) => {
    const v = village(vid); if (!v || !p.carry || p.carry[0] !== 'star') return false; p.carry = null; v.stock.star = (v.stock.star || 0) + 1; const f = C.forge(v);
    v.starEv = emit('skyiron', `${nm(p)} carried the sky-iron to ${f.smithy ? 'the smithy' : 'the fire'} at ${v.name}, for the best hands there to work.`, { who: [p.id], v: v.id, x: p.x, z: p.z, because: [ev], w: 2 }); C.postJobs(v);
  };
}
