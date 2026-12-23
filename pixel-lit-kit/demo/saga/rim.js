// Emberwick (build 65.1): settlements past the rim, in a simple form; and a settlement's way of life as a reason to found.
// A world of the second land only (S.gen 2): nothing here runs, and nothing is added to the world, in the first land.
//
// THE WAY OF LIFE AS A REASON. What a settlement lacks, or whom it has, can send founders out as well as crowding can:
//   lack    what its people need and the land about it no longer gives: wood (too few grown trees within easy reach,
//           far.js's own reckoning), stone (little rock left within reach, town.js rockLeft), its fields (the harvest
//           fell short twice or more in two years), water for its fishers (none within 60 m of its fire)
//   spread  people of another way of life than the settlement's own (its lean, standing.js): fishers in a farming place,
//           herders, farmers in a fishing one, three or more of them, each one whose own hours lean that way
// Ground that has what is wanted (open water, open grass, dark soil, a wood, stone: read off the ground itself) weighs
// more when a party's ground is chosen, and the reason is said on the trip ("there is open water to fish there for the
// three fishers of Emberwick"), at the fire ("There is free ground past the rim to the west, to fish the open water Wil
// saw there"), on the party's leaving and on the founding. The daughter keeps it (v.spec): its first work leans that way
// when its own hours do not lean yet (works.js), and once a season, with that good to spare by its own needs, it sends
// some back to the settlement it came from (works.js, a 'specgift', carried there by one of its own).
//
// PAST THE RIM. Where no ground in the valley lies 75 m from every fire, a party may make for ground past the rim that one
// of its people remembers a scout seeing there (far.js S.far.pc), 75 m from every fire and not held by another party. A
// scout walks out to it and back and tells of it (town.js, as any trip); the party packs, walks out to the rim and on to
// the ground, and as each reaches it they are of the new settlement: they leave the valley's record of the living as those
// who walked away do (S.dead, left: true), with rim: the settlement's id. The fire is lit when the leader comes (or, if the
// leader never does, twelve hours on by the first there). The settlement is then kept as a record, not lived hour by
// hour: S.rim [R], R: { id, name, named, tongue, parent, trip, k (the far piece), side, x, z (its fire, past the rim), ex,
//   ez (where the valley's edge is crossed), m (metres past the rim), t (the party left), lit (the fire lit), ev (the
//   founding line), went (the leaving's line), spec, folk ([[id, sex, age]] as each came), stock (what they carried),
//   known ({ t, n, born, died ([[id, year]]), by, ev, gift }: the last word that came back; null until any came), vAt (a
//   visit last set out), gone (when it was found that nobody reached it) }
// Its life is reckoned, not watched, by fixed rules (rimLife below, the same every time from its founders and the world's
// seed): each year every one there may die (by their age), and a grown woman under 42 may bear a child where a grown man
// lives. Nobody in the valley sees it happen. What the valley knows of it is what the party said as it left and what
// comes back: once a year in summer one of its kin in the valley (else a friend of one who went) walks out to it, stays an
// hour, and comes home with the count as it is that year and a gift of its way of life's good (fish, wool, grain, wood or
// stone: two for each grown one there, twenty at most), which goes into the store at home. The counts the page shows for
// a settlement past the rim are that last word, said as such.
import { dist, clamp, WATER, SHALLOW, ROCK, GRASS } from './world.js?b=73';
import { DAY, YEAR, ADULT, WALKS } from './clock.js?b=73';
import { num } from './legends.js?b=73';
import { CH, farKey } from './land.js?b=73';
import { farTrees, grownOf } from './far.js?b=73';

export const RIM = { REACH: 160, STAND: 40, VISIT: [100, 280], GIFT: 2, GIFT_MAX: 20, LEAD_WAIT: 12 };
// the ways of life and goods a settlement can want, as said
export const SPEC = {
  water: { noun: 'open water to fish', to: 'fish the open water', folk: 'fishers', job: 'fish', I: 'I fish', good: 'fish', near: 'by it' },
  flock: { noun: 'open grass to graze', to: 'graze a flock on the open grass', folk: 'herders', job: 'herd', I: 'I herd sheep', good: 'wool', near: 'about it' },
  fields: { noun: 'dark soil to plough', to: 'plough the dark soil', folk: 'farmers', job: 'farm', I: 'I farm', good: 'grain', near: 'about it' },
  wood: { noun: 'wood to cut', to: 'cut the wood', good: 'wood', near: 'about it' },
  stone: { noun: 'stone to quarry', to: 'quarry the stone', good: 'stone', near: 'about it' },
};
export const SPREAD_LEAST = 3;               // grown ones of another way of life than the settlement's, to send them out for it
export const STONE_LOW = 60;                 // rock left within reach (town.js rockLeft) under which a settlement wants stone
// what ground has of each, read off it: valley ground (a place in the valley) and a far piece's
export const HAS = { water: 6, wood: 30, soil: 0.6, open: 12, stone: 4, farWater: 30, farGood: 150, farWood: 30, farRock: 40 };

