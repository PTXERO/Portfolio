#!/usr/bin/env node
// Emberwick Saga: the simulation bench (node, headless, no browser). It measures what the sim costs (CPU ms per sim-day
// and per frame, the worst frames, save and load, heap and GC) and proves an optimisation bit-identical: the state hash
// is the save() text plus the derived text a watcher reads (the chronicle, every say, mind line and weighed reason, the
// sagas and the tales), and an optimisation of the sim must leave both byte-equal however the time is stepped.
//
// usage (from pixel-lit-kit):
//   node tools/saga-bench.mjs [--only=fresh,lived,winter,stride,rates,save,heap,api,alloc,domains,bytes,skip] [--reps=5]
//                             [--json=out.json]
//   node tools/saga-bench.mjs --hash-only [--roundtrip] [--runs=1:0:60,7:912:60,...] [--frames=2] [--jobs=4]
//                             [--out=hashes.json] [--ref=hashes.json] [--prof]
//     (test/fixtures/hashes-b59.json is the reference taken on build 59's hotfix, whose small children and the parents
//     raising them hold each other dear, and whose grudges over words are held in bounds
//     (words alone take a regard no lower than -0.5, and do not hold back a grudge's cooling) and whose friendships
//     keep their reasons in the save, so the worlds live otherwise; hashes-b58.json is build 58's (build 57's roofs, the weather
//     true to the hour); hashes-b53.json is the one taken on build 53: build 51's worlds with the land's sleep kept
//     in each save (S.naps); BENCH_STRIP=naps against hashes-b51.json shows every life the same;
//     hashes-b51.json is the reference taken on build 51, whose grudges change the world: talks sour
//     between those with bad blood, a fight's chance rises with it, peace is made and grudges cool;
//     hashes-b49.json the one taken on build 49, whose saves keep what set a fight off, where bad
//     blood began and why the water was foul (every derived text as build 48's: no life changed);
//     hashes-b48.json the one taken on build 48, whose worlds warmed past day 730 have sealed
//     Year 1: its lines left the living world for S.annals, and a fight names an old fight as its cause only within a
//     year; the fresh runs are as build 44 took them, and every life is the same as build 46 lived it;
//     test/fixtures/hashes-b34.json is the reference taken on build 34, which changed the world (courtship, sowing from
//     the grain), with --roundtrip; hashes-b33.json the one taken on build 33 (wars), kept as build 33 lived;
//     hashes-b27.json the one taken on build 27, kept as builds 27 to 32 lived; hashes-b24.json the one taken on build
//     24, 79edf51, kept as builds 24 to 26 lived; --prof makes every world with
//     opts.prof on, which must change nothing)
//   node tools/saga-bench.mjs --strides [--case=s7w912] [--days=2] [--fps=30]
//   node tools/saga-bench.mjs --golden            (the golden points of test/fixtures/golden.json, digests checked)
//   node tools/saga-bench.mjs --kept=<other sim folder> [--days=3]   (every saved world in test/fixtures and
//     test/saga/fixtures lived in both sims, stepped a minute, an hour and a day at a time: a change that must not
//     touch the world shows it on every kept save; F0 ran it against 79edf51)
//   options: --dir=<sim folder> (default demo/saga), --cache=<folder> (default tools/.cache, gitignored),
//            --fixture-src=<hash> (start from worlds warmed by another source with that hash: only for A/B timing of
//            a change already proven bit-identical), run with --expose-gc for retained heap in the heap section,
//            --from=a.json.gz[,b.save] (more cases, from saved worlds: the day, domain and bytes sections take them too),
//            --jsc[=path to bun] (the fresh and lived days again in JavaScriptCore, through bun, as a column beside V8's).
// Sections (--only=...): fresh, lived, winter, alloc, stride, rates, save, api, heap as build 20 made them, and from
// build 25: domains (opts.prof: ms per person per sim day by domain, the profile's own cost measured against unprofiled
// runs and taken off, so the domains add up to the unprofiled step), bytes (save text: the head, the land, gzip), skip
// (a year skipped as the page's 'Let time pass' does; catch-up: time owed paid a minute at a time, per sim year; the 05:00
// pass, when every person's day is planned).
// JavaScriptCore does not live the same world as V8 (its Math.atan2 differs from V8's in the last bit, so a heading
// differs from the first hour and the dice from about the second day), so its column is a cost per person-day of a world
// like it, never a hash.
//
// --hash-only runs, for every run seed:warm:days, four copies of the world side by side and compares them at each
// checkpoint: A in 24 h strides; B in frame-sized strides of 16-900 ms (as the page steps at rate 1) for the first
// --frames sim-days, then whole days; with --roundtrip, C saved and loaded at half way and forked at three quarters.
// Every stride pattern must agree, and with --ref every checkpoint must equal the reference file.
// Worlds lived through first (912 days and so on) are kept in the cache by a hash of the sim's source, so a changed sim
// warms its own (about 4 minutes per seed), and an identical sim must warm to the identical save.
// CPU time is the main thread's (process.threadCpuUsage). Linux ticks it in 4 ms steps, so single frames are timed by
// the wall clock and replayed (the sim is deterministic): the least of several passes is a frame's cost.
import v8 from 'v8';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import { spawn, spawnSync } from 'child_process';
import { performance } from 'perf_hooks';
import { pathToFileURL, fileURLToPath } from 'url';

