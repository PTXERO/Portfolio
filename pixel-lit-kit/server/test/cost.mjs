// What an alarm costs, measured in node with the very modules the server bundles (V8, as workerd runs them; workerd's
// own clock stands still between I/O, so its alarms are timed by the wall clock in the trial instead). For a world three
// game years old (as deployed) and the ten-year test world: an alarm at twelve times lives two game minutes (a tick of
// ten seconds); the heaviest also turns the hour (05:00, when every person's day is planned) and keeps the snapshot
// (save, gzip, hash); bringing the world back after the object was let go of (gunzip, open, hash) is timed too.
// usage: node test/cost.mjs [--y3=<save.gz>]   (prints JSON; the handover quotes it)
// (Times are the wall clock on a calm machine, run under the machine lock: process CPU time ticks in 4 ms steps here.)
import fs from 'fs';
import zlib from 'zlib';
import path from 'path';
import { pathToFileURL } from 'url';
import { KIT } from './lib.mjs';

const imp = (f) => import(pathToFileURL(path.join(KIT, f)).href + '?b=71');
const { createSim } = await imp('demo/saga/sim.js');
const { tally } = await imp('demo/saga/tally.js');
const { hashText } = await imp('demo/saga/stats.js');
const MS = 3600000, DAYMS = 24 * MS;
const cpu = (fn) => { const c0 = process.cpuUsage(); const t0 = performance.now(); fn(); const c = process.cpuUsage(c0); return { cpu: (c.user + c.system) / 1000, wall: performance.now() - t0 }; };
const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));

function measure(name, text) {
  const out = { world: name };
  let sim;
  out.open = cpu(() => { sim = createSim({ state: text }); sim.listen(false); hashText(sim.save()); });
  out.people = sim.S.people.length; out.saveBytes = text.length; out.gzBytes = zlib.gzipSync(text).length;
  // a day of ticks: 2 game minutes each (720 of them), the hour turns among them
  const plain = [], turns = [];
  const end = sim.S.ms + DAYMS;
  while (sim.S.ms < end) {
    const next = (Math.floor(sim.S.ms / MS) + 1) * MS, to = Math.min(sim.S.ms + 120000, next);
    const turning = to === next;
    const r = cpu(() => { sim.stepMs(to - sim.S.ms); if (turning) tally(sim.S); });
    (turning ? turns : plain).push(r.wall);
  }
  const sum = (a) => a.reduce((x, y) => x + y, 0), q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
  out.tick = { median: q(plain, 0.5), p95: q(plain, 0.95), max: Math.max(...plain) };
  out.hourTurn = { median: q(turns, 0.5), max: Math.max(...turns) };
  out.keep = cpu(() => { const t = sim.save(); zlib.gzipSync(t); hashText(t); });
  out.dayCpu = sum(plain) + sum(turns) + 24 * out.keep.wall;
  return out;
}
const read = (f) => zlib.gunzipSync(fs.readFileSync(f)).toString('utf8');
const res = [];
if (arg.y3) res.push(measure('three game years (seed 4242, as deployed)', read(arg.y3)));
res.push(measure('ten-year test world (saga-b24-y10)', read(path.join(KIT, 'test/fixtures/saga-b24-y10.json.gz'))));
for (const r of res) {
  for (const k of ['open', 'keep']) r[k] = Math.round(r[k].wall);
  r.tick = Object.fromEntries(Object.entries(r.tick).map(([k, v]) => [k, +v.toFixed(2)]));
  r.hourTurn = Object.fromEntries(Object.entries(r.hourTurn).map(([k, v]) => [k, +v.toFixed(1)]));
  r.dayCpu = Math.round(r.dayCpu);
  r.realDayCpuAt12 = Math.round(r.dayCpu * 12);     // a real day at twelve times is twelve game days
}
console.log(JSON.stringify(res, null, 1));