// --- the life of a settlement past the rim, reckoned (pure: the page and the checker reckon the same) ----------------------
const h01 = (seed, a, b, c) => {
  let h = Math.imul((seed | 0) ^ 0x27d4eb2d, 0x9e3779b1) ^ Math.imul((a | 0) + 0x632be5ab, 0x85ebca6b) ^ Math.imul((b | 0) + 0x1b873593, 0xcc9e2d51) ^ Math.imul((c | 0) + 0x68e31da4, 0x165667b1);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296;
};
export const dieOdds = (a) => (a < 2 ? 0.06 : a < 16 ? 0.01 : a < 45 ? 0.008 : a < 60 ? 0.025 : 0.05 + (a - 60) * 0.01);
export const BEAR = 0.3;
// folk: [[id, sex, age]] as they came; years: whole years since the fire was lit -> { live: [[id (0: born there), sex, age]],
// born (all born there), died: [[id (0: born there), year]] }
export function rimLife(seed, rid, folk, years) {
  let live = folk.map(([id, sex, age]) => [id, sex, age]), born = 0; const died = [];
  for (let y = 1; y <= years; y++) {
    const next = [];
    live.forEach((q, i) => { q[2] += 1; if (h01(seed, rid, y, i + 1) < dieOdds(q[2])) died.push([q[0], y]); else next.push(q); });
    const man = next.some((q) => q[1] === 'm' && q[2] >= ADULT), kids = [];
    next.forEach((q, i) => { if (man && q[1] === 'f' && q[2] >= 18 && q[2] < 42 && h01(seed, rid, y, 1000 + i) < BEAR) kids.push([0, h01(seed, rid, y, 2000 + i) < 0.5 ? 'f' : 'm', 0]); });
    born += kids.length; live = next.concat(kids);
  }
  return { live, born, died };
}
// (build 67) the same reckoning, keeping who bore each one born there (the take-up makes them living people: town.js
// rimTakeUp): { live: [{ id (0: born there), sex, age, y (the year born there, 0: came), mum (her entry, or null) }], died:
// [{ id, y, e }] }. Its counts are rimLife's to the one (the same draws in the same order).
export function rimLifeKin(seed, rid, folk, years) {
  let live = folk.map(([id, sex, age]) => ({ id, sex, age, y: 0, mum: null })); const died = [];
  for (let y = 1; y <= years; y++) {
    const next = [];
    live.forEach((q, i) => { q.age += 1; if (h01(seed, rid, y, i + 1) < dieOdds(q.age)) died.push({ id: q.id, y, e: q }); else next.push(q); });
    const man = next.some((q) => q.sex === 'm' && q.age >= ADULT), kids = [];
    next.forEach((q, i) => { if (man && q.sex === 'f' && q.age >= 18 && q.age < 42 && h01(seed, rid, y, 1000 + i) < BEAR) kids.push({ id: 0, sex: h01(seed, rid, y, 2000 + i) < 0.5 ? 'f' : 'm', age: 0, y, mum: q }); });
    live = next.concat(kids);
  }
  return { live, died };
}
// the good a settlement past the rim sends with a visitor, and how much (two for each grown one there, twenty at most)
export const giftOf = (R, live) => { const k = R.spec ? R.spec.k : 'fields'; return [SPEC[k].good, Math.min(RIM.GIFT_MAX, RIM.GIFT * live.filter((q) => q[2] >= ADULT).length)]; };

