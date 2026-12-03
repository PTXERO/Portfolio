// Emberwick Saga: villages, homes, and what people decide to build, where, and why.
// Nothing here is decided by "the village". A building exists because one person grew tired of
// something they lived through, walked out, weighed the ground, and marked a spot for their own reasons.
import { rnd, pick, chance, between, best, dist, clamp, townName, houseName, SHALLOW, SAND, GRASS } from './world.js?b=13';
import { DAY, YEAR, WALKS, HELPS, ADULT, ELDER } from './clock.js?b=13';
import { BUILD } from './build.js?b=13';

export const NAME = { tent: 'a tent', hearth: 'the fire', hut: 'a hut', store: 'a storehouse', field: 'a field', pen: 'a sheep pen', well: 'a well', oven: 'a bread oven', smithy: 'a smithy', loom: 'a weaving shed', shrine: 'a shrine', tower: 'a watchtower', monument: 'a standing stone' };
export const FOOD = ['stew', 'bread', 'meat', 'fish', 'berries', 'grain'];
// What moves somebody to build, said in their own words and in the chronicle's.
const MOTIVE = { tent: 'We need somewhere to sleep tonight', roof: 'I am tired of sleeping under canvas', seed: 'The seed must go in the ground', sheep: 'The sheep keep straying', bread: 'I am sick of porridge', spoil: 'Good food is rotting in the open', water: 'It is too far to walk for water', wolves: 'The wolves will come again', cold: 'Nobody should shiver like this', tools: 'We cannot go on working with worn-out tools', dead: 'The dead deserve a place', glory: 'The old deeds should stand in stone' };
const BECAUSE = { tent: 'needing a roof for the night', roof: 'tired of sleeping under canvas', seed: 'wanting seed in the ground', sheep: 'tired of chasing strays', bread: 'sick of porridge', spoil: 'after watching good food rot', water: 'tired of the long walk for water', wolves: 'after the wolves came', cold: 'after shivering through the cold', tools: 'for want of good tools', dead: 'for the dead', glory: 'so the old deeds would not be forgotten' };
const RANGE = { tent: 7, hut: 12, field: 17, pen: 10, well: 7, oven: 6, store: 9, smithy: 11, loom: 10, shrine: 11, tower: 12, monument: 8 };
// How much each thing about a piece of ground matters, for each kind of building, to this particular person.
const WEIGH = {
  tent: (p) => ({ fire: 1.6, kin: 0.6 * (0.5 + p.g.warm), dry: 0.6, open: 0.5 }),
  hut: (p) => ({ fire: 0.9 * (0.4 + p.g.warm), water: 0.5, kin: 1.3 * (0.3 + p.g.warm), foe: 1.0, dry: 0.7, lean: 0.25 + 0.06 * p.skill.farm, path: 0.4, open: 0.4, edge: 0.9 * (1 - p.g.warm) * (1 - p.g.zest) }),
  field: () => ({ soil: 2.6, water: 0.7, fire: 0.6, open: 1.2, own: 0.5 }),
  pen: () => ({ soil: 0.7, own: 1.0, fire: 0.4, water: 0.4, open: 0.7 }),
  well: () => ({ homes: 1.5, water: 0.7, dry: 0.8, fire: 0.6 }),
  oven: () => ({ fire: 1.0, store: 0.9, homes: 0.5 }),
  store: () => ({ fire: 1.0, homes: 0.8, dry: 1.2, path: 0.6 }),
  smithy: () => ({ away: 1.1, path: 0.6, fire: 0.5, open: 0.4 }),
  loom: () => ({ pen: 0.8, homes: 0.6, fire: 0.5, own: 0.5 }),
  shrine: () => ({ graves: 1.3, place: 0.9, edge: 0.5, open: 0.3 }),
  tower: () => ({ wolf: 1.6, edge: 0.9, open: 0.8 }),
  monument: () => ({ fire: 1.0, path: 1.0, homes: 0.5, place: 0.5 }),
};
const SAY = { fire: 'close to the fire', water: 'near the water', dry: 'on dry ground', kin: (c) => `beside ${c.kin}'s`, foe: (c) => `well away from ${c.foe}`, soil: 'on the best soil to be had', lean: 'on poor ground, leaving the good soil for crops', path: 'beside the path', open: 'where no trees need felling', edge: 'out at the quiet edge',
  homes: 'in the middle of the houses', own: 'near home', store: 'beside the store', pen: 'by the sheep', away: 'well clear of the thatch', wolf: 'on the side the wolves came from', graves: 'by the graves', place: (c) => `at ${c.place}` };

