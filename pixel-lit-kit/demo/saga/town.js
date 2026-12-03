// Emberwick Saga: villages, work, buildings, the living land, trouble and gods.
import { rnd, pick, chance, between, best, dist, clamp, townName, houseName, SEASONS, WATER, SHALLOW, SAND, GRASS, ROCK } from './world.js';

const DAY = 24, SEASON = 72, YEAR = 288, ADULT = 16, ELDER = 52, WALKS = 3, HELPS = 9;
const FOODS = { bread: 1, meat: 1, fish: 0.8, berries: 0.5, grain: 0.45 };
export const COST = {
  tent: { w: 2, d: 2, cap: 3, block: 1 }, hearth: { w: 1, d: 1, block: 1 },
  hut: { wood: 12, stone: 2, work: 9, w: 2, d: 2, cap: 5, block: 1, gap: 2 }, store: { wood: 18, stone: 4, work: 14, w: 3, d: 2, block: 1, gap: 2 },
  field: { work: 5, w: 4, d: 3 }, pen: { wood: 8, work: 5, w: 4, d: 3 }, well: { stone: 10, work: 8, w: 1, d: 1, block: 1 }, oven: { stone: 6, work: 5, w: 1, d: 1, block: 1 },
  smithy: { wood: 8, stone: 14, work: 12, w: 2, d: 2, block: 1, gap: 2 }, loom: { wood: 12, work: 9, w: 2, d: 2, block: 1, gap: 2 }, shrine: { stone: 8, work: 7, w: 1, d: 1, block: 1 },
  tower: { wood: 14, stone: 2, work: 10, w: 1, d: 1, block: 1 }, monument: { stone: 12, work: 10, w: 1, d: 1, block: 1 },
};
const NAME = { hut: 'a hut', store: 'a storehouse', field: 'a field', pen: 'a sheep pen', well: 'a well', oven: 'a bread oven', smithy: 'a smithy', loom: 'a weaving shed', shrine: 'a shrine', tower: 'a watchtower', monument: 'a standing stone' };

