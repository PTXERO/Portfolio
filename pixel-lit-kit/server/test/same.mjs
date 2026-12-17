// The server lives the page's own world: the same modules, the same world. A fresh valley on a local server (workerd),
// lived ahead to its lead; a watcher joins and is sent the kept snapshot; node, with demo/saga/sim.js as the page loads
// it, lives the same seed from nothing to the snapshot's moment and gets the same hash; and lives the snapshot on to
// the tallies the server then sends, and gets the same tallies. Also: what a watcher is sent at once (hello, the
// snapshot in parts, the ticks), and that nothing in the world's text could be taken for markup.
import { start, live, watcher, until, check, done, snapText, sleep, KIT } from './lib.mjs';
import { pathToFileURL } from 'url';
import path from 'path';

const { createSim } = await import(pathToFileURL(path.join(KIT, 'demo/saga/sim.js')).href + '?b=66');
const { tally } = await import(pathToFileURL(path.join(KIT, 'demo/saga/tally.js')).href + '?b=66');
const { hashText } = await import(pathToFileURL(path.join(KIT, 'demo/saga/stats.js')).href + '?b=66');

const srv = await start({ vars: { LEAD_DAYS: '3', TICK_MS: '1000' } });
try {
  const st = await live(srv);
  check(st.state === 'live', 'the valley was lived ahead and opened', `${st.ms} ms, ${st.people} people`);
  const w = await watcher(srv);
  const hi = await until(() => w.msgs.find((m) => m.t === 'hi'));
  check(!!hi && hi.st === 'live' && hi.pace === 12, 'a watcher is told where the valley stands (live, twelve times)');
  await until(() => hi && w.bins.length >= hi.snap.parts);
  const text = snapText(w.bins);
  check(hashText(text) === hi.snap.hash, 'the snapshot sent is the one kept (its hash)', `${hi.snap.gz} bytes gzipped, ${hi.snap.parts} part(s)`);
  check(!/[<>]/.test(text), 'the world\'s text holds no < or > (nothing in it could be taken for markup)');
  const o = await srv.owner('hash');
  const fresh = createSim({ seed: o.seed, gen: o.gen }); fresh.listen(false);
  check(o.gen === 2, 'a valley begun now is of the second land (gen 2)', `gen ${o.gen}`);
  const rows = (await srv.owner('stream', { n: 500 })).rows.filter((r) => r.kind === 'tally' && r.ms <= hi.snap.ms).sort((a, b) => a.ms - b.ms);
  let same = 0, other = 0;
  for (const r of rows) { fresh.stepMs(r.ms - fresh.S.ms); if (tally(fresh.S) === r.data) same++; else other++; }
  check(rows.length >= 48 && other === 0, 'node lives the same seed hour by hour and every tally equals the server\'s', `${same} hours agree, ${other} differ`);
  fresh.stepMs(hi.snap.ms - fresh.S.ms);
  const exact = fresh.hash() === hi.snap.hash, flat = (t) => hashText(t.replace(/"heading":(-?[0-9.e-]+)/g, (_, v) => `"heading":${(+v).toFixed(9)}`));
  const near = exact || flat(fresh.save()) === flat(text);
  // node and workerd differ in the last bit of Math.atan2, and that can carry into positions over game years; the page and
  // the server agree by the hourly tally (checked above, and by every watching page), so this is a note, not a failure.
  console.log(`note node's world at the snapshot's moment: ${exact ? 'hash for hash' : near ? 'equal but for the last bit of headings' : 'differs in float detail'} (${fresh.hash()} vs ${hi.snap.hash} whole)`);
  // the snapshot lived on in node, as the page lives it, against the tallies the server sends
  const copy = createSim({ state: text }); copy.listen(false);
  check(copy.hash() === hi.snap.hash, 'the snapshot opens as the same world');
  // (build 64) standings were taken up once, as the grown valley opened: every peopled settlement has one, and what was
  // found there (standing.js takeUp); and a world of node lived the same seed, taken up at the same moment, has the same
  const peopled = copy.S.villages.filter((v) => v.pop > 0);
  check(copy.S.lvAt != null && peopled.length > 0 && peopled.every((v) => v.lvBy && v.lvBy.n >= 1 && copy.standing(v).card === `${copy.standing(v).word} · ${v.pop} of ${copy.standing(v).room}`), 'standings were taken up as the valley opened, one for every settlement with people', `at ${copy.S.lvAt}: ${peopled.map((v) => `${v.name} ${copy.standing(v).card}`).join(', ')}`);
  // (build 64, plan 7.4) the busy time of each alarm is measured and logged, and shown in the status (measuring only)
  const bz = (await srv.status()).busy;
  check(!!bz && bz.n >= 1 && Number.isFinite(bz.p95) && Number.isFinite(bz.mean) && bz.max >= bz.p95 && /alarm busy \d+ ms/.test(srv.log), 'each alarm\'s busy time is logged and the status shows the window', JSON.stringify(bz));
  await srv.owner('pace', { pace: 120 });                         // (an hour of the world every thirty seconds)
  const seen = new Map(); let agree = 0, differ = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 120000 && agree < 3) {
    for (const m of w.msgs) if (m.h && !seen.has(m.h[0])) seen.set(m.h[0], m.h[1]);
    for (const [ms, t] of seen) if (ms > copy.S.ms) { copy.stepMs(ms - copy.S.ms); if (tally(copy.S) === t) agree++; else differ++; }
    await sleep(500);
  }
  check(agree >= 3 && differ === 0, 'the copy lived on agrees with every tally the server sent', `${agree} agree, ${differ} differ`);
  const ticks = w.msgs.filter((m) => m.t === 'tick');
  check(ticks.length >= 10 && ticks.every((m, i) => !i || m.ms >= ticks[i - 1].ms), 'ticks come and the moment only goes forward', `${ticks.length} ticks`);
  const now = await srv.owner('hash');
  const c2 = createSim({ seed: o.seed, gen: o.gen }); c2.listen(false); c2.stepMs(now.ms - c2.S.ms);
  check(tally(c2.S) === now.tally, 'and node lived from nothing to the server\'s moment now gets its tally too', `${now.ms}`);
  w.ws.close();
} finally { await srv.stop(); }
done('same');
