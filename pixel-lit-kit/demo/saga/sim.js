// Emberwick Saga: the people. A deterministic, fully serialisable simulation:
// the whole world is one plain object (sim.S), so it can be saved, rewound and
// forked into alternate futures. No rendering in here.
import { rnd, pick, chance, between, best, dist, clamp, generate, tiles, givenName, houseName, GRASS, SHALLOW } from './world.js';
import { installLore } from './lore.js';
import { installTown } from './town.js';

export const DAY = 24, SEASON = 72, YEAR = 288, TICK = 0.05;
export const ADULT = 16, ELDER = 52, WALKS = 3, HELPS = 9;
export const FOODS = { bread: 1, meat: 1, fish: 0.8, berries: 0.5, grain: 0.45 };
const SKILLS = ['farm', 'wood', 'build', 'mine', 'craft', 'hunt', 'cook', 'heal', 'lore', 'herd', 'fish'];
const ROLE = { farm: 'Farmer', wood: 'Woodcutter', build: 'Builder', mine: 'Mason', craft: 'Crafter', hunt: 'Hunter', cook: 'Baker', heal: 'Healer', lore: 'Lorekeeper', herd: 'Shepherd', fish: 'Fisher', forage: 'Forager', guard: 'Watchman', haul: 'Carrier' };
const PARTS = ['arm', 'leg', 'hand', 'eye', 'chest', 'head', 'foot', 'shoulder'];

const pack = (S) => JSON.stringify(S, (k, v) => (ArrayBuffer.isView(v) ? { __t: v.constructor.name, d: Array.from(v) } : v));
const unpack = (text) => JSON.parse(text, (k, v) => (v && v.__t ? new globalThis[v.__t](v.d) : v));