// ---- helpers (exported for the tests) -------------------------------------------------------------------------------------
export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SIM_DIR = path.join(HERE, '../demo/saga');
// A saved world's text, from a .save/.json file or the same gzipped.
export const readSave = (file) => { const b = fs.readFileSync(file); return (/\.gz$/.test(file) ? zlib.gunzipSync(b) : b).toString('utf8'); };
export const CACHE = path.join(HERE, '.cache');
export const args = (argv = process.argv.slice(2)) => Object.fromEntries(argv.map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1']; }));
export function srcHash(dir) {
  return crypto.createHash('sha1').update(fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort().map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')).digest('hex').slice(0, 10);
}
export async function loadSim(dir = SIM_DIR) {
  dir = path.resolve(dir);
  const mod = await import(pathToFileURL(path.join(dir, 'sim.js')).href);
  return { ...mod, DIR: dir, HASH: srcHash(dir) };
}
// A world lived `warm` days in 30-day strides from `seed`, then `plus` days more, kept on disk by source hash. Returns
// the save text. `src` names the source whose worlds to use (M.HASH unless told otherwise).
// (build 54: BENCH_GEN=2 in the environment makes every world from a seed a world of the second land, createSim gen 2,
// kept apart in the cache: test/fixtures/hashes-b59-gen2.json is that reference, taken with --runs=GEN2RUNS below; build 55
// made it again, as its bridges wait ten days and its fords keep their cold wadings, hashes-b54-gen2.json stays as build 54's;
// build 57 again, as a household of the second land now chooses thatch or shingles and keeps why (roofs.js: the hut's
// roof and its record are in the save, and a worn roof is done again), hashes-b55-gen2.json stays as build 55's;
// build 59 again, as grudges over words are held in bounds and friendships keep their reasons, hashes-b58-gen2.json
// stays as build 58's and hashes-b57-gen2.json as build 57's; build 60 again, test/fixtures/hashes-b60-gen2.json, as scouts,
// carts and logging camps change every second land from its second year, hashes-b59-gen2.json staying build 59's; and build
// 59's hotfix, on build 60, made hashes-b60-gen2.json again, as a small child and the parents raising them hold each other dear;
// build 62 again, test/fixtures/hashes-b62-gen2.json, as nights away are spent in tents, households under canvas are housed
// first and daughter villages stand 75 m apart, hashes-b60-gen2.json staying build 61's; build 63 again,
// test/fixtures/hashes-b63-gen2.json, as names are drawn apart from the world's dice and a village goes on lean rations
// to reach its harvest, hashes-b62-gen2.json staying build 62's)
const GEN = +(process.env.BENCH_GEN || 1), G = GEN > 1 ? { gen: GEN } : {};
export const GEN2RUNS = '1:0:60,7:0:60,11:0:60,42:0:60,7:0:190';
export function fixtureText(M, seed, warm, plus = 0, cache = CACHE, src = M.HASH) {
  if (!warm && !plus) return M.createSim({ seed, ...G }).save();
  const file = path.join(cache, `s${seed}${GEN > 1 ? `g${GEN}` : ''}_w${warm}${plus ? '+' + plus : ''}_${src}.save`);
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  if (src !== M.HASH) throw new Error(`no world ${file} warmed by source ${src}`);
  const t0 = Date.now(), w = plus ? M.createSim({ state: fixtureText(M, seed, warm, 0, cache, src) }) : M.createSim({ seed, ...G }), n = plus || warm;
  for (let d = 0; d < n; d += 30) w.stepMs(Math.min(30, n - d) * 24 * M.MS);
  fs.mkdirSync(cache, { recursive: true });
  const text = w.save(); fs.writeFileSync(file + '.tmp', text); fs.renameSync(file + '.tmp', file);
  process.stderr.write(`  warmed s${seed} ${warm}${plus ? '+' + plus : ''} days in ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${file}\n`);
  return text;
}
// Derived text a watcher reads: the chronicle (events), every mind log, card line and weighed reasons, the sagas and
// tale texts. A sim optimisation must leave save() and this byte-equal.
export function derivedText(sim) {
  const S = sim.S, out = [];
  for (const e of S.events) out.push(`E${e.id} ${e.type} ${e.text}`);
  for (const p of S.people) { out.push(`P${p.id} ${p.say}`); for (const m of p.mind) out.push(` m${m[0]} ${m[1]}`); for (const w of p.why || []) out.push(` w${JSON.stringify(w)}`); }
  for (const v of S.villages) { try { const g = sim.saga(v); out.push(`V${v.id} ${g ? g.teller.id + ': ' + g.parts.map((x) => x.text).join(' | ') : '-'}`); } catch (e) { out.push(`V${v.id} !${e.message}`); } }
  for (const t of S.tales) { try { out.push(`T${t.id} ${sim.taleText(t)}`); } catch (e) { out.push(`T${t.id} !${e.message}`); } }
  return out.join('\n');
}
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
// (build 53: BENCH_STRIP=naps,... in the environment hashes the save with those top-level keys taken out: S.naps, the
// land's sleep, is new in build 53 and only kept beside the world, so with it taken out every checkpoint must equal
// build 51's reference, which shows that sleeping land changed no life.)
const STRIP = (process.env.BENCH_STRIP || '').split(',').filter(Boolean);
const stripped = (save) => { if (!STRIP.length) return save; const o = JSON.parse(save); for (const k of STRIP) delete o[k]; return JSON.stringify(o); };
// (build 64: BENCH_WORDS=63 in the environment hashes the save and the derived text with build 64's words for a place
// put back as build 63 said them: "settlement" where 63 said "village", and the three lines that now name the place
// where 63 said "the village" (all Emberwick is gathering; it is close to Emberwick; Emberwick ate its seed corn). With
// it every checkpoint must equal build 63's references (hashes-b59.json, hashes-b63-gen2.json), which shows that the
// new words changed what is said and nothing else: no life, no choice, no die.)
const BACK63 = [
  [/\ball ([A-Z][^"\n;:,.]*?) (is|was) gathering\b/g, 'the whole village $2 gathering'],
  [/\bit (is|was) close to (?!the )([A-Z][^"\n;:,.]*?)(?=["\n;:,.]|$)/g, 'it $1 close to the village'],
  [/; ([A-Z][^;"\n]*?) ate its seed corn/g, '; the village ate its seed corn'],
  [/Settlements/g, 'Villages'], [/settlements/g, 'villages'], [/Settlement/g, 'Village'], [/settlement/g, 'village'],
];
const WORDS = process.env.BENCH_WORDS === '63' ? (t) => BACK63.reduce((x, [re, to]) => x.replace(re, to), t) : (t) => t;
export function stateHash(sim) { const save = WORDS(stripped(sim.save())); return { save: sha(save), text: sha(WORDS(derivedText(sim))), bytes: save.length }; }
// Frame-sized strides: a deterministic sequence of 16..900 ms (mostly 16/17/33, now and then a stutter).
export function frameStrides(seed = 1) {
  let s = (seed * 2654435761) >>> 0;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  return () => { const u = r(); return u < 0.45 ? 16 + (r() < 0.5 ? 0 : 1) : u < 0.85 ? 33 : u < 0.97 ? 34 + Math.floor(r() * 200) : 234 + Math.floor(r() * 667); };
}
// Step `sim` to `goal` (ms) in frame strides.
export function stepFrames(sim, goal, next) { while (sim.S.ms < goal) sim.stepMs(Math.min(next(), goal - sim.S.ms)); }
// One hash run: seed, warm days, days to run, checkpoints. Returns a row per checkpoint: {day, save, text, bytes, agree, frames?, rt?}.
export function hashRun(M, seed, warm, nd, { frames = 2, roundtrip = false, checkpoints = [0, 1, 2, 5, 10, 20, 30, 45, 60, 90, 120, 150, 190], cache = CACHE, src, prof = false } = {}) {
  const DAYMS = 24 * M.MS, text = warm ? fixtureText(M, seed, warm, 0, cache, src) : null, mk = () => (text ? M.createSim({ state: text, prof }) : M.createSim({ seed, prof, ...G }));
  const marks = checkpoints.filter((c) => c <= nd); if (!marks.includes(nd)) marks.push(nd);
  const a = mk(), b = mk(), next = frameStrides(seed + warm), rows = []; let c = roundtrip ? mk() : null, day = 0;
  for (const m of marks) {
    while (day < m) {
      a.stepMs(DAYMS);
      if (day < frames) stepFrames(b, b.S.ms + DAYMS, next); else b.stepMs(DAYMS);
      if (c) { c.stepMs(DAYMS); if (day + 1 === Math.floor(nd / 2)) c = M.createSim({ state: c.save(), prof }); if (day + 1 === Math.floor(nd * 3 / 4)) c = c.fork(); }
      day++;
    }
    const x = stateHash(a), y = stateHash(b), z = c ? stateHash(c) : null;
    const agree = x.save === y.save && x.text === y.text && (!z || (z.save === x.save && z.text === x.text));
    rows.push({ day: m, save: x.save, text: x.text, bytes: x.bytes, agree, ...(agree ? {} : { frames: `${y.save}/${y.text}`, rt: z ? `${z.save}/${z.text}` : undefined }) });
  }
  return rows;
}
// Main-thread CPU in ms (the JS thread: what a frame waits on) and whole-process CPU (adds V8's GC and compiler threads).
export const cpu = process.threadCpuUsage ? () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000; } : () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
export const pcpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
export const med = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n & 1 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
export const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; };
export const f = (x, d = 1) => (x == null || Number.isNaN(x) ? '-' : x.toFixed(d));
// The domains of the time-by-domain section, in the order it prints them (stats.js DOMAINS; kept here too, so that the
// bench still runs a sim from before build 25).
const DOMAIN_ORDER = ['decide', 'paths', 'lines', 'hours', 'work', 'town', 'wild', 'legends', 'sickness', 'rest'];

// ---- the bench ---------------------------------------------------------------------------------------------------------------
const RUNS = '1:0:60,3:0:60,7:0:60,13:0:60,17:0:60,7:912:60,13:912:60,1:0:190';
async function main() {
  const A = args(), cache = path.resolve(A.cache || CACHE);
  const M = await loadSim(A.dir || SIM_DIR), src = A['fixture-src'] || M.HASH;
  const { createSim, MS, SPEEDS } = M;
  const DAYMS = 24 * MS, REPS = +(A.reps || 5);
  const OUT = { dir: M.DIR, src: M.HASH, fixtures: src, node: process.version, at: new Date().toISOString(), argv: process.argv.slice(2) };
  const log = (...a) => console.log(...a);
  const only = A.only ? new Set(A.only.split(',')) : null, want = (k) => !only || only.has(k);
  const spread = (a) => `${f(med(a))} [${f(Math.min(...a))}..${f(Math.max(...a))}]`;
  const hhmm = (ms) => { const h = (ms / MS) % 24; return `d${Math.floor(ms / DAYMS)} ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}:${String(Math.floor((ms / 1000) % 60)).padStart(2, '0')}`; };

  // ---- kept saves: every saved world among the fixtures lives the same in another sim -----------------------------------------
  if (A.kept) {
    const O = await loadSim(A.kept), days = +(A.days || 3), t0 = Date.now(); let bad = 0;
    const dirs = [path.join(HERE, '../test/fixtures'), path.join(HERE, '../test/saga/fixtures')];
    const files = dirs.flatMap((d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((x) => /^saga-.*\.json\.gz$|\.save(\.gz)?$/.test(x)).sort().map((x) => path.join(d, x)) : []));
    log(`# kept saves: ${files.length} saved worlds, each loaded in ${M.DIR} and in ${O.DIR} and lived ${days} days stepped a minute, an hour and a day at a time; the state hash (save and derived text) at each day must agree in all six`);
    for (const file of files) {
      const text = readSave(file), seen = [];
      for (const X of [M, O]) for (const step of [60000, MS, DAYMS]) {
        const w = X.createSim({ state: text }), ms0 = w.S.ms, h = [];
        for (let d = 1; d <= days; d++) { const goal = ms0 + d * DAYMS; while (w.S.ms < goal) w.stepMs(Math.min(step, goal - w.S.ms)); const x = stateHash(w); h.push(`${x.save}/${x.text}`); }
        seen.push(h.join(' '));
      }
      const ok = seen.every((x) => x === seen[0]); if (!ok) bad++;
      log(`${ok ? 'same' : 'DIFF'}  ${path.basename(file)}  ${seen[0].split(' ').pop()}`);
    }
    log(bad ? `# ${bad} kept save(s) differ` : `# every kept save lives the same in both (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    return bad ? 1 : 0;
  }

  // ---- hash-only: prove a change bit-identical -------------------------------------------------------------------------------
  if (A['hash-only']) {
    const runs = (A.runs || RUNS).split(','), opts = { frames: +(A.frames ?? 2), roundtrip: !!A.roundtrip, prof: !!A.prof, cache, src, ...(A.checkpoints ? { checkpoints: A.checkpoints.split(',').map(Number) } : {}) };
    const res = { src: M.HASH, dir: M.DIR, at: OUT.at, frames: opts.frames, roundtrip: opts.roundtrip, runs: {} }, t0 = Date.now();
    const show = (r, rows) => { for (const x of rows) log(`s${r.split(':')[0]} w${r.split(':')[1]} d${String(x.day).padStart(3)}  ${x.save}/${x.text}  ${x.bytes}B${x.agree ? '' : `  DIFF frames=${x.frames}${x.rt ? ` rt=${x.rt}` : ''}`}`); };
    if (A.child) { const [s, w, n] = runs[0].split(':').map(Number); if (A.child === 'warm') fixtureText(M, s, w, 0, cache, src); else process.stdout.write(JSON.stringify(hashRun(M, s, w, n, opts))); return 0; }
    log(`# hash-only  src ${M.HASH}  (save sha1 / derived-text sha1; frames=${opts.frames} sim-days in 16..900 ms strides${opts.roundtrip ? ', save/load at half way and fork at three quarters' : ''}${opts.prof ? '; every world with opts.prof on' : ''})`);
    const jobs = Math.max(1, +(A.jobs || 1));
    if (jobs === 1) for (const r of runs) { const [s, w, n] = r.split(':').map(Number); res.runs[r] = hashRun(M, s, w, n, opts); show(r, res.runs[r]); }
    else {
      // each run in a process of its own, `jobs` at a time (the warm worlds are made first, one per process, so two runs never warm the same one)
      const pass = process.argv.slice(2).filter((a) => !/^--(jobs|out|ref|runs)=/.test(a)), fail = [];
      const child = (r, kind = '1') => new Promise((ok) => { const p = spawn(process.execPath, [fileURLToPath(import.meta.url), ...pass, `--runs=${r}`, `--child=${kind}`], { stdio: ['ignore', 'pipe', 'inherit'] }); let o = ''; p.stdout.on('data', (d) => (o += d)); p.on('close', (code) => ok(code ? null : o)); });
      const pool = async (items, fn) => { const q = [...items]; await Promise.all(Array.from({ length: jobs }, async () => { while (q.length) await fn(q.shift()); })); };
      // (the lived-in worlds are warmed first, each in a process of its own, so that no two runs warm the same one)
      await pool([...new Set(runs.map((r) => r.split(':').slice(0, 2).join(':')).filter((k) => +k.split(':')[1]))], (k) => child(`${k}:0`, 'warm'));
      await pool(runs, async (r) => { const txt = await child(r); if (!txt) { fail.push(r); return; } res.runs[r] = JSON.parse(txt); show(r, res.runs[r]); });
      if (fail.length) { log(`# runs failed: ${fail.join(' ')}`); return 2; }
    }
    res.secs = (Date.now() - t0) / 1000;
    const dis = Object.entries(res.runs).flatMap(([r, rows]) => rows.filter((x) => !x.agree).map((x) => `${r}@d${x.day}`));
    log(dis.length ? `# stride patterns disagree at ${dis.join(' ')}: the sim is not stride-independent here` : '# all stride patterns agree');
    let diff = 0;
    if (A.ref) {
      const ref = JSON.parse(fs.readFileSync(A.ref, 'utf8')), rows = (x) => (Array.isArray(x) ? x : Object.entries(x || {}).map(([day, v]) => ({ day: +day, ...v })));
      for (const r of runs) {
        const want = rows(ref.runs[r]); if (!want.length) { log(`# ${r}: not in the reference`); diff++; continue; }
        for (const x of want) { const y = res.runs[r].find((z) => z.day === x.day); if (!y || y.save !== x.save || y.text !== x.text) { diff++; log(`DIFF ${r} d${x.day}: reference ${x.save}/${x.text}, now ${y ? `${y.save}/${y.text}` : 'missing'}`); } }
      }
      log(diff ? `# ${diff} checkpoint(s) differ from ${A.ref}` : `# every checkpoint equals ${A.ref} (source ${M.HASH}, reference ${ref.src})`);
    }
    log(`# ${res.secs.toFixed(0)} s`);
    if (A.out) { fs.writeFileSync(A.out, JSON.stringify(res, null, 1)); log(`# wrote ${A.out}`); }
    return dis.length || diff ? 1 : 0;
  }

  // The cases: [seed, warm days, extra days]. 912 warm days lands in high summer of year 3 (doy 182); +100 is winter (doy 282).
  const CASES = { s1fresh: [1, 0, 0], s7fresh: [7, 0, 0], s13fresh: [13, 0, 0], s7w912: [7, 912, 0], s13w912: [13, 912, 0], s1w912: [1, 912, 0], s7winter: [7, 912, 100], s13winter: [13, 912, 100] };
  const FROM = (A.from ? A.from.split(',') : []).map((f) => { const k = path.basename(f).replace(/\.(save|json)(\.gz)?$/, ''); CASES[k] = { file: path.resolve(f) }; return k; });
  const textOf = (name) => { const c = CASES[name]; if (c.file) return readSave(c.file); const [s, w, p] = c; return fixtureText(M, s, w, p, cache, src); };
  const open = (name, o = {}) => { const c = CASES[name]; return c.file || c[1] || c[2] ? createSim({ state: textOf(name), ...o }) : createSim({ seed: c[0], ...o }); };

  // ---- per sim-day cost ------------------------------------------------------------------------------------------------------
  function days(name, n) {
    const w = open(name), S = w.S, rows = [];
    for (let d = 0; d < n; d++) {
      const pop = S.people.length, seq = S.seq, c0 = cpu(), p0 = pcpu(), t0 = performance.now();
      w.stepMs(DAYMS);
      rows.push({ cpu: cpu() - c0, proc: pcpu() - p0, wall: performance.now() - t0, pop, wakes: S.seq - seq });
    }
    return { rows, pop: S.people.length, animals: S.animals.length };
  }
  function daySection(title, names, n) {
    log(`\n## ${title}: CPU ms per sim-day (stepMs(24 h)), ${REPS} interleaved reps x ${n} days`);
    for (const nm of names) textOf(nm);
    const res = Object.fromEntries(names.map((nm) => [nm, []]));
    for (let r = 0; r < REPS; r++) for (const nm of (r & 1 ? [...names].reverse() : names)) res[nm].push(days(nm, n));
    log('case        | main-thread ms/day, median of reps [min..max] | per-day p50 / p90 / max (day) | ms per person-day | pop start->end | wake requests/day | process/main | wall/main');
    const sec = {};
    for (const nm of names) {
      const reps = res[nm], tot = reps.map((x) => x.rows.reduce((s, r) => s + r.cpu, 0) / n);
      const perDay = reps[0].rows.map((_, d) => med(reps.map((x) => x.rows[d].cpu))), maxD = perDay.indexOf(Math.max(...perDay));
      const pd = reps.map((x) => x.rows.reduce((s, r) => s + r.cpu / Math.max(1, r.pop), 0) / n);
      const wall = med(reps.map((x) => x.rows.reduce((s, r) => s + r.wall, 0) / x.rows.reduce((s, r) => s + r.cpu, 0)));
      const proc = med(reps.map((x) => x.rows.reduce((s, r) => s + r.proc, 0) / x.rows.reduce((s, r) => s + r.cpu, 0)));
      const wakes = med(reps[0].rows.map((r) => r.wakes));
      sec[nm] = { msPerDay: med(tot), min: Math.min(...tot), max: Math.max(...tot), p50: med(perDay), p90: pct(perDay, 0.9), worst: perDay[maxD], worstDay: maxD, msPerPersonDay: med(pd), pop0: reps[0].rows[0].pop, pop1: reps[0].pop, animals: reps[0].animals, wakesPerDay: wakes, procOverMain: proc, wallOverMain: wall, perDay };
      log(`${nm.padEnd(11)} | ${spread(tot).padEnd(32)} | ${f(med(perDay))} / ${f(pct(perDay, 0.9))} / ${f(perDay[maxD])} (d${maxD}) | ${f(med(pd), 3)} | ${reps[0].rows[0].pop}->${reps[0].pop} | ${wakes} | ${f(proc, 2)} | ${f(wall, 2)}`);
    }
    return sec;
  }

  // ---- strides: the page at rate 1 steps one frame's worth of game time per frame ---------------------------------------------
  function strideRun(text, spanMs, frameMs, record = false) {
    const w = createSim({ state: text }), n = Math.round(spanMs / frameMs), S0 = w.S.ms, times = record ? new Float32Array(n) : null; let prev = 0;
    const c0 = cpu(), t0 = performance.now();
    if (record) for (let k = 1; k <= n; k++) { const next = Math.round(k * frameMs), a = performance.now(); w.stepMs(next - prev); times[k - 1] = performance.now() - a; prev = next; }
    else for (let k = 1; k <= n; k++) { const next = Math.round(k * frameMs); w.stepMs(next - prev); prev = next; }
    return { cpu: cpu() - c0, wall: performance.now() - t0, n, times, S0 };
  }
  function timerFloor() { const n = 2e6, t = new Float32Array(n), t0 = performance.now(); for (let i = 0; i < n; i++) { const a = performance.now(); t[i] = performance.now() - a; } return { each: (performance.now() - t0) / n, inner: med(Array.from(t.subarray(0, 2e5))) }; }
  function strideSection(name, spanDays = 2) {
    const text = textOf(name), span = spanDays * DAYMS, reps = Math.min(REPS, 3);
    log(`\n## Strides on ${name}: the same ${spanDays} sim-days stepped in strides of different size (CPU ms total, ${reps} interleaved reps)`);
    const sizes = [['24 h', DAYMS], ['1 h', MS], ['1 s', 1000], ['33.3 ms (30 fps, rate 1)', 1000 / 30], ['16.7 ms (60 fps, rate 1)', 1000 / 60]];
    const res = Object.fromEntries(sizes.map((s) => [s[0], []]));
    for (let r = 0; r < reps; r++) for (const [k, ms] of (r & 1 ? [...sizes].reverse() : sizes)) res[k].push(strideRun(text, span, ms).cpu);
    const big = med(res['24 h']), sec = { strides: {} };
    for (const [k, ms] of sizes) { const n = Math.round(span / ms), c = med(res[k]); sec.strides[k] = { calls: n, cpu: c, perCallUs: n > 2 ? (c - big) / (n - 2) * 1000 : 0 }; log(`  ${k.padEnd(26)} calls ${String(n).padStart(9)}  cpu ${spread(res[k]).padEnd(24)} -> fixed overhead per call ${n > 2 ? f((c - big) / (n - 2) * 1000, 3) + ' us' : '-'}`); }
    return sec;
  }
  // Per-frame cost at rate 1 and at every speed: `days` sim-days in frames of (1000/fps)*rate ms, each frame timed.
  const tickOf = (S0, frameMs, i) => { const a = S0 + Math.round(i * frameMs), b = S0 + Math.round((i + 1) * frameMs), hr = Math.floor(b / MS) > Math.floor(a / MS) ? Math.floor(b / MS) : -1; return hr < 0 ? '' : hr % 24 === 5 ? 'daily 05:00' : 'hourly'; };
  function frameStats(times, S0, frameMs, overhead, cands = 150) {
    const n = times.length; let sum = 0, mx = 0, mi = 0; for (let i = 0; i < n; i++) { sum += times[i]; if (times[i] > mx) { mx = times[i]; mi = i; } }
    const sorted = Float32Array.from(times).sort(), q = (x) => sorted[Math.min(n - 1, Math.floor(x * n))];
    // candidates for the worst frames: the slowest by wall clock (some only the machine taking the CPU away) and every frame with an hour tick
    const idx = new Set(Array.from(times.keys()).sort((a, b) => times[b] - times[a]).slice(0, cands));
    for (let i = 0; i < n; i++) if (tickOf(S0, frameMs, i)) idx.add(i);
    const top = [...idx].map((i) => ({ i, wall: +(times[i] - overhead).toFixed(3), at: hhmm(S0 + Math.round((i + 1) * frameMs)), tick: tickOf(S0, frameMs, i) }));
    return { frames: n, mean: sum / n - overhead, p50: q(0.5) - overhead, p90: q(0.9) - overhead, p99: q(0.99) - overhead, p999: q(0.999) - overhead, max: mx - overhead, maxAt: hhmm(S0 + Math.round((mi + 1) * frameMs)), top };
  }
  // The worst frames measured again: load the start, one big stride to each candidate frame's start, time only that frame.
  function replay(text, frameMs, idx, passes = 5) {
    const order = [...idx].sort((a, b) => a - b), got = new Map(order.map((i) => [i, []]));
    for (let pass = 0; pass <= passes; pass++) {
      const w = createSim({ state: text }); let at = 0;
      for (const i of order) {
        const a = Math.round(i * frameMs), b = Math.round((i + 1) * frameMs);
        if (a > at) { w.stepMs(a - at); at = a; }
        const t0 = performance.now(); w.stepMs(b - at); const c = performance.now() - t0; at = b;
        if (pass) got.get(i).push(c);
      }
    }
    return new Map([...got].map(([i, v]) => [i, { min: Math.min(...v), med: med(v) }]));
  }
  function ratesSection(name, spanDays, fps, rates = SPEEDS) {
    const text = textOf(name), span = spanDays * DAYMS, base = 1000 / fps, fl = timerFloor();
    log(`\n## Frames on ${name}: ${spanDays} sim-days at ${fps} fps, every SPEED. Mean = main-thread CPU / frames; p99 from wall time per frame;`);
    log('   worst frames: candidates (150 slowest by wall + every frame with an hour tick) replayed, least of 5 passes. potato = x6 (budget 33.3 ms), laptop = x4 at 60 fps');
    log('rate | frames  | mean ms  | p99 ms | worst 4 replayed ms (day hh:mm:ss, tick)                                  | potato mean / worst ms | of 33 ms: mean / worst | sim ms per real s | laptop share');
    const sec = { fps, timerNs: fl.inner * 1e6, rates: {} };
    for (const r of rates) {
      const frameMs = base * r, run = strideRun(text, span, frameMs, true), st = frameStats(run.times, run.S0, frameMs, fl.inner);
      const rep = replay(text, frameMs, st.top.map((t) => t.i));
      for (const t of st.top) { const x = rep.get(t.i); t.min = +x.min.toFixed(3); t.med = +x.med.toFixed(3); }
      const worst = st.top.sort((a, b) => b.min - a.min); st.worst = worst[0].min; st.worstAt = worst[0].at; st.worstTick = worst[0].tick;
      const ticks = st.top.filter((t) => t.tick); st.hourlyMed = med(ticks.filter((t) => t.tick === 'hourly').map((t) => t.min)); st.dailyMax = Math.max(0, ...ticks.filter((t) => t.tick === 'daily 05:00').map((t) => t.min));
      st.cpuTotal = run.cpu; st.cpuPerFrame = run.cpu / run.n; st.simMsPerRealSec = st.cpuPerFrame * fps; st.worstList = worst.slice(0, 12); delete st.top; sec.rates[r] = st;
      log(`${String(r).padStart(4)} | ${String(st.frames).padStart(7)} | ${f(st.cpuPerFrame, 4).padStart(8)} | ${f(st.p99, 3).padStart(6)} | ${worst.slice(0, 4).map((t) => `${f(t.min, 2)} (${t.at.slice(1)}${t.tick ? ' ' + t.tick.split(' ')[0] : ''})`).join(', ').padEnd(74)} | ${f(st.cpuPerFrame * 6, 3)} / ${f(st.worst * 6, 1)} | ${f(st.cpuPerFrame * 6 / 33.3 * 100, 2)}% / ${f(st.worst * 6 / 33.3 * 100, 0)}% | ${f(st.simMsPerRealSec, 2)} | ${f(st.simMsPerRealSec * 4 / 1000 * 100, 2)}%`);
      log(`       hour ticks: median ${f(st.hourlyMed, 2)} ms, 05:00 tick ${f(st.dailyMax, 2)} ms`);
    }
    const r1 = sec.rates[rates[0]]; log(`  rate ${rates[0]}, worst frames (replayed: least / median of 5 passes, ms): ${r1.worstList.map((t) => `${f(t.min, 2)}/${f(t.med, 2)} @${t.at}${t.tick ? ' [' + t.tick + ']' : ''}`).join('; ')}`);
    return sec;
  }

  // ---- save, load, fork, the keeper's clone -----------------------------------------------------------------------------------
  function saveSection() {
    log(`\n## Save and load (median of ${REPS})`);
    log('state        | save() ms | text KB | load ms | fork ms | structuredClone(S) ms (IndexedDB put) | v8.serialize ms / KB');
    const sec = {};
    for (const nm of ['s7fresh', 's7w912', 's13w912', 's7winter']) {
      const text = CASES[nm][1] ? textOf(nm) : (() => { const w = createSim({ seed: CASES[nm][0] }); w.stepMs(60 * DAYMS); return w.save(); })();
      const w = createSim({ state: text }), m = { save: [], load: [], fork: [], clone: [], ser: [] }; let bytes = 0, sbytes = 0;
      for (let r = 0; r < REPS; r++) {
        let t = performance.now(); const s = w.save(); m.save.push(performance.now() - t); bytes = s.length;
        t = performance.now(); createSim({ state: s }); m.load.push(performance.now() - t);
        t = performance.now(); w.fork(); m.fork.push(performance.now() - t);
        t = performance.now(); structuredClone(w.S); m.clone.push(performance.now() - t);
        t = performance.now(); const b = v8.serialize(w.S); m.ser.push(performance.now() - t); sbytes = b.length;
      }
      const label = nm === 's7fresh' ? 's7 day 60' : nm;
      sec[label] = { save: med(m.save), bytes, load: med(m.load), fork: med(m.fork), clone: med(m.clone), ser: med(m.ser), serBytes: sbytes, pop: w.S.people.length };
      log(`${label.padEnd(12)} | ${f(med(m.save)).padStart(9)} | ${String(Math.round(bytes / 1024)).padStart(7)} | ${f(med(m.load)).padStart(7)} | ${f(med(m.fork)).padStart(7)} | ${f(med(m.clone)).padStart(8)} | ${f(med(m.ser))} / ${Math.round(sbytes / 1024)}`);
    }
    const g = []; for (let r = 0; r < REPS; r++) { const t = performance.now(); createSim({ seed: 7 }); g.push(performance.now() - t); }
    sec.newWorld = med(g); log(`  createSim({seed: 7}) (generate a new valley): ${spread(g)} ms`);
    return sec;
  }

  // ---- heap and GC over a long run ----------------------------------------------------------------------------------------------
  function heapSection(seed, total, chunk) {
    log(`\n## Heap and GC: seed ${seed} from a fresh valley, ${total} days in ${chunk}-day chunks (v8.GCProfiler${global.gc ? ', retained heap after a full gc' : '; run with --expose-gc for retained heap'})`);
    log('days | cpu ms/day | alloc MB/day | GCs (scav/mark) | GC pause ms/day | heap used MB | save KB | people animals events tales');
    const w = createSim({ seed }), S = w.S, sec = { rows: [] };
    for (let d = 0; d < total; d += chunk) {
      const n = Math.min(chunk, total - d), p = new v8.GCProfiler(); if (global.gc) global.gc();
      const h0 = v8.getHeapStatistics().used_heap_size; p.start(); const c0 = cpu();
      for (let k = 0; k < n; k++) w.stepMs(DAYMS);
      const c = cpu() - c0, st = p.stop().statistics; let alloc = 0, last = h0, pause = 0, sc = 0, mk = 0;
      for (const e of st) { alloc += Math.max(0, e.beforeGC.heapStatistics.usedHeapSize - last); last = e.afterGC.heapStatistics.usedHeapSize; pause += e.cost / 1000; if (/^(Scavenge|MinorMark)/.test(e.gcType)) sc++; else mk++; }
      alloc += Math.max(0, v8.getHeapStatistics().used_heap_size - last);
      if (global.gc) global.gc(); const used = v8.getHeapStatistics().used_heap_size, sv = w.save().length;
      const row = { day: d + n, cpuPerDay: c / n, allocMBPerDay: alloc / n / 1048576, scav: sc, mark: mk, pausePerDay: pause / n, heapMB: used / 1048576, saveKB: sv / 1024, people: S.people.length, animals: S.animals.length, events: S.events.length, tales: S.tales.length };
      sec.rows.push(row);
      log(`${String(d + n).padStart(4)} | ${f(c / n).padStart(10)} | ${f(alloc / n / 1048576, 2).padStart(12)} | ${sc}/${mk} | ${f(pause / n, 2)} | ${f(used / 1048576, 1)} | ${Math.round(sv / 1024)} | ${row.people} ${row.animals} ${row.events} ${row.tales}`);
    }
    return sec;
  }
  // Allocation per sim-day on a lived-in world (GC profiler: what the young generation had to sweep).
  function allocSection(names, n) {
    log(`\n## Allocation per sim-day (v8.GCProfiler over ${n} days after a 1-day warm-up)`);
    const sec = {};
    for (const nm of names) {
      const w = open(nm); w.stepMs(DAYMS); if (global.gc) global.gc();
      const p = new v8.GCProfiler(), h0 = v8.getHeapStatistics().used_heap_size; p.start(); for (let d = 0; d < n; d++) w.stepMs(DAYMS);
      const st = p.stop().statistics; let alloc = 0, last = h0, pause = 0; for (const e of st) { alloc += Math.max(0, e.beforeGC.heapStatistics.usedHeapSize - last); last = e.afterGC.heapStatistics.usedHeapSize; pause += e.cost / 1000; }
      alloc += Math.max(0, v8.getHeapStatistics().used_heap_size - last);
      sec[nm] = { allocMBPerDay: alloc / n / 1048576, gcPausePerDay: pause / n, gcs: st.length / n };
      log(`  ${nm.padEnd(10)} ${f(alloc / n / 1048576, 1)} MB/day, ${f(st.length / n, 1)} GCs/day, GC pause ${f(pause / n, 2)} ms/day`);
    }
    return sec;
  }

  // ---- what the page asks of the sim every frame -----------------------------------------------------------------------------
  function apiSection(name) {
    const w = createSim({ state: textOf(name) }), S = w.S, at = [0, 0, -1], n = 20000; let sink = 0;
    for (let i = 0; i < 2000; i++) { w.calendar(); w.sun(); }
    const t0 = performance.now(); for (let i = 0; i < n; i++) { const c = w.calendar(), s = w.sun(); sink += c.day + s.h; } const cal = (performance.now() - t0) / n;
    const t1 = performance.now(); for (let i = 0; i < n / 10; i++) { for (const p of S.people) { w.pos(p, at); sink += at[0]; } for (const a of S.animals) { w.pos(a, at); sink += at[0]; } } const pos = (performance.now() - t1) / (n / 10);
    log(`\n## What the page reads from the sim each frame (${name}: ${S.people.length} people, ${S.animals.length} animals)`);
    log(`  calendar() + sun(): ${f(cal * 1000, 2)} us/frame;  pos() for every person and animal: ${f(pos * 1000, 1)} us/frame  (sink ${sink > 0 ? '+' : '-'})`);
    return { calSun: cal, posAll: pos, people: S.people.length, animals: S.animals.length };
  }

  // ---- time by domain (opts.prof) -----------------------------------------------------------------------------------------
  // Each case lived with the profile on and off, interleaved. The profile's own cost (two clock reads at each call from one
  // domain into another) is the profiled step less the unprofiled one; it is shared out half to each side of every such
  // call and taken off, and what is left is scaled to the unprofiled step, so the domains add up to it.
  function domainSection(names, n) {
    if (!createSim({ seed: 1, prof: true }).C.prof) { log('\n## Time by domain: this sim takes no opts.prof (build 24 and before), skipped'); return null; }
    const reps = Math.min(REPS, 3);
    log(`\n## Time by domain (opts.prof): ms per person per sim day, ${reps} interleaved reps of ${n} days each with the profile on and off; (share of the step)`);
    for (const nm of names) textOf(nm);
    const sec = {}, run = (nm, prof) => { const w = open(nm, { prof }), S = w.S; let pd = 0; const t0 = performance.now(); for (let d = 0; d < n; d++) { pd += S.people.length; w.stepMs(DAYMS); } return { wall: performance.now() - t0, pd, rep: prof ? w.C.prof.report() : null }; };
    for (const nm of names) {
      const on = [], off = [];
      for (let r = 0; r < reps; r++) for (const prof of (r & 1 ? [true, false] : [false, true])) (prof ? on : off).push(run(nm, prof));
      const U = med(off.map((x) => x.wall)), pick = on.slice().sort((a, b) => a.rep.total - b.rep.total)[on.length >> 1], R = pick.rep, pd = pick.pd;
      const doms = [...new Set([...Object.keys(R.ms), ...Object.keys(R.calls)])], T = doms.reduce((a, d) => a + (R.calls[d] || 0), 0);
      const c = T ? Math.max(0, (R.total - U) / T) : 0, raw = Object.fromEntries(doms.map((d) => [d, Math.max(0, (R.ms[d] || 0) - ((R.calls[d] || 0) + (R.out[d] || 0)) * c / 2)]));
      const sum = Object.values(raw).reduce((a, b) => a + b, 0) || 1, k = U / sum;
      const rows = {}; for (const d of doms) rows[d] = { msPerPersonDay: raw[d] * k / pd, share: raw[d] / sum, callsPerDay: (R.calls[d] || 0) / n, drawsPerDay: (R.draws[d] || 0) / n, rawMs: R.ms[d] || 0 };
      sec[nm] = { days: n, personDays: pd, msPerPersonDay: U / pd, profiledMsPerPersonDay: R.total / pd, overhead: R.total / U - 1, perCallUs: c * 1000, shareSum: Object.values(rows).reduce((a, r) => a + r.share, 0), domains: rows };
    }
    const order = [...DOMAIN_ORDER, ...new Set(names.flatMap((nm) => Object.keys(sec[nm].domains)).filter((d) => !DOMAIN_ORDER.includes(d)))];
    log(`domain     | ${names.map((nm) => nm.padEnd(22)).join(' | ')}`);
    for (const d of order) { if (!names.some((nm) => sec[nm].domains[d])) continue; log(`${d.padEnd(10)} | ${names.map((nm) => { const r = sec[nm].domains[d]; return (r ? `${f(r.msPerPersonDay, 3)} (${f(r.share * 100, 1)}%)` : '-').padEnd(22); }).join(' | ')}`); }
    log(`total      | ${names.map((nm) => `${f(sec[nm].msPerPersonDay, 3)} (${f(sec[nm].shareSum * 100, 1)}%)`.padEnd(22)).join(' | ')}`);
    log(`profiled   | ${names.map((nm) => `${sec[nm].overhead < 0 ? '' : '+'}${f(sec[nm].overhead * 100, 0)}%, ${f(sec[nm].perCallUs, 2)} us a call`.padEnd(22)).join(' | ')}`);
    if (names.some((nm) => sec[nm].overhead < 0)) log('  (a profiled run faster than the unprofiled ones: the machine was busy, so take these figures as rough)');
    log(`  (calls into each domain per sim day: ${names.map((nm) => `${nm} ${order.filter((d) => sec[nm].domains[d]?.callsPerDay).map((d) => `${d} ${Math.round(sec[nm].domains[d].callsPerDay)}`).join(', ')}`).join('; ')})`);
    log(`  (draws on the dice per sim day: ${names.map((nm) => `${nm} ${order.filter((d) => sec[nm].domains[d]?.drawsPerDay).map((d) => `${d} ${Math.round(sec[nm].domains[d].drawsPerDay)}`).join(', ')}`).join('; ')})`);
    return sec;
  }

  // ---- save bytes: head and land -----------------------------------------------------------------------------------------
  function bytesSection(names) {
    log('\n## Save bytes: the head (everything but the land) and the land (its arrays, runs written as runs), KB; gzip KB; the largest parts');
    log('world        | save KB | head KB | land KB | gzip KB | head: the largest keys (KB)                                  | land: each array (KB)');
    const sec = {}, worlds = [['s7 day 60', () => { const w = createSim({ seed: 7 }); w.stepMs(60 * DAYMS); return w.save(); }], ...names.map((nm) => [nm, () => textOf(nm)])];
    for (const [label, get] of worlds) {
      const text = get(), o = JSON.parse(text), land = JSON.stringify(o.land).length, gz = zlib.gzipSync(text).length;
      const keys = Object.keys(o).filter((k) => k !== 'land').map((k) => [k, JSON.stringify(o[k]).length]).sort((a, b) => b[1] - a[1]);
      const arrays = Object.keys(o.land).map((k) => [k, JSON.stringify(o.land[k]).length]);
      sec[label] = { bytes: text.length, head: text.length - land, land, gzip: gz, keys: Object.fromEntries(keys), arrays: Object.fromEntries(arrays), pop: (o.people || []).length };
      log(`${label.padEnd(12)} | ${f(text.length / 1024, 0).padStart(7)} | ${f((text.length - land) / 1024, 0).padStart(7)} | ${f(land / 1024, 0).padStart(7)} | ${f(gz / 1024, 0).padStart(7)} | ${keys.slice(0, 6).map(([k, b]) => `${k} ${f(b / 1024, 0)}`).join(', ').padEnd(60)} | ${arrays.map(([k, b]) => `${k} ${f(b / 1024, 0)}`).join(', ')}`);
    }
    return sec;
  }

  // ---- a year skipped, and catch-up ----------------------------------------------------------------------------------------
  // The page lives through a skip, and through time owed after an absence, a minute at a time (saga.js leap and repay); a
  // skip watched stops at every midnight of its last ten days. Year-skip: a fresh valley's first year so. Catch-up: a
  // lived world's days owed paid a minute at a time, as CPU seconds per sim year, and against the same days in day strides.
  function skipSection(skipCase, owedCase, owedDays) {
    log(`\n## A year skipped and time owed: main-thread CPU`);
    const w = open(skipCase), S = w.S, until = S.ms + 365 * DAYMS, p0 = S.people.length; let c0 = cpu(), n = 0;
    while (S.ms < until) { const mid = (Math.floor(S.ms / DAYMS) + 1) * DAYMS, mark = mid < until && until - mid <= 10 * DAYMS; w.stepMs(Math.min((mark ? mid : until) - S.ms, 60000)); n++; }
    const year = (cpu() - c0) / 1000;
    log(`  year-skip: ${skipCase}, a year in ${n} strides of a minute (midnights of the last ten days stopped at): ${f(year, 1)} s, ${p0} -> ${S.people.length} people`);
    const minute = [], day = [];
    for (let r = 0; r < Math.min(REPS, 3); r++) for (const k of (r & 1 ? ['d', 'm'] : ['m', 'd'])) {
      const x = open(owedCase), goal = x.S.ms + owedDays * DAYMS; c0 = cpu();
      if (k === 'm') { while (x.S.ms < goal) x.stepMs(Math.min(60000, goal - x.S.ms)); minute.push(cpu() - c0); } else { for (let d = 0; d < owedDays; d++) x.stepMs(DAYMS); day.push(cpu() - c0); }
    }
    const perYear = med(minute) / owedDays * 365 / 1000, over = med(minute) / med(day);
    log(`  catch-up: ${owedCase}, ${owedDays} days owed paid a minute at a time: ${f(med(minute) / owedDays, 1)} ms per sim day = ${f(perYear, 1)} s per sim year owed; ${f(over, 2)}x the same days in day strides (${f(med(day) / owedDays, 1)} ms per day)`);
    // The 05:00 pass (every person's day planned, and the villages' round): the two seconds across 05:00 against the two
    // across 04:00, on each of owedDays days, in one world lived on between them (wall clock: too short for CPU ticks).
    const x = open(owedCase), H = DAYMS / 24, five = [], four = [], day0 = Math.floor(x.S.ms / DAYMS) * DAYMS;
    const span = (at) => { while (x.S.ms < at - 1000) x.stepMs(Math.min(DAYMS, at - 1000 - x.S.ms)); const t0 = performance.now(); x.stepMs(2000); return performance.now() - t0; };
    for (let d = 1; d <= owedDays; d++) { four.push(span(day0 + d * DAYMS + 4 * H)); five.push(span(day0 + d * DAYMS + 5 * H)); }
    log(`  the 05:00 pass: ${owedCase}, ${f(med(five), 2)} ms (median of ${owedDays} days; worst ${f(Math.max(...five), 2)}), against ${f(med(four), 2)} ms for the same two seconds at 04:00`);
    return { yearSkip: { case: skipCase, secs: year, strides: n, pop0: p0, pop1: S.people.length }, catchUp: { case: owedCase, days: owedDays, msPerDay: med(minute) / owedDays, secsPerYear: perYear, dayStrideMsPerDay: med(day) / owedDays, ratio: over }, fivePass: { case: owedCase, days: owedDays, ms: med(five), worst: Math.max(...five), at4: med(four) } };
  }

  // ---- JavaScriptCore, through bun --------------------------------------------------------------------------------------------
  // The same days lived in bun (a process of its own, run after V8's, never beside it), from the same saved worlds.
  if (A.child === 'jsc') {
    const out = {}; for (const spec of (A.jcases || '').split(',').filter(Boolean)) { const [nm, nd] = spec.split(':'), n = +nd, reps = [];
      for (let r = 0; r < Math.min(REPS, 3); r++) reps.push(days(nm, n));
      const tot = reps.map((x) => x.rows.reduce((a, r) => a + r.cpu, 0) / n), pd = reps.map((x) => x.rows.reduce((a, r) => a + r.cpu / Math.max(1, r.pop), 0) / n);
      out[nm] = { days: n, msPerDay: med(tot), msPerPersonDay: med(pd), pop0: reps[0].rows[0].pop, pop1: reps[0].pop }; }
    process.stdout.write(JSON.stringify({ engine: typeof Bun !== 'undefined' ? `bun ${Bun.version} (JavaScriptCore)` : process.version, cases: out })); return 0;
  }
  function jscSection(v8rows) {
    const bun = A.jsc === '1' ? '/root/.bun/bin/bun' : A.jsc, specs = Object.entries(v8rows).map(([nm, x]) => `${nm}:${x.days}`);
    log(`\n## JavaScriptCore (${bun}): the same cases, ms per person per sim day (main thread), median of ${Math.min(REPS, 3)} reps; JSC lives a world like V8's, not the same one`);
    const pass = process.argv.slice(2).filter((a) => !/^--(jsc|json|only|child|jcases)\b/.test(a));
    const r = spawnSync(bun, [fileURLToPath(import.meta.url), ...pass, '--child=jsc', `--jcases=${specs.join(',')}`, `--cache=${cache}`, `--dir=${M.DIR}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
    if (r.status !== 0) { log(`  bun failed (${r.error ? r.error.message : `exit ${r.status}`}): ${(r.stderr || '').trim().split('\n').slice(-3).join(' / ')}`); return { error: r.error ? r.error.message : r.stderr }; }
    const got = JSON.parse(r.stdout); log(`  ${got.engine}`);
    log('case        | V8 ms/person-day | JSC ms/person-day | JSC / V8 | V8 ms/day | JSC ms/day');
    for (const [nm, x] of Object.entries(v8rows)) { const j = got.cases[nm]; if (!j) continue; x.jsc = j; log(`${nm.padEnd(11)} | ${f(x.msPerPersonDay, 3).padStart(16)} | ${f(j.msPerPersonDay, 3).padStart(17)} | ${f(j.msPerPersonDay / x.msPerPersonDay, 2).padStart(8)} | ${f(x.msPerDay).padStart(9)} | ${f(j.msPerDay).padStart(10)}`); }
    return got;
  }

  if (A.golden) {
    const { goldenCheck } = await import(pathToFileURL(path.join(HERE, 'fixtures.mjs')).href);
    const res = await goldenCheck(M, { log, jobs: +(A.jobs || 3) });
    if (A.json) fs.writeFileSync(A.json, JSON.stringify(res, null, 1));
    return res.ok ? 0 : 1;
  }

  log(`# Emberwick Saga sim bench  src ${M.HASH}${src !== M.HASH ? ` (worlds warmed by ${src})` : ''}  node ${process.version}  ${OUT.at}  times are main-thread CPU unless marked`);
  if (A.strides) {
    const nm = A.case || 's7w912';
    OUT.strides = strideSection(nm, +(A.days || 2));
    OUT.rates = ratesSection(nm, +(A.days || 2), +(A.fps || 30));
  } else {
    if (want('fresh')) OUT.fresh = daySection('Fresh valleys, days 0-60', ['s1fresh', 's7fresh', 's13fresh'], +(A.freshDays || 60));
    if (want('lived')) OUT.lived = daySection('Lived-in villages (912 warm days, high summer of year 3), next 30 days', ['s7w912', 's13w912'], +(A.livedDays || 30));
    if (FROM.length && (want('fresh') || want('lived'))) OUT.from = daySection(`Saved worlds (--from), next ${+(A.livedDays || 30)} days`, FROM, +(A.livedDays || 30));
    if (A.jsc) { const rows = {}; for (const sec of [OUT.fresh, OUT.lived, OUT.from]) for (const [nm, x] of Object.entries(sec || {})) rows[nm] = { days: x.perDay.length, msPerDay: x.msPerDay, msPerPersonDay: x.msPerPersonDay }; OUT.jsc = jscSection(rows); }
    if (want('domains')) OUT.domains = domainSection(A.cases ? A.cases.split(',') : ['s7fresh', 's7w912', 's13w912', ...FROM], +(A.domainDays || 10));
    if (want('bytes')) OUT.bytes = bytesSection(['s7w912', 's13w912', 's7winter', ...FROM]);
    if (want('skip')) OUT.skip = skipSection(A.skipCase || 's7fresh', A.owedCase || 's7w912', +(A.owedDays || 10));
    if (want('winter')) OUT.winter = daySection('Lived-in winter (912+100 days, doy 282), next 30 days', ['s7winter', 's13winter'], +(A.livedDays || 30));
    if (want('alloc')) OUT.alloc = allocSection(['s7w912', 's13w912'], +(A.allocDays || 5));
    if (want('stride')) OUT.strides = strideSection(A.case || 's7w912', +(A.days || 2));
    if (want('rates')) OUT.rates = ratesSection(A.case || 's7w912', +(A.days || 2), +(A.fps || 30), A.rates ? A.rates.split(',').map(Number) : SPEEDS);
    if (want('save')) OUT.save = saveSection();
    if (want('api')) OUT.api = apiSection(A.case || 's7w912');
    if (want('heap')) OUT.heap = heapSection(+(A.heapSeed || 1), +(A.heapDays || 365), +(A.chunk || 30));
  }
  if (A.json) { fs.writeFileSync(A.json, JSON.stringify(OUT, (k, v) => (v instanceof Float32Array ? undefined : v), 1)); log(`\n(wrote ${A.json})`); }
  return 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((code) => process.exit(code), (e) => { console.error(e); process.exit(3); });
