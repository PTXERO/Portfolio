// Influence, held to its word by somebody trying to cheat it, against a local server (wrangler dev). Written apart from
// src/pools.js, from what a page can send, not from how the server is built: every trick below must fail, and the
// honest path must still work. Each line of server/SECURITY.md's Influence rows names the check here that proves it.
//
//   C1  the New York day: the server's own reckoning agrees with Intl's America/New_York, minute by minute, 2024-2030
//   C2  replaying the daily grant: twenty asks at once, and more later, give the free points once a day
//   C3  replaying ads: an ad ended before its time, ended twice, ended at once by two asks, ended with a made-up ticket or
//       another pool's ticket: one point for one ad watched to its end, no more
//   C4  ads beyond ten a day: the eleventh is refused (and said when more come); a full pool is not paid for ads
//   C5  forged asks: a cost, an amount, points, a moment, an outcome or any other field the page has no business sending;
//       negative, fractional, huge and non-numeric numbers; unknown powers; malformed device secrets; other origins: all 400/403
//   C6  forging spends: a press costs the server's price, the pool goes down by exactly that; a press number used twice is
//       refused and costs nothing; too little Influence is refused, with why and when there will be enough
//   C7  racing double-spends: many presses at once from a pool that can afford one: exactly one is taken
//   C8  clock tricks: the day is the server's (a page cannot send one); a server clock that runs back does not give the
//       day's points again, nor reset the day's ads; only a real new day does
//   C9  spoofing: another device's secret is another pool (nothing of it can be seen or spent without the secret);
//       made-up or malformed session tokens are refused; an account's pool is the same on every device signed in to it
//   C10 merging a device into an account: its points join, the same day's free points are not given twice, the day's ads
//       count together; the device is emptied; nothing double-counts when it signs in again
//   C11 pool farming: a few new pools per place a day (a cleared browser is a new, empty-handed pool after that)
//   C12 the cap: never more than thirty, whatever the days and ads
//   C13 the valley's own limits: a power the valley has had all it can take of is refused before anything changes, and
//       its cost given back; a blessing with nothing to answer costs nothing
//   C14 the server chooses when a press lands (a few seconds ahead, drawn at random): a page cannot choose the moment
//   C15 every watcher is told the press (power, place, moment, number, who), applies it at that moment, and comes out the
//       same world as the server's (the tally); a page that joins later is sent a valley that already has it
//   C17 (build 58) a hand to the work: Hasten costs 3 and A blessing 5, the server's prices; whom a hasten is aimed at (w)
//       is a person's number or nothing (forged, it is refused, and on any other power it is refused); a hasten with
//       nobody there, on nobody of that number, or on a task hastened already, and a blessing on a village blessed
//       already, come to nothing and cost nothing; every watcher is told whom a hasten was aimed at
//   C16 no secret kept: no device secret, ticket or address in any table; an account's export holds its pool, deleting
//       the account erases it; the old account press path is gone
import crypto from 'crypto';
import path from 'path';
import { pathToFileURL } from 'url';
import { start, live, watcher, until, check, done, sleep, snapText, ORIGIN, KIT } from './lib.mjs';
import { etDay, etMidnightAfter, COSTS, INFLUENCE } from '../src/influence.js';

const { createSim } = await import(pathToFileURL(path.join(KIT, 'demo/saga/sim.js')).href + '?b=70');
const { tally } = await import(pathToFileURL(path.join(KIT, 'demo/saga/tally.js')).href + '?b=70');
const { hashText } = await import(pathToFileURL(path.join(KIT, 'demo/saga/stats.js')).href + '?b=70');

// --- C1, in node -------------------------------------------------------------------------------------------------------
{
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  let bad = 0, n = 0;
  for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2031, 0, 1); t += 7 * 60000) { const p = f.format(new Date(t)); if (Math.floor(Date.UTC(+p.slice(0, 4), +p.slice(5, 7) - 1, +p.slice(8, 10)) / 864e5) !== etDay(t)) bad++; n++; }
  const m = etMidnightAfter(Date.UTC(2026, 2, 8, 12)), m2 = etMidnightAfter(Date.UTC(2026, 10, 1, 3));
  check(bad === 0 && etDay(m) === etDay(m - 1) + 1 && etDay(m2) === etDay(m2 - 1) + 1, 'C1 the New York day agrees with Intl at every 7th minute of 2024-2030, across each change of the clocks', `${n} moments, ${bad} differ`);
}

