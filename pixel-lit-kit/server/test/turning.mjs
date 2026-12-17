// The restart (build 55): the second land on the server, the real clock, the Turning, sand for its glass, and the ages
// before. Node first, then local servers (wrangler dev), each with its own storage:
//   T1 (node) the real clock and the glass (demo/saga/realclock.js): New York's wall clock agrees with Intl at every 7th
//      minute of 2025-2031; the Turning's Sunday is a Sunday at 7 pm there, three days at least after the last; the glass
//      turns on its Sunday by itself, sooner with sand, never sooner than three days; the clocks going forward and back.
//   T2 a valley begun now is of the second land and on the real clock: it opens on New York's date and hour; its snapshot
//      carries S.gen, S.known, S.fords, S.naps and a bridge, and opens in node as the same world.
//   T3 it is stopped and started again: back from its snapshot, hash for hash (gen 2, on the real clock).
//   T4 sand: a point a grain, from the pool, taken only when the glass takes it; told to every watcher; the bad asks refused.
//   T5 the Turning: lived in slices, a valley year to the same date and hour; every watcher told, then sent the valley a
//      year on, which opens as the server's world; the glass starts again.
//   T6 a new age: one-shot, owner-only; the age before kept read-only and openable (GET /v/shared/ages, /age?e=), the new
//      valley of the second land.
//   T7 the deploy path: a valley begun before build 55 (the first land, twelve times) is carried over unchanged, hash for
//      hash, and the new age then keeps it and begins the second land.
import { start, live, sleep, check, done, watcher, until, snapText, ORIGIN, KIT } from './lib.mjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { pathToFileURL } from 'url';

const imp = (f) => import(pathToFileURL(path.join(KIT, f)).href + '?b=67');
const RC = await imp('demo/saga/realclock.js');
const { createSim } = await imp('demo/saga/sim.js');
const { hashText } = await imp('demo/saga/stats.js');
const { calendarOf, MS } = await imp('demo/saga/clock.js');
const { HOUR, DAY, YEARMS } = RC;

// --- T1, in node ----------------------------------------------------------------------------------------------------------
{
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  let bad = 0, n = 0;
  for (let t = Date.UTC(2025, 0, 1); t < Date.UTC(2032, 0, 1); t += 7 * 60000) {
    const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value])), w = new Date(RC.wall(t));
    if (w.getUTCFullYear() !== +p.year || w.getUTCMonth() + 1 !== +p.month || w.getUTCDate() !== +p.day || w.getUTCHours() !== +p.hour % 24 || w.getUTCMinutes() !== +p.minute) bad++;
    n++;
  }
  check(bad === 0, 'T1 New York\'s wall clock agrees with Intl at every 7th minute of 2025-2031', `${n} moments, ${bad} differ`);
  let badSun = 0;
  for (let i = 0; i < 3000; i++) {
    const last = Date.UTC(2026, 0, 1) + Math.floor(i * 1234567.891 * 41) % (5 * 365 * DAY), s = RC.nextSunday(last), w = new Date(RC.wall(s));
    if (w.getUTCDay() !== 0 || w.getUTCHours() !== 19 || w.getUTCMinutes() !== 0 || s < last + RC.HOLD || s >= last + RC.HOLD + 7 * DAY) badSun++;
  }
  check(badSun === 0, 'T1 the Turning\'s Sunday is a Sunday at 7:00 pm in New York, at least three days and less than ten after the last (3,000 moments, across the changes of the clocks)', `${badSun} wrong`);
  const g = RC.freshGlass(Date.UTC(2027, 3, 2, 14)), at0 = RC.turnAt(g);
  const g500 = { ...g, sand: 500 }, gFull = { ...g, sand: 1000 };
  check(at0 === g.due && RC.fallen(g, g.due) === 1000 && RC.fallen(g, g.due - 60000) < 1000, 'T1 with no sand the glass runs down by itself and turns on its Sunday', `${new Date(at0).toISOString()}`);
  check(RC.turnAt(g500) < at0 && RC.fallen(g500, RC.turnAt(g500)) >= 1000 && RC.fallen(g500, RC.turnAt(g500) - 60000) < 1000, 'T1 sand brings it sooner: it turns the moment what ran down and what was added come to 1,000');
  check(RC.turnAt(gFull) === g.last + RC.HOLD && RC.room(gFull, g.last + DAY) === 0 && RC.sooner(gFull, 1) === 0, 'T1 never sooner than three days after the last Turning, and a full glass takes no more');
  check(RC.sooner(g, 1) > 0 && Math.abs(RC.sooner(g, 1) - (g.due - g.last) / 1000) < 1000, 'T1 a grain brings it sooner by a thousandth of the time between the two', `${RC.sooner(g, 1)} ms`);
  // the clocks: forward in March (the valley lives the skipped hour at once), back in November (it stands an hour)
  const a = { ms: 100 * DAY + 12 * HOUR, w: RC.wall(Date.UTC(2027, 2, 13, 17)) };        // (12:00 noon EST, Saturday 13 March 2027)
  const sun = RC.goalOf(a, Date.UTC(2027, 2, 14, 16));                                      // (12:00 noon EDT, the next day: 23 real hours on)
  check(sun - a.ms === DAY, 'T1 the clocks go forward: 23 real hours later the valley is a whole day on, at the same hour', `${(sun - a.ms) / HOUR} h`);
  const b = { ms: 0, w: RC.wall(Date.UTC(2027, 10, 6, 16)) }; let most = -1, held = 0;
  for (let t = Date.UTC(2027, 10, 7, 4); t < Date.UTC(2027, 10, 7, 9); t += 60000) { const g2 = RC.goalOf(b, t); if (g2 <= most) held++; most = Math.max(most, g2); }
  check(held === 60, 'T1 the clocks go back: the valley waits one hour (60 minutes held), never going back in time', `${held} minutes held`);
  const into = RC.intoYear(RC.wall(Date.UTC(2027, 3, 2, 14))), near = RC.nearest(Date.UTC(2027, 3, 2, 14), 5 * YEARMS + into + 3 * HOUR);
  check(near === 5 * YEARMS + into, 'T1 a year on, to the same date and hour (nearest)');
}

