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
//   A6  account farming: three new accounts a day from one address, a cap for the whole server; a new account has one
//       press a day, the valley a cap for everyone
//   A7  follows: people, families, villages, legends; known kinds only; a cap
//   A8  "download my data": everything kept for the account, and nothing of anybody else's; a few a day
//   A9  "delete my account": every row gone, the session and the code no longer work, the Chronicle says "someone"
//   A10 strict asks: unknown fields, unknown asks, big bodies, other origins, GET are refused
//   A11 resting: over the accounts' day's requests they rest (the valley does not); no pepper: accounts are off
//   A12 constant time: both lookups compare keyed hashes with timingSafeEqual (by construction, read from the source)
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { start, check, done, sleep, ORIGIN, SERVER } from './lib.mjs';
import { makeCode, normalCode, CODE_BITS, makeName, NAME_RE, allowance } from '../src/accounts.js';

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
  check(allowance(0) === 1 && allowance(7) === 2 && allowance(60) === 5, 'A6 allowance: 1 a day when new, one more each week, 5 at most');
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

  // --- A6: farming --------------------------------------------------------------------------------------------------------
  const farm = client(srv, 'ip-farm'), made = [];
  for (let i = 0; i < 4; i++) made.push((await farm.ask('start', {}, { auth: false })).status);
  check(made.slice(0, 3).every((x) => x === 200) && made[3] === 429, 'A6 three new accounts a day from one address, then no', made.join());
  let cap = null; const crowd = [];
  for (let i = 0; i < 12 && !cap; i++) { const c = client(srv, 'f-' + i), r = await c.ask('start', {}, { auth: false }); if (r.status === 503) cap = r; else crowd.push(c); }
  check(!!cap, 'A6 the whole server makes only so many accounts a day (here 12), then says so', cap && cap.j.why);
  const p1 = await farm.ask('press', { power: 'rain', ms: 1000, outcome: [7, 8] }), p2 = await farm.ask('press', { power: 'rain', ms: 2000, outcome: [9] });
  check(p1.status === 200 && p1.j.allowance.perDay === 1 && p2.status === 429, 'A6 a new account has one power a day', `${p1.status} ${p2.status} ${p2.j && p2.j.why}`);
  const p3 = await phone.ask('press', { power: 'heal', ms: 3000, outcome: [11] }), p4 = await crowd[0].ask('press', { power: 'star', ms: 4000, outcome: [] });
  const p5 = await crowd[1].ask('press', { power: 'calm', ms: 5000, outcome: [] });
  check(p3.status === 200 && p4.status === 200 && p5.status === 429 && /enough/.test(p5.j.why), 'A6 on top, the valley has a cap for everyone together (here: three presses a day)', `${p3.status} ${p4.status} ${p5.status} ${p5.j && p5.j.why}`);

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
  const farmId = (await farm.ask('me')).j.account.id;
  check(!JSON.stringify(data).includes(farmId) && !JSON.stringify(data).includes(tb.credentials.find((c) => c.account === id).secret), 'A8 nothing of anybody else\'s, and no hash (each is described instead)');
  await phone.ask('export'); await phone.ask('export');
  check((await phone.ask('export')).status === 429, 'A8 downloads are a few a day (here 3)');

  // --- A9: delete -----------------------------------------------------------------------------------------------------------
  const del0 = await phone.ask('delete', {});
  const del = await phone.ask('delete', { confirm: 'delete' }), after = JSON.stringify(await dump());
  check(del0.status === 400 && del.status === 200 && !after.includes(id), 'A9 delete (asked for in so many words): no row anywhere holds the account\'s id', JSON.stringify(del.j));
  const callers = (await dump()).callers;
  check(callers.some((c) => c.event === 11 && c.name === 'someone' && c.account === null) && callers.some((c) => c.event === 7 && c.name !== 'someone'), 'A9 the Chronicle line it called now says "someone" (another account\'s keeps its name)');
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
done('accounts');
