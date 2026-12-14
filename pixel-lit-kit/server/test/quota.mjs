// The Free plan's quota of rows written (hotfix 55): past 100,000 rows written in a UTC day, every write a Durable Object
// tries throws "Exceeded allowed rows written in Durable Objects free tier." until 00:00 UTC. The valley must not go down
// with it. Here the quota is met on purpose (owner op `quota`, DEV only: every write statement throws that error, and with
// 'all' setting the alarm too), and:
//   Q1  the valley's writes pause; status answers (writes: "paused", and when they resume), the world goes on living
//   Q2  a watcher joins and is sent the valley, and ticks keep coming
//   Q3  what must be kept is refused, 503 with why "resting" (a press, sand, an ad, an account made, a sign-in); nothing
//       is taken from the pool; the front does not close every path for it (status and sockets still answer)
//   Q4  a pool can still be looked at
//   Q5  with the alarm refused too, whoever asks has the world lived on (status moves on)
//   Q6  the quota met no more (00:00 UTC): writing resumes at the next try, the world is kept at once, a press goes through
//   Q7  the valley's own count over dayRows pauses writes as well, and they resume the next day
//   Q8  stopped and started again after all that: back from its snapshot, the same valley, hash checked
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { start, live, watcher, until, check, done, sleep, ORIGIN } from './lib.mjs';