export function installTown(C) {
  const { S, T, FX, emit, nm, calendar, village, think, like, plan, note, gripe, building } = C, L = S.land, N = S.N;
  C.treeRev = 0;
  const built = (v, kind) => S.buildings.filter((b) => b.v === v.id && b.kind === kind && b.prog >= 1);
  const foodOf = (v) => { let n = 0; for (const f of FOOD) n += v.stock[f] || 0; return n; };
  const eaters = (v) => Math.max(1, S.people.reduce((n, p) => n + (p.village === v.id && !p.gone && p.age >= WALKS ? 1 : 0), 0));
  const foodDays = (v) => foodOf(v) / (eaters(v) * 3.05);
  Object.assign(C, { foodOf, foodDays, built, NAME });

  // How far every tile is from open water, in steps: worked out once.
  const dW = new Uint8Array(N * N).fill(255); { const q = []; for (let i = 0; i < N * N; i++) if (L.kind[i] <= SHALLOW) { dW[i] = 0; q.push(i); } for (let h = 0; h < q.length; h++) { const i = q[h], x = i % N, z = (i / N) | 0, d = dW[i] + 1; if (d > 80) continue; if (x > 0 && dW[i - 1] > d) { dW[i - 1] = d; q.push(i - 1); } if (x < N - 1 && dW[i + 1] > d) { dW[i + 1] = d; q.push(i + 1); } if (z > 0 && dW[i - N] > d) { dW[i - N] = d; q.push(i - N); } if (z < N - 1 && dW[i + N] > d) { dW[i + N] = d; q.push(i + N); } } }
  C.distWater = dW;

  // --- founding -------------------------------------------------------------------
  function newVillage(x, z, parent = null) {
    const v = { id: S.next++, name: townName(S, !S.villages.length), x, z, sx: x + 2.5, sz: z + 0.5, founded: S.t, parent: parent ? parent.id : null,
      stock: { wood: 0, stone: 0, ore: 0, thatch: 0, grain: 0, seed: 0, sheaf: 0, stew: 0, bread: 0, berries: 0, meat: 0, fish: 0, water: 0, wool: 0, cloth: 0, tools: 0, coats: 0 }, fuel: 0, pop: 0, head: 0, jobs: [], customs: [], cond: {}, has: {}, rel: {}, gather: null, alert: 0,
      px: x + 6, pz: z + 5, graves: 0, harvested: 0, color: S.villages.length % 6, attacks: 0, firsts: {} };
    while (S.villages.some((u) => u !== v && u.name === v.name)) v.name = townName(S, false);
    S.villages.push(v); return v;
  }
  // Put a building, or the marked ground for one, on the map.
  function raise(v, kind, x, z, done = true, o = {}) {
    const c = BUILD[kind], b = { id: S.next++, kind, v: v.id, x, z, w: c.w, d: c.d, prog: done ? 1 : 0, step: done ? c.steps.length : 0, work: 0, got: { wood: 0, stone: 0, thatch: 0 }, owner: o.owner || 0, why: o.why || '', ev: o.ev || 0, t: S.t, var: Math.floor(rnd(S) * 3), hp: 1, by: {} };
    if (kind === 'field') Object.assign(b, { stage: 'turf', sown: 0, grow: 0, health: 1, weeds: 0, reaped: 0, sheaves: 0, next: 0 });
    for (let dz = 0; dz < c.d; dz++) for (let dx = 0; dx < c.w; dx++) { const i = (z + dz) * N + x + dx; L.occ[i] = c.block ? b.id : -b.id; C.dirty.add(i); }
    const inFoot = (o2) => o2.x >= x && o2.x < x + c.w && o2.z >= z && o2.z < z + c.d;
    for (const t of S.trees) if (inFoot(t)) { t.gone = true; if (!done && t.age >= 10 && !t.stump) b.got.wood += 1; }
    if (S.trees.some((t) => t.gone)) { S.trees = S.trees.filter((t) => !t.gone); C.treeRev++; }
    S.nodes = S.nodes.filter((n) => !inFoot(n));
    S.buildings.push(b); if (done) v.has[kind] = (v.has[kind] || 0) + 1;
    T.flush(); return b;
  }
  function razed(b) { const v = village(b.v); for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) { L.occ[(b.z + dz) * N + b.x + dx] = 0; C.dirty.add((b.z + dz) * N + b.x + dx); } S.buildings.splice(S.buildings.indexOf(b), 1); if (b.prog >= 1 && v.has[b.kind]) v.has[b.kind]--; for (const p of S.people) { if (p.in === b.id) { p.in = 0; p.io = null; } if (p.proj === b.id) p.proj = 0; } T.flush(); }
  // Could a building of this kind stand with its corner at (x, z)?
  function fits(kind, x, z) {
    const c = BUILD[kind], pad = c.gap ?? (c.block ? 1 : 0);
    for (let b = -pad; b < c.d + pad; b++) for (let a = -pad; a < c.w + pad; a++) {
      const tx = x + a, tz = z + b; if (tx < 2 || tz < 2 || tx > N - 3 || tz > N - 3) return false;
      const i = tz * N + tx, k = L.kind[i], edge = a < 0 || b < 0 || a >= c.w || b >= c.d;
      if (L.occ[i] > 0 || (!edge && (L.occ[i] !== 0 || (k !== GRASS && k !== SAND)))) return false;
    }
    return true;
  }
  // The nearest free footprint to the fire, ring by ring: for things nobody much minds the place of.
  function ringSite(v, kind, minR, maxR) { for (let r = minR; r <= maxR; r++) { let spot = null, bs = -1e9; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r || !fits(kind, v.x + dx, v.z + dz)) continue; const s = -(L.wear[(v.z + dz) * N + v.x + dx] > 40 ? 3 : 0) + rnd(S) * 0.5; if (s > bs) { bs = s; spot = [v.x + dx, v.z + dz]; } } if (spot) return spot; } return null; }

  // --- choosing ground ------------------------------------------------------------
  // One person looks over every place the thing could stand and weighs each by what they care about.
  // Returns the spot and, in words, what set it apart from the rest.
  const homes = (v, all = false) => S.buildings.filter((b) => b.v === v.id && BUILD[b.kind].home && (all || b.prog >= 1));
  function chooseSite(p, v, kind) {
    const c = BUILD[kind], W = WEIGH[kind](p), keys = Object.keys(W), maxR = Math.round(Math.min(28, RANGE[kind] + Math.sqrt(v.pop) * 1.6)), minR = kind === 'field' ? 4 : 2;
    const hx = v.x + 0.5, hz = v.z + 0.5, hs = homes(v, true), own = C.home(p), liked = [], foes = [];
    for (const h of hs) { const o = C.living(h.owner); if (!o || o.id === p.id || o.id === p.spouse) continue; const a = (p.rel[o.id]?.a ?? 0) + (C.kin(p, o) ? 0.3 : 0); if (a > 0.3) liked.push([h, o]); else if (a < -0.15) foes.push([h, o]); }
    let mx = hx, mz = hz; if (hs.length) { mx = 0; mz = 0; for (const h of hs) { mx += h.x + 1; mz += h.z + 1; } mx /= hs.length; mz /= hs.length; }
    const tr = new Uint8Array(N * N); for (const t of S.trees) if (t.age >= 3 && !t.stump) tr[T.idx(t.x, t.z)]++;
    const gy = v.gx != null ? [v.gx + 2, v.gz + 1.5] : null, wolf = v.wolf || null;
    const near = (list, cx, cz) => { let bd = 1e9, who = null; for (const [h, o] of list) { const d = dist(h.x + 1, h.z + 1, cx, cz); if (d < bd) { bd = d; who = o; } } return [bd, who]; };
    const feat = (x, z, cx, cz, f) => {
      const dh = dist(cx, cz, hx, hz), i = Math.floor(cz) * N + Math.floor(cx), w = dW[i];
      f.fire = 1 - clamp(dh / maxR); f.edge = clamp(dh / maxR); f.water = 1 - clamp(w / 25); f.dry = clamp(w / 4);
      if (W.kin != null) { const [d, who] = near(liked, cx, cz); f.kin = who ? 1 - clamp(d / 18) : 0; f.kinWho = who; }
      if (W.foe != null) { const [d, who] = near(foes, cx, cz); f.foe = who ? clamp(d / 18) : 0.5; f.foeWho = who; }
      if (W.soil != null || W.lean != null) { let s = 0; for (let b = 0; b < c.d; b++) for (let a = 0; a < c.w; a++) s += L.fert[(z + b) * N + x + a]; f.soil = s / (c.w * c.d * 255); f.lean = 1 - f.soil; }
      if (W.path != null) { let m = 0; for (let b = -2; b < c.d + 2; b++) for (let a = -2; a < c.w + 2; a++) { const j = (z + b) * N + x + a; if (j >= 0 && j < N * N && L.wear[j] > m) m = L.wear[j]; } f.path = m / 255; }
      if (W.open != null) { let n = 0; for (let b = -2; b < c.d + 2; b++) for (let a = -2; a < c.w + 2; a++) { const j = (z + b) * N + x + a; if (j >= 0 && j < N * N) n += tr[j]; } f.open = 1 - clamp(n / 6); }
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
      if (s > ts) { ts = s; top = [x, z]; Object.assign(tf, f); }
    }
    if (!top) return null;
    const ctx = { kin: tf.kinWho?.name, foe: tf.foeWho?.name, place: tf.placeWho?.name };
    const why = keys.map((k) => [k, W[k] * (tf[k] - mean[k] / count)]).filter(([k, d]) => d > 0.03 && (k !== 'kin' || ctx.kin) && (k !== 'foe' || ctx.foe) && (k !== 'place' || ctx.place)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 2).map(([k]) => (typeof SAY[k] === 'function' ? SAY[k](ctx) : SAY[k]));
    return { x: top[0], z: top[1], why, looked: count };
  }
  Object.assign(C, { raise, razed, fits, ringSite, chooseSite, homes });

  function begin() {
    // The party: three couples (one with a child, one with a babe in arms, one expecting), a young woman, a young man and an elder.
    const houses = [houseName(S), houseName(S), houseName(S), houseName(S)], folk = [], heads = [];
    const mk = (o) => { const p = C.newPerson({ village: 0, ...o }); folk.push(p); return p; };
    for (let i = 0; i < 3; i++) {
      const a = mk({ sex: 'f', age: between(S, 19, 33), family: houses[i] }), b = mk({ sex: 'm', age: between(S, 20, 36), family: houses[i] });
      a.spouse = b.id; b.spouse = a.id; like(a, b, 0.7); like(b, a, 0.7); a.hh = b.hh = b.id; heads.push(b);
      if (i < 2) { const c = mk({ age: i ? between(S, 0.3, 0.9) : between(S, 5, 12), family: houses[i], mother: a.id, father: b.id }); a.kids.push(c.id); b.kids.push(c.id); c.hh = b.id; }
      else a.preg = { father: b.id, due: S.t + between(S, 25, 70) * DAY, told: true };
    }
    const w = mk({ sex: 'f', age: between(S, 17, 24), family: houses[3] }), m = mk({ sex: 'm', age: between(S, 17, 26), family: houseName(S) }), e = mk({ age: between(S, 56, 63), family: houses[3] });
    e.skill.lore = 7; w.hh = e.hh = w.id; m.hh = m.id; heads.push(w, m); like(w, e, 0.5); like(e, w, 0.5);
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
    for (let i = 0; i < 4; i++) C.spawn('sheep', v.px + between(S, -2, 2), v.pz + between(S, -2, 2), { v: v.id });
    // Deer in the woods, and one wolf pack well away from the first fire.
    const groves = S.trees.filter((t, i) => i % 23 === 0 && dist(t.x, t.z, v.x, v.z) > 18).slice(0, 7); S.groves = groves.map((g) => [g.x, g.z]);
    for (const g of groves) for (let i = 0; i < 3; i++) C.spawn('deer', g.x + between(S, -2, 2), g.z + between(S, -2, 2), { hx: g.x, hz: g.z });
    const den = best(S.trees.filter((t, i) => i % 11 === 0), (t) => Math.min(dist(t.x, t.z, v.x, v.z), 60)); if (den) C.spawnPack(den.x, den.z, 3);
    C.oldTales(folk);                                                        // what they carried over the hills in their heads
    v.firsts.fire = emit('founding', `${folk.length} people came over the hills with what they could carry. ${nm(head)} chose where to stop: ${why.join(', and ')}. They called the place ${v.name}.`, { who: [head.id], v: v.id, x: v.x, z: v.z, w: 5, tale: { kind: 'founding', tone: 'wonder', hero: head.id, n: folk.length, x: v.name } });
    for (const p of folk) note(p, p === head ? `This is the place: ${why[0]}.` : `${head.name} says this is the place.`);
    C.weatherDaily(); C.postJobs(v);
    folk.forEach((p, i) => { if (p.age >= WALKS) C.wake(p, S.ms + 800 + i * 900); });
  }
  C.begin = begin; C.newVillage = newVillage;

  // --- homes ----------------------------------------------------------------------
  const dwellers = (b) => S.people.filter((p) => p.home === b.id && !p.gone).length;
  const household = (p) => S.people.filter((q) => !q.gone && q.village === p.village && (q === p || q.id === p.spouse || (q.hh && q.hh === p.hh) || (q.age < ADULT && (q.mother === p.id || q.father === p.id || q.guardian === p.id || q.mother === p.spouse || q.father === p.spouse))));
  function rehouse(v) {                                                     // put the homeless under any roof with room; returns how many are still without
    const hs = homes(v); let out = 0;
    for (const p of C.members(v)) {
      if (p.home && hs.some((b) => b.id === p.home)) continue; p.home = 0;
      const sp = C.living(p.spouse), par = C.living(p.mother) || C.living(p.father) || C.living(p.guardian);
      const want = (sp && sp.home && sp.village === v.id ? sp.home : 0) || (p.age < ADULT && par && par.village === v.id ? par.home : 0);
      const b = hs.find((h) => h.id === want && dwellers(h) < BUILD[h.kind].cap + 2) || (p.age < ADULT || p.age > ELDER ? best(hs.filter((h) => dwellers(h) < BUILD[h.kind].cap), (h) => -dwellers(h)) : null);
      if (b) p.home = b.id; else out++;
    }
    return out;
  }
  // A finished home goes to whoever built it, and everyone of their household.
  function moveIn(v, b) {
    const who = C.living(b.owner); if (!who || who.village !== v.id) { rehouse(v); return null; }
    const old = new Set(); for (const p of household(who)) { if (p.home) old.add(p.home); p.home = b.id; p.hh = who.hh || who.id; p.lk++; }
    if (b.kind === 'hut') for (const id of old) { const h = building(id); if (h && h.kind === 'tent' && !dwellers(h)) razed(h); }      // strike the empty tent
    return who;
  }
  Object.assign(C, { rehouse, moveIn, dwellers, household });

  // --- projects: a gripe that has built up far enough makes somebody act ------------
  const WANT = [
    ['tent', 'tent', (p, v, X) => !C.home(p)],
    ['roof', 'hut', (p, v, X) => X.homes < X.homeLimit && (!C.home(p) || C.home(p).kind !== 'hut' || dwellers(C.home(p)) > BUILD.hut.cap || (p.spouse && C.home(p).owner !== p.id && C.home(p).owner !== p.spouse))],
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
  ];
  // How much ground the village needs under corn: a year of meals and a margin, at what a bed gave last time.
  const fieldsWanted = (v) => Math.ceil(v.pop * 3.05 * 365 * 1.2 / (12 * (v.perBed || 130))) + Math.min(3, v.hungerYears || 0) + (C.says(v, 'store') || C.says(v, 'bread') || C.says(v, 'seed') ? 1 : 0);      // a village that says "sow more than you need" does
  C.fieldsWanted = fieldsWanted;
  C.projects = (p, v, add, c) => {
    const mine = p.proj && building(p.proj); if (mine && mine.prog < 1) return; p.proj = 0;
    let X = null;
    for (const [k, kind, ok] of WANT) {
      const gr = p.gripe[k] || 0; if (gr < 1) continue;
      if (!X) { X = { doy: c.doy, kinds: {}, homes: 0, other: 0, fields: 0, fieldSites: 0, sheep: S.animals.reduce((n, a) => n + (a.type === 'sheep' && a.v === v.id && !a.gone ? 1 : 0), 0), homeLimit: Math.max(2, Math.ceil(v.pop / 4)), limit: 1 + Math.floor(v.pop / 9) }; for (const b of S.buildings) { if (b.v !== v.id) continue; if (b.kind === 'field') { X.fields++; if (b.prog < 1) X.fieldSites++; } else if (b.prog < 1) { X.kinds[b.kind] = 1; if (b.kind === 'hut') X.homes++; else if (b.kind !== 'tent' && b.kind !== 'hearth') X.other++; } } }
      if (!ok(p, v, X)) continue;
      add(0.55 + 0.25 * gr, `mark out ground for ${NAME[kind]}`, () => propose(p, v, kind, k), MOTIVE[k].charAt(0).toLowerCase() + MOTIVE[k].slice(1));
    }
  };
  function propose(p, v, kind, k) {
    const s = chooseSite(p, v, kind), c = BUILD[kind];
    if (!s) { p.gripe[k] *= 0.6; note(p, `There is nowhere fit for ${NAME[kind]}.`); return false; }
    plan(p, 'found', [['go', s.x + c.w / 2, s.z + c.d + 0.5], ['face', s.x + c.w / 2, s.z], ['do', kind === 'tent' ? 45 : 200, 'hammer'], ['fx', 'mark', kind, s.x, s.z, k, s.why]], `${MOTIVE[k]}. I looked at ${s.looked} places. The one ${s.why[0] || 'that will do'} is best.`);
  }
  FX.mark = (p, kind, x, z, k, why) => {
    const v = village(p.village); if (!fits(kind, x, z)) { note(p, 'Someone has taken the ground I wanted.'); return false; }
    const first = !v.firsts['plan_' + kind]; v.firsts['plan_' + kind] = 1;
    const ev = emit('plan', `${nm(p)}, ${BECAUSE[k]}, marked out ground for ${NAME[kind]}${why.length ? `: ${why.join(' and ')}` : ''}.`, { who: [p.id], v: v.id, x, z, because: [p.gev?.[k], k === 'roof' ? v.cond.crowd : 0], w: first && kind !== 'tent' ? 2 : 1 });
    const b = raise(v, kind, x, z, false, { owner: p.id, why: why.join(' and '), ev }); b.gripe = k;
    p.proj = b.id; p.gripe[k] = 0; if (BUILD[kind].home) for (const q of household(p)) { q.gripe[k] = 0; if (q.age >= ADULT) q.proj = b.id; }
    if (kind === 'monument') v.lastStone = S.t;
    if (kind === 'pen') { v.px = x + 2; v.pz = z + 1.5; }
    C.postJobs(v);
  };
  // How much somebody cares about work on another person's building: kin and friends turn out for each other.
  C.cares = (p, job) => {
    if (job.owner === p.id || job.owner === p.spouse) return 1.5;
    const o = C.living(job.owner); if (!o) return 1;
    return clamp(1 + 0.5 * (p.rel[o.id]?.a ?? 0) + (C.kin(p, o) ? 0.25 : 0) + (job.gripe && (p.gripe[job.gripe] || 0) > 0.4 ? 0.15 : 0), 0.55, 1.5);
  };

  // --- people being people ----------------------------------------------------------
  const rel = (v, u, d) => { v.rel[u.id] = clamp((v.rel[u.id] ?? 0) + d, -1, 1); };
  function feudCheck(v, u, ev = 0) {
    const key = `feud${Math.min(v.id, u.id)}_${Math.max(v.id, u.id)}`, r = Math.min(v.rel[u.id] ?? 0, u.rel[v.id] ?? 0); if (!S.firsts) S.firsts = {};
    if (r < -0.5 && !S.firsts[key]) S.firsts[key] = emit('feud', `${v.name} and ${u.name} are no longer on speaking terms.`, { v: v.id, x: (v.x + u.x) / 2, z: (v.z + u.z) / 2, because: [ev], w: 4, tale: { kind: 'feud', tone: 'sorrow', name: v.name, x: u.name, also: [u.id] } });
    else if (r > 0.05 && S.firsts[key]) { emit('peace', `${v.name} and ${u.name} have made their peace.`, { v: v.id, because: [S.firsts[key], ev], w: 3 }); S.firsts[key] = 0; }
  }
  function brawl(p, q, ev = 0) {
    const shared = S.events.filter((e) => e.who.includes(p.id) && e.who.includes(q.id)).pop();
    const e = emit('brawl', `${p.name} and ${q.name} came to blows.`, { who: [p.id, q.id], v: p.village, x: p.x, z: p.z, because: [ev, shared?.id, p.th.find((t) => t[1] < -0.1 && t[3])?.[3]], w: 2, place: p.village !== q.village ? 'Quarrel Stone' : null });
    C.wound(p, between(S, 0.1, 0.45), 'in a fight', e); C.wound(q, between(S, 0.1, 0.45), 'in a fight', e); like(p, q, -0.3); like(q, p, -0.35);
    if (p.village !== q.village) { const v = village(p.village), u = village(q.village); rel(v, u, -0.25); rel(u, v, -0.25); feudCheck(v, u, e); }
    return e;
  }
  Object.assign(C, { brawl: (p, q, ev) => brawl(p, q, ev), feudCheck, rel });
  C.betroth = (p, q) => {
    const v = village(p.village); if (v.gather) return;
    p.betrothed = q.id; q.betrothed = p.id; const h = S.t % DAY, at = Math.floor(S.t / DAY) * DAY + (h < 12 ? 17 : 41);
    v.gather = { kind: 'wedding', a: p.id, b: q.id, at, until: at + 4, ev: 0, say: `Celebrating the wedding of ${p.name} and ${q.name}.` };
    note(p, `${q.name} and I are to be wed.`); note(q, `${p.name} and I are to be wed.`);
  };
  function marry(v) {
    const g = v.gather, p = C.living(g.a), q = C.living(g.b); if (!p || !q) return;
    p.spouse = q.id; q.spouse = p.id; p.betrothed = q.betrothed = 0; like(p, q, 0.3); like(q, p, 0.3); think(p, 'wed', 0.25, 40 * DAY); think(q, 'wed', 0.25, 40 * DAY);
    const cross = p.village !== q.village;
    if (cross) { const u = village(q.village), mover = rehouse(v) <= rehouse(u) ? q : p, to = village(mover === q ? p.village : q.village), from = village(mover.village); mover.village = to.id; mover.home = 0; mover.joined = S.t; from.pop = C.members(from).length; to.pop = C.members(to).length; rel(v, u, 0.25); rel(u, v, 0.25); feudCheck(v, u); }
    const hp = C.home(p), hq = C.home(q); if (hp && dwellers(hp) < BUILD[hp.kind].cap) q.home = hp.id; else if (hq && dwellers(hq) < BUILD[hq.kind].cap) p.home = hq.id;
    q.hh = p.hh = p.hh || p.id; gripe(p, 'roof', 0.6); gripe(q, 'roof', 0.6);                 // a new household wants its own roof
    const first = !v.firsts.wedding;
    const e = emit('wedding', `${nm(p)} and ${nm(q)} were wed${cross ? `, joining ${village(p.village).name} and ${q.family}'s people` : ''}${first ? `: the first wedding at the fire of ${v.name}` : ''}.`, { who: [p.id, q.id], v: v.id, x: v.x, z: v.z, w: cross || first ? 3 : 2, tale: first ? { kind: 'wedding', tone: 'glory', hero: p.id, x: q.name, y: v.name } : null });
    v.firsts.wedding = v.firsts.wedding || e;
    if (v.customs.some((c) => c.b === 'love-soil')) for (const b of built(v, 'field')) b.health = Math.min(1.3, b.health + 0.05);
    return e;
  }
  C.marry = marry;
  C.breakdown = (p, v) => {
    p.low = (p.low || 0) + 1; const because = p.th.filter((t) => t[1] < -0.08 && t[3]).map((t) => t[3]);
    const foe = best(S.people.filter((q) => q.id !== p.id && (p.rel[q.id]?.a ?? 0) < -0.3 && dist(q.x, q.z, p.x, p.z) < 12 && q.age >= ADULT), (q) => -(p.rel[q.id].a));
    if (foe && p.g.nerve > 0.5) return brawl(p, foe);
    const other = best(S.villages.filter((u) => u.id !== v.id && u.pop > 2 && (v.rel[u.id] ?? 0) > -0.3), (u) => -dist(u.x, u.z, v.x, v.z));
    if (p.low >= 4 && !p.spouse && !p.kids.some(C.living) && p.id !== v.head) {
      p.low = 0;
      if (other) { emit('leaving', `${nm(p)} could bear ${v.name} no longer and left for ${other.name}.`, { who: [p.id], v: v.id, because, w: 2 }); p.home = 0; p.village = other.id; p.joined = S.t; v.pop = C.members(v).length; other.pop = C.members(other).length; return plan(p, 'settle', [['go', other.sx, other.sz], ['fx', 'join', other.id]], `Leaving ${v.name} behind.`); }
      emit('leaving', `${nm(p)} walked out of ${v.name} one morning and did not come back.`, { who: [p.id], v: v.id, because, w: 2 });
      S.dead[p.id] = { id: p.id, name: p.name, family: p.family, sex: p.sex, born: p.born, died: S.t, age: p.age, mother: p.mother, father: p.father, spouse: 0, kids: p.kids, village: p.village, epithet: p.epithet, cause: 'left', g: p.g, renown: p.renown, role: p.role, dead: true, left: true };
      C.halt(p); p.gone = true; p.wake = 0; C.sweep = true; v.pop = C.members(v).length; return;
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
    if (v.head === p.id && v.pop > 0) { const h = best(C.adults(v).filter((q) => !q.gone), (q) => q.renown + q.age * 0.04 + q.g.wit); if (h) { v.head = h.id; emit('head', `${v.name} now looks to ${nm(h)}.`, { who: [h.id], v: v.id, because: [e], w: 2 }); } }
    for (const b of S.buildings) if (b.owner === p.id) { const heir = C.living(p.spouse) || best(household(p).filter((q) => q !== p && q.age >= ADULT), (q) => q.age); b.owner = heir ? heir.id : 0; }
    if (v.pop === 0) emit('abandoned', `The last fire of ${v.name} went out.`, { v: v.id, x: v.x, z: v.z, because: [e], w: 5 });
    C.sweep = true;
  };

  // --- the village, once a day: what has changed that people will notice ---------------
  function townDaily(v) {
    v.pop = C.members(v).length; if (!v.pop) return;
    const st = v.stock, cal = calendar(), days = foodDays(v), se = cal.season, W = S.weather;
    v.treesNear = 0; v.woods = 0; for (const t of S.trees) if (!t.stump) { const dx = Math.abs(t.x - v.x), dz = Math.abs(t.z - v.z); if (dx < 46 && dz < 46) { v.woods++; if (dx < 22 && dz < 22) v.treesNear++; } }
    // conditions, each remembered as the event that began it
    if (days < 3 && S.t - v.founded > 3 * DAY && !v.cond.famine) v.cond.famine = emit('famine', `${v.name} is going hungry.`, { v: v.id, because: [v.cond.blight, v.cond.drought, se === 3 ? S.winterEv : 0, v.cond.crowd], w: 3 });
    else if (days > 10 && v.cond.famine) { emit('relief', `The hunger in ${v.name} has passed.`, { v: v.id, because: [v.cond.famine], w: 2 }); v.cond.famine = 0; }
    if (v.cond.famine && foodOf(v) < 1 && st.seed >= 1) { st.grain += st.seed; st.seed = 0; emit('seedcorn', `${v.name} ate its seed corn.`, { v: v.id, because: [v.cond.famine], w: 3 }); }
    if (v.cond.fever && !C.members(v).some((p) => p.sick)) v.cond.fever = 0;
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
    if (cal.doy >= 330 || cal.doy <= 95) { const fields = S.buildings.filter((b) => b.v === v.id && b.kind === 'field').length; if (fields < fieldsWanted(v)) for (const p of farmers) { gripe(p, 'seed', 0.5); if (p.gripe.seed >= 1) note(p, `${fields} fields will not feed ${v.pop} of us. We need ${fieldsWanted(v)}.`); } }
    // feast days
    const fest = C.festivalToday(v);
    if (fest && !v.gather && days > 6) {
      // A feast outlives its reason: when nobody there carries the tale any more, the day is still kept.
      const at = cal.day * DAY + 17, ft = S.tales.find((t) => t.id === fest.tale), known = !!ft && !ft.lost && S.people.some((p) => !p.gone && p.village === v.id && p.lore[ft.id]);
      v.gather = { kind: 'festival', at, until: at + 4.5, tale: fest.tale, name: fest.name, say: `Keeping ${fest.name}.`, ev: emit('festival', known ? `${v.name} keeps ${fest.name} tonight.` : `${v.name} keeps ${fest.name} tonight, though nobody there can say any more what it is for.`, { v: v.id, because: [ft?.ev], w: 2 }) }; for (const u of S.villages) if (u.id !== v.id && (u.rel[v.id] ?? 0) > 0.3 && u.pop > 3) guests(u, v);
    }
    if (W.dry >= 18 && C.believes(v, 'feast-rain') && !v.gather && days > 10 && S.droughtFeast !== S.cond?.drought) { const at = cal.day * DAY + 17; S.droughtFeast = S.cond?.drought; v.gather = { kind: 'feast', at, until: at + 4, say: 'Feasting to call the rain.', ev: emit('feast', `${v.name} feasts tonight to call the rain, as they believe they must.`, { v: v.id, because: [S.cond?.drought], w: 2 }) }; }
    // coats to those without, sheep in spring, and whether it is time for some to leave
    for (const p of C.members(v)) if (p.age >= WALKS && p.coat <= 0 && st.coats >= 1 && (se >= 2 || W.base < 8)) { st.coats--; p.coat = 1; p.lk++; note(p, 'A new coat, and not before time.'); }
    if (cal.doy === 5) for (let i = 0; i < Math.min(Math.ceil(flock.length / 2), 14 - flock.length); i++) C.spawn('sheep', v.px, v.pz, { v: v.id });
    if (cal.doy === 40) for (const a of flock) a.shorn = false;
    if (v.cond.famine && days < 1 && flock.length) { flock[0].gone = true; C.sweep = true; st.meat += 40; emit('slaughter', `${v.name} killed a ewe for the pot.`, { v: v.id, because: [v.cond.famine], w: 1 }); }
    if (cal.day % 30 === v.id % 30) found(v, over);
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
  C.townDaily = townDaily;
  function guests(u, host) { for (const p of C.adults(u).filter((q) => !q.spouse && q.age < 40).slice(0, 3)) plan(p, 'trade', [['go', ...C.seat(p, host, 3)], ['do', 7200, 'dance'], ['fx', 'visit'], ['do', 1800, 'cheer'], ['fx', 'visit'], ['go', u.sx, u.sz]], `Walking to ${host.name} for the festival.`); }
  function thefts(v, days) {
    if (days > 6 || foodOf(v) < 5) return;
    const t = best(C.adults(v).filter((p) => p.g.honest < 0.36 && p.need.food < 0.5 && !(C.believes(v, 'sky-thieves') && p.g.nerve < 0.6)), (p) => -p.g.honest); if (!t || !chance(S, 0.08)) return;
    let got = 0; for (const f of ['bread', 'meat', 'fish', 'grain', 'berries']) { const k = Math.min(12 - got, Math.floor(v.stock[f])); v.stock[f] -= k; got += k; } C.settle(t); t.need.food = 1; for (const id of t.kids) { const k = C.living(id); if (k) { C.settle(k); k.need.food = 1; } }
    const witness = chance(S, 0.35) && best(C.adults(v).filter((p) => p.id !== t.id), (p) => p.g.nerve + rnd(S));
    if (witness) {
      const e = emit('theft', `${witness.name} caught ${t.name} taking food from the store by night.`, { who: [t.id, witness.id], v: v.id, because: [v.cond.famine], w: 2 }); t.thief = true;
      const hard = C.believes(v, 'sky-thieves') ? 2 : 1; for (const q of C.adults(v)) if (q.id !== t.id) like(q, t, -0.22 * hard); think(t, 'shamed', -0.2 * hard, 20 * DAY, e);
    } else { const e = emit('theft', `Food went missing from the store in ${v.name}.`, { v: v.id, because: [v.cond.famine], w: 1 }); C.rumour(v, t, e, 'Food went missing from the store.'); }
  }
  // When a village is full, the restless leave to start another.
  function found(v, crowd) {
    if (v.pop < 22 || S.villages.filter((u) => u.pop > 0).length >= 5 || S.people.some((p) => p.settling) || S.t - (v.lastSplit || 0) < YEAR) return;
    if (v.pop < 30 && crowd < 2 && foodDays(v) > 30) return;
    // Nobody sets out with empty sacks: they wait until the harvest is in and there is seed corn to carry, unless hunger drives them.
    const doy = calendar().doy; if ((doy < 200 || doy > 320 || v.stock.seed < 200) && !v.cond.famine) return;
    const site = S.sites.find((s) => S.villages.every((u) => u.pop === 0 || dist(u.x, u.z, s.x, s.z) > 30) && dist(s.x, s.z, v.x, v.z) < 75 && L.occ[s.z * N + s.x] === 0 && T.path(v.sx, v.sz, s.x + 0.5, s.z + 0.5).length > 2); if (!site) return;
    const lead = best(C.adults(v).filter((p) => p.age < 42 && p.id !== v.head && p.spouse !== v.head && !p.sick), (p) => p.g.nerve + p.g.zest + (C.home(p)?.kind === 'hut' ? 0 : 0.6) - (p.kids.length > 2 ? 0.5 : 0)); if (!lead) return;
    const party = [lead], take = (p) => { if (p && !party.includes(p) && p.village === v.id && p.id !== v.head) party.push(p); };
    take(C.living(lead.spouse)); lead.kids.forEach((id) => { const k = C.living(id); if (k && k.age < ADULT) take(k); });
    for (const p of C.adults(v).filter((q) => q.age < 46).sort((a, b) => ((lead.rel[b.id]?.a ?? 0) - (lead.rel[a.id]?.a ?? 0)) || a.id - b.id)) { if (party.filter((q) => q.age >= ADULT).length >= Math.min(8, Math.floor(v.pop / 3.2))) break; if ((lead.rel[p.id]?.a ?? 0) < -0.1 || p.spouse === v.head) continue; take(p); take(C.living(p.spouse)); p.kids.forEach((id) => { const k = C.living(id); if (k && k.age < ADULT) take(k); }); }
    if (party.filter((p) => p.age >= ADULT).length < 4) return;
    const u = newVillage(site.x, site.z, v); u.why = v.cond.crowd || v.cond.famine || 0; v.lastSplit = S.t; u.rel[v.id] = 0.6; v.rel[u.id] = 0.6; u.customs = JSON.parse(JSON.stringify(v.customs.filter((c) => c.k !== 'taboo')));
    const share = party.length / v.pop; for (const k in v.stock) { const n = Math.floor(v.stock[k] * share * 0.9); v.stock[k] -= n; u.stock[k] = n; }
    const flock = S.animals.filter((a) => a.type === 'sheep' && a.v === v.id && !a.gone); for (const a of flock.slice(0, Math.floor(flock.length * share))) { C.halt(a); a.v = u.id; a.x = site.x + 2; a.z = site.z + 2; }
    for (const p of party) { p.settling = u.id; p.proj = 0; if (p.age >= WALKS) plan(p, 'settle', [['go', site.x + 0.5 + between(S, -2, 2), site.z + 2 + between(S, 0, 2)], ['fx', 'settle', u.id]], `Leaving ${v.name} to start again at a new fire.`); }
    emit('exodus', `${nm(lead)} and ${party.length - 1} others packed what they could carry and left ${v.name} to found a new village.`, { who: [lead.id], v: v.id, because: [u.why], w: 3 });
  }
  // Arriving at the new ground: the leader rings a fire, and every household pitches its own tent where it likes.
  FX.settle = (p, vid) => {
    const v = village(vid); if (!v || v.settled) { if (v) { p.village = v.id; p.home = 0; } return; }
    v.settled = true; const folk = S.people.filter((q) => q.settling === vid && !q.gone); for (const q of folk) { q.village = v.id; q.home = 0; q.joined = S.t; delete q.settling; if (q.age >= ADULT && (!q.spouse || q.sex === 'm' || !C.living(q.spouse))) { q.hh = q.id; q.gripe.tent = 2; } C.look(q, v, true); }
    for (const q of folk) { const sp = C.living(q.spouse); if (sp && sp.hh) q.hh = sp.hh; else if (q.age < ADULT) { const par = C.living(q.father) || C.living(q.mother) || C.living(q.guardian); if (par) q.hh = par.hh || par.id; } }
    const from = village(v.parent); v.pop = folk.length; if (from) { from.pop = C.members(from).length; rehouse(from); }
    const hearth = raise(v, 'hearth', v.x, v.z, false, { owner: p.id, why: 'where the party stopped' }); p.proj = hearth.id;
    v.head = p.id; p.renown += 3;
    v.firsts.fire = emit('founding', `${nm(p)} led ${folk.length} people out of ${from ? from.name : 'the wild'} and chose the ground for the first fire of ${v.name}.`, { who: [p.id], v: v.id, x: v.x, z: v.z, because: [v.why], w: 5, tale: { kind: 'founding', tone: 'wonder', hero: p.id, n: folk.length, x: v.name, heard: from ? [from.id] : [] } });
    C.postJobs(v);
  };
  FX.join = (p, vid) => { const v = village(vid); p.village = vid; v.pop = C.members(v).length; if (!rehouse(v)) return; if (!C.home(p) && p.age >= ADULT) { p.hh = p.hh || p.id; gripe(p, 'tent', 2); } C.look(p, v, true); };
  FX.sulk = (p) => { think(p, 'alone', 0.12, 4 * DAY); };
  FX.star = (p) => { p.renown += 2; };
}
