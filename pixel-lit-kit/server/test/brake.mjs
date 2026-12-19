// (build 65, plan 7.4 as the owner answered it) The brake is never a world input. A valley whose brake is forced to its
// last step (BRAKE_FORCE=3: snapshots kept half as often and the idle tick stretched while nobody watches, and the
// operator alerted) lives exactly the world node lives from the same seed: every hourly tally the server wrote agrees,
// and so does its moment now. The steps it took are in the status and the log, and nothing else.
import { start, live, check, done, sleep, KIT } from './lib.mjs';
import { pathToFileURL } from 'url';
import path from 'path';

const { createSim } = await import(pathToFileURL(path.join(KIT, 'demo/saga/sim.js')).href + '?b=69');
const { tally } = await import(pathToFileURL(path.join(KIT, 'demo/saga/tally.js')).href + '?b=69');

const srv = await start({ vars: { LEAD_DAYS: '2', TICK_MS: '1000', BRAKE_FORCE: '3' } });
try {
  const st = await live(srv);
  check(st.state === 'live', 'the valley was lived ahead and opened with the brake forced', `${st.ms} ms, ${st.people} people`);
  await srv.owner('pace', { pace: 120 });                         // (an hour of the world every thirty seconds, nobody watching)
  await sleep(40000);
  const bz = (await srv.status()).busy;
  check(!!bz && bz.brake === 3, 'the status shows the brake at its last step', JSON.stringify(bz));
  check(/brake step 3 \(busy \d+% of the last \d+ alarms, forced\)/.test(srv.log), 'the step taken is logged');
  check(/ALERT operator: valley \S+ busy \d+%/.test(srv.log) && (srv.log.match(/ALERT operator/g) || []).length === 1, 'the operator is alerted in the log, once in the hour');
  const o = await srv.owner('hash');
  const fresh = createSim({ seed: o.seed, gen: o.gen }); fresh.listen(false);
  const rows = (await srv.owner('stream', { n: 2000 })).rows.filter((r) => r.kind === 'tally' && r.ms <= o.ms).sort((a, b) => a.ms - b.ms);
  let same = 0, other = 0;
  for (const r of rows) { fresh.stepMs(r.ms - fresh.S.ms); if (tally(fresh.S) === r.data) same++; else other++; }
  check(rows.length >= 48 && other === 0, 'with the brake on, every hourly tally the server wrote is the world node lives from the same seed', `${same} hours agree, ${other} differ`);
  fresh.stepMs(o.ms - fresh.S.ms);
  check(tally(fresh.S) === o.tally, 'and so is the server\'s moment now: the brake touched nothing in the world', `${o.ms}`);
} finally { await srv.stop(); }
done('brake');