const pepper = crypto.randomBytes(32).toString('hex');
const P = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'valley-quota-'));
const vars = { ACCOUNT_PEPPER: pepper, LEAD_DAYS: '2', TICK_MS: '1000', PRESS_LEAD_MS: '1000' };
let srv = await start({ persist: P, vars });
const key = srv.key;
async function ask(op, body, { ip = 'quota', token = null } = {}) {
  const headers = { 'content-type': 'application/json', 'x-test-ip': ip, origin: ORIGIN };
  if (token) headers.authorization = `Bearer ${token}`;
  const r = await fetch(`${srv.url}/i/${op}`, { method: 'POST', headers, body: JSON.stringify(body) });
  return { status: r.status, j: await r.json().catch(() => ({})), resting: r.headers.get('x-resting') };
}
async function acct(op, body = {}) {
  const r = await fetch(`${srv.url}/a/${op}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-test-ip': 'quota-a', origin: ORIGIN }, body: JSON.stringify(body) });
  return { status: r.status, j: await r.json().catch(() => ({})) };
}
const dev = crypto.randomBytes(32).toString('base64url');
const resting = (r) => r.status === 503 && r.j.why === 'resting' && r.j.resting === 'writes' && r.j.until > Date.now() && !r.resting;

try {
  const st = await live(srv);
  check(st.state === 'live' && st.writes === 'ok', 'the valley is live and writing', st.writes);
  const p0 = await ask('pool', { dev });
  const hash0 = await srv.owner('hash');
  const v0 = { x: 10, z: 10 };      // (a calm, anywhere: nothing to calm costs nothing, and is still a press asked)
  const kept0 = (await srv.status()).kept;

  // --- Q1 ---------------------------------------------------------------------------------------------------------------
  await srv.owner('quota', { on: true });
  const paused = await until(async () => { const s = await srv.status(); return s.writes === 'paused' ? s : null; }, 15000, 300);
  check(!!paused && paused.writesUntil > Date.now() && paused.state === 'live', 'Q1 met the quota: writes pause, status answers and says until when', paused && `${paused.writes} until ${new Date(paused.writesUntil).toISOString()}`);
  const a = await srv.status(), b = await until(async () => { const s = await srv.status(); return s.ms > a.ms ? s : null; }, 15000, 500) || await srv.status();      // (no watcher: an alarm a few seconds apart)
  check(b.ms > a.ms && b.state === 'live', 'Q1 ... and the world goes on living in memory', `${a.ms} -> ${b.ms}`);

  // --- Q2 ---------------------------------------------------------------------------------------------------------------
  const w = await watcher(srv, { ip: 'quota-w' });
  const hi = await until(() => w.msgs.find((m) => m.t === 'hi'));
  await until(() => hi && w.bins.length >= hi.snap.parts);
  const t0 = w.msgs.filter((m) => m.t === 'tick').length; await sleep(3500);
  const ticks = w.msgs.filter((m) => m.t === 'tick');
  check(!!hi && hi.st === 'live' && !!hi.snap && hi.writes === 'paused' && w.bins.length >= hi.snap.parts && !w.closed, 'Q2 a watcher joins while paused and is sent the valley', hi && JSON.stringify({ st: hi.st, writes: hi.writes, closed: w.closed }));
  check(ticks.length - t0 >= 2 && ticks.at(-1).writes === 'paused', 'Q2 ... and its ticks keep coming (saying writes are paused)', `${ticks.length - t0} ticks`);

  // --- Q3 ---------------------------------------------------------------------------------------------------------------
  const press = await ask('press', { dev, k: 'calm', x: v0.x, z: v0.z, n: 1 });
  const sand = await ask('sand', { dev, g: 1, n: 2 });
  const ad = await ask('ad', { dev, step: 'start' });
  const made = await acct('start');
  const signin = await acct('signin', { code: 'AAAA-BBBB-CCCC-DDDD' });
  check(resting(press), 'Q3 a press is refused: 503, why "resting", until when (no x-resting)', `${press.status} ${JSON.stringify(press.j)}`);
  check(resting(sand) && resting(ad), 'Q3 sand and an ad are refused the same way', `${sand.status} ${ad.status}`);
  check(made.status === 503 && made.j.why === 'resting' && signin.status === 503 && signin.j.why === 'resting', 'Q3 an account made, a sign-in: refused, why "resting"', `${made.status} ${signin.status}`);
  const after = await srv.status(), w2 = await watcher(srv, { ip: 'quota-w2' }), hi2 = await until(() => w2.msgs.find((m) => m.t === 'hi'));
  check(after.state === 'live' && !!hi2, 'Q3 ... and status and sockets still answer after those refusals (the front did not close the valley)');
  w2.ws.close();

  // --- Q4 ---------------------------------------------------------------------------------------------------------------
  const look = await ask('pool', { dev });
  check(look.status === 200 && look.j.pool.points === p0.j.pool.points && look.j.writes === 'paused', 'Q4 the pool can still be looked at, and nothing was taken from it', `${look.status} ${look.j.pool && look.j.pool.points} (was ${p0.j.pool.points})`);

  // --- Q5 ---------------------------------------------------------------------------------------------------------------
  await srv.owner('quota', { on: 'all' });
  await sleep(2500);
  const c = await srv.status(); await sleep(6000); const d = await srv.status();
  check(c.state === 'live' && d.ms > c.ms && d.writes === 'paused', 'Q5 the alarm refused too: whoever asks has the world lived on', `${c.ms} -> ${d.ms}`);

  // --- Q6 ---------------------------------------------------------------------------------------------------------------
  await srv.owner('quota', { on: false, probe: true });
  await srv.status();                                        // (an ask sets the lost alarm again)
  const back = await until(async () => { const s = await srv.status(); return s.writes === 'ok' && s.kept && s.kept.ms > kept0.ms + 1 ? s : null; }, 20000, 300);
  check(!!back, 'Q6 the quota met no more: writes resume at the next try, and the world as it stands is kept at once', back && `kept at ${back.kept.ms} (before the pause ${kept0.ms})`);
  const press2 = await ask('press', { dev, k: 'calm', x: v0.x, z: v0.z, n: 3 });
  check(press2.status === 200 || (press2.status === 409 && press2.j.given), 'Q6 ... and a press goes through again (or is refused by the valley itself, its cost given back)', `${press2.status} ${press2.j.why || press2.j.how}`);
  const day = await srv.owner('day');
  check(day.writes === 'ok' && day.today.rows > 0 && Object.keys(day.rowsBy).length > 0, 'Q6 the day\'s rows are counted from what SQLite reports', JSON.stringify(day.rowsBy).slice(0, 300));

  // --- Q7 ---------------------------------------------------------------------------------------------------------------
  await srv.owner('quota', { rows: 80000 });
  const bud = await until(async () => { const s = await srv.status(); return s.writes === 'paused' ? s : null; }, 10000, 300);
  check(!!bud && (await ask('press', { dev, k: 'calm', x: v0.x, z: v0.z, n: 4 })).j.why === 'resting', 'Q7 over the day\'s own cap of rows, writes pause too (spends refused, the valley open)');
  await srv.owner('quota', { rows: 0, probe: true });
  const bud2 = await until(async () => { const s = await srv.status(); return s.writes === 'ok' ? s : null; }, 10000, 300);
  check(!!bud2, 'Q7 ... and resume with the next day');

  // --- Q8 ---------------------------------------------------------------------------------------------------------------
  await srv.owner('keep');
  await srv.stop(); srv = await start({ persist: P, vars, key });
  const s8 = await srv.status(), h8 = await srv.owner('hash');
  check(s8.restored && s8.restored.ok && s8.valley === st.valley && h8.seed === hash0.seed && s8.state === 'live', 'Q8 started again: back from its snapshot, the same valley (number, seed), hash checked', JSON.stringify({ restored: s8.restored, valley: s8.valley }));
  w.ws.close();
} finally { await srv.stop(); }
done('quota');
