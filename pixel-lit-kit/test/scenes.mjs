#!/usr/bin/env node
// Forced scenes: the Emberwick Saga's villagers put in one exact situation and held to what follows, in seconds, instead
// of living weeks of the world's time and hoping it comes up. Each scene starts from its fixture (the world saved at the
// moment its staging begins, committed in test/scenes/fixtures), is staged through the sim's own state and functions
// (test/scenes/api.mjs), lives a few minutes of the world's time, and is checked two ways: by its own expectations, and
// by every rule of the honesty checker (test/honest.mjs, hooked to the scene's world as it hooks a lived run): any HARD
// break (a line that is false, or claims what they could not know) from the end of staging on fails the scene.
//
// Run from the pixel-lit-kit folder:
//   node test/scenes.mjs                     every scene, in parallel (one process each)
//   options: [--only=a,b] [--list] [--jobs=N (default: the cores)] [--json=out.json] [--quiet] [--verbose] [--dir=D]
//            [--timeout=S (each scene, default 300; one at a time, --jobs=1, there is none)] [--refix[=names]] [--rebase=W [--force]]
//   --only     just these scenes (by name)          --list     name each scene, its fixture and what it proves, and exit
//   --verbose  every check of every scene, not only the failing ones, and what the checker found while each was staged
//   --dir      the sim to run them against (default demo/saga): a copy with a bug put in, to see the scene that covers it
//              catch it. The scenes start from the same fixtures whatever the sim: only their own minutes are lived by it
//   --refix    make the fixtures again from their recipes and write them (all the scenes', or those of the scenes named,
//              or fixture keys), then run the scenes. The only thing that writes a fixture: a run never does, and never
//              lives anything to make one
//   --rebase   make a kept lived world (W: s1_w912) again from its recipe with the sim at --dir, and say whether it is the
//              same world, byte for byte; written over the kept one only if it is, or with --force (see BASES in api.mjs)
// One line per scene: pass, FAIL, KNOWN (shows a known open bug, as expected, and nothing else fails), FIXED (a known bug
// no longer shows: clear its `known`), or ERROR (the scene could not be staged, its fixture is missing, or it took longer
// than --timeout seconds), with the time it took. Exit 1 on any FAIL or ERROR, 2 on a scene name there is no scene for.
//
// Fixtures (test/scenes/fixtures/<key>.save.gz, see api.mjs): the world each scene's setup starts from, made by --refix
// from the scene's recipe, its base and its `at`: a fresh world of the seed, or the kept lived world (s1_w912, itself kept
// there with its recipe and the build that made it), lived on unwatched to the hour; scenes staged at the same point share
// one (fixtures.json lists each, the scenes on it, and the sim that made it). A sim change does not touch them: the sim
// loads the saves of older builds, so a fixture made now stages the same world under the next build, and a scene fails
// only for what its own staging and minutes show. Remake a fixture only when a scene's staging point must move (a new
// scene, a new `at` or base), or if the sim can no longer load it: then its hours are lived by the sim of that day, and
// the scenes staged there should be looked at again (who is where, who is awake). A fixture is never remade to make a
// failing scene pass.
//
// Writing a scene: a module in test/scenes/<name>.mjs whose default export is a plain object:
//   export default {
//     name: 'pot-empty',
//     about: 'One sentence: what it proves, and which rule or known issue it covers.',
//     base: 7,                    // a fresh world of this seed (eleven people round a bare hearth, no roofs, day 0, 06:00,
//                                 // spring), or a kept lived world by name: 's1_w912' (seed 1, its third summer: two villages,
//                                 // roofs, children; day 912, 06:00)
//     at: 19.5,                   // optional: the hour it is staged at (19.5: half past seven), the next one after the base's
//                                 // own time: its fixture is the base lived on to then (base 7, at 4.6: day 1, 04:36). Not a
//                                 // clock() in setup: that lives the hours under the sim being tested (it refuses more than one)
//     setup(api) { ... },         // stage it: who is where, the weather, the store; keep what check needs on api.my
//     minutes: 20,                // then the world lives this many minutes, a look at everyone every ten seconds
//     check(api) { return [[label, pass, detail], ...]; },
//     known: 'medium 1: ...',     // optional: a scene showing a known open bug. Mark the checks that show it with a fourth
//                                 // element 'known' ([label, pass, detail, 'known']), or name the honesty rules whose HARD
//     knownRules: ['named-near'], // breaks are it. Reported KNOWN while only those fail, FIXED once they pass (clear its
//   };                            // known then); any other check failing is a FAIL, as in any scene
// Then make its fixture: node test/scenes.mjs --refix=pot-empty (a new staging point; an existing one is shared as it is).
// Prefer a fresh world with people placed over a lived one; one situation a scene, with its own expectations; and say
// in check what the rule under test was given to read (api.rule(id).looks), so a scene cannot pass by never showing it.
// The HARD breaks that fail a scene are those from the end of setup (api.begin) on; what the checker finds while a scene
// is being staged (people set down where they were not) is shown with --verbose and in --json, not failed on. A
// happening staged in setup (a theft, the trader, api.incident) is still read by its rule: check api.rule(id).bad for it,
// which counts the whole scene.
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
//   the hour clock(h, {doy}) (once the scene has begun), step(min), until(fn, max), at(min, fn), each(fn), look(), settle(),
//           now(), minute()
//   the world needs(p, {food, thirst, warm, rest, social, tales}), weather('rain'|'snow'|'storm'|'clear', {temp, hold}),
//           store(v, {water, wood, stew, food, ...}), pot(v, n), fire(v, on, fuel), outAt(v), food(v), foodDays(v)
//   happenings festival(v, {in, tale}), famine(v), theft(v, {thief, caught}), trader(v, {tale}), star(x, z), wolves(x, z, {stalk}),
//           incident(fn), build(p, {kind}), die(p), wound(p, sev), fever(p, sev, kind), luck(fn, ok, tries)
//   sickness sick(v, kind, {now}) (a stranger who brings it, C.sickForce), sickLog() (each dose credited, each that took,
//           each first fever, as it happens), water(x, z), open(x, z) (the land at a cell)
//   chance  copy() (a copy of the world with these helpers and no checker, for a claim made over copies), unwatched(min)
//   reading line(p), lines(p) (each line seen at a look), said(p, re), mind(p) (thoughts since the scene began),
//           thought(p, re), why(p), events(type), rule(id) ({looks, bad}), breaks() (HARD breaches since begin), expect(label, ok, detail)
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
const all = fs.readdirSync(SCENES).filter((f) => f.endsWith('.mjs') && f !== 'api.mjs').map((f) => f.slice(0, -4)).sort();
const load = async (name) => (await import(pathToFileURL(path.join(SCENES, `${name}.mjs`)).href)).default;
const brk = (l) => l.map((b) => `${b.rule} x${b.n}: ${b.ex[0] || ''}`).join(' | ');
const exOf = (bs) => bs.map((b) => ({ rule: b.rule, n: b.n, ex: b.ex.slice(0, 2).map((e) => `${e.when}, ${e.who}: "${e.line}" -- ${e.truth}`) }));

