// The helpers a forced scene is written with (see test/scenes.mjs for how to write one). Everything here works on the
// sim's own state and through its own functions (C.plan, C.seat, C.atDoor, C.fireOut, C.rainCame, C.god, C.moveIn, ...);
// where a field has to be written by hand (a need, the weather, the store, a clock-free position), the sim is then let
// settle its lines as it does after any event (settle()). Nothing here draws a random number of its own or reads a clock:
// the same scene runs the same way every time. Nothing here changes sim.js.
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import crypto from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DIR = path.resolve(process.env.SAGA_DIR || path.join(HERE, '../../demo/saga'));   // (test/scenes.mjs --dir sets SAGA_DIR)
const url = (f) => pathToFileURL(path.join(DIR, f)).href;
const SIM = await import(url('sim.js'));
const { hourTemp } = await import(url('clock.js'));
const { chance, SHALLOW } = await import(url('world.js'));
export const { createSim, MS, WALKS, HELPS, ADULT, ELDER } = SIM;
// (the kinds of sickness and their rates, as the sim at DIR has them: for a scene that works a dose out)
const SICKM = fs.existsSync(path.join(DIR, 'sick.js')) ? await import(url('sick.js')) : null;
export const ILL = SICKM ? SICKM.ILL : null;
// (and the weights of the settings, the outdoor share and the reach out of doors: for a scene that works out a dose by the hour)
export const SICK = SICKM && SICKM.W ? { W: SICKM.W, OUT: SICKM.OUT, R: SICKM.R } : null;
const H = await import(pathToFileURL(path.join(HERE, '../honest.mjs')).href);
export const { watch, hardBreaks, RULES, SIMHASH } = H;
// (the build of the sim at DIR, as its own imports name it: "?b=21")
export const BUILD = (() => { try { const m = fs.readFileSync(path.join(DIR, 'sim.js'), 'utf8').match(/\?b=(\d+)/); return m ? +m[1] : null; } catch { return null; } })();

// ---- fixtures: the world each scene is staged in ----------------------------------------------------------------------------
// Every scene starts from a fixture: the world saved at the moment its staging begins (test/scenes/fixtures/<key>.save.gz,
// a sim save gzipped), so the only time lived under the sim being tested is the scene's own staging and minutes. A fixture
// is made from its recipe, once, by `node test/scenes.mjs --refix[=names]`, and committed; a run only reads it. Its key
// is the scene's base and the hour it is staged at (its `at`): seed7 (a fresh world of seed 7, day 0, 06:00), seed7@23
// (that world lived on to 23:00), s1_w912@21.75 (the lived world s1_w912 lived on from its 06:00 to 21:45). Scenes
// staged at the same point share one. It is loaded through the sim's own load path (createSim({ state })), which takes
// the saves of older builds: a fixture written by this build loads in the next, so a sim change moves only the scene's
// own minutes. A fixture is remade only when a scene's staging point must move (a new `at`, a new base), or when the sim
// can no longer load it; remaking one lives its hours under the sim then, which is a deliberate act (--refix), never a
// side effect of a run.
export const FIXTURES = path.join(HERE, 'fixtures');
// The lived worlds a fixture can start from, each kept as fixtures/<name>.save.gz (so that --refix can make a new staging
// point in the same world, with the same people, whatever the sim has become), with the recipe that made it and the build
// that lived it: the same recipe with that build's sim makes the same save, byte for byte (sha1 of the save text).
// `node test/scenes.mjs --rebase=<name>` lives it again from the recipe with the sim at --dir and says whether it is that
// world; with another build's sim it is another world (other people, other homes, other tales: the scenes that name them
// would need rewriting), and it is written over the kept one only with --force.
export const BASES = {
  s1_w912: {
    seed: 1, days: 912, about: 'seed 1 in its third summer: two villages (Emberwick 1367, Foxholt 2341), roofs, children; day 912, 06:00',
    recipe: 'a fresh world of seed 1 lived 912 days unwatched, 30 days a step (as test/honest.mjs warmWorld lives it)',
    build: 'build 21 (bd86ca0), sim hash 17690ac7ba', sha1: '5e930ca30e9b387d8d99afbc3cb0a369bcfac27f',
  },
};
const KEY = /^(?:(g2)?seed(\d+)(?:d(\d+))?|([a-z]\w*))(?:@(\d+(?:\.\d+)?))?$/;      // (g2seed7d120: seed 7 on the second land, lived 120 days unwatched)
export const fixtureKey = (sc) => `${typeof sc.base === 'number' ? `seed${sc.base}` : sc.base}${sc.at != null ? `@${sc.at}` : ''}`;
export const fixtureFile = (key) => path.join(FIXTURES, `${key}.save.gz`);
const readSave = (f) => zlib.gunzipSync(fs.readFileSync(f)).toString('utf8');
export const sha1 = (text) => crypto.createHash('sha1').update(text).digest('hex');
// A scene's world: its fixture, loaded (or a .save / .save.gz file named as its base: a world tried by hand)
export function world(sc) {
  if (typeof sc.base === 'string' && /\.save(\.gz)?$/.test(sc.base)) { const f = path.resolve(sc.base); return createSim({ state: f.endsWith('.gz') ? readSave(f) : fs.readFileSync(f, 'utf8') }); }
  const key = fixtureKey(sc), f = fixtureFile(key);
  if (!fs.existsSync(f)) throw new Error(`no fixture ${key} (test/scenes/fixtures/${key}.save.gz): make it with node test/scenes.mjs --refix=${sc.name}`);
  return createSim({ state: readSave(f) });
}
// Make a fixture from its recipe (the save text): a fresh world of the seed, or the kept lived world, lived on unwatched
// to the hour (the next one after the world's own time: a fresh world is at 06:00 of day 0, so seed7@4.6 is day 1, 04:36),
// three minutes a step, as a scene that lived there with api.clock did.
export function makeFixture(key) {
  const m = key.match(KEY); if (!m) throw new Error(`not a fixture key: ${key}`);
  let w;
  if (m[2]) { w = createSim(m[1] ? { seed: +m[2], gen: 2 } : { seed: +m[2] }); if (m[3]) for (let d = 0; d < +m[3]; d++) w.stepMs(MS * 24); }
  else { const f = fixtureFile(m[4]); if (!BASES[m[4]] || !fs.existsSync(f)) throw new Error(`no kept world ${m[4]} to make ${key} from (fixtures/${m[4]}.save.gz; see BASES and --rebase)`); w = createSim({ state: readSave(f) }); }
  const from = w.S.t;
  if (m[5] != null) liveTo(w, +m[5]);
  return { text: w.save(), lived: w.S.t - from };
}
function liveTo(w, h) {
  const S = w.S; let dh = h - S.t % 24; if (dh < 0) dh += 24;
  if (dh > 1 / 3600) { const end = S.ms + Math.round(dh * MS); while (S.ms < end) w.stepMs(Math.min(end, S.ms + 180000) - S.ms); }
}
// a kept lived world made again from its recipe (the save text)
export function makeBase(name) {
  const b = BASES[name]; if (!b) throw new Error(`no kept world called ${name} (there are: ${Object.keys(BASES).join(', ')})`);
  const w = createSim({ seed: b.seed });
  for (let d = 0; d < b.days; d += 30) w.stepMs(Math.min(30, b.days - d) * 24 * MS);
  return w.save();
}
// (written whole or not at all; gzip's own header carries no time, so the same save makes the same file)
export function writeFixture(key, text) {
  fs.mkdirSync(FIXTURES, { recursive: true });
  const f = fixtureFile(key), tmp = `${f}.${process.pid}`; fs.writeFileSync(tmp, zlib.gzipSync(text, { level: 9 })); fs.renameSync(tmp, f);
  return fs.statSync(f).size;
}