export function installTown(C) {
  const { S, T, FX, emit, nm, calendar, village, think, like, plan, drop } = C, L = S.land, N = S.N;
  const hour = () => S.t % DAY, night = () => hour() >= 21 || hour() < 5.5, season = () => Math.floor((S.t % YEAR) / SEASON);
  const built = (v, kind) => S.buildings.filter((b) => b.v === v.id && b.kind === kind && b.prog >= 1);
  const foodOf = (v) => { let n = 0; for (const f in FOODS) n += (v.stock[f] || 0) * FOODS[f]; return n; };
  const foodDays = (v) => foodOf(v) / Math.max(1, v.pop * 0.6);
  const learn = (p, skill, cat, hours) => { if (skill) p.skill[skill] = Math.min(10, p.skill[skill] + hours * 0.07 * (0.6 + 0.8 * p.g.wit)); p.work[cat] = (p.work[cat] || 0) + hours; };
  const quick = (v, p, skill, base) => { let f = 0.7 + 0.07 * (skill ? p.skill[skill] : 3); if (v.stock.tools >= 1) { f *= 1.35; v.stock.tools -= 0.012; } if (p.marks.includes('arm') || p.marks.includes('hand')) f *= 0.75; return base / f; };
  Object.assign(C, { foodOf, foodDays });

  // --- founding -------------------------------------------------------------------
  function newVillage(x, z, parent = null) {
    const v = { id: S.next++, name: townName(S, !S.villages.length), x, z, sx: x + 2.5, sz: z + 0.5, founded: S.t, parent: parent ? parent.id : null,
      stock: { wood: 0, stone: 0, ore: 0, grain: 0, bread: 0, berries: 0, meat: 0, fish: 0, wool: 0, cloth: 0, tools: 0, coats: 0 }, fuel: 8, pop: 0, head: 0, jobs: [], customs: [], cond: {}, has: {}, rel: {}, gather: null, alert: 0, cap: 160,
      px: x, pz: z, graves: 0, harvested: 0, color: S.villages.length % 6, attacks: 0, firsts: {} };
    while (S.villages.some((u) => u.name === v.name)) v.name = townName(S, false);
    S.villages.push(v); return v;
  }
  function raise(v, kind, x, z, done = true, ev = 0) {                      // put a building (or its site) on the map
    const c = COST[kind], b = { id: S.next++, kind, v: v.id, x, z, w: c.w, d: c.d, prog: done ? 1 : 0, got: { wood: 0, stone: 0 }, work: 0, ev, t: S.t, var: Math.floor(rnd(S) * 3), hp: 1 };
    if (kind === 'field') Object.assign(b, { stage: 'fallow', grow: 0, left: 0, sown: 0 });
    for (let dz = 0; dz < c.d; dz++) for (let dx = 0; dx < c.w; dx++) { const i = (z + dz) * N + x + dx; L.occ[i] = c.block ? b.id : -b.id; C.dirty.add(i); }
    const inFoot = (o) => o.x >= x && o.x < x + c.w && o.z >= z && o.z < z + c.d;
    for (const t of S.trees) if (inFoot(t)) { t.gone = true; if (!done && t.age >= 10) b.got.wood += 2; }
    S.trees = S.trees.filter((t) => !t.gone); S.nodes = S.nodes.filter((n) => !inFoot(n));
    S.buildings.push(b); if (done) v.has[kind] = (v.has[kind] || 0) + 1;
    return b;
  }
  // The best free footprint near the village for a building of this kind.
  function findSite(v, kind, minR, maxR, score = null) {
    const c = COST[kind], pad = c.gap ?? (c.block ? 1 : 0); let bestSpot = null, bs = -1e9;
    for (let r = minR; r <= maxR; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const x = v.x + dx, z = v.z + dz; let ok = true, f = 0;
        for (let b = -pad; b < c.d + pad && ok; b++) for (let a = -pad; a < c.w + pad; a++) {
          const tx = x + a, tz = z + b; if (!T.inside(tx, tz) || tx < 2 || tz < 2 || tx > N - 3 || tz > N - 3) { ok = false; break; }
          const i = tz * N + tx, k = L.kind[i], edge = a < 0 || b < 0 || a >= c.w || b >= c.d;
          if (L.occ[i] > 0 || (!edge && (L.occ[i] !== 0 || (k !== GRASS && k !== SAND)))) { ok = false; break; }
          if (!edge) f += L.fert[i] - L.wear[i] * 0.5;
        }
        if (!ok) continue; const s = score ? score(f / (c.w * c.d), r, x, z) : -r - (L.wear[z * N + x] > 40 ? 3 : 0) + rnd(S) * 0.5;
        if (s > bs) { bs = s; bestSpot = [x, z]; }
      }
      if (bestSpot && !score) break;
    }
    return bestSpot;
  }
  function settle(v, folk) {                                               // hearth, tents, and everyone gets a bed
    raise(v, 'hearth', v.x, v.z); v.pop = folk.length;
    const tents = Math.ceil(folk.length / 3);
    for (let i = 0; i < tents; i++) { const s = findSite(v, 'tent', 3, 9); if (s) raise(v, 'tent', s[0], s[1]); }
    rehouse(v);
    v.head = (best(folk.filter((p) => p.age >= ADULT), (p) => p.renown + p.age * 0.03 + p.g.wit) || folk[0]).id;
    v.px = v.x + 6; v.pz = v.z + 5;
  }
  function begin() {
    const site = S.sites[0], v = newVillage(site.x, site.z);
    Object.assign(v.stock, { wood: 16, bread: 46, berries: 12, tools: 3, coats: 2 });
    const houses = [houseName(S), houseName(S), houseName(S), houseName(S)], folk = [];
    const mk = (o) => { const p = C.newPerson({ village: v.id, x: v.x + between(S, -3, 3), z: v.z + between(S, 2, 4), ...o }); folk.push(p); return p; };
    for (let i = 0; i < 3; i++) {                                           // three couples, two with a child
      const a = mk({ sex: 'f', age: between(S, 19, 33), family: houses[i] }), b = mk({ sex: 'm', age: between(S, 20, 36), family: houses[i] });
      a.spouse = b.id; b.spouse = a.id; like(a, b, 0.7); like(b, a, 0.7);
      if (i < 2) { const c = mk({ age: between(S, 4, 11), family: houses[i], mother: a.id, father: b.id }); a.kids.push(c.id); b.kids.push(c.id); }
    }
    mk({ sex: 'f', age: between(S, 17, 24), family: houses[3] }); mk({ sex: 'm', age: between(S, 17, 26), family: houseName(S) }); mk({ age: between(S, 54, 60), family: houses[3] }).skill.lore = 7;
    for (const p of folk) for (const q of folk) if (p !== q && !p.rel[q.id]) like(p, q, 0.15);
    settle(v, folk);
    for (let i = 0; i < 4; i++) S.animals.push({ id: S.next++, type: 'sheep', v: v.id, x: v.px + between(S, -2, 2), z: v.pz + between(S, -2, 2), tx: v.px, tz: v.pz, heading: 0, clip: 'idle', moved: 0, hp: 1 });
    // Deer in the woods, and one wolf pack well away from the first fire.
    const groves = S.trees.filter((t, i) => i % 23 === 0 && dist(t.x, t.z, v.x, v.z) > 18).slice(0, 7);
    for (const g of groves) for (let i = 0; i < 3; i++) S.animals.push({ id: S.next++, type: 'deer', x: g.x + between(S, -2, 2), z: g.z + between(S, -2, 2), tx: g.x, tz: g.z, hx: g.x, hz: g.z, heading: 0, clip: 'idle', moved: 0, hp: 1 });
    const den = best(S.trees.filter((t, i) => i % 11 === 0), (t) => Math.min(dist(t.x, t.z, v.x, v.z), 60)); if (den) spawnPack(den.x, den.z, 3);
    v.firsts.fire = emit('founding', `${folk.length} people came over the hills and lit a fire. They called the place ${v.name}.`, { who: [v.head], v: v.id, x: v.x, z: v.z, w: 5, tale: { kind: 'founding', tone: 'wonder', hero: v.head, n: folk.length, x: v.name } });
    weather(); postJobs(v);
  }
  function spawnPack(x, z, n) { const pk = { id: S.next++, x, z, hunger: 0, mode: 'roam', target: 0, ev: 0 }; S.packs.push(pk); for (let i = 0; i < n; i++) S.animals.push({ id: S.next++, type: 'wolf', pack: pk.id, x: x + between(S, -2, 2), z: z + between(S, -2, 2), tx: x, tz: z, heading: 0, clip: 'idle', moved: 0, hp: 1, raid: false }); return pk; }
  C.begin = begin;

  // --- homes ----------------------------------------------------------------------
  const homes = (v) => S.buildings.filter((b) => b.v === v.id && b.prog >= 1 && COST[b.kind].cap);
  const living = (b) => S.people.filter((p) => p.home === b.id && !p.gone).length;
  function rehouse(v) {                                                     // put the homeless under any roof with room; returns how many are still without
    const hs = homes(v); let out = 0;
    for (const p of C.members(v)) {
      if (p.home && hs.some((b) => b.id === p.home)) continue; p.home = 0;
      const sp = C.living(p.spouse), par = C.living(p.mother) || C.living(p.father) || C.living(p.guardian);
      const want = (sp && sp.home && sp.village === v.id ? sp.home : 0) || (p.age < ADULT && par && par.village === v.id ? par.home : 0);
      const b = hs.find((h) => h.id === want && living(h) < COST[h.kind].cap + 1) || best(hs.filter((h) => living(h) < COST[h.kind].cap), (h) => -living(h));
      if (b) p.home = b.id; else out++;
    }
    return out;
  }
  // A new hut goes to whoever needs it most: a couple living apart or crowded in.
  function moveIn(v, b) {
    const hs = homes(v), crowd = (p) => { const h = hs.find((x) => x.id === p.home); return !h ? 3 : living(h) > COST[h.kind].cap ? 2 : h.kind === 'tent' ? 1 : 0; };
    const heads = C.adults(v).filter((p) => p.home !== b.id);
    const need = (p) => { const sp = C.living(p.spouse); return crowd(p) + (sp && sp.home !== p.home ? 1.5 : 0) + (sp && [p.mother, p.father].some((id) => C.living(id)?.home === p.home) ? 1 : 0); };
    const who = best(heads.filter((p) => need(p) > 0), (p) => need(p) + p.kids.length * 0.3 + (p.spouse ? 0.5 : 0));
    if (!who) return;
    const unit = [who, C.living(who.spouse), ...who.kids.map(C.living)].filter((p) => p && p.village === v.id && (p === who || p.id === who.spouse || p.age < ADULT));
    for (const p of unit) p.home = b.id;
    for (const h of hs) if (h.kind === 'tent' && !living(h) && hs.filter((x) => x.kind === 'hut').length) razed(h);      // strike the empty tents
    return who;
  }

  // --- the job board --------------------------------------------------------------
  function postJobs(v) {
    const J = [], st = v.stock, pop = Math.max(1, v.pop), se = season(), h = hour(), dark = night();
    const add = (k, prio, x, z, label, o = {}) => J.push({ k, prio, x, z, label, n: 1, ...o });
    const lack = { wood: 0, stone: 0 };
    for (const b of S.buildings) {
      if (b.v !== v.id || b.prog >= 1) continue; const c = COST[b.kind]; let short = false;
      for (const res of ['wood', 'stone']) { const need = (c[res] || 0) - b.got[res]; if (need > 0) { short = true; lack[res] += need; if (st[res] >= 1) add('haul', 0.86, b.x, b.z, `carry ${res} to the new ${b.kind}`, { id: b.id, res, n: 2, light: true }); } }
      if (!short) add('build', 0.92, b.x, b.z, b.kind === 'field' ? 'break ground for the new field' : `build the ${b.kind}`, { id: b.id, n: 3, skill: b.kind === 'field' ? 'farm' : 'build' });
    }
    const wantWood = 8 + pop * 1.4 + lack.wood + (se >= 2 ? pop * 1.6 : 0);
    if (st.wood < wantWood) add('chop', clamp(0.34 + 0.62 * (1 - st.wood / wantWood)), v.x, v.z, 'fell a tree: the woodpile is low', { n: 3, skill: 'wood' });
    const wantStone = 3 + lack.stone; if (st.stone < wantStone) add('mine', clamp(0.3 + 0.5 * (1 - st.stone / wantStone)), v.x, v.z, 'break stone', { res: 'rock', n: 2, skill: 'mine' });
    if (v.has.smithy && st.tools < pop * 0.4 && st.ore < 3) add('mine', 0.45, v.x, v.z, 'dig ore for the smithy', { res: 'ore', skill: 'mine' });
    const days = foodDays(v), fp = clamp(1.15 - days / 9);
    if (fp > 0) {
      if (se !== 3) add('forage', fp * (se === 0 ? 0.6 : 1), v.x, v.z, 'gather berries', { n: 3, light: true });
      add('fish', fp * (se === 3 ? 0.6 : 0.85), v.x, v.z, 'fish', { n: 2, skill: 'fish', light: true });
      add('hunt', fp * 0.8, v.x, v.z, 'hunt deer', { n: 2, skill: 'hunt' });
    }
    let fieldNo = 0;
    for (const b of S.buildings) {
      if (b.v !== v.id || b.prog < 1) continue;
      if (b.kind === 'field') {
        if (b.stage === 'fallow' && (se === 0 || (se === 1 && calendar().dos === 1)) && (fieldNo++ < Math.ceil(pop / 6) + 1 + Math.min(3, v.hungerYears || 0))) add('sow', 0.82, b.x + 2, b.z + 1.5, 'sow the field', { id: b.id, n: 2, skill: 'farm' });
        if (b.stage === 'ripe') add('harvest', 0.96, b.x + 2, b.z + 1.5, 'bring in the harvest', { id: b.id, n: 3, skill: 'farm', light: true });
      } else if (b.kind === 'oven' && st.grain >= 2 && st.bread < pop * 3 && st.wood >= 1) add('bake', 0.62, b.x, b.z, 'bake bread', { id: b.id, skill: 'cook' });
      else if (b.kind === 'smithy' && st.ore >= 1 && st.wood >= 1 && st.tools < pop * 0.5) add('smith', 0.5, b.x, b.z, 'forge tools', { id: b.id, skill: 'craft' });
      else if (b.kind === 'loom' && (st.wool >= 2 || st.cloth >= 2) && st.coats < 2 + S.people.filter((p) => p.village === v.id && p.age >= WALKS && p.coat <= 0).length) add('weave', 0.5, b.x, b.z, 'weave cloth', { id: b.id, skill: 'craft' });
    }
    if (se === 0 && S.animals.some((a) => a.type === 'sheep' && a.v === v.id && !a.shorn)) add('shear', 0.6, v.px, v.pz, 'shear the sheep', { skill: 'herd', light: true });
    if (v.fuel < 4 && st.wood >= 1 && (dark || h > 16 || S.weather.temp < 8)) add('stoke', 0.95, v.x, v.z, 'feed the fire', { light: true, night: true });
    for (const b of S.bodies) if (b.v === v.id && !b.held) add('bury', 0.97, b.x, b.z, `bury ${C.anyone(b.id)?.name ?? 'the dead'}`, { id: b.id });
    for (const p of S.people) if (p.village === v.id && (p.sick?.sev > 0.3 || p.wounds.some((w) => w.sev > 0.35)) && !p.sick?.tended) add('heal', 0.7, p.x, p.z, `tend ${p.name}`, { id: p.id, skill: 'heal', night: true });
    if ((v.alert > S.t || v.customs.some((c) => c.k === 'watch')) && dark) { const t = built(v, 'tower')[0]; add('guard', v.alert > S.t ? 0.8 : 0.45, t ? t.x + 0.5 : v.px, t ? t.z + 1.6 : v.pz + 2.5, 'keep watch', { n: v.alert > S.t ? 2 : 1, night: true }); }
    for (const f of S.fires) if (dist(f.x, f.z, v.x, v.z) < 26) { add('douse', 1.25, f.x, f.z, 'fight the fire', { n: 5, night: true, light: true }); break; }
    if (h > 9 && h < 15 && v.taught !== calendar().day && S.people.some((p) => p.village === v.id && p.age >= WALKS && p.age < ADULT)) add('teach', 0.36, v.x, v.z, 'teach the children', { skill: 'lore', light: false });
    if (v.plantDue > 0 || (v.treesNear < 25 && se < 2)) add('plant', 0.34, v.x, v.z, 'plant a sapling', { light: true });
    for (const u of S.villages) {
      if (u.id === v.id || u.pop < 1) continue; const rel = v.rel[u.id] ?? 0;
      if (u.cond.famine && days > 7 && rel > -0.2 && !v.cond.famine) add('gift', 0.7, v.x, v.z, `carry food to hungry ${u.name}`, { id: u.id });
      else if (rel > -0.25 && calendar().day % 3 === v.id % 3 && tradeGoods(v, u)) add('trade', 0.42, v.x, v.z, `carry goods to ${u.name}`, { id: u.id });
      else if (rel < -0.45 && v.cond.famine && foodOf(u) > 12 && dark) add('raid', 0.75, v.x, v.z, `take food from ${u.name}`, { id: u.id, night: true });
    }
    v.jobs = J;
  }
  const SURPLUS = { wood: 2.2, stone: 0.8, wool: 0.4, cloth: 0.3, tools: 0.6, bread: 3.2, grain: 2.5, meat: 1.2, fish: 1.2, berries: 1.5, ore: 0.3 };
  const surplus = (v, res) => (v.stock[res] || 0) - 4 - v.pop * SURPLUS[res];
  function tradeGoods(v, u) { const give = best(Object.keys(SURPLUS).filter((r) => surplus(v, r) >= 4 && surplus(u, r) < 0), (r) => surplus(v, r)), take = best(Object.keys(SURPLUS).filter((r) => r !== give && surplus(u, r) >= 3 && surplus(v, r) < 0), (r) => surplus(u, r)); return give && take ? [give, take] : null; }

  // Turn a posted job into steps for this person. null = cannot be done right now.
  function jobPlan(p, v, job) {
    const go = (x, z) => ['go', x, z], store = go(v.sx, v.sz), home = [store, ['fx', 'give']];
    const nearest = (list, r, ok = () => true) => best(list.filter((o) => Math.abs(o.x - v.x) < r && Math.abs(o.z - v.z) < r && !(o.res > S.t) && ok(o)), (o) => -dist(o.x, o.z, p.x, p.z) - dist(o.x, o.z, v.x, v.z) * 0.5);
    switch (job.k) {
      case 'haul': { const b = S.buildings.find((x) => x.id === job.id); if (!b) return null; return [store, ['fx', 'take', job.res, Math.min(6, (COST[b.kind][job.res] || 0) - b.got[job.res])], go(b.x + b.w / 2, b.z + b.d + 0.4), ['fx', 'deliver', b.id]]; }
      case 'build': { const b = S.buildings.find((x) => x.id === job.id); if (!b) return null; const a = (p.id % 4) / 4 * b.w; return [go(b.x + a + 0.3, b.z + b.d + 0.4), ['do', 2, 'work'], ['fx', 'build', b.id, 2]]; }
      case 'chop': { const t = nearest(S.trees, 48, (o) => o.age >= 30 && !C.taboo(v, 'chop', o.x, o.z)) || nearest(S.trees, 48, (o) => o.age >= 10 && !C.taboo(v, 'chop', o.x, o.z)); if (!t) { noTrees(v); return null; } t.res = S.t + 6; return [go(t.x + 0.5, t.z + 0.3), ['do', quick(v, p, 'wood', t.age >= 30 ? 1.3 : 0.8), 'work'], ['fx', 'chop', t.id], ...home]; }
      case 'mine': { const n = nearest(S.nodes, 62, (o) => o.type === job.res && o.n > 0 && !C.taboo(v, 'mine', o.x, o.z)); if (!n) return null; return [go(n.x + 0.6, n.z + 0.6), ['do', quick(v, p, 'mine', 1.3), 'work'], ['fx', 'mine', n.id], ...home]; }
      case 'forage': { const n = nearest(S.nodes, 42, (o) => o.type === 'bush' && o.n >= 2); if (!n) return null; n.res = S.t + 3; return [go(n.x + 0.5, n.z + 0.6), ['do', 0.7, 'work'], ['fx', 'gather', n.id], ...home]; }
      case 'fish': { const s = shore(v, p); if (!s) return null; return [go(s[0] + 0.5, s[1] + 0.5), ['do', quick(v, p, 'fish', 1.5), 'sit'], ['fx', 'fish'], ...home]; }
      case 'hunt': { const d = nearest(S.animals, 46, (o) => o.type === 'deer' && !C.taboo(v, 'hunt', o.x, o.z)); if (!d) return null; d.res = S.t + 5; return [go(d.x, d.z), ['do', 1.2, 'idle'], ['fx', 'hunt', d.id], ...home]; }
      case 'sow': { const b = S.buildings.find((x) => x.id === job.id); return [go(b.x + 0.5 + (p.id % 3), b.z + 0.5 + (p.id % 2)), ['do', 1.5, 'work'], ['fx', 'sow', b.id, 1.5]]; }
      case 'harvest': { const b = S.buildings.find((x) => x.id === job.id); return [go(b.x + 0.5 + (p.id % 4), b.z + 0.5 + (p.id % 3)), ['do', quick(v, p, 'farm', 1.4), 'work'], ['fx', 'harvest', b.id], ...home]; }
      case 'bake': case 'smith': case 'weave': { const b = S.buildings.find((x) => x.id === job.id); return [go(b.x + b.w / 2, b.z + b.d + 0.4), ['do', quick(v, p, job.skill, job.k === 'bake' ? 1 : 1.8), 'work'], ['fx', job.k]]; }
      case 'shear': return [go(v.px + 0.5, v.pz + 0.5), ['do', 0.8, 'work'], ['fx', 'shear']];
      case 'stoke': return [store, ['fx', 'take', 'wood', 4], go(...C.seat(p, v, 1.3)), ['fx', 'stoke']];
      case 'bury': { const b = S.bodies.find((x) => x.id === job.id); if (!b || b.held) return null; b.held = p.id; const g = graveSpot(v); return [go(b.x, b.z), ['fx', 'lift', b.id], go(g[0] + 0.5, g[1] + 1.2), ['do', 1, 'work'], ['fx', 'bury', b.id, g[0], g[1]]]; }
      case 'heal': { const q = C.living(job.id); if (!q || q.id === p.id) return null; return [go(q.x + 0.6, q.z + 0.3), ['do', 0.8, 'talk'], ['fx', 'heal', q.id]]; }
      case 'guard': return [go(job.x + (p.id % 3) - 1, job.z), ['do', 2.5, 'idle'], ['fx', 'guard']];
      case 'douse': return [go(job.x + 0.5, job.z + 1.2), ['do', 0.4, 'work'], ['fx', 'douse', job.x, job.z]];
      case 'teach': return [go(...C.seat(p, v, 2.6)), ['do', 1.4, 'talk'], ['fx', 'teach']];
      case 'plant': { const s = T.near(v.x + between(S, -14, 14), v.z + between(S, -14, 14), 6, (x, z) => L.kind[z * N + x] === GRASS && L.occ[z * N + x] === 0 && L.wear[z * N + x] < 30, 0); if (!s) return null; return [go(s[0] + 0.5, s[1] + 0.5), ['do', 0.4, 'work'], ['fx', 'plant', s[0] + 0.5, s[1] + 0.5]]; }
      case 'trade': { const u = village(job.id), goods = tradeGoods(v, u); if (!goods) return null; return [store, ['fx', 'take', goods[0], 10], go(u.sx, u.sz), ['fx', 'trade', u.id, goods[1]], ['do', 0.6, 'talk'], ['fx', 'visit'], ...home]; }
      case 'gift': { const u = village(job.id); return [store, ['fx', 'takeFood', 12], go(u.sx, u.sz), ['fx', 'gift', u.id], ['do', 0.5, 'talk'], ['fx', 'visit'], go(v.sx, v.sz)]; }
      case 'raid': { const u = village(job.id); return [go(u.sx, u.sz), ['fx', 'raid', u.id], ...home]; }
    }
    return null;
  }
  C.jobPlan = jobPlan;
  // When the store is empty people fend for themselves and eat what they find.
  C.selfFeed = (p, v) => {
    const n = season() !== 3 && best(S.nodes.filter((o) => o.type === 'bush' && o.n >= 2 && Math.abs(o.x - v.x) < 40 && Math.abs(o.z - v.z) < 40), (o) => -dist(o.x, o.z, p.x, p.z));
    if (n) return () => plan(p, 'forage', [['go', n.x + 0.5, n.z + 0.6], ['do', 0.6, 'work'], ['fx', 'gather', n.id], ['fx', 'snack']], 'The store is empty. Looking for anything to eat.');
    const s = shore(v, p); if (s) return () => plan(p, 'fish', [['go', s[0] + 0.5, s[1] + 0.5], ['do', 1.5, 'sit'], ['fx', 'fish'], ['fx', 'snack']], 'The store is empty. Trying the water.');
    return null;
  };
  const shore = (v, p) => { if (!v.shore) v.shore = []; if (v.shore.length < 6 && !v.noShore) { const s = T.near(v.x, v.z, 34, (x, z) => { const k = L.kind[z * N + x]; return (k === SAND || k === GRASS || k === SHALLOW) && L.occ[z * N + x] <= 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => T.kindAt(x + a, z + b) === WATER) && !v.shore.some((q) => Math.abs(q[0] - x) + Math.abs(q[1] - z) < 3); }, 2); if (s) v.shore.push(s); else if (!v.shore.length) v.noShore = true; }
    const ok = v.shore.filter((s) => !C.taboo(v, 'fish', s[0], s[1])); return ok.length ? ok[(p.id + calendar().day) % ok.length] : null; };
  function noTrees(v) { if (v.cond.bare && S.t - v.cond.bareAt < YEAR) return; v.cond.bareAt = S.t; v.cond.bare = emit('scarcity', `${v.name} has cut down every tree within a morning's walk.`, { v: v.id, w: 3 }); if (!v.customs.some((c) => c.k === 'plant')) { v.customs.push({ k: 'plant', since: S.t, text: 'A sapling is planted for every child born.' }); v.plantDue = 6; emit('custom', `${v.name} resolved to plant a sapling for every child born.`, { v: v.id, because: [v.cond.bare], w: 2 }); } }
  function graveSpot(v) {
    if (v.gx == null) { const s = findSite(v, 'pen', 7, 20) || [v.x + 8, v.z - 8]; v.gx = s[0]; v.gz = s[1]; for (let dz = 0; dz < 3; dz++) for (let dx = 0; dx < 4; dx++) if (T.inside(s[0] + dx, s[1] + dz) && L.occ[(s[1] + dz) * N + s[0] + dx] === 0) L.occ[(s[1] + dz) * N + s[0] + dx] = -1; }
    const i = v.graves; return [v.gx + (i % 4), v.gz + Math.floor(i / 4) % 3];
  }

  // --- work effects ---------------------------------------------------------------
  const mishap = (p, skill, base) => chance(S, base * (1.3 - 0.1 * p.skill[skill]) * (p.need.rest < 0.25 ? 2 : 1));
  FX.take = (p, res, n) => { const v = village(p.village), k = Math.min(n, Math.floor(v.stock[res] || 0)); if (k < 1) return false; v.stock[res] -= k; p.carry = [res, k]; };
  FX.takeFood = (p, n) => { const v = village(p.village); let got = 0; for (const f of ['grain', 'bread', 'fish', 'meat', 'berries']) { const k = Math.min(n - got, Math.floor(v.stock[f])); v.stock[f] -= k; got += k; } if (!got) return false; p.carry = ['bread', got]; };
  FX.deliver = (p, id) => { const b = S.buildings.find((x) => x.id === id), v = village(p.village); if (!p.carry) return; const [res, n] = p.carry; p.carry = null; if (!b || b.prog >= 1) { v.stock[res] += n; return; } const need = (COST[b.kind][res] || 0) - b.got[res], k = Math.min(n, Math.max(0, need)); b.got[res] += k; v.stock[res] += n - k; learn(p, null, 'haul', 0.5); };
  FX.build = (p, id, hours) => {
    const b = S.buildings.find((x) => x.id === id), v = village(p.village); if (!b || b.prog >= 1) return;
    const c = COST[b.kind]; b.work += hours * (0.7 + 0.07 * p.skill[b.kind === 'field' ? 'farm' : 'build']) * (v.stock.tools >= 1 ? 1.3 : 1); learn(p, b.kind === 'field' ? 'farm' : 'build', b.kind === 'field' ? 'farm' : 'build', hours);
    (b.by || (b.by = {}))[p.id] = (b.by[p.id] || 0) + hours; b.prog = Math.min(0.99, b.work / c.work);
    if (b.work < c.work) return;
    b.prog = 1; b.t = S.t; v.has[b.kind] = (v.has[b.kind] || 0) + 1; for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) C.dirty.add((b.z + dz) * N + b.x + dx);
    const top = C.living(+best(Object.keys(b.by), (k) => b.by[k])) || p, first = !v.firsts[b.kind]; v.firsts[b.kind] = v.firsts[b.kind] || 1;
    if (b.kind === 'store') { v.cap += 260; v.sx = b.x + 1.5; v.sz = b.z + b.d + 0.5; }
    let extra = ''; if (b.kind === 'hut') { const who = moveIn(v, b); if (who) extra = ` ${who.name}${C.living(who.spouse) ? ` and ${C.living(who.spouse).name}` : ''} moved in.`; }
    emit('built', `${nm(top)} ${Object.keys(b.by).length > 1 ? `and ${Object.keys(b.by).length - 1} others ` : ''}finished ${NAME[b.kind]} in ${v.name}.${extra}`, { who: [top.id], v: v.id, x: b.x, z: b.z, because: [b.ev], w: first || b.kind === 'monument' ? 2 : 1 });
  };
  FX.chop = (p, id) => {
    const t = S.trees.find((x) => x.id === id), v = village(p.village); if (!t) return false;
    if (mishap(p, 'wood', 0.012)) { const sev = between(S, 0.3, 1.05), e = emit('accident', `A falling tree caught ${p.name}.`, { who: [p.id], v: v.id, x: p.x, z: p.z, w: 2 }); if (sev > 0.95) { C.die(p, 'under a falling tree', e, { taboo: 'chop', verb: 'was killed by a falling tree', place: `${p.name}'s Fall` }); return false; } C.wound(p, sev, 'under a falling tree', e); }
    S.trees.splice(S.trees.indexOf(t), 1); C.treeRev++; p.carry = ['wood', t.age >= 30 ? 6 : 3]; learn(p, 'wood', 'wood', 1.2);
  };
  FX.mine = (p, id) => { const n = S.nodes.find((x) => x.id === id); if (!n || n.n <= 0) return false; const ore = n.type === 'ore', k = Math.min(n.n, ore ? 2 : 3); n.n -= k; if (n.n <= 0) { S.nodes.splice(S.nodes.indexOf(n), 1); C.treeRev++; } p.carry = [ore ? 'ore' : 'stone', k]; learn(p, 'mine', 'mine', 1.2); if (mishap(p, 'mine', 0.008)) C.wound(p, between(S, 0.2, 0.7), 'breaking stone', emit('accident', `${p.name} was hurt breaking stone.`, { who: [p.id], v: p.village, w: 1 })); };
  FX.gather = (p, id) => { const n = S.nodes.find((x) => x.id === id); if (!n || n.n < 1) return false; const k = Math.min(n.n, p.age < ADULT ? 4 : 6); n.n -= k; p.carry = ['berries', k]; learn(p, null, 'forage', 0.7); };
  FX.snack = (p) => { if (p.carry) { p.need.food = Math.min(1, p.need.food + p.carry[1] * 0.12); p.carry = null; } };
  FX.fish = (p) => {
    const v = village(p.village), k = Math.max(0, Math.round((1.4 + 0.45 * p.skill.fish) * (season() === 3 ? 0.55 : 1) * between(S, 0.5, 1.3)));
    learn(p, 'fish', 'fish', 1.5);
    if (chance(S, 0.0022 * (season() === 3 ? 3 : 1))) { C.die(p, season() === 3 ? 'through the ice' : 'in the water', 0, { taboo: 'fish', verb: season() === 3 ? 'went through the ice and drowned' : 'drowned', place: 'Drowning Pool' }); return false; }
    if (k < 1) return false; p.carry = ['fish', k];
  };
  FX.hunt = (p, id) => {
    const d = S.animals.find((a) => a.id === id); learn(p, 'hunt', 'hunt', 1.5);
    if (!d || dist(d.x, d.z, p.x, p.z) > 16) return false;
    if (chance(S, clamp(0.3 + 0.065 * p.skill.hunt - (p.marks.includes('eye') ? 0.2 : 0)))) { d.gone = true; p.carry = ['meat', 7]; think(p, 'hunt', 0.05, 2 * DAY); return; }
    if (mishap(p, 'hunt', 0.012)) C.wound(p, between(S, 0.2, 0.6), 'hunting', emit('accident', `${p.name} came back from the hunt limping.`, { who: [p.id], v: p.village, w: 1 }));
    return false;
  };
  FX.sow = (p, id, hours) => { const b = S.buildings.find((x) => x.id === id); if (!b || b.stage !== 'fallow') return; b.sown += hours * (0.7 + 0.07 * p.skill.farm); learn(p, 'farm', 'farm', hours); if (b.sown >= 4) { b.stage = 'grow'; b.grow = 0; b.sown = 0; b.blight = 0; } };
  FX.harvest = (p, id) => {
    const b = S.buildings.find((x) => x.id === id), v = village(p.village); if (!b || b.stage !== 'ripe') return false;
    const k = Math.min(b.left, 14); b.left -= k; p.carry = ['grain', k]; v.harvested += k; learn(p, 'farm', 'farm', 1.4);
    if (b.left <= 0) b.stage = 'stubble';
    if (v.customs.some((c) => c.b === 'dead-feed') && v.graves && !b.offered) { b.offered = true; p.carry[1] = Math.max(1, k - 1); }
  };
  FX.bake = (p) => { const st = village(p.village).stock, k = Math.min(6, Math.floor(st.grain / 2)); if (k < 1 || st.wood < 1) return false; st.grain -= k * 2; st.wood -= 0.5; st.bread += k * 3; learn(p, 'cook', 'cook', 1); };
  FX.smith = (p) => { const st = village(p.village).stock; if (st.ore < 1 || st.wood < 1) return false; st.ore--; st.wood--; st.tools += 1 + (p.skill.craft > 6 ? 1 : 0); learn(p, 'craft', 'craft', 1.8); };
  FX.weave = (p) => {
    const v = village(p.village), st = v.stock; learn(p, 'craft', 'craft', 1.8);
    if (st.cloth >= 2) { st.cloth -= 2; st.coats++; } else if (st.wool >= 2) { st.wool -= 2; st.cloth++; } else return false;
  };
  FX.shear = (p) => { const v = village(p.village); let n = 0; for (const a of S.animals) if (a.type === 'sheep' && a.v === v.id && !a.shorn && n < 3) { a.shorn = true; n++; } v.stock.wool += n * 2; learn(p, 'herd', 'herd', 1); };
  FX.stoke = (p) => { const v = village(p.village); if (p.carry) { v.fuel += p.carry[1] * 3.2; p.carry = null; } };
  FX.lift = (p, id) => { const b = S.bodies.find((x) => x.id === id); if (!b) return false; b.held = p.id; b.x = -99; };
  FX.bury = (p, id, gx, gz) => {
    const i = S.bodies.findIndex((x) => x.id === id), v = village(p.village), d = S.dead[id]; if (i < 0) return;
    S.bodies.splice(i, 1); const g = { id: S.next++, who: id, x: gx, z: gz, v: v.id, t: S.t, var: v.graves % 3 }; S.graves.push(g); v.graves++; if (d) d.grave = g.id;
    const e = emit('burial', `${nm(p)} laid ${d ? d.name : 'the dead'} in the ground${v.graves === 1 ? `: the first grave in ${v.name}` : ''}.`, { who: [p.id, id], v: v.id, x: gx, z: gz, because: [d?.ev], w: 2 });
    if (S.weather.kind === 'rain' && v.customs.some((c) => c.b === 'sky-weeps') && d) emit('omen', `It rained as ${d.name} was buried. ${v.name} took it as an honour.`, { v: v.id, because: [e], w: 1 });
    if (v.customs.some((c) => c.b === 'dead-wolves')) v.alert = S.t + 2 * DAY;
    v.firsts.grave = v.firsts.grave || e;
  };
  FX.heal = (p, id) => { const q = C.living(id); if (!q) return; const s = 0.06 + 0.02 * p.skill.heal; if (q.sick) { q.sick.sev -= s; q.sick.tended = true; } for (const w of q.wounds) w.sev -= s; learn(p, 'heal', 'heal', 0.8); like(q, p, 0.12); think(q, 'tended', 0.06, 3 * DAY);
    if (q.sick && q.sick.sev > 0.5) { p.nights = (p.nights || 0) + 1; if (p.nights >= 4 && !p.healTale) { p.healTale = true; p.nights = 0; emit('healing', `${nm(p)} sat up night after night with ${q.name}.`, { who: [p.id, q.id], v: p.village, because: [q.sick.ev], w: 3, tale: { kind: 'healing', tone: 'glory', hero: p.id, n: 4, x: q.name } }); } } };
  FX.guard = (p) => { learn(p, null, 'guard', 2.5); p.renown += 0.02; };
  FX.douse = (p, x, z) => { const water = village(p.village).has.well || T.near(x, z, 10, (a, b) => T.kindAt(a, b) <= SHALLOW); const before = S.fires.length; S.fires = S.fires.filter((f) => !(Math.abs(f.x - x) <= 1 && Math.abs(f.z - z) <= 1 && chance(S, water ? 0.85 : 0.45))); if (S.fires.length < before) p.renown += 0.1; if (chance(S, 0.04)) C.wound(p, between(S, 0.2, 0.6), 'fighting the fire', S.blaze?.ev); };
  FX.teach = (p) => { const v = village(p.village); v.taught = calendar().day; const top = best(Object.keys(p.skill), (k) => p.skill[k]); for (const q of S.people) if (q.village === v.id && q.age >= WALKS && q.age < ADULT && dist(q.x, q.z, v.x, v.z) < 12) { q.skill.lore += 0.12; q.skill[top] = Math.min(6, q.skill[top] + 0.1); q.need.joy = clamp(q.need.joy + 0.05); } learn(p, 'lore', 'lore', 1.4); };
  FX.plant = (p, x, z) => { const v = village(p.village); S.trees.push({ id: S.next++, x, z, kind: chance(S, 0.5) ? 0 : 1, age: 0 }); C.treeRev++; if (v.plantDue > 0) v.plantDue--; };
  FX.trade = (p, uid, want) => {
    const v = village(p.village), u = village(uid); if (!p.carry || !u) return;
    const [res, n] = p.carry, k = Math.min(n, Math.floor(u.stock[want] || 0)); u.stock[res] = (u.stock[res] || 0) + n; u.stock[want] -= k; p.carry = k > 0 ? [want, k] : null;
    v.rel[u.id] = clamp((v.rel[u.id] ?? 0) + 0.05, -1, 1); u.rel[v.id] = clamp((u.rel[v.id] ?? 0) + 0.05, -1, 1);
    const key = `trade${Math.min(v.id, u.id)}_${Math.max(v.id, u.id)}`; if (!S.firsts) S.firsts = {};
    if (!S.firsts[key]) S.firsts[key] = emit('trade', `${nm(p)} carried ${n} ${res} from ${v.name} to ${u.name} and came home with ${k} ${want}: the first trade between them.`, { who: [p.id], v: v.id, w: 2 });
    // News travels with goods: each village may pick up one of the other's tales.
    for (const [a, b] of [[v, u], [u, v]]) { const t = best(S.tales.filter((x) => x.by[a.id] && !x.by[b.id]), (x) => x.by[a.id].told + rnd(S)); if (t && chance(S, 0.4)) t.by[b.id] = { ...JSON.parse(JSON.stringify(t.by[a.id])), told: 0, log: [[S.t, p.name, `heard in ${a.name}`]] }; }
  };
  FX.visit = (p) => { const q = best(S.people.filter((x) => x.village !== p.village && x.age >= ADULT && !x.asleep && dist(x.x, x.z, p.x, p.z) < 9), (x) => (p.rel[x.id]?.a ?? 0) + (!x.spouse && !p.spouse && x.sex !== p.sex ? 0.6 : 0) + rnd(S) * 0.5); if (q) C.chat(p, q); };
  FX.gift = (p, uid) => {
    const v = village(p.village), u = village(uid); if (!p.carry || !u) return; const n = p.carry[1]; u.stock.bread += n; p.carry = null;
    v.rel[u.id] = clamp((v.rel[u.id] ?? 0) + 0.3, -1, 1); u.rel[v.id] = clamp((u.rel[v.id] ?? 0) + 0.35, -1, 1); p.renown += 1;
    const old = S.tales.find((t) => t.kind === 'gift' && t.truth.hero === p.id && S.t - t.t < SEASON);
    if (old) { old.truth.n++; for (const k in old.by) old.by[k].n++; }
    else emit('gift', `${nm(p)} carried food from ${v.name} to starving ${u.name}.`, { who: [p.id], v: v.id, because: [u.cond.famine], w: 4, tale: { kind: 'gift', tone: 'glory', hero: p.id, n: 1, x: u.name, also: [u.id] } });
    for (const q of C.members(u)) think(q, 'gift', 0.12, 6 * DAY);
    feudCheck(v, u);
  };
  FX.raid = (p, uid) => {
    const v = village(p.village), u = village(uid); let got = 0; for (const f of ['bread', 'grain', 'meat', 'fish']) { const k = Math.min(10 - got, Math.floor(u.stock[f])); u.stock[f] -= k; got += k; } if (!got) return false;
    p.carry = ['bread', got]; p.thief = true;
    const seen = best(S.people.filter((q) => q.village === u.id && !q.asleep && dist(q.x, q.z, p.x, p.z) < 10), (q) => q.g.nerve);
    v.rel[u.id] = clamp((v.rel[u.id] ?? 0) - (seen ? 0.3 : 0.1), -1, 1); u.rel[v.id] = clamp((u.rel[v.id] ?? 0) - (seen ? 0.4 : 0.2), -1, 1);
    const e = emit('raid', seen ? `${p.name} of ${v.name} was seen taking food from ${u.name}'s store by night.` : `Food vanished from ${u.name}'s store in the night. They suspect ${v.name}.`, { who: [p.id, ...(seen ? [seen.id] : [])], v: u.id, because: [v.cond.famine], w: 3 });
    if (seen && seen.g.nerve > 0.5) brawl(seen, p, e);
    feudCheck(v, u, e);
  };
  function feudCheck(v, u, ev = 0) {
    const key = `feud${Math.min(v.id, u.id)}_${Math.max(v.id, u.id)}`, rel = Math.min(v.rel[u.id] ?? 0, u.rel[v.id] ?? 0); if (!S.firsts) S.firsts = {};
    if (rel < -0.5 && !S.firsts[key]) S.firsts[key] = emit('feud', `${v.name} and ${u.name} are no longer on speaking terms.`, { v: v.id, x: (v.x + u.x) / 2, z: (v.z + u.z) / 2, because: [ev], w: 4, tale: { kind: 'feud', tone: 'sorrow', name: v.name, x: u.name, also: [u.id] } });
    else if (rel > 0.05 && S.firsts[key]) { emit('peace', `${v.name} and ${u.name} have made their peace.`, { v: v.id, because: [S.firsts[key], ev], w: 3 }); S.firsts[key] = 0; }
  }
  FX.settle = (p, vid) => {
    const v = village(vid); if (!v || v.settled) { if (v) { p.village = v.id; p.home = 0; } return; }
    v.settled = true; const folk = S.people.filter((q) => q.settling === vid); for (const q of folk) { q.village = v.id; q.home = 0; q.joined = S.t; delete q.settling; }
    const from = village(v.parent); settle(v, folk); if (from) { from.pop = C.members(from).length; rehouse(from); }
    v.head = p.id; p.renown += 3;
    v.firsts.fire = emit('founding', `${nm(p)} led ${folk.length} people out of ${from ? from.name : 'the wild'} and lit the first fire of ${v.name}.`, { who: [p.id], v: v.id, x: v.x, z: v.z, because: [v.why], w: 5, tale: { kind: 'founding', tone: 'wonder', hero: p.id, n: folk.length, x: v.name, also: from ? [from.id] : [] } });
    postJobs(v);
  };
  FX.join = (p, vid) => { const v = village(vid); p.village = vid; v.pop = C.members(v).length; rehouse(v); };
  FX.sulk = (p) => { think(p, 'alone', 0.12, 2 * DAY); p.need.rest = Math.max(0.3, p.need.rest); };
  FX.star = (p) => { p.renown += 2; };
  // One exchange with a wolf; keep at it while both stand.
  FX.fight = (p, id) => {
    const w = S.animals.find((a) => a.id === id && !a.gone), v = village(p.village); if (!w || dist(w.x, w.z, p.x, p.z) > 6) return false;
    learn(p, 'hunt', 'guard', 0.3);
    if (chance(S, clamp(0.3 + 0.04 * p.skill.hunt + 0.25 * p.g.str + (v.stock.tools >= 1 ? 0.15 : 0)))) w.hp -= 0.55;
    if (w.hp <= 0) {
      w.gone = true; v.stock.cloth += 2; p.renown += 2; think(p, 'victor', 0.2, 8 * DAY);
      const pk = S.packs.find((x) => x.id === w.pack), old = S.tales.find((t) => t.kind === 'wolfkill' && t.truth.hero === p.id);
      if (old) { old.truth.n++; for (const k in old.by) old.by[k].n++; emit('wolfkill', `${nm(p)} killed another wolf.`, { who: [p.id], v: v.id, x: p.x, z: p.z, because: [pk?.ev], w: 3 }); }
      else emit('wolfkill', `${nm(p)} stood against the pack and killed a wolf.`, { who: [p.id], v: v.id, x: p.x, z: p.z, because: [pk?.ev], w: 4, place: 'Wolf Hollow', tale: { kind: 'wolfkill', tone: 'glory', hero: p.id, n: 1 } });
      return false;
    }
    if (chance(S, 0.36)) { const e = emit('attack', `A wolf savaged ${p.name}.`, { who: [p.id], v: v.id, x: p.x, z: p.z, because: [S.packs.find((x) => x.id === w.pack)?.ev], w: 2 }); C.wound(p, between(S, 0.25, 1), 'fighting a wolf', e); if (p.gone || p.wounds.some((x) => x.sev > 0.5)) return false; }
    plan(p, 'fight', [['go', w.x, w.z], ['do', 0.12, 'work'], ['fx', 'fight', id]], 'Fighting the wolf.');
  };

  // --- people being people ----------------------------------------------------------
  function brawl(p, q, ev = 0) {
    const shared = S.events.filter((e) => e.who.includes(p.id) && e.who.includes(q.id)).pop();
    const e = emit('brawl', `${p.name} and ${q.name} came to blows.`, { who: [p.id, q.id], v: p.village, x: p.x, z: p.z, because: [ev, shared?.id, p.th.find((t) => t[1] < -0.1 && t[3])?.[3]], w: 2, place: p.village !== q.village ? 'Quarrel Stone' : null });
    C.wound(p, between(S, 0.1, 0.45), 'in a fight', e); C.wound(q, between(S, 0.1, 0.45), 'in a fight', e); like(p, q, -0.3); like(q, p, -0.35);
    if (p.village !== q.village) { const v = village(p.village), u = village(q.village); v.rel[u.id] = clamp((v.rel[u.id] ?? 0) - 0.25, -1, 1); u.rel[v.id] = clamp((u.rel[v.id] ?? 0) - 0.25, -1, 1); feudCheck(v, u, e); }
    return e;
  }
  C.brawl = (p, q) => brawl(p, q);
  C.betroth = (p, q) => {
    const v = village(p.village); if (v.gather) return;
    p.betrothed = q.id; q.betrothed = p.id; const at = Math.floor(S.t / DAY) * DAY + (hour() < 12 ? 17 : 41);
    v.gather = { kind: 'wedding', a: p.id, b: q.id, at, until: at + 4, ev: 0, say: `Celebrating the wedding of ${p.name} and ${q.name}.` };
  };
  function marry(v) {
    const g = v.gather, p = C.living(g.a), q = C.living(g.b); if (!p || !q) return;
    p.spouse = q.id; q.spouse = p.id; p.betrothed = q.betrothed = 0; like(p, q, 0.3); like(q, p, 0.3); think(p, 'wed', 0.25, 12 * DAY); think(q, 'wed', 0.25, 12 * DAY);
    const cross = p.village !== q.village;
    if (cross) { const u = village(q.village), mover = rehouse(v) <= rehouse(u) ? q : p, to = village(mover === q ? p.village : q.village), from = village(mover.village); mover.village = to.id; mover.home = 0; mover.joined = S.t; from.pop = C.members(from).length; to.pop = C.members(to).length; v.rel[u.id] = clamp((v.rel[u.id] ?? 0) + 0.25, -1, 1); u.rel[v.id] = clamp((u.rel[v.id] ?? 0) + 0.25, -1, 1); feudCheck(v, u); }
    const hp = C.home(p), hq = C.home(q); if (hp && living(hp) < COST[hp.kind].cap) q.home = hp.id; else if (hq && living(hq) < COST[hq.kind].cap) p.home = hq.id;
    const e = emit('wedding', `${nm(p)} and ${nm(q)} were wed${cross ? `, joining ${village(g.va || p.village).name} and ${q.family}'s people` : ''}.`, { who: [p.id, q.id], v: v.id, w: cross ? 3 : 2 });
    if (v.customs.some((c) => c.b === 'love-soil')) for (const b of built(v, 'field')) b.grow = Math.min(1.2, b.grow + 0.05);
    return e;
  }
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
      p.gone = true; C.sweep = true; v.pop = C.members(v).filter((q) => !q.gone).length; return;
    }
    emit('sulk', `${p.name} walked off alone, sick at heart.`, { who: [p.id], v: v.id, because, w: 1 });
    plan(p, 'sulk', [['go', v.x + between(S, -14, 14), v.z + between(S, -14, 14)], ['do', 4, 'sit'], ['fx', 'sulk']], 'I need to be away from everyone.');
  };
  C.inspired = (p, v) => {
    const stone = built(v, 'monument')[0];
    if (stone && (p.skill.craft > 3 || p.skill.lore > 3) && S.t - (v.lastCarve || -1e9) > YEAR) { const tale = C.carve(p, v); if (tale) { v.lastCarve = S.t; p.renown += 2; if (!p.epithet) p.epithet = 'the Carver'; emit('carving', `${p.name} cut a tale into the standing stone at ${v.name}: "${C.taleText(tale, tale.by[v.id])}" It will not change in the telling now.`, { who: [p.id], v: v.id, x: stone.x, z: stone.z, because: [tale.ev], w: 3 }); return; } }
    const top = best(Object.keys(p.skill), (k) => p.skill[k]); p.skill[top] = Math.min(10, p.skill[top] + 0.5); think(p, 'bright', 0.08, 3 * DAY);
  };
  C.afterDeath = (v, p, e) => {
    for (const id of p.kids) { const k = C.living(id); if (!k || k.age >= ADULT || C.living(k.mother) || C.living(k.father)) continue; const g = best(C.adults(v).filter((q) => q.id !== p.id && !q.gone), (q) => (C.kin(q, k) ? 1 : 0) + (q.rel[k.id]?.a ?? 0) + (q.rel[p.id]?.a ?? 0) + q.g.warm * 0.5); if (g) { k.guardian = g.id; k.home = g.home; emit('adoption', `${g.name} took in the orphan ${k.name}.`, { who: [g.id, k.id], v: v.id, because: [e], w: 2 }); } }
    if (v.head === p.id && v.pop > 0) { const h = best(C.adults(v).filter((q) => !q.gone), (q) => q.renown + q.age * 0.04 + q.g.wit); if (h) { v.head = h.id; emit('head', `${v.name} now looks to ${nm(h)}.`, { who: [h.id], v: v.id, because: [e], w: 2 }); } }
    if (v.pop === 0) emit('abandoned', `The last fire of ${v.name} went out.`, { v: v.id, x: v.x, z: v.z, because: [e], w: 5 });
    C.sweep = true;
  };

  // --- the council: what the village builds, and why ---------------------------------
  function council(v) {
    v.pop = C.members(v).length; if (!v.pop) return;
    const st = v.stock, cal = calendar(), days = foodDays(v), se = cal.season;
    v.treesNear = S.trees.reduce((n, t) => n + (Math.abs(t.x - v.x) < 22 && Math.abs(t.z - v.z) < 22 ? 1 : 0), 0);
    // conditions, each remembered as the event that began it
    if (days < 1.2 && !v.cond.famine) v.cond.famine = emit('famine', `${v.name} is going hungry.`, { v: v.id, because: [v.cond.blight, v.cond.drought, se === 3 ? S.winterEv : 0, v.cond.crowd], w: 3 });
    else if (days > 4 && v.cond.famine) { emit('relief', `The hunger in ${v.name} has passed.`, { v: v.id, because: [v.cond.famine], w: 2 }); v.cond.famine = 0; }
    if (v.cond.fever && !C.members(v).some((p) => p.sick)) v.cond.fever = 0;
    // who sleeps where
    const homeless = rehouse(v), sites = S.buildings.filter((b) => b.v === v.id && b.prog < 1), busy = sites.filter((b) => b.kind !== 'field').length;
    const hs = homes(v), over = hs.reduce((n, h) => n + Math.max(0, living(h) - COST[h.kind].cap), 0) + homeless, apart = C.adults(v).filter((p) => { const sp = C.living(p.spouse); return sp && sp.village === v.id && sp.home !== p.home; }).length / 2;
    const inTents = hs.filter((h) => h.kind === 'tent').reduce((n, h) => n + living(h), 0);
    for (const h of hs) if (h.kind === 'hut' && !living(h)) moveIn(v, h);
    const spare = hs.some((h) => h.kind === 'hut' && !living(h));
    if ((over > 0 || apart > 0) && !v.cond.crowd) v.cond.crowd = emit('crowding', `${v.name} is short of roofs.`, { v: v.id, w: 1 }); else if (!over && !apart) v.cond.crowd = 0;
    const want = (kind, ev, minR, maxR, score) => { if (sites.some((b) => b.kind === kind)) return true; const s = findSite(v, kind, minR, maxR, score); if (!s) return false; const b = raise(v, kind, s[0], s[1], false, ev); sites.push(b); emit('plan', `${v.name} marked out ground for ${NAME[kind]}.`, { v: v.id, x: s[0], z: s[1], because: [ev], w: 1 }); return true; };
    const fields = S.buildings.filter((b) => b.v === v.id && b.kind === 'field').length;
    if (!sites.some((b) => b.kind === 'field') && fields < Math.ceil(v.pop / 6) + Math.min(3, v.hungerYears || 0) && se !== 3) want('field', v.cond.famine || 0, 5, 20, (f, r) => f - r * 3);
    if (busy < (v.pop > 16 ? 2 : 1)) {
      const sheep = S.animals.some((a) => a.type === 'sheep' && a.v === v.id), tale = S.tales.find((t) => t.by[v.id] && t.by[v.id].told >= 8 && t.truth.hero && !C.living(t.truth.hero));
      if (sheep && !v.has.pen && !sites.some((b) => b.kind === 'pen')) { if (want('pen', 0, 4, 10)) { const b = sites.find((x) => x.kind === 'pen'); v.px = b.x + 2; v.pz = b.z + 1.5; } }
      else if (!spare && (over > 0 || apart > 0 || (inTents > 0 && st.wood > 20))) want('hut', v.cond.crowd || 0, 3, 14);
      else if (st.grain >= 4 && !v.has.oven) want('oven', 0, 2, 6);
      else if (Object.values(st).reduce((a, b) => a + b, 0) > v.cap * 0.8) want('store', 0, 3, 10);
      else if ((S.weather.dry >= 4 || v.cond.fever || v.pop >= 12) && !v.has.well) want('well', v.cond.fever || v.cond.drought || 0, 2, 7);
      else if (v.attacks > 0 && !v.has.tower) want('tower', v.lastAttack || 0, 5, 12);
      else if (st.wool >= 4 && !v.has.loom) want('loom', 0, 3, 10);
      else if (v.pop >= 9 && !v.has.smithy && S.nodes.some((n) => n.type === 'ore' && dist(n.x, n.z, v.x, v.z) < 60)) want('smithy', 0, 4, 11);
      else if (v.graves > 0 && v.pop >= 7 && !v.has.shrine) want('shrine', v.firsts.grave || 0, 3, 9);
      else if (tale && !(v.has.monument >= 2) && S.t - (v.lastStone || -1e9) > YEAR * 2) { if (want('monument', tale.ev, 3, 8)) v.lastStone = S.t; }
    }
    // feast days
    const fest = C.festivalToday(v);
    if (fest && !v.gather && days > 2) { const at = cal.day * DAY + 17; v.gather = { kind: 'festival', at, until: at + 4.5, say: `Keeping ${fest.name}.`, ev: emit('festival', `${v.name} keeps ${fest.name} tonight.`, { v: v.id, because: [S.tales.find((t) => t.id === fest.tale)?.ev], w: 2 }) }; for (const u of S.villages) if (u.id !== v.id && (u.rel[v.id] ?? 0) > 0.3 && u.pop > 3) guests(u, v); }
    if (S.weather.dry >= 5 && C.believes(v, 'feast-rain') && !v.gather && days > 3 && S.droughtFeast !== S.cond?.drought) { const at = cal.day * DAY + 17; S.droughtFeast = S.cond?.drought; v.gather = { kind: 'feast', at, until: at + 4, say: 'Feasting to call the rain.', ev: emit('feast', `${v.name} feasts tonight to call the rain, as they believe they must.`, { v: v.id, because: [S.cond?.drought], w: 2 }) }; }
    // coats to those without, sheep in spring, and whether it is time for some to leave
    for (const p of C.members(v)) if (p.age >= WALKS && p.coat <= 0 && st.coats >= 1 && (se >= 2 || S.weather.temp < 6)) { st.coats--; p.coat = 1; p.lk++; }
    if (se === 0 && cal.dos === 1) { const flock = S.animals.filter((a) => a.type === 'sheep' && a.v === v.id); for (const a of flock) a.shorn = false; for (let i = 0; i < Math.min(Math.floor(flock.length / 2), 12 - flock.length); i++) S.animals.push({ id: S.next++, type: 'sheep', v: v.id, x: v.px, z: v.pz, tx: v.px, tz: v.pz, heading: 0, clip: 'idle', moved: 0, hp: 1 }); }
    if (v.cond.famine && days < 0.5) { const a = S.animals.find((x) => x.type === 'sheep' && x.v === v.id && !x.gone); if (a) { a.gone = true; st.meat += 6; } }
    if (cal.day % 4 === v.id % 4) found(v, over + apart);
    thefts(v, days);
    for (const k in v.rel) v.rel[k] += (0.12 - v.rel[k]) * 0.012;
    // food does not keep for ever, and what will not fit under a roof spoils faster
    const total = Object.values(st).reduce((a, b) => a + b, 0), crammed = total > v.cap ? 0.1 : 0;
    st.berries *= 0.93 - crammed; st.meat *= 0.95 - crammed; st.fish *= 0.94 - crammed; st.bread *= 0.985 - crammed; st.grain *= 0.996 - crammed * 0.5;
    if (v.alert && v.alert < S.t) v.alert = 0;
  }
  function guests(u, host) { for (const p of C.adults(u).filter((q) => !q.spouse && q.age < 40).slice(0, 3)) plan(p, 'trade', [['go', ...C.seat(p, host, 3)], ['do', 2.5, 'cheer'], ['fx', 'visit'], ['fx', 'visit'], ['go', u.sx, u.sz]], `Walking to ${host.name} for the festival.`); }
  function thefts(v, days) {
    if (days > 3 || foodOf(v) < 5) return;
    const t = best(C.adults(v).filter((p) => p.g.honest < 0.36 && p.need.food < 0.6 && !(C.believes(v, 'sky-thieves') && p.g.nerve < 0.6)), (p) => -p.g.honest); if (!t || !chance(S, 0.3)) return;
    let got = 0; for (const f of ['bread', 'meat', 'fish', 'grain', 'berries']) { const k = Math.min(4 - got, Math.floor(v.stock[f])); v.stock[f] -= k; got += k; } t.need.food = 1; for (const id of t.kids) { const k = C.living(id); if (k) k.need.food = 1; }
    const witness = chance(S, 0.35) && best(C.adults(v).filter((p) => p.id !== t.id), (p) => p.g.nerve + rnd(S));
    if (witness) {
      const e = emit('theft', `${witness.name} caught ${t.name} taking food from the store by night.`, { who: [t.id, witness.id], v: v.id, because: [v.cond.famine], w: 2 }); t.thief = true;
      const hard = C.believes(v, 'sky-thieves') ? 2 : 1; for (const q of C.adults(v)) if (q.id !== t.id) like(q, t, -0.22 * hard); think(t, 'shamed', -0.2 * hard, 6 * DAY, e);
    } else { const e = emit('theft', `Food went missing from the store in ${v.name}.`, { v: v.id, because: [v.cond.famine], w: 1 }); C.rumour(v, t, e, 'Food went missing from the store.'); }
  }
  // When a village is full, the restless leave to start another.
  function found(v, crowd) {
    if (v.pop < 22 || S.villages.filter((u) => u.pop > 0).length >= 5 || S.people.some((p) => p.settling) || S.t - (v.lastSplit || 0) < YEAR) return;
    if (v.pop < 30 && crowd < 2 && foodDays(v) > 4) return;
    const site = S.sites.find((s) => S.villages.every((u) => u.pop === 0 || dist(u.x, u.z, s.x, s.z) > 30) && dist(s.x, s.z, v.x, v.z) < 75 && L.occ[s.z * N + s.x] === 0 && T.path(v.sx, v.sz, s.x + 0.5, s.z + 0.5).length > 2); if (!site) return;
    const lead = best(C.adults(v).filter((p) => p.age < 42 && p.id !== v.head && p.spouse !== v.head && !p.sick), (p) => p.g.nerve + p.g.zest + (C.home(p)?.kind === 'hut' ? 0 : 0.6) - (p.kids.length > 2 ? 0.5 : 0)); if (!lead) return;
    const party = [lead], take = (p) => { if (p && !party.includes(p) && p.village === v.id && p.id !== v.head) party.push(p); };
    take(C.living(lead.spouse)); lead.kids.forEach((id) => { const k = C.living(id); if (k && k.age < ADULT) take(k); });
    for (const p of C.adults(v).filter((q) => q.age < 46).sort((a, b) => ((lead.rel[b.id]?.a ?? 0) - (lead.rel[a.id]?.a ?? 0)) || a.id - b.id)) { if (party.filter((q) => q.age >= ADULT).length >= Math.min(8, Math.floor(v.pop / 3.2))) break; if ((lead.rel[p.id]?.a ?? 0) < -0.1 || p.spouse === v.head) continue; take(p); take(C.living(p.spouse)); p.kids.forEach((id) => { const k = C.living(id); if (k && k.age < ADULT) take(k); }); }
    if (party.filter((p) => p.age >= ADULT).length < 4) return;
    const u = newVillage(site.x, site.z, v); u.why = v.cond.crowd || v.cond.famine || 0; v.lastSplit = S.t; u.rel[v.id] = 0.6; v.rel[u.id] = 0.6; u.customs = JSON.parse(JSON.stringify(v.customs.filter((c) => c.k !== 'taboo')));
    for (const t of S.tales) if (t.by[v.id]) t.by[u.id] = JSON.parse(JSON.stringify(t.by[v.id]));
    const share = party.length / v.pop; for (const k in v.stock) { const n = Math.floor(v.stock[k] * share * 0.9); v.stock[k] -= n; u.stock[k] = n; }
    const flock = S.animals.filter((a) => a.type === 'sheep' && a.v === v.id); for (const a of flock.slice(0, Math.floor(flock.length * share))) { a.v = u.id; a.x = site.x + 2; a.z = site.z + 2; }
    for (const p of party) { p.settling = u.id; if (p.age >= WALKS) plan(p, 'settle', [['go', site.x + 0.5 + between(S, -2, 2), site.z + 2 + between(S, 0, 2)], ['fx', 'settle', u.id]], `Leaving ${v.name} to start again at a new fire.`); }
    emit('exodus', `${nm(lead)} and ${party.length - 1} others packed what they could carry and left ${v.name} to found a new village.`, { who: [lead.id], v: v.id, because: [u.why], w: 3 });
  }

  // --- the living land ------------------------------------------------------------
  function weather() {
    const W = S.weather, se = season(), was = W.kind, r = rnd(S), wet = [0.36, 0.2, 0.36, 0.3][se];
    W.kind = r < wet * 0.16 && se < 3 ? 'storm' : r < wet ? (se === 3 ? 'snow' : 'rain') : 'clear';
    if (W.cold > 0) W.cold--;
    W.base = [11, 21, 9, -3][se] + (rnd(S) - 0.5) * 6 - (W.cold > 0 ? 9 : 0);
    if (W.kind === 'clear') W.dry++; else { if (W.dry >= 5 && S.cond?.drought) { emit('rain', 'Rain at last. The drought is broken.', { because: [S.cond.drought], w: 2 }); S.cond.drought = 0; for (const v of S.villages) v.cond.drought = 0; } W.dry = 0; S.fires = S.fires.filter(() => chance(S, 0.15)); }
    if (!S.cond) S.cond = {};
    if (W.dry === 5 && (se === 1 || se === 2) && !S.cond.drought) { S.cond.drought = emit('drought', 'No rain for five days. The ground is cracking.', { w: 3 }); for (const v of S.villages) v.cond.drought = S.cond.drought; }
    if (W.kind === 'storm' && chance(S, 0.5)) { const v = pick(S, S.villages), t = best(S.trees.filter((x) => dist(x.x, x.z, v.x, v.z) < 30 && dist(x.x, x.z, v.x, v.z) > 8), () => rnd(S)); if (t) { const e = emit('storm', `Lightning struck a tree near ${v.name}.`, { v: v.id, x: t.x, z: t.z, w: 2 }); ignite(t.x, t.z, e); C.omen('lightning', t.x, t.z, e); } }
  }
  function ignite(x, z, ev) { x = Math.floor(x); z = Math.floor(z); if (!T.inside(x, z) || S.fires.some((f) => f.x === x && f.z === z)) return; S.fires.push({ x, z, h: 5, ev }); if (!S.blaze || S.blaze.done) S.blaze = { ev, n: 0, x, z, huts: 0 }; }
  function burn() {
    if (!S.fires.length) { if (S.blaze && !S.blaze.done) { S.blaze.done = true; if (S.blaze.n >= 6 || S.blaze.huts) emit('fire', `The fire is out. It took ${S.blaze.n} trees${S.blaze.huts ? ` and ${S.blaze.huts} building${S.blaze.huts > 1 ? 's' : ''}` : ''}.`, { x: S.blaze.x, z: S.blaze.z, because: [S.blaze.ev], w: 4, place: S.blaze.n > 20 ? 'the Burnt Wood' : 'Cinder Field', tale: { kind: 'fire', tone: 'sorrow', name: '', n: S.blaze.n, all: true } }); } return; }
    const wet = S.weather.kind !== 'clear', dry = S.weather.dry >= 4 ? 0.3 : S.weather.dry >= 2 ? 0.17 : 0.09, next = [];
    for (const f of S.fires) {
      f.h -= wet ? 3 : 1;
      if (!wet && S.fires.length + next.length < 90) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const x = f.x + dx, z = f.z + dz; if (!T.inside(x, z) || L.burnt[z * N + x] || S.fires.some((g) => g.x === x && g.z === z) || next.some((g) => g.x === x && g.z === z)) continue;
        const fuel = S.trees.some((t) => Math.floor(t.x) === x && Math.floor(t.z) === z) || (L.occ[z * N + x] > 0 && S.buildings.some((b) => b.id === L.occ[z * N + x] && b.kind !== 'hearth' && b.kind !== 'well' && b.kind !== 'monument' && b.kind !== 'shrine' && b.kind !== 'oven'));
        if (fuel && chance(S, dry)) next.push({ x, z, h: 4, ev: f.ev });
      }
      if (f.h <= 0) {
        const i = f.z * N + f.x; L.burnt[i] = 200; L.fert[i] = Math.min(255, L.fert[i] + 30); C.dirty.add(i);
        const before = S.trees.length; S.trees = S.trees.filter((t) => !(Math.floor(t.x) === f.x && Math.floor(t.z) === f.z)); if (S.blaze) S.blaze.n += before - S.trees.length; if (before !== S.trees.length) C.treeRev++;
        const b = L.occ[i] > 0 && S.buildings.find((x) => x.id === L.occ[i]);
        if (b && b.kind !== 'hearth') { const v = village(b.v); razed(b); if (S.blaze) S.blaze.huts++; emit('fire', `The ${b.kind} in ${v.name} burned down.`, { v: v.id, x: b.x, z: b.z, because: [f.ev], w: 3 }); for (const p of C.members(v)) if (p.home === b.id) { p.home = 0; think(p, 'burnt out', -0.2, 8 * DAY, f.ev); if (p.inside && dist(p.x, p.z, b.x, b.z) < 4) { p.inside = false; drop(p); if (chance(S, 0.25)) C.wound(p, between(S, 0.3, 0.9), 'in the fire', f.ev, 'arm'); } } }
      }
    }
    S.fires = S.fires.filter((f) => f.h > 0).concat(next);
    for (const p of S.people) if (!p.inside && p.age >= WALKS && S.fires.some((f) => Math.abs(f.x - p.x) < 1.5 && Math.abs(f.z - p.z) < 1.5) && p.task?.k !== 'douse' && p.task?.k !== 'flee') { const v = village(p.village); plan(p, 'flee', [['go', v.x + between(S, -2, 2), v.z + 3]], 'Fire!'); }
  }
  function razed(b) { const v = village(b.v); for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) { L.occ[(b.z + dz) * N + b.x + dx] = 0; C.dirty.add((b.z + dz) * N + b.x + dx); } S.buildings.splice(S.buildings.indexOf(b), 1); if (b.prog >= 1 && v.has[b.kind]) v.has[b.kind]--; }
  function ecology() {
    const cal = calendar(), se = cal.season, grown = se < 2, rain = S.weather.kind !== 'clear';
    for (const t of S.trees) t.age += se === 3 ? 0.3 : 1;
    if (grown && S.trees.length < 2600) for (let i = 0, n = S.trees.length; i < n; i++) { const t = S.trees[i]; if (t.age < 30 || !chance(S, 0.008)) continue; const x = t.x + between(S, -3.5, 3.5), z = t.z + between(S, -3.5, 3.5), j = T.idx(x, z); if (!T.inside(x, z) || L.kind[j] !== GRASS || L.occ[j] !== 0 || L.wear[j] > 50 || S.trees.some((o) => Math.abs(o.x - x) < 1.1 && Math.abs(o.z - z) < 1.1)) continue; S.trees.push({ id: S.next++, x, z, kind: t.kind, age: 0 }); }
    for (const n of S.nodes) if (n.type === 'bush') n.n = se === 3 ? 0 : Math.min(n.max, n.n + (se === 0 ? 0.7 : 2) * (rain || S.weather.dry < 3 ? 1 : 0.4));
    for (const b of S.buildings) {
      if (b.kind !== 'field' || b.prog < 1) continue; const v = village(b.v), i = (b.z + 1) * N + b.x + 1;
      if (b.stage === 'grow') { const wet = S.weather.dry < 3 ? 1 : v.has.well || T.near(b.x, b.z, 4, (x, z) => T.kindAt(x, z) <= SHALLOW) ? 0.75 : 0.35; if (se < 2) b.grow += (0.45 + 0.55 * L.fert[i] / 255) * wet * (b.blight ? 0.35 : 1) / 4.6; if (se === 2) { b.stage = 'ripe'; b.left = Math.round(64 * clamp(b.grow, 0.05, 1.25)); } }
      else if (b.stage === 'ripe' && se === 3) { b.stage = 'stubble'; if (b.left > 20) emit('waste', `Grain was left to rot in the field at ${v.name}: too few hands at harvest.`, { v: v.id, w: 2 }); b.left = 0; }
      else if (b.stage === 'stubble' && se === 0) b.stage = 'fallow';
    }
    if (cal.day % 2 === 0) for (let j = 0, M = 2 * N; j < M * M; j++) { const w = L.trail[j]; if (w) { L.trail[j] = w - 1; if ((w >> 4) !== ((w - 1) >> 4)) C.dirty.add((((j / M) | 0) >> 1) * N + ((j % M) >> 1)); } }
    if (cal.day % 2 === 0) for (let i = 0; i < N * N; i++) { const w = L.wear[i]; if (w) L.wear[i] = w - 1; if (L.burnt[i]) { L.burnt[i] -= 4; if (L.burnt[i] < 8) { L.burnt[i] = 0; C.dirty.add(i); } } }
    if (se === 0 && cal.dos === 2) { const deer = S.animals.filter((a) => a.type === 'deer'); if (deer.length < 44) for (const d of deer) if (chance(S, 0.35)) S.animals.push({ id: S.next++, type: 'deer', x: d.x, z: d.z, tx: d.x, tz: d.z, hx: d.hx, hz: d.hz, heading: 0, clip: 'idle', moved: 0, hp: 1 }); for (const pk of S.packs) if (S.animals.filter((a) => a.pack === pk.id).length < 5 && pk.hunger < 3) S.animals.push({ id: S.next++, type: 'wolf', pack: pk.id, x: pk.x, z: pk.z, tx: pk.x, tz: pk.z, heading: 0, clip: 'idle', moved: 0, hp: 1, raid: false }); }
    C.treeRev++;
    // season turns
    if (cal.dos === 1) {
      if (se === 3) S.winterEv = emit('season', `Winter closed in on year ${cal.year}.`, { w: 1 });
      if (se === 3) for (const v of S.villages) { if (v.pop && v.harvested >= 0 && S.buildings.some((b) => b.v === v.id && b.kind === 'field')) emit('harvest', `${v.name} brought in ${v.harvested} measures of grain this year${v.harvested < v.pop * 6 ? ', not enough' : v.harvested > v.pop * 13 ? ', more than anyone remembers' : ''}.`, { v: v.id, because: [v.harvested < v.pop * 6 ? (v.cond.blight || S.cond?.drought) : 0], w: 2 }); v.harvested = 0; v.cond.blight = 0; }
      if (se === 0 && cal.year > 1) for (const v of S.villages) { if (!v.pop) continue; const lost = S.events.filter((e) => e.type === 'death' && e.v === v.id && S.t - e.t < SEASON && (e.text.includes('hunger') || e.text.includes('cold'))); if (lost.length >= 2) { v.hungerYears = (v.hungerYears || 0) + 1; emit('winter', `${v.name} came through the hungry winter ${lost.length} fewer.`, { v: v.id, because: [lost[0].id, S.winterEv], w: 4, tale: { kind: 'winter', tone: 'sorrow', name: '', n: lost.length, x: v.name } }); } }
    }
  }

  // --- animals --------------------------------------------------------------------
  const SPEED = { sheep: 7, deer: 11, wolf: 15 };
  C.tickAnimals = (dt) => {
    for (const a of S.animals) {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d < 0.15) { a.clip = a.type === 'wolf' ? 'idle' : (a.id + Math.floor(S.t)) % 3 ? 'graze' : 'idle'; continue; }
      const step = Math.min(d, SPEED[a.type] * (a.fast ? 2.6 : 1) * dt), nx = a.x + dx / d * step, nz = a.z + dz / d * step;
      if (!T.open(nx, nz) && a.type !== 'wolf') { a.tx = a.x; a.tz = a.z; continue; }
      a.x = nx; a.z = nz; a.moved += step; a.heading = Math.atan2(dx, dz); a.clip = 'walk';
    }
  };
  function hourlyAnimals(h) {
    const dark = night(); let swept = false;
    for (const a of S.animals) {
      if (a.gone) { swept = true; continue; }
      if (a.type === 'deer') {
        const p = S.people.find((q) => !q.inside && Math.abs(q.x - a.x) < 5 && Math.abs(q.z - a.z) < 5);
        if (p) { const dx = a.x - p.x, dz = a.z - p.z, d = Math.sqrt(dx * dx + dz * dz) || 1; a.tx = clamp(a.x + dx / d * 9, 2, N - 3); a.tz = clamp(a.z + dz / d * 9, 2, N - 3); a.fast = true; }
        else if ((a.id + h) % 2 === 0) { a.fast = false; a.tx = clamp(a.hx + between(S, -6, 6), 2, N - 3); a.tz = clamp(a.hz + between(S, -6, 6), 2, N - 3); }
      } else if (a.type === 'sheep') {
        const v = village(a.v); if (!v) continue; const pen = built(v, 'pen')[0];
        if (dark || S.weather.kind === 'storm') { a.tx = pen ? pen.x + 0.8 + (a.id % 3) * 0.9 : v.x + 2 + (a.id % 3); a.tz = pen ? pen.z + 0.8 + (a.id % 2) : v.z + 3; }
        else if ((a.id + h) % 2 === 0) { a.tx = v.px + between(S, -4.5, 4.5); a.tz = v.pz + 3 + between(S, 0, 6); }
      } else if (a.type === 'wolf') wolfThink(a, h, dark);
    }
    if (swept) S.animals = S.animals.filter((a) => !a.gone);
  }
  function wolfThink(a, h, dark) {
    const pk = S.packs.find((x) => x.id === a.pack); if (!pk) { a.gone = true; return; }
    if (pk.mode === 'stalk' && (h % DAY >= 21 || h % DAY < 3)) pk.mode = 'raid';
    if (pk.mode !== 'raid') { a.raid = false; a.fast = false; if ((a.id + h) % 3 === 0) { a.tx = clamp(pk.x + between(S, -7, 7), 2, N - 3); a.tz = clamp(pk.z + between(S, -7, 7), 2, N - 3); } return; }
    const v = village(pk.target); a.raid = true; a.fast = true;
    if (!v || (h % DAY >= 6 && h % DAY < 20) || a.hp < 0.5) { a.tx = pk.x; a.tz = pk.z; if (h % DAY >= 6 && h % DAY < 20) { pk.mode = 'roam'; pk.hunger = Math.max(0, pk.hunger - 2); } return; }
    const guards = S.people.filter((p) => p.village === v.id && p.task?.k === 'guard' && !p.gone).length;
    const sheep = best(S.animals.filter((s) => s.type === 'sheep' && s.v === v.id && !s.gone), (s) => -dist(s.x, s.z, a.x, a.z));
    const prey = best(S.people.filter((p) => p.village === v.id && !p.inside && !p.gone && p.age >= WALKS && dist(p.x, p.z, a.x, a.z) < 9), (p) => -dist(p.x, p.z, a.x, a.z) - (p.task?.k === 'fight' ? 5 : 0));
    if (sheep && dist(sheep.x, sheep.z, a.x, a.z) < 2 && chance(S, guards ? 0.35 : 0.8)) {
      sheep.gone = true; pk.hunger = 0; pk.took = (pk.took || 0) + 1; v.attacks++; v.alert = S.t + 4 * DAY;
      v.lastAttack = emit('attack', `Wolves took a ewe from ${v.name} in the night.`, { v: v.id, x: sheep.x, z: sheep.z, because: [pk.ev], w: 3 });
      if (pk.took >= 2) { pk.mode = 'roam'; pk.took = 0; }
    } else if (prey && dist(prey.x, prey.z, a.x, a.z) < 1.8 && prey.task?.k !== 'fight' && chance(S, 0.5)) {
      v.attacks++; v.alert = S.t + 4 * DAY; v.lastAttack = emit('attack', `A wolf set on ${prey.name} in the dark.`, { who: [prey.id], v: v.id, x: prey.x, z: prey.z, because: [pk.ev], w: 3 });
      C.wound(prey, between(S, 0.25, 1.02), 'by wolves', v.lastAttack);
    }
    const goal = sheep || prey || { x: v.px, z: v.pz }; a.tx = goal.x + between(S, -1, 1); a.tz = goal.z + between(S, -1, 1);
  }
  function packsDaily() {
    const se = season();
    for (const pk of S.packs) {
      const wolves = S.animals.filter((a) => a.pack === pk.id && !a.gone); if (!wolves.length) { pk.dead = true; continue; }
      pk.hunger += se === 3 ? 1.6 : 1;
      const deer = S.animals.find((a) => a.type === 'deer' && !a.gone && dist(a.x, a.z, pk.x, pk.z) < 20); if (deer && pk.hunger > 1.5 && pk.mode === 'roam' && chance(S, se === 3 ? 0.35 : 0.8)) { deer.gone = true; pk.hunger = 0; }
      if (pk.hunger >= 4 && pk.mode === 'roam') { const v = best(S.villages.filter((u) => u.pop > 0 && dist(u.x, u.z, pk.x, pk.z) < 80), (u) => -dist(u.x, u.z, pk.x, pk.z)); if (v) { pk.mode = 'stalk'; pk.target = v.id; pk.took = 0; pk.ev = emit('wolves', `Hunger drove the wolf pack down toward ${v.name}.`, { v: v.id, x: pk.x, z: pk.z, because: [se === 3 ? S.winterEv : 0, pk.sent], w: 2 }); } }
    }
    S.packs = S.packs.filter((p) => !p.dead);
  }

  // --- incidents: what the storyteller (or a god) can send -----------------------------
  const edge = (v) => { const s = T.near(v.x + (v.x < N / 2 ? -1 : 1) * 38, v.z + between(S, -20, 20), 14, (x, z) => T.open(x, z) && L.kind[z * N + x] !== SHALLOW); return s || [v.x + 10, v.z + 10]; };
  function arrive(v, x, z, count, god = 0) {
    const fam = houseName(S), folk = [], one = (o) => { const p = C.newPerson({ village: v.id, x: x + between(S, -1, 1), z: z + between(S, -1, 1), family: fam, ...o }); p.skill[pick(S, ['farm', 'heal', 'craft', 'hunt', 'build', 'lore'])] = between(S, 6, 9); p.home = 0; folk.push(p); return p; };
    const a = one({ age: between(S, 18, 38) }); if (count > 1) { const b = one({ age: between(S, 18, 38), sex: a.sex === 'f' ? 'm' : 'f' }); a.spouse = b.id; b.spouse = a.id; like(a, b, 0.7); like(b, a, 0.7); if (count > 2) { const c = one({ age: between(S, 4, 12), mother: (a.sex === 'f' ? a : b).id, father: (a.sex === 'f' ? b : a).id }); a.kids.push(c.id); b.kids.push(c.id); } }
    for (const p of folk) plan(p, 'settle', [['go', v.sx + between(S, -1, 1), v.sz + 1], ['fx', 'join', v.id]], `Looking for a fire to sit at.`);
    v.pop = C.members(v).length;
    return emit('stranger', count > 1 ? `${a.name} ${fam} and ${count - 1 > 1 ? 'family' : C.living(a.spouse).name} came out of the wild and asked ${v.name} for a place at the fire.` : `A stranger, ${a.name} ${fam}, came out of the wild and asked ${v.name} for a place at the fire.`, { who: folk.map((p) => p.id), v: v.id, x, z, because: [god], w: 3, tale: count === 1 ? { kind: 'stranger', tone: 'wonder', hero: a.id, x: v.name } : null });
  }
  function starfall(x, z, v, god = 0) {
    x = Math.floor(x); z = Math.floor(z); if (!T.open(x, z)) { const s = T.near(x, z, 8, (a, b) => T.open(a, b)); if (!s) return 0; [x, z] = s; }
    S.nodes.push({ id: S.next++, type: 'ore', x: x + 0.5, z: z + 0.5, n: 30, star: true }); L.burnt[z * N + x] = 255; C.dirty.add(z * N + x); C.treeRev++;
    const finder = v && best(C.adults(v), (p) => -dist(p.x, p.z, x, z) + p.g.nerve * 6);
    const e = emit('starfall', `A star fell out of the night${v ? ` near ${v.name}` : ''}${finder ? `. ${finder.name} was first to reach it: a lump of sky-iron, still warm.` : '.'}`, { who: finder ? [finder.id] : [], v: v?.id, x, z, because: [god], w: 4, place: 'Starfall', tale: finder ? { kind: 'starfall', tone: 'wonder', hero: finder.id, all: true } : null });
    if (finder) plan(finder, 'star', [['go', x + 0.5, z + 1.3], ['do', 0.6, 'idle'], ['fx', 'star']], 'Something fell from the sky. I have to see it.');
    return e;
  }
  Object.assign(C.inc, {
    stranger: (v) => arrive(v, ...edge(v), 1 + Math.floor(rnd(S) * 3)),
    trader: (v) => {
      const give = best(Object.keys(SURPLUS).filter((r) => surplus(v, r) >= 4), (r) => surplus(v, r)); if (!give) return 0;
      const want = v.stock.tools < v.pop * 0.3 ? 'tools' : foodDays(v) < 5 ? 'grain' : 'cloth', n = Math.min(12, Math.floor(surplus(v, give))), got = want === 'tools' ? Math.max(1, Math.round(n / 4)) : want === 'cloth' ? Math.round(n / 3) : n;
      v.stock[give] -= n; v.stock[want] += got; S.cart = { v: v.id, x: v.sx + 1.5, z: v.sz + 1.2, until: S.t + 20 };
      return emit('trader', `A trader stopped at ${v.name}: ${n} ${give} for ${got} ${want}, and the news from over the hills.`, { v: v.id, w: 2 });
    },
    bounty: (v) => { for (const n of S.nodes) if (n.type === 'bush') n.n = n.max; for (let i = 0; i < 5; i++) { const d = S.animals.find((a) => a.type === 'deer'); if (d) S.animals.push({ ...d, id: S.next++ }); } return emit('bounty', 'A mild spell. The bushes are heavy and the deer have come back.', { v: v.id, w: 2 }); },
    wolves: (v) => { let pk = best(S.packs, (p) => -dist(p.x, p.z, v.x, v.z)); if (!pk) { const s = edge(v); pk = spawnPack(s[0], s[1], 3 + Math.floor(rnd(S) * 2)); } pk.hunger = 4; return 1; },
    fever: (v) => { const sick = C.members(v).filter((p) => !p.sick && p.age >= WALKS).slice(0, 1 + Math.floor(rnd(S) * 2)); if (!sick.length) return 0; v.cond.fever = emit('fever', `Fever has come to ${v.name}. ${sick.map((p) => p.name).join(' and ')} took to bed.`, { who: sick.map((p) => p.id), v: v.id, w: 2 }); for (const p of sick) p.sick = { sev: 0.3, ev: v.cond.fever, d: 0 }; return v.cond.fever; },
    blight: (v) => { const f = S.buildings.find((b) => b.kind === 'field' && b.v === v.id && b.stage === 'grow' && !b.blight); if (!f) return 0; f.blight = 1; v.cond.blight = emit('blight', `Blight has got into a field at ${v.name}. The leaves are spotting black.`, { v: v.id, x: f.x, z: f.z, w: 2 }); return v.cond.blight; },
    storm: (v) => { const t = best(S.trees.filter((x) => dist(x.x, x.z, v.x, v.z) < 26 && dist(x.x, x.z, v.x, v.z) > 7), () => rnd(S)); if (!t) return 0; S.weather.kind = 'storm'; const e = emit('storm', `A dry storm broke over ${v.name}. Lightning struck the trees.`, { v: v.id, x: t.x, z: t.z, w: 2 }); ignite(t.x, t.z, e); C.omen('lightning', t.x, t.z, e); return e; },
    frost: (v) => { S.weather.cold = 3; const e = emit('frost', 'A killing frost came down out of the north.', { w: 2 }); for (const u of S.villages) u.cond.cold = e; return e; },
    star: (v) => { const s = T.near(v.x + between(S, -22, 22), v.z + between(S, -22, 22), 8, (x, z) => T.open(x, z) && dist(x, z, v.x, v.z) > 9); if (!s) return 0; const e = starfall(s[0], s[1], v); C.omen('star', s[0], s[1], e); return e; },
  });
  // A god acts: the player's hand. People will explain it however they can.
  C.god = (kind, x, z) => {
    x = clamp(x, 2, N - 3); z = clamp(z, 2, N - 3); S.gods++;
    const v = best(S.villages.filter((u) => u.pop > 0), (u) => -dist(u.x, u.z, x, z)), near = v && dist(v.x, v.z, x, z) < 45 ? ` near ${v.name}` : '';
    let e = 0;
    if (kind === 'rain') { e = emit('omen', `Rain came out of a clear sky${near}.`, { v: v?.id, x, z, w: 2 }); S.weather.kind = 'rain'; S.weather.dry = 0; S.fires = []; if (S.cond?.drought) { emit('rain', 'The drought is broken.', { because: [S.cond.drought, e], w: 2 }); S.cond.drought = 0; for (const u of S.villages) u.cond.drought = 0; } for (const b of S.buildings) if (b.kind === 'field' && b.stage === 'grow') b.grow += 0.06; }
    else if (kind === 'lightning') { e = emit('omen', `Lightning struck out of nowhere${near}.`, { v: v?.id, x, z, w: 2 }); const t = best(S.trees.filter((o) => Math.abs(o.x - x) < 2.5 && Math.abs(o.z - z) < 2.5), (o) => -dist(o.x, o.z, x, z)); ignite(t ? t.x : x, t ? t.z : z, e); const hit = S.people.find((p) => !p.inside && dist(p.x, p.z, x, z) < 1.2); if (hit) C.wound(hit, between(S, 0.6, 1.05), 'by lightning', e, 'chest'); L.burnt[Math.floor(z) * N + Math.floor(x)] = 255; C.dirty.add(Math.floor(z) * N + Math.floor(x)); }
    else if (kind === 'wolves' && v) { e = emit('omen', `A wolf pack appeared${near} as if called.`, { v: v.id, x, z, w: 2 }); const pk = spawnPack(x, z, 3); pk.hunger = 4; pk.sent = e; }
    else if (kind === 'stranger' && v) e = arrive(v, x, z, 1, emit('omen', `Someone walked out of the empty wild${near}.`, { v: v.id, x, z, w: 1 }));
    else if (kind === 'bounty') { e = emit('omen', `The land${near} turned suddenly generous.`, { v: v?.id, x, z, w: 2 }); for (let dz = -8; dz <= 8; dz++) for (let dx = -8; dx <= 8; dx++) { const tx = Math.floor(x) + dx, tz = Math.floor(z) + dz; if (T.inside(tx, tz) && L.kind[tz * N + tx] === GRASS) { L.fert[tz * N + tx] = Math.min(255, L.fert[tz * N + tx] + 50); C.dirty.add(tz * N + tx); } } for (const n of S.nodes) if (n.type === 'bush' && dist(n.x, n.z, x, z) < 14) n.n = n.max; for (const b of S.buildings) if (b.kind === 'field' && dist(b.x, b.z, x, z) < 12 && b.stage === 'grow') b.grow += 0.3; }
    else if (kind === 'star') e = starfall(x, z, near ? v : null, emit('omen', `The night sky tore open${near}.`, { v: v?.id, x, z, w: 1 }));
    if (e) C.omen(kind, x, z, e);
    return e;
  };

  // --- the clock ------------------------------------------------------------------
  C.treeRev = 0;
  C.hourly = (h) => {
    const W = S.weather, hr = h % DAY; W.temp = (W.base ?? 12) - (hr >= 21 || hr < 6 ? 6 : hr < 9 || hr > 18 ? 3 : 0);
    for (const v of S.villages) {
      if (!v.pop) continue;
      if (v.fuel > 0) v.fuel = Math.max(0, v.fuel - (hr >= 18 || hr < 7 || W.temp < 8 ? 1 : 0.2));
      if (v.gather && S.t >= v.gather.until) { if (v.gather.kind === 'wedding') marry(v); v.gather = null; }
      postJobs(v);
    }
    burn(); hourlyAnimals(h);
    for (const b of S.bodies) if (S.t - b.t > 3 * DAY) { b.rot = true; emit('unburied', `${C.anyone(b.id)?.name ?? 'Someone'} was never buried.`, { v: b.v, w: 2 }); for (const p of S.people) if (p.village === b.v) think(p, 'unburied', -0.1, 5 * DAY); }
    if (S.bodies.some((b) => b.rot)) S.bodies = S.bodies.filter((b) => !b.rot);
    if (S.cart && S.t > S.cart.until) S.cart = null;
  };
  C.daily = () => {
    weather(); ecology(); packsDaily();
    for (const v of S.villages) council(v);
    C.storyteller(); C.rumoursDaily(); C.prune();
    S.hist.push([calendar().day, S.people.length, ...S.villages.map((v) => v.pop)]); if (S.hist.length > 1500) S.hist.splice(0, 2);
    if (S.people.some((p) => p.gone)) C.sweep = true;
  };
  C.razed = razed; C.ignite = ignite; C.postJobs = postJobs;
}
