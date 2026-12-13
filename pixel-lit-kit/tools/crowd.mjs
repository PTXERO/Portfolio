#!/usr/bin/env node
// Emberwick Saga: what a villager costs as the valley fills and ages (build 45). Node, headless, no browser.
// It separates "more people" from "more years": the same seed (7) fresh and ten years on (the ten-year world kept with the
// tests, 125 people in five villages), each as it is and each forced to more people. Forcing lifts the cap on villages
// (createSim's test-only opts.cap) and brings in households of newcomers through the sim's own door for strangers
// (C.arrive), their village's store topped up first so that nobody is turned away, spread over the villages there are;
// then the world lives --settle days before it is measured, so that the newcomers have found their places.
//
// usage (from pixel-lit-kit):
//   node tools/crowd.mjs [--cases=fresh,fresh125,y10,y10x400] [--days=6] [--settle=6] [--reps=2] [--dir=demo/saga]
//                        [--top=25] [--json=out.json] [--keep=<folder>] [--from=<folder>]
//   --keep  save each forced world after settling (case.save) to reuse with --from (a before/after compares one world)
//   --from  take the forced worlds from there instead of forcing them again
// For each case: CPU ms per person per sim day (days stepped a day at a time, the least of --reps), the time by domain
// (C.prof, the profile's own cost not taken off: read the shares), and the functions that took the most time by
// themselves (the V8 sampling profiler, through node:inspector), each with the file and line it starts on.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import inspector from 'inspector';
import { pathToFileURL, fileURLToPath } from 'url';
import { performance } from 'perf_hooks';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1']; }));
const DIR = path.resolve(A.dir || path.join(HERE, '../demo/saga'));
const M = await import(pathToFileURL(path.join(DIR, 'sim.js')).href);
const { createSim, MS } = M, DAYMS = 24 * MS;
const DAYS = +(A.days || 6), SETTLE = +(A.settle ?? 6), REPS = +(A.reps || 2), TOP = +(A.top || 25);
const CASES = (A.cases || 'fresh,fresh125,y10,y10x400').split(',');
const Y10 = zlib.gunzipSync(fs.readFileSync(path.join(HERE, '../test/fixtures/saga-b24-y10.json.gz'))).toString('utf8');
const log = (s) => process.stdout.write(s + '\n');
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

// Bring newcomers until `to` people live, by households of two or three, to the villages in turn (the emptiest first).
function crowd(w, to) {
  const { S, C } = w; let guard = 0;
  while (S.people.filter((p) => !p.gone).length < to && guard++ < 1000) {
    const vs = S.villages.filter((v) => v.pop > 0).sort((a, b) => a.pop - b.pop || a.id - b.id), v = vs[0];
    v.stock.grain += 2400; v.stock.wood += 20;                                                // (so that the head says yes: see wild.js arrive)
    C.arrive(v, ...C.edge(v), 2 + (guard % 2));
  }
}
function make(name) {
  const cap = /x|125|400/.test(name) ? 16 : 5;
  if (A.from && fs.existsSync(path.join(A.from, name + '.save'))) return fs.readFileSync(path.join(A.from, name + '.save'), 'utf8');
  let w;
  if (name.startsWith('fresh')) { w = createSim({ seed: 7, cap }); w.stepMs(30 * DAYMS); }
  else w = createSim({ state: Y10, cap });
  const to = +(name.match(/(?:x|fresh)(\d+)$/) || [0, 0])[1];
  if (to) { crowd(w, to); for (let d = 0; d < SETTLE; d++) w.stepMs(DAYMS); }
  const text = w.save();
  if (A.keep) { fs.mkdirSync(A.keep, { recursive: true }); fs.writeFileSync(path.join(A.keep, name + '.save'), text); }
  return text;
}
const post = (session, m, p = {}) => new Promise((res, rej) => session.post(m, p, (e, r) => (e ? rej(e) : res(r))));