export function createSim({ seed = 1, state = null, N = 120 } = {}) {
  const fresh = !state;
  let S;
  if (state) S = typeof state === 'string' ? unpack(state) : state;
  else {
    const g = generate(seed, N);
    S = { version: 1, seed, rng: (seed * 7919 + 13) | 0, t: 6, t0: 6, n: 0, N, next: 1, land: { kind: g.kind, fert: g.fert, wear: g.wear, occ: g.occ, burnt: g.burnt }, sites: g.sites.slice(0, 60),
      trees: [], nodes: [], animals: [], packs: [], people: [], dead: {}, bodies: [], villages: [], buildings: [], graves: [], fires: [], events: [], tales: [], places: [], rumours: [], hist: [],
      weather: { kind: 'clear', dry: 0, temp: 12, cold: 0 }, tension: 0, lastInc: 0, gods: 0 };
    for (const t of g.trees) S.trees.push({ id: S.next++, ...t });
    for (const n of g.nodes) S.nodes.push({ id: S.next++, ...n });
  }
  const T = tiles(S), L = S.land;
  if (!L.trail) { L.trail = new Uint8Array(4 * N * N); for (let i = 0; i < 4 * N * N; i++) L.trail[i] = L.wear[(((i / (2 * N)) | 0) >> 1) * N + ((i % (2 * N)) >> 1)]; }      // footprints, at twice the tile grid
  const byId = new Map(); for (const p of S.people) byId.set(p.id, p);
  const C = { S, T, inc: {}, FX: {}, dirty: new Set(), flash: [] };
  C.living = (id) => byId.get(id) || null;
  C.anyone = (id) => byId.get(id) || S.dead[id] || null;
  C.members = (v) => S.people.filter((p) => p.village === v.id);
  C.adults = (v) => S.people.filter((p) => p.village === v.id && p.age >= ADULT);
  Object.assign(C, installLore(C));
  const { emit, nm, calendar, village } = C;
  const hour = () => S.t % DAY, night = () => hour() >= 21 || hour() < 5.5;

  // --- making people --------------------------------------------------------------
  const GENES = ['str', 'wit', 'warm', 'nerve', 'dil', 'zest', 'honest', 'skin', 'hair', 'red', 'style', 'tall', 'bulk', 'eye'];
  const randomGenes = () => Object.fromEntries(GENES.map((k) => [k, rnd(S)]));
  const inherit = (a, b) => Object.fromEntries(GENES.map((k) => [k, clamp((chance(S, 0.5) ? a[k] : b[k]) * 0.6 + (a[k] + b[k]) * 0.2 + (rnd(S) - 0.5) * 0.16)]));
  const names = () => new Set(S.people.map((p) => p.name));
  function newPerson(o) {
    const age = o.age ?? 0;
    const p = { id: S.next++, name: o.name || givenName(S, names()), family: o.family || houseName(S), sex: o.sex || (chance(S, 0.5) ? 'f' : 'm'), born: S.t - age * SEASON, age,
      mother: o.mother || 0, father: o.father || 0, spouse: 0, kids: [], home: 0, village: o.village, joined: S.t, g: o.g || randomGenes(),
      skill: Object.fromEntries(SKILLS.map((k) => [k, age >= ADULT ? rnd(S) * 3 : 0])), need: { food: 0.8, rest: 0.8, warm: 0.8, social: 0.6, joy: 0.6 }, th: [], mood: 0.6, rel: {}, mem: [],
      x: o.x ?? 0, z: o.z ?? 0, heading: 0, clip: 'idle', moved: 0, path: null, pi: 0, task: null, carry: null, wounds: [], marks: [], sick: null, preg: null, coat: 0, renown: 0, epithet: '',
      why: [], say: '', work: {}, role: '', hungry: 0, last: '', lk: 0, inside: false, asleep: false, nt: 0 };
    if (age >= ADULT) { const a = pick(S, SKILLS), b = pick(S, SKILLS); p.skill[a] += 3; p.skill[b] += 2; }
    S.people.push(p); byId.set(p.id, p); return p;
  }
  C.newPerson = newPerson; C.randomGenes = randomGenes;

  // --- minds ----------------------------------------------------------------------
  function think(p, key, v, hours, ev = 0) { const t = p.th.find((x) => x[0] === key); if (t) { t[1] = v; t[2] = S.t + hours; if (ev) t[3] = ev; } else p.th.push([key, v, S.t + hours, ev]); }
  function like(a, b, delta) { const r = a.rel[b.id] || (a.rel[b.id] = { a: kin(a, b) ? 0.35 : 0 }); r.a = clamp(r.a + delta, -1, 1); return r; }
  const kin = (a, b) => a.mother && (a.mother === b.mother || a.mother === b.id || b.mother === a.id) || a.father && (a.father === b.father || a.father === b.id || b.father === a.id) || false;
  const closeKin = (a, b) => { if (kin(a, b)) return true; const ga = [a.mother, a.father].map(C.anyone).filter(Boolean).flatMap((x) => [x.mother, x.father]).filter(Boolean), gb = [b.mother, b.father].map(C.anyone).filter(Boolean).flatMap((x) => [x.mother, x.father]).filter(Boolean); return ga.some((x) => gb.includes(x)); };
  function moodOf(p) { let m = 0.56 + (p.need.joy - 0.5) * 0.2; for (const t of p.th) m += t[1]; const n = p.need; if (n.food < 0.25) m -= 0.15; if (n.rest < 0.2) m -= 0.07; if (n.warm < 0.25) m -= 0.12; if (n.social < 0.2) m -= 0.07; return clamp(m); }
  Object.assign(C, { think, like, kin, closeKin, moodOf });

  // --- moving ---------------------------------------------------------------------
  const speed = (p) => 22 * (p.age < ADULT ? 0.8 : p.age > ELDER ? 0.72 : 1) * (p.marks.includes('leg') || p.marks.includes('foot') ? 0.62 : 1) * (p.carry ? 0.88 : 1) * (p.sick ? 0.7 : 1);
  // Feet wear the ground exactly where they fall: per tile for route costs, and on a finer grid for the look of the paths.
  function tread(p, x, z) {
    if (!T.inside(x, z)) return; const i = T.idx(x, z); if (L.kind[i] !== GRASS) return;
    if (i !== p.lt) { p.lt = i; if (L.wear[i] < 252) L.wear[i] += 3; }
    const j = Math.floor(z * 2) * 2 * N + Math.floor(x * 2);
    if (j !== p.ls) { p.ls = j; const w = L.trail[j]; if (w < 249) { L.trail[j] = w + 6; if ((w >> 4) !== ((w + 6) >> 4)) C.dirty.add(i); } }
  }
  function move(p, dt) {
    const path = p.path; let i = T.idx(p.x, p.z), budget = speed(p) * dt * (L.kind[i] === SHALLOW ? 0.45 : 1 + 0.3 * L.wear[i] / 255);
    while (budget > 0 && p.pi < path.length) {
      const dx = path[p.pi] - p.x, dz = path[p.pi + 1] - p.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d > 1e-6) p.heading = Math.atan2(dx, dz);
      const x0 = p.x, z0 = p.z, m = Math.min(d, budget);
      if (d <= budget) { p.x = path[p.pi]; p.z = path[p.pi + 1]; p.pi += 2; budget -= d; p.moved += d; } else { p.x += dx / d * budget; p.z += dz / d * budget; p.moved += budget; budget = 0; }
      for (let k = 1, n = Math.ceil(m / 0.4); k <= n; k++) tread(p, x0 + (p.x - x0) * k / n, z0 + (p.z - z0) * k / n);
    }
    if (p.pi >= path.length) p.path = null;
  }

  // --- plans: a list of small steps, so a plan survives being saved ------------------
  //   ['go', x, z]  ['do', hours, clip]  ['sleep']  ['fx', name, ...args]
  function plan(p, k, steps, say = '') { p.task = { k, steps, i: 0, left: 0 }; p.say = say; p.inside = false; p.asleep = false; advance(p); }
  function advance(p) {
    for (;;) {
      const task = p.task; if (!task) return; const st = task.steps[task.i];
      if (!st) { p.task = null; p.clip = 'idle'; return; }
      if (st[0] === 'go') { p.path = T.path(p.x, p.z, st[1], st[2]); p.pi = 0; p.clip = 'walk'; task.i++; return; }
      if (st[0] === 'do') { task.left = st[1]; p.clip = st[2] || 'work'; return; }
      if (st[0] === 'sleep') { p.clip = 'sleep'; p.asleep = true; p.inside = !!st[1]; return; }
      const ok = C.FX[st[1]](p, ...st.slice(2));
      if (p.task !== task) return;
      if (ok === false) { p.task = null; p.clip = 'idle'; return; }
      task.i++;
    }
  }
  const drop = (p) => { p.task = null; p.path = null; p.clip = 'idle'; p.asleep = false; p.inside = false; };
  Object.assign(C, { plan, drop });

  function tickPerson(p, dt) {
    const n = p.need, child = p.age < ADULT;
    n.food -= dt / (child ? 44 : 36); if (n.food <= 0) { n.food = 0; p.hungry += dt; } else if (p.hungry > 0) p.hungry = Math.max(0, p.hungry - dt * 2);
    if (p.asleep) n.rest = Math.min(1, n.rest + dt / 8); else { n.rest = Math.max(0, n.rest - dt / 17); n.social = Math.max(0, n.social - dt / 45); }
    n.joy = Math.max(0, n.joy - dt / 130);
    const v = village(p.village), byFire = v && v.fuel > 0 && Math.abs(p.x - v.x) < 4.5 && Math.abs(p.z - v.z) < 4.5, temp = S.weather.temp;
    if (p.inside || byFire) n.warm = Math.min(1, n.warm + dt * 0.3); else if (temp < 12) n.warm = Math.max(0, n.warm - dt * (12 - temp) / 70 * (p.coat > 0 ? 0.4 : 1)); else n.warm = Math.min(1, n.warm + dt * 0.12);
    if (p.age < WALKS) { const m = C.living(p.mother) || C.living(p.guardian); if (m) { p.x = m.x; p.z = m.z; p.inside = true; } n.food = 0.8; n.warm = Math.max(n.warm, 0.6); return; }
    if (p.path) { move(p, dt); if (!p.path) advance(p); return; }
    const task = p.task;
    if (!task) return decide(p);
    const st = task.steps[task.i];
    if (!st) return advance(p);
    if (st[0] === 'do') { task.left -= dt; if (task.left <= 0) { task.i++; advance(p); } }
    else if (st[0] === 'sleep') { const h = hour(); if ((n.rest > 0.95 && h > 5 && h < 21) || (n.rest > 0.55 && h > 6 && h < 10) || (n.food < 0.08 && v && C.foodOf(v) > 1)) { p.asleep = false; p.inside = false; task.i++; advance(p); } }
    else advance(p);
  }

  // --- deciding -------------------------------------------------------------------
  const seat = (p, v, r = 1.9) => { const a = p.id * 2.399; return [v.x + 0.5 + Math.cos(a) * r, v.z + 0.5 + Math.sin(a) * r]; };
  const door = (b) => [b.x + b.w / 2, b.z + b.d + 0.45];
  const home = (p) => S.buildings.find((b) => b.id === p.home && b.prog >= 1);
  C.seat = seat; C.door = door; C.home = home;
  function decide(p) {
    const v = village(p.village); if (!v) return;
    const n = p.need, h = hour(), dark = night(), opts = [], add = (s, label, go) => { if (s > 0) opts.push({ s, label, go }); };
    const hm = home(p), bed = hm ? door(hm) : seat(p, v, 2.4);
    if (p.carry) add(2, 'put down what I am carrying', () => plan(p, 'haul', [['go', v.sx, v.sz], ['fx', 'give']], 'Carrying this back to the store.'));
    if (v.gather && S.t >= v.gather.at && S.t < v.gather.until && p.age >= WALKS) add(1.6, `join the ${v.gather.kind}`, () => plan(p, 'feast', [['go', ...seat(p, v, 2.2 + (p.id % 3) * 0.7)], ['do', Math.max(0.3, Math.min(1.5, v.gather.until - S.t)), 'cheer'], ['fx', 'feast']], v.gather.say));
    add((1 - n.rest) * 1.05 + (dark ? 0.6 : 0) + (p.sick ? 0.35 : 0) - (h > 7 && h < 19 && n.rest > 0.3 ? 0.5 : 0), 'sleep', () => plan(p, 'sleep', [['go', ...bed], ['sleep', hm ? 1 : 0]], hm ? 'Going home to sleep.' : 'No roof of my own. Sleeping by the fire.'));
    const food = C.foodOf(v);
    if (n.food < 0.62) {
      if (food >= 0.5) add((1 - n.food) * 1.5, 'eat', () => plan(p, 'eat', [['go', v.sx, v.sz], ['do', 0.2, 'idle'], ['fx', 'eat']], 'Hungry. Going to the store.'));
      else if (p.age >= HELPS) { const j = C.selfFeed(p, v); if (j) add((1 - n.food) * 1.6, 'find food: the store is empty', j); }
    }
    if (n.warm < 0.5) add((0.62 - n.warm) * 2.2, 'get warm', () => plan(p, 'warm', v.fuel > 0 ? [['go', ...seat(p, v, 1.7)], ['do', 1, 'sit']] : [['go', ...bed], ['sleep', hm ? 1 : 0]], 'Cold to the bone.'));
    if (p.age < HELPS) {
      const pal = best(S.people.filter((q) => q.village === p.village && q.id !== p.id && q.age >= WALKS && q.age < ADULT && !q.asleep), (q) => -dist(p.x, p.z, q.x, q.z));
      add(0.5 + (pal ? 0.1 : 0), 'play', () => { const [tx, tz] = pal && chance(S, 0.6) ? [pal.x + between(S, -1.5, 1.5), pal.z + between(S, -1.5, 1.5)] : [v.x + between(S, -7, 7), v.z + between(S, -7, 7)]; plan(p, 'play', [['go', tx, tz], ['do', between(S, 0.2, 0.6), chance(S, 0.4) ? 'cheer' : 'idle'], ['fx', 'play']], pal ? `Playing with ${pal.name}.` : 'Playing.'); });
    } else {
      const evening = h >= 17 && h < 22.5;
      add((1 - n.social) * 0.7 + (evening ? 0.35 : 0) - (h > 7 && h < 16 ? 0.25 : 0), 'sit with the others', () => plan(p, 'social', [['go', ...seat(p, v)], ['do', between(S, 0.5, 1.1), 'sit'], ['fx', 'mingle']], 'Going to sit by the fire with the others.'));
      const grief = p.th.find((t) => t[0] === 'grief'); if (grief && !dark && p.lastMourn !== calendar().day) { const gr = best(S.graves.filter((x) => x.v === p.village), (x) => (p.rel[x.who]?.a ?? 0) + (kin(p, C.anyone(x.who) || {}) ? 1 : 0)); if (gr) add(0.55, 'visit the grave', () => { p.lastMourn = calendar().day; plan(p, 'mourn', [['go', gr.x + 0.5, gr.z + 1.1], ['do', 0.7, 'idle'], ['fx', 'mourn', gr.who]], `Visiting ${C.anyone(gr.who)?.name ?? 'a'}'s grave.`); }); }
      if (!dark || h < 22) for (const job of v.jobs) {
        if (job.n <= 0 || (p.age < ADULT && !job.light) || (dark && !job.night)) continue;
        const sk = job.skill ? p.skill[job.skill] : 3, old = p.age > ELDER && !job.light ? 0.6 : 1;
        const s = job.prio * (0.5 + 0.06 * sk + 0.3 * p.g.dil + (p.last === job.k ? 0.14 : 0)) * old * (0.6 + 0.4 * p.mood) - dist(p.x, p.z, job.x, job.z) / 150 + rnd(S) * 0.06;
        add(s, job.label, () => { const steps = C.jobPlan(p, v, job); if (!steps) return false; job.n--; p.last = job.k; plan(p, job.k, steps, job.say || job.label); });
      }
    }
    add(0.12, 'wander', () => plan(p, 'idle', [['go', v.x + between(S, -6, 6), v.z + between(S, -6, 6)], ['do', between(S, 0.3, 0.8), 'idle']], 'Nothing pressing.'));
    opts.sort((a, b) => b.s - a.s || (a.label < b.label ? -1 : 1));
    p.why = opts.slice(0, 5).map((o) => [o.label, Math.round(o.s * 100) / 100]);
    for (const o of opts) { if (o.go() !== false && p.task) return; }
  }

  // --- everyday effects -----------------------------------------------------------
  const FX = C.FX;
  FX.eat = (p) => {
    const v = village(p.village), st = v.stock; let good = 0, any = 0;
    for (const f of ['meat', 'fish', 'berries', 'bread', 'grain']) while (p.need.food < 0.92 && st[f] >= 1) { st[f]--; p.need.food = Math.min(1, p.need.food + 0.5 * FOODS[f] + 0.05); any++; if (f === 'bread' || f === 'meat') good++; }
    if (!any) think(p, 'hungry', -0.12, 20, v.cond.famine); else if (good) think(p, 'meal', 0.04, 14); else think(p, 'meal', -0.03, 14);
    // Parents feed the little ones.
    for (const id of p.kids) { const k = C.living(id); if (k && k.age < HELPS && k.need.food < 0.6 && C.foodOf(v) >= 1) { for (const f of ['bread', 'fish', 'meat', 'berries', 'grain']) if (st[f] >= 1) { st[f]--; k.need.food = Math.min(1, k.need.food + 0.6); break; } } }
  };
  FX.give = (p) => { const v = village(p.village); if (p.carry) { v.stock[p.carry[0]] = (v.stock[p.carry[0]] || 0) + p.carry[1]; p.carry = null; } };
  FX.play = (p) => { p.need.joy = clamp(p.need.joy + 0.2); p.need.social = clamp(p.need.social + 0.2); };
  FX.mourn = (p, who) => { const t = p.th.find((x) => x[0] === 'grief'); if (t) t[1] *= 0.8; p.say = `Remembering ${C.anyone(who)?.name ?? 'the dead'}.`; };
  FX.feast = (p) => { const v = village(p.village); p.need.joy = clamp(p.need.joy + 0.4); p.need.social = clamp(p.need.social + 0.4); think(p, 'feast', 0.1, 4 * DAY, v.gather?.ev); FX.eat(p); };
  FX.mingle = (p) => {
    const v = village(p.village), near = S.people.filter((q) => q.id !== p.id && q.age >= HELPS && !q.asleep && Math.abs(q.x - p.x) < 5 && Math.abs(q.z - p.z) < 5);
    if (!near.length) { p.need.social = clamp(p.need.social + 0.05); return; }
    // An evening tale, if someone here can tell one.
    const h = hour();
    if (h >= 18 && v.toldDay !== calendar().day && near.length >= 2 && (p.age > ELDER || p.skill.lore > 4)) { const tale = C.tell(p, v, near); if (tale) { v.toldDay = calendar().day; p.clip = 'talk'; p.say = `Telling the tale: ${C.taleText(tale, tale.by[v.id])}`; C.flash.push({ p: p.id, icon: 'note' }); for (const q of near) q.need.social = clamp(q.need.social + 0.2); p.need.social = clamp(p.need.social + 0.3); return; } }
    const free = p.age >= ADULT && !p.spouse && !p.betrothed;
    const q = best(near, (x) => (p.rel[x.id]?.a ?? 0) + (x.id === p.spouse ? 0.5 : 0) + (free && x.age >= ADULT && !x.spouse && x.sex !== p.sex && !kin(p, x) && Math.abs(p.age - x.age) < 16 ? 0.9 : 0) + rnd(S) * 0.8);
    chat(p, q);
  };
  function chat(p, q) {
    p.need.social = clamp(p.need.social + 0.35); q.need.social = clamp(q.need.social + 0.25);
    const fit = 1 - (Math.abs(p.g.warm - q.g.warm) + Math.abs(p.g.zest - q.g.zest) + Math.abs(p.g.honest - q.g.honest)) / 1.6, delta = (fit - 0.32) * 0.26 + (rnd(S) - 0.38) * 0.16;
    const a = like(p, q, delta), b = like(q, p, delta * 0.9);
    p.say = delta > 0 ? `A good talk with ${q.name}.` : `Words with ${q.name}.`;
    C.flash.push({ p: p.id, icon: delta > 0.05 ? 'talk' : delta < -0.03 ? 'cross' : 'talk' });
    if (a.a < -0.55 && p.mood < 0.4 && chance(S, 0.3)) return C.brawl(p, q);
    // Courtship: unattached, grown, not kin, and fond of each other.
    if (p.age >= ADULT && q.age >= ADULT && !p.spouse && !q.spouse && !p.betrothed && !q.betrothed && p.sex !== q.sex && Math.abs(p.age - q.age) < 16 && !kin(p, q) && S.t - (p.widowed || -1e9) > SEASON * 3 && S.t - (q.widowed || -1e9) > SEASON * 3) {
      if (a.a > 0.25 && b.a > 0.25) { a.c = (a.c || 0) + 1; b.c = a.c; C.flash.push({ p: p.id, icon: 'heart' }); if (a.c >= 3 && a.a > 0.42 && b.a > 0.38) C.betroth(p, q); }
    }
  }
  C.chat = chat;

  // --- a day in a life: growing, healing, bearing, dying -----------------------------
  function role(p) { if (p.age < WALKS) return 'Infant'; if (p.age < ADULT) return 'Child'; const top = best(Object.keys(p.work), (k) => p.work[k]); return top && p.work[top] > 2 ? ROLE[top] || 'Villager' : p.age > ELDER ? 'Elder' : 'Villager'; }
  function wound(p, sev, cause, ev, part = pick(S, PARTS)) {
    p.wounds.push({ part, sev, ev }); if (sev > 0.55 && !p.marks.includes(part)) { p.marks.push(part); p.lk++; }
    think(p, 'hurt', -0.12, 5 * DAY, ev);
    if (sev > 0.92 && (part === 'head' || part === 'chest')) die(p, cause, ev);
    return part;
  }
  function die(p, cause, ev = 0, o = {}) {
    if (p.gone) return; p.gone = true; C.sweep = true;
    const v = village(p.village), text = o.text || `${nm(p)} died ${cause}, aged ${Math.floor(p.age)} seasons.`;
    const notable = p.renown >= 2 || o.tale || p.id === v?.head;
    const e = emit('death', text, { who: [p.id], v: p.village, x: p.x, z: p.z, because: [ev, ...(o.because || [])], w: p.age < WALKS ? 2 : 3, d: o.taboo ? { taboo: o.taboo } : undefined,
      place: o.place ?? (p.age >= HELPS ? `${p.name}'s Rest` : null), tale: notable || o.taboo ? { kind: 'death', tone: 'sorrow', hero: p.id, x: o.verb || `died ${cause}` } : null });
    S.dead[p.id] = { id: p.id, name: p.name, family: p.family, sex: p.sex, born: p.born, died: S.t, age: p.age, mother: p.mother, father: p.father, spouse: p.spouse, kids: p.kids, village: p.village, epithet: p.epithet, cause, g: p.g, renown: p.renown, role: p.role, dead: true, ev: e };
    if (p.age >= WALKS) S.bodies.push({ id: p.id, x: p.x, z: p.z, v: p.village, t: S.t });
    byId.delete(p.id);
    for (const q of S.people) {
      if (q.gone || q.id === p.id) continue;
      const near = q.spouse === p.id ? 1 : kin(q, p) ? 0.8 : (q.rel[p.id]?.a ?? 0);
      if (q.spouse === p.id) { q.spouse = 0; q.widowed = S.t; }
      if (q.betrothed === p.id) q.betrothed = 0;
      if (near > 0.3) think(q, 'grief', -0.32 * near, 10 * DAY * near, e);
      delete q.rel[p.id];
    }
    if (v) { v.pop = C.members(v).filter((q) => !q.gone).length; C.afterDeath(v, p, e); }
    return e;
  }
  Object.assign(C, { wound, die, role });

  function birth(m) {
    const v = village(m.village), f = C.anyone(m.preg.father), twins = chance(S, 0.04), born = [];
    for (let i = 0; i < (twins ? 2 : 1); i++) {
      const fam = f && f.epithet && !f.epithet.startsWith('the') ? f.epithet : (f ? f.family : m.family);
      const c = newPerson({ age: 0, mother: m.id, father: f ? f.id : 0, family: fam, village: m.village, g: f ? inherit(m.g, f.g) : inherit(m.g, randomGenes()), x: m.x, z: m.z });
      c.home = m.home; m.kids.push(c.id); const fl = f && C.living(f.id); if (fl) fl.kids.push(c.id); born.push(c);
    }
    m.preg = null; v.pop = C.members(v).length;
    const e = emit('birth', twins ? `${nm(m)} bore twins: ${born[0].name} and ${born[1].name}.` : `${born[0].name} ${born[0].family} was born to ${m.name}${f ? ` and ${f.name}` : ''}.`, { who: [m.id, ...(f ? [f.id] : []), ...born.map((c) => c.id)], v: m.village, w: 2 });
    for (const q of [m, f && C.living(f.id)]) if (q) think(q, 'child', 0.22, 12 * DAY, e);
    if (v.customs.some((c) => c.k === 'plant')) v.plantDue = (v.plantDue || 0) + born.length;
  }
  function dailyPerson(p) {
    const v = village(p.village), was = p.age; p.age = (S.t - p.born) / SEASON;
    if (was < ADULT && p.age >= ADULT) { p.lk++; emit('age', `${p.name} ${p.family} came of age.`, { who: [p.id], v: p.village }); }
    if ((was < WALKS && p.age >= WALKS) || (was < HELPS && p.age >= HELPS) || (was < ELDER && p.age >= ELDER)) p.lk++;
    p.th = p.th.filter((t) => t[2] > S.t); p.mood = moodOf(p);
    const r = role(p); if (r !== p.role) { p.role = r; p.lk++; }
    for (const k in p.work) p.work[k] *= 0.93;
    if (p.coat > 0) { p.coat -= 0.012; if (p.coat <= 0) { p.coat = 0; p.lk++; } }
    // wounds and sickness
    const healer = v && C.adults(v).some((q) => q.skill.heal > 4), well = v && v.has.well;
    for (const w of p.wounds) { w.sev -= healer ? 0.11 : 0.07; if (w.sev > 0.5 && !p.sick && chance(S, 0.06)) p.sick = { sev: 0.3, ev: w.ev, d: 0 }; }
    p.wounds = p.wounds.filter((w) => w.sev > 0);
    if (p.sick) {
      const s = p.sick; s.d++; s.sev += s.d < 4 ? 0.14 - (healer ? 0.05 : 0) - (p.need.food > 0.5 ? 0.03 : -0.04) - (s.tended ? 0.1 : 0) : -0.2; s.tended = false;
      if (s.sev <= 0) { p.sick = null; think(p, 'recovered', 0.1, 4 * DAY); }
      else if (s.sev > 0.75 && chance(S, (p.age < HELPS || p.age > ELDER ? 0.4 : 0.14))) return die(p, 'of the fever', s.ev);
      else for (const q of S.people) if (!q.sick && q.home && q.home === p.home && chance(S, well ? 0.07 : 0.16)) { q.sick = { sev: 0.25, ev: s.ev, d: 0 }; }
    }
    if (p.hungry > 60) return die(p, 'of hunger', v?.cond.famine);
    if (p.need.warm < 0.05 && chance(S, 0.2)) { if (chance(S, 0.3) || p.age > ELDER) return die(p, 'of the cold', v?.cond.cold); wound(p, 0.5, 'of the cold', v?.cond.cold, pick(S, ['hand', 'foot'])); }
    if (p.age > 58 && chance(S, (p.age - 58) * 0.006 + 0.004)) return die(p, 'of old age', 0, { text: `${nm(p)} died in ${p.sex === 'f' ? 'her' : 'his'} sleep, full of seasons (${Math.floor(p.age)}).`, place: null });
    // new life
    if (p.preg && S.t >= p.preg.due) birth(p);
    const sp = p.spouse && C.living(p.spouse);
    if (p.sex === 'f' && sp && !p.preg && p.age >= 17 && p.age < 44 && sp.village === p.village && p.mood > 0.4 && v && C.foodDays(v) > 3 && p.kids.filter((id) => C.living(id) && C.living(id).age < HELPS).length < 3 && S.people.length < 150 && chance(S, 0.085 * (v.pop > 30 ? 0.6 : 1))) {
      p.preg = { father: sp.id, due: S.t + 5 * DAY }; think(p, 'expecting', 0.1, 5 * DAY);
    }
    // breaking points and bright days
    if (p.age >= ADULT && p.mood < 0.24 && chance(S, 0.25)) C.breakdown(p, v);
    else if (p.age >= ADULT && p.mood > 0.86 && chance(S, 0.08)) C.inspired(p, v);
  }

  // Each hour: notice danger, hunger, exhaustion, nightfall.
  function hourlyPerson(p) {
    if (p.age < WALKS || p.gone) return;
    const v = village(p.village), k = p.task?.k, urgent = k === 'eat' || k === 'sleep' || k === 'flee' || k === 'fight' || k === 'feast' || k === 'settle' || k === 'bury' || k === 'douse';
    const wolf = best(S.animals.filter((a) => a.type === 'wolf' && a.raid && Math.abs(a.x - p.x) < 9 && Math.abs(a.z - p.z) < 9), (a) => -dist(a.x, a.z, p.x, p.z));
    if (wolf && k !== 'fight' && k !== 'flee') {
      if (p.age >= ADULT && p.age < ELDER + 6 && p.g.nerve > 0.42 && !p.wounds.some((w) => w.sev > 0.4)) return plan(p, 'fight', [['go', wolf.x, wolf.z], ['fx', 'fight', wolf.id]], 'A wolf. Somebody has to face it.');
      const hm = home(p); return plan(p, 'flee', [['go', ...(hm ? door(hm) : seat(p, v, 1.5))], ['sleep', hm ? 1 : 0]], 'Wolves! Running for shelter.');
    }
    if (!k || urgent) return;
    if (v && S.t >= (v.gather?.at ?? 1e12) && S.t < v.gather.until) return drop(p);
    if ((p.need.food < 0.12 && C.foodOf(v) >= 1) || p.need.rest < 0.07 || p.need.warm < 0.12) return drop(p);
    if (night() && hour() > 22.5 && k !== 'social' && k !== 'guard' && k !== 'stoke' && k !== 'heal' && k !== 'trade' && k !== 'steal' && k !== 'warm' && !p.carry) drop(p);
  }

  installTown(C);

  // --- time -----------------------------------------------------------------------
  function tick(dt) {
    const h0 = Math.floor(S.t); S.n++; S.t = S.t0 + S.n * TICK; const h1 = Math.floor(S.t);
    const people = S.people;
    for (let i = 0; i < people.length; i++) { const p = people[i]; if (!p.gone) tickPerson(p, dt); }
    C.tickAnimals(dt);
    if (h1 !== h0) {
      C.hourly(h1);
      for (let i = 0; i < people.length; i++) hourlyPerson(people[i]);
      if (h1 % DAY === 5) { for (const p of people.slice()) if (!p.gone) dailyPerson(p); C.daily(); }
    }
    if (C.sweep) { C.sweep = false; S.people = S.people.filter((p) => !p.gone); }
  }
  // Time moves in fixed ticks, so the same world always unfolds the same way however it is stepped.
  let owed = 0;
  function step(hours) { owed += hours; while (owed >= TICK - 1e-9) { tick(TICK); owed -= TICK; } }

  if (fresh) C.begin();
  const summary = () => ({ t: S.t, pop: S.people.length, villages: S.villages.filter((v) => v.pop > 0).map((v) => ({ id: v.id, name: v.name, pop: v.pop })), dead: Object.keys(S.dead).length, events: S.events.length, tales: S.tales.length });
  return {
    S, C, step, summary, calendar, nm, moodOf, home,
    get dirty() { return C.dirty; }, get flash() { return C.flash; },
    get alpha() { return Math.min(1, Math.max(0, owed / TICK)); },      // how far the view is between two ticks
    save: () => pack(S),
    fork: () => createSim({ state: structuredClone(S) }),
    person: C.anyone, village, why: C.why, taleText: C.taleText, placeAt: C.placeAt,
    god: (kind, x, z) => C.god(kind, x, z),
    foodDays: (v) => C.foodDays(v),
  };
}
