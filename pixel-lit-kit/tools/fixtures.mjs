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
//   saga-b33-war.json.gz   the war world (build 33, ST3): saga-b24-y10 with Emberwick and Millwick set at odds and Emberwick's
//                          store emptied, lived on 120 days a day at a time by build WORLD's sim: a war begun by raids, ended
//   saga-b34-court.json.gz the courting world (build 34, ST4): saga-b24-y10 with two pairs made free to court and fond of each
//                          other, lived on 60 days a day at a time by build 45: a courtship that ends in a wedding, and one
//                          that fades when their talks go badly and one cools toward the other
//   saga-g3-start.json.gz  where golden point G3 starts: seed 43 lived to day 362 of its first year (30-day strides)
//   golden.json            the golden points: digests (stats.js) at checkpoints, the same whether stepped a minute or an hour
//                          at a time; G1 seed 3 days 0-60; G2 the y3 world across Martinmas and the harvest; G3 the year's
//                          turn with a birth and a death in it
//   ensemble.json          the perturbation ensemble: a young world (seed 3, its first year) and the lived one (y3, a year
//                          on), each in 8 copies that differ by one dummy draw on the dice and the unperturbed run, every
//                          statistic's mean and spread over the nine, and the runs: a build that changes the world is
//                          judged by nine runs of its own against them (--judge; judge, below)
//   ensemble-calib.json    what that judge is held to: nine more unchanged runs of each set, and nine of each of two changed
//                          worlds (one line of the sim changed: NUDGES)
//   rnd-stream.json        the draws on the dice per decision (and per plan chosen) on seeds 3 and 7 over 60 days, the
//                          parity baseline for the packages that must not move the dice
//
// usage (from pixel-lit-kit):
//   node tools/fixtures.mjs --list
//   node tools/fixtures.mjs --make=<name,name|all> [--jobs=4] [--old=<folder of bNN/pixel-lit-kit/demo/saga>] [--dir=D]
//   node tools/fixtures.mjs --check=<name,name|all> [--jobs=4] [--old=...]     (made again in memory, compared byte for byte)
//   node tools/fixtures.mjs --judge [--dir=<sim>] [--jobs=4] [--runs=<folder of set-k.json>]   (a build's nine runs of each
//                          set against ensemble.json: within the chaos, or which headline statistics moved; about five
//                          minutes on four cores)
// --dir is the sim that makes the measuring fixtures, golden.json, ensemble.json, ensemble-calib.json and rnd-stream.json
// (default demo/saga): they record the world of build WORLD (59; golden.json's G3 digests from day 15 were made again by
// build 64 for its words alone: G3's lines call a place a settlement, and its world at day 25 saved by build 64 is build 63's
// byte for byte once the words are put back as tools/saga-bench.mjs BENCH_WORDS=63 puts them; the last build to remake them, and its hotfix again: a small child
// and the mother and father raising them hold each other dear; before the hotfix: words alone take a regard
// no lower than -0.5, words do not hold back a grudge's cooling, and one holding four grudges takes up another over
// words at half the pace, so the worlds live otherwise; before it build 58: build 57's roofs and the weather true to the hour's warmth, no storm in a frost, and no peace made in the middle of a talk; before it build 51: grudges, a fight's chance rising with them, and G3 moved to seed 43, the first after 36 whose span still has a birth and a death; before it build 45: keeping apart from the
// sick moved the young set's year and G3's span, and G3 moved to seed 36, where a death still comes in the span; before it
// build 34: courtship before a wedding, and a village with no seed corn sowing from its grain; before it build 33: wars, a village's watch over its
// store and offers of peace, blame held until something new is seen; and build 27: the fire's
// wood kept, a gathering's fire fed). The saved worlds of build 24 (saga-b24-y3, saga-b24-y10, saga-chain-b24,
// saga-g3-start) stay build 24's: they are made and checked by build 24's own sim (79edf51), as the saga-bNN-d40 are by
// theirs, whatever --dir says (until build 26 demo/saga lived build 24's world exactly and made them). Old builds come
// from --old, or are taken out of git into a temporary folder. The ensemble and the golden points run as
// child processes, --jobs at a time. Making everything takes the better part of an hour on four cores: the year-10
// world alone takes some forty minutes on one core (2380 s beside other work), the ensemble some thirteen, its
// calibration some fifteen.
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { spawn, execSync } from 'child_process';
import { pathToFileURL, fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.join(HERE, '..');
export const WORLD = 59;                                                  // (the build whose world the measuring fixtures record)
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
// (builds whose world a fixture keeps, made by their own code ever after: build 33's war world, and build 45's courting
// world, made by 1817227, the last to remake it, since build 51's grudges changed the world)
const PINNED = { 33: '01076a1', 45: '1817227' };
let tmpOld = null;
function oldDir(n, A) {
  if (A.old) { const d = path.join(path.resolve(A.old), `b${n}`, 'pixel-lit-kit/demo/saga'); if (fs.existsSync(path.join(d, 'sim.js'))) return d; }
  tmpOld ??= fs.mkdtempSync(path.join(os.tmpdir(), 'saga-old-'));
  const out = path.join(tmpOld, `b${n}`), d = path.join(out, 'pixel-lit-kit/demo/saga');
  if (!fs.existsSync(path.join(d, 'sim.js'))) { fs.mkdirSync(out, { recursive: true }); execSync(`git archive ${BUILDS[n] || PINNED[n]} pixel-lit-kit/demo/saga | tar -x -C "${out}"`, { cwd: path.join(ROOT, '..'), stdio: ['ignore', 'ignore', 'inherit'] }); }
  return d;
}

// ---- the golden points ---------------------------------------------------------------------------------------------------
export const POINTS = {
  G1: { about: 'seed 3, a fresh valley, from day 0 to day 60', start: { seed: 3 }, days: 60, marks: [0, 1, 2, 5, 10, 20, 30, 45, 60] },
  G2: { about: 'the year-3 world (saga-b24-y3) from day 230 of its year to day 280: Martinmas (day 236) and the harvest (day 274)', start: { fixture: 'saga-b24-y3.json.gz' }, days: 50, marks: [0, 1, 2, 5, 10, 20, 30, 40, 50], want: ['cull', 'harvest'] },
  G3: { about: 'seed 43 from day 362 of its first year to day 22 of its second, over the year\'s turn (2.75 days in), with a birth and a death', start: { fixture: 'saga-g3-start.json.gz' }, days: 25, marks: [0, 1, 2, 3, 4, 5, 10, 15, 20, 25], births: 1, deaths: 1 },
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
// ---- judging a build by the ensemble -------------------------------------------------------------------------------------
// One run of a build set against the fixture's copies (within their range, or 3 sd of their mean: build 25's first rule)
// cannot tell a changed world from an unchanged one: nine runs give a rough spread, a run is one more draw from it, and
// thirty statistics are thirty chances to fall outside (unchanged runs fell outside on at least one in 5 of 12, while a
// change that moved the world went unseen). So a build is judged by its own runs of both sets, the same nine of each
// as the fixture's (the unperturbed run and the eight copies), set beside the fixture's nine statistic by statistic: an
// exact rank test (Wilcoxon-Mann-Whitney, two-sided, ties at their mid-rank, every split of the eighteen runs into two
// nines counted), over the headline statistics (HEAD) of both sets as one family of 22, with Holm's step-down at ALPHA.
// Where a build moves none of them, its nine runs and the fixture's are alike draws of the one chaos, so the chance of a
// false alarm is at most ALPHA (0.05) whatever a statistic's spread or tail (a famine one run in nine has). What it can
// see: a statistic moved by 2 of its sd is caught 63% of the time, by 2.5 sd 88%, by 3 sd 97.5% (normal chaos, 20000
// draws). test/fixtures/ensemble-calib.json holds nine more unchanged runs of each set and nine of each of two changed
// worlds, and F0.cjs (5) holds the rule to them. Statistics outside HEAD are reported and not judged.
export const HEAD = ['pop', 'births', 'deaths', 'buildings', 'tales', 'tellings', 'cases', 'outbreaks', 'famineHours', 'worn', 'roads'];
export const ALPHA = 0.05;
export const flatRun = (c) => { const o = { ...c }; delete o.byCause; for (const [k, v] of Object.entries(c.byCause || {})) o[`deaths:${k}`] = v; return o; };
// The two-sided p of the rank sum of `a` among a and b, exact: the subsets of a's size counted by their sum of doubled
// mid-ranks.
export function rankTest(a, b) {
  const all = [...a.map((x) => [x, 0]), ...b.map((x) => [x, 1])].sort((p, q) => p[0] - q[0]), N = all.length, n = a.length, r2 = new Array(N);
  for (let i = 0; i < N;) { let j = i; while (j + 1 < N && all[j + 1][0] === all[i][0]) j++; for (let k = i; k <= j; k++) r2[k] = i + j + 2; i = j + 1; }
  const tot = r2.reduce((s, r) => s + r, 0), W = r2.reduce((s, r, i) => s + (all[i][1] ? 0 : r), 0), E = n * tot / N, far = Math.abs(W - E) - 1e-9;
  const dp = Array.from({ length: n + 1 }, () => new Float64Array(tot + 1)); dp[0][0] = 1;
  r2.forEach((r, i) => { for (let k = Math.min(n, i + 1); k >= 1; k--) for (let s = tot; s >= r; s--) dp[k][s] += dp[k - 1][s - r]; });
  let every = 0, tail = 0; for (let s = 0; s <= tot; s++) { every += dp[n][s]; if (Math.abs(s - E) >= far) tail += dp[n][s]; }
  return tail / every;
}
// The fixture's runs of each set: the unperturbed run and its copies.
export const refRuns = (ens) => Object.fromEntries(Object.entries(ens.sets).map(([s, e]) => [s, [e.base, ...e.copies]]));
// Judge runs of a build ({set: [runs]}) against the fixture's (refRuns). changed: the headline statistics Holm's step-down
// finds moved; rows: every statistic of every set (p, the means, and for HEAD the limit it was held to); same: whether
// every run is the fixture's to the last count (a build that changes no world).
export function judge(cand, ref, { keys = HEAD, alpha = ALPHA } = {}) {
  const rows = [], mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
  for (const set of Object.keys(ref)) {
    const A = (cand[set] || []).map(flatRun), B = ref[set].map(flatRun); if (!A.length) continue;
    for (const k of [...new Set([...A, ...B].flatMap((o) => Object.keys(o)))].sort()) { const a = A.map((o) => o[k] || 0), b = B.map((o) => o[k] || 0); rows.push({ set, k, head: keys.includes(k), p: rankTest(a, b), mean: mean(a), ref: mean(b) }); }
  }
  const head = rows.filter((r) => r.head).sort((x, y) => x.p - y.p || (x.set + x.k < y.set + y.k ? -1 : 1)); let stop = false;
  head.forEach((r, i) => { r.limit = alpha / (head.length - i); r.changed = !stop && r.p <= r.limit; if (!r.changed) stop = true; });
  const same = Object.keys(ref).every((set) => cand[set] && cand[set].length === ref[set].length && cand[set].every((c, i) => JSON.stringify(c) === JSON.stringify(ref[set][i])));
  return { changed: head.filter((r) => r.changed), head, rows, same, family: head.length, alpha };
}
export const verdict = (j) => (j.same ? 'the same world: every run is the fixture\'s to the last count' : j.changed.length ? `changed: ${j.changed.map((r) => `${r.set} ${r.k} ${r.mean.toFixed(1)} against ${r.ref.toFixed(1)} (p ${r.p.toExponential(1)}, held to ${r.limit.toExponential(1)})`).join('; ')}` : `within the chaos on every headline statistic (least p ${j.head[0].p.toExponential(1)}, ${j.head[0].set} ${j.head[0].k}, held to ${j.head[0].limit.toExponential(1)})`);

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
RECIPES['saga-b24-y3.json.gz'] = { about: 'seed 7 lived to day 960 (year 3, day 230) in 30-day strides', world: 24, make: async (A, M) => live(M.createSim({ seed: 7 }), 960).save() };
RECIPES['saga-b24-y10.json.gz'] = { about: 'saga-b24-y3 lived on to day 3515 (year 10, day 230) in 30-day strides', after: ['saga-b24-y3.json.gz'], world: 24, make: async (A, M) => live(M.createSim({ state: readFixture('saga-b24-y3.json.gz') }), 3515 - 960).save() };
RECIPES['saga-chain-b24.json.gz'] = {
  about: 'saga-b24-y3 lived 10 days, a stranger with the cough sent to its first peopled village (C.sickForce), 18 days more', after: ['saga-b24-y3.json.gz'], world: 24,
  make: async (A, M) => { const w = live(M.createSim({ state: readFixture('saga-b24-y3.json.gz') }), 10, 1), v = w.S.villages.find((u) => u.pop > 0); if (!w.C.sickForce(v, 'cough')) throw new Error('the stranger did not come'); return live(w, 18, 1).save(); },
};
RECIPES['saga-g3-start.json.gz'] = { about: 'seed 43 lived to day 362 (its first year, day 362) in 30-day strides (build 51: seed 36 until then, and seed 12 until build 45, each of whose spans lost its death to the chaos)', world: 24, make: async (A, M) => live(M.createSim({ seed: 43 }), 362).save() };
RECIPES['saga-b33-war.json.gz'] = {
  about: 'saga-b24-y10 with Emberwick and Millwick set at odds (-0.7 each way) and Emberwick\'s store emptied, lived on 120 days a day at a time by build 33 (01076a1, its own code since build 34 changed the world): raids, a war begun by them, its watch, and its ending (ST3)', after: [], world: 33,
  make: async (A, M) => { const w = M.createSim({ state: readFixture('saga-b24-y10.json.gz') }), S = w.S, V = (n) => S.villages.find((v) => v.name === n), a = V('Emberwick'), b = V('Millwick');
    a.rel[b.id] = -0.7; b.rel[a.id] = -0.7; for (const k of ['bread', 'grain', 'meat', 'fish', 'berries', 'stew']) a.stock[k] = 0;
    return live(w, 120, 1).save(); },
};
// (the courting world, build 34, ST4: two pairs made free to court in the year-10 world, where hardly anybody is left
// unwed: Maeric and Feric, he come to live in her village, and Perel and Halin, he come to live in hers; each pair fond
// of the other, six fond talks counted (none of them anywhere that gives a reason), so that the next fond talk begins a
// courtship. Lived on a day at a time by build 45 (1817227; kept as it made it since build 51), 60 days: Maeric and Feric walk out and are wed; Perel and Halin's
// talks go badly once they have begun, and the morning round ends theirs as Halin cools toward her.)
RECIPES['saga-b34-court.json.gz'] = {
  about: 'saga-b24-y10 with two pairs made free to court and fond of each other (Feric gone to live in Maeric\'s village, Halin in Perel\'s), lived on 60 days a day at a time by build 45 (1817227; kept as build 45 made it since build 51 changed the world): a courtship that ends in a wedding and one that fades (ST4)', after: [], world: 45,
  make: async (A, M) => {
    const w = M.createSim({ state: readFixture('saga-b24-y10.json.gz') }), S = w.S, P = (n) => S.people.find((p) => p.name === n && !p.gone && p.age >= 18);
    // (the man goes to live in the woman's village, both fond of each other with six fond talks behind them)
    const pair = (a, b, x, y) => { b.village = a.village; b.home = 0; b.joined = S.t; a.rel[b.id] = { a: x, c: 6 }; b.rel[a.id] = { a: y, c: 6 }; };
    const [ma, fe, pe, ha] = ['Maeric', 'Feric', 'Perel', 'Halin'].map(P); pair(ma, fe, 0.55, 0.5); pair(pe, ha, 0.6, 0.58);
    for (const v of S.villages) v.pop = w.C.members(v).length;
    // (lived a day at a time: Maeric and Feric walk out and are wed; Perel and Halin begin walking out on the first day,
    // and their talks after it go badly, so the courtship fades at the next morning round as one cools toward the other)
    return live(w, 60, 1).save(); },
};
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
    return JSON.stringify({ about: `Golden points (F0, build ${WORLD}'s world): stats.js digest at each checkpoint, days from the start; the same stepped an hour or a minute at a time. end.hash is sim.hash() at the end, for reference only: the digest is the golden.`, made: made(M), points }, null, 1) + '\n';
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
// The fixture's text from the children's results (got['set/k'], k = 0 the unperturbed run): stats over the nine runs of
// each set, the runs themselves (base and copies) for judging a build by (judge).
export function ensembleText(M, got) {
  const sets = {};
  for (const s of Object.keys(SETS)) {
    const copies = Array.from({ length: COPIES }, (_, i) => got[`${s}/${i + 1}`]), base = got[`${s}/0`];
    sets[s] = { about: SETS[s].about, start: SETS[s].start, days: SETS[s].days, stats: summarise([base, ...copies]), base, copies };
  }
  return JSON.stringify({ about: `Perturbation ensemble (F0): each set's world in ${COPIES} copies that differ only by one dummy draw on the dice at day 1 (copy k draws k-1 hours after the day begins), lived a year an hour at a time, and the unperturbed run (base). stats: mean, sd (n-1), min and max of each statistic over the nine runs, the chaos spread. A build that changes the world is judged by nine runs of its own of each set against these nine (tools/fixtures.mjs judge, --judge: an exact rank test on each headline statistic, head, both sets one family under Holm at alpha), never by one run.`, made: made(M), head: HEAD, alpha: ALPHA, sets }, null, 1) + '\n';
}
// What the rule makes of runs it knows the answer for: nine more runs of each set by the same code (copies 9-17, the dummy
// draw 8 to 16 hours into day 1: unchanged), and nine of each (copies 0-8) of two changed worlds, each made from the sim
// with one line changed: 'fertile', the women's chance of conceiving half as high again, a real change that a year's
// counts hardly see (a conception is nine months from a birth, so a year's births are mostly of conceptions before it,
// and the valley's other limits hold the rest); and 'crowded', no child conceived once the valley holds 30 people
// (instead of 150), which the lived world, past 30 from the start, must show.
export const NUDGES = {
  fertile: { file: 'sim.js', from: 'chance(S, 0.008 * (p.age > 35', to: 'chance(S, 0.012 * (p.age > 35', about: 'the chance of conceiving half as high again (0.008 a day to 0.012)' },
  crowded: { file: 'sim.js', from: 'young > 1.5 && S.people.length < 150 && chance(S, 0.008', to: 'young > 1.5 && S.people.length < 30 && chance(S, 0.008', about: 'no child conceived once the valley holds 30 people (instead of 150)' },
};
export function nudged(dir, name) {
  const n = NUDGES[name], to = fs.mkdtempSync(path.join(os.tmpdir(), `saga-${name}-`));
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.js')) fs.copyFileSync(path.join(dir, f), path.join(to, f));
  const file = path.join(to, n.file), text = fs.readFileSync(file, 'utf8'), at = text.split(n.from).length - 1;
  if (at !== 1) throw new Error(`nudge ${name}: '${n.from}' is in ${n.file} ${at} times, not once`);
  fs.writeFileSync(file, text.replace(n.from, n.to)); return to;
}
RECIPES['ensemble-calib.json'] = {
  about: 'what the ensemble rule is held to: nine more unchanged runs of each set, and nine of each of two changed worlds', after: ['saga-b24-y3.json.gz'], json: true,
  make: async (A, M) => {
    const dirs = Object.fromEntries(Object.keys(NUDGES).map((n) => [n, nudged(M.DIR, n)])), got = {};
    const tasks = Object.keys(SETS).flatMap((s) => [...Array.from({ length: COPIES + 1 }, (_, i) => ['unchanged', s, COPIES + 1 + i, M.DIR]), ...Object.keys(NUDGES).flatMap((n) => Array.from({ length: COPIES + 1 }, (_, k) => [n, s, k, dirs[n]]))]);
    try {
      await pool(tasks, +(A.jobs || 4), async ([n, s, k, dir]) => { got[`${n}/${s}/${k}`] = JSON.parse(await child(['--child=ensemble', `--set=${s}`, `--copy=${k}`, `--dir=${dir}`])); process.stderr.write(`  ${n} ${s} copy ${k}: pop ${got[`${n}/${s}/${k}`].pop}\n`); });
    } finally { for (const d of Object.values(dirs)) fs.rmSync(d, { recursive: true, force: true }); }
    return calibText(M, got);
  },
};
export function calibText(M, got) {
  const runs = (n, ks) => Object.fromEntries(Object.keys(SETS).map((s) => [s, ks.map((k) => got[`${n}/${s}/${k}`])]));
  const nine = (from) => Array.from({ length: COPIES + 1 }, (_, i) => from + i);
  return JSON.stringify({ about: 'What the ensemble rule (tools/fixtures.mjs judge) is held to (F0): runs of both sets made as ensemble.json\'s are. unchanged: copies 9-17 by the same code (the dummy draw 8 to 16 hours into day 1), which the rule must find within the chaos; fertile and crowded: copies 0-8 of the sim with one line changed (NUDGES).', made: made(M),
    unchanged: { about: 'the same code, copies 9-17', runs: runs('unchanged', nine(COPIES + 1)) },
    ...Object.fromEntries(Object.entries(NUDGES).map(([n, x]) => [n, { about: x.about, file: x.file, from: x.from, to: x.to, runs: runs(n, nine(0)) }])) }, null, 1) + '\n';
}
RECIPES['rnd-stream.json'] = {
  about: 'draws on the dice per decision and per plan chosen, seeds 3 and 7, 60 days', json: true,
  make: async (A, M) => JSON.stringify({ about: 'The dice (F0): each decision\'s draws (decide, inclusive of what it called) and the plan it chose, seeds 3 and 7 over 60 days in day strides; dayHashes: FNV-1a of the stream "person:draws:plan;" to the end of each day, so a build that must not move the dice can find the first day it does.', made: made(M), seeds: [rndStream(M, 3), rndStream(M, 7)] }, null, 1) + '\n',
};
function made(M) { return { by: 'tools/fixtures.mjs', sim: path.relative(ROOT, M.DIR) || M.DIR, build: WORLD }; }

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
  if (A.judge) return judgeMain(A, M);
  if (A.list) { for (const [n, r] of Object.entries(RECIPES)) console.log(`${n.padEnd(24)} ${r.about}${fs.existsSync(path.join(FIX, n)) ? `  (${(fs.statSync(path.join(FIX, n)).size / 1024).toFixed(0)} KB)` : '  (not made)'}`); return 0; }
  const pickNames = (s) => (s === 'all' ? Object.keys(RECIPES) : s.split(',').map((n) => (RECIPES[n] ? n : Object.keys(RECIPES).find((k) => k.startsWith(n + '.')) || n)));
  const names = order(pickNames(A.make || A.check || '')); let bad = 0;
  for (const n of names) {
    const r = RECIPES[n]; if (!r) { console.log(`no fixture ${n}`); bad++; continue; }
    const Mr = r.world ? await loadSim(oldDir(r.world, A)) : M;          // (build 24's saved worlds by build 24's own sim)
    const t0 = Date.now(), text = await r.make(A, Mr), body = r.json ? Buffer.from(text) : gz(text), file = path.join(FIX, n), secs = ((Date.now() - t0) / 1000).toFixed(0);
    if (A.make) { fs.mkdirSync(FIX, { recursive: true }); fs.writeFileSync(file + '.tmp', body); fs.renameSync(file + '.tmp', file); console.log(`made  ${n} (${(body.length / 1024).toFixed(0)} KB, ${secs} s)`); continue; }
    const have = fs.existsSync(file) ? (r.json ? fs.readFileSync(file, 'utf8') : readFixture(n)) : null, same = have === (r.json ? text : text);
    if (!same) bad++; console.log(`${same ? 'same' : 'DIFF'}  ${n} (${secs} s)${have == null ? ': not made' : ''}`);
  }
  if (tmpOld) fs.rmSync(tmpOld, { recursive: true, force: true });
  return bad ? 1 : 0;
}
// --judge: nine runs of each set by the sim in --dir (or, with --runs=<folder>, the runs found there as <set>-<k>.json,
// made by --child=ensemble), judged against ensemble.json. Exit 0 within the chaos (or the same world), 1 changed.
async function judgeMain(A, M) {
  const ens = JSON.parse(readFixture('ensemble.json')), ref = refRuns(ens), cand = {}, t0 = Date.now();
  if (A.runs) for (const s of Object.keys(SETS)) cand[s] = Array.from({ length: COPIES + 1 }, (_, k) => JSON.parse(fs.readFileSync(path.join(A.runs, `${s}-${k}.json`), 'utf8')));
  else {
    const tasks = Object.keys(SETS).flatMap((s) => Array.from({ length: COPIES + 1 }, (_, k) => [s, k])), got = {};
    await pool(tasks, +(A.jobs || 4), async ([s, k]) => { got[`${s}/${k}`] = JSON.parse(await child(['--child=ensemble', `--set=${s}`, `--copy=${k}`, `--dir=${M.DIR}`])); process.stderr.write(`  ${s} copy ${k}: pop ${got[`${s}/${k}`].pop}\n`); });
    for (const s of Object.keys(SETS)) cand[s] = Array.from({ length: COPIES + 1 }, (_, k) => got[`${s}/${k}`]);
  }
  const j = judge(cand, ref);
  console.log(`# the ensemble judge: ${A.runs || M.DIR} against test/fixtures/ensemble.json (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  for (const r of j.rows) console.log(`  ${r.set.padEnd(6)} ${r.k.padEnd(18)} ${r.mean.toFixed(2).padStart(9)} vs ${r.ref.toFixed(2).padStart(9)}  p ${r.p.toFixed(4)}${r.head ? `  (held to ${r.limit.toExponential(1)}${r.changed ? ': MOVED' : ''})` : '  (not judged)'}`);
  console.log(`# ${verdict(j)}`);
  return j.changed.length ? 1 : 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((c) => process.exit(c), (e) => { console.error(e); process.exit(3); });
