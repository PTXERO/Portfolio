#!/usr/bin/env node
// Emberwick Saga: what the shared world's server can hold (build 53). Node, headless; V8, as workerd runs the sim.
// The big world is many settled places on one endless land: each place a window of land with its villages and people,
// worked out from position alone (land.js), everything between them untouched land that costs nothing until somebody
// goes there. So a world of thousands is many windows, each a world like today's valley, and the server's cost is the
// sum of theirs. This lives that and measures it: --sizes people (2,000, 10,000 and 30,000 unless told) spread over
// windows of --per people each (400: today's valley forced full, as tools/crowd.mjs forces it, from the ten-year world
// kept with the tests, its newcomers settled for --settle days), all held in one process, as one Durable Object would
// hold them. For each size: the heap they take (after a full collection), the CPU of a game day lived by all of them,
// and from that the CPU each real second at the shared world's pace (twelve: a game day is two real hours); the save
// text and gzip of one window (what keeping it costs); and how much of each window's land slept that day.
// Then what Cloudflare's free plan allows one Durable Object: 128 MB of memory, and busy time billed up to the day's
// 13,000 GB-s (at 128 MB, about 1.2 s busy for every real second; the server rests over 70,000 s a day: 0.81).
//
// usage (from pixel-lit-kit): node --expose-gc --max-old-space-size=12000 tools/capacity.mjs [--sizes=2000,10000,30000]
//                             [--per=400] [--settle=3] [--hours=24] [--json=out.json]
// (The windows are copies of one forced valley, each lived on its own from there: what a person costs does not depend on
// which land they stand on. Times are the main thread's CPU; run it under the machine lock.)
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { pathToFileURL, fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1']; }));
const M = await import(pathToFileURL(path.join(HERE, '../demo/saga/sim.js')).href);
const { createSim, MS } = M, DAYMS = 24 * MS;
const SIZES = (A.sizes || '2000,10000,30000').split(',').map(Number), PER = +(A.per || 400), SETTLE = +(A.settle ?? 3), HOURS = +(A.hours || 24), PACE = 12;
const log = (s) => process.stdout.write(s + '\n');
const cpu = () => { const u = process.threadCpuUsage ? process.threadCpuUsage() : process.cpuUsage(); return (u.user + u.system) / 1000; };
const heap = () => { if (global.gc) { global.gc(); global.gc(); } return process.memoryUsage().heapUsed; };
const MB = (b) => (b / 1048576).toFixed(1);
const alive = (S) => S.people.filter((p) => !p.gone).length;

// one valley forced to PER people (tools/crowd.mjs crowd), settled, saved
const Y10 = zlib.gunzipSync(fs.readFileSync(path.join(HERE, '../test/fixtures/saga-b24-y10.json.gz'))).toString('utf8');
const t0 = cpu(), w = createSim({ state: Y10, cap: 16 }); let guard = 0;
while (alive(w.S) < PER && guard++ < 2000) {
  const vs = w.S.villages.filter((v) => v.pop > 0).sort((a, b) => a.pop - b.pop || a.id - b.id), v = vs[0];
  v.stock.grain += 2400; v.stock.wood += 20; w.C.arrive(v, ...w.C.edge(v), 2 + (guard % 2));
}
for (let d = 0; d < SETTLE; d++) w.stepMs(DAYMS);
const TEXT = w.save(), GZ = zlib.gzipSync(TEXT).length, ONE = alive(w.S);
log(`one window: ${ONE} people in ${w.S.villages.filter((v) => v.pop > 0).length} villages, ${w.S.N} m square; save ${MB(TEXT.length)} MB, gzip ${MB(GZ)} MB (made in ${((cpu() - t0) / 1000).toFixed(0)} s)`);

const out = { per: ONE, pace: PACE, hours: HOURS, saveBytes: TEXT.length, gzBytes: GZ, sizes: {} };
const base = heap();
let worlds = [];
for (const size of SIZES) {
  const k = Math.max(1, Math.round(size / ONE));
  while (worlds.length < k) worlds.push(createSim({ state: TEXT, cap: 16 }));
  worlds.length = k;
  const used = heap() - base, people = worlds.reduce((n, s) => n + alive(s.S), 0);
  // a game day (or --hours) lived by every window, an hour at a time, round the windows
  const c0 = cpu(); let pieces = 0, asleep = 0, still = 0;
  for (let h = 0; h < HOURS; h++) for (const s of worlds) s.stepMs(MS);
  const ms = cpu() - c0;
  for (const s of worlds) { const n = s.naps(); pieces += n.pieces; asleep += n.asleep; still += n.still; }
  const lived = heap() - base, held = Math.max(used, lived);                                // (after a day lived: the ways remembered, the stories worked out)
  const perDay = ms * 24 / HOURS, realPerDay = DAYMS / PACE / 1000, perSec = perDay / realPerDay;
  const r = out.sizes[size] = { windows: k, people, heapMB: +(held / 1048576).toFixed(1), heapLoadedMB: +(used / 1048576).toFixed(1), bytesPerPerson: Math.round(held / people), cpuMsPerGameDay: Math.round(perDay), msPerPersonDay: +(perDay / people).toFixed(2), cpuMsPerRealSecond: +perSec.toFixed(1), busyShare: +(perSec / 1000).toFixed(4), pieces, asleep, still };
  log(`${String(size).padStart(6)}: ${k} windows, ${people} people; heap ${r.heapMB} MB after the day, ${r.heapLoadedMB} MB loaded (${r.bytesPerPerson} B a person); a game day ${(perDay / 1000).toFixed(1)} s CPU (${r.msPerPersonDay} ms a person-day) = ${r.cpuMsPerRealSecond} ms CPU each real second at ${PACE}x (${(r.busyShare * 100).toFixed(2)}% of one core); land pieces asleep ${asleep}/${pieces}, still ${still}`);
}
// what one Durable Object on the free plan can hold
const big = out.sizes[SIZES[SIZES.length - 1]], bpp = big.bytesPerPerson, ppd = big.msPerPersonDay;
const memCap = Math.floor((128 - 16) * 1048576 / bpp);                                       // (16 MB kept for the isolate, the modules, the ledger and the sockets)
const cpuCap = Math.floor(0.5 * (DAYMS / PACE / 1000) * 1000 / ppd);                      // (half a core busy: room for requests, keeping and catching up)
const keepEvery5 = (TEXT.length / ONE) * memCap;                                            // the save text of all of them, if kept as one
out.free = { memoryPeople: memCap, cpuPeople: cpuCap, saveTextAtMemCapMB: +(keepEvery5 / 1048576).toFixed(0) };
log(`\nfree plan, one Durable Object: memory holds about ${memCap} people (${bpp} B each, 112 of its 128 MB); CPU, at half a core busy, about ${cpuCap} (${ppd} ms a person-day; a game day is ${DAYMS / PACE / 1000} real seconds)`);
log(`keeping them as one save text would take ${out.free.saveTextAtMemCapMB} MB of text: a big world keeps each window apart, and only those that changed`);
if (A.json) fs.writeFileSync(A.json, JSON.stringify(out, null, 1));
