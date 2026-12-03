// Emberwick Saga: the land and everything on it that is not a person. Weather by the hour,
// seasons by the day of a real year, fire, growth, animals that each keep their own time,
// the troubles a storyteller can send, and the hand of a god.
import { rnd, pick, chance, between, best, dist, clamp, houseName, SHALLOW, GRASS } from './world.js?b=14';
import { DAY, WALKS, ADULT, ELDER, meanTemp, hourTemp } from './clock.js?b=14';

export function installWild(C) {
  const { S, T, FX, emit, nm, calendar, village, think, like, plan, note, gripe } = C, L = S.land, N = S.N, aniById = C.aniById;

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
    W.temp = W.base + hourTemp(S.t % DAY);
  }
  function wet() {
    const W = S.weather; W.wet = true;
    if (S.cond?.drought && W.kind !== 'snow') { emit('rain', 'Rain at last. The drought is broken.', { because: [S.cond.drought], w: 2 }); S.cond.drought = 0; for (const v of S.villages) v.cond.drought = 0; }
    if (S.fires.length) { for (const f of S.fires) C.dirty.add(f.z * N + f.x); S.fires = S.fires.filter(() => chance(S, 0.15)); }
    if (W.kind === 'storm' && chance(S, 0.5) && S.villages.length) { const v = pick(S, S.villages), t = best(S.trees.filter((x) => !x.stump && dist(x.x, x.z, v.x, v.z) < 30 && dist(x.x, x.z, v.x, v.z) > 8), () => rnd(S)); if (t) { const e = emit('storm', `Lightning struck a tree near ${v.name}.`, { v: v.id, x: t.x, z: t.z, w: 2 }); ignite(t.x, t.z, e); C.omen('lightning', t.x, t.z, e); } }
  }
  function weatherHourly() {
    const W = S.weather, se = calendar().season, snow = W.base < 0.5;
    if (W.kind === 'clear') { if (chance(S, W.settled > 0 ? 0.0015 : [0.026, 0.016, 0.03, 0.025][se])) { W.kind = chance(S, 0.12) && se < 3 && !snow ? 'storm' : snow ? 'snow' : 'rain'; wet(); } }
    else { W.wet = true; if (chance(S, 0.28)) W.kind = 'clear'; }
    W.temp = W.base + hourTemp(S.t % DAY) - (W.kind === 'clear' ? 0 : 1.5);
  }
  C.weatherDaily = weatherDaily;

  // --- fire -----------------------------------------------------------------------
  function ignite(x, z, ev) { x = Math.floor(x); z = Math.floor(z); if (!T.inside(x, z) || S.fires.some((f) => f.x === x && f.z === z)) return; S.fires.push({ x, z, h: 5, ev }); C.dirty.add(z * N + x); if (!S.blaze || S.blaze.done) S.blaze = { ev, n: 0, x, z, huts: 0 }; if (!S.fireAt) C.fireAt(S.ms + 1200000); for (const v of S.villages) if (v.pop && dist(v.x, v.z, x, z) < 26) C.postJobs(v); }
  // Every twenty minutes while anything is alight.
  C.burn = () => {
    const out = () => { if (S.blaze && !S.blaze.done) { S.blaze.done = true; if (S.blaze.n >= 6 || S.blaze.huts) emit('fire', `The fire is out. It took ${S.blaze.n} trees${S.blaze.huts ? ` and ${S.blaze.huts} building${S.blaze.huts > 1 ? 's' : ''}` : ''}.`, { x: S.blaze.x, z: S.blaze.z, because: [S.blaze.ev], w: 4, place: S.blaze.n > 20 ? 'the Burnt Wood' : 'Cinder Field', tale: { kind: 'fire', tone: 'sorrow', name: '', n: S.blaze.n, all: true } }); } };
    if (!S.fires.length) return out();
    const damp = S.weather.kind !== 'clear', dry = S.weather.dry >= 14 ? 0.11 : S.weather.dry >= 5 ? 0.065 : 0.033, next = [];
    for (const f of S.fires) {
      f.h -= (damp ? 3 : 1) / 3;
      if (!damp && S.fires.length + next.length < 90) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const x = f.x + dx, z = f.z + dz; if (!T.inside(x, z) || L.burnt[z * N + x] || S.fires.some((g) => g.x === x && g.z === z) || next.some((g) => g.x === x && g.z === z)) continue;
        const fuel = S.trees.some((t) => !t.stump && Math.floor(t.x) === x && Math.floor(t.z) === z) || (L.occ[z * N + x] > 0 && S.buildings.some((b) => b.id === L.occ[z * N + x] && b.kind !== 'hearth' && b.kind !== 'well' && b.kind !== 'monument' && b.kind !== 'shrine' && b.kind !== 'oven'));
        if (fuel && chance(S, dry)) next.push({ x, z, h: 4, ev: f.ev });
      }
      if (f.h <= 0) {
        const i = f.z * N + f.x; L.burnt[i] = 200; L.fert[i] = Math.min(255, L.fert[i] + 30); C.dirty.add(i);
        const before = S.trees.length; S.trees = S.trees.filter((t) => !(Math.floor(t.x) === f.x && Math.floor(t.z) === f.z)); if (S.blaze) S.blaze.n += before - S.trees.length; if (before !== S.trees.length) C.treeRev++;
        const b = L.occ[i] > 0 && S.buildings.find((x) => x.id === L.occ[i]);
        if (b && b.kind !== 'hearth') { const v = village(b.v), inside = S.people.filter((p) => p.in === b.id); C.razed(b); if (S.blaze) S.blaze.huts++; emit('fire', `The ${b.kind} in ${v.name} burned down.`, { v: v.id, x: b.x, z: b.z, because: [f.ev], w: 3 }); for (const p of C.members(v)) if (p.home === b.id) { p.home = 0; think(p, 'burnt out', -0.2, 30 * DAY, f.ev); gripe(p, 'roof', 1.2, f.ev); } for (const p of inside) { if (chance(S, 0.25)) C.wound(p, between(S, 0.3, 0.9), 'in the fire', f.ev, 'arm'); if (!p.gone) C.drop(p); } }
      }
    }
    S.fires = S.fires.filter((f) => f.h > 0).concat(next); for (const f of next) C.dirty.add(f.z * N + f.x);
    for (const p of S.people) if (!p.gone && !p.in && p.age >= WALKS && p.task?.k !== 'douse' && p.task?.k !== 'flee') { C.locate(p); if (S.fires.some((f) => Math.abs(f.x + 0.5 - p.x) < 1.5 && Math.abs(f.z + 0.5 - p.z) < 1.5)) { const v = village(p.village); plan(p, 'flee', [['go', v.x + between(S, -2, 2), v.z + 3, 'run'], ['do', 120, 'idle']], 'Fire!'); } }
    if (S.fires.length) C.fireAt(S.ms + 1200000); else out();
  };
  C.ignite = ignite;

  // --- the living land, once a day ---------------------------------------------------
  function ecology() {
    const cal = calendar(), doy = cal.doy, W = S.weather, growing = W.base > 5 && doy >= 15 && doy <= 235, moist = W.rained || W.dry < 6 ? 1 : 0.4;
    if (growing) for (const t of S.trees) { t.age += t.stump ? 0.022 : 0.0076; if (t.stump && t.age >= 1.5) { t.stump = 0; t.cop = 1; C.treeRev++; } else if (t.cop && t.age < 12) t.age += 0.012; }
    // A grown tree now and then seeds a sapling nearby; a few trees cross a size threshold and change how they look.
    if (growing && S.trees.length < 2600) for (let i = 0, n = S.trees.length; i < n; i++) { const t = S.trees[i]; if (t.age < 30 || !chance(S, 0.0004)) continue; const x = t.x + between(S, -3.5, 3.5), z = t.z + between(S, -3.5, 3.5), j = T.idx(x, z); if (!T.inside(x, z) || L.kind[j] !== GRASS || L.occ[j] !== 0 || L.wear[j] > 50 || S.trees.some((o) => Math.abs(o.x - x) < 1.1 && Math.abs(o.z - z) < 1.1)) continue; S.trees.push({ id: S.next++, x, z, kind: t.kind, age: 0.5 }); }
    for (const n of S.nodes) {
      if (n.type === 'bush') n.n = doy >= 70 && doy <= 215 ? Math.min(n.max, n.n + 0.5 * moist) : Math.max(0, n.n - 0.8);
      else if (n.type === 'reed' && doy >= 20 && doy <= 200 && n.n < n.max) { const was = Math.floor(n.n); n.n = Math.min(n.max, n.n + 0.05); if (!was && n.n >= 1) C.treeRev++; }
    }
    for (const b of S.buildings) {
      if (b.kind !== 'field' || b.prog < 1) continue; const v = village(b.v);
      if (b.stage === 'grow') {
        const water = moist === 1 ? 1 : v.has.well || C.distWater[(b.z + 1) * N + b.x + 1] < 5 ? 0.8 : 0.45; const was = b.grow;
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
    // Paths fade where nobody walks. What people can feel underfoot (and so choose to walk on) is the day's reading of the footprints.
    if (cal.day % 2 === 0) { const M = 2 * N; for (let j = 0; j < M * M; j++) { const w = L.trail[j]; if (w) { L.trail[j] = w - 1; if ((w >> 4) !== ((w - 1) >> 4)) C.dirty.add((((j / M) | 0) >> 1) * N + ((j % M) >> 1)); } } }
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const i = z * N + x, j = z * 4 * N + x * 2; L.wear[i] = Math.max(L.trail[j], L.trail[j + 1], L.trail[j + 2 * N], L.trail[j + 2 * N + 1]); if (L.burnt[i]) { L.burnt[i] -= 1; if (L.burnt[i] < 8) { L.burnt[i] = 0; C.dirty.add(i); } } }
    T.flush();
    if (doy === 70) { const deer = S.animals.filter((a) => a.type === 'deer' && !a.gone); if (deer.length < 44) for (const d of deer) if (chance(S, 0.35)) spawn('deer', d.x, d.z, { hx: d.hx, hz: d.hz }); }
    // Deer drift in from beyond the hills while the woods have room for them.
    if (doy >= 20 && doy <= 250 && S.groves?.length && chance(S, 0.3)) { const deer = S.animals.filter((a) => a.type === 'deer' && !a.gone); if (deer.length < 26) { const g = pick(S, S.groves); spawn('deer', g[0] + between(S, -3, 3), g[1] + between(S, -3, 3), { hx: g[0], hz: g[1] }); } }
    if (doy === 40) for (const pk of S.packs) if (S.animals.filter((a) => a.pack === pk.id && !a.gone).length < 5 && pk.hunger < 3) spawn('wolf', pk.x, pk.z, { pack: pk.id, raid: false });
    const stale = S.items.filter((it) => it.type === 'carcass' && S.t - it.t > (W.base < 3 ? 6 : 2) * DAY); if (stale.length) { S.items = S.items.filter((it) => !stale.includes(it)); C.treeRev++; }
    if (doy === 274) S.winterEv = emit('season', `Winter closed in on year ${cal.year}.`, { w: 1 });
    C.treeRev++;
  }

  // --- animals: each keeps its own time, like the people ------------------------------
  const PACE = { sheep: 0.6, deer: 0.8, wolf: 1.2 }, RUN = { sheep: 3, deer: 6, wolf: 5 };
  function spawn(type, x, z, o = {}) { const a = { id: S.next++, type, x, z, heading: 0, act: 'idle', leg: null, wake: 0, wseq: 0, hp: 1, ...o }; S.animals.push(a); aniById.set(a.id, a); C.wakeAnimal(a, S.ms + 500 + Math.floor(rnd(S) * 90000)); return a; }
  function spawnPack(x, z, n) { const pk = { id: S.next++, x, z, hunger: 0, mode: 'roam', target: 0, ev: 0 }; S.packs.push(pk); for (let i = 0; i < n; i++) spawn('wolf', x + between(S, -2, 2), z + between(S, -2, 2), { pack: pk.id, raid: false }); return pk; }
  function amble(a, x, z, run = false) {
    x = clamp(x, 2, N - 3); z = clamp(z, 2, N - 3); const d = dist(a.x, a.z, x, z); if (d < 0.3) return false;
    if (a.type !== 'wolf' && (!T.open(x, z) || !T.open((a.x + x) / 2, (a.z + z) / 2) || T.kindAt(x, z) === SHALLOW)) return false;
    a.heading = Math.atan2(x - a.x, z - a.z); a.leg = [a.x, a.z, S.ms, x, z, S.ms + Math.max(200, Math.round(d / (run ? RUN[a.type] : PACE[a.type]) * 1000))]; a.act = run ? 'run' : 'walk'; C.wakeAnimal(a, a.leg[5]); return true;
  }
  const rest = (a, act, lo, hi) => { a.act = act; C.wakeAnimal(a, S.ms + Math.round(between(S, lo, hi) * 1000)); };
  function flee(a, fx, fz) {
    C.locate(a); a.leg = null; let dx = a.x - fx, dz = a.z - fz; const d = Math.sqrt(dx * dx + dz * dz) || 1; dx /= d; dz /= d;
    for (const turn of [0, 0.6, -0.6, 1.3, -1.3, 2.4]) { const cs = Math.cos(turn), sn = Math.sin(turn), r = between(S, 9, 13); if (amble(a, a.x + (dx * cs - dz * sn) * r, a.z + (dx * sn + dz * cs) * r, true)) return true; }
    rest(a, 'idle', 5, 20); return false;
  }
  Object.assign(C, { spawn, spawnPack, flee });
  // Somebody has just walked a stretch: any deer close by bolt.
  C.passing = (p) => { for (const a of S.animals) if (a.type === 'deer' && !a.gone && a.act !== 'run') { C.locate(a); if (Math.abs(a.x - p.x) < 6 && Math.abs(a.z - p.z) < 6) flee(a, p.x, p.z); } };
  function sheep(a) {
    const v = village(a.v);
    if (a.held > S.t) return rest(a, 'idle', 60, 120);
    const c = C.sun(), pen = v && C.built(v, 'pen')[0], cx = v ? v.px : a.x, cz = v ? v.pz : a.z;
    if (v && (c.dark || S.weather.kind === 'storm')) { const tx = pen ? pen.x + 0.8 + (a.id % 3) * 0.9 : v.x + 2 + (a.id % 3), tz = pen ? pen.z + 0.8 + (a.id % 2) : v.z + 3 + (a.id % 2) * 0.8; if (dist(a.x, a.z, tx, tz) > 0.6 && amble(a, tx, tz)) return; return rest(a, 'idle', 1200, 2400); }
    if (a.act !== 'graze' && chance(S, 0.7)) return rest(a, 'graze', 60, 420);
    if (!amble(a, cx + between(S, -5, 5), cz + 2 + between(S, -1, 6))) rest(a, 'idle', 30, 90);
  }
  function deer(a) {
    if (a.act !== 'graze' && chance(S, 0.65)) return rest(a, 'graze', 90, 600);
    if (!amble(a, a.hx + between(S, -7, 7), a.hz + between(S, -7, 7))) rest(a, 'idle', 30, 120);
  }
  function wolf(a) {
    const pk = S.packs.find((x) => x.id === a.pack); if (!pk) { a.gone = true; C.sweep = true; return; }
    const c = C.sun();
    if (pk.mode !== 'raid') { a.raid = false; if (a.act !== 'idle' && chance(S, 0.55)) return rest(a, 'idle', 120, 900); if (!amble(a, pk.x + between(S, -7, 7), pk.z + between(S, -7, 7))) rest(a, 'idle', 60, 300); return; }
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
    if (ewe && dist(ewe.x, ewe.z, a.x, a.z) < 1.8 && chance(S, (guards ? 0.08 : 0.25) * (fold ? 0.12 : 1))) {
      ewe.gone = true; C.sweep = true; pk.hunger = 0; pk.took = (pk.took || 0) + 1; v.attacks++; v.alert = S.t + 12 * DAY; side();
      v.lastAttack = emit('attack', `Wolves took a ewe from ${v.name} in the night.`, { v: v.id, x: ewe.x, z: ewe.z, because: [pk.ev], w: 3 });
      for (const p of C.adults(v)) { gripe(p, 'wolves', 0.5 + (1 - p.g.nerve) * 0.5, v.lastAttack); if (p.skill.herd > 3) gripe(p, 'sheep', 0.6, v.lastAttack); }
      pk.mode = 'roam'; pk.took = 0;
    } else if (prey && dist(prey.x, prey.z, a.x, a.z) < 1.8 && prey.task?.k !== 'fight' && chance(S, 0.15)) {
      v.attacks++; v.alert = S.t + 12 * DAY; side(); v.lastAttack = emit('attack', `A wolf set on ${prey.name} in the dark.`, { who: [prey.id], v: v.id, x: prey.x, z: prey.z, because: [pk.ev], w: 3 });
      for (const p of C.adults(v)) gripe(p, 'wolves', 0.6 + (1 - p.g.nerve) * 0.5, v.lastAttack);
      C.wound(prey, between(S, 0.25, 1.02), 'by wolves', v.lastAttack);
    }
    const goal = ewe && !ewe.gone ? ewe : prey && !prey.gone ? prey : { x: v.px, z: v.pz }, d = dist(a.x, a.z, goal.x, goal.z);
    if (d > 1.2) { const r = Math.min(1, 7 / d); if (amble(a, a.x + (goal.x - a.x) * r + between(S, -0.6, 0.6), a.z + (goal.z - a.z) * r + between(S, -0.6, 0.6), true)) return; }
    rest(a, 'idle', 3, 6);
  }
  C.animalWakes = (a) => { if (a.leg) { a.x = a.leg[3]; a.z = a.leg[4]; a.leg = null; } if (a.type === 'sheep') sheep(a); else if (a.type === 'deer') deer(a); else wolf(a); };
  function packsDaily() {
    const winter = calendar().season === 3;
    for (const pk of S.packs) {
      const wolves = S.animals.filter((a) => a.pack === pk.id && !a.gone); if (!wolves.length) { pk.dead = true; continue; }
      pk.hunger += winter ? 0.3 : 0.12;
      const prey = S.animals.find((a) => a.type === 'deer' && !a.gone && dist(a.x, a.z, pk.x, pk.z) < 20); if (prey && pk.hunger > 1.5 && pk.mode === 'roam' && chance(S, winter ? 0.2 : 0.6)) { prey.gone = true; C.sweep = true; pk.hunger = 0; }
      if (pk.hunger >= 4 && pk.mode === 'roam') { const v = best(S.villages.filter((u) => u.pop > 0 && dist(u.x, u.z, pk.x, pk.z) < 80), (u) => -dist(u.x, u.z, pk.x, pk.z)); if (v) { pk.mode = 'stalk'; pk.target = v.id; pk.took = 0; if (!(S.t - pk.said < 45 * DAY)) { pk.said = S.t; pk.ev = emit('wolves', `Hunger drove the wolf pack down toward ${v.name}.`, { v: v.id, x: pk.x, z: pk.z, because: [winter ? S.winterEv : 0, pk.sent], w: 2 }); } } }
    }
    S.packs = S.packs.filter((p) => !p.dead);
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
      return;
    }
    if (chance(S, 0.3)) { const e = emit('attack', `A wolf savaged ${p.name}.`, { who: [p.id], v: v.id, x: p.x, z: p.z, because: [S.packs.find((x) => x.id === w.pack)?.ev], w: 2 }); C.wound(p, between(S, 0.25, 1), 'fighting a wolf', e); if (p.gone || p.wounds.some((x) => x.sev > 0.5)) return false; }
    plan(p, 'fight', [['go', w.x, w.z, 'run'], ['do', 5, 'fight'], ['fx', 'fight', id]], 'Fighting the wolf.');
  };

  // --- incidents: what the storyteller (or a god) can send -----------------------------
  const edge = (v) => { const s = T.near(v.x + (v.x < N / 2 ? -1 : 1) * 38, v.z + between(S, -20, 20), 14, (x, z) => T.open(x, z) && L.kind[z * N + x] !== SHALLOW); return s || [v.x + 10, v.z + 10]; };
  function arrive(v, x, z, count, god = 0) {
    // Whoever the village looks to counts the new mouths against the store before saying yes.
    const head = C.living(v.head), days = v.pop > 0 ? C.foodDays(v) * v.pop / (v.pop + count) : 99;
    if (v.pop >= 6 && days < (C.says(v, 'stranger') ? 30 : 45)) {              // a village that says "feed the stranger first" takes them in on less
      if (head) C.note(head, `Sent ${count > 1 ? 'a family' : 'a stranger'} on their way. With ${count} more to feed the store would last ${Math.round(days)} days.`);
      return emit('refused', `${count > 2 ? 'A family' : count > 1 ? 'A couple' : 'A stranger'} came out of the wild and asked ${v.name} for a place at the fire. ${head ? head.name : 'The village'} sent them on: with ${count > 1 ? count + ' more mouths' : 'one more mouth'} the store would have lasted ${Math.round(days)} days.`, { who: head ? [head.id] : [], v: v.id, x, z, because: [god], w: 2 });
    }
    const fam = houseName(S), folk = [], one = (o) => { const p = C.newPerson({ village: v.id, x: clamp(x + between(S, -1, 1), 0.05, N - 0.05), z: clamp(z + between(S, -1, 1), 0.05, N - 0.05), family: fam, ...o }); p.skill[pick(S, ['farm', 'heal', 'craft', 'hunt', 'build', 'lore'])] = between(S, 6, 9); p.home = 0; p.coat = 1; Object.assign(p.need, { food: 0.35, thirst: 0.4, rest: 0.5 }); folk.push(p); return p; };
    const a = one({ age: between(S, 18, 38) }); a.hh = a.id; if (count > 1) { const b = one({ age: between(S, 18, 38), sex: a.sex === 'f' ? 'm' : 'f' }); a.spouse = b.id; b.spouse = a.id; b.hh = a.id; like(a, b, 0.7); like(b, a, 0.7); if (count > 2) { const c = one({ age: between(S, 4, 12), mother: (a.sex === 'f' ? a : b).id, father: (a.sex === 'f' ? b : a).id }); a.kids.push(c.id); b.kids.push(c.id); c.hh = a.id; } }
    for (const p of folk) plan(p, 'settle', [['go', v.sx + between(S, -1, 1), v.sz + 1], ['fx', 'join', v.id]], 'Looking for a fire to sit at.');
    if (chance(S, 0.5)) C.farTale(a);                                        // and, as often as not, a tale from wherever they came from
    v.pop = C.members(v).length;
    const first = count === 1 && !v.firsts.stranger;                         // the first stranger a village takes in is a tale; the ones after are neighbours
    const e = emit('stranger', count > 1 ? `${a.name} ${fam} and ${count - 1 > 1 ? 'family' : C.living(a.spouse).name} came out of the wild and asked ${v.name} for a place at the fire.` : `A stranger, ${a.name} ${fam}, came out of the wild and asked ${v.name} for a place at the fire.`, { who: folk.map((p) => p.id), v: v.id, x, z, because: [god], w: 3, tale: first ? { kind: 'stranger', tone: 'wonder', hero: a.id, x: v.name } : null });
    if (first) v.firsts.stranger = e;
    return e;
  }
  function starfall(x, z, v, god = 0) {
    x = Math.floor(x); z = Math.floor(z); if (!T.open(x, z)) { const s = T.near(x, z, 8, (a, b) => T.open(a, b)); if (!s) return 0; [x, z] = s; }
    S.nodes.push({ id: S.next++, type: 'ore', x: x + 0.5, z: z + 0.5, n: 30, star: true }); L.burnt[z * N + x] = 255; C.dirty.add(z * N + x); C.treeRev++;
    const finder = v && best(C.adults(v), (p) => -dist(p.x, p.z, x, z) + p.g.nerve * 6);
    const e = emit('starfall', `A star fell out of the night${v ? ` near ${v.name}` : ''}${finder ? `. ${finder.name} was first to reach it: a lump of sky-iron, still warm.` : '.'}`, { who: finder ? [finder.id] : [], v: v?.id, x, z, because: [god], w: 4, place: 'Starfall', tale: finder ? { kind: 'starfall', tone: 'wonder', hero: finder.id, all: true } : null });
    if (finder) plan(finder, 'star', [['go', x + 0.5, z + 1.3, 'run'], ['face', x + 0.5, z + 0.5], ['do', 900, 'idle'], ['fx', 'star']], 'Something fell from the sky. I have to see it.');
    return e;
  }
  Object.assign(C.inc, {
    stranger: (v) => arrive(v, ...edge(v), 1 + Math.floor(rnd(S) * 3)),
    trader: (v) => {
      const give = best(Object.keys(C.SURPLUS).filter((r) => C.surplus(v, r) >= 4), (r) => C.surplus(v, r)); if (!give) return 0;
      const foodish = give === 'grain' || give === 'bread' || give === 'meat' || give === 'fish' || give === 'berries', want = v.stock.tools < 1 + v.pop * 0.15 ? 'tools' : C.foodDays(v) < 40 && !foodish ? 'grain' : 'cloth', n = Math.min(foodish ? 200 : 14, Math.floor(C.surplus(v, give)));
      const worth = n * (foodish ? 0.07 : 1), got = want === 'tools' ? Math.max(1, Math.round(worth / 4)) : want === 'cloth' ? Math.max(1, Math.round(worth / 3)) : Math.round(worth * 14);
      v.stock[give] -= n; v.stock[want] += got; S.cart = { v: v.id, x: v.sx + 1.5, z: v.sz + 1.2, until: S.t + 30 }; C.treeRev++;
      const ear = best(C.adults(v), (p) => p.skill.lore + 3 * p.g.zest), tale = ear && chance(S, 0.12) ? C.farTale(ear, true) : null; if (tale) C.note(ear, `The trader told me ${C.title(tale)}.`);
      return emit('trader', `A trader stopped at ${v.name}: ${n} ${give} for ${got} ${want}, and the news from over the hills${tale ? `. The trader left ${ear.name} a tale: ${C.title(tale)}` : ''}.`, { who: tale ? [ear.id] : [], v: v.id, w: 2 });
    },
    bounty: (v) => { for (const n of S.nodes) if (n.type === 'bush') n.n = n.max; for (let i = 0; i < 5 && S.groves?.length; i++) { const g = pick(S, S.groves); spawn('deer', g[0] + between(S, -3, 3), g[1] + between(S, -3, 3), { hx: g[0], hz: g[1] }); } return emit('bounty', 'A mild spell. The bushes are heavy and the deer have come back.', { v: v.id, w: 2 }); },
    wolves: (v) => { let pk = best(S.packs, (p) => -dist(p.x, p.z, v.x, v.z)); if (!pk) { const s = edge(v); pk = spawnPack(s[0], s[1], 3 + Math.floor(rnd(S) * 2)); } pk.hunger = 4; return 1; },
    fever: (v) => { const sick = C.members(v).filter((p) => !p.sick && p.age >= WALKS).map((p) => [p, rnd(S) + (p.age > ELDER || p.age < 6 ? 0.35 : 0) + (1 - p.need.food) * 0.3 + (1 - p.need.warm) * 0.3]).sort((a, b) => b[1] - a[1] || a[0].id - b[0].id).slice(0, 1 + Math.floor(rnd(S) * 2)).map((x) => x[0]); if (!sick.length) return 0; v.cond.fever = emit('fever', `Fever has come to ${v.name}. ${sick.map((p) => p.name).join(' and ')} took to bed.`, { who: sick.map((p) => p.id), v: v.id, w: 2 }); for (const p of sick) { p.sick = { sev: 0.3, ev: v.cond.fever, d: 0 }; note(p, 'I am burning up.'); } return v.cond.fever; },
    blight: (v) => { const f = S.buildings.find((b) => b.kind === 'field' && b.v === v.id && b.stage === 'grow' && !b.blight); if (!f) return 0; f.blight = 1; v.cond.blight = emit('blight', `Blight has got into a field at ${v.name}. The leaves are spotting black.`, { v: v.id, x: f.x, z: f.z, w: 2 }); return v.cond.blight; },
    storm: (v) => { const t = best(S.trees.filter((x) => !x.stump && dist(x.x, x.z, v.x, v.z) < 26 && dist(x.x, x.z, v.x, v.z) > 7), () => rnd(S)); if (!t) return 0; S.weather.kind = 'storm'; const e = emit('storm', `A dry storm broke over ${v.name}. Lightning struck the trees.`, { v: v.id, x: t.x, z: t.z, w: 2 }); ignite(t.x, t.z, e); C.omen('lightning', t.x, t.z, e); return e; },
    frost: () => { S.weather.cold = 5; const e = emit('frost', 'A killing frost came down out of the north.', { w: 2 }); for (const u of S.villages) u.cond.cold = e; return e; },
    star: (v) => { const s = T.near(v.x + between(S, -22, 22), v.z + between(S, -22, 22), 8, (x, z) => T.open(x, z) && dist(x, z, v.x, v.z) > 9); if (!s) return 0; const e = starfall(s[0], s[1], v); C.omen('star', s[0], s[1], e); return e; },
  });
  // A god acts: the player's hand. People will explain it however they can.
  C.god = (kind, x, z) => {
    x = clamp(x, 2, N - 3); z = clamp(z, 2, N - 3); S.gods++;
    const v = best(S.villages.filter((u) => u.pop > 0), (u) => -dist(u.x, u.z, x, z)), near = v && dist(v.x, v.z, x, z) < 45 ? ` near ${v.name}` : '';
    let e = 0;
    if (kind === 'rain') { e = emit('omen', `Rain came out of a clear sky${near}.`, { v: v?.id, x, z, w: 2 }); S.weather.kind = 'rain'; S.weather.wet = true; S.weather.dry = 0; for (const f of S.fires) C.dirty.add(f.z * N + f.x); S.fires = []; if (S.cond?.drought) { emit('rain', 'The drought is broken.', { because: [S.cond.drought, e], w: 2 }); S.cond.drought = 0; for (const u of S.villages) u.cond.drought = 0; } for (const b of S.buildings) if (b.kind === 'field' && b.stage === 'grow') b.health = Math.min(1.3, b.health + 0.04); }
    else if (kind === 'lightning') { e = emit('omen', `Lightning struck out of nowhere${near}.`, { v: v?.id, x, z, w: 2 }); const t = best(S.trees.filter((o) => !o.stump && Math.abs(o.x - x) < 2.5 && Math.abs(o.z - z) < 2.5), (o) => -dist(o.x, o.z, x, z)); ignite(t ? t.x : x, t ? t.z : z, e); const hit = S.people.find((p) => !p.in && !p.gone && dist(C.locate(p).x, p.z, x, z) < 1.2); if (hit) C.wound(hit, between(S, 0.6, 1.05), 'by lightning', e, 'chest'); L.burnt[Math.floor(z) * N + Math.floor(x)] = 255; C.dirty.add(Math.floor(z) * N + Math.floor(x)); }
    else if (kind === 'wolves' && v) { e = emit('omen', `A wolf pack appeared${near} as if called.`, { v: v.id, x, z, w: 2 }); const pk = spawnPack(x, z, 3); pk.hunger = 4; pk.sent = e; }
    else if (kind === 'stranger' && v) e = arrive(v, x, z, 1, emit('omen', `Someone walked out of the empty wild${near}.`, { v: v.id, x, z, w: 1 }));
    else if (kind === 'bounty') { e = emit('omen', `The land${near} turned suddenly generous.`, { v: v?.id, x, z, w: 2 }); for (let dz = -8; dz <= 8; dz++) for (let dx = -8; dx <= 8; dx++) { const tx = Math.floor(x) + dx, tz = Math.floor(z) + dz; if (T.inside(tx, tz) && L.kind[tz * N + tx] === GRASS) { L.fert[tz * N + tx] = Math.min(255, L.fert[tz * N + tx] + 50); C.dirty.add(tz * N + tx); } } for (const n of S.nodes) if (n.type === 'bush' && dist(n.x, n.z, x, z) < 14) n.n = n.max; for (const b of S.buildings) if (b.kind === 'field' && dist(b.x, b.z, x, z) < 12 && b.stage === 'grow') { b.health = Math.min(1.4, b.health + 0.3); b.grow = Math.min(0.99, b.grow + 0.1); } C.treeRev++; }
    else if (kind === 'star') e = starfall(x, z, near ? v : null, emit('omen', `The night sky tore open${near}.`, { v: v?.id, x, z, w: 1 }));
    if (e) C.omen(kind, x, z, e);
    return e;
  };

  // --- the clock ------------------------------------------------------------------
  C.hourly = () => {
    weatherHourly(); const c = C.sun();
    for (const v of S.villages) {
      if (!v.pop) continue;
      if (v.fuel > 0) { v.fuel = Math.max(0, v.fuel - 1); if (v.fuel <= 0) C.dirty.add(v.z * N + v.x); }
      if (v.gather && S.t >= v.gather.until) { if (v.gather.kind === 'wedding') C.marry(v); v.gather = null; }
      C.postJobs(v);
    }
    for (const pk of S.packs) if (pk.mode === 'stalk' && (c.h >= 22 || c.h < 3)) { pk.mode = 'raid'; let i = 0; for (const a of S.animals) if (a.pack === pk.id && !a.gone) { C.locate(a); a.leg = null; C.wakeAnimal(a, S.ms + 1000 + 700 * i++); } }
    for (const b of S.bodies) if (S.t - b.t > 3 * DAY) { b.rot = true; emit('unburied', `${C.anyone(b.id)?.name ?? 'Someone'} was never buried.`, { v: b.v, w: 2 }); for (const p of S.people) if (p.village === b.v) think(p, 'unburied', -0.1, 10 * DAY); }
    if (S.bodies.some((b) => b.rot)) { S.bodies = S.bodies.filter((b) => !b.rot); C.treeRev++; }
    if (S.cart && S.t > S.cart.until) { S.cart = null; C.treeRev++; }
    if (C.flash.length > 400) C.flash.splice(0, C.flash.length - 100);
  };
  C.daily = () => {
    weatherDaily(); ecology(); packsDaily();
    for (const v of S.villages) C.townDaily(v);
    C.storyteller(); C.rumoursDaily(); C.legendsDaily(); C.prune();
    S.hist.push([calendar().day, S.people.length, ...S.villages.map((v) => v.pop)]); if (S.hist.length > 1500) S.hist = S.hist.filter((h, i) => i % 2 === 1 || i > 750);
    if (S.people.some((p) => p.gone)) C.sweep = true;
  };
}
