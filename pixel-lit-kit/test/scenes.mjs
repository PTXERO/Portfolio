#!/usr/bin/env node
// Forced scenes: the Emberwick Saga's villagers put in one exact situation and held to what follows, in seconds, instead
// of living weeks of the world's time and hoping it comes up. Each scene is staged in a world through the sim's own state
// and functions (test/scenes/api.mjs), lives a few minutes of the world's time, and is checked two ways: by its own
// expectations, and by every rule of the honesty checker (test/honest.mjs, hooked to the scene's world as it hooks a
// lived run): any HARD break (a line that is false, or claims what they could not know) fails the scene.
//
// Run from the pixel-lit-kit folder:
//   node test/scenes.mjs                     every scene, in parallel (one process each)
//   options: [--only=a,b] [--list] [--jobs=N (default: the cores)] [--json=out.json] [--quiet] [--verbose] [--dir=D] [--cache=D]
//            [--timeout=S (each scene, default 300; one at a time, --jobs=1, there is none)]
//   --only     just these scenes (by name)          --list     name each scene and what it proves, and exit
//   --verbose  every check of every scene, not only the failing ones
//   --dir      the sim to run them against (default demo/saga): a copy with a bug put in, to see the scene that covers it
//              catch it; staged in the same pinned kept worlds (see base below). --cache: where those are (default
//              test/.honest-cache)
// One line per scene: pass, FAIL, KNOWN (shows a known open bug, as expected, and nothing else fails), FIXED (a known bug
// no longer shows: clear its `known`), or ERROR (the scene could not be staged, or took longer than --timeout seconds,
// default 300), with the time it took. Exit 1 on any FAIL or ERROR, 2 on a scene name there is no scene for.
//
// Writing a scene: a module in test/scenes/<name>.mjs whose default export is a plain object:
//   export default {
//     name: 'pot-empty',
//     about: 'One sentence: what it proves, and which rule or known issue it covers.',
//     base: 7,                    // a fresh world of this seed (well under a second: eleven people round a bare hearth, no
//                                 // roofs, day 0, 06:00, spring), or a kept lived-in world by name: 's1_w912' (seed 1, its
//                                 // third summer: two villages, roofs, children) or 's1_w1010' (the same, its third winter);
//                                 // pinned in test/.honest-cache as <name>.save, so that it stays the same world (with the
//                                 // same people) when the sim changes: see world() in api.mjs
//     setup(api) { ... },         // stage it: who is where, the hour, the weather, the store; keep what check needs on api.my
//     minutes: 20,                // then the world lives this many minutes, a look at everyone every ten seconds
//     check(api) { return [[label, pass, detail], ...]; },
//     known: 'medium 1: ...',     // optional: a scene showing a known open bug. Mark the checks that show it with a fourth
//                                 // element 'known' ([label, pass, detail, 'known']), or name the honesty rules whose HARD
//     knownRules: ['named-near'], // breaks are it. Reported KNOWN while only those fail, FIXED once they pass (clear its
//   };                            // known then); any other check failing is a FAIL, as in any scene
// Prefer a fresh world with people placed over a lived one; one situation a scene, with its own expectations; and say
// in check what the rule under test was given to read (api.rule(id).looks), so a scene cannot pass by never showing it.
// The same scene gives the same result every run: nothing may read a clock or draw a random number outside the sim's
// own seeded dice (api.luck moves those, and only those, when chance must fall one way).
//
// The helpers (api, see test/scenes/api.mjs for each one's details):
//   people  find(role, {village, awake, out, home, not, f}) one(role, ...) (roles: adult, elder, grown, child (walks,
//           under 7: plays), toddler (under 5: plays by its carer), youth, baby, healer (best first), any), person(name|id),
//           household(p), friends() (the pair who like each other best), like(a, b, to), village(p|id), villages(),
//           hearth(v), home(p), door(b), near(p, r), seated(v) (at the fire, as its lines count), pos(p), dist(a, b)
//   placing place(p, where, {secs, say, at, caller}) now, send(p, where, ...) walking there; where: [x, z], 'fire',
//           'door', 'doorway', 'indoors', 'asleep'. plan(p, kind, steps, say) (a plan of the sim's own steps),
//           decide(p) (think again now), choose(p, label) (their own choice made that one, when the dice allow it)
//   the hour clock(h, {doy}), step(min), until(fn, max), at(min, fn), each(fn), look(), settle(), now(), minute()
//   the world needs(p, {food, thirst, warm, rest, social, tales}), weather('rain'|'snow'|'storm'|'clear', {temp, hold}),
//           store(v, {water, wood, stew, food, ...}), pot(v, n), fire(v, on, fuel), food(v), foodDays(v)
//   happenings festival(v, {in, tale}), famine(v), theft(v, {thief, caught}), trader(v, {tale}), star(x, z), wolves(x, z, {stalk}),
//           incident(fn), build(p, {kind}), die(p), wound(p, sev), fever(p, sev), luck(fn, ok, tries)
//   reading line(p), lines(p) (each line seen at a look), said(p, re), mind(p) (thoughts since the scene began),
//           thought(p, re), why(p), events(type), rule(id) ({looks, bad}), breaks() (HARD breaches), expect(label, ok, detail)
import path from 'path';
import fs from 'fs';
import os from 'os';
import { spawn } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SCENES = path.join(HERE, 'scenes');
const arg = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1']; }));
const say = (...a) => { if (!arg.quiet) console.log(...a); };
// (read by test/scenes/api.mjs and test/honest.mjs when imported, here and in each scene's own process)
if (arg.dir) process.env.SAGA_DIR = path.resolve(arg.dir);
if (arg.cache) process.env.SAGA_CACHE = path.resolve(arg.cache);
const all = fs.readdirSync(SCENES).filter((f) => f.endsWith('.mjs') && f !== 'api.mjs').map((f) => f.slice(0, -4)).sort();
const load = async (name) => (await import(pathToFileURL(path.join(SCENES, `${name}.mjs`)).href)).default;

