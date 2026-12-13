// Stop and restore: a stopped server returns to the identical world (the plan's finish line for stage 2, practised at
// every release). Two local servers, each with its own storage, live the same seed:
//   A is stopped and started again three times: once paused and stopped gently (it must come back at the very moment,
//     hash for hash), once killed outright while running (it comes back from its last snapshot and lives on), once
//     stopped gently while running;
//   B, the reference, is never stopped.
// Then both are lived to the same later moment and must have the same hash. Every time A comes back it checks the
// snapshot it opened against the hash kept with it (status.restored.ok), and the tallies of the hours it lived again
// after a kill must equal the ones it wrote before.
import { start, live, sleep, check, done } from './lib.mjs';
import fs from 'fs';
import path from 'path';

const SEED = 4242, LEAD = 2;
const P = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'valley-restore-'));
const vars = { TICK_MS: '1000' };
const begin = async (srv) => { await live(srv).catch(() => null); await srv.owner('restart', { seed: SEED, leadDays: LEAD }); return live(srv); };

let A = await start({ persist: P, vars }), B = await start({ vars });
const key = A.key;
try {
  await Promise.all([begin(A), begin(B)]);
  // 1. paused, stopped gently: back at the very moment
  await A.owner('pace', { pace: 0 });
  const h1 = await A.owner('hash');
  await A.stop(); A = await start({ persist: P, vars, key });
  const s1 = await A.status(), h1b = await A.owner('hash');
  check(s1.restored && s1.restored.ok, 'paused and stopped: the snapshot opened is the one kept (hash checked on opening)', JSON.stringify(s1.restored));
  check(h1b.ms === h1.ms && h1b.hash === h1.hash, 'paused and stopped: back at the very moment, the identical world', `${h1.ms} ${h1.hash} -> ${h1b.ms} ${h1b.hash}`);
  // 2. running at 120 times, killed outright between two snapshots: back from the last snapshot, lived on to the same
  await A.owner('pace', { pace: 120 }); await B.owner('pace', { pace: 120 });
  await sleep(70000);                                                // (two hours of the world and more: tallies written)
  const before = (await A.owner('stream', { n: 200 })).rows.filter((r) => r.kind === 'tally');
  const keptAt = (await A.status()).kept.ms;
  A.kill(); await sleep(1500);
  A = await start({ persist: P, vars, key });
  const s2 = await A.status();
  check(s2.restored && s2.restored.ok && s2.restored.ms === keptAt, 'killed while running: it opens its last snapshot, hash checked', `${JSON.stringify(s2.restored)} kept at ${keptAt}`);
  await sleep(40000);
  const after = new Map((await A.owner('stream', { n: 300 })).rows.filter((r) => r.kind === 'tally').map((r) => [r.ms, r.data]));
  const relived = before.filter((r) => r.ms > keptAt && after.has(r.ms));
  check(relived.length >= 1 && relived.every((r) => after.get(r.ms) === r.data), 'the hours lived again after the kill have the tallies they had before it', `${relived.length} hours lived twice, ${relived.filter((r) => after.get(r.ms) !== r.data).length} differ`);
  // 3. stopped gently while running
  await A.stop(); A = await start({ persist: P, vars, key });
  const s3 = await A.status();
  check(s3.restored && s3.restored.ok, 'stopped while running: back from its snapshot, hash checked', JSON.stringify(s3.restored));
  // A and B to the same later moment
  const [a, b] = [await A.owner('hash'), await B.owner('hash')];
  const M = (Math.floor(Math.max(a.ms, b.ms) / 3600000) + 2) * 3600000;
  const [ta, tb] = [await A.owner('to', { ms: M }), await B.owner('to', { ms: M })];
  check(ta.ok && tb.ok && ta.hash === tb.hash, 'after three stops (one a kill), A is the identical world to B, never stopped, at the same moment', `ms ${M}: ${ta.hash} vs ${tb.hash}`);
  console.log(JSON.stringify({ proof: { seed: SEED, ms: M, stopped: ta.hash, never: tb.hash, pausedStop: [h1.hash, h1b.hash], restored: [s1.restored, s2.restored, s3.restored] } }));
} finally { await A.stop(); await B.stop(); }
done('restore');
