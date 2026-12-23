// Emberwick Saga: the land and everything on it that is not a person. Weather by the hour,
// seasons by the day of a real year, fire, growth, animals that each keep their own time,
// the troubles a storyteller can send, and the hand of a god.
import { rnd, rndOf, pick, chance, between, best, dist, clamp, houseName, regrow, lifeOf, landRules, SHALLOW, GRASS } from './world.js?b=73';
import { newGrounds, GROW } from './grow.js?b=73';
import { DAY, YEAR, WALKS, ADULT, ELDER, meanTemp, hourTemp } from './clock.js?b=73';
import { num } from './legends.js?b=73';
import { shapeAnimal } from './shape.js?b=73';

const ROOF_BOLT = 0.05;                     // (build 72) how often a bolt near a settlement finds its great roof and not a tree
export function installWild(C) {
  const { S, T, FX, emit, nm, calendar, village, think, like, plan, note, gripe } = C, L = S.land, N = S.N, aniById = C.aniById;
  const { X0: BX0, Z0: BZ0, W: BW, H: BH, X1: BX1, Z1: BZ1 } = C.T, IX = (x, z) => (z - BZ0) * BW + x - BX0;      // (build 67: the land's box, world.js boxOf)

  // --- weather --------------------------------------------------------------------
  // Each dawn sets the day's warmth; each hour the sky may change. Long settled spells are what make droughts.
  function weatherDaily() {
    const W = S.weather, cal = calendar(), se = cal.season;
    W.dev = (W.dev || 0) * 0.7 + (rnd(S) - 0.5) * 5; if (W.cold > 0) W.cold--;
    W.base = meanTemp(cal.doy) + W.dev - (W.cold > 0 ? 8 : 0);
    if (W.settled > 0) W.settled--; else if (chance(S, [0.05, 0.11, 0.06, 0.03][se])) W.settled = 4 + Math.floor(rnd(S) * rnd(S) * 40);
    W.rained = !!W.wet; W.wet = false; if (W.rained) W.dry = 0; else W.dry++;
    if (!S.cond) S.cond = {};
    if (W.dry === 21 && (se === 1 || se === 2) && !S.cond.drought) { S.cond.drought = emit('drought', 'No rain for three weeks. The ground is cracking.', { w: 3 }); for (const v of S.villages) v.cond.drought = S.cond.drought; }
    W.temp = W.base + hourTemp(S.t % DAY) - (W.kind === 'clear' ? 0 : 1.5);      // (build 58: as weatherHourly has it, the
    W.kind = fallsAs(W);                                                         // cloud's chill and what falls in it, at once)
  }
  function wet() {
    const W = S.weather; W.wet = true;
    if (S.cond?.drought && W.kind !== 'snow') { emit('rain', 'Rain at last. The drought is broken.', { because: [S.cond.drought], w: 2 }); S.cond.drought = 0; for (const v of S.villages) v.cond.drought = 0; }
    if (S.fires.length) { for (const f of S.fires) C.dirty.add(IX(f.x, f.z)); S.fires = S.fires.filter(() => chance(S, 0.15)); }
    // (build 72, the second land: the great roof is the tallest thing in a settlement, and now and then the bolt finds it and
    // not a tree. It is set alight where it was struck; doused in time it stands, else it burns down and the standing it
    // gave is lost until it is raised again: moot.js)
    if (S.gen >= 2) { if (W.kind === 'storm' && S.villages.length && chance(S, 0.5)) {
      const v = pick(S, S.villages), gr = v.pop && C.greatRoof ? C.greatRoof(v) : null;
      if (gr && chance(S, ROOF_BOLT)) {
        const x = gr.x + Math.floor(gr.w / 2), z = gr.z + Math.floor(gr.d / 2), e = emit('roofbolt', `Lightning struck the roof of the ${C.WORKS[gr.kind].word} at ${v.name} and set it alight.`, { v: v.id, x, z, w: 3, d: { b: gr.id } });
        ignite(x, z, e); C.sky('bolt', x, z); C.omen('lightning', x, z, e); if (C.alight(gr)) C.roofAlight(gr, S.t);
      } else {
        const t = best(S.trees.filter((x) => !x.stump && dist(x.x, x.z, v.x, v.z) < 30 && dist(x.x, x.z, v.x, v.z) > 8), () => rnd(S)); if (t) { const e = emit('storm', `Lightning struck a tree near ${v.name}.`, { v: v.id, x: t.x, z: t.z, w: 2 }); ignite(t.x, t.z, e); C.omen('lightning', t.x, t.z, e); }
      }
    } } else
    if (W.kind === 'storm' && chance(S, 0.5) && S.villages.length) { const v = pick(S, S.villages), t = best(S.trees.filter((x) => !x.stump && dist(x.x, x.z, v.x, v.z) < 30 && dist(x.x, x.z, v.x, v.z) > 8), () => rnd(S)); if (t) { const e = emit('storm', `Lightning struck a tree near ${v.name}.`, { v: v.id, x: t.x, z: t.z, w: 2 }); ignite(t.x, t.z, e); C.omen('lightning', t.x, t.z, e); } }
  }
  function weatherHourly() {
    const W = S.weather, se = calendar().season, snow = W.base < 0.5;
    if (W.kind === 'clear') { if (chance(S, W.settled > 0 ? 0.0015 : [0.026, 0.016, 0.03, 0.025][se])) { W.kind = chance(S, 0.12) && se < 3 && !snow ? 'storm' : snow ? 'snow' : 'rain'; wet(); C.rainCame(); } }
    else { W.wet = true; if (chance(S, 0.28)) W.kind = 'clear'; }
    W.temp = W.base + hourTemp(S.t % DAY) - (W.kind === 'clear' ? 0 : 1.5);
    W.kind = fallsAs(W);
  }
  // (build 58) what falls is what the air is now: rain or a storm in air at freezing or below falls as snow, and snow in
  // air over 2 degrees falls as rain. The day's mean alone chose it as it began, so a rain begun on a mild day went on
  // falling as "rain" at -5 at eight on a frosty morning (seen on the shared valley, 14 December); nothing drawn here
  function fallsAs(W) {
    if ((W.kind === 'rain' || W.kind === 'storm') && W.temp <= 0) return 'snow';
    if (W.kind === 'snow' && W.temp > 2) return 'rain';
    return W.kind;
  }
  C.fallsAs = fallsAs;
  C.weatherDaily = weatherDaily;

  // --- fire -----------------------------------------------------------------------
  function ignite(x, z, ev) { x = Math.floor(x); z = Math.floor(z); if (!T.inside(x, z) || S.fires.some((f) => f.x === x && f.z === z)) return; S.fires.push({ x, z, h: 5, ev }); C.dirty.add(IX(x, z)); if (!S.blaze || S.blaze.done) S.blaze = { ev, n: 0, x, z, huts: 0 }; if (!S.fireAt) C.fireAt(S.ms + 1200000); for (const v of S.villages) if (v.pop && dist(v.x, v.z, x, z) < 26) C.postJobs(v); }
  // Every twenty minutes while anything is alight.
  C.burn = () => {
    const out = () => { if (S.blaze && !S.blaze.done) { S.blaze.done = true; if (S.blaze.n >= 6 || S.blaze.huts) emit('fire', `The fire is out. It took ${S.blaze.n} trees${S.blaze.huts ? ` and ${S.blaze.huts} building${S.blaze.huts > 1 ? 's' : ''}` : ''}.`, { x: S.blaze.x, z: S.blaze.z, because: [S.blaze.ev], w: 4, place: S.blaze.n > 20 ? 'the Burnt Wood' : 'Cinder Field', tale: { kind: 'fire', tone: 'sorrow', name: '', n: S.blaze.n, all: true } }); } };
    if (!S.fires.length) return out();
    const damp = S.weather.kind !== 'clear', dry = S.weather.dry >= 14 ? 0.11 : S.weather.dry >= 5 ? 0.065 : 0.033, next = [];
    for (const f of S.fires) {
      f.h -= (damp ? 3 : 1) / 3;
      if (!damp && S.fires.length + next.length < 90) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const x = f.x + dx, z = f.z + dz; if (!T.inside(x, z) || L.burnt[IX(x, z)] || S.fires.some((g) => g.x === x && g.z === z) || next.some((g) => g.x === x && g.z === z)) continue;
        const fuel = S.trees.some((t) => !t.stump && Math.floor(t.x) === x && Math.floor(t.z) === z) || (L.occ[IX(x, z)] > 0 && S.buildings.some((b) => b.id === L.occ[IX(x, z)] && b.kind !== 'hearth' && b.kind !== 'well' && b.kind !== 'monument' && b.kind !== 'shrine' && b.kind !== 'oven' && b.kind !== 'cellar'));      // (build 73: a stone cellar under turf does not burn)
        if (fuel && chance(S, dry * C.roofCatch(L.occ[IX(x, z)] > 0 && S.buildings.find((b) => b.id === L.occ[IX(x, z)])))) next.push({ x, z, h: 4, ev: f.ev });      // (build 57: thatch catches more readily than shingles)
      }
      if (f.h <= 0) {
        const i = IX(f.x, f.z); L.burnt[i] = 200; L.fert[i] = Math.min(255, L.fert[i] + 30); C.stir(i); C.dirty.add(i);
        const before = S.trees.length; S.trees = S.trees.filter((t) => !(Math.floor(t.x) === f.x && Math.floor(t.z) === f.z)); if (S.blaze) S.blaze.n += before - S.trees.length; if (before !== S.trees.length) C.treeRev++;
        const b = L.occ[i] > 0 && S.buildings.find((x) => x.id === L.occ[i]);
        if (b && b.kind !== 'hearth' && b.kind !== 'cellar') { const v = village(b.v), inside = S.people.filter((p) => p.in === b.id || (p.io && p.io[0] === b.id)); C.razed(b); if (S.blaze) S.blaze.huts++; emit('fire', `The ${b.kind} in ${v.name} burned down.`, { v: v.id, x: b.x, z: b.z, because: [f.ev], w: 3 }); for (const p of C.members(v)) if (p.home === b.id) { p.home = 0; think(p, 'burnt out', -0.2, 30 * DAY, f.ev); gripe(p, 'roof', 1.2, f.ev); } for (const p of inside) { if (chance(S, 0.25)) C.wound(p, between(S, 0.3, 0.9), 'in the fire', f.ev, 'arm'); if (!p.gone) C.drop(p); } }
      }
    }
    S.fires = S.fires.filter((f) => f.h > 0).concat(next); for (const f of next) C.dirty.add(IX(f.x, f.z));
    for (const p of S.people) if (!p.gone && !p.in && p.age >= WALKS && p.task?.k !== 'douse' && p.task?.k !== 'flee') { C.locate(p); if (S.fires.some((f) => Math.abs(f.x + 0.5 - p.x) < 1.5 && Math.abs(f.z + 0.5 - p.z) < 1.5)) { const v = village(p.village); plan(p, 'flee', [['go', v.x + between(S, -2, 2), v.z + 3, 'run'], ['do', 120, 'idle']], 'Fire!'); } }
    if (S.fires.length) C.fireAt(S.ms + 1200000); else out();
  };
  C.ignite = ignite;

  // --- the living land, once a day ---------------------------------------------------
  function ecology() {
    const cal = calendar(), doy = cal.doy, W = S.weather, growing = W.base > 5 && doy >= 15 && doy <= 235, moist = W.rained || W.dry < 6 ? 1 : 0.4;
    // Trees: every one grows, and every one may die: a sapling browsed off by deer or dried out in a drought, a grown
    // tree thrown by a gale, an old one of its years. The dead stand bare for a few years and then come down. An oak
    // stump sends up new shoots; a pine stump only rots.
    const drought = W.dry >= 21, gale = W.kind === 'storm'; let deerN = 0, lost = false; for (const a of S.animals) if (a.type === 'deer' && !a.gone) deerN++;
    const browse = 0.6 + deerN / 30, windfall = (t, n) => { for (const v of S.villages) if (Math.abs(t.x - v.x) < 46 && Math.abs(t.z - v.z) < 46) v.deadwood = Math.min(20, (v.deadwood ?? 8) + n); };
    for (const t of S.trees) {
      if (t.dead) { if (S.t - t.dead > t.fall * YEAR) { t.gone = true; lost = true; windfall(t, 3); } continue; }
      if (t.stump) {
        if (t.kind && !t.rot) { if (growing) { t.age += 0.022; if (t.age >= 1.5) { t.stump = 0; t.cop = 1; C.treeRev++; } } }
        else if (S.t - t.stump > 4 * YEAR) { t.gone = true; lost = true; }
        continue;
      }
      if (growing) { t.age += 0.0076; if (t.cop && t.age < 12) t.age += 0.012; }
      const old = t.age / (t.span || lifeOf(t).span); let p = t.age < 10 ? 0.00012 * browse * (drought ? 4 : 1) : 0.00003 + (gale && t.age >= 30 ? 0.002 : 0);
      if (old > 0.8) p += 0.0006 * ((old - 0.8) / 0.2) ** 2;
      if (chance(S, p)) { if (t.age < 10) t.gone = true; else { t.dead = S.t; t.fall = t.kind ? between(S, 2, 6) : between(S, 1, 3); t.cop = 0; } lost = true; }
    }
    if (lost) { S.trees = S.trees.filter((t) => !t.gone); C.treeRev++; }
    // A grown tree now and then seeds a sapling nearby.
    if (growing && S.trees.length < (S.land.box ? Math.round(2600 * BW * BH / (S.N * S.N)) : 2600)) for (let i = 0, n = S.trees.length; i < n; i++) { const t = S.trees[i]; if (t.age < 30 || t.dead || !chance(S, 0.0004)) continue; const x = t.x + between(S, -3.5, 3.5), z = t.z + between(S, -3.5, 3.5), j = T.idx(x, z); if (!T.inside(x, z) || L.kind[j] !== GRASS || L.occ[j] !== 0 || L.wear[j] > 50 || S.trees.some((o) => Math.abs(o.x - x) < 1.1 && Math.abs(o.z - z) < 1.1)) continue; S.trees.push(lifeOf({ id: S.next++, x, z, kind: t.kind, age: 0.5 })); }
    // Bushes: a young one bears nothing for two years; an old one dies back; birds carry the seed of the rest.
    if (S.bushRoom == null) S.bushRoom = Math.ceil(S.nodes.filter((n) => n.type === 'bush').length * 1.3) + 4;
    { let bushes = 0, gone = false;
      for (const n of S.nodes) { if (n.type !== 'bush') continue; bushes++; const age = (S.t - n.born) / YEAR, span = 14 + (Math.imul(n.id, 0x85ebca6b) >>> 9) % 16; if (chance(S, age > span ? 0.01 : drought && age < 2 ? 0.004 : 0.00003)) { n.gone = true; gone = true; } }
      if (gone) { S.nodes = S.nodes.filter((n) => !n.gone); C.treeRev++; }
      if (doy >= 150 && doy <= 240 && bushes < S.bushRoom) for (let i = 0, k = S.nodes.length; i < k; i++) { const n = S.nodes[i]; if (n.type !== 'bush' || n.n < 2 || !chance(S, 0.002)) continue; const x = Math.floor(n.x + between(S, -9, 9)) + 0.5, z = Math.floor(n.z + between(S, -9, 9)) + 0.5, j = T.idx(x, z); if (!T.inside(x, z) || L.kind[j] !== GRASS || L.occ[j] !== 0 || L.wear[j] > 30 || S.nodes.some((o) => Math.abs(o.x - x) < 1.6 && Math.abs(o.z - z) < 1.6) || S.trees.some((o) => Math.abs(o.x - x) < 0.9 && Math.abs(o.z - z) < 0.9)) continue; S.nodes.push({ id: S.next++, type: 'bush', x, z, n: 0, max: 6 + Math.floor(rnd(S) * 3), born: S.t }); C.treeRev++; break; }
    }
    for (const n of S.nodes) {
      if (n.type === 'bush') n.n = doy >= 70 && doy <= 215 && S.t - n.born > 2 * YEAR ? Math.min(n.max, n.n + 0.5 * moist) : Math.max(0, n.n - 0.8);
      else if (n.type === 'reed' && doy >= 20 && doy <= 200 && n.n < n.max) { const was = Math.floor(n.n); n.n = Math.min(n.max, n.n + 0.05); if (!was && n.n >= 1) C.treeRev++; }
    }
    for (const b of S.buildings) {
      if (b.kind !== 'field' || b.prog < 1) continue; const v = village(b.v);
      if (b.stage === 'grow') {
        const water = moist === 1 ? 1 : v.has.well || C.distWater[IX(b.x + 1, (b.z + 1))] < 5 ? 0.8 : 0.45; const was = b.grow;
        if (W.base > 4) b.grow += water / 122; b.weeds = Math.min(1, b.weeds + 0.012);
        b.health = Math.max(0.1, b.health - 0.0035 * b.weeds - (water < 0.5 ? 0.005 : 0) - (b.blight ? 0.011 : 0));
        if (b.grow >= 1) { b.stage = 'ripe'; b.ripe = S.t; b.reaped = 0; b.next = 0; C.treeRev++; emit('ripe', `The corn stands ripe at ${v.name}.`, { v: v.id, x: b.x, z: b.z, w: 1 }); }
        else if (Math.floor(was * 5) !== Math.floor(b.grow * 5)) C.treeRev++;
      } else if (b.stage === 'ripe') {
        if (S.t - b.ripe > 30 * DAY) b.health = Math.max(0.1, b.health - 0.02);                    // left standing, it sheds
        if (doy >= 300) { const left = b.w * b.d - b.reaped; b.stage = 'stubble'; C.treeRev++; if (left > 3) emit('waste', `Corn was left to rot in the field at ${v.name}: too few hands at harvest.`, { v: v.id, w: 2 }); }
      } else if (b.stage === 'stubble' && doy >= 330) { b.stage = 'fallow'; b.sown = 0; b.reaped = 0; b.next = 0; C.treeRev++; }
      if (b.sheaves > 0 && W.rained) b.sheaves = Math.max(0, b.sheaves - 0.05 * b.sheaves);
    }
    // Grass comes back where nobody walks. Each growing day it takes back a twelfth of the wear (an eighteenth in a dry
    // spell); out of the growing season a twelfth every fifth day, and nothing while the ground is frozen. So wear
    // settles where the traffic keeps it, about 22 for every pass a day: a line walked twice a day shows as pressed
    // grass, ten times a day as bare earth, and one left alone is half gone in eight summer days. What is laid with
    // stone stays. What people can feel underfoot, and so choose to walk on, is the day's reading of it.
    const tau = growing ? (moist === 1 ? 12 : 18) : W.base > 0 && cal.day % 5 === 0 ? 12 : 0;
    // (The ways people know are thought out again whenever the day's reading has changed anywhere at all. What a way
    // costs is worked out from the reading and kept outside the world (tiles: costs), so it must never lag behind it:
    // a world saved and loaded, or forked, works it out afresh from today's reading, and the one that ran on has to
    // be choosing by the same: it prices again the tiles whose reading changed.)
    // (world.js regrow: one sparse pass, tile by tile, that skips ground nobody walks.)
    // (build 53, land.js naps: the pass and the ash's cooling go piece by piece, and a piece with nothing left to fade or
    // cool is skipped, which leaves it exactly as passing it would; then which pieces sleep.)
    const changed = C.naps.day(tau, C.dirty);
    if (changed.length) T.flush(changed);
    // Deer drift in from beyond the hills while the woods have room for them: the valley is a small part of their range.
    if (doy >= 20 && doy <= 250 && S.groves?.length && chance(S, 0.3)) { const deer = S.animals.filter((a) => a.type === 'deer' && !a.gone); if (deer.length < C.deerRoom()) { const g = pick(S, S.groves); spawn('deer', g[0] + between(S, -3, 3), g[1] + between(S, -3, 3), { hx: g[0], hz: g[1] }); } }
    const stale = S.items.filter((it) => it.type === 'carcass' && S.t - it.t > (W.base < 3 ? 6 : 2) * DAY); if (stale.length) { S.items = S.items.filter((it) => !stale.includes(it)); C.treeRev++; }
    if (doy === 274) S.winterEv = emit('season', `Winter closed in on year ${cal.year}.`, { w: 1 });
    C.treeRev++;
  }

  // --- animals: each keeps its own time, like the people ------------------------------
  const PACE = { sheep: 0.6, deer: 0.8, wolf: 1.2 }, RUN = { sheep: 3, deer: 6, wolf: 5 };
  // Every animal has a sex and a day it was born. One that walks in out of the wild is taken to be grown.
  const ageOf = (a) => (S.t - a.born) / YEAR;
  function spawn(type, x, z, o = {}) { const a = shapeAnimal({ id: S.next++, type, x, z, heading: 0, act: 'idle', leg: null, wake: 0, wseq: 0, hp: 1, born: S.t - between(S, 1.5, 5) * YEAR, sex: chance(S, type === 'wolf' ? 0.5 : 0.7) ? 'f' : 'm', ...o }); S.animals.push(a); aniById.set(a.id, a); C.wakeAnimal(a, S.ms + 500 + Math.floor(rnd(S) * 90000)); return a; }
  function spawnPack(x, z, n) { const pk = { id: S.next++, x, z, hunger: 0, mode: 'roam', target: 0, ev: 0 }; S.packs.push(pk); for (let i = 0; i < n; i++) spawn('wolf', x + between(S, -2, 2), z + between(S, -2, 2), { pack: pk.id, raid: false, ...(i < 2 ? { sex: i ? 'm' : 'f' } : {}) }); return pk; }
  const young = (mum, o = {}) => { C.locate(mum); return spawn(mum.type, mum.x + between(S, -0.4, 0.4), mum.z + between(S, -0.4, 0.4), { born: S.t, sex: chance(S, 0.5) ? 'f' : 'm', mum: mum.id, ...o }); };
  // A young one keeps by its mother until it is weaned. True if that settled what it does next.
  function heel(a, months) {
    const mum = a.mum && aniById.get(a.mum); if (!mum || mum.gone || ageOf(a) * 12 >= months) return false;
    C.locate(mum); const d = dist(a.x, a.z, mum.x, mum.z);
    if (d > 1.3 && amble(a, mum.x + between(S, -0.7, 0.7), mum.z + between(S, -0.7, 0.7), d > 5)) return true;
    rest(a, mum.act === 'graze' && ageOf(a) * 12 > 1 ? 'graze' : 'idle', 15, 70); return true;
  }
  function amble(a, x, z, run = false) {
    x = clamp(x, BX0 + 2, BX1 - 3); z = clamp(z, BZ0 + 2, BZ1 - 3); const d = dist(a.x, a.z, x, z); if (d < 0.3) return false;
    if (a.type !== 'wolf' && (!T.open(x, z) || !T.open((a.x + x) / 2, (a.z + z) / 2) || T.kindAt(x, z) === SHALLOW)) return false;
    a.heading = Math.atan2(x - a.x, z - a.z); a.leg = [a.x, a.z, S.ms, x, z, S.ms + Math.max(200, Math.round(d / (run ? RUN[a.type] : PACE[a.type]) * 1000))]; a.act = run ? 'run' : 'walk'; C.wakeAnimal(a, a.leg[5]); return true;
  }
  const rest = (a, act, lo, hi) => { a.act = act; C.wakeAnimal(a, S.ms + Math.round(between(S, lo, hi) * 1000)); };
  function flee(a, fx, fz) {
    C.locate(a); a.leg = null; let dx = a.x - fx, dz = a.z - fz; const d = Math.sqrt(dx * dx + dz * dz) || 1; dx /= d; dz /= d;
    for (const turn of [0, 0.6, -0.6, 1.3, -1.3, 2.4]) { const cs = Math.cos(turn), sn = Math.sin(turn), r = between(S, 9, 13); if (amble(a, a.x + (dx * cs - dz * sn) * r, a.z + (dx * sn + dz * cs) * r, true)) return true; }
    rest(a, 'idle', 5, 20); return false;
  }
  Object.assign(C, { spawn, spawnPack, flee, ageOf });
  // (build 67, the second land) New ground laid down as the land grew (grow.js): deer on its meadows (three to each, as on
  // the valley's at the first fire; the meadows join the groves deer drift back to), and a wolf pack in its thickest wood.
  C.grown = (added, was) => {
    const g = newGrounds(S, landRules(S.seed, S.N, S.gen || 1), added, was), mm = g.meadows.slice(0, Math.max(1, Math.round(added.tiles / 2400)));
    if (!S.groves) S.groves = [];
    for (const m of mm) { S.groves.push([m.x, m.z]); for (let i = 0; i < 3; i++) spawn('deer', m.x + between(S, -2, 2), m.z + between(S, -2, 2), { hx: m.x, hz: m.z }); }
    if (g.den) spawnPack(g.den[0], g.den[1], 3);
    added.groves = mm.length; added.den = g.den;
  };
  // (how many deer the land holds: fourteen in the valley; as the land grows, two for each meadow they keep to)
  C.deerRoom = () => (S.land.box ? Math.max(14, GROW.DEER * (S.groves || []).length) : 14);
  // Somebody has just walked a stretch: any deer close by bolt.
  C.passing = (p) => { for (const a of S.animals) if (a.type === 'deer' && !a.gone && a.act !== 'run') { C.locate(a); if (Math.abs(a.x - p.x) < 6 && Math.abs(a.z - p.z) < 6) flee(a, p.x, p.z); } };
  function sheep(a) {
    const v = village(a.v);
    if (a.held > S.t) return rest(a, 'idle', 60, 120);
    if (heel(a, 4)) return;
    const c = C.sun(), pen = v && ((C.ringOf && C.ringOf(v)) || C.built(v, 'pen')[0]), cx = v ? v.px : a.x, cz = v ? v.pz : a.z;
    if (v && (c.dark || S.weather.kind === 'storm')) { const tx = pen ? pen.x + 0.8 + (a.id % 3) * 0.9 : v.x + 2 + (a.id % 3), tz = pen ? pen.z + 0.8 + (a.id % 2) : v.z + 3 + (a.id % 2) * 0.8; if (dist(a.x, a.z, tx, tz) > 0.6 && amble(a, tx, tz)) return; return rest(a, 'idle', 1200, 2400); }
    if (a.act !== 'graze' && chance(S, 0.7)) return rest(a, 'graze', 60, 420);
    if (!amble(a, cx + between(S, -5, 5), cz + 2 + between(S, -1, 6))) rest(a, 'idle', 30, 90);
  }
  function deer(a) {
    if (heel(a, 8)) return;
    if (a.act !== 'graze' && chance(S, 0.65)) return rest(a, 'graze', 90, 600);
    if (!amble(a, a.hx + between(S, -7, 7), a.hz + between(S, -7, 7))) rest(a, 'idle', 30, 120);
  }
  function wolf(a) {
    const pk = S.packs.find((x) => x.id === a.pack); if (!pk) { a.gone = true; C.sweep = true; return; }
    const c = C.sun();
    if (pk.mode === 'leave') return away(a, pk);                          // (build 40: a called pack going back to the hills)
    if (pk.mode !== 'raid' || ageOf(a) < 0.7) { a.raid = false; if (a.act !== 'idle' && chance(S, 0.55)) return rest(a, 'idle', 120, 900); if (!amble(a, pk.x + between(S, -7, 7), pk.z + between(S, -7, 7))) rest(a, 'idle', 60, 300); return; }
    const v = village(pk.target); a.raid = true;
    if (!v || !v.pop || !c.dark || a.hp < 0.5) {                           // slink home
      const d = dist(a.x, a.z, pk.x, pk.z);
      if (d > 4) { const r = Math.min(1, 12 / d); if (amble(a, a.x + (pk.x - a.x) * r + between(S, -1, 1), a.z + (pk.z - a.z) * r + between(S, -1, 1), true)) return; }
      a.raid = false; if (!c.dark && pk.mode === 'raid') { pk.mode = 'roam'; pk.hunger = Math.max(0, pk.hunger - 2); }
      return rest(a, 'idle', 300, 900);
    }
    const guards = S.people.filter((p) => p.village === v.id && p.task?.k === 'guard' && !p.gone).length;
    const ewe = best(S.animals.filter((s) => s.type === 'sheep' && s.v === v.id && !s.gone), (s) => -dist(C.locate(s).x, s.z, a.x, a.z));
    const prey = best(S.people.filter((p) => p.village === v.id && !p.in && !p.gone && p.age >= WALKS && dist(C.locate(p).x, p.z, a.x, a.z) < 9), (p) => -dist(p.x, p.z, a.x, a.z) - (p.task?.k === 'fight' ? 5 : 0));
    if (dist(a.x, a.z, v.x, v.z) < 20) { C.alarm(v, a); if (!v.alert || v.alert < S.t) v.alert = S.t + 6; }
    const side = () => { const d = dist(pk.x, pk.z, v.x, v.z) || 1; v.wolf = [(pk.x - v.x) / d, (pk.z - v.z) / d]; };
    const fold = ewe && C.built(v, 'pen').some((b) => ewe.x >= b.x && ewe.x <= b.x + b.w && ewe.z >= b.z && ewe.z <= b.z + b.d);
    // (build 71, the second land) a ewe folded in the settlement's ring: behind a barred gate no wolf gets at her (they go round it, and it is said);
    // through a gate left open they come as they would at any pen, and that is said
    const ring = ewe && C.ringOf ? C.ringOf(v) : null, inRing = !!ring && ewe.x >= ring.x && ewe.x <= ring.x + ring.w && ewe.z >= ring.z && ewe.z <= ring.z + ring.d, barred = inRing && !!ring.common.bar;
    // (build 72: and where no ewe is to be had at all, wolves that come within ten tiles of a barred ring are said to have been at it)
    const ring0 = !ewe && S.gen >= 2 && C.ringOf ? C.ringOf(v) : null;
    if (ring0 && ring0.common.bar && dist(a.x, a.z, ring0.x + ring0.w / 2, ring0.z + ring0.d / 2) < 10) C.prowl(v, ring0, pk, true);
    if (barred) { if (dist(a.x, a.z, ring.x + ring.w / 2, ring.z + ring.d / 2) < 10) C.prowl(v, ring, pk); }
    else if (ewe && dist(ewe.x, ewe.z, a.x, a.z) < 1.8 && chance(S, (guards ? 0.08 : 0.25) * (fold || inRing ? 0.12 : 1))) {
      ewe.gone = true; C.sweep = true; pk.hunger = 0; pk.took = (pk.took || 0) + 1; v.attacks++; v.alert = S.t + 12 * DAY; side();
      v.lastAttack = emit('attack', `Wolves took ${ageOf(ewe) < 0.75 ? 'a lamb' : ewe.sex === 'm' ? 'a ram' : 'a ewe'} from ${v.name} in the night${inRing ? `: the gate of its ${C.WORKS[ring.kind].word} stood open` : ''}.`, { v: v.id, x: ewe.x, z: ewe.z, because: [pk.ev], w: 3 });
      for (const p of C.adults(v)) { gripe(p, 'wolves', 0.5 + (1 - p.g.nerve) * 0.5, v.lastAttack); if (p.skill.herd > 3) gripe(p, 'sheep', 0.6, v.lastAttack); }
      pk.mode = 'roam'; pk.took = 0;
    } else if (prey && dist(prey.x, prey.z, a.x, a.z) < 1.8 && prey.task?.k !== 'fight' && chance(S, 0.15)) {
      v.attacks++; v.alert = S.t + 12 * DAY; side(); v.lastAttack = emit('attack', `A wolf set on ${prey.name} in the dark.`, { who: [prey.id], v: v.id, x: prey.x, z: prey.z, because: [pk.ev], w: 3 });
      for (const p of C.adults(v)) gripe(p, 'wolves', 0.6 + (1 - p.g.nerve) * 0.5, v.lastAttack);
      C.wound(prey, between(S, 0.25, 1.02), 'by wolves', v.lastAttack); if (!prey.gone) C.mauled(prey, a);      // (woken by it, if asleep, and running)
    }
    const goal = barred ? (prey && !prey.gone ? prey : { x: ring.x + ring.w / 2 + ((a.id % 5) - 2) * 0.8, z: ring.z + ring.d + 1.4 + (a.id % 2) }) : ewe && !ewe.gone ? ewe : prey && !prey.gone ? prey : { x: v.px, z: v.pz }, d = dist(a.x, a.z, goal.x, goal.z);
    if (d > 1.2) { const r = Math.min(1, 7 / d); if (amble(a, a.x + (goal.x - a.x) * r + between(S, -0.6, 0.6), a.z + (goal.z - a.z) * r + between(S, -0.6, 0.6), true)) return; }
    rest(a, 'idle', 3, 6);
  }
  // Once a day: who is born, who is got with young, who dies. Deer rut in the autumn and drop their fawns as spring
  // turns to summer; a wolf pack's one pair has a litter in mid spring; ewes go to the ram in autumn and lamb as the
  // year begins. The young and the old die first, and winter takes most of them.
  function animalsDaily() {
    const cal = calendar(), doy = cal.doy, winter = cal.season === 3, hard = S.weather.base < -2;
    const die = (a, carrion) => { C.locate(a); a.leg = null; a.gone = true; C.sweep = true; if (carrion) { S.items.push({ id: S.next++, type: 'carcass', x: a.x, z: a.z, stage: 0, n: 0, v: 0, t: S.t, wild: 1 }); C.treeRev++; } };
    const deer = S.animals.filter((a) => a.type === 'deer' && !a.gone), room = 40, stag = deer.some((a) => a.sex === 'm' && ageOf(a) >= 1.4);
    for (const a of deer) {
      const age = ageOf(a);
      if (a.due && S.t >= a.due) { a.due = 0; for (let i = age >= 3 && chance(S, 0.2) ? 2 : 1; i > 0; i--) young(a, { hx: a.hx, hz: a.hz }); }
      if (doy >= 205 && doy <= 235 && a.sex === 'f' && age >= 1.4 && !a.due && stag && chance(S, 0.12 * clamp(1.7 - deer.length / room))) a.due = S.t + between(S, 200, 214) * DAY;
      const mum = a.mum && aniById.get(a.mum); let p = age < 1 ? 0.0009 : age < 9 ? 0.0002 : 0.0002 + (age - 9) * 0.0009;
      if (winter) p *= hard ? 3.5 : 2; if (deer.length > room) p *= 1 + 3 * (deer.length - room) / room; if (age < 0.35 && !(mum && !mum.gone)) p *= 10;
      if (age > 16 || chance(S, p)) die(a, age >= 0.5);
    }
    for (const pk of S.packs) {
      const all = S.animals.filter((a) => a.pack === pk.id && !a.gone), grown = all.filter((a) => ageOf(a) >= 1.8);
      if (doy === 28 + pk.id % 14 && pk.hunger < 3 && all.length < 8 && grown.some((a) => a.sex === 'f') && grown.some((a) => a.sex === 'm')) for (let i = 2 + Math.floor(rnd(S) * 3); i > 0; i--) spawn('wolf', pk.x + between(S, -1, 1), pk.z + between(S, -1, 1), { pack: pk.id, raid: false, born: S.t, sex: chance(S, 0.5) ? 'f' : 'm' });
      for (const a of all) {
        const age = ageOf(a), p = age < 1 ? 0.0012 * (pk.hunger >= 3 ? 3 : 1) : age < 7 ? 0.0003 : 0.0003 + (age - 7) * 0.0012;
        if (age > 13 || chance(S, p)) die(a, false);
        else if (doy >= 300 && doy <= 330 && age >= 1.5 && age < 3.5 && grown.length > 5 && chance(S, 0.05)) die(a, false);      // a young wolf leaves to find a range of its own
      }
    }
    for (const v of S.villages) {
      const flock = S.animals.filter((a) => a.type === 'sheep' && a.v === v.id && !a.gone);
      // A village that has lost its flock, or nearly, buys from the drovers who come through in spring and at the back end, if it has corn or cloth to pay with.
      // (build 73, the second land) a settlement with a shepherd among its grown people (C.flockWant) buys ewes of the drover
      // while it has corn or cloth to pay and keeps fewer than it could carry through the winter: six at a visit at the most
      const two = S.gen >= 2, keep = two ? C.flockKeep(v) : 12, upTo = two && flock.length >= 3 ? Math.min(C.flockWant(v), flock.length + 6) : 3;
      if ((doy === 20 || doy === 200) && v.pop >= 6 && flock.length < upTo && S.t - v.founded > 60 * DAY) {
        const st = v.stock; let got = 0, paid = '';
        for (let i = flock.length; i < upTo; i++) { if (st.grain - 60 >= v.pop * 40) { st.grain -= 60; paid = 'corn'; } else if (st.cloth >= 2) { st.cloth -= 2; paid = paid || 'cloth'; } else break; flock.push(spawn('sheep', v.px + between(S, -1, 1), v.pz + between(S, -1, 1), { v: v.id, sex: flock.some((a) => a.sex === 'm') ? 'f' : 'm', born: S.t - between(S, 1.5, 3) * YEAR, shorn: true })); got++; }
        if (got) emit('trade', `${v.name} bought ${got === 1 ? 'a sheep' : `${got} sheep`} from a drover, for ${paid}.`, { v: v.id, w: 1, ...(two ? { d: { n: got, flock: flock.length, want: upTo } } : {}) });
      }
      if (!flock.length) continue;
      const ram = flock.some((a) => a.sex === 'm' && ageOf(a) >= 0.6); let carrying = flock.filter((a) => a.due).length;
      if (doy === 214 && !ram && v.pop > 0) { spawn('sheep', v.px, v.pz, { v: v.id, sex: 'm', born: S.t - 2 * YEAR }); v.stock.cloth = Math.max(0, v.stock.cloth - 2); emit('trade', `${v.name} bartered with a drover for a ram: the flock had none.`, { v: v.id, w: 1 }); }
      for (const a of flock) {
        const age = ageOf(a);
        if (a.due && S.t >= a.due) { a.due = 0; for (let i = age >= 2.5 && chance(S, two && C.flockTended(v) ? 0.5 : 0.3) ? 2 : 1; i > 0; i--) young(a, { v: v.id, shorn: true }); if (v.lambed !== cal.year && v.pop > 0) { v.lambed = cal.year; emit('lamb', `The first lamb of the year was born at ${v.name}.`, { v: v.id, x: a.x, z: a.z, w: 1 }); } }
        if (doy >= 215 && doy <= 245 && a.sex === 'f' && age >= 1.4 && !a.due && (ram || doy > 214) && flock.length + carrying < keep + 3 && chance(S, 0.15)) { a.due = S.t + between(S, 144, 152) * DAY; carrying++; }
        let p = age < 0.5 ? 0.0004 : age < 8 ? 0.00008 : 0.00008 + (age - 8) * 0.001; if (winter && !v.has.pen) p *= 2.5;
        if (age > 14 || chance(S, p)) die(a, false);
      }
      // Martinmas: what the village will not carry through the winter is killed and salted: the spare ram lambs, then the oldest ewes.
      if (doy === 236 && v.pop > 0) {
        const live = flock.filter((a) => !a.gone).sort((a, b) => a.born - b.born || a.id - b.id), keepRam = best(live.filter((a) => a.sex === 'm' && ageOf(a) >= 0.6), (a) => -Math.abs(ageOf(a) - 3)); let n = 0, meat = 0;
        const kill = (a) => { a.leg = null; a.gone = true; C.sweep = true; n++; meat += ageOf(a) < 1 ? 9 : 16; };
        for (const a of live) if (a.sex === 'm' && a !== keepRam && ageOf(a) >= 0.5) kill(a);
        for (const a of live) if (!a.gone && a.sex === 'f' && (ageOf(a) > 8 || live.length - n > keep)) kill(a);
        if (n) { v.stock.meat += meat; emit('cull', `${v.name} killed ${n === 1 ? 'a sheep' : `${n} sheep`} for the winter's meat.`, { v: v.id, w: 1 }); }
      }
    }
  }
  C.animalWakes = (a) => { if (a.leg) { a.x = a.leg[3]; a.z = a.leg[4]; a.leg = null; } if (a.type === 'sheep') sheep(a); else if (a.type === 'deer') deer(a); else wolf(a); };
  function packsDaily() {
    const winter = calendar().season === 3;
    for (const pk of S.packs) {
      const wolves = S.animals.filter((a) => a.pack === pk.id && !a.gone); if (!wolves.length) { pk.dead = true; continue; }
      pk.hunger += winter ? 0.3 : 0.12;
      const carrion = pk.hunger > 1 && S.items.find((it) => it.type === 'carcass' && it.wild && dist(it.x, it.z, pk.x, pk.z) < 25); if (carrion) { S.items.splice(S.items.indexOf(carrion), 1); pk.hunger = Math.max(0, pk.hunger - 2); C.treeRev++; }
      // (build 40: a called pack following the deer hunts them, not the village: see called)
      const prey = best(S.animals.filter((a) => a.type === 'deer' && !a.gone && dist(a.x, a.z, pk.x, pk.z) < 20), (a) => (ageOf(a) < 1 || ageOf(a) > 9 ? 1 : 0) + rnd(S) * 0.5);       // the young and the old are the ones they catch if (prey && pk.hunger > 1.5 && pk.mode === 'roam' && chance(S, winter ? 0.2 : 0.6)) { prey.gone = true; C.sweep = true; pk.hunger = 0; }
      if (pk.hunger >= 4 && pk.mode === 'roam' && !(pk.sent && pk.why === 'deer')) { const v = best(S.villages.filter((u) => u.pop > 0 && dist(u.x, u.z, pk.x, pk.z) < 80), (u) => -dist(u.x, u.z, pk.x, pk.z)); if (v) { pk.mode = 'stalk'; pk.target = v.id; pk.took = 0; if (!(S.t - pk.said < 45 * DAY)) { pk.said = S.t; pk.ev = emit('wolves', `Hunger drove the wolf pack down toward ${v.name}.`, { v: v.id, x: pk.x, z: pk.z, because: [winter ? S.winterEv : 0, pk.sent], w: 2 }); } } }
    }
    S.packs = S.packs.filter((p) => !p.dead);
  }
  // (build 51) Hardship shared: the wolf is dead, and whoever else of the village was fighting the pack beside them (at it,
  // within 12 m) and held a grudge against them, or was held one by them, thinks better of the other (0.15 each, the
  // reason kept: 'wolf'). Said: a line in the record, and in both minds.
  function stoodTogether(p, w) {
    for (const x of S.people) {
      if (x === p || x.gone || x.village !== p.village || !x.task || x.task.k !== 'fight' || dist(x.x, x.z, p.x, p.z) > 12) continue;
      const a = p.rel[x.id]?.a ?? 0, b = x.rel[p.id]?.a ?? 0; if (!(a < C.BAD || b < C.BAD)) continue;
      const e = emit('mend', `${p.name} and ${x.name} stood together against the wolves, bad blood and all.`, { who: [p.id, x.id], v: p.village, x: p.x, z: p.z, w: 1, d: { mend: ['wolf', 1], ...(C.badRec(p, x) ? { bad: C.badRec(p, x) } : {}) } });
      C.act50('wolf', { p, x, a, b, e });
      like(p, x, 0.15, ['wolf', e]); like(x, p, 0.15, ['wolf', e]);
      note(p, `${x.name} stood with me against the wolves.`); note(x, `${p.name} and I stood together against the wolves.`);
    }
  }
  // One exchange with a wolf; keep at it while both stand.
  FX.fight = (p, id) => {
    const w = aniById.get(id), v = village(p.village); if (!w || w.gone) return false; C.locate(w); const d = dist(w.x, w.z, p.x, p.z);
    if (d > 22) { note(p, 'The wolf is away into the dark.'); return false; }
    if (d > 3) return plan(p, 'fight', [['go', w.x, w.z, 'run'], ['do', 3, 'fight'], ['fx', 'fight', id]], 'After it!');
    C.learn(p, 'hunt', 'guard', 0.05);
    if (chance(S, clamp(0.3 + 0.04 * p.skill.hunt + 0.25 * p.g.str + (v.stock.tools >= 1 ? 0.15 : 0)))) w.hp -= 0.55;
    if (w.hp <= 0) {
      w.gone = true; C.sweep = true; v.stock.cloth += 2; p.renown += 2; think(p, 'victor', 0.2, 20 * DAY); note(p, 'The wolf is dead.');
      const pk = S.packs.find((x) => x.id === w.pack), old = S.tales.some((t) => t.kind === 'wolfkill' && t.truth.hero === p.id && !t.lost);
      if (old) C.again('wolfkill', p.id, emit('wolfkill', `${nm(p)} killed another wolf.`, { who: [p.id], v: v.id, x: p.x, z: p.z, because: [pk?.ev], w: 3 }));
      else emit('wolfkill', `${nm(p)} stood against the pack and killed a wolf.`, { who: [p.id], v: v.id, x: p.x, z: p.z, because: [pk?.ev], w: 4, place: 'Wolf Hollow', tale: { kind: 'wolfkill', tone: 'glory', hero: p.id, n: 1 } });
      stoodTogether(p, w);
      return;
    }
    if (chance(S, 0.3)) { const e = emit('attack', `A wolf savaged ${p.name}.`, { who: [p.id], v: v.id, x: p.x, z: p.z, because: [S.packs.find((x) => x.id === w.pack)?.ev], w: 2 }); C.wound(p, between(S, 0.25, 1), 'fighting a wolf', e); if (p.gone || p.wounds.some((x) => x.sev > 0.5)) return false; }
    plan(p, 'fight', [['go', w.x, w.z, 'run'], ['do', 5, 'fight'], ['fx', 'fight', id]], 'Fighting the wolf.');
  };

  // --- incidents: what the storyteller (or a god) can send -----------------------------
  const edge = (v) => { const s = T.near(v.x + (v.x < BX0 + BW / 2 ? -1 : 1) * 38, v.z + between(S, -20, 20), 14, (x, z) => T.open(x, z) && L.kind[IX(x, z)] !== SHALLOW); return s || [v.x + 10, v.z + 10]; };
  // The edge of the land nearest (x, z): open ground a few steps in from the nearest side.
  const rim = (x, z) => { const d = [x - BX0, BX1 - 1 - x, z - BZ0, BZ1 - 1 - z], k = d.indexOf(Math.min(...d)), bx = k === 0 ? BX0 + 3 : k === 1 ? BX1 - 4 : x, bz = k === 2 ? BZ0 + 3 : k === 3 ? BZ1 - 4 : z; return T.near(bx, bz, 12, (a, b) => T.open(a, b)) || [Math.floor(bx), Math.floor(bz)]; };
  function arrive(v, x, z, count, god = 0) {
    // Whoever the village looks to counts the new mouths against the store before saying yes.
    const head = C.living(v.head), days = v.pop > 0 ? C.foodDays(v) * v.pop / (v.pop + count) : 99;
    // (build 63, the second land) and against the days to the next harvest it can count on: a store fresh from the harvest has
    // the whole winter to last, and new mouths taken in on it in the autumn starved a young village by the spring
    // (they come with food of their own, a few days' worth each, and grown ones bring their hands: the village's own take from
    // the water and the woods these thirty days, a day, for each grown pair of hands; and the store may go on lean rations)
    const two = (S.gen || 1) >= 2, carried = two ? count * 12 : 0, adults = two ? (count > 1 ? 2 : 1) : 0;
    const hv = two && v.pop >= 6 ? toHarvest(v) : 0, R = hv > 0 ? reckon(v, count, carried, adults, hv) : null;
    if (R && R.lean < hv + 14) {
      if (head) C.note(head, `Sent ${count > 1 ? 'a family' : 'a stranger'} on their way. With ${num(count)} more to feed the store would last ${num(Math.round(R.lean))} days even on lean rations, and the next harvest is ${num(hv)} days off.`);
      return emit('refused', `${count > 2 ? 'A family' : count > 1 ? 'A couple' : 'A stranger'} came out of the wild with ${num(carried)} measures of food and asked ${v.name} for a place at the fire. ${head ? head.name : 'The village'} sent them on: with ${count > 1 ? count + ' more mouths' : 'one more mouth'} the store would have lasted ${Math.round(R.lean)} days even on lean rations, and the next harvest is ${num(hv)} days off.`, { who: head ? [head.id] : [], v: v.id, x, z, because: [god], w: 2, d: { days: Math.round(R.lean), next: hv, ...R } });
    }
    if (v.pop >= 6 && days < (C.says(v, 'stranger') ? 30 : 45)) {              // a village that says "feed the stranger first" takes them in on less
      if (head) C.note(head, `Sent ${count > 1 ? 'a family' : 'a stranger'} on their way. With ${num(count)} more to feed the store would last ${num(Math.round(days))} days.`);
      return emit('refused', `${count > 2 ? 'A family' : count > 1 ? 'A couple' : 'A stranger'} came out of the wild and asked ${v.name} for a place at the fire. ${head ? head.name : 'The village'} sent them on: with ${count > 1 ? count + ' more mouths' : 'one more mouth'} the store would have lasted ${Math.round(days)} days.`, { who: head ? [head.id] : [], v: v.id, x, z, because: [god], w: 2 });
    }
    const fam = two ? C.newFamily(0, [], true) : houseName(S), folk = [], one = (o) => { const p = C.newPerson({ village: v.id, ...(two ? { stranger: true } : null), x: clamp(x + between(S, -1, 1), BX0 + 0.05, BX1 - 0.05), z: clamp(z + between(S, -1, 1), BZ0 + 0.05, BZ1 - 0.05), family: fam, ...o }); p.skill[pick(S, ['farm', 'heal', 'craft', 'hunt', 'build', 'lore'])] = between(S, 6, 9); p.home = 0; p.coat = 1; Object.assign(p.need, { food: 0.35, thirst: 0.4, rest: 0.5 }); folk.push(p); return p; };
    const a = one({ age: between(S, 18, 38) }); a.hh = a.id; if (count > 1) { const b = one({ age: between(S, 18, 38), sex: a.sex === 'f' ? 'm' : 'f' }); a.spouse = b.id; b.spouse = a.id; b.hh = a.id; like(a, b, 0.7, null, ['house']); like(b, a, 0.7, null, ['house']); if (count > 2) { const c = one({ age: between(S, 4, 12), mother: (a.sex === 'f' ? a : b).id, father: (a.sex === 'f' ? b : a).id }); a.kids.push(c.id); b.kids.push(c.id); c.hh = a.id; } }
    for (const p of folk) plan(p, 'settle', [['go', ...C.yardAt(v, between(S, -1, 1), 1)], ['fx', 'join', v.id]], 'Looking for a fire to sit at.');
    if (carried) { v.stock.grain += carried; note(a, `Put our ${num(carried)} measures of food into ${v.name}'s store.`); }
    if (chance(S, 0.5)) C.farTale(a);                                        // and, as often as not, a tale from wherever they came from
    v.pop = C.members(v).length;
    const first = count === 1 && !v.firsts.stranger;                         // the first stranger a village takes in is a tale; the ones after are neighbours
    const e = emit('stranger', count > 1 ? `${a.name} ${fam} and ${count - 1 > 1 ? 'family' : C.living(a.spouse).name} came out of the wild${carried ? ` with ${num(carried)} measures of food` : ''} and asked ${v.name} for a place at the fire.` : `A stranger, ${a.name} ${fam}, came out of the wild${carried ? ` with ${num(carried)} measures of food` : ''} and asked ${v.name} for a place at the fire.`, { who: folk.map((p) => p.id), v: v.id, x, z, because: [god], w: 3, tale: first ? { kind: 'stranger', tone: 'wonder', hero: a.id, x: v.name } : null });
    if (first) v.firsts.stranger = e;
    if (R && R.full < hv + 14) C.lean(v, `with ${count > 1 ? `${num(count)} more` : 'one more'} taken in, the store would last ${num(Math.round(R.full))} days at full bowls, and the next harvest is ${num(hv)} days off`);
    return e;
  }
  function starfall(x, z, v, god = 0) {
    x = Math.floor(x); z = Math.floor(z); if (!T.open(x, z)) { const s = T.near(x, z, 8, (a, b) => T.open(a, b)); if (!s) return 0; [x, z] = s; }
    S.nodes.push({ id: S.next++, type: 'ore', x: x + 0.5, z: z + 0.5, n: 30, star: true }); L.burnt[IX(x, z)] = 255; C.stir(IX(x, z)); C.dirty.add(IX(x, z)); C.treeRev++; C.sky('star', x + 0.5, z + 0.5);
    // Who goes to it: somebody awake and out of doors who saw it come down (within 30 m), or was woken or brought out by the
    // crash (within 60 m); the boldest and nearest of them. The chronicle names them when they get there (FX.star).
    const sees = (p) => { const a = C.pos(p), d = Math.hypot(a[0] - x - 0.5, a[1] - z - 0.5); return d <= 60 && (d <= 30 || p.asleep || p.in) ? d : -1; };
    const finder = v && best(C.adults(v).filter((p) => sees(p) >= 0 && !(p.task && (p.task.k === 'flee' || p.task.k === 'fight'))), (p) => -sees(p) + p.g.nerve * 6), woke = finder && (finder.asleep || finder.in);
    const e = emit('starfall', `A star fell ${C.sun().dark ? 'out of the night' : 'out of the sky'}${v ? ` near ${v.name}` : ''}.`, { v: v?.id, x, z, because: [god], w: 4, place: 'Starfall' });
    if (finder) plan(finder, 'star', [['go', x + 0.5, z + 1.3, 'run'], ['face', x + 0.5, z + 0.5], ['fx', 'star', x, z, e], ['do', 900, 'idle']], woke ? (finder.asleep ? 'A crash woke me. Something came down out there. I have to see it.' : 'A crash outside. Something came down. I have to see it.') : 'Something fell from the sky. I have to see it.');
    return e;
  }
  Object.assign(C.inc, {
    stranger: (v) => arrive(v, ...edge(v), 1 + Math.floor(((S.gen || 1) >= 2 ? rndOf(S, 'tell') : rnd(S)) * 3)),
    trader: (v) => {
      const give = best(Object.keys(C.SURPLUS).filter((r) => C.surplus(v, r) >= 4), (r) => C.surplus(v, r)); if (!give) return 0;
      const foodish = give === 'grain' || give === 'bread' || give === 'meat' || give === 'fish' || give === 'berries', want = v.stock.tools < 1 + v.pop * 0.15 ? 'tools' : C.foodDays(v) < 40 && !foodish ? 'grain' : 'cloth', n = Math.min(foodish ? 200 : 14, Math.floor(C.surplus(v, give)));
      const worth = n * (foodish ? 0.07 : 1), got = want === 'tools' ? Math.max(1, Math.round(worth / 4)) : want === 'cloth' ? Math.max(1, Math.round(worth / 3)) : Math.round(worth * 14);
      v.stock[give] -= n; v.stock[want] += got; { const [cx, cz] = C.yardAt(v, 1.5, 1.2); S.cart = { v: v.id, x: cx, z: cz, until: S.t + 30 }; } C.treeRev++;
      // (the trader leaves a tale with somebody awake at the cart, within 15 m of it, or with nobody)
      const near = (p) => { if (p.asleep || p.in || p.io) return false; const a = C.pos(p); return Math.hypot(a[0] - S.cart.x, a[1] - S.cart.z) < 15; };
      const ear = best(C.adults(v).filter(near), (p) => p.skill.lore + 3 * p.g.zest), tale = ear && chance(S, 0.12) ? C.farTale(ear, true) : null; if (tale) C.note(ear, `The trader told me ${C.title(tale)}.`);
      return emit('trader', `A trader stopped at ${v.name}: ${n} ${give} for ${got} ${want}, and the news from over the hills${tale ? `. The trader left ${ear.name} a tale: ${C.title(tale)}` : ''}.`, { who: tale ? [ear.id] : [], v: v.id, w: 2 });
    },
    bounty: (v) => { for (const n of S.nodes) if (n.type === 'bush') n.n = n.max; for (let i = 0; i < 5 && S.groves?.length; i++) { const g = pick(S, S.groves); spawn('deer', g[0] + between(S, -3, 3), g[1] + between(S, -3, 3), { hx: g[0], hz: g[1] }); } return emit('bounty', 'A mild spell. The bushes are heavy and the deer have come back.', { v: v.id, w: 2 }); },
    wolves: (v) => { let pk = best(S.packs, (p) => -dist(p.x, p.z, v.x, v.z)); if (!pk) { const s = edge(v); pk = spawnPack(s[0], s[1], 3 + Math.floor(rnd(S) * 2)); } pk.hunger = 4; return 1; },
    blight: (v) => { const f = S.buildings.find((b) => b.kind === 'field' && b.v === v.id && b.stage === 'grow' && !b.blight); if (!f) return 0; f.blight = 1; v.cond.blight = emit('blight', `Blight has got into a field at ${v.name}. The leaves are spotting black.`, { v: v.id, x: f.x, z: f.z, w: 2 }); return v.cond.blight; },
    storm: (v) => { const t = best(S.trees.filter((x) => !x.stump && dist(x.x, x.z, v.x, v.z) < 26 && dist(x.x, x.z, v.x, v.z) > 7), () => rnd(S)); if (!t || S.weather.temp <= 0) return 0; const was = S.weather.kind; S.weather.kind = 'storm'; if (was === 'clear') C.rainCame(); const e = emit('storm', `A storm broke over ${v.name}. Lightning struck the trees.`, { v: v.id, x: t.x, z: t.z, w: 2 }); ignite(t.x, t.z, e); C.sky('bolt', t.x, t.z); C.omen('lightning', t.x, t.z, e); C.skyWatch(); return e; },
    frost: () => { S.weather.cold = 5; const e = emit('frost', 'A killing frost came down out of the north.', { w: 2 }); for (const u of S.villages) u.cond.cold = e; return e; },
    star: (v) => { const s = T.near(v.x + between(S, -22, 22), v.z + between(S, -22, 22), 8, (x, z) => T.open(x, z) && dist(x, z, v.x, v.z) > 9); if (!s) return 0; const e = starfall(s[0], s[1], v); C.omen('star', s[0], s[1], e); return e; },
  });
  // A god acts: the player's hand. People will explain it however they can.
  // --- the hand (build 39): what a god's presses come to -------------------------------------------------------------------
  // A press is an aimed act. Its sign shows at once where it was pointed (the page draws it: nothing in the world), and the
  // press joins the others behind a wait of the god's own between two acts of one power and the valley's allowance of that
  // power, which fills again over a day. Each press also adds one to a measure of that power kept for the valley, which
  // halves every hour; the world's own weather answers it (a storm gathers over enough pointing, a rain keeps on: hourly),
  // and the rest of the measure only fades. So the hundredth press is not the first: a hundred do what a few did before.
  // What one press came to is kept (how: 'now' it acted, 'wait' it waits its turn, 'spent' it only added to the measure),
  // for the belt's reasons (sim.hand). A world nobody pressed in has no S.hand, and lives as it always did.
  //   power: [allowance (acts a day), the wait between two of your acts (s), the measure the weather answers (0: none),
  //           the hours the allowance takes to fill again (24 when not given)]
  // (build 40: a stranger comes as a household, and a household a week at the most: the allowance fills over 168 hours)
  // (build 42: the blessings, each answering a harm (sim.js, blessings): calm a storm, two a day, ten minutes apart; warn a
  // village, three a day, five minutes apart; help the sick, three a day, ten minutes apart. A blessing with nothing to
  // answer where it was pressed (no storm to calm, nobody sick there) does not act, and costs nothing: how 'none')
  // (build 58: a hand to the work (sim.js hastenAt, blessAt): hasten one person's task, twelve a day; bless a village, three
  // a day. Neither waits its turn: with no wait of the god's own between two, one acts at once or not at all; none left,
  // or nothing to answer (nobody at work there, a task hastened already, a village blessed already), and it does
  // nothing and is not spent: how 'none')
  const HAND = C.HAND = { rain: [3, 600, 2], lightning: [4, 20, 4], wolves: [1, 3600, 0], stranger: [1, 1800, 0, 168], bounty: [2, 600, 0], star: [2, 60, 0], calm: [2, 600, 0], warn: [3, 300, 0], heal: [3, 600, 0], hasten: [12, 0, 0], blessing: [3, 0, 0] };
  const NOW_ONLY = new Set(['hasten', 'blessing']);
  const handOf = (k) => { const H = S.hand || (S.hand = { at: 0 }); return H[k] || (H[k] = { a: HAND[k][0], ta: S.t, m: 0, tm: S.t, n: 0, from: S.t, last: -1e15, q: [], x: 0, z: 0, how: '', om: -1, tp: S.t }); };
  // (the allowance and the measure as they stand now)
  const fill = (h, k) => { const max = HAND[k][0]; h.a = Math.min(max, h.a + (S.t - h.ta) * max / (HAND[k][3] || 24)); h.ta = S.t; h.m *= 0.5 ** (S.t - h.tm); h.tm = S.t; if (h.m < 0.05) h.m = 0; return h; };
  C.handNow = (k) => { const h = S.hand && S.hand[k]; return h ? { ...h, ...fill({ a: h.a, ta: h.ta, m: h.m, tm: h.tm }, k) } : null; };     // (a look, which changes nothing)
  // (the next act waiting its turn, if any: the heap is woken then, sim.js handAt)
  // (build 58: and the end of a blessing, on its minute)
  function due() { let at = 0; for (const k in HAND) { const h = S.hand[k]; if (h && h.q.length) { const t = Math.max(S.ms, h.last + HAND[k][1] * 1000); if (!at || t < at) at = t; } } for (const v of S.villages) if (v.bless && (!at || v.bless.until < at)) at = Math.max(S.ms, v.bless.until); if (!at) S.hand.at = 0; else if (at !== S.hand.at) C.handAt(at); }
  C.god = (kind, x, z, w = 0) => {
    if (!HAND[kind]) return 0;
    x = clamp(x, BX0 + 2, BX1 - 3); z = clamp(z, BZ0 + 2, BZ1 - 3);
    const h = fill(handOf(kind), kind);
    if (h.m < 0.5 && !(h.calm > S.t)) { h.n = 0; h.from = S.t; }      // (build 42: within a calm, pointing again goes on with the gathering it calmed)                                  // (the last pointing has faded: this one begins a new gathering)
    h.n++; h.m += 1; h.x = x; h.z = z; h.tp = S.t;
    if (NOW_ONLY.has(kind) && h.a < 1) { h.how = 'none'; h.no = 'none was left for now'; h.tn = S.t; return 0; }
    if (!h.q.length && h.a >= 1 && S.ms >= h.last + HAND[kind][1] * 1000) { h.how = 'now'; return act(kind, x, z, h, w); }
    if (h.a - h.q.length >= 1) { h.q.push([x, z]); h.how = 'wait'; due(); return 0; }
    h.how = 'spent'; return 0;
  };
  // the acts waiting their turn whose wait is over (sim.js: the heap's hand entry)
  C.handDue = () => {
    C.blessEnds();
    for (const k in HAND) { const h = S.hand[k]; if (!h || !h.q.length) continue; fill(h, k); if (S.ms < h.last + HAND[k][1] * 1000) continue; const [x, z] = h.q.shift(); if (h.a >= 1) act(k, x, z, h); }
    due();
  };
  // The world's own weather answers what was gathered (the hour's round, before the rest of it): enough pointing with
  // lightning gathers a storm, with rain keeps the rain falling. (Nothing with no S.hand: a world nobody pressed in.)
  C.handHourly = () => {
    const W = S.weather, l = S.hand.lightning, r = S.hand.rain;
    if (l && fill(l, 'lightning').m >= HAND.lightning[2] && W.kind !== 'storm' && W.base >= 0.5 && W.temp > 0 && !(l.calm > S.t)) {      // (build 58: no thunderstorm in air at freezing)      // (build 42: no storm gathers in the six hours a calm holds)
      const was = W.kind, v = best(S.villages.filter((u) => u.pop > 0 && dist(u.x, u.z, l.x, l.z) < 45), (u) => -dist(u.x, u.z, l.x, l.z));
      W.kind = 'storm'; const e = emit('storm', `A storm gathered over ${v ? v.name : 'the valley'}.`, { v: v?.id, x: l.x, z: l.z, w: 1 }); wet(); if (was === 'clear') C.rainCame();
      C.shelter('gather', l.x, l.z, e, S.villages.filter((u) => u.pop > 0).map((u) => u.id));      // (build 41: they see it gather, and go in)
    }
    if (r && fill(r, 'rain').m >= HAND.rain[2] && W.kind === 'clear') { W.kind = fallsAs({ kind: 'rain', temp: W.temp }); wet(); C.rainCame(); }
  };
  // Lightning takes the tallest thing near where it was called (within 3 m): a tree, a roof, a standing stone, or somebody
  // standing in the open with nothing taller by them (within 1.5 m); with none of these, the bare ground.
  const TALL = { hut: 3.2, store: 2.4, pen: 1.1, oven: 1.6, well: 1.4, shrine: 2.6, monument: 3.4, loom: 2.6, tower: 6, tent: 1.9 };
  const treeTall = (t) => (t.age < 10 ? 0.9 : t.age < 30 ? 2.2 : 4.2) * (t.dead ? 0.85 : 1);
  const toRect = (b, x, z) => Math.hypot(x - clamp(x, b.x, b.x + b.w), z - clamp(z, b.z, b.z + b.d));
  C.tallest = (x, z) => {
    let top = null;
    const take = (h, d, o) => { if (!top || h > top.h + 1e-9 || (Math.abs(h - top.h) <= 1e-9 && d < top.d)) top = { h, d, ...o }; };
    for (const t of S.trees) { if (t.stump || t.gone) continue; const d = dist(t.x, t.z, x, z); if (d < 3) take(treeTall(t), d, { tree: t, x: t.x, z: t.z }); }
    for (const b of S.buildings) { const h = TALL[b.kind]; if (!h) continue; const d = toRect(b, x, z); if (d < 3) take(h * (0.4 + 0.6 * Math.min(1, b.prog)), d, { b, x: clamp(x, b.x, b.x + b.w - 0.5), z: clamp(z, b.z, b.z + b.d - 0.5) }); }
    for (const p of S.people) { if (p.in || p.gone || (p.io && p.io[1] > 0)) continue; const at = C.pos(p), d = Math.hypot(at[0] - x, at[1] - z); if (d < 1.5) take(p.age < 12 ? 1.2 : 1.7, d, { p, x: at[0], z: at[1] }); }
    return top;
  };
  const treeWord = (t) => { const k = t.kind ? 'oak' : 'pine'; return t.dead ? `a dead ${k}` : t.age >= 30 ? `a tall ${k}` : t.age < 10 ? `a young ${k}` : t.kind ? 'an oak' : 'a pine'; };
  // (build 42) a blessing acts only on what it answers there; with nothing, the press is kept unspent, and the belt says why
  // (build 58: and a hand to the work, hasten and a blessing, the same way: sim.js hastenAt, blessAt)
  function bless(kind, x, z, h, w = 0) {
    const r = kind === 'calm' ? C.calmAt(x, z) : kind === 'warn' ? C.warnAt(x, z) : kind === 'hasten' ? C.hastenAt(x, z, w) : kind === 'blessing' ? C.blessAt(x, z) : C.healAt(x, z);
    if (r.no) { h.how = 'none'; h.no = r.no; h.tn = S.t; return 0; }
    h.a -= 1; h.last = S.ms; S.gods++; h.no = ''; const e = r.go(); if (kind === 'blessing') due(); return e;
  }
  // (build 58) the sky a star tears open, by the sun: night while it is dark, else the morning's (before noon), the
  // afternoon's (before six) or the evening's. Every star was said to tear open "the night sky", by day too (seen on the
  // shared valley at 8:23 am, sunrise 8:05)
  const skyWord = C.skyWord = () => { const c = C.sun(); return c.dark ? 'night' : c.h < 12 ? 'morning' : c.h < 18 ? 'afternoon' : 'evening'; };
  function act(kind, x, z, h, w = 0) {
    if (kind === 'calm' || kind === 'warn' || kind === 'heal' || kind === 'hasten' || kind === 'blessing') return bless(kind, x, z, h, w);
    h.a -= 1; h.last = S.ms; S.gods++;
    const v = best(S.villages.filter((u) => u.pop > 0), (u) => -dist(u.x, u.z, x, z)), near = v && dist(v.x, v.z, x, z) < 45 ? ` near ${v.name}` : '';
    let e = 0;
    if (kind === 'rain') { const falls = fallsAs({ kind: 'rain', temp: S.weather.temp }); e = emit('omen', `${falls === 'snow' ? 'Snow' : 'Rain'} came out of a clear sky${near}.`, { v: v?.id, x, z, w: 2 }); const was = S.weather.kind; S.weather.kind = falls; if (was === 'clear') C.rainCame(); S.weather.wet = true; S.weather.dry = 0; for (const f of S.fires) C.dirty.add(IX(f.x, f.z)); S.fires = []; if (S.cond?.drought) { emit('rain', 'The drought is broken.', { because: [S.cond.drought, e], w: 2 }); S.cond.drought = 0; for (const u of S.villages) u.cond.drought = 0; } for (const b of S.buildings) if (b.kind === 'field' && b.stage === 'grow') b.health = Math.min(1.3, b.health + 0.04); }
    else if (kind === 'lightning') {
      const top = C.tallest(x, z), sx = top ? top.x : x, sz = top ? top.z : z, hit = top?.p;
      const what = !top ? 'the open ground' : top.tree ? treeWord(top.tree) : top.b ? (top.b.kind === 'monument' ? 'a standing stone' : top.b.kind === 'tent' ? 'a tent' : `the roof of ${top.b.kind === 'oven' ? 'an oven' : `a ${top.b.kind}`}`) : hit.name;
      e = emit('omen', `Out of nowhere, lightning struck ${what}${near}.`, { who: hit ? [hit.id] : [], v: v?.id, x: sx, z: sz, w: 2, d: { struck: top ? (top.tree ? `t${top.tree.id}` : top.b ? `b${top.b.id}` : `p${hit.id}`) : '', h: top ? top.h : 0 } });
      const lit = !!top && !!(top.tree || (top.b && top.b.kind !== 'monument' && top.b.kind !== 'well' && top.b.kind !== 'oven')); if (lit) ignite(sx, sz, e);
      C.sky('bolt', sx, sz); if (hit) C.wound(hit, between(S, 0.6, 1.05), 'by lightning', e, 'chest');
      const i = IX(Math.floor(sx), Math.floor(sz)); L.burnt[i] = 255; C.stir(i); C.dirty.add(i);
      // (build 41) nobody under a roof is struck: a roof set alight sends those under it out, unhurt by the bolt; a home or a
      // person struck counts against the household (three in a season and they leave); and they look up, and go in
      if (top && top.b && lit && C.alight(top.b)) C.roofAlight(top.b, S.t);      // (only if it caught: in the rain it may not)
      if (top && (top.p || top.b)) C.struck(top, e);
      C.shelter('bolt', sx, sz, e, S.weather.kind === 'storm' ? S.villages.filter((u) => u.pop > 0).map((u) => u.id) : near ? [v.id] : []);
    }
    // (build 35: the pack comes in from the edge of the land nearest the spot, at a walk, to the spot, and keeps its range there)
    else if (kind === 'wolves' && v) { const [sx, sz] = rim(x, z); e = emit('omen', `A wolf pack set out from the edge of the valley${near ? ` toward ${v.name}` : ''}, as if called.`, { v: v.id, x, z, w: 2 }); const pk = spawnPack(sx, sz, 3); pk.x = x; pk.z = z; pk.hunger = 2.5; pk.sent = e; pk.t0 = S.t; pk.why = 'called'; for (const a of S.animals) if (a.pack === pk.id && !a.gone) amble(a, x + between(S, -2, 2), z + between(S, -2, 2)); }
    // (build 35: whoever comes walks in from the edge, where the storyteller's travellers come from: edge(v))
    // (build 40: a household, up the road, taken in only where the store will see them to the harvest: household() below)
    else if (kind === 'stranger' && v) e = household(v, emit('omen', `Strangers were seen on the road${near}.`, { v: v.id, x, z, w: 1 }));
    // (build 40: the good year feeds the hungry, in any season: the hungriest village within 60 m of the spot, if any is
    // short (its store under 20 days); with none, the land at the spot is made richer, as before)
    else if (kind === 'bounty' && (e = plenty(x, z))) { /* fed */ }
    else if (kind === 'bounty') { e = emit('omen', `The land${near} turned suddenly generous.`, { v: v?.id, x, z, w: 2 }); for (let dz = -8; dz <= 8; dz++) for (let dx = -8; dx <= 8; dx++) { const tx = Math.floor(x) + dx, tz = Math.floor(z) + dz; if (T.inside(tx, tz) && L.kind[IX(tx, tz)] === GRASS) { L.fert[IX(tx, tz)] = Math.min(255, L.fert[IX(tx, tz)] + 50); C.dirty.add(IX(tx, tz)); } } for (const n of S.nodes) if (n.type === 'bush' && dist(n.x, n.z, x, z) < 14) n.n = n.max; for (const b of S.buildings) if (b.kind === 'field' && dist(b.x, b.z, x, z) < 12 && b.stage === 'grow') { b.health = Math.min(1.4, b.health + 0.3); b.grow = Math.min(0.99, b.grow + 0.1); } C.treeRev++; C.sky('bloom', x, z); }
    else if (kind === 'star') { const n0 = S.nodes.length; e = starfall(x, z, near ? v : null, emit('omen', `The ${skyWord()} sky tore open${near}.`, { v: v?.id, x, z, w: 1 })); if (e && S.nodes.length > n0) S.nodes[S.nodes.length - 1].hand = e; }      // (build 40: its lump is for a smith: see town.js FX.star)
    // (what they make of it: once a gathering, not at every act of it, so that a hundred presses are not a hundred arguments)
    if (e && h.om !== h.from) { h.om = h.from; C.omen(kind, x, z, e); }
    return e;
  }

  // --- (build 40) gifts that do not kill -----------------------------------------------------------------------------------
  // A household comes up the road. A god's stranger comes as a household: a couple and their children (none to three), with
  // what they carry (a sack of corn each grown one). The village nearest where it was pointed is asked. Its head counts the
  // store against the mouths, its own and theirs, with what they carry, to the next harvest (the corn stands ripe about
  // the 150th day of the year; from then until the 240th it is harvest now): it must last that long and a fortnight over,
  // and never less than 45 days. And a roof: from a month before the winter (the 244th day on) they are taken in only where
  // a home stands with room for all of them (build 39's flood killed of the cold, not of hunger: 57 of 64 dead in 150
  // days were strangers sleeping out in the winter); earlier in the year they may raise their own. When either fails,
  // they are sent on to the nearest village within 90 m where neither does, and walk on there; with none, they are turned
  // away. Each line says what it was decided on (e.d): the days, the harvest, the roof.
  const HARVEST = 150, harvestIn = () => { const d = calendar().doy; return d < HARVEST ? HARVEST - d : d < 240 ? 0 : 365 + HARVEST - d; };
  const lasts = (u, n, corn) => (C.foodOf(u) + corn) / ((C.eaters(u) + n) * 3.05);
  const enough = (days, hv) => days >= Math.max(45, hv + 14), coming = () => calendar().doy >= 244;
  const fits = (u, n, corn, hv) => enough(lasts(u, n, corn), hv) && (!coming() || !!C.roomFor(u, n));
  C.harvestIn = harvestIn;
  // (build 63) the days to the next harvest a village can count on: the coming one while its corn stands in the fields or the
  // season has not come; once it is all in, next year's
  const toHarvest = (v) => { const d = calendar().doy, hv = harvestIn(); if (hv > 0) return hv; return S.buildings.some((b) => b.v === v.id && b.kind === 'field' && (b.stage === 'grow' || b.stage === 'ripe')) ? 0 : 365 + HARVEST - d; };
  C.toHarvest = toHarvest;
  // (build 63) The head's reckoning of the store against the next harvest with n more taken in: the store and what they carry,
  // and for each grown pair of hands what one brought in a day from the water and the woods these thirty days (v.take: the
  // fish, meat and berries brought to the store, day by day), over the eaters at full bowls (3.05 a day) and at lean ones.
  const LEAN = 0.7;
  const takeRate = (v) => { const t = v.take; if (!t) return 0; const hands = Math.max(1, C.adults(v).length); return t.d.reduce((a, b) => a + b, 0) / 30 / hands; };
  function reckon(v, n, carried, adults, hv) {
    const food = C.foodOf(v) + carried, eat = (C.eaters(v) + n) * 3.05, hands = Math.round(takeRate(v) * adults * hv);
    return { food: Math.round(food), hands, full: food / eat, lean: (food + hands) / (eat * LEAN) };
  }
  C.reckon = reckon; C.LEAN = LEAN;
  // what is brought to the store from the water and the woods, kept by the day for thirty days
  C.took = (v, res, k) => { if ((S.gen || 1) < 2 || !(res === 'fish' || res === 'meat' || res === 'berries') || !(k > 0)) return; const d = Math.floor(S.t / 24), t = v.take || (v.take = { day: d, d: new Array(30).fill(0) }); while (t.day < d) { t.day++; t.d[t.day % 30] = 0; } t.d[d % 30] += k; };
  // Lean rations: a bowl two thirds full from the store and the pot, said in the chronicle, until the store will last to the
  // harvest at full bowls with a month to spare, or the harvest comes in
  C.lean = (v, why) => { if (v.cond.ration) return; v.cond.ration = emit('ration', `${v.name} went on lean rations: ${why}.`, { v: v.id, w: 2, d: { next: toHarvest(v), days: Math.round(C.foodDays(v)) } }); };
  C.rationDaily = (v) => {
    if ((S.gen || 1) < 2 || !v.pop) return;
    const hv = toHarvest(v), full = C.foodDays(v);
    if (!v.cond.ration && hv > 0 && full < hv + 14 && full * (1 / LEAN) >= 20) C.lean(v, `the store would last ${num(Math.round(full))} days at full bowls, and the next harvest is ${num(hv)} days off`);
    else if (v.cond.ration && (hv === 0 || full >= hv + 30)) { emit('ration-end', `${v.name} is back on full bowls: ${hv === 0 ? 'the harvest is coming in' : `the store will last ${num(Math.round(full))} days, and the next harvest is ${num(hv)} days off`}.`, { v: v.id, because: [v.cond.ration], w: 1, d: { next: hv, days: Math.round(full) } }); v.cond.ration = 0; }
  };
  // (the road into a village: the made road's tile furthest from its fire within 30 m, if it has one)
  const roadEnd = (v) => { let b = null, bd = 0; for (let dz = -30; dz <= 30; dz++) for (let dx = -30; dx <= 30; dx++) { const x = Math.floor(v.x) + dx, z = Math.floor(v.z) + dz; if (!T.inside(x, z) || !L.road[IX(x, z)]) continue; const d = dx * dx + dz * dz; if (d <= 900 && d > bd) { bd = d; b = [x + 0.5, z + 0.5]; } } return b; };
  function household(v, god) {
    const n = 2 + Math.floor(rnd(S) * 4), corn = Math.round(between(S, 30, 70)), hv = harvestIn(), fam = (S.gen || 1) >= 2 ? C.newFamily(0, [], true) : houseName(S), head = C.living(v.head);      // (build 63: strangers' own way with names: names.js)
    const road = roadEnd(v), came = road ? 'came up the road' : 'came in from the edge of the land', d0 = lasts(v, n, corn), kin = n === 2 ? 'a man and a woman' : `a couple and ${n === 3 ? 'a child' : `${num(n - 2)} children`}`, hvw = hv ? `the harvest is ${num(hv)} days off` : 'it is harvest now';
    const asked = `The ${fam} household, ${kin}, ${came} to ${v.name} with ${num(corn)} measures of corn and asked for a place at the fire.`;
    let to = v; const cold = coming(), roof0 = C.roomFor(v, n), fed0 = enough(d0, hv);
    if (!fits(v, n, corn, hv)) to = best(S.villages.filter((u) => u !== v && u.pop > 0 && dist(u.x, u.z, v.x, v.z) < 90 && fits(u, n, corn, hv)), (u) => -dist(u.x, u.z, v.x, v.z));
    const roof = to ? C.roomFor(to, n) : null;
    const d = { days: Math.round(d0), harvest: hv, n, corn, asked: v.id, to: to ? to.id : 0, at: to ? Math.round(lasts(to, n, corn)) : 0, cold, roof0: roof0 ? roof0.id : 0, roof: roof ? roof.id : 0 };
    const noRoof = fed0 && cold && !roof0 ? '; and no home there has room for them, with the winter coming' : '';
    if (!to) {
      if (head) C.note(head, `Turned the ${fam} household away: with ${num(n)} more to feed the store would last ${num(d.days)} days, and ${hvw}${noRoof}.`);
      return emit('refused', `${asked} ${head ? head.name : v.name} turned them away: with them the store would last ${num(d.days)} days, and ${hvw}${noRoof}. No settlement near could take them in.`, { who: head ? [head.id] : [], v: v.id, because: [god], w: 2, d });
    }
    const [sx, sz] = edge(v), folk = [];
    const one = (o) => { const p = C.newPerson({ village: to.id, ...((S.gen || 1) >= 2 ? { stranger: true } : null), x: clamp(sx + between(S, -1, 1), BX0 + 0.05, BX1 - 0.05), z: clamp(sz + between(S, -1, 1), BZ0 + 0.05, BZ1 - 0.05), family: fam, ...o }); p.skill[pick(S, ['farm', 'heal', 'craft', 'hunt', 'build', 'lore'])] = between(S, 6, 9); p.home = 0; p.coat = 1; Object.assign(p.need, { food: 0.5, thirst: 0.45, rest: 0.5 }); folk.push(p); return p; };
    const a = one({ age: between(S, 20, 40) }), b = one({ age: between(S, 20, 40), sex: a.sex === 'f' ? 'm' : 'f' }); a.hh = b.hh = a.id; a.spouse = b.id; b.spouse = a.id; like(a, b, 0.7, null, ['house']); like(b, a, 0.7, null, ['house']);
    const mum = a.sex === 'f' ? a : b, dad = a.sex === 'f' ? b : a;
    for (let i = 2; i < n; i++) { const c = one({ age: between(S, 3, 14), mother: mum.id, father: dad.id }); a.kids.push(c.id); b.kids.push(c.id); c.hh = a.id; }
    a.carry = ['grain', Math.ceil(corn / 2)]; b.carry = ['grain', corn - Math.ceil(corn / 2)];
    if (roof) for (const p of folk) p.home = roof.id;                          // (the home with room is theirs: see town.js rehouse)
    const sent = to !== v, why = sent ? `${v.name} could not keep us: ${noRoof ? 'no home there had room for us, with the winter coming' : `with us its store would last ${num(d.days)} days, and ${hvw}`}. Going on to ${to.name}, which can.` : `${road ? 'Come up the road' : 'Come in from the edge of the land'} with my family and what we carry. Looking for a place at ${v.name}'s fire.`;
    for (const p of folk) plan(p, 'settle', [...(road ? [['go', road[0] + between(S, -0.4, 0.4), road[1] + between(S, -0.4, 0.4)]] : []), ...(sent ? [['go', ...C.yardAt(v, between(S, -1, 1), 1.5)], ['do', 90, 'idle']] : []), ['go', ...C.yardAt(to, between(S, -1, 1), 1)], ['fx', 'join', to.id], ...(p.carry ? [['go', to.sx, to.sz], ['fx', 'give']] : [])], p.age >= 16 ? why : sent ? `Going on to ${to.name} with my family.` : `${road ? 'Come up the road' : 'Come in from the edge of the land'} with my family.`);
    if (chance(S, 0.5)) C.farTale(a);
    to.pop = C.members(to).length; C.sky('road', sx, sz);
    const home = roof ? ` ${roof.kind === 'tent' ? 'A tent' : 'A hut'} at ${to.name} has room for them.` : ' They will have to raise a roof of their own before the winter.';
    if (head && !sent) C.note(head, `Took the ${fam} household in: with them the store will last ${num(d.days)} days, and ${hvw}.`);
    return emit('stranger', sent ? `${asked} ${v.name} sent them on to ${to.name}: with them its store would last ${num(d.days)} days, and ${hvw}${noRoof}. ${to.name}'s would last ${num(d.at)}.${home}`
      : `${asked} ${head ? head.name : v.name} took them in: with them the store will last ${num(d.days)} days, and ${hvw}.${home}`, { who: folk.map((p) => p.id), v: to.id, x: sx, z: sz, because: [god], w: 3, d });
  }
  // The good year feeds the hungry. The hungriest village within 60 m of where it was pointed whose store is under 20
  // days' food: the bushes about it bear out of season, its growing corn picks up, and food enough to bring its store to
  // 20 days is found heaped at the store (nuts and berries); its ground greens (the bloom, at the store). None short: 0,
  // and the spot is made richer as before.
  function plenty(x, z) {
    const u = best(S.villages.filter((w) => w.pop > 0 && dist(w.x, w.z, x, z) < 60 && C.foodDays(w) < 20), (w) => -C.foodDays(w) * 4 - dist(w.x, w.z, x, z) / 15); if (!u) return 0;
    const d0 = C.foodDays(u), give = Math.max(0, Math.ceil(20 * C.eaters(u) * 3.05 - C.foodOf(u)));
    const e = emit('omen', `The land about ${u.name} turned suddenly generous, out of season. ${u.name}'s store was down to ${num(Math.round(d0))} days' food.`, { v: u.id, x: u.sx, z: u.sz, w: 2 });
    let bushes = 0; for (const n of S.nodes) if (n.type === 'bush' && dist(n.x, n.z, u.x, u.z) < 20 && n.n < n.max) { n.n = n.max; bushes++; }
    for (const b of S.buildings) if (b.kind === 'field' && b.v === u.id && b.stage === 'grow') b.health = Math.min(1.4, b.health + 0.2);
    for (let dz = -8; dz <= 8; dz++) for (let dx = -8; dx <= 8; dx++) { const tx = Math.floor(u.sx) + dx, tz = Math.floor(u.sz) + dz; if (T.inside(tx, tz) && L.kind[IX(tx, tz)] === GRASS) { L.fert[IX(tx, tz)] = Math.min(255, L.fert[IX(tx, tz)] + 40); C.dirty.add(IX(tx, tz)); } }
    u.stock.berries += give; C.treeRev++; C.sky('bloom', u.sx, u.sz);
    const d1 = C.foodDays(u);
    emit('plenty', `${bushes ? `The bushes about ${u.name} bore again, and n` : 'N'}uts and berries ${Math.round(d1) - Math.round(d0) >= 1 ? `enough for ${num(Math.round(d1) - Math.round(d0))} days` : 'enough to tide it over'} were found heaped at its store. ${u.name}'s store holds ${num(Math.round(d1))} days' food now; it held ${num(Math.round(d0))}.`, { v: u.id, x: u.sx, z: u.sz, because: [e], w: 2, d: { d0: Math.round(d0), d1: Math.round(d1), give } });
    return e;
  }
  // A pack a god called in out of the wild keeps the world's rules (looked at every third hour; pk.why is what it is about,
  // for its card). It hunts what is there: a deer within 18 m of its range, the young and the old first, whenever it is
  // hungry again (half a day after a kill). With none that near it follows the herd (within 60 m). With nothing to hunt it
  // goes hungry, and comes down on the village at night as any hungry pack does. After a day with nothing caught and no deer
  // within 60 m, or a night's raiding, or five days in the valley, it sets off back to the hills (the edge of the land
  // nearest it), at a walk, and is gone; a wolf a day and a half without food may starve first.
  function called(pk, deer0) {
    const all = S.animals.filter((a) => a.pack === pk.id && !a.gone); if (!all.length || pk.mode === 'leave') return;
    if (pk.t0 == null) pk.t0 = S.t;                                              // (a pack called before build 40)
    const v = best(S.villages.filter((u) => u.pop > 0), (u) => -dist(u.x, u.z, pk.x, pk.z)), by = v && dist(v.x, v.z, pk.x, pk.z) < 45 ? v : null;
    pk.hunger += 0.25; const fed = pk.fed ?? pk.t0, lean = S.t - fed;
    const deer = S.animals.filter((a) => a.type === 'deer' && !a.gone); for (const a of deer) C.locate(a);
    const herd = best(deer.filter((a) => dist(a.x, a.z, pk.x, pk.z) < 60), (a) => -dist(a.x, a.z, pk.x, pk.z));
    if (pk.mode === 'roam') {
      if (lean >= 24 && !herd && !deer0.some((a) => dist(a.x, a.z, pk.x, pk.z) < 60)) return leave(pk, all, by, 'there was nothing left here to hunt');
      if ((pk.raids || 0) >= 1) return leave(pk, all, by, `a night's raiding${by ? ` at ${by.name}` : ''} had not fed them`);
      if (S.t - pk.t0 >= 5 * DAY) return leave(pk, all, by, 'they had hunted here five days');
    }
    const prey = pk.mode === 'roam' && pk.hunger > 1 && best(deer.filter((a) => dist(a.x, a.z, pk.x, pk.z) < 18), (a) => (ageOf(a) < 1 || ageOf(a) > 9 ? 1 : 0) + rnd(S) * 0.5);
    if (prey) {
      prey.gone = true; prey.leg = null; C.sweep = true; pk.hunger = 0; pk.fed = S.t; pk.kills = (pk.kills || 0) + 1; pk.why = 'fed'; pk.x = prey.x; pk.z = prey.z;
      S.items.push({ id: S.next++, type: 'carcass', x: prey.x, z: prey.z, stage: 0, n: 0, v: 0, t: S.t, wild: 1 }); C.treeRev++;
      emit('wolves', `The wolves pulled down ${ageOf(prey) < 1 ? 'a fawn' : ageOf(prey) > 9 ? 'an old deer' : prey.sex === 'm' ? 'a stag' : 'a doe'}${by ? ` near ${by.name}` : ''}.`, { v: by?.id, x: prey.x, z: prey.z, because: [pk.sent], w: 1, d: { pack: pk.id } });
      let i = 0; for (const a of all) { C.locate(a); a.leg = null; amble(a, prey.x + between(S, -1, 1), prey.z + between(S, -1, 1), true) || C.wakeAnimal(a, S.ms + 1000 + 500 * i++); }
      return;
    }
    if (pk.mode !== 'roam') return;
    if (herd && dist(herd.x, herd.z, pk.x, pk.z) >= 18) { const d = dist(herd.x, herd.z, pk.x, pk.z), r = Math.min(1, 14 / d); pk.x += (herd.x - pk.x) * r; pk.z += (herd.z - pk.z) * r; pk.why = 'deer'; for (const a of all) { C.locate(a); a.leg = null; amble(a, pk.x + between(S, -2, 2), pk.z + between(S, -2, 2)); } }
    else if (!herd || pk.hunger > 1) pk.why = 'hungry';
    if (lean >= 36) { const weak = best(all, (a) => (ageOf(a) < 1 || ageOf(a) > 9 ? 1 : 0) + rnd(S) * 0.5); if (weak && chance(S, 0.3)) { C.locate(weak); weak.gone = true; weak.leg = null; C.sweep = true; emit('wolves', `A wolf of the pack starved${by ? ` near ${by.name}` : ''}: ${num(Math.floor(lean))} hours without a kill.`, { v: by?.id, x: weak.x, z: weak.z, because: [pk.sent], w: 1, d: { pack: pk.id, lean } }); } }
  }
  function leave(pk, all, by, why) {
    let cx = 0, cz = 0; for (const a of all) { C.locate(a); cx += a.x / all.length; cz += a.z / all.length; }
    const [rx, rz] = rim(cx, cz); pk.mode = 'leave'; pk.x = rx; pk.z = rz; pk.why = 'leave'; pk.left = why;
    pk.ev = emit('wolves', `The wolf pack${by ? ` by ${by.name}` : ''} set off back to the hills: ${why}.`, { v: by?.id, x: cx, z: cz, because: [pk.sent], w: 2, d: { pack: pk.id, lean: S.t - (pk.fed ?? pk.t0), raids: pk.raids || 0, days: (S.t - pk.t0) / DAY } });
    C.sky('howl', cx, cz); let i = 0; for (const a of all) { a.leg = null; a.raid = false; C.wakeAnimal(a, S.ms + 1500 + 900 * i++); }
  }
  // (one of them walks out to the edge of the land, and over it: gone)
  function away(a, pk) {
    const d = dist(a.x, a.z, pk.x, pk.z);
    if (d > 2.5) { const r = Math.min(1, 10 / d); if (amble(a, a.x + (pk.x - a.x) * r + between(S, -0.5, 0.5), a.z + (pk.z - a.z) * r + between(S, -0.5, 0.5))) return; }
    a.gone = true; a.left = 1; a.leg = null; C.sweep = true;
    if (!S.animals.some((o) => o.pack === pk.id && !o.gone)) pk.dead = true, S.packs = S.packs.filter((o) => o !== pk), emit('wolves', 'The last of the called wolves went over the edge of the valley, back to the hills.', { x: pk.x, z: pk.z, because: [pk.ev], w: 1, d: { pack: pk.id } });
  }

  // --- the clock ------------------------------------------------------------------
  C.hourly = () => {
    weatherHourly(); if (S.hand) C.handHourly(); C.skyWatch(); const c = C.sun();
    if (S.trips) C.tripHour(c);                                                   // (build 43: a trip out to new ground, its telling and the party)
    C.farHour(c);                                                                 // (build 60: scouts past the rim, a camp there; nothing in the first land)
    C.worksHour(); C.mootHour();                                                                // (build 65: a common work dedicated at dusk: works.js)
    C.rimHour(c);                                                                 // (build 65.1: parties past the rim, its fires, word coming back: rim.js)
    for (const v of S.villages) {
      if (!v.pop) continue;
      if (v.fuel > 0) { v.fuel = Math.max(0, v.fuel - 1); if (v.fuel <= 0) { C.dirty.add(IX(v.x, v.z)); C.fireOut(v); } }      // (gone out: "by the fire" is no longer so, and those warming at it think again)
      if (v.gather && S.t >= v.gather.until) { if (v.gather.kind === 'wedding') C.marry(v); v.gather = null; }
      // (guests asked to a festival set out in time to be there when it begins: an hour's walk at the most, so the hour it begins)
      const g = v.gather; if (g && g.guests && g.guests.length) for (let i = g.guests.length - 1; i >= 0; i--) { const u = S.villages.find((x) => x.id === g.guests[i]); const walk = u ? dist(u.sx, u.sz, v.x, v.z) / 3600 : 0; if (u && S.t + walk < g.at - 0.25) continue; g.guests.splice(i, 1); if (u && u.pop > 3 && !(u.gather && u.gather.until > S.t)) C.guests(u, v); }      // (not when they keep a feast of their own that evening)
      C.postJobs(v);
    }
    for (const pk of S.packs) if (pk.mode === 'stalk' && (c.h >= 22 || c.h < 3)) { pk.mode = 'raid'; if (pk.sent) pk.raids = (pk.raids || 0) + 1; let i = 0; for (const a of S.animals) if (a.pack === pk.id && !a.gone) { C.locate(a); a.leg = null; C.wakeAnimal(a, S.ms + 1000 + 700 * i++); } }
    for (const b of S.bodies) if (S.t - b.t > 3 * DAY) { b.rot = true; emit('unburied', `${C.anyone(b.id)?.name ?? 'Someone'} was never buried.`, { v: b.v, w: 2 }); for (const p of S.people) if (p.village === b.v) think(p, 'unburied', -0.1, 10 * DAY); }
    if (S.bodies.some((b) => b.rot)) { S.bodies = S.bodies.filter((b) => !b.rot); C.treeRev++; }
    if (S.cart && S.t > S.cart.until) { S.cart = null; C.treeRev++; }
    // A torch burns six hours, or less in a storm; a lantern lasts the night. Daylight puts out whatever is left.
    for (const l of S.lamps) if (l.lit && ((!c.dark && c.h > c.up + 0.4 && c.h < c.down - 1) || (!l.kind && (S.t - l.lit > 6 || (S.weather.kind === 'storm' && chance(S, 0.5)))))) { l.lit = 0; C.treeRev++; }
    if (C.flash.length > 400) C.flash.splice(0, C.flash.length - 100);
    // (build 40: packs a god called in. Build 45: a pack sets off for want of deer only if there were none about it as the
    // round began, not when another called pack has just pulled down the last of them here: that one goes hungry this
    // round, and goes the next, with nothing left)
    if (S.hand && Math.round(S.t) % 3 === 0 && S.packs.some((pk) => pk.sent)) { const deer0 = S.animals.filter((a) => a.type === 'deer' && !a.gone).map((a) => (C.locate(a), { x: a.x, z: a.z })); for (const pk of S.packs) if (pk.sent) called(pk, deer0); }
  };
  C.arrive = arrive; C.edge = edge; C.rimOf = rim; C.roadEnd = roadEnd;                                         // (the storyteller's sickness sends a real stranger: sick.js)
  C.daily = () => {
    weatherDaily(); ecology(); animalsDaily(); packsDaily();
    for (const v of S.villages) { C.townDaily(v); C.sickVillage(v); }
    C.storyteller(); C.rumoursDaily(); C.warsDaily(); C.courtsDaily(); C.legendsDaily(); C.prune();
    S.hist.push([calendar().day, S.people.length, ...S.villages.map((v) => v.pop)]); if (S.hist.length > 1500) S.hist = S.hist.filter((h, i) => i % 2 === 1 || i > 750);
    if (S.people.some((p) => p.gone)) C.sweep = true;
  };
}