const out = {};
const session = new inspector.Session(); session.connect();
await post(session, 'Profiler.enable'); await post(session, 'Profiler.setSamplingInterval', { interval: 200 });
for (const name of CASES) {
  const text = make(name), cap = /x|125|400/.test(name) ? 16 : 5;
  const o0 = JSON.parse(text), years = (o0.t - 6) / (365 * 24);
  // plain: the least CPU of REPS runs
  let best = Infinity, pd = 0, pop0 = 0, pop1 = 0, vil = 0;
  for (let r = 0; r < REPS; r++) {
    const w = createSim({ state: text, cap }); pop0 = w.S.people.length; let n = 0; const c0 = cpu();
    for (let d = 0; d < DAYS; d++) { n += w.S.people.filter((p) => !p.gone).length; w.stepMs(DAYMS); }
    const c = cpu() - c0; if (c < best) { best = c; pd = n; } pop1 = w.S.people.length; vil = w.S.villages.filter((v) => v.pop > 0).length;
  }
  // by domain
  const wp = createSim({ state: text, prof: true, cap }); for (let d = 0; d < DAYS; d++) wp.stepMs(DAYMS);
  const R = wp.C.prof.report();
  // by function
  const wf = createSim({ state: text, cap });
  await post(session, 'Profiler.start'); for (let d = 0; d < DAYS; d++) wf.stepMs(DAYMS); const { profile } = await post(session, 'Profiler.stop');
  const self = new Map(), dt = profile.timeDeltas, byId = new Map(profile.nodes.map((n) => [n.id, n])), tick = new Map();
  for (let i = 0; i < profile.samples.length; i++) tick.set(profile.samples[i], (tick.get(profile.samples[i]) || 0) + (dt[i] || 0));
  let tot = 0;
  for (const [id, us] of tick) { const n = byId.get(id), f = n.callFrame, k = `${f.functionName || '(anon)'} ${path.basename(f.url || '') || f.url}:${f.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + us); tot += us; }
  const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([k, us]) => [k, us / 1000, us / tot]);
  // (--lines=N: the hottest lines of the N functions that took most, from the samples' line ticks)
  const lines = [];
  if (+A.lines) {
    const ticks = new Map(); for (const n of profile.nodes) { const f = n.callFrame, k = `${f.functionName || '(anon)'} ${path.basename(f.url || '') || f.url}:${f.lineNumber + 1}`; for (const t of n.positionTicks || []) { const m = ticks.get(k) || new Map(); m.set(t.line, (m.get(t.line) || 0) + t.ticks); ticks.set(k, m); } }
    for (const [k] of top.slice(0, +A.lines)) { const m = ticks.get(k); if (m) lines.push([k, [...m].sort((a, b) => b[1] - a[1]).slice(0, 8)]); }
  }
  out[name] = { years: +years.toFixed(2), pop: pop0, popEnd: pop1, villages: vil, days: DAYS, cpuMs: best, msPerPersonDay: best / pd, domains: Object.fromEntries(Object.entries(R.ms).map(([d, ms]) => [d, ms / R.total])), top };
  log(`\n## ${name}: ${pop0} people (${pop1} at the end) in ${vil} villages, ${years.toFixed(1)} years lived; ${DAYS} days: ${(best / 1000).toFixed(1)} s CPU, ${(best / pd).toFixed(3)} ms per person-day`);
  log(`   by domain: ${Object.entries(out[name].domains).sort((a, b) => b[1] - a[1]).map(([d, s]) => `${d} ${(s * 100).toFixed(1)}%`).join(', ')}`);
  log(`   by function (self time):`);
  for (const [k, ms, s] of top) log(`     ${(s * 100).toFixed(1).padStart(5)}%  ${ms.toFixed(0).padStart(7)} ms  ${k}`);
  for (const [k, l] of lines) log(`   lines of ${k}: ${l.map(([ln, n]) => `${ln} (${n})`).join(', ')}`);
}
log('\n## per person-day (ms)');
for (const n of CASES) log(`  ${n.padEnd(10)} ${String(out[n].pop).padStart(4)} people, ${String(out[n].years).padStart(5)} years: ${out[n].msPerPersonDay.toFixed(3)}`);
if (A.json) fs.writeFileSync(A.json, JSON.stringify(out, null, 1));
session.disconnect();