export function installRim(C) {
  const { S, T, FX, emit, nm, village, note, plan } = C, N = S.N;
  const on = (S.gen || 1) >= 2;
  Object.assign(C, { rimGround: () => null, rimFree: () => false, rimLook: () => null, rimNew: () => null, rimHour: () => {}, rimById: () => null, rimSetts: () => [], rimPeople: () => 0,
    specWants: () => [], specOf: () => null, specValley: () => null, specFar: () => null, specNow: () => null, specGood: () => null, rimLife, SPEC });
  if (!on) return;
  const L = S.land;
  const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const rims = () => S.rim || [];
  const rimById = (id) => rims().find((R) => R.id === id) || null;
  const lit = () => rims().filter((R) => R.lit && !R.gone);
  const tripOf = (id) => (S.trips || []).find((t) => t.id === id) || null;
  const nameOf = (id) => C.anyone(id)?.name ?? 'someone';
  const goodWords = (g) => (g === 'wool' ? 'fleeces' : g === 'grain' ? 'measures of grain' : g === 'wood' ? 'logs' : g);

  // --- what a settlement wants, and whom it has (THE WAY OF LIFE AS A REASON) ---------------------------------------------
  const mine = (q) => { const f = q.work.farm || 0, w = q.work.fish || 0, h = q.work.herd || 0; return w >= 3 && w > f && w > h ? 'water' : h >= 3 && h > f && h > w ? 'flock' : f >= 3 && f > w && f > h ? 'fields' : null; };
  const shortHarvests = (v) => S.events.filter((e) => e.type === 'harvest' && e.v === v.id && S.t - e.t < 2 * YEAR && / not enough/.test(e.text)).length + ((S.past && S.past.thin[v.id]) || []).filter((t) => S.t - t < 2 * YEAR).length;
  const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${num(n)} times`);
  // [{ k, how ('lack' | 'spread'), why (the want, in words), w, n }], the weightiest first
  function wants(v) {
    const out = [], V = v.name, le = C.leanOf(v);
    const r = C.farReach(v); if (r < 10 + v.pop) out.push({ k: 'wood', how: 'lack', w: 1.2, why: r ? `only ${num(r)} grown ${r === 1 ? 'tree stands' : 'trees stand'} within easy reach of ${V}` : `no grown tree stands within easy reach of ${V}` });
    const rock = C.rockLeft(v); if (rock < STONE_LOW) out.push({ k: 'stone', how: 'lack', w: 0.8, why: rock ? `only ${num(rock)} stone is left to quarry within reach of ${V}` : `no stone is left to quarry within reach of ${V}` });
    const sh = shortHarvests(v); if (sh >= 2) out.push({ k: 'fields', how: 'lack', w: 0.8, why: `the harvest at ${V} fell short ${times(sh)} in two years` });
    const folk = { water: 0, flock: 0, fields: 0 }; for (const q of C.adults(v)) { const k = mine(q); if (k) folk[k]++; }
    if (le.land.water == null && folk.water >= 2) out.push({ k: 'water', how: 'lack', w: 1, why: `no water lies within 60 m of the fire of ${V} for its ${num(folk.water)} fishers` });
    for (const k of ['water', 'flock', 'fields']) if (k !== le.kind && k !== le.food && folk[k] >= SPREAD_LEAST && !out.some((x) => x.k === k)) out.push({ k, how: 'spread', w: 0.6, n: folk[k], why: `the ${num(folk[k])} ${SPEC[k].folk} of ${V}` });
    return out.sort((a, b) => b.w - a.w);
  }
  // what ground has, read off it: { water, flock, fields, wood, stone } (true / false)
  function valleyFacts(x, z, g, stone) {
    return { water: g.water <= HAS.water, flock: g.wood < HAS.open, fields: g.soil >= HAS.soil, wood: g.wood >= HAS.wood, stone: stone ? rockNear(x, z) >= HAS.stone : false };
  }
  function rockNear(x, z) { let n = 0; for (let b = z - 22; b <= z + 22; b += 2) for (let a = x - 22; a <= x + 22; a += 2) if (T.inside(a, b) && L.kind[T.idx(a, b)] === ROCK) n++; return n; }
  const farFacts = (r, site) => ({ water: r.water >= HAS.farWater && site.wet <= HAS.water, flock: r.good >= HAS.farGood && r.wood < HAS.open, fields: r.good >= HAS.farGood && site.soil >= HAS.soil, wood: r.wood >= HAS.farWood, stone: r.rock >= HAS.farRock });
  // the reason ground gives to a settlement's wants (the first want it meets), or null. where: 'valley' or the far piece's
  // first seer (rim)
  function specOf(v, W, facts, seer) {
    for (const x of W) {
      if (!facts[x.k]) continue;
      const S0 = SPEC[x.k], at = seer ? `${seer} saw there` : S0.near;
      const why = x.how === 'lack' ? `${x.why}, and there is ${S0.noun} there` : `there is ${S0.noun} there for ${x.why}`;
      return { k: x.k, how: x.how, w: x.w, n: x.n || 0, want: x.why, why, to: `to ${S0.to} ${at}`, from: v.id };
    }
    return null;
  }
  C.specWants = wants; C.specOf = specOf; C.mineOf = mine;
  // (valley ground, from town.js's weighing of it: groundOf's wood, soil, water)
  C.specValley = (v, x, z, g, W = wants(v)) => (W.length ? specOf(v, W, valleyFacts(x, z, g, W.some((w) => w.k === 'stone')), null) : null);

  // --- ground past the rim ----------------------------------------------------------------------------------------------
  const LAND = () => C.farLand();
  const tileAt = (x, z) => LAND().tileAt(x, z);
  // where on a far piece a fire would be: the grass nearest its middle (for the open water, the grass nearest the water);
  // with the soil and the walk to water there
  // (build 73: the ground past the edge does not change until it is lived on, so where a fire would stand on a far piece is
  // worked out once for each piece and kept here, outside the world: the same answer every time, without the work)
  const siteMemo = new Map();
  function siteIn(r, water) {
    const key = `${r.cx},${r.cz},${water ? 1 : 0}`; if (siteMemo.has(key)) { const m = siteMemo.get(key); return m ? { ...m } : null; }
    const s = siteIn0(r, water); if (siteMemo.size > 400) siteMemo.clear(); siteMemo.set(key, s ? { ...s } : null); return s;
  }
  function siteIn0(r, water) {
    const p = LAND().piece(r.cx, r.cz), mx = p.x0 + CH / 2, mz = p.z0 + CH / 2; let best = null;
    for (let i = 0; i < CH * CH; i++) {
      if (p.kind[i] !== GRASS) continue;
      const x = p.x0 + (i % CH), z = p.z0 + Math.floor(i / CH), wet = water ? wetAt(x, z) : 0, s = dist(x + 0.5, z + 0.5, mx, mz) + (water ? Math.max(0, wet - 2) * 3 : 0);
      if (!best || s < best.s) best = { s, x, z };
    }
    if (!best) return null;
    return { x: best.x, z: best.z, soil: Math.round(tileAt(best.x, best.z)[1] / 255 * 100) / 100, wet: wetAt(best.x, best.z) };
  }
  // the walk to open water from a tile past the rim (whole metres, straight; 99: none within 20 m)
  function wetAt(x, z) {
    let b2 = Infinity; for (let b = -20; b <= 20; b++) for (let a = -20; a <= 20; a++) { const d = a * a + b * b; if (d >= b2 || d > 400) continue; const k = tileAt(x + a, z + b)[0]; if (k === WATER || k === SHALLOW) b2 = d; }
    return b2 === Infinity ? 99 : Math.round(Math.sqrt(b2));
  }
  const fires = () => [...S.villages.filter((u) => u.pop > 0).map((u) => [u.x, u.z]), ...rims().filter((R) => !R.gone).map((R) => [R.x, R.z])];
  const apartAll = (x, z) => fires().every(([a, b]) => dist(a, b, x, z) >= C.APART);
  const past = (x, z) => Math.max(-x, x - N, -z, z - N, 0);
  const sideOf = (x, z) => C.farSides(x, z);
  // where the valley's edge is crossed for ground past the rim: open ground just inside the rim, toward it
  function exitFor(x, z) { const ix = clamp(x, 2, N - 3), iz = clamp(z, 2, N - 3), s = T.near(Math.floor(ix), Math.floor(iz), 14, (a, b) => T.open(a, b)); return s ? [s[0] + 0.5, s[1] + 0.5] : null; }
  const memo = new Map();
  // (build 67: the land has no edge, and ground past the edge of the land lived on is ordinary ground, chosen by the same
  // weighing as any: town.js freeGround weighs these beside the places in the land's box, and the box grows to hold the
  // one chosen: grow.js.) The ground beyond the box a party from v could make for: on each far piece one of its people
  // remembers a scout seeing (far.js S.far.pc), with grass to stand on, the site its grass nearest the middle (nearest the
  // open water when water is wanted), 75 m from every fire, not held by another party, within a party's walk of home; with
  // what town.js groundOf reads off ground (the grown trees within 14 m, the walk to water, the soil; no deer are counted
  // where none is lived yet) and the reason the settlement's wants find there. -> [{ x, z, far (the piece's key), g, spec }]
  function farPlaces(v) {
    const day = Math.floor(S.t / DAY), tn = (S.trips || []).reduce((n, t) => n + (!t.kind && !t.end ? t.id : 0), 0), key = `${day}:${S.villages.length}:${rims().length}:${tn}`, m = memo.get(v.id);
    if (m && m.key === key) return m.s;
    const W = wants(v), out = [];
    for (const r of C.farKnown(v)) {
      const grass = LAND().piece(r.cx, r.cz).kind.reduce((n, k) => n + (k === GRASS ? 1 : 0), 0); if (grass < RIM.STAND) continue;
      const site = siteIn(r, W.some((w) => w.k === 'water') && r.water >= HAS.farWater); if (!site) continue;
      if (T.inside(site.x, site.z) || !apartAll(site.x, site.z) || C.groundHeld(site, v) || dist(site.x, site.z, v.x, v.z) > RIM.REACH) continue;
      const seer = C.anyone(r.by)?.name ?? null, spec = seer ? specOf(v, W, farFacts(r, site), seer) : null, look = C.rimLook(site);
      out.push({ x: site.x, z: site.z, far: farKey(r.cx, r.cz), g: { wood: look.wood, far: 0, water: look.water, game: 0, soil: look.soil }, spec });
    }
    if (memo.size > 64) memo.clear(); memo.set(v.id, { key, s: out }); return out;
  }
  C.farPlaces = farPlaces;
  // (build 65.1's ground past the rim as a settlement kept by record: none is made in build 67; kept for the page's reading
  // of a world taken up from it, town.js rimTakeUp)
  const rimGround = () => null;
  C.rimGround = rimGround;
  // the ground of a trip past the rim is still free for its party: 75 m from every fire, not held by another party
  C.rimFree = (t) => apartAll(t.x, t.z) && !C.groundHeld(t, village(t.v));
  C.rimApart = apartAll;
  // What a scout sees there, read off the land past the rim as look() reads the valley's: the soil underfoot, the walk to
  // water, grown trees within 14 m, rock within 22 m
  C.rimLook = (t) => {
    const x = t.x, z = t.z, soil = Math.round(tileAt(x, z)[1] / 255 * 100) / 100, water = wetAt(x, z);
    let wood = 0; const seen = new Set();
    for (let b = Math.floor((z - 14) / CH); b <= Math.floor((z + 14) / CH); b++) for (let a = Math.floor((x - 14) / CH); a <= Math.floor((x + 14) / CH); a++) {
      if (seen.has(`${a},${b}`)) continue; seen.add(`${a},${b}`);
      if (T.inside(a * CH, b * CH)) continue;                                // (build 67: ground in the land's box is read off what stands on it)
      for (const tr of grownOf(farTrees(S, LAND().piece(a, b), S.far.pc[farKey(a, b)]))) if (Math.abs(tr.x - x) < 14 && Math.abs(tr.z - z) < 14) wood++;
    }
    for (const o of S.trees) if (!o.stump && !o.dead && o.age >= 10 && Math.abs(o.x - x) < 14 && Math.abs(o.z - z) < 14) wood++;
    let stone = 0; for (let b = z - 22; b <= z + 22; b += 2) for (let a = x - 22; a <= x + 22; a += 2) if (tileAt(a, b)[0] === ROCK) stone++;
    return { soil, water, wood, stone, game: 0, far: null };
  };
  // the reason a trip's ground gives now (the want may have gone, or the ground changed): for the trip's check as it sets out
  C.specNow = (v, t) => {
    const W = wants(v); if (!W.length) return null;
    if (t.rim) { const r = S.far.pc[t.rim.k]; if (!r) return null; const seer = C.anyone(r.by)?.name; return seer ? specOf(v, W, farFacts(r, { soil: Math.round(tileAt(t.x, t.z)[1] / 255 * 100) / 100, wet: wetAt(t.x, t.z) }), seer) : null; }
    return C.specValley(v, t.x, t.z, C.groundOf(v, t.x, t.z), W);
  };

  // --- the party past the rim, the fire lit there, and word coming back once a year (build 65.1) ----------------------
  // Gone in build 67: the land has no rim. Ground past the valley is made for as any ground (farPlaces, above), the land
  // grows to hold it (grow.js) and the settlement founded there is lived tile by tile like any other; a world kept by
  // build 65.1 takes its settlements past the rim up as lived land as it opens (town.js rimTakeUp). Kin visit and send
  // gifts between settlements as they do anywhere (works.js). Nothing is reckoned any more: rimLife and rimLifeKin are
  // kept for the take-up and for reading the lines a world of build 65.1 already holds.
  C.rimHour = () => {};
  // (for the page, the counts and the tests)
  C.rimById = rimById;
  C.rimSetts = () => lit();
  // the people the valley counts past the rim: each settlement's last word, or those who came to it
  C.rimPeople = () => lit().reduce((n, R) => n + (R.known ? R.known.n : R.folk.length), 0);
  C.rimExit = exitFor;
}