// one scene, in this process
async function runScene(name) {
  const A = await import(pathToFileURL(path.join(SCENES, 'api.mjs')).href);
  const sc = await load(name), t0 = process.hrtime.bigint(), out = { name, about: sc.about, known: sc.known || '', base: sc.base, fixture: A.fixtureKey(sc), checks: [], breaks: [], staging: [] };
  try {
    if (sc.name !== name) throw new Error(`the scene in ${name}.mjs calls itself ${sc.name}`);
    const w = A.world(sc), chk = A.watch(w, { seed: typeof sc.base === 'number' ? sc.base : 0 }), api = A.makeApi(w, chk);
    sc.setup(api); api.begin(); api.step(sc.minutes || 0);
    const mine = sc.check(api) || [];
    out.checks = [...api.results, ...mine].map(([label, pass, detail, known]) => [label, !!pass, detail == null ? '' : String(detail), known === 'known' ? 'known' : '']);
    // (the HARD breaks from the end of staging on; those found while it was staged are kept, and shown with --verbose)
    out.breaks = exOf(api.breaks()); out.staging = exOf(api.breaks({ staging: true }));
    // (the HARD breaks of a known scene's knownRules are its known bug; any other is a failure, in a known scene as in any)
    const kr = new Set(sc.knownRules || []);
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

if (arg.one) { const r = await runScene(arg.one); process.stdout.write(`\n@@SCENE@@${JSON.stringify(r)}\n`, () => process.exit(0)); await new Promise(() => {}); }      // (exit once the line is written)

const pickd = arg.only ? arg.only.split(',').filter(Boolean) : all;
for (const n of pickd) if (!all.includes(n)) { console.error(`no scene called ${n} (there are: ${all.join(', ')})`); process.exit(2); }
const A = await import(pathToFileURL(path.join(SCENES, 'api.mjs')).href);
if (arg.list) {
  for (const n of pickd) { const sc = await load(n), k = A.fixtureKey(sc); console.log(`${n}${sc.known ? ' [known]' : ''}  (fixture ${k}${fs.existsSync(A.fixtureFile(k)) ? '' : ': missing'})\n    ${sc.about}`); }
  process.exit(0);
}

// ---- making the kept lived worlds and the fixtures (only when asked) ----
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
if (arg.rebase) {
  const name = arg.rebase, b = A.BASES[name]; if (!b) { console.error(`no kept world called ${name} (there are: ${Object.keys(A.BASES).join(', ')})`); process.exit(2); }
  say(`  ${name}: ${b.recipe}, with the sim at ${A.DIR} (build ${A.BUILD ?? '?'}, sim hash ${A.SIMHASH}); kept: made by ${b.build}. Living it (a minute or two)...`);
  const t0 = Date.now(), text = A.makeBase(name), same = A.sha1(text) === b.sha1;
  say(`  lived in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${same ? 'the same world as the kept one, byte for byte' : `NOT the same world (sha1 ${A.sha1(text)}, kept ${b.sha1}): another build lives another world`}`);
  if (same || arg.force) { const n = A.writeFixture(name, text); say(`  written: test/scenes/fixtures/${name}.save.gz (${kb(n)})${same ? '' : '. Set its build and sha1 in BASES (api.mjs), remake the fixtures made from it (--refix), and rewrite the scenes that name its people'}`); }
  else say('  not written (--force writes it)');
  process.exit(same || arg.force ? 0 : 1);
}
if (arg.refix) {
  const names = arg.refix === '1' ? pickd : arg.refix.split(',').filter(Boolean), keys = new Map(), scenesOf = new Map();
  for (const n of all) { const k = A.fixtureKey(await load(n)); if (!scenesOf.has(k)) scenesOf.set(k, []); scenesOf.get(k).push(n); }
  for (const n of names) { const k = all.includes(n) ? A.fixtureKey(await load(n)) : n; keys.set(k, true); }
  const index = path.join(A.FIXTURES, 'fixtures.json'); let man = {}; try { man = JSON.parse(fs.readFileSync(index, 'utf8')); } catch {}
  say(`making ${keys.size} fixture${keys.size === 1 ? '' : 's'} with the sim at ${A.DIR} (build ${A.BUILD ?? '?'}, sim hash ${A.SIMHASH}):`);
  for (const k of keys.keys()) {
    const t0 = Date.now(), { text, lived } = A.makeFixture(k), n = A.writeFixture(k, text);
    man[k] = { scenes: scenesOf.get(k) || [], lived: `${lived.toFixed(2)} h`, by: `build ${A.BUILD ?? '?'}, sim hash ${A.SIMHASH}`, sha1: A.sha1(text) };
    say(`  ${k}: lived ${lived.toFixed(2)} h, ${kb(n)} (${((Date.now() - t0) / 1000).toFixed(1)} s)  ${(scenesOf.get(k) || []).join(', ')}`);
  }
  for (const b of Object.keys(A.BASES)) man[b] = { ...A.BASES[b], scenes: scenesOf.get(b) || [] };
  man = Object.fromEntries(Object.keys(man).sort().map((k) => [k, man[k]]));
  fs.writeFileSync(index, JSON.stringify(man, null, 1) + '\n');
  const total = fs.readdirSync(A.FIXTURES).filter((f) => f.endsWith('.save.gz')).reduce((t, f) => t + fs.statSync(path.join(A.FIXTURES, f)).size, 0);
  say(`  all the fixtures: ${kb(total)}; then the scenes:\n`);
}
{ const miss = [...new Set(await Promise.all(pickd.map(async (n) => A.fixtureKey(await load(n)))))].filter((k) => !fs.existsSync(A.fixtureFile(k)));
  if (miss.length) say(`  no fixture yet for ${miss.join(', ')}: those scenes cannot be staged (make them with --refix=<scene>)\n`); }

const jobs = Math.max(1, Math.min(+(arg.jobs ?? os.availableParallelism?.() ?? os.cpus().length), pickd.length));
const T0 = process.hrtime.bigint(), results = new Array(pickd.length);
let shown = 0;
const line = (r) => {
  const tag = { pass: 'pass ', FAIL: 'FAIL ', KNOWN: 'KNOWN', FIXED: 'FIXED', ERROR: 'ERROR' }[r.status];
  say(`${tag} ${r.secs.toFixed(1).padStart(5)} s  ${r.name}${r.known ? `  (known: ${r.known})` : ''}`);
  if (r.error) say(`        ${r.error.replace(/\n/g, '\n        ')}`);
  for (const [label, pass, detail, known] of r.checks) if (!pass || arg.verbose) say(`        ${pass ? 'ok  ' : 'no  '} ${known && r.known ? '(the known bug) ' : ''}${label}${detail && (!pass || arg.verbose) ? `: ${detail}` : ''}`);
  if (arg.verbose && r.staging && r.staging.length) say(`        (found while it was staged, not failed on: ${brk(r.staging)})`);
};
const flush = () => { while (shown < results.length && results[shown]) line(results[shown++]); };
const child = (name) => new Promise((ok) => {
  const k = spawn(process.execPath, [fileURLToPath(import.meta.url), `--one=${name}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  let so = '', se = ''; k.stdout.on('data', (d) => { so += d; }); k.stderr.on('data', (d) => { se += d; });
  const t0 = Date.now(), limit = +(arg.timeout ?? 300), timer = setTimeout(() => k.kill('SIGKILL'), limit * 1000);
  // ('close', not 'exit': a child's output can still be on its way when it has exited)
  k.on('close', (code, sig) => { clearTimeout(timer); const m = so.match(/@@SCENE@@(.*)\n?$/); ok(m ? JSON.parse(m[1]) : { name, status: 'ERROR', secs: (Date.now() - t0) / 1000, checks: [], error: sig === 'SIGKILL' ? `took longer than ${limit} s (--timeout): stopped` : `exit ${code}: ${(se || so).trim().split('\n').slice(-4).join('\n')}` }); });
});
if (jobs === 1) for (let i = 0; i < pickd.length; i++) { results[i] = await runScene(pickd[i]); flush(); }
else {
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => { while (next < pickd.length) { const i = next++; results[i] = await child(pickd[i]); flush(); } }));
}
const secs = Number(process.hrtime.bigint() - T0) / 1e9, n = (s) => results.filter((r) => r.status === s).length;
const bad = n('FAIL') + n('ERROR');
say(`\n${results.length} scenes in ${secs.toFixed(1)} s (${jobs} at once): ${n('pass')} pass${n('FAIL') ? `, ${n('FAIL')} FAIL` : ''}${n('ERROR') ? `, ${n('ERROR')} ERROR` : ''}${n('KNOWN') ? `, ${n('KNOWN')} known open bugs shown` : ''}${n('FIXED') ? `, ${n('FIXED')} known bugs no longer shown (FIXED: clear their known)` : ''}`);
if (arg.json) { fs.writeFileSync(arg.json, JSON.stringify({ dir: A.DIR, simhash: A.SIMHASH ?? null, build: A.BUILD, secs, jobs, scenes: results }, null, 1)); say(`details: ${arg.json}`); }
process.exit(bad ? 1 : 0);
