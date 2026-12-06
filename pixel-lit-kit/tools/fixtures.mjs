#!/usr/bin/env node
// Emberwick Saga: the fixtures every later build is measured against (F0), made from recipes, so each can be made again
// and checked byte for byte. They live in test/fixtures, gzipped where they are worlds:
//
//   saga-bNN-d40.json.gz   seed 3 lived 40 days (day strides) by build NN's own code, NN = 13..24 (git archive of the
//                          build's commit): old saves every build must still load and live on
//   saga-b24-y3.json.gz    the mature world: seed 7, the first of 7, 3, 11, 19 whose year-3 world has graves, monuments,
//                          roads, lamps and two villages, lived to day 960 (year 3, day 230 of the year) in 30-day strides
//   saga-b24-y10.json.gz   the same world lived on to day 3515 (year 10, day 230), 30-day strides
//   saga-chain-b24.json.gz the first fixture of the chain: y3 lived 10 days, a stranger carrying the cough sent to its first
//                          peopled village (C.sickForce, a real outside source), then 18 days more: an outbreak still open,
//                          every case with its cause on record
//   saga-g3-start.json.gz  where golden point G3 starts: seed 12 lived to day 362 of its first year (30-day strides)
//   golden.json            the golden points: digests (stats.js) at checkpoints, the same whether stepped a minute or an hour
//                          at a time; G1 seed 3 days 0-60; G2 the y3 world across Martinmas and the harvest; G3 the year's
//                          turn with a birth and a death in it
//   ensemble.json          the perturbation ensemble: a young world (seed 3, its first year) and the lived one (y3, a year
//                          on), each in 8 copies that differ by one dummy draw on the dice, each statistic's mean and spread,
//                          with the unperturbed run beside them
//   rnd-stream.json        the draws on the dice per decision (and per plan chosen) on seeds 3 and 7 over 60 days, the
//                          parity baseline for the packages that must not move the dice
//
// usage (from pixel-lit-kit):
//   node tools/fixtures.mjs --list
//   node tools/fixtures.mjs --make=<name,name|all> [--jobs=4] [--old=<folder of bNN/pixel-lit-kit/demo/saga>] [--dir=D]
//   node tools/fixtures.mjs --check=<name,name|all> [--jobs=4] [--old=...]     (made again in memory, compared byte for byte)
// --dir is the sim that makes the build-24 fixtures (default demo/saga: build 25 lives build 24's world exactly). Old
// builds come from --old, or are taken out of git into a temporary folder. The ensemble and the golden points run as
// child processes, --jobs at a time. Making everything takes the better part of an hour on four cores: the year-10
// world alone takes some forty minutes on one core (2380 s beside other work), the ensemble some thirteen.
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { spawn, execSync } from 'child_process';
import { pathToFileURL, fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.join(HERE, '..');
export const FIX = path.join(ROOT, 'test/fixtures');
const args = (argv = process.argv.slice(2)) => Object.fromEntries(argv.map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1']; }));
const DAY = 24 * 3600000;
export const gz = (text) => zlib.gzipSync(text, { level: 9 });
export const readFixture = (name) => { const f = path.join(FIX, name); const b = fs.readFileSync(f); return (f.endsWith('.gz') ? zlib.gunzipSync(b) : b).toString('utf8'); };
export async function loadSim(dir = path.join(ROOT, 'demo/saga')) {
  const sim = await import(pathToFileURL(path.join(path.resolve(dir), 'sim.js')).href);
  let stats = null; try { stats = await import(pathToFileURL(path.join(path.resolve(dir), 'stats.js')).href); } catch { /* a sim from before build 25 */ }
  return { ...sim, stats, DIR: path.resolve(dir) };
}
// Live a world on: whole days in strides of `stride` days (as the bench warms its worlds), to `days` days on.
export function live(w, days, stride = 30) { for (let d = 0; d < days; d += stride) w.stepMs(Math.min(stride, days - d) * DAY); return w; }
// Step to `goal` (ms) in strides of `step` ms.
export function stepTo(w, goal, step) { while (w.S.ms < goal) w.stepMs(Math.min(step, goal - w.S.ms)); }

// ---- old builds ----------------------------------------------------------------------------------------------------------
// The release commit of each build (13: 1debe36, whose stamp the earlier 2239d6d also carries; 21: the honesty release's
// README commit; 22: SK0 as shipped; 24: 79edf51, the README fix after 5c0d676, the same sim).
export const BUILDS = { 13: '1debe36', 14: '3721c06', 15: 'f6c8463', 16: 'f980003', 17: '3dbe25e', 18: '1171d0d', 19: 'd15f195', 20: '0b83228', 21: 'bd86ca0', 22: '8292bd8', 23: 'eedf476', 24: '79edf51' };
let tmpOld = null;
function oldDir(n, A) {
  if (A.old) { const d = path.join(path.resolve(A.old), `b${n}`, 'pixel-lit-kit/demo/saga'); if (fs.existsSync(path.join(d, 'sim.js'))) return d; }
  tmpOld ??= fs.mkdtempSync(path.join(os.tmpdir(), 'saga-old-'));
  const out = path.join(tmpOld, `b${n}`), d = path.join(out, 'pixel-lit-kit/demo/saga');
  if (!fs.existsSync(path.join(d, 'sim.js'))) { fs.mkdirSync(out, { recursive: true }); execSync(`git archive ${BUILDS[n]} pixel-lit-kit/demo/saga | tar -x -C "${out}"`, { cwd: path.join(ROOT, '..'), stdio: ['ignore', 'ignore', 'inherit'] }); }
  return d;
}

// ---- the golden points ---------------------------------------------------------------------------------------------------
export const POINTS = {
  G1: { about: 'seed 3, a fresh valley, from day 0 to day 60', start: { seed: 3 }, days: 60, marks: [0, 1, 2, 5, 10, 20, 30, 45, 60] },
  G2: { about: 'the year-3 world (saga-b24-y3) from day 230 of its year to day 280: Martinmas (day 236) and the harvest (day 274)', start: { fixture: 'saga-b24-y3.json.gz' }, days: 50, marks: [0, 1, 2, 5, 10, 20, 30, 40, 50], want: ['cull', 'harvest'] },
  G3: { about: 'seed 12 from day 362 of its first year to day 22 of its second, over the year\'s turn (2.75 days in), with a birth and a death', start: { fixture: 'saga-g3-start.json.gz' }, days: 25, marks: [0, 1, 2, 3, 4, 5, 10, 15, 20, 25], births: 1, deaths: 1 },
};
const MINUTE = 60000, HOUR = 3600000;
function openPoint(M, pt) { return pt.start.fixture ? M.createSim({ state: readFixture(pt.start.fixture) }) : M.createSim({ seed: pt.start.seed }); }
// One run of a golden point, stepped `step` ms at a time: the digest at each mark (days from the start), the state hash at
// the end, and what happened (births, deaths, and the kinds of event the point is there for).
export function goldenRun(M, name, step = HOUR) {
  const pt = POINTS[name], w = openPoint(M, pt), S = w.S, t0 = S.t, ms0 = S.ms, e0 = S.events.length ? S.events[S.events.length - 1].id : 0, digests = {};
  for (const m of pt.marks) { stepTo(w, ms0 + m * DAY, step); digests[m] = M.stats.digest(S); }
  const st = M.stats.worldStats(S, t0), seen = {}; for (const e of S.events) if (e.id > e0) seen[e.type] = (seen[e.type] || 0) + 1;
  return { digests, hash: w.hash(), births: st.births, deaths: st.deaths, byCause: st.byCause, events: Object.fromEntries((pt.want || []).map((k) => [k, seen[k] || 0])), year: [Math.floor(t0 / 8760) + 1, Math.floor(S.t / 8760) + 1], pop: [null, st.pop] };
}
// Every point stepped an hour and a minute at a time, in child processes, against golden.json (or, made fresh, returned).
export async function goldenAll(M, { jobs = 3, dir = M.DIR } = {}) {
  const tasks = Object.keys(POINTS).flatMap((p) => [[p, HOUR], [p, MINUTE]]), out = {};
  await pool(tasks, jobs, async ([p, step]) => { out[`${p}@${step}`] = JSON.parse(await child(['--child=golden', `--point=${p}`, `--step=${step}`, `--dir=${dir}`])); });
  return out;
}
export async function goldenCheck(M, { log = console.log, jobs = 3 } = {}) {
  const want = JSON.parse(readFixture('golden.json')), t0 = Date.now(), got = await goldenAll(M, { jobs }), bad = [];
  for (const [p, pt] of Object.entries(want.points)) for (const step of [HOUR, MINUTE]) {
    const g = got[`${p}@${step}`], diff = Object.entries(pt.digests).filter(([d, x]) => g.digests[d] !== x).map(([d]) => d);
    if (diff.length) bad.push(`${p} stepped ${step / 60000} min: digests differ at day ${diff.join(', ')}`);
    log(`${diff.length ? 'DIFF' : 'ok  '} ${p} (${pt.about}) stepped ${step === HOUR ? 'an hour' : 'a minute'} at a time: ${Object.keys(pt.digests).length} digests${diff.length ? `, differ at day ${diff.join(', ')}` : ''}; births ${g.births}, deaths ${g.deaths}`);
  }
  log(`# golden points ${bad.length ? `DIFFER (${bad.length})` : 'all equal golden.json'} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  return { ok: !bad.length, bad, got };
}

// ---- the perturbation ensemble -------------------------------------------------------------------------------------------
// Copy k (1..8) of a set draws once on the dice for nothing (S.rng moved on exactly as one draw moves it) at day 1, k-1
// hours after its start; copy 0 is the world unperturbed. Each lives a year, an hour at a time, counting the famine.
export const SETS = { young: { about: 'seed 3, a fresh valley, its first year', start: { seed: 3 }, days: 365 }, lived: { about: 'the year-3 world (saga-b24-y3), a year on from day 230 of year 3', start: { fixture: 'saga-b24-y3.json.gz' }, days: 365 } };
export const COPIES = 8;
export function ensembleCopy(M, set, k) {
  const s = SETS[set], w = s.start.fixture ? M.createSim({ state: readFixture(s.start.fixture) }) : M.createSim({ seed: s.start.seed }), S = w.S, ms0 = S.ms, t0 = S.t;
  const a = M.stats.worldStats(S), kick = k ? ms0 + DAY + (k - 1) * HOUR : -1; let famine = 0, kicked = !k;
  const fam = () => { let n = 0; for (const v of S.villages) if (v.pop > 0 && v.cond && v.cond.famine) n++; return n; };
  for (let h = 1; h <= s.days * 24; h++) {
    const goal = ms0 + h * HOUR;
    if (!kicked && goal > kick) { stepTo(w, kick, HOUR); S.rng = (S.rng + 0x6D2B79F5) | 0; kicked = true; }
    stepTo(w, goal, HOUR); famine += fam();
  }
  const b = M.stats.worldStats(S, t0);
  return {
    pop: b.pop, villages: b.villages, births: b.births, deaths: b.deaths, left: b.left, byCause: b.byCause, buildings: b.buildings, homes: b.homes, monuments: b.monuments,
    tales: b.tales, newTales: b.tales - a.tales, tellings: b.tellings - a.tellings, cases: b.cases - a.cases, outbreaks: b.outbreaks - a.outbreaks, outbreaks2: b.outbreaks2 - a.outbreaks2,
    famineHours: famine, worn: b.worn, roads: b.roads, lamps: b.lamps, graves: b.graves, animals: b.animals,
  };
}
// mean, standard deviation (n-1), least and most of each statistic over the copies (deaths by cause flattened as deaths:<cause>)
export function summarise(copies) {
  const flat = copies.map((c) => { const o = { ...c }; delete o.byCause; for (const [k, v] of Object.entries(c.byCause || {})) o[`deaths:${k}`] = v; return o; });
  const keys = [...new Set(flat.flatMap((o) => Object.keys(o)))].sort(), out = {};
  for (const k of keys) {
    const xs = flat.map((o) => o[k] || 0), n = xs.length, mean = xs.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1));
    out[k] = { mean: +mean.toFixed(3), sd: +sd.toFixed(3), min: Math.min(...xs), max: Math.max(...xs) };
  }
  return out;
}
// Whether a value lies within the ensemble: within its range, or within 3 standard deviations of its mean.
export const within = (x, s) => !!s && (x >= s.min && x <= s.max || Math.abs(x - s.mean) <= 3 * s.sd);

// ---- the dice ------------------------------------------------------------------------------------------------------------
// Every decision (decide) of seeds 3 and 7 over 60 days: how many draws it made, and the plan it chose. Kept as a hash of
// the whole stream for each day (so a difference is found to the day), the totals, how many decisions made how many
// draws, and per plan chosen. It needs opts.prof (build 25 on).
export function rndStream(M, seed, days = 60) {
  const w = M.createSim({ seed, prof: true }), S = w.S, P = w.C.prof; if (!P) throw new Error('this sim takes no opts.prof');
  const r0 = S.rng, byDay = [], hist = {}, kinds = {}; let n = 0, draws = 0, h = 0x811c9dc5, line = '';
  P.onCall = (dom, a, d) => {
    if (dom !== 'decide') return; const p = a[0], k = (p.task && p.task.k) || '-';
    n++; draws += d; hist[d] = (hist[d] || 0) + 1; const K = kinds[k] || (kinds[k] = { n: 0, draws: 0 }); K.n++; K.draws += d; line += `${p.id}:${d}:${k};`;
  };
  for (let day = 1; day <= days; day++) { w.stepMs(DAY); h = M.stats.fnvText(line, h); line = ''; byDay.push(M.stats.hex8(h)); }
  return { seed, days, decisions: n, decideDraws: draws, allDraws: M.stats.drawsBetween(r0, S.rng), byDomain: P.report().draws, perDecision: hist, byPlan: Object.fromEntries(Object.entries(kinds).sort()), dayHashes: byDay, end: w.hash() };
}

// ---- the world fixtures --------------------------------------------------------------------------------------------------
export const RECIPES = {};
for (const n of Object.keys(BUILDS)) RECIPES[`saga-b${n}-d40.json.gz`] = { about: `seed 3 lived 40 days by build ${n} (${BUILDS[n]})`, old: +n, make: async (A) => { const M = await loadSim(oldDir(+n, A)), w = M.createSim({ seed: 3 }); live(w, 40, 1); return w.save(); } };
RECIPES['saga-b24-y3.json.gz'] = { about: 'seed 7 lived to day 960 (year 3, day 230) in 30-day strides', make: async (A, M) => live(M.createSim({ seed: 7 }), 960).save() };
RECIPES['saga-b24-y10.json.gz'] = { about: 'saga-b24-y3 lived on to day 3515 (year 10, day 230) in 30-day strides', after: ['saga-b24-y3.json.gz'], make: async (A, M) => live(M.createSim({ state: readFixture('saga-b24-y3.json.gz') }), 3515 - 960).save() };
RECIPES['saga-chain-b24.json.gz'] = {
  about: 'saga-b24-y3 lived 10 days, a stranger with the cough sent to its first peopled village (C.sickForce), 18 days more', after: ['saga-b24-y3.json.gz'],
  make: async (A, M) => { const w = live(M.createSim({ state: readFixture('saga-b24-y3.json.gz') }), 10, 1), v = w.S.villages.find((u) => u.pop > 0); if (!w.C.sickForce(v, 'cough')) throw new Error('the stranger did not come'); return live(w, 18, 1).save(); },
};
RECIPES['saga-g3-start.json.gz'] = { about: 'seed 12 lived to day 362 (its first year, day 362) in 30-day strides', make: async (A, M) => live(M.createSim({ seed: 12 }), 362).save() };
RECIPES['golden.json'] = {
  about: 'the golden points G1-G3 (digests at checkpoints, stepped an hour and a minute at a time, which must agree)', after: ['saga-b24-y3.json.gz', 'saga-g3-start.json.gz'], json: true,
  make: async (A, M) => {
    const got = await goldenAll(M, { jobs: +(A.jobs || 4), dir: M.DIR }), points = {};
    for (const [p, pt] of Object.entries(POINTS)) {
      const a = got[`${p}@${HOUR}`], b = got[`${p}@${MINUTE}`];
      if (JSON.stringify(a.digests) !== JSON.stringify(b.digests)) throw new Error(`${p}: stepped a minute and an hour at a time, the digests differ`);
      if (pt.births && !(a.births >= pt.births && a.deaths >= pt.deaths)) throw new Error(`${p}: ${a.births} births and ${a.deaths} deaths, wanted at least ${pt.births} and ${pt.deaths}`);
      for (const k of pt.want || []) if (!a.events[k]) throw new Error(`${p}: no ${k} in the span`);
      points[p] = { about: pt.about, start: pt.start, days: pt.days, digests: a.digests, end: { hash: a.hash, births: a.births, deaths: a.deaths, byCause: a.byCause, events: a.events, years: a.year } };
    }
    return JSON.stringify({ about: 'Golden points (F0, build 25 on build 24\'s world): stats.js digest at each checkpoint, days from the start; the same stepped an hour or a minute at a time. end.hash is sim.hash() at the end, for reference only: the digest is the golden.', made: made(M), points }, null, 1) + '\n';
  },
};
RECIPES['ensemble.json'] = {
  about: `the perturbation ensemble: ${COPIES} copies (one dummy draw each) of a young and a lived world over a year`, after: ['saga-b24-y3.json.gz'], json: true,
  make: async (A, M) => {
    const tasks = Object.keys(SETS).flatMap((s) => Array.from({ length: COPIES + 1 }, (_, k) => [s, k])), got = {};
    await pool(tasks, +(A.jobs || 4), async ([s, k]) => { got[`${s}/${k}`] = JSON.parse(await child(['--child=ensemble', `--set=${s}`, `--copy=${k}`, `--dir=${M.DIR}`])); process.stderr.write(`  ensemble ${s} copy ${k}: pop ${got[`${s}/${k}`].pop}\n`); });
    return ensembleText(M, got);
  },
};
// The fixture's text from the children's results (got['set/k'], k = 0 the unperturbed run). outside: the statistics on
// which the unperturbed run itself lies outside its own copies by the rule of within(): heavy-tailed ones (a famine that
// one run in nine has), which mean and spread over eight copies cannot judge; a build is not held to them by this rule.
export function ensembleText(M, got) {
  const sets = {};
  for (const s of Object.keys(SETS)) {
    const copies = Array.from({ length: COPIES }, (_, i) => got[`${s}/${i + 1}`]), base = got[`${s}/0`], stats = summarise(copies);
    const flat = { ...base }; for (const [k, v] of Object.entries(base.byCause || {})) flat[`deaths:${k}`] = v;
    const outside = Object.keys(stats).filter((k) => !within(flat[k] || 0, stats[k]));
    sets[s] = { about: SETS[s].about, start: SETS[s].start, days: SETS[s].days, stats, base, outside, copies };
  }
  return JSON.stringify({ about: `Perturbation ensemble (F0): each set's world in ${COPIES} copies that differ only by one dummy draw on the dice at day 1 (copy k draws k-1 hours after the day begins), lived a year an hour at a time. stats: mean, sd (n-1), min and max of each statistic over the copies; base: the unperturbed run. A build that changes the world is within the ensemble on a statistic when its unperturbed run lies within [min, max] or within 3 sd of the mean (tools/fixtures.mjs within). outside: the statistics on which build 24's own unperturbed run is not within its copies (heavy-tailed, such as famine hours: a famine one run in nine has); judge those by more copies, not by this rule.`, made: made(M), sets }, null, 1) + '\n';
}
RECIPES['rnd-stream.json'] = {
  about: 'draws on the dice per decision and per plan chosen, seeds 3 and 7, 60 days', json: true,
  make: async (A, M) => JSON.stringify({ about: 'The dice (F0): each decision\'s draws (decide, inclusive of what it called) and the plan it chose, seeds 3 and 7 over 60 days in day strides; dayHashes: FNV-1a of the stream "person:draws:plan;" to the end of each day, so a build that must not move the dice can find the first day it does.', made: made(M), seeds: [rndStream(M, 3), rndStream(M, 7)] }, null, 1) + '\n',
};
function made(M) { return { by: 'tools/fixtures.mjs', sim: path.relative(ROOT, M.DIR) || M.DIR, build: 24 }; }

// ---- running ---------------------------------------------------------------------------------------------------------------
async function pool(items, jobs, fn) { const q = [...items]; await Promise.all(Array.from({ length: Math.max(1, jobs) }, async () => { while (q.length) await fn(q.shift()); })); }
function child(argv) {
  return new Promise((ok, no) => { const p = spawn(process.execPath, [fileURLToPath(import.meta.url), ...argv], { stdio: ['ignore', 'pipe', 'inherit'] }); let o = ''; p.stdout.on('data', (d) => (o += d)); p.on('close', (code) => (code ? no(new Error(`${argv.join(' ')}: exit ${code}`)) : ok(o))); });
}
const order = (names) => { const out = [], add = (n) => { if (out.includes(n)) return; for (const a of RECIPES[n].after || []) if (names.includes(a)) add(a); out.push(n); }; for (const n of names) add(n); return out; };
async function main() {
  const A = args(), M = await loadSim(A.dir || path.join(ROOT, 'demo/saga'));
  if (A.child === 'golden') { process.stdout.write(JSON.stringify(goldenRun(M, A.point, +A.step))); return 0; }
  if (A.child === 'rnd') { process.stdout.write(JSON.stringify(rndStream(M, +A.seed, +(A.days || 60)))); return 0; }
  if (A.child === 'ensemble') { process.stdout.write(JSON.stringify(ensembleCopy(M, A.set, +A.copy))); return 0; }
  if (A.list) { for (const [n, r] of Object.entries(RECIPES)) console.log(`${n.padEnd(24)} ${r.about}${fs.existsSync(path.join(FIX, n)) ? `  (${(fs.statSync(path.join(FIX, n)).size / 1024).toFixed(0)} KB)` : '  (not made)'}`); return 0; }
  const pickNames = (s) => (s === 'all' ? Object.keys(RECIPES) : s.split(',').map((n) => (RECIPES[n] ? n : Object.keys(RECIPES).find((k) => k.startsWith(n + '.')) || n)));
  const names = order(pickNames(A.make || A.check || '')); let bad = 0;
  for (const n of names) {
    const r = RECIPES[n]; if (!r) { console.log(`no fixture ${n}`); bad++; continue; }
    const t0 = Date.now(), text = await r.make(A, M), body = r.json ? Buffer.from(text) : gz(text), file = path.join(FIX, n), secs = ((Date.now() - t0) / 1000).toFixed(0);
    if (A.make) { fs.mkdirSync(FIX, { recursive: true }); fs.writeFileSync(file + '.tmp', body); fs.renameSync(file + '.tmp', file); console.log(`made  ${n} (${(body.length / 1024).toFixed(0)} KB, ${secs} s)`); continue; }
    const have = fs.existsSync(file) ? (r.json ? fs.readFileSync(file, 'utf8') : readFixture(n)) : null, same = have === (r.json ? text : text);
    if (!same) bad++; console.log(`${same ? 'same' : 'DIFF'}  ${n} (${secs} s)${have == null ? ': not made' : ''}`);
  }
  if (tmpOld) fs.rmSync(tmpOld, { recursive: true, force: true });
  return bad ? 1 : 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((c) => process.exit(c), (e) => { console.error(e); process.exit(3); });