// one scene, in this process
async function runScene(name) {
  const A = await import(pathToFileURL(path.join(SCENES, 'api.mjs')).href);
  const sc = await load(name), t0 = process.hrtime.bigint(), out = { name, about: sc.about, known: sc.known || '', base: sc.base, checks: [], breaks: [] };
  try {
    if (sc.name !== name) throw new Error(`the scene in ${name}.mjs calls itself ${sc.name}`);
    const w = A.world(sc.base), chk = A.watch(w, { seed: typeof sc.base === 'number' ? sc.base : 0 }), api = A.makeApi(w, chk);
    sc.setup(api); api.begin(); api.step(sc.minutes || 0);
    const mine = sc.check(api) || [];
    out.checks = [...api.results, ...mine].map(([label, pass, detail, known]) => [label, !!pass, detail == null ? '' : String(detail), known === 'known' ? 'known' : '']);
    out.breaks = api.breaks().map((b) => ({ rule: b.rule, n: b.n, ex: b.ex.slice(0, 2).map((e) => `${e.when}, ${e.who}: "${e.line}" -- ${e.truth}`) }));
    // (the HARD breaks of a known scene's knownRules are its known bug; any other is a failure, in a known scene as in any)
    const kr = new Set(sc.knownRules || []), brk = (l) => l.map((b) => `${b.rule} x${b.n}: ${b.ex[0] || ''}`).join(' | ');
    const other = out.breaks.filter((b) => !kr.has(b.rule)), knownBreaks = out.breaks.filter((b) => kr.has(b.rule));
    out.checks.push([`no HARD break of the honesty rules${kr.size ? ` (but ${[...kr].join(', ')})` : ''}`, !other.length, brk(other), '']);
    if (kr.size) out.checks.push([`no HARD break of ${[...kr].join(', ')}`, !knownBreaks.length, brk(knownBreaks), 'known']);
    if (chk.run.errors.length) out.checks.push(['the honesty checker ran without error', false, chk.run.errors[0].split('\n').slice(0, 3).join(' '), '']);
    const failing = out.checks.filter((c) => !c[1]), unknown = failing.filter((c) => !sc.known || c[3] !== 'known');
    out.status = !failing.length ? (sc.known ? 'FIXED' : 'pass') : unknown.length ? 'FAIL' : 'KNOWN';
  } catch (e) { out.status = 'ERROR'; out.error = String(e && e.stack || e).split('\n').slice(0, 4).join('\n'); }
  out.secs = Number(process.hrtime.bigint() - t0) / 1e9;
  return out;
}

