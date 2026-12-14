// The anonymous accounts, held to their word against a local server (wrangler dev). Each line of server/SECURITY.md's
// account rows names the check here that proves it.
//
//   A1  the recovery code: four made-up words and four digits, 79.9 bits, every code different, shown once
//   A2  only keyed hashes are kept: no code, no token, no address in any table (and not a plain hash of the code)
//   A3  sign in on another device with the code: a new session; both devices work
//   A4  code guessing: wrong codes lock the address out, the lock doubles, the right code is refused while locked,
//       another address is not locked, and the whole server rests after its day's wrong codes
//   A5  sessions: replaced as they are used (the old one works two minutes more, then not), run out when not used,
//       let go on sign-out; a made-up token is refused
//   A6  account farming: three new accounts a day from one address, a cap for the whole server; the valley a cap on
//       presses for everyone (an account's powers are spent from its pool of Influence: test/cheat.mjs)
//   A7  follows: people, families, villages, legends; known kinds only; a cap
//   A8  "download my data": everything kept for the account, and nothing of anybody else's; a few a day
//   A9  "delete my account": every row gone, the session and the code no longer work, the Chronicle says "someone"
//   A10 strict asks: unknown fields, unknown asks, big bodies, other origins, GET are refused
//   A11 resting: over the accounts' day's requests they rest (the valley does not); no pepper: accounts are off
//   A12 constant time: both lookups compare keyed hashes with timingSafeEqual (by construction, read from the source)
//   A13 (M2) the per-address counts and the day's counts are kept in storage: a restart does not forget a lock, the
//       accounts made from an address, or the day's asks; one address's wrong codes cannot make sign-in rest for all
//   A14 (M3) presses (spent from a pool of Influence, POST /i/press): only which power, where, and a number; the valley
//       applies it and says what came of it; a number is used once; the old /a/press is gone; the Chronicle's callers
//   A15 (L4) delete needs the recovery code; "sign out everywhere"
//   A16 (L5) a session is replaced only when the ask succeeded; signing out never hands back a new one
//   A17 (L6) many follows in one ask
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { start, live as liveValley, check, done, sleep, ORIGIN, SERVER } from './lib.mjs';
import { makeCode, normalCode, CODE_BITS, makeName, NAME_RE } from '../src/accounts.js';

const pepper = crypto.randomBytes(32).toString('hex');

function client(srv, ip = 'acct-' + Math.random()) {
  const c = { token: null, ip, async ask(op, body = {}, { auth = true, origin = ORIGIN, raw = null, method = 'POST' } = {}) {
    const headers = { 'content-type': 'application/json', 'x-test-ip': c.ip };
    if (origin) headers.origin = origin;
    if (auth && c.token) headers.authorization = `Bearer ${c.token}`;
    const r = await fetch(`${srv.url}/a/${op}`, { method, headers, body: method === 'POST' ? (raw ?? JSON.stringify(body)) : undefined });
    let j = null; try { j = await r.json(); } catch { /* not json */ }
    if (j && j.session && j.session.token) c.token = j.session.token;
    return { status: r.status, j, h: r.headers };
  }, dev: crypto.randomBytes(32).toString('base64url'), async infl(op, body = {}) {
    const headers = { 'content-type': 'application/json', 'x-test-ip': c.ip, origin: ORIGIN };
    if (c.token) headers.authorization = `Bearer ${c.token}`;
    const r = await fetch(`${srv.url}/i/${op}`, { method: 'POST', headers, body: JSON.stringify({ dev: c.dev, ...body }) });
    let j = null; try { j = await r.json(); } catch { /* not json */ }
    return { status: r.status, j };
  } };
  return c;
}