const pepper = crypto.randomBytes(32).toString('hex');
// The real clock's "now" for the tests: 2 April 2027 10:00 in New York (thirteen days and ten hours into the valley year)
const CLOCK_AT = Date.UTC(2027, 2, 20, 4) + 13 * DAY + 10 * HOUR;
const P = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'valley-turning-'));
const vars = { CLOCK: 'et', CLOCK_AT: String(CLOCK_AT), ACCOUNT_PEPPER: pepper, LEAD_DAYS: '13', TICK_MS: '1000', INFLUENCE_PRESSESPERPOOL: '200', INFLUENCE_ASKSPERPOOL: '2000' };
let srv = await start({ persist: P, vars });
const key = srv.key;
const newDev = () => crypto.randomBytes(32).toString('base64url');
async function ask(op, body, { ip = 'turn', origin = ORIGIN } = {}) {
  const headers = { 'content-type': 'application/json', 'x-test-ip': ip }; if (origin) headers.origin = origin;
  const r = await fetch(`${srv.url}/i/${op}`, { method: 'POST', headers, body: JSON.stringify(body) });
  return { status: r.status, j: await r.json().catch(() => ({})) };
}
const getAges = async (q = '', origin = ORIGIN) => fetch(`${srv.url}/v/shared/${q}`, { headers: { 'x-test-ip': 'ages-' + Math.random(), ...(origin ? { origin } : {}) } });
const opensAs = (text) => { const w = createSim({ state: text }); w.listen(false); return w; };
const report = {};