const pepper = crypto.randomBytes(32).toString('hex');
const AD_MS = 600;
// (LEAD_DAYS 10.17: the valley opens at about 10 am of its eleventh day; it is begun again on seed 77 below, for C17)
const srv = await start({ vars: { ACCOUNT_PEPPER: pepper, LEAD_DAYS: '10.17', TICK_MS: '1000', PRESS_LEAD_MS: '2000', INFLUENCE_ADMS: String(AD_MS), INFLUENCE_PRESSESPERPOOL: '200', INFLUENCE_ASKSPERPOOL: '2000', LIMIT_PRESSESPERIP: '400', LIMIT_PRESSESPERDAY: '400' } });
const newDev = () => crypto.randomBytes(32).toString('base64url');
// a page's ask, as a page would make it (its Origin; a place, by the test header; a device secret; maybe a session)
async function ask(op, body, { ip = 'cheat', token = null, auth = null, origin = ORIGIN, raw = null } = {}) {
  const headers = { 'content-type': 'application/json', 'x-test-ip': ip };
  if (origin) headers.origin = origin;
  if (auth != null) headers.authorization = auth; else if (token) headers.authorization = `Bearer ${token}`;
  const r = await fetch(`${srv.url}/i/${op}`, { method: 'POST', headers, body: raw ?? JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch { /* not json */ }
  return { status: r.status, j: j || {} };
}
async function acct(op, body = {}, { ip = 'cheat-acct', token = null } = {}) {
  const headers = { 'content-type': 'application/json', 'x-test-ip': ip, origin: ORIGIN };
  if (token) headers.authorization = `Bearer ${token}`;
  const r = await fetch(`${srv.url}/a/${op}`, { method: 'POST', headers, body: JSON.stringify(body) });
  return { status: r.status, j: await r.json().catch(() => ({})) };
}
const pts = async (dev, o = {}) => (await ask('pool', { dev }, o)).j.pool?.points;
const adOnce = async (dev, o = {}) => { const s = await ask('ad', { dev, step: 'start' }, o); if (s.status !== 200) return s; await sleep(AD_MS + 80); return ask('ad', { dev, step: 'done', ticket: s.j.ticket }, o); };
let nN = 1; const nextN = () => nN++;

try {
  // (a valley of a known seed, so C17 has people at work that morning: seed 77 at day 10, 10 am, has three to six; a
  // random one may be all indoors in its first winter)
  await live(srv); await srv.owner('restart', { seed: 77, leadDays: 10.17 });
  const st = await live(srv);
  check(st.state === 'live', 'the valley was lived ahead and opened', `${st.people} people`);
  const S0 = await srv.owner('hash');
  const v0 = (await srv.status());
  const village = await (async () => { const w = await watcher(srv, { ip: 'cheat-w0' }); const hi = await until(() => w.msgs.find((m) => m.t === 'hi')); await until(() => w.bins.length >= hi.snap.parts); const sim = createSim({ state: snapText(w.bins) }); w.ws.close(); const v = sim.S.villages.find((u) => u.pop > 0); return { x: v.x, z: v.z, name: v.name }; })();

  // --- C17: a hand to the work (build 58; first, before a rain pressed sends the valley indoors) ----------------------------------------------------------------------------
  {
    const H = newDev(), o = { ip: 'cheat-c17' }; await ask('pool', { dev: H }, o);
    for (let i = 0; i < 10; i++) await adOnce(H, o);                                      // 13 points: a hasten, and two blessings asked
    const p0 = await pts(H, o);
    check(COSTS.hasten === 3 && COSTS.blessing === 5, 'C17 Hasten costs 3 and A blessing 5 (the owner\'s prices)', `${COSTS.hasten}, ${COSTS.blessing}`);
    const forged = [{ k: 'hasten', w: '7' }, { k: 'hasten', w: -1 }, { k: 'hasten', w: 0 }, { k: 'hasten', w: 1.5 }, { k: 'hasten', w: 2 ** 40 }, { k: 'hasten', w: null }, { k: 'rain', w: 5 }, { k: 'blessing', w: 5 }, { k: 'hasten', cost: 0 }, { k: 'blessing', hours: 99 }];
    const fs = []; for (const f of forged) fs.push((await ask('press', { dev: H, x: village.x, z: village.z, n: nextN(), ...f }, o)).status);
    check(fs.every((x) => x === 400) && (await pts(H, o)) === p0, 'C17 a forged target (not a whole person\'s number, or on any power but hasten), or a cost or a length sent: refused, nothing spent', fs.join(','));
    // whom to aim at: who has the most work in hand in the valley as a watcher sees it now
    const w3 = await watcher(srv, { ip: 'cheat-w3' }); const hi3 = await until(() => w3.msgs.find((m) => m.t === 'hi')); await until(() => w3.bins.length >= hi3.snap.parts);
    const seen = createSim({ state: snapText(w3.bins) }), cands = seen.S.people.filter((q) => !q.gone && !q.asleep && seen.C.workLeft(q) > 400).sort((a, b) => seen.C.workLeft(b) - seen.C.workLeft(a)).slice(0, 6);
    const nobody = await ask('press', { dev: H, k: 'hasten', x: 2, z: 2, n: nextN() }, o);
    check(nobody.status === 200 && nobody.j.how === 'none' && nobody.j.cost === 0 && nobody.j.given === 3 && nobody.j.pool.points === p0, 'C17 a hasten with nobody there comes to nothing and costs nothing', `${nobody.status} ${nobody.j.how} ${nobody.j.no || nobody.j.why || ''}`);
    const ghost = await ask('press', { dev: H, k: 'hasten', x: village.x, z: village.z, w: 2 ** 31 - 1, n: nextN() }, o);
    check(ghost.status === 200 && ghost.j.how === 'none' && ghost.j.given === 3 && ghost.j.pool.points === p0, 'C17 a hasten aimed at nobody of that number costs nothing', `${ghost.status} ${ghost.j.how} ${ghost.j.no || ghost.j.why || ''}`);
    // the busiest at work as a watcher saw them: the first whose task is still under way when the press lands is hastened
    let took = null, tries = [];
    for (const busy of cands) {
      const a = seen.pos(busy), h1 = await ask('press', { dev: H, k: 'hasten', x: a[0], z: a[1], w: busy.id, n: nextN() }, o); tries.push(`${busy.name}: ${h1.j.how} ${h1.j.no || ''}`);
      if (h1.status === 200 && h1.j.cost === 3 && h1.j.how === 'now') { took = { busy, a, h1 }; break; }
      if (!(h1.status === 200 && h1.j.given === 3)) { check(false, 'C17 a hasten that does not take costs nothing', JSON.stringify(h1.j).slice(0, 200)); break; }
    }
    check(!!took, 'C17 a hasten on somebody at work takes, for 3', `${cands.length} at work at day ${(seen.S.ms / 864e5).toFixed(2)} (gen ${seen.S.gen}); ${tries.join('; ')}; tasks: ${seen.S.people.filter((q) => !q.gone).slice(0, 8).map((q) => `${q.name}:${q.task ? q.task.k : "-"}:${Math.round(seen.C.workLeft(q))}${q.asleep ? ':asleep' : ''}`).join(' ')}`);
    if (took) {
      const { busy, a, h1 } = took, g1 = await until(() => w3.msgs.find((m) => m.t === 'god' && m.seq === h1.j.seq));
      const h2 = await ask('press', { dev: H, k: 'hasten', x: a[0], z: a[1], w: busy.id, n: nextN() }, o);
      check(h2.status === 200 && h2.j.how === 'none' && h2.j.given === 3 && h2.j.pool.points === p0 - 3 && /hastened already/.test(h2.j.no || ''), 'C17 a task is hastened once: the same task again comes to nothing and costs nothing', `${busy.name}: ${h2.j.how} ${h2.j.no || h2.j.why || ''}`);
      check(!!g1 && g1.k === 'hasten' && g1.w === busy.id && Array.isArray(g1.ev) && g1.ev.length === 1, 'C17 every watcher is told whom a hasten was aimed at, and its line', g1 ? JSON.stringify(g1).slice(0, 160) : 'nothing came');
      const rp = await ask('press', { dev: H, k: 'hasten', x: a[0], z: a[1], w: busy.id, n: nN - 1 }, o);
      check(rp.status === 409 && /already made/.test(rp.j.why), 'C17 the same press number again is refused', rp.j.why);
    }
    w3.ws.close();
    const before = await pts(H, o), b1 = await ask('press', { dev: H, k: 'blessing', x: village.x, z: village.z, n: nextN() }, o);
    const b2 = await ask('press', { dev: H, k: 'blessing', x: village.x, z: village.z, n: nextN() }, o);
    const blessed = b1.status === 200 && b1.j.cost === 5 && b1.j.how === 'now';
    check(blessed && b2.status === 200 && b2.j.how === 'none' && b2.j.given === 5 && b2.j.pool.points === before - 5, 'C17 A blessing costs 5; a village blessed already is not blessed again, and that costs nothing', `${b1.status} ${b1.j.how} ${b1.j.cost}; again ${b2.j.how} ${b2.j.no || b2.j.why || ''}`);
  }

  // --- C2: the daily grant, replayed ----------------------------------------------------------------------------------
  const A = newDev();
  const first = await ask('pool', { dev: A });
  check(first.status === 200 && first.j.pool.points === INFLUENCE.freePerDay && first.j.granted === INFLUENCE.freePerDay && first.j.pool.whose === 'device' && first.j.pool.free.today, 'C2 a new device pool is given the day\'s free points once', JSON.stringify(first.j.pool).slice(0, 160));
  const burst = await Promise.all(Array.from({ length: 20 }, () => ask('pool', { dev: A })));
  const again = await ask('pool', { dev: A });
  check(burst.every((r) => r.status === 200 && r.j.granted === 0 && r.j.pool.points === INFLUENCE.freePerDay) && again.j.pool.points === INFLUENCE.freePerDay, 'C2 twenty asks at once and one more later: no second grant the same day', burst.map((r) => r.j.granted).join(''));

  // --- C3: ads, replayed --------------------------------------------------------------------------------------------------
  const t1 = await ask('ad', { dev: A, step: 'start' });
  const early = await ask('ad', { dev: A, step: 'done', ticket: t1.j.ticket });
  check(t1.status === 200 && /^[A-Za-z0-9_-]{22}$/.test(t1.j.ticket) && early.status === 409 && /not finished/.test(early.j.why) && early.j.pool.points === 3, 'C3 an ad ended before its time gives nothing', early.j.why);
  const forged = await ask('ad', { dev: A, step: 'done', ticket: crypto.randomBytes(16).toString('base64url') });
  await sleep(AD_MS + 80);
  const two = await Promise.all([ask('ad', { dev: A, step: 'done', ticket: t1.j.ticket }), ask('ad', { dev: A, step: 'done', ticket: t1.j.ticket })]);
  const thrice = await ask('ad', { dev: A, step: 'done', ticket: t1.j.ticket });
  check(forged.status === 409 && two.filter((r) => r.status === 200).length === 1 && thrice.status === 409 && await pts(A) === 4, 'C3 one point for one ad: a made-up ticket, two ends at once, an end replayed later: only one is paid', `${forged.status} ${two.map((r) => r.status)} ${thrice.status}`);
  const B = newDev(); await ask('pool', { dev: B }, { ip: 'cheat-b' });
  const tA = await ask('ad', { dev: A, step: 'start' }); await sleep(AD_MS + 80);
  const stolen = await ask('ad', { dev: B, step: 'done', ticket: tA.j.ticket }, { ip: 'cheat-b' });
  const noStart = await ask('ad', { dev: B, step: 'done', ticket: tA.j.ticket }, { ip: 'cheat-b' });
  check(stolen.status === 409 && noStart.status === 409 && await pts(B, { ip: 'cheat-b' }) === 3, 'C3 another pool\'s ticket pays nothing to the pool that stole it', `${stolen.status} ${stolen.j.why}`);
  const mine = await ask('ad', { dev: A, step: 'done', ticket: tA.j.ticket });
  check(mine.status === 200 && mine.j.pool.points === 5, 'C3 ... and the ad is still its own pool\'s to end', String(mine.j.pool && mine.j.pool.points));

  // --- C4: ten ads a day -----------------------------------------------------------------------------------------------
  let paid = 0; for (let i = 0; i < 8; i++) { const r = await adOnce(A); if (r.status === 200) paid++; }
  const eleventh = await ask('ad', { dev: A, step: 'start' });
  check(paid === 8 && (await pts(A)) === 13 && eleventh.status === 429 && /10 ads today/.test(eleventh.j.why) && /midnight Eastern/.test(eleventh.j.why) && eleventh.j.retryAt === etMidnightAfter(Date.now()), 'C4 ten ads a day; the eleventh is refused, saying when more come', eleventh.j.why);

  // --- C5: forged asks --------------------------------------------------------------------------------------------------
  const P = { dev: A, k: 'rain', x: village.x, z: village.z };
  const forgedAsks = [
    ['press', { ...P, n: 1, cost: 0 }], ['press', { ...P, n: 1, cost: -5 }], ['press', { ...P, n: 1, amount: 1e9 }], ['press', { ...P, n: 1, points: 99 }],
    ['press', { ...P, n: 1, ms: 1 }], ['press', { ...P, n: 1, outcome: [1] }], ['press', { ...P, n: -1 }], ['press', { ...P, n: 1.5 }], ['press', { ...P, n: 2 ** 40 }],
    ['press', { ...P, n: '1' }], ['press', { ...P, k: 'nuke', n: 1 }], ['press', { ...P, k: '__proto__', n: 1 }], ['press', { ...P, x: -1, n: 1 }], ['press', { ...P, x: 1e9, n: 1 }],
    ['press', { ...P, z: 'NaN', n: 1 }], ['press', { dev: A, k: 'rain', x: 1, n: 1 }], ['pool', { dev: A, points: 30 }], ['pool', { dev: A, day: 99999 }], ['pool', { dev: A, now: 0 }],
    ['pool', { dev: 'short' }], ['pool', { dev: A + 'x' }], ['pool', {}], ['pool', { dev: 42 }], ['ad', { dev: A, step: 'done' }], ['ad', { dev: A, step: 'grant' }], ['ad', { dev: A, step: 'done', ticket: 'x', points: 10 }],
    ['ad', { dev: A, step: 'start', n: 10 }],
  ];
  const fr = []; for (const [op, b] of forgedAsks) fr.push((await ask(op, b)).status);
  const rawBad = [(await ask('pool', null, { raw: 'not json' })).status, (await ask('pool', null, { raw: '[1]' })).status, (await ask('pool', null, { raw: JSON.stringify({ dev: A, pad: 'x'.repeat(2000) }) })).status, (await ask('grant', { dev: A })).status];
  const other = (await ask('pool', { dev: A }, { origin: 'https://evil.example' })).status;
  const get = (await fetch(`${srv.url}/i/pool`, { headers: { origin: ORIGIN } })).status;
  check(fr.every((x) => x === 400) && rawBad.join() === '400,400,413,404' && other === 403 && get === 405 && (await pts(A)) === 13, 'C5 a cost, an amount, points, a moment, an outcome, a day; bad numbers; unknown powers; bad secrets; bad bodies, other sites, GET: all refused, the pool untouched', `${fr.join('')} ${rawBad} ${other} ${get}`);

  // --- C6: spends --------------------------------------------------------------------------------------------------------
  const w1 = await watcher(srv, { ip: 'cheat-w1' }); const hi1 = await until(() => w1.msgs.find((m) => m.t === 'hi')); await until(() => w1.bins.length >= hi1.snap.parts);
  const before = createSim({ state: snapText(w1.bins) }); before.listen(false);
  const n1 = nextN(), p1 = await ask('press', { ...P, n: n1 });
  check(p1.status === 200 && p1.j.cost === COSTS.rain && p1.j.pool.points === 13 - COSTS.rain && Array.isArray(p1.j.events) && p1.j.how === 'now', 'C6 a press costs the server\'s price, and the pool goes down by exactly that', `${p1.status} cost ${p1.j.cost} how ${p1.j.how} -> ${p1.j.pool && p1.j.pool.points}`);
  const rp = await ask('press', { ...P, n: n1 });
  check(rp.status === 409 && /already made/.test(rp.j.why) && rp.j.pool.points === 11, 'C6 the same press number again is refused, and costs nothing', rp.j.why);
  // --- C15: the watchers are told, apply it, and come out the same world ------------------------------------------------
  const god = await until(() => w1.msgs.find((m) => m.t === 'god' && m.seq === p1.j.seq), 15000);
  check(!!god && god.k === 'rain' && god.x === P.x && god.z === P.z && god.ms === p1.j.ms && god.by === '' && JSON.stringify(god.ev) === JSON.stringify(p1.j.events), 'C15 every watcher is told the press: its power, place, moment, number and caller (a device: nobody named)', god ? JSON.stringify(god).slice(0, 140) : 'nothing came');
  if (god) {
    before.stepMs(god.ms - before.S.ms);
    const evs = []; const n0 = before.S.next; before.god(god.k, god.x, god.z); for (const e of before.S.events) if (e.id >= n0) evs.push(e.id);
    const kept = (await srv.status()).kept;
    check(kept.ms === god.ms && tally(before.S) === kept.tally && JSON.stringify(evs) === JSON.stringify(god.ev), 'C15 a page\'s copy, given the press at its moment, is the server\'s world after it (the tally, the events)', `kept at ${kept.ms}; hash ${before.hash() === kept.hash ? 'the same too' : 'differs in the last bits (as same.mjs notes); tallies agree'}`);
    const w2 = await watcher(srv, { ip: 'cheat-w2' }); const hi2 = await until(() => w2.msgs.find((m) => m.t === 'hi')); await until(() => w2.bins.length >= hi2.snap.parts);
    const later = createSim({ state: snapText(w2.bins) });
    check(hi2.snap.gods >= god.seq && later.S.ms >= god.ms && god.ev.every((id) => later.S.events.some((e) => e.id === id)) && Array.isArray(hi2.by), 'C15 a page that joins later is sent a valley that already has the press (and who called the latest)', `snap gods ${hi2.snap.gods}, seq ${god.seq}`);
    w2.ws.close();
  }

  // too little
  const C = newDev(); await ask('pool', { dev: C }, { ip: 'cheat-c' });
  const poor = await ask('press', { dev: C, k: 'rain', x: village.x, z: village.z, n: nextN() }, { ip: 'cheat-c' });
  const poor2 = await ask('press', { dev: C, k: 'lightning', x: village.x, z: village.z, n: nextN() }, { ip: 'cheat-c' });
  check(poor.status === 200 && poor.j.pool.points === 1, 'C6 (a pool of three spends two)', `${poor.status} ${poor.j.why || poor.j.how}`);
  check(poor2.status === 402 && /costs 2; you have 1/.test(poor2.j.why) && /pretend ad/.test(poor2.j.why) && /midnight Eastern/.test(poor2.j.why) && poor2.j.retryAt > Date.now() && poor2.j.pool.points === 1, 'C6 too little Influence: refused, saying why and when there will be enough', poor2.j.why);

  // --- C7: racing double-spends ------------------------------------------------------------------------------------------
  const D = newDev(); await ask('pool', { dev: D }, { ip: 'cheat-d' });                // 3 points: one lightning (2) and no more
  const race = await Promise.all(Array.from({ length: 8 }, (_, i) => ask('press', { dev: D, k: 'lightning', x: village.x + i, z: village.z, n: nextN() }, { ip: 'cheat-d' })));
  const won = race.filter((r) => r.status === 200);
  check(won.length === 1 && (await pts(D, { ip: 'cheat-d' })) === 1, 'C7 eight presses at once from a pool that can afford one: exactly one is taken', race.map((r) => r.status).join(','));
  const race2 = await Promise.all(Array.from({ length: 6 }, () => ask('ad', { dev: D, step: 'start' }, { ip: 'cheat-d' })));
  await sleep(AD_MS + 80);
  const ends = await Promise.all(race2.map((r) => ask('ad', { dev: D, step: 'done', ticket: r.j.ticket }, { ip: 'cheat-d' })));
  check(ends.filter((r) => r.status === 200).length === 1 && (await pts(D, { ip: 'cheat-d' })) === 2, 'C7 six ads started at once and ended at once: one point (a new start replaces the last ticket)', ends.map((r) => r.status).join(','));

  // --- C13: the valley's own limits ----------------------------------------------------------------------------------------
  const E = newDev(); await ask('pool', { dev: E }, { ip: 'cheat-e' });
  for (let i = 0; i < 3; i++) await adOnce(E, { ip: 'cheat-e' });                      // 6 points
  const wo1 = await ask('press', { dev: E, k: 'wolves', x: village.x, z: village.z, n: nextN() }, { ip: 'cheat-e' });
  const wo2 = await ask('press', { dev: E, k: 'wolves', x: village.x, z: village.z, n: nextN() }, { ip: 'cheat-e' });
  const wo1ok = (wo1.status === 200 && wo1.j.cost === 3) || (wo1.status === 409 && /all the wolves/.test(wo1.j.why));
  check(wo1ok && wo2.status === 409 && /all the wolves/.test(wo2.j.why) && /nothing was spent/.test(wo2.j.why) && wo2.j.given === 3 && wo2.j.pool.points === (wo1.status === 200 ? 3 : 6), 'C13 a power the valley has had all it can take of is refused before anything changes, and its cost given back', `${wo1.status} ${wo1.j.how || wo1.j.why}; ${wo2.j.why}`);
  const h0 = (await srv.status()).kept;
  const cm = await ask('press', { dev: E, k: 'calm', x: 3, z: 3, n: nextN() }, { ip: 'cheat-e' });
  check((cm.status === 200 && cm.j.how === 'none' && cm.j.cost === 0 && cm.j.given === 1 && cm.j.pool.points === wo2.j.pool.points) || (cm.status === 409 && cm.j.given === 1), 'C13 a blessing with nothing to answer (no storm to calm) costs nothing', `${cm.status} ${cm.j.how} ${cm.j.no || cm.j.why || ''}`);

  // --- C14: the moment is the server's ------------------------------------------------------------------------------------
  const lands = [p1.j.landsIn, won[0] && won[0].j.landsIn, wo1.j.landsIn, cm.j.landsIn].filter((x) => Number.isFinite(x) && x > 0);
  const tickNow = (await srv.status()).goal;
  check(lands.length >= 2 && lands.every((x) => x >= 1900 && x <= 4200) && new Set(lands).size === lands.length && h0.ms > v0.ms, 'C14 a press lands a few seconds after it is sent, at a moment the server draws (no two the same)', `${lands.join(', ')} ms of real time; goal ${tickNow}`);

  // --- C8: clock tricks ------------------------------------------------------------------------------------------------------
  const F = newDev(); await ask('pool', { dev: F }, { ip: 'cheat-f' });
  await adOnce(F, { ip: 'cheat-f' });                                                      // 4
  await srv.owner('skew', { ms: 86400000 });
  const nd = await ask('pool', { dev: F }, { ip: 'cheat-f' });
  check(nd.j.granted === 3 && nd.j.pool.points === 7 && nd.j.pool.ads.today === 0, 'C8 a real new day (the server\'s clock a day on): the day\'s free points again, and the ads start again', JSON.stringify(nd.j.pool.ads));
  await adOnce(F, { ip: 'cheat-f' });                                                      // 8, one ad on day 2
  await srv.owner('skew', { ms: 0 });
  const back = await ask('pool', { dev: F }, { ip: 'cheat-f' });
  await srv.owner('skew', { ms: 86400000 });
  const fwd = await ask('pool', { dev: F }, { ip: 'cheat-f' });
  check(back.j.granted === 0 && back.j.pool.points === 8 && back.j.pool.ads.today === 1 && fwd.j.granted === 0 && fwd.j.pool.ads.today === 1, 'C8 the clock run back a day and forward again: no free points again, and the day\'s ads are not reset', `back +${back.j.granted} ads ${back.j.pool.ads.today}; forward +${fwd.j.granted}`);
  await srv.owner('skew', { ms: 0 });

  // --- C9: spoofing ---------------------------------------------------------------------------------------------------------
  const spoofs = [
    (await ask('pool', { dev: A }, { token: crypto.randomBytes(32).toString('base64url') })).status,
    (await ask('pool', { dev: A }, { auth: 'Bearer short' })).status,
    (await ask('pool', { dev: A }, { auth: 'Basic abc' })).status,
    (await ask('press', { ...P, n: nextN() }, { token: crypto.randomBytes(32).toString('base64url') })).status,
  ];
  const nearA = A.slice(0, 42) + (A[42] === 'A' ? 'B' : 'A');
  const near = await ask('pool', { dev: nearA }, { ip: 'cheat-near' });
  check(spoofs.every((s) => s === 401) && near.j.pool.points === 3 && (await pts(A)) === 11, 'C9 a made-up session is refused; a secret one character off is another, new pool (nothing of the first is seen or spent)', `${spoofs} near: ${near.j.pool.points}`);

  // --- C10: an account; a device joining it --------------------------------------------------------------------------------
  const G = newDev(); await ask('pool', { dev: G }, { ip: 'cheat-g' }); await adOnce(G, { ip: 'cheat-g' });       // 3 free + 1 ad = 4
  const made = await acct('start', {}, { ip: 'cheat-g' }), tok = made.j.session.token;
  const joined = await ask('pool', { dev: G }, { ip: 'cheat-g', token: tok });
  check(joined.status === 200 && joined.j.pool.whose === 'account' && joined.j.merged && joined.j.merged.moved === 4 && joined.j.granted === 0 && joined.j.pool.points === 4 && joined.j.pool.ads.today === 1, 'C10 signed in, the device\'s points join the account (today\'s free points are not given twice)', JSON.stringify({ merged: joined.j.merged, granted: joined.j.granted, points: joined.j.pool.points }));
  const left = await ask('pool', { dev: G }, { ip: 'cheat-g' });
  check(left.j.pool.whose === 'device' && left.j.pool.points === 0 && left.j.granted === 0, 'C10 the device is emptied, and does not get today\'s free points again', JSON.stringify(left.j.pool).slice(0, 80));
  const again2 = await ask('pool', { dev: G }, { ip: 'cheat-g', token: tok });
  check(!again2.j.merged && again2.j.pool.points === 4, 'C10 signing in again with nothing new moves nothing', JSON.stringify(again2.j.merged));
  // another device with its own day's points signs in to the same account
  const H = newDev(); await ask('pool', { dev: H }, { ip: 'cheat-h' });
  for (let i = 0; i < 10; i++) await adOnce(H, { ip: 'cheat-h' });                          // 3 + 10 = 13
  const si = await acct('signin', { code: made.j.code }, { ip: 'cheat-h' }), tok2 = si.j.session.token;
  const j2 = await ask('pool', { dev: H }, { ip: 'cheat-h', token: tok2 });
  check(j2.j.merged && j2.j.merged.moved === 9 && j2.j.pool.points === 13 && j2.j.pool.ads.today === 10, 'C10 a second device joins: its 13 less the day\'s free points (both had them) and the ad over ten (11 together): 9', JSON.stringify(j2.j.merged));
  check((await ask('pool', { dev: G }, { ip: 'cheat-g', token: tok2 })).j.pool.points === 13 && (await ask('ad', { dev: H, step: 'start' }, { ip: 'cheat-h', token: tok2 })).status === 429, 'C9/C10 the account\'s pool is the same on every device signed in to it, its day\'s ads counted together', '');

  // --- C11: farming new pools from one place ------------------------------------------------------------------------------
  const farm = []; for (let i = 0; i < 6; i++) farm.push((await ask('pool', { dev: newDev() }, { ip: 'cheat-farm' })).status);
  check(farm.slice(0, INFLUENCE.newPoolsPerIp).every((s) => s === 200) && farm.slice(INFLUENCE.newPoolsPerIp).every((s) => s === 429), `C11 ${INFLUENCE.newPoolsPerIp} new pools a day from one place, then no more`, farm.join(','));

  // --- C12: the cap ----------------------------------------------------------------------------------------------------------
  const K = newDev(); await ask('pool', { dev: K }, { ip: 'cheat-k' });
  let most = 0;
  for (let day = 0; day < 12; day++) {
    await srv.owner('skew', { ms: day * 86400000 });
    const r = await ask('pool', { dev: K }, { ip: 'cheat-k' }); most = Math.max(most, r.j.pool.points);
    for (let i = 0; i < 3; i++) { const a = await adOnce(K, { ip: 'cheat-k' }); if (a.j.pool) most = Math.max(most, a.j.pool.points); }
  }
  const full = await ask('ad', { dev: K, step: 'start' }, { ip: 'cheat-k' });
  check(most === INFLUENCE.cap && full.status === 409 && /full/.test(full.j.why), `C12 twelve days of free points and ads: never more than ${INFLUENCE.cap}, and a full pool is not paid for ads`, `${most}; ${full.j.why}`);
  await srv.owner('skew', { ms: 0 });

  // --- C16: nothing secret kept; the account's own -----------------------------------------------------------------------
  const tables = (await srv.owner('a.dump')).tables, all = JSON.stringify(tables);
  const leaks = [A, B, D, G, H, t1.j.ticket, tA.j.ticket, 'cheat-g', 'cheat-farm'].filter((x) => all.includes(x));
  check(tables.pools.length > 5 && leaks.length === 0 && tables.pools.every((p) => /^(a:[A-Za-z0-9_-]{22}|[0-9a-f]{64})$/.test(p.id) && (p.ad_ticket == null || /^[0-9a-f]{64}$/.test(p.ad_ticket))), 'C16 no device secret, ad ticket or address in any table: a pool is a keyed hash, or an account\'s', `${tables.pools.length} pools; ${leaks.length} leaks`);
  const ex = await acct('export', {}, { ip: 'cheat-g', token: tok });
  check(ex.status === 200 && ex.j.data.influence.pool.points === 13 && !('allowance' in ex.j.data), 'C16 "download my data" holds the account\'s pool and spends', JSON.stringify(ex.j.data.influence).slice(0, 120));
  const pr = await ask('press', { dev: G, k: 'star', x: village.x, z: village.z, n: nextN() }, { ip: 'cheat-g', token: tok });
  const after = await until(async () => (await srv.owner('a.dump')).tables.callers.find((c) => pr.j.events && pr.j.events.includes(c.event)));
  check(pr.status === 200 && after && after.name === made.j.account.name, 'C15 a press from an account is called by its name ("Grey Heron"), as the Chronicle says', after ? after.name : `${pr.status} ${pr.j.why}`);
  const del = await acct('delete', { confirm: 'delete', code: made.j.code }, { ip: 'cheat-g', token: tok });
  const t2 = (await srv.owner('a.dump')).tables;
  check(del.status === 200 && del.j.erased.influence >= 2 && !t2.pools.some((p) => p.id === `a:${made.j.account.id}`) && !t2.spends.some((x) => x.pool === `a:${made.j.account.id}`), 'C16 deleting the account erases its pool and its spends', JSON.stringify(del.j.erased));
  const oldPath = await fetch(`${srv.url}/a/press`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', authorization: `Bearer ${tok2}` }, body: JSON.stringify({ power: 'rain', x: 1, z: 1, n: 1 }) });
  check(oldPath.status === 404, 'C16 the old account press path is gone (even with DEV)', String(oldPath.status));
  // the socket still takes no press
  const hb = (await srv.owner('hash')).hash;
  for (let i = 0; i < 3; i++) w1.ws.send(JSON.stringify({ t: 'press', k: 'lightning', x: 60, z: 60, n: i }));
  const wsNo = await until(() => w1.msgs.find((m) => m.t === 'no'));
  check(wsNo && /not taken over this connection/.test(wsNo.why) && S0.seed === (await srv.owner('hash')).seed, 'C16 a press over the socket is still refused, with its reason', wsNo && wsNo.why);
  void hb; w1.ws.close();
} catch (e) {
  check(false, 'the cheat test ran to its end', e && e.stack);
} finally { await srv.stop(); }
done('cheat');