// --- A1: codes and names, in node ------------------------------------------------------------------------------------
{
  const codes = new Set(); let shape = true;
  for (let i = 0; i < 5000; i++) { const c = makeCode(); codes.add(c); if (normalCode(c) !== c) shape = false; }
  check(CODE_BITS >= 60 && codes.size === 5000 && shape, `A1 codes: ${CODE_BITS.toFixed(1)} bits, 5000 made, all different, all well formed`);
  check(normalCode('  KITUD notav_DENEM.vohij 9314 ') === 'kitud-notav-denem-vohij-9314' && normalCode('kitud-notav-denem-9314') === null && normalCode('x'.repeat(200)) === null, 'A1 typed codes: case and separators forgiven; a wrong shape is not a code');
  const names = Array.from({ length: 200 }, () => makeName());
  check(names.every((n) => NAME_RE.test(n)), 'A1 names are generated ("Grey Heron"), never typed', names.slice(0, 4).join(', '));
}

const srv = await start({ vars: { ACCOUNT_PEPPER: pepper, LIMIT_LOCKMS: '1500', LIMIT_FAILSPERDAY: '30', LIMIT_GUESSESPERIP: '200', LIMIT_ROTATEMS: '5000', LIMIT_GRACEMS: '2000', LIMIT_SESSIONMS: '20000', LIMIT_CREATESPERDAY: '12', LIMIT_FOLLOWS: '3', LIMIT_EXPORTSPERDAY: '3', LIMIT_PRESSESPERDAY: '3' } });
const dump = async () => (await srv.owner('a.dump')).tables;
try {
  // --- A1/A2: start ---------------------------------------------------------------------------------------------------
  const phone = client(srv, 'ip-phone');
  const s = await phone.ask('start', {}, { auth: false });
  const code = s.j && s.j.code;
  check(s.status === 200 && normalCode(code) === code && NAME_RE.test(s.j.account.name) && /^[A-Za-z0-9_-]{43}$/.test(phone.token), 'A1 start: an account, a generated name, a recovery code and a session', JSON.stringify(s.j).replace(code, '<code>').slice(0, 160));
  const me = await phone.ask('me');
  check(me.status === 200 && me.j.account.id === s.j.account.id && me.j.code === undefined, 'A1 the code is shown once: never again in any answer');
  const t = await dump(), all = JSON.stringify(t);
  const plain = crypto.createHash('sha256').update(code).digest('hex'), plain2 = crypto.createHash('sha256').update(`code:${code}`).digest('hex');
  check(!all.includes(code) && !all.includes(phone.token) && !all.includes(plain) && !all.includes(plain2), 'A2 no table holds the code, the token, or a plain (unkeyed) hash of the code');
  check(!all.includes('ip-phone') && !/\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(all) && Object.keys(t.accounts[0]).join() === 'id,name,made_day,export_day,exports', 'A2 no address kept; an account row is id, name, day made and the day\'s downloads only', Object.keys(t.accounts[0]).join());
  check(t.credentials.length === 1 && t.credentials[0].kind === 'code' && /^[0-9a-f]{64}$/.test(t.credentials[0].secret) && 'sign_count' in t.credentials[0], 'A2 the code is kept as a keyed hash, in a credentials table ready for passkeys (kind, secret, sign_count)');

  // --- A3: another device ---------------------------------------------------------------------------------------------
  const desk = client(srv, 'ip-desk');
  const si = await desk.ask('signin', { code: code.toUpperCase().replace(/-/g, ' ') }, { auth: false });
  check(si.status === 200 && si.j.account.id === s.j.account.id && desk.token && desk.token !== phone.token, 'A3 the code on another device signs in to the same account, with a session of its own');
  check((await phone.ask('me')).status === 200 && (await desk.ask('me')).status === 200, 'A3 both devices work');

  // --- A4: guessing -----------------------------------------------------------------------------------------------------
  const thief = client(srv, 'ip-thief'), wrong = () => thief.ask('signin', { code: makeCode() }, { auth: false });
  const fives = []; for (let i = 0; i < 5; i++) fives.push((await wrong()).status);
  const locked = await wrong(), ra1 = +locked.h.get('retry-after');
  const rightWhileLocked = await thief.ask('signin', { code }, { auth: false });
  check(fives.every((x) => x === 401) && locked.status === 429 && ra1 >= 1 && rightWhileLocked.status === 429, 'A4 five wrong codes, then the address is locked out: even the right code is refused while locked', `${fives} ${locked.status} retry ${ra1}s, right code ${rightWhileLocked.status}`);
  await sleep(ra1 * 1000 + 200);
  const again = await wrong(), ra2 = +again.h.get('retry-after');
  check(again.status === 401 && ra2 > ra1, 'A4 the next wrong code locks it again for longer (backoff doubles)', `${ra1}s then ${ra2}s`);
  const other = client(srv, 'ip-other');
  check((await other.ask('signin', { code }, { auth: false })).status === 200, 'A4 another address is not locked: the owner of the code still gets in');
  let rest = null; for (let i = 0; i < 40 && !rest; i++) { const r = await client(srv, 'g-' + i).ask('signin', { code: makeCode() }, { auth: false }); if (r.status === 503) rest = r; }
  check(!!rest && (await client(srv, 'g-late').ask('signin', { code }, { auth: false })).status === 503, 'A4 over the day\'s wrong codes for the whole server, signing in rests until midnight (fails closed)', rest && rest.j.why);
  check((await phone.ask('me')).status === 200, 'A4 signed-in devices go on working while sign-in rests');

  // --- A5: sessions -----------------------------------------------------------------------------------------------------
  // (sessions here run out after 20 s unused: the devices still in play are kept in use while the test waits)
  const live = [phone, desk, other];
  const wait = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { await sleep(Math.min(3000, ms - (Date.now() - t0))); for (const c of live) await c.ask('me'); } };
  const old = phone.token; await sleep(5200); for (const c of [desk, other]) await c.ask('me');
  const r1 = await phone.ask('me');
  check(r1.status === 200 && phone.token !== old, 'A5 a session used after it was a while old is replaced by a new token');
  const ghost = client(srv, 'ip-phone'); ghost.token = old;
  const inGrace = (await ghost.ask('me')).status; await wait(2300);
  const afterGrace = (await ghost.ask('me')).status;
  check(inGrace === 200 && afterGrace === 401, 'A5 the old token works two minutes more (here two seconds), then never', `${inGrace} then ${afterGrace}`);
  const forged = client(srv); forged.token = crypto.randomBytes(32).toString('base64url');
  check((await forged.ask('me')).status === 401 && (await client(srv).ask('me')).status === 401, 'A5 a made-up token, or none, is refused');
  const lazy = client(srv, 'ip-lazy'); await lazy.ask('start', {}, { auth: false });
  await wait(20500);
  check((await lazy.ask('me')).status === 401, 'A5 a session not used for its whole life runs out');
  const out = desk.token; await desk.ask('signout'); live.splice(live.indexOf(desk), 1);
  const d2 = client(srv); d2.token = out;
  check((await d2.ask('me')).status === 401 && (await phone.ask('me')).status === 200, 'A5 sign-out lets that device\'s session go (only that one)');
  // A16 (L5): a refused ask does not replace the session (the device stays signed in); signing out hands back none
  {
    const r5 = client(srv, 'ip-rot'); await r5.ask('start', {}, { auth: false });
    for (const [k, ref] of [['person', 'a1'], ['person', 'a2'], ['person', 'a3']]) await r5.ask('follow', { kind: k, ref, on: true });
    await sleep(5300);                                 // (older than the rotation age, here five seconds)
    const tok = r5.token;
    const refused = await r5.ask('follow', { kind: 'legend', ref: 'l9', on: true });          // over the cap of 3: 409
    const stillSame = r5.token === tok && !(refused.j && refused.j.session);
    await sleep(2300);                                 // (past the grace an early rotation would have given)
    const okAfter = await r5.ask('me');
    const s0 = (await dump()).sessions.length, tok2 = r5.token;
    const so = await r5.ask('signout');
    const s1 = (await dump()).sessions.length;
    check(refused.status === 409 && stillSame && okAfter.status === 200 && okAfter.j.session && tok2 !== tok && so.status === 200 && !(so.j && so.j.session) && s1 === s0 - 1, 'A16 a session due for renewal is replaced only by an ask that succeeded (a refused one leaves it as it was); signing out hands back no new one, and lets the session go', `${refused.status}, same token ${stillSame}, then ${okAfter.status}; sessions ${s0} -> ${s1}`);
  }

  // --- A6: farming --------------------------------------------------------------------------------------------------------
  const farm = client(srv, 'ip-farm'), made = [];
  for (let i = 0; i < 4; i++) made.push((await farm.ask('start', {}, { auth: false })).status);
  check(made.slice(0, 3).every((x) => x === 200) && made[3] === 429, 'A6 three new accounts a day from one address, then no', made.join());
  let cap = null; const crowd = [];
  for (let i = 0; i < 12 && !cap; i++) { const c = client(srv, 'f-' + i), r = await c.ask('start', {}, { auth: false }); if (r.status === 503) cap = r; else crowd.push(c); }
  check(!!cap, 'A6 the whole server makes only so many accounts a day (here 12), then says so', cap && cap.j.why);
  // --- A14 (M3): presses, spent from a pool of Influence -------------------------------------------------------------------
  await liveValley(srv);
  for (const c of [farm, phone, crowd[0], crowd[1]]) await c.infl('pool');
  const forgedPress = [
    (await farm.infl('press', { k: 'rain', ms: 1000, outcome: [7, 8] })).status,
    (await farm.infl('press', { k: 'rain', x: 60, z: 60, n: 1, outcome: [7] })).status,
    (await farm.infl('press', { k: 'nuke', x: 60, z: 60, n: 1 })).status,
    (await farm.infl('press', { k: 'toString', x: 60, z: 60, n: 1 })).status,
  ];
  check(forgedPress.every((x) => x === 400), 'A14 a press cannot say when it was or what came of it (no event ids, no moment), and only a known power', forgedPress.join());
  const oldPress = await farm.ask('press', { power: 'rain', x: 60, z: 60, n: 1 });
  check(oldPress.status === 404 || oldPress.status === 400, 'A14 the old account press (/a/press) is gone: powers are spent from Influence', String(oldPress.status));
  const h0 = await srv.owner('hash');
  const p1 = await farm.infl('press', { k: 'star', x: 60, z: 60, n: 1 });
  const h1 = await srv.owner('hash');
  const again1 = await farm.infl('press', { k: 'star', x: 60, z: 60, n: 1 });
  const p2 = await farm.infl('press', { k: 'star', x: 70, z: 70, n: 2 });
  check(p1.status === 200 && p1.j.cost === 2 && Array.isArray(p1.j.events) && p1.j.ms >= h0.ms && h1.hash !== h0.hash && again1.status === 409 && p2.status === 402, 'A14 the valley applies the press to its own world and says the moment and events itself; a press number is used once; the pool pays', `${p1.status} events ${JSON.stringify(p1.j && p1.j.events)} ${again1.status} ${p2.status}`);
  const p3 = await phone.infl('press', { k: 'heal', x: 50, z: 50, n: 7 }), p4 = await crowd[0].infl('press', { k: 'star', x: 40, z: 40, n: 1 });
  const p5 = await crowd[1].infl('press', { k: 'calm', x: 45, z: 45, n: 1 });
  check(p3.status === 200 && p4.status === 200 && p5.status === 429 && /as it can take/.test(p5.j.why), 'A6 on top, the valley has a cap for everyone together (here: three presses a day)', `${p3.status} ${p4.status} ${p5.status} ${p5.j && p5.j.why}`);
  const tb0 = await dump(), evs = [...(p1.j.events || []), ...(p3.j.events || []), ...(p4.j.events || [])];
  check(tb0.callers.every((c) => evs.includes(c.event)) && tb0.actions.every((a) => typeof a.n === 'number'), 'A14 the Chronicle\'s callers are only the events the valley said came of a press', `${tb0.callers.length} callers`);

  // --- A7: follows ----------------------------------------------------------------------------------------------------------
  const f = [];
  for (const [kind, ref] of [['person', 'p104'], ['family', 'f12'], ['village', 'v1']]) f.push((await phone.ask('follow', { kind, ref, on: true })).status);
  const twice = await phone.ask('follow', { kind: 'person', ref: 'p104', on: true });
  const over = await phone.ask('follow', { kind: 'legend', ref: 'l3', on: true });
  const badKind = await phone.ask('follow', { kind: 'email', ref: 'x', on: true });
  const off = await phone.ask('follow', { kind: 'village', ref: 'v1', on: false });
  const legend = await phone.ask('follow', { kind: 'legend', ref: 'l3', on: true });
  check(f.every((x) => x === 200) && twice.j.follows.length === 3 && over.status === 409 && badKind.status === 400 && off.j.follows.length === 2 && legend.status === 200, 'A7 follows: people, families, villages, legends; following twice is once; a cap; unknown kinds refused', `${f} ${over.status} ${badKind.status}`);

  // --- A8: export -----------------------------------------------------------------------------------------------------------
  const ex = await phone.ask('export'), data = ex.j && ex.j.data, tb = await dump(), id = s.j.account.id;
  const mine = (rows) => rows.filter((r) => r.account === id).length;
  check(ex.status === 200 && data.account.id === id && data.follows.length === mine(tb.follows) && data.actions.length === mine(tb.actions) && data.sessions.length === mine(tb.sessions) && data.credentials.length === mine(tb.credentials) && data.chronicle.length === mine(tb.callers) && data.counts.heal === 1, 'A8 "download my data" holds every row kept for the account', JSON.stringify(data).slice(0, 200));
  check(!JSON.stringify(tb).includes('ip-phone') && tb.addr.length > 0 && tb.addr.every((r) => /^[0-9a-f]{32}$/.test(r.who) || /^acct:/.test(r.who) || /^pool:[0-9a-f]{32}$/.test(r.who)), 'A2/A13 the per-address counts are kept only under keyed hashes (no address)', `${tb.addr.length} rows`);
  const farmId = (await farm.ask('me')).j.account.id;
  check(!JSON.stringify(data).includes(farmId) && !JSON.stringify(data).includes(tb.credentials.find((c) => c.account === id).secret), 'A8 nothing of anybody else\'s, and no hash (each is described instead)');
  await phone.ask('export'); await phone.ask('export');
  check((await phone.ask('export')).status === 429, 'A8 downloads are a few a day (here 3)');

  // --- A15 (L4), A9: delete needs the recovery code; sign out everywhere ----------------------------------------------------
  const del0 = await phone.ask('delete', { confirm: 'delete' });
  const delWrong = await phone.ask('delete', { confirm: 'delete', code: makeCode() });
  check(del0.status === 400 && delWrong.status === 403 && (await phone.ask('me')).status === 200, 'A15 a session alone cannot delete the account: it takes the recovery code (a wrong one is refused and counted as a wrong code)', `${del0.status} ${delWrong.status}`);
  const del = await phone.ask('delete', { confirm: 'delete', code: code.toUpperCase() }), after = JSON.stringify(await dump());
  check(del.status === 200 && !after.includes(id), 'A9 delete (asked for in so many words, with the code): no row anywhere holds the account\'s id', JSON.stringify(del.j));
  const callers = (await dump()).callers, p3ev = (p3.j.events || [])[0], p1ev = (p1.j.events || [])[0];
  check((p3ev == null || callers.some((c) => c.event === p3ev && c.name === 'someone' && c.account === null)) && (p1ev == null || callers.some((c) => c.event === p1ev && c.name !== 'someone')), 'A9 the Chronicle lines it called now say "someone" (another account\'s keep its name)', `${p3ev} ${p1ev}`);
  check((await phone.ask('me')).status === 401, 'A9 the deleted account\'s session no longer works');

  // --- A10: strict ----------------------------------------------------------------------------------------------------------
  const st = client(srv, 'ip-strict');
  const codes = [
    (await st.ask('start', { admin: true }, { auth: false })).status,
    (await st.ask('sudo', {}, { auth: false })).status,
    (await st.ask('start', null, { auth: false, raw: 'x'.repeat(2000) })).status,
    (await st.ask('start', null, { auth: false, raw: '[1,2]' })).status,
    (await st.ask('start', {}, { auth: false, origin: 'https://evil.example' })).status,
    (await st.ask('start', {}, { auth: false, origin: null })).status,
    (await st.ask('start', {}, { auth: false, method: 'GET' })).status,
  ];
  check(codes.join() === '400,404,413,400,403,403,405', 'A10 refused: an unknown field, an unknown ask, a big body, not an object, another origin, no origin, GET', codes.join());
  const pre = await fetch(`${srv.url}/a/me`, { method: 'OPTIONS', headers: { origin: ORIGIN, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization, content-type' } });
  check(pre.status === 204 && /authorization/.test(pre.headers.get('access-control-allow-headers') || '') && pre.headers.get('access-control-allow-origin') === ORIGIN && !pre.headers.get('access-control-allow-credentials'), 'A10 the preflight lets the page send its token in a header (no cookies, no credentials mode)');

  // --- A12: constant time ---------------------------------------------------------------------------------------------------
  const src = fs.readFileSync(path.join(SERVER, 'src/ledger.js'), 'utf8');
  check((src.match(/sameHex\(row\.(secret|hash), h\)/g) || []).length === 2 && /timingSafeEqual/.test(fs.readFileSync(path.join(SERVER, 'src/accounts.js'), 'utf8')), 'A12 the code and the token are each checked with a constant-time compare of keyed hashes');
} finally { await srv.stop(); }

// --- A17 (L6) and A15 (L4) "sign out everywhere", on a server of their own (the one above has made its day's accounts
// and made sign-in rest)
{
  const srv = await start({ vars: { ACCOUNT_PEPPER: pepper, LIMIT_FOLLOWS: '3' } });
  try {
    // --- A17 (L6): many follows in one ask ------------------------------------------------------------------------------------
    {
      const many = client(srv, 'ip-many'); await many.ask('start', {}, { auth: false });
      const items = Array.from({ length: 200 }, (_, i) => ['person', `p${i}`]);
      const n0 = (await srv.day()).acct;
      const r = await many.ask('follows', { items: [...items.slice(0, 2), ...items.slice(0, 4)] });
      const big = await many.ask('follows', { items });
      const n1 = (await srv.day()).acct;
      const tooMany = await many.ask('follows', { items: [...items, ['person', 'p999']] });
      check(r.status === 200 && r.j.took === 3 && r.j.left === 1 && big.status === 200 && big.j.left === 197 && n1 - n0 === 2 && tooMany.status === 400, 'A17 many follows go in one ask (200 at most, as far as the cap allows), not one ask each', `${r.status} ${big.status} ${tooMany.status}: ${r.j && r.j.took} taken, ${r.j && r.j.left} over the cap, then ${big.j && big.j.left}; ${n1 - n0} asks; ${JSON.stringify(r.j).slice(0, 120)}`);
    }

    {
      const a = client(srv, 'ip-all-a'), st0 = await a.ask('start', {}, { auth: false });
      const b = client(srv, 'ip-all-b'); await b.ask('signin', { code: st0.j.code }, { auth: false });
      const c = client(srv, 'ip-all-c'); await c.ask('signin', { code: st0.j.code }, { auth: false });
      const all = await b.ask('signoutall');
      const after = [(await a.ask('me')).status, (await b.ask('me')).status, (await c.ask('me')).status];
      const back = await client(srv, 'ip-all-d').ask('signin', { code: st0.j.code }, { auth: false });
      check(all.status === 200 && all.j.sessions === 3 && after.every((x) => x === 401) && back.status === 200, 'A15 "sign out everywhere" lets go of every device\'s session; the code still signs in', `${all.j && all.j.sessions} let go; ${after}`);
    }
  } finally { await srv.stop(); }
}
// --- A11: resting and off ------------------------------------------------------------------------------------------------
{
  const tiny = await start({ vars: { ACCOUNT_PEPPER: pepper, LIMIT_LEDGERREQUESTS: '4' } });
  try {
    const c = client(tiny, 'ip-tiny'); const got = [];
    for (let i = 0; i < 6; i++) got.push((await c.ask(i ? 'me' : 'start', {}, { auth: i > 0 })).status);
    const watch = await fetch(`${tiny.url}/v/shared/status`, { headers: { 'x-test-ip': 't' } });
    check(got[0] === 200 && got.slice(4).every((x) => x === 503) && watch.status === 200, 'A11 over the accounts\' day\'s requests they rest; the valley can still be watched', got.join());
  } finally { await tiny.stop(); }
  const off = await start({ vars: {} });
  try {
    const r = await client(off).ask('start', {}, { auth: false });
    check(r.status === 404, 'A11 without the pepper secret, accounts are off', `${r.status}`);
  } finally { await off.stop(); }
}
// --- A13 (M2): the counts are kept over a restart; one address's wrong codes are capped at its share --------------------
{
  const persist = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'valley-acct-'));
  const vars = { ACCOUNT_PEPPER: pepper, LIMIT_FAILSPERIP: '6', LIMIT_FAILSPERDAY: '40', LIMIT_LOCKMS: '1', LIMIT_GUESSESPERIP: '100' };
  let s1 = await start({ persist, vars });
  const made = [], fails = []; let code0 = null, n0 = null;
  try {
    const m = client(s1, 'ip-made'); for (let i = 0; i < 3; i++) { const r = await m.ask('start', {}, { auth: false }); made.push(r.status); if (!code0 && r.j) code0 = r.j.code; }
    const g = client(s1, 'ip-guess'); for (let i = 0; i < 6; i++) { fails.push((await g.ask('signin', { code: makeCode() }, { auth: false })).status); await sleep(30); }
    await sleep(2600); n0 = await s1.day();
  } finally { await s1.stop(); }
  s1 = await start({ persist, vars });
  try {
    const n1 = await s1.day();
    const m4 = await client(s1, 'ip-made').ask('start', {}, { auth: false });
    const g7 = await client(s1, 'ip-guess').ask('signin', { code: makeCode() }, { auth: false });
    const right = await client(s1, 'ip-else').ask('signin', { code: code0 }, { auth: false });
    check(made.every((x) => x === 200) && m4.status === 429, 'A13 the accounts made from an address are remembered over a restart (three a day, then no)', `${made} then ${m4.status}`);
    check(fails.every((x) => x === 401) && g7.status === 429 && /today/.test(g7.j.why) && right.status === 200, 'A13 one address\'s wrong codes are capped at its share of the day (here 6), remembered over a restart; sign-in goes on for everyone else', `${fails} then ${g7.status}; another address ${right.status}`);
    check(n1.n >= n0.n && n1.acct >= n0.acct && n1.fails === 6 && n1.made === 3, 'A13 the day\'s counts (asks, accounts made, wrong codes) are kept over a restart', `before ${n0.n}/${n0.acct}, after ${n1.n}/${n1.acct}`);
  } finally { await s1.stop(); }
}
done('accounts');