try {
  // --- T2 -----------------------------------------------------------------------------------------------------------------
  await live(srv, 240000).catch(() => null);
  await srv.owner('restart', { seed: 42, leadDays: 13 });
  let t0 = Date.now(); const st = await live(srv, 300000); report.growS = (Date.now() - t0) / 1000;
  const into = RC.intoYear(RC.wall(st.now)), cal = calendarOf(st.ms / MS);
  check(st.gen === 2 && st.clock === 'et' && !!st.glass, 'T2 a valley begun now is of the second land (gen 2) and on the real clock, with an hourglass', `gen ${st.gen}, clock ${st.clock}`);
  check(cal.doy === Math.floor(into / DAY) && Math.abs((st.ms % DAY) - (into % DAY)) < 5 * 60000, 'T2 it opens on New York\'s date and hour: the valley\'s day of the year and hour are the real ones', `valley doy ${cal.doy} ${(st.ms % DAY / HOUR).toFixed(2)} h; real doy ${Math.floor(into / DAY)} ${(into % DAY / HOUR).toFixed(2)} h`);
  check(st.glass.due === RC.nextSunday(st.glass.last) && new Date(RC.wall(st.glass.due)).getUTCDay() === 0, 'T2 its glass is to turn on the first Sunday at 7 pm at least three days on', RC.etWords(st.glass.due).date);
  const w = await watcher(srv, { ip: 'turn-w1' });
  const hi = await until(() => w.msgs.find((m) => m.t === 'hi'));
  await until(() => hi && hi.snap && w.bins.length >= hi.snap.parts);
  const text = snapText(w.bins), save = JSON.parse(text), copy = opensAs(text);
  check(hi.clock === 'et' && hi.pace === 1 && !!hi.glass, 'T2 a watcher is told the clock (real, one to one) and the glass', `pace ${hi.pace}`);
  check(hashText(text) === hi.snap.hash && copy.hash() === hi.snap.hash, 'T2 the snapshot sent is the one kept and opens in node as the same world');
  const S = copy.S, bridges = S.buildings.filter((b) => b.kind === 'bridge');
  check(S.gen === 2 && save.gen === 2 && !!S.known && !!save.known && Array.isArray(S.fords) && S.fords.length > 0 && !!save.naps, 'T2 the snapshot carries S.gen, S.known, S.fords and S.naps', `fords ${S.fords?.length}, known ${!!S.known}`);
  check(bridges.length >= 1 && bridges.some((b) => b.prog >= 1), 'T2 and the bridge its people built (seed 42: marked and finished in the first fortnight)', bridges.map((b) => `${b.prog}`).join(','));
  report.gen2 = { people: S.people.length, fords: S.fords.length, bridges: bridges.length, size: hi.snap.size, gz: hi.snap.gz };

  // --- T3 -----------------------------------------------------------------------------------------------------------------
  await srv.owner('pace', { pace: 0 });
  const h1 = await srv.owner('hash');
  await srv.stop(); srv = await start({ persist: P, vars, key });
  const s1 = await srv.status(), h1b = await srv.owner('hash');
  check(s1.restored && s1.restored.ok && h1b.ms === h1.ms && h1b.hash === h1.hash && h1b.gen === 2, 'T3 stopped and started again: back from its snapshot, the identical world of the second land, hash for hash', `${h1.hash} -> ${h1b.hash}`);
  await srv.owner('pace', { pace: 1 });
  const s1b = await until(async () => { const s = await srv.status(); return s.state === 'live' && s.goal - s.ms < 60000 ? s : null; }, 60000);
  check(!!s1b, 'T3 and set going again it catches up to the real date and hour');

  // --- T4 -----------------------------------------------------------------------------------------------------------------
  const dev = newDev(), w2 = await watcher(srv, { ip: 'turn-w2' });
  await until(() => w2.msgs.find((m) => m.t === 'hi'));
  const p0 = await ask('pool', { dev });
  const before = (await srv.status()).glass;
  const sd = await ask('sand', { dev, g: 2, n: 1 });
  const after = (await srv.status()).glass;
  check(sd.status === 200 && sd.j.g === 2 && sd.j.cost === 2 && sd.j.pool.points === p0.j.pool.points - 2, 'T4 two grains cost two points from the pool', `${p0.j.pool?.points} -> ${sd.j.pool?.points}`);
  check(after.sand === before.sand + 2 && after.people === 1 && after.at === before.at - sd.j.sooner && sd.j.sooner > 0, 'T4 the glass has them: it turns sooner by what they bring, and one person is counted (never who)', `${sd.j.sooner} ms sooner`);
  const told = await until(() => w2.msgs.find((m) => m.t === 'sand'));
  check(!!told && told.g === 2 && told.glass.sand === after.sand && !('pool' in told) && !('dev' in told), 'T4 every watcher is told: so many grains, and the glass as it is now; nothing about who');
  check((await ask('sand', { dev, g: 2, n: 1 })).status === 409, 'T4 the same number twice is refused');
  check((await ask('sand', { dev, g: 30, n: 2 })).status === 402 && (await ask('pool', { dev })).j.pool.points === sd.j.pool.points, 'T4 more grains than the pool holds is refused, and nothing is taken');
  for (const [body, what] of [[{ dev, g: 0, n: 3 }, 'no grains'], [{ dev, g: 31, n: 3 }, 'over a pool\'s cap'], [{ dev, g: 1.5, n: 3 }, 'half a grain'], [{ dev, g: 1, n: 3, at: 1 }, 'a moment named by the page'], [{ dev, n: 3 }, 'no count']]) check((await ask('sand', body)).status === 400, `T4 refused at the door: ${what}`);
  check((await ask('sand', { dev, g: 1, n: 4 }, { origin: null })).status === 403, 'T4 refused: not from the site\'s pages');

  // --- T5 -----------------------------------------------------------------------------------------------------------------
  const g0 = (await srv.status()).glass;
  await srv.owner('clock', { ms: g0.at + 1000 });                     // (the real clock to just past the moment the glass turns)
  t0 = Date.now();
  const turning = await until(async () => { const s = await srv.status(); return s.state === 'turning' ? s : null; }, 30000, 100);
  let refusedInTurn = null;
  if (turning) { const r = await ask('sand', { dev, g: 1, n: 5 }); refusedInTurn = r.status === 409 && /Turning is under way/.test(r.j.why); }
  const back = await until(async () => { const s = await srv.status(); return s.state === 'live' && s.turns && s.turns.length === 1 ? s : null; }, 600000, 500);
  report.turnS = (Date.now() - t0) / 1000;
  const rec = back && back.turns[0];
  check(!!turning && !!back, 'T5 the glass turns by itself at its moment: the valley is turning, then live again', `${report.turnS} s`);
  if (refusedInTurn != null) check(refusedInTurn, 'T5 sand is refused while the Turning is under way, and nothing is taken');
  const cf = calendarOf(rec.from / MS), ct = calendarOf(rec.to / MS), intoAt = RC.intoYear(RC.wall(rec.at));
  check(Math.abs(rec.to - rec.from - YEARMS) <= DAY && ct.year === cf.year + 1 && rec.to % YEARMS === intoAt, 'T5 it lived one valley year, to the same date and hour as the moment it began, a year on', `year ${cf.year} -> ${ct.year}; ${(rec.to - rec.from) / DAY} days`);
  check(rec.alarms >= 1 && rec.busy > 0, 'T5 it was lived in slices, at alarms (the time is kept)', `${rec.alarms} alarms, ${rec.busy} ms busy`);
  report.turn = { alarms: rec.alarms, busyMs: rec.busy, people: back.people };
  check(back.glass.n === 1 && back.glass.sand === 0 && back.glass.last === rec.at && back.glass.people === 0, 'T5 the glass starts again from the moment it turned, empty');
  const ws = w2.msgs.map((m) => m.t), iT = ws.indexOf('turning'), iD = ws.indexOf('turned'), hi2 = w2.msgs.slice(iD + 1).find((m) => m.t === 'hi');
  check(iT >= 0 && iD > iT && !!hi2 && hi2.snap && hi2.snap.ms >= rec.to, 'T5 every watcher is told it began and that it is done, and is sent the valley a year on');
  await until(() => hi2 && w2.bins.length >= hi2.snap.parts + (w2.msgs.find((m) => m.t === 'hi').snap.parts), 20000);
  const after2 = w2.bins.slice(w2.bins.length - hi2.snap.parts), t2 = snapText(after2), c2 = opensAs(t2);
  check(hashText(t2) === hi2.snap.hash && c2.hash() === hi2.snap.hash && c2.S.gen === 2, 'T5 the valley a year on opens as the server\'s world');
  check(c2.S.events.some((e) => e.t * MS > rec.from) && rec.next > 0, 'T5 the year\'s lines are in it, after the line it began at (for the recap)');
  w.ws.close(); w2.ws.close();

  // --- T6 -----------------------------------------------------------------------------------------------------------------
  const w3 = await watcher(srv, { ip: 'turn-w3' }); await until(() => w3.msgs.find((m) => m.t === 'hi'));
  const ep = (await srv.status()).valley;
  check((await srv.owner('newage', { confirm: ep + 7 })).ok === false, 'T6 a new age must name the valley it ends: another number is refused');
  const na = await srv.owner('newage', { confirm: ep });
  check(na.ok && na.kept.epoch === ep && na.valley === ep + 1 && na.gen === 2 && na.clock === 'et', 'T6 the new age: the valley kept, a new one begun (second land, real clock)', JSON.stringify(na).slice(0, 200));
  check((await srv.owner('newage', { confirm: ep })).ok === false, 'T6 the same ask made again does nothing (one-shot)');
  const closed = await until(() => w3.closed, 10000);
  check(!!closed && closed.code === 4010, 'T6 the watchers are let go, told a new age is beginning', closed && closed.reason);
  const ag = await getAges('ages');
  const list = (await ag.json()).ages || [];
  check(ag.status === 200 && list.some((a) => a.epoch === ep && a.hash === na.kept.hash && a.gen === 2), 'T6 the ages before are listed for anyone', `${list.length} age(s)`);
  const one = await getAges(`age?e=${ep}`), bytes = Buffer.from(await one.arrayBuffer()), oldText = zlib.gunzipSync(bytes).toString('utf8');
  check(one.status === 200 && hashText(oldText) === na.kept.hash && opensAs(oldText).hash() === na.kept.hash, 'T6 the age before is sent as it was kept, and opens as that world, read-only', `${bytes.length} bytes`);
  check((await getAges(`age?e=${ep}`, null)).status === 403 && (await getAges('age?e=x')).status === 400 && (await getAges('age?e=99')).status === 404, 'T6 an age is sent only to the site\'s pages; a bad or unknown number is refused');
  const ns = await live(srv, 300000);
  check(ns.valley === ep + 1 && ns.gen === 2 && ns.clock === 'et' && ns.glass && ns.glass.n === 0, 'T6 the new valley opens on the real clock with a new glass');
  check((await srv.owner('stream', { n: 50 })).rows.every((r) => r.kind !== 'turned'), 'T6 the new valley\'s stream begins empty (the old one is kept with its age)');
} finally { await srv.stop(); }