if (arg.one) { const r = await runScene(arg.one); process.stdout.write(`\n@@SCENE@@${JSON.stringify(r)}\n`); process.exit(0); }

const pickd = arg.only ? arg.only.split(',').filter(Boolean) : all;
for (const n of pickd) if (!all.includes(n)) { console.error(`no scene called ${n} (there are: ${all.join(', ')})`); process.exit(2); }
if (arg.list) {
  for (const n of pickd) { const sc = await load(n); console.log(`${n}${sc.known ? ' [known]' : ''}\n    ${sc.about}`); }
  process.exit(0);
}

// the kept lived-in worlds the scenes start from, made first (once) so that parallel scenes do not each live them
const A = await import(pathToFileURL(path.join(SCENES, 'api.mjs')).href);
for (const base of new Set(await Promise.all(pickd.map(async (n) => (await load(n)).base)))) {
  const f = A.keptFile(base); if (!f || fs.existsSync(f)) continue;
  say(`  pinning ${base} as ${path.relative(process.cwd(), f)}${fs.existsSync(A.livedFile(base)) ? '' : ': living it first, a few minutes'}`); A.world(base);
}

const jobs = Math.max(1, Math.min(+(arg.jobs ?? os.availableParallelism?.() ?? os.cpus().length), pickd.length));
const T0 = process.hrtime.bigint(), results = new Array(pickd.length);
let shown = 0;
const line = (r) => {
  const tag = { pass: 'pass ', FAIL: 'FAIL ', KNOWN: 'KNOWN', FIXED: 'FIXED', ERROR: 'ERROR' }[r.status];
  say(`${tag} ${r.secs.toFixed(1).padStart(5)} s  ${r.name}${r.known ? `  (known: ${r.known})` : ''}`);
  if (r.error) say(`        ${r.error.replace(/\n/g, '\n        ')}`);
  for (const [label, pass, detail, known] of r.checks) if (!pass || arg.verbose) say(`        ${pass ? 'ok  ' : 'no  '} ${known && r.known ? '(the known bug) ' : ''}${label}${detail && (!pass || arg.verbose) ? `: ${detail}` : ''}`);
};
const flush = () => { while (shown < results.length && results[shown]) line(results[shown++]); };
const child = (name) => new Promise((ok) => {
  const k = spawn(process.execPath, [fileURLToPath(import.meta.url), `--one=${name}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  let so = '', se = ''; k.stdout.on('data', (d) => { so += d; }); k.stderr.on('data', (d) => { se += d; });
  const t0 = Date.now(), limit = +(arg.timeout ?? 300), timer = setTimeout(() => k.kill('SIGKILL'), limit * 1000);
  k.on('exit', (code, sig) => { clearTimeout(timer); const m = so.match(/@@SCENE@@(.*)\n?$/); ok(m ? JSON.parse(m[1]) : { name, status: 'ERROR', secs: (Date.now() - t0) / 1000, checks: [], error: sig === 'SIGKILL' ? `took longer than ${limit} s (--timeout): stopped` : `exit ${code}: ${(se || so).trim().split('\n').slice(-4).join('\n')}` }); });
});
if (jobs === 1) for (let i = 0; i < pickd.length; i++) { results[i] = await runScene(pickd[i]); flush(); }
else {
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => { while (next < pickd.length) { const i = next++; results[i] = await child(pickd[i]); flush(); } }));
}
const secs = Number(process.hrtime.bigint() - T0) / 1e9, n = (s) => results.filter((r) => r.status === s).length;
const bad = n('FAIL') + n('ERROR');
say(`\n${results.length} scenes in ${secs.toFixed(1)} s (${jobs} at once): ${n('pass')} pass${n('FAIL') ? `, ${n('FAIL')} FAIL` : ''}${n('ERROR') ? `, ${n('ERROR')} ERROR` : ''}${n('KNOWN') ? `, ${n('KNOWN')} known open bugs shown` : ''}${n('FIXED') ? `, ${n('FIXED')} known bugs no longer shown (FIXED: clear their known)` : ''}`);
if (arg.json) { fs.writeFileSync(arg.json, JSON.stringify({ dir: A.DIR, simhash: A.SIMHASH ?? null, secs, jobs, scenes: results }, null, 1)); say(`details: ${arg.json}`); }
process.exit(bad ? 1 : 0);