// The helpers for one world. chk: the honesty checker watching it (watch(w)), or null (a world tried on the side, see luck).
export function makeApi(w, chk = null, { look = 1 / 6 } = {}) {
  const S = w.S, C = w.C, LOOK = Math.round(look * 60000);
  const acts = [], watchers = [], results = [];
  const log = new Map(), lineLog = new Map(), logged = new WeakSet();
  let begin = S.ms, mark = null, staged = false;
  const api = { w, S, C, MS, WALKS, HELPS, ADULT, ELDER, SHALLOW, ILL, SICK, results, my: {} };      // (my: a scene's own things, kept from setup for check)

  // ---- where and when ---------------------------------------------------------------------------------------------------
  const at2 = (o) => { const q = w.pos(o, [0, 0, -1]); return [q[0], q[1]]; };
  api.pos = at2;
  api.dist = (a, b) => { const p = Array.isArray(a) ? a : at2(a), q = Array.isArray(b) ? b : at2(b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  api.now = () => { const c = w.sun(); return { t: S.t, day: Math.floor(S.t / 24), h: c.h, doy: c.doy, dark: c.dark, up: c.up, down: c.down }; };
  api.minute = () => (S.ms - begin) / 60000;                              // minutes since the scene began (see begin)
  // the end of staging (the runner calls it once setup is done): the scene's minutes are counted from here, and so are the
  // HARD breaks that fail it (breaks()); what the checker found while the scene was being staged (people set down where
  // they were not, the hour moved on) is kept apart (breaks({ staging: true })), shown but not failed on
  api.begin = () => { begin = S.ms; observe(); mark = counts(); staged = true; return begin; };
  // (the checker keeps a rule's first six examples, and no line twice: those found while staging are set aside here, so
  // that a break after begin still comes with its own examples)
  const counts = () => (chk ? Object.fromEntries(Object.entries(chk.run.rules).map(([k, r]) => [k, { n: r.bad + r.badEvents, ex: r.ex.splice(0) }])) : null);
  api.clockText = (t = S.t) => `${String(Math.floor(t % 24)).padStart(2, '0')}:${String(Math.floor((t % 1) * 60)).padStart(2, '0')}`;

  // ---- people -------------------------------------------------------------------------------------------------------------
  const alive = (q) => !!q && !q.gone;
  api.people = (f = () => true) => S.people.filter((q) => alive(q) && f(q));
  api.person = (k) => (typeof k === 'number' ? C.living(k) : S.people.find((q) => alive(q) && q.name === k)) || null;
  const ROLE = {
    any: (q) => q.age >= WALKS, adult: (q) => q.age >= ADULT && q.age < ELDER, elder: (q) => q.age >= ELDER, grown: (q) => q.age >= ADULT,
    child: (q) => q.age >= WALKS && q.age < HELPS, toddler: (q) => q.age >= WALKS && q.age < 5, youth: (q) => q.age >= HELPS && q.age < ADULT, baby: (q) => q.age < WALKS,
    healer: (q) => q.age >= ADULT,
  };
  // find('adult', { village, awake: true, out: true, not: [p, ...], f: q => ... }): sorted by id (a healer: best at healing first)
  api.find = (role, o = {}) => {
    const r = ROLE[role]; if (!r) throw new Error(`no such role: ${role}`);
    const vid = o.village == null ? null : typeof o.village === 'object' ? o.village.id : o.village, not = new Set(o.not || []);
    const list = api.people((q) => r(q) && (vid == null || q.village === vid) && !not.has(q) && (!o.awake || !q.asleep) && (!o.out || (!q.in && !q.io)) && (!o.home || !!C.home(q)) && (!o.f || o.f(q)));
    return role === 'healer' ? list.sort((a, b) => b.skill.heal - a.skill.heal || a.id - b.id) : list.sort((a, b) => a.id - b.id);
  };
  api.one = (role, o = {}) => { const q = api.find(role, o)[0]; if (!q) throw new Error(`no ${role} to be found${o.village != null ? ' in that village' : ''}`); return q; };
  api.household = (p) => C.household(p).sort((a, b) => a.id - b.id);
  // the two who like each other best (by the lesser of the two likings), adults of one village unless said otherwise
  api.friends = (o = {}) => {
    const list = api.find(o.role || 'grown', o); let top = null, ta = -9;
    for (const a of list) for (const b of list) { if (a.id >= b.id) continue; const m = Math.min(a.rel[b.id]?.a ?? 0, b.rel[a.id]?.a ?? 0); if (m > ta) { ta = m; top = [a, b]; } }
    if (!top) throw new Error('no two friends to be found'); return top;
  };
  // how one feels about another, set as the sim's own like() moves it
  api.like = (a, b, to) => { const now = a.rel[b.id]?.a ?? 0; C.like(a, b, to - now); };
  api.village = (k) => (k == null ? S.villages.find((v) => v.pop > 0) : typeof k === 'object' ? S.villages.find((v) => v.id === (k.village ?? k.id)) : S.villages.find((v) => v.id === k)) || null;
  api.villages = () => S.villages.filter((v) => v.pop > 0);
  api.hearth = (v) => [v.x + 0.5, v.z + 0.5];
  // the land's kind at a cell, and whether it is water (deep or the shallows) or open ground nothing stands on
  api.water = (x, z) => S.land.kind[z * S.N + x] <= SHALLOW;
  api.open = (x, z) => !api.water(x, z) && !S.buildings.some((b) => x >= b.x - 1 && x < b.x + (b.w || 1) + 1 && z >= b.z - 1 && z < b.z + (b.d || 1) + 1) && !S.graves.some((g) => g.x === x && g.z === z);
  api.home = (p) => C.home(p);
  api.door = (b) => C.door(b);
  api.near = (p, r, f = () => true) => api.people((q) => q !== p && q.age >= WALKS && api.dist(p, q) < r && f(q));
  api.seated = (v) => C.seatedAt(v).sort((a, b) => a.id - b.id);         // seated at the fire, as the fire's own lines count them

  // ---- the world lives on -------------------------------------------------------------------------------------------------
  // (an empty moment at this instant: the sim works its lines out again as it does at the end of any moment in which
  // something happened, see stepMs. Made with the fire clock when nothing burns: C.burn finds nothing to do)
  api.settle = () => {
    if (!S.fireAt && !S.fires.length && (!S.blaze || S.blaze.done)) { C.fireAt(S.ms); w.stepMs(0); }
    else w.stepMs(1000);
  };
  function observe() {
    for (const q of S.people) {
      if (q.gone) continue;
      let l = log.get(q.id); if (!l) log.set(q.id, (l = []));
      for (const e of q.mind) if (!logged.has(e)) { logged.add(e); l.push({ ms: e[0], text: e[1] }); }
      let s = lineLog.get(q.id); if (!s) lineLog.set(q.id, (s = []));
      if (!s.length || s[s.length - 1].say !== (q.say || '')) s.push({ ms: S.ms, say: q.say || '' });
    }
  }
  // live on so many minutes: a look at everyone every ten seconds (the checker's look, then each(fn) watchers), and
  // whatever at() set for the moment it is due (ten seconds: a line held for a moment, a bowl lifted, is seen)
  api.step = (min) => {
    const end = S.ms + Math.round(min * 60000);
    while (S.ms < end) {
      const next = Math.min(end, S.ms + LOOK);
      acts.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
      while (acts.length && acts[0][0] <= next) { const [t, fn] = acts.shift(); if (t > S.ms) w.stepMs(t - S.ms); fn(api); }
      w.stepMs(next - S.ms); observe();
      if (chk) chk.look();
      for (const f of watchers) f(api);
    }
  };
  // live on until fn() is so (a look at a time), at most max minutes: the minutes it took, or -1
  api.until = (fn, max = 60) => { const t0 = S.ms; while (!fn(api)) { if (S.ms - t0 >= max * 60000) return -1; api.step(Math.min(look, max - (S.ms - t0) / 60000)); } return (S.ms - t0) / 60000; };
  let seq = 0;
  api.at = (min, fn) => { acts.push([S.ms + Math.round(min * 60000), fn, seq++]); };
  // a look now, as at the ten-second looks (for a line that matters and may be gone before the next one)
  api.look = () => { observe(); if (chk) chk.look(); };
  api.each = (fn) => { watchers.push(fn); };
  // live on, unlooked at (the checker's hooks on what is thought and weighed stay on), to the next hh:mm (an hour of day as a
  // number: 19.5 is half past seven), and first to that day of the year when one is given. Hours lived here are lived under
  // the sim being tested, before anything is staged: an hour to stage at is the scene's `at` (its fixture), not a clock() in
  // setup, which refuses to live more than an hour before the scene begins (o.most: days it may live to reach o.doy, after)
  api.clock = (h, o = {}) => {
    const cur = S.t % 24; let dh = h - cur; if (dh < 0) dh += 24;
    const days = o.doy == null ? 0 : ((o.doy - w.sun().doy) % 365 + 365) % 365;
    if (!staged && (days || dh > 1)) throw new Error(`clock(${h}${o.doy != null ? `, day ${o.doy}` : ''}) in setup would live ${days ? `${days} days and ` : ''}${dh.toFixed(1)} h before the scene is staged: give the scene at: ${h} (its fixture is made there, see test/scenes.mjs --refix)`);
    if (days > (o.most ?? 40)) throw new Error(`clock: day ${o.doy} is ${days} days off: start from a world of that season`);
    if (days) { lived(Math.round((days * 24 - cur + 0.01) * MS)); dh = h - S.t % 24; if (dh < 0) dh += 24; }
    if (dh > 1 / 3600) lived(Math.round(dh * MS));
    return api.now();
  };
  // (lived through with the checker's look every three minutes, as a lived run of it is, so that what it reads when the look
  // comes round, a talk's end, a guest's arrival, is read in time; nothing that at() or each() would do is done)
  function lived(ms) {
    const end = S.ms + ms;
    while (S.ms < end) { w.stepMs(Math.min(end, S.ms + 180000) - S.ms); observe(); if (chk) chk.look(); }
  }

  // ---- placing people -----------------------------------------------------------------------------------------------------
  // (stopped where they are, out of any doorway, awake: their needs brought up to date first, as the sim does on any change)
  function stand(p) { C.settle(p); C.halt(p); if (p.io) { p.in = p.io[1] > 0 ? p.io[0] : 0; p.io = null; } p.asleep = false; }
  function put(p, x, z) { stand(p); p.in = 0; p.x = x; p.z = z; }
  const fireSteps = (v, s, secs, act = 'sit', kind = 'fire') => [['go', ...s], ['face', v.x + 0.5, v.z + 0.5], ['fx', 'company', kind], ['do', secs, act]];
  // where: [x, z] (standing there), 'fire' (a seat by the fire, as one who sat down there a while: "Sitting by the fire ..."),
  // 'door' (a place at their own door, or o.at's door; o.caller: a caller's place), 'doorway' (stepping out of their door
  // this instant), 'indoors' (sitting in at home), 'asleep' (asleep at home, or by the fire with no roof; o.out: out of
  // doors though they have a roof, by the fire (true) or at [x, z]).
  // place() sets them there now; send() has them walk there from where they are. o.secs: how long they stay (default
  // half an hour), o.say: the line they set out with.
  function plant(p, where, o, walk) {
    const v = api.village(p), secs = o.secs ?? 1800;
    if (Array.isArray(where)) { if (walk) C.plan(p, o.k || 'idle', [['go', where[0], where[1]], ['do', secs, o.act || 'idle']], o.say ?? ''); else { put(p, where[0], where[1]); C.plan(p, o.k || 'idle', [['do', secs, o.act || 'idle']], o.say ?? ''); } }
    else if (where === 'fire') { stand(p); const s = C.seat(p, v, o.r ?? 2.3); if (!walk) { p.in = 0; p.x = s[0]; p.z = s[1]; } C.plan(p, 'idle', fireSteps(v, s, secs, o.act || 'sit', o.kind || 'fire'), o.say ?? (walk ? `Going to sit ${v.fuel > 0 ? 'by the fire' : 'at the hearth'} a while.` : '')); }
    else if (where === 'door') {
      const hm = o.at || C.home(p); if (!hm) throw new Error(`${p.name} has no home`); stand(p);
      const d = C.atDoor(p, hm, !!o.caller, o.caller || o.anyDoor ? null : v); if (!d) throw new Error(`no free place at ${p.name}'s door`);
      if (!walk) { p.in = 0; p.x = d[0]; p.z = d[1]; }
      C.plan(p, 'idle', [['go', d[0], d[1]], ['face', hm.x + hm.w / 2, hm.z + hm.d + 3], ['fx', 'company', 'door'], ['do', secs, o.act || 'sit']], o.say ?? (walk ? 'Going to sit at my own door a while.' : ''));
    }
    else if (where === 'indoors' || where === 'asleep' || where === 'doorway') {
      const hm = o.at || C.home(p);
      if (where === 'asleep' && (!hm || o.out)) { stand(p); const s = Array.isArray(o.out) ? o.out : C.seat(p, v, 2.4); if (!walk) { p.in = 0; p.x = s[0]; p.z = s[1]; } C.plan(p, 'sleep', [['go', ...s], ['sleep']], hm ? '' : v.fuel > 0 ? 'No roof of my own. Sleeping by the fire.' : 'No roof of my own. Sleeping by the cold hearth.'); }
      else {
        if (!hm) throw new Error(`${p.name} has no home`);
        const inside = where === 'asleep' ? [['sleep']] : where === 'doorway' ? [['out'], ['do', secs, o.act || 'idle']] : [['fx', 'company', o.kind || 'dry'], ['do', secs, o.act || 'sit']];
        if (walk) C.plan(p, where === 'asleep' ? 'sleep' : 'idle', [['go', ...C.door(hm)], ['in', hm.id], ...inside], o.say ?? '');
        else { stand(p); p.in = hm.id; p.x = hm.x + hm.w / 2; p.z = hm.z + hm.d / 2; C.plan(p, where === 'asleep' ? 'sleep' : 'idle', inside, o.say ?? '', true); }
      }
    }
    else throw new Error(`place: no such place ${where}`);
    if (v) C.stirFire(v); api.settle(); return p;
  }
  api.place = (p, where, o = {}) => plant(p, where, o, false);
  api.send = (p, where, o = {}) => plant(p, where, o, true);
  // a plan of the sim's own steps set going (as a tale begun or a lesson sets one going): C.plan
  api.plan = (p, k, steps, say = '', stay = false) => { C.plan(p, k, steps, say, stay); api.settle(); return p; };
  // think again now (C.drop: what the sim does when what they were at is over or cannot go on): their weighed list
  api.decide = (p) => { C.drop(p); api.settle(); return p.why; };
  // their next choice made the named one (a label, a label's start, or a RegExp) when the sim lets it be: their own decide(),
  // with the dice (the sim's seeded S.rng) let fall each of up to `tries` ways on a copy of the world, and the first way
  // that makes it their choice then used here. True if it was chosen; false (nothing changed) if no way made it: make the
  // situation that makes it the sensible choice (needs, the hour, the weather, who is where) and try again.
  api.choose = (p, label, o = {}) => {
    const ok = (q) => { const l = q.why && q.why[0] && q.why[0][0]; return !!l && (label instanceof RegExp ? label.test(l) : l === label || l.startsWith(label)); };
    const k = api.luck((a) => a.C.drop(a.C.living(p.id)), (a) => ok(a.C.living(p.id)), o.tries ?? 48);
    if (k < 0) return false;
    api.settle(); return ok(p);
  };
  // a job of their village set going for them as their choice of it sets it going (decide: C.jobPlan, the line it says),
  // for when other work would always come first (a fresh village ringing its fire, say). label: the job's, or its start.
  api.job = (p, label) => {
    const v = api.village(p); C.postJobs(v);
    const job = v.jobs.find((j) => j.label === label || j.label.startsWith(label)); if (!job) return false;
    const steps = C.jobPlan(p, v, job); if (!steps) return false;
    const seen = C.look(p, v), w = C.whyFor(p, v, job.k === 'stoke' ? (v.fuel > 0 ? 'the fire is burning low' : 'the fire is out') : job.why, p.seen || seen) || '';
    p.last = job.k; C.plan(p, job.k, steps, job.say || `${job.label.charAt(0).toUpperCase()}${job.label.slice(1)}${w ? `: ${w}` : ''}.`);
    if (p.task && !p.failed) p.task.j = job.key ?? job.id ?? 0;
    api.settle(); return !!p.task && p.task.k === job.k;
  };
  // the dice: fn(a) run on a copy of the world (a: these helpers for the copy, with no checker; people found there by id;
  // nothing that at() or each() would do happens on the copy, so keep them out of the stretch fn lives through) with S.rng
  // let fall each of up to `tries` ways until ok(a); that way is then used for fn on this world. Returns the
  // number of the way (0: as the dice already lay), or -1 (none: nothing here was changed). Only the sim's own seeded dice
  // are moved, so the world stays the world: it is as if things had fallen out that way.
  const mix = (r, k) => (k ? (r ^ Math.imul(k, 0x9E3779B1)) + k | 0 : r);
  api.luck = (fn, ok, tries = 200) => {
    const r0 = S.rng;
    for (let k = 0; k < tries; k++) {
      const f = w.fork(), a = makeApi(f, null); f.S.rng = mix(r0, k); fn(a);
      if (ok(a)) { S.rng = mix(r0, k); fn(api); return k; }
    }
    return -1;
  };
  api.lived = (min) => lived(Math.round(min * 60000));             // (as clock lives: see lived)
  // a copy of the world as it is now (the sim's own fork) with these helpers for it and no checker: for a claim about
  // chance, made over copies (people found there by id; nothing that at() or each() would do happens on the copy).
  // o.look: minutes between its step()'s looks (default an hour: a copy is for living days, not reading lines)
  api.copy = (o = {}) => makeApi(w.fork(), null, { look: o.look ?? 60 });
  // live on so many minutes unwatched, an hour a step, as a world lives between looks (no look, nothing at() set)
  api.unwatched = (min) => { const end = S.ms + Math.round(min * 60000); while (S.ms < end) w.stepMs(Math.min(end, S.ms + MS) - S.ms); };

  // ---- needs, the hour's weather, the store, the fire -----------------------------------------------------------------------
  // a person's needs (0..1: food, thirst, warm, rest, social, joy), set once they are brought up to date as the sim does;
  // tales: how full of tales they are (legends.js fill: about one a tale heard, halving every two days; 0: none lately).
  // needs(v, { tales }) for a village: how many tales its fire has had lately (legends.js fed), so how ready it is for one
  api.needs = (p, o) => {
    if (p.stock) { if (o.tales != null) p.fed = o.tales > 0 ? [o.tales, S.t] : null; return p.fed; }
    C.settle(p); for (const k in o) { if (k === 'tales') p.fill = o.tales > 0 ? [o.tales, S.t] : null; else p.need[k] = o[k]; } return p.need;
  };
  // the weather as the hourly roll sets it (wild.js weatherHourly): rain, snow or a storm coming on out of a clear sky makes
  // the ground wet and sends those sitting out of doors to think again (C.rainCame); clear is clear. o.temp: the warmth
  // now (until the morning round sets the day's again). o.hold: set it again whenever the hourly roll changes it.
  api.weather = (kind, o = {}) => {
    const W = S.weather, was = W.kind, h = S.t % 24;
    if (o.temp != null) W.base = o.temp - hourTemp(h) + (kind === 'clear' ? 0 : 1.5);
    W.kind = kind; W.temp = W.base + hourTemp(h) - (kind === 'clear' ? 0 : 1.5);
    if (kind !== 'clear' && was === 'clear') {
      W.wet = true;                                                         // (wild.js wet(): the drought broken, fires damped, a storm's lightning)
      if (S.cond?.drought && kind !== 'snow') { C.emit('rain', 'Rain at last. The drought is broken.', { because: [S.cond.drought], w: 2 }); S.cond.drought = 0; for (const v of S.villages) v.cond.drought = 0; }
      if (S.fires.length) { for (const f of S.fires) C.dirty.add(f.z * S.N + f.x); S.fires = S.fires.filter(() => chance(S, 0.15)); }
      C.rainCame();
    }
    if (o.hold && !held.includes(kind)) { held.length = 0; held.push(kind); }
    api.settle(); return W;
  };
  const held = []; watchers.push(() => { if (held.length && S.weather.kind !== held[0]) api.weather(held[0]); });
  api.release = () => { held.length = 0; };
  // what a store holds (v.stock: water, wood, stew, grain, bread, fish, meat, berries, ...; food: n puts n of grain and
  // empties the other foods). Nobody's belief is changed: what they think is there is what they last saw.
  api.store = (v, o) => {
    for (const k in o) { if (k === 'food') { for (const f of ['bread', 'meat', 'fish', 'berries', 'grain']) v.stock[f] = 0; v.stock.grain = o.food; } else v.stock[k] = o[k]; }
    C.postJobs(v); api.settle(); return v.stock;
  };
  api.pot = (v, n) => api.store(v, { stew: n });
  api.food = (v) => C.foodOf(v);
  api.foodDays = (v) => C.foodDays(v);
  // the fire lit (fuel: hours it will burn) as stoking lights it (FX.stoke), or put out as the hourly burn puts it out
  // (wild.js: the ground redrawn and C.fireOut, so those warming at it think again and the fire's lines are redone)
  api.fire = (v, on, fuel = 4) => {
    const was = v.fuel;
    if (on) { v.fuel = fuel; if (was <= 0) { C.dirty.add(v.z * S.N + v.x); C.stirFire(v); } }
    else if (v.fuel > 0) { v.fuel = 0; C.dirty.add(v.z * S.N + v.x); C.fireOut(v); }
    api.settle(); return v.fuel;
  };
  // the hour v's fire will be out, as the hourly burn has it (wild.js: its fuel down by one on each hour, so fuel f is out
  // on the f-th hour from now, a part of one counting whole); a cold fire, this hour (its first log, put on now, is out six
  // hours from it). Worked out here from the fire and the clock, so a scene reads it the same under any sim.
  api.outAt = (v) => Math.floor(S.t + 1e-9) + (v.fuel > 0 ? Math.ceil(v.fuel - 1e-9) : 0);

  // ---- things that happen -------------------------------------------------------------------------------------------------
  // an incident (a trader, a falling star, a god's hand...): fn() is the sim's own, run now; the chronicle entries it writes,
  // and those it leads to later (because: it, as a star's finder is named when they get there), are read by the checker
  // against who was about just before it (witness-awake), as it reads those of the day's round
  api.incident = (fn) => {
    const before = chk ? chk.whoWasAbout() : null, first = S.next, r = fn();
    if (chk) chk.incident(S.events.filter((e) => e.id >= first), before);
    api.settle(); return r;
  };
  // a festival at v, as the morning round sets one (town.js townDaily): begins in `in` hours (or at o.at, a time S.t), lasts
  // four and a half; the villages that like v are asked, and set out in time to be there as it begins (C.hourly). o.tale:
  // the id of the tale it is kept for (told that evening by one who carries it: legends.js tellOption)
  api.festival = (v, o = {}) => {
    const at = o.at ?? S.t + (o.in ?? 2), name = o.name || 'the Lantern Night';
    v.gather = { kind: 'festival', at, until: at + 4.5, tale: o.tale ?? 0, name, say: `Keeping ${name}.`, ev: C.emit('festival', `${v.name} keeps ${name} tonight.`, { v: v.id, w: 2 }) };
    v.gather.guests = S.villages.filter((u) => u.id !== v.id && (u.rel[v.id] ?? 0) > 0.3 && u.pop > 3).map((u) => u.id);
    api.settle(); return v.gather;
  };
  // hunger at v, as the morning round declares it (town.js: the store short of three days' food): its food gone, the famine
  // emitted, and every village's jobs looked at again (food for a starving neighbour: work.js postJobs)
  api.famine = (v, left = 0) => {
    for (const f of ['stew', 'bread', 'meat', 'fish', 'berries', 'grain']) v.stock[f] = 0; v.stock.grain = left;
    if (!v.cond.famine) v.cond.famine = C.emit('famine', `${v.name} is going hungry.`, { v: v.id, w: 3 });
    for (const u of api.villages()) C.postJobs(u); api.settle(); return v.cond.famine;
  };
  // a falling star at x, z (the god's hand, C.god: somebody who saw it or was woken by it goes to it)
  api.star = (x, z) => api.incident(() => w.god('star', x, z));
  // wolves sent by the god's hand to x, z (a hungry pack: it stalks the nearest village and comes in among the huts at night).
  // o.stalk: the village it has already turned on, as the daily round turns a hungry pack (wild.js packsDaily: "Hunger drove
  // the wolf pack down toward ..."), so that it comes in at the next hourly round from ten at night (C.hourly: the raid)
  api.wolves = (x, z, o = {}) => {
    const r = api.incident(() => w.god('wolves', x, z)), pk = S.packs[S.packs.length - 1], v = o.stalk;
    if (v && pk && pk.mode === 'roam') { pk.mode = 'stalk'; pk.target = v.id; pk.took = 0; pk.said = S.t; pk.ev = C.emit('wolves', `Hunger drove the wolf pack down toward ${v.name}.`, { v: v.id, x: pk.x, z: pk.z, because: [pk.sent], w: 2 }); }
    return r;
  };
  // the trader stops at v (the storyteller's incident, C.inc.trader): leaves a tale with somebody awake at the cart, or
  // nobody. o.tale: the dice made to fall so that one is left (see luck), if any way does
  api.trader = (v, o = {}) => {
    if (o.tale) { const k = api.luck((a) => a.incident(() => a.C.inc.trader(a.village(v.id))), (a) => a.S.events.some((e) => e.type === 'trader' && e.who.length && e.id >= S.next), o.tries ?? 200); if (k >= 0) return S.events[S.events.length - 1]; }
    api.incident(() => C.inc.trader(v)); return S.events.filter((e) => e.type === 'trader').pop() || null;
  };
  // a theft from v's store at the next morning round (05:00, town.js thefts): the store set thin enough to tempt (four
  // days' food), o.thief the one tempted (honest little, hungry), and the dice made to fall so that it happens (o.caught:
  // with a witness, if anyone is about to see it; o.caught false: unseen). Lives on to just past five. The chronicle entry,
  // or null.
  api.theft = (v, o = {}) => {
    const eat = C.eaters(v) * 3.05; api.store(v, { food: Math.max(6, Math.round(eat * 4)) });
    if (o.thief) { const low = Math.min(...api.find('grown', { village: v, not: [o.thief] }).map((q) => q.g.honest)); o.thief.g.honest = Math.min(o.thief.g.honest, 0.35, low - 0.001); api.needs(o.thief, { food: Math.min(o.thief.need.food, 0.3) }); }
    const to = ((5.02 - S.t % 24) + 24) % 24 || 24, first = S.next, hit = (a) => a.S.events.find((e) => e.type === 'theft' && e.v === v.id && e.id >= first && (o.caught == null || (e.who.length > 1) === !!o.caught));
    // (lived through as clock lives, here as on the copies: what at() and each() would do is not done on a copy)
    const k = api.luck((a) => a.lived(to * 60), hit, o.tries ?? 300);
    if (k < 0) lived(Math.round(to * MS));
    return S.events.find((e) => e.type === 'theft' && e.v === v.id && e.id >= first) || null;
  };
  // a home built for p's household, as a finished build moves them in (work.js complete, C.moveIn): a tent they lived in and
  // nobody else does is struck. o.kind: 'hut' (default) or 'tent'; o.into: an empty home already standing, made theirs
  // instead. The building.
  api.build = (p, o = {}) => {
    const v = api.village(p); let b = o.into;
    if (b) b.owner = p.id;
    else {
      const kind = o.kind || 'hut', s = C.chooseSite(p, v, kind); if (!s) throw new Error(`no site for a ${kind}`);
      b = C.raise(v, kind, s[0] ?? s.x, s[1] ?? s.z, true, { owner: p.id }); v.has[kind] = (v.has[kind] || 0) + 1;
    }
    C.moveIn(v, b); C.postJobs(v); api.settle(); return b;
  };
  // a death (C.die), a betrothal (C.betroth), a wound (C.wound), a fever: the sim's own
  api.die = (p, how = 'in a fall') => { C.die(p, how); api.settle(); };
  api.wound = (p, sev = 0.6, how = 'in a fall') => { C.wound(p, sev, how); api.settle(); return p.wounds; };
  // (a fever: the sim's own first fever (C.onset) of the lung fever, or of kind k, whose cause nobody kept, "fell ill before anyone kept count",
  // as an old save's fever is kept; then at sev. A case with a cause comes from sick(): a stranger who brings it)
  api.fever = (p, sev = 0.5, k = 'chest') => { C.onset(p, { k, src: ['?', 0], how: '?' }); p.sick.sev = sev; p.sick.pk = Math.max(p.sick.pk, sev); C.postJobs(api.village(p)); api.settle(); return p.sick; };
  // sickness brought in (C.sickForce): a stranger out of the wild carrying k ('cough', 'pox'), the day before the first cough, or
  // already coughing (o.now). The stranger, or null (the village sent them on)
  api.sick = (v, k = 'cough', o = {}) => { const e = api.incident(() => C.sickForce(v, k, o)), ev = e && C.eventById(e); return ev && ev.type === 'stranger' ? C.living(ev.who[0]) : null; };
  // what the sickness did, as it did it (C.sickRecs: each dose credited, each that took, each first fever): [{ k, ms, q, s, dose, src, how, total }]
  api.sickLog = () => { if (!api.my.__sick) { const l = api.my.__sick = []; C.sickRecs.push((k, o) => l.push({ k, ms: S.ms, t: S.t, q: (o.q || o.p).id, s: o.s ? o.s.id : o.c?.s, dose: o.dose, total: o.total, src: o.src || o.c?.src, how: o.how || o.c?.how, ev: o.ev })); } return api.my.__sick; };

  // ---- reading what follows -----------------------------------------------------------------------------------------------
  api.line = (p) => p.say || '';
  // what they thought since the scene began (or since ms): [{ ms, min, text }]
  api.mind = (p, since = begin) => { observe(); return (log.get(p.id) || []).filter((e) => e.ms >= since).map((e) => ({ ...e, min: (e.ms - begin) / 60000 })); };
  api.thought = (p, re, since = begin) => api.mind(p, since).find((e) => (re instanceof RegExp ? re.test(e.text) : e.text === re)) || null;
  // the lines they were seen to say at the looks since the scene began: [{ ms, min, say }]
  api.lines = (p, since = begin) => { observe(); return (lineLog.get(p.id) || []).filter((e) => e.ms >= since).map((e) => ({ ...e, min: (e.ms - begin) / 60000 })); };
  api.said = (p, re, since = begin) => api.lines(p, since).find((e) => (re instanceof RegExp ? re.test(e.say) : e.say === re)) || null;
  api.why = (p) => (Array.isArray(p.why) ? p.why : []);
  api.events = (type, since = begin) => S.events.filter((e) => e.t * MS >= since && (!type || e.type === type));
  // the checker's counts for a rule over the whole scene, its staging too (looks: lines shown or things done; bad: breaches):
  // a scene whose happening is staged in setup (a theft, the trader) reads its rule's bad here
  api.rule = (id) => { const r = chk.run.rules[id], m = mark ? mark[id] : null; return { looks: r.shown + r.events, bad: r.bad + r.badEvents, subs: r.subs, ex: m ? [...m.ex, ...r.ex] : r.ex }; };
  // the HARD breaches since the end of staging (begin), or, o.staging, those found while the scene was staged (before
  // begin: all of them, either way)
  api.breaks = (o = {}) => hardBreaks(chk.run).map((b) => {
    const m = mark ? mark[b.rule] : null;
    return !m ? b : o.staging ? { ...b, n: m.n, ex: m.ex } : { ...b, n: b.n - m.n };
  }).filter((b) => b.n > 0);
  // a check made while the scene runs (reported with check()'s): [label, pass, detail]
  api.expect = (label, pass, detail = '') => { results.push([label, !!pass, detail]); return !!pass; };
  api.brief = (q) => `${q.name} (#${q.id}) ${q.asleep ? 'asleep' : q.in ? 'indoors' : q.leg ? 'walking' : q.act}${q.task ? ` [${q.task.k}]` : ''} "${q.say || ''}"`;
  return api;
}