// --- T7: the deploy path -------------------------------------------------------------------------------------------------
{
  const P2 = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'valley-carry-'));
  const old = { CLOCK: 'pace', GEN: '1', LEAD_DAYS: '2', TICK_MS: '1000' };
  let s2 = await start({ persist: P2, vars: old });
  try {
    await live(s2);
    await s2.owner('pace', { pace: 0 }); const h = await s2.owner('hash');
    await s2.stop();
    s2 = await start({ persist: P2, vars: { ...vars }, key: s2.key });          // (build 55's settings: CLOCK et, gen 2 by default)
    const st2 = await s2.status(), h2 = await s2.owner('hash');
    check(st2.restored && st2.restored.ok && h2.hash === h.hash && h2.ms === h.ms && h2.gen === 1 && !st2.clock, 'T7 a valley begun before build 55 is carried over unchanged: the first land, its own pace, hash for hash', `gen ${h2.gen}, clock ${st2.clock || 'pace'}`);
    await s2.owner('pace', { pace: 12 });
    const no = await s2.owner('turn');
    check(no.ok === false, 'T7 it has no Turning (it keeps its pace until the new age)');
    const na = await s2.owner('newage', { confirm: st2.valley });
    check(na.ok && na.kept.gen === 1 && na.gen === 2 && na.clock === 'et', 'T7 the new age keeps it (first land) and begins the second land on the real clock');
    const l = await fetch(`${s2.url}/v/shared/age?e=${st2.valley}`, { headers: { origin: ORIGIN, 'x-test-ip': 'carry' } });
    const t = zlib.gunzipSync(Buffer.from(await l.arrayBuffer())).toString('utf8'), o = opensAs(t);
    check(l.status === 200 && hashText(t) === na.kept.hash && o.hash() === na.kept.hash && (o.S.gen || 1) === 1, 'T7 the age before opens as the world it was (the first land)', `gen ${o.S.gen || 1}`);
  } finally { await s2.stop(); }
}
console.log(JSON.stringify({ turning: report }));
done('turning');
