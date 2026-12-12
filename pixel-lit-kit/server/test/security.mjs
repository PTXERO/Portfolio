// The shared valley's server, held to server/SECURITY.md: each mitigation there names the check here that proves it.
import { start, live, watcher, until, check, done, sleep, ORIGIN, anonId, SERVER } from './lib.mjs';
import fs from 'fs';
import path from 'path';
import { SECURITY_HEADERS, parse, originAllowed, sameSecret, LIMITS } from '../src/proto.js';

// --- S1 strict messages (no server needed) ---------------------------------------------------------------------------
const id = anonId();
check(parse(JSON.stringify({ t: 'hi', id })).ok, 'S1 a hello with an anonymous id is taken');
check(!parse(JSON.stringify({ t: 'hi', id, name: 'Mallory' })).ok, 'S1 an unknown field is refused (no name can be sent)');
check(!parse(JSON.stringify({ t: 'hi', id: 'short' })).ok, 'S1 an id that is not 22 base64url characters is refused');
check(!parse(JSON.stringify({ t: 'hi', id: '<script>alert(1)</script>xx' })).ok, 'S1 markup in an id is refused');
check(!parse(JSON.stringify({ t: 'press', k: 'lightning', x: 1, z: 1 })).ok, 'S1 a press without its number is refused');
check(!parse(JSON.stringify({ t: 'press', k: 'nuke', x: 1, z: 1, n: 1 })).ok, 'S1 a press of an unknown power is refused');
check(!parse(JSON.stringify({ t: 'press', k: 'rain', x: 'NaN', z: 1, n: 1 })).ok && !parse('{"t":"press","k":"rain","x":1e999,"z":1,"n":1}').ok, 'S1 a press at no number is refused');
check(!parse(JSON.stringify({ t: 'wat' })).ok && !parse('[1]').ok && !parse('nope').ok && !parse(new ArrayBuffer(4)).ok, 'S1 unknown kinds, arrays, non-JSON and binary are refused');
check(!parse(JSON.stringify({ t: 'hi', id, b: 1, pad: 'x'.repeat(600) })).ok && parse(JSON.stringify({ t: 'hi', id, pad: 'x'.repeat(600) })).why === 'too big', `S1 a message over ${LIMITS.msgBytes} bytes is refused before it is read`);
check(!parse('{"t":"hi","id":"' + id + '","__proto__":{"x":1}}').ok, 'S1 a __proto__ field is refused');
check(originAllowed('https://ptxero.neocities.org') && !originAllowed('https://evil.example') && !originAllowed('http://localhost:8000') && originAllowed('http://localhost:8000', { local: true }) && !originAllowed('https://ptxero.neocities.org.evil.example') && !originAllowed('null'), 'S2 only the site\'s origin (and this machine, in tests) is allowed');
check(await sameSecret('a'.repeat(64), 'a'.repeat(64)) && !(await sameSecret('a'.repeat(64), 'a'.repeat(63) + 'b')) && !(await sameSecret('', '')), 'S6 the owner key compare (hashed, constant time) says equal only for equal keys');

// --- against a local server ------------------------------------------------------------------------------------------
const persist = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'valley-sec-'));
let srv = await start({ persist, vars: { LIMIT_JOINSPERIP: '10', TICK_MS: '1000' } });
const IP = '203.0.113.77';
try {
  await live(srv);
  // S3 headers on everything
  for (const [p, o] of [['/', {}], ['/nowhere', {}], ['/v/shared/status', { headers: { origin: ORIGIN } }], ['/v/other/status', {}]]) {
    const r = await fetch(srv.url + p, o);
    const miss = Object.entries(SECURITY_HEADERS).filter(([k, v]) => r.headers.get(k) !== v).map(([k]) => k);
    check(miss.length === 0, `S3 security headers on ${p} (${r.status})`, miss.join(', '));
  }
  check((await fetch(srv.url + '/v/other/status')).status === 404, 'S3 an unknown valley is not there');
  check((await fetch(srv.url + '/v/shared/status?' + 'x'.repeat(100))).status === 414, 'S5 an overlong address is refused');
  // S2 origins
  const evil = await fetch(srv.url + '/v/shared/status', { headers: { origin: 'https://evil.example' } });
  check(evil.status === 403 && !evil.headers.get('access-control-allow-origin'), 'S2 a page from another site gets no answer and no CORS');
  const pre = await fetch(srv.url + '/v/shared/status', { method: 'OPTIONS', headers: { origin: ORIGIN, 'access-control-request-method': 'GET' } });
  check(pre.status === 204 && pre.headers.get('access-control-allow-origin') === ORIGIN, 'S2 the site\'s own origin is answered, by name');
  const we = await watcher(srv, { origin: 'https://evil.example' });
  check(!we.opened, 'S2 a WebSocket from another site is refused');
  const wn = await watcher(srv, { origin: '' });
  check(!wn.opened, 'S2 a WebSocket with no Origin is refused');
  // S5 bad messages close the connection
  const w1 = await watcher(srv, { ip: IP });
  await until(() => w1.msgs.find((m) => m.t === 'hi'));
  w1.ws.send(JSON.stringify({ t: 'hi', id: anonId(), name: 'Mallory' })); w1.ws.send('{"t":"nope"}'); w1.ws.send('not json');
  await until(() => w1.closed, 5000);
  check(w1.closed && w1.closed.code === 1008 && w1.msgs.filter((m) => m.t === 'no').length === 2, 'S5 refused messages are answered "refused", and the third closes the connection', JSON.stringify(w1.closed));
  const w2 = await watcher(srv, { ip: IP }); await until(() => w2.msgs.length);
  w2.ws.send(JSON.stringify({ t: 'snap', pad: 'x'.repeat(2000) }));
  await until(() => w2.closed, 5000);
  check(w2.closed && w2.closed.code === 1009, 'S5 an oversized message closes the connection at once', JSON.stringify(w2.closed));
  const w3 = await watcher(srv, { ip: IP, hello: false });
  w3.ws.send(JSON.stringify({ t: 'snap' }));
  await until(() => w3.closed, 5000);
  check(w3.closed && w3.closed.code === 1008 && !w3.bins.length, 'S5 nothing but a hello first: no world is sent before it');
  // (the server closes it at its next tick after fifteen seconds and no longer counts it; under wrangler dev the close
  // from an alarm does not reach a node client through the local proxy, so the server's own count is what is checked)
  const n0 = (await srv.status()).watchers;
  const w3b = await watcher(srv, { ip: IP, hello: false });
  const n1 = (await srv.status()).watchers;
  const gone = await until(async () => w3b.closed || (await srv.status()).watchers < n1, 30000, 1000);
  check(n1 === n0 + 1 && !!gone, 'S5 a connection that never says hello is let go', `${n0} -> ${n1} -> ${(await srv.status()).watchers}${w3b.closed ? ` (closed ${w3b.closed.code})` : ''}`);
  // S7 replay: a second hello is ignored; "send it again" is answered once a minute
  const w4 = await watcher(srv, { ip: IP }); await until(() => w4.msgs.find((m) => m.t === 'hi'));
  const hi = w4.msgs.find((m) => m.t === 'hi'); await until(() => w4.bins.length >= hi.snap.parts);
  const bins = w4.bins.length;
  w4.ws.send(JSON.stringify({ t: 'hi', id: anonId() })); w4.ws.send(JSON.stringify({ t: 'snap' }));
  await until(() => w4.msgs.find((m) => m.t === 'no'), 3000); await sleep(500);
  check(w4.bins.length === bins && w4.msgs.filter((m) => m.t === 'hi').length === 1 && w4.msgs.find((m) => m.t === 'no' && m.why === 'wait'), 'S7 a hello replayed is ignored, and the valley is not sent again within the minute');
  // S8 presses: refused, said why, and the world is untouched
  await srv.owner('pace', { pace: 0 }); const h0 = await srv.owner('hash');
  for (let i = 0; i < 5; i++) w4.ws.send(JSON.stringify({ t: 'press', k: 'lightning', x: 60, z: 60, n: i }));
  await until(() => w4.msgs.filter((m) => m.t === 'no' && m.k === 'lightning').length === 5, 5000);
  const h1 = await srv.owner('hash');
  const why = w4.msgs.find((m) => m.k === 'lightning');
  check(why && /coming soon/.test(why.why) && h1.hash === h0.hash && h1.ms === h0.ms, 'S8 a press on the shared valley is refused with its reason, and changes nothing (hash)', why && why.why);
  await srv.owner('pace', { pace: 12 });
  // S4 flooding one connection: more than 20 messages in a minute closes it
  for (let i = 0; i < 25 && w4.ws.readyState === 1; i++) w4.ws.send(JSON.stringify({ t: 'snap' }));
  await until(() => w4.closed, 5000);
  check(w4.closed && w4.closed.code === 4029, 'S4 a connection sending too fast is closed', JSON.stringify(w4.closed));
  // S4 one address: at most 8 open at once; at most 12 joins in ten minutes
  const many = []; for (let i = 0; i < 10; i++) many.push(await watcher(srv, { ip: '198.51.100.9' }));
  await sleep(1500);                                                   // (a refused one opens, then is closed with its reason)
  const open = many.filter((w) => !w.closed), shut = many.filter((w) => w.closed);
  check(open.length === LIMITS.perIp && shut.every((w) => w.closed.code === 4029), `S4 one address may have ${LIMITS.perIp} open at once; the next are refused`, `${open.length} open, ${shut.length} refused`);
  for (const w of open) w.ws.close();
  await sleep(500);
  const more = []; for (let i = 0; i < 4; i++) more.push(await watcher(srv, { ip: '198.51.100.9' }));
  await sleep(1500);
  check(more.filter((w) => w.closed && w.closed.code === 4029).length >= 2, 'S4 and at most 10 joins in ten minutes from one address (this run; 40 deployed)');
  for (const w of more) try { w.ws.close(); } catch { /* closed */ }
  // S6 the owner's key
  const call = (h, o = {}) => fetch(srv.url + '/owner/hash', { method: 'POST', headers: h, body: '{}', ...o });
  check((await call({})).status === 403, 'S6 an owner path without the key is refused');
  check((await call({ 'x-owner-key': srv.key.slice(0, -1) + (srv.key.endsWith('0') ? '1' : '0') })).status === 403, 'S6 a key one character off is refused');
  check((await call({ 'x-owner-key': srv.key })).status === 200, 'S6 the key is taken');
  check((await call({ 'x-owner-key': srv.key, origin: ORIGIN })).status === 404, 'S6 the owner paths are not there for a page (an Origin)');
  check((await fetch(srv.url + '/owner/hash', { method: 'GET', headers: { 'x-owner-key': srv.key } })).status === 404, 'S6 only POST');
  check((await fetch(srv.url + '/owner/pace', { method: 'POST', headers: { 'x-owner-key': srv.key }, body: 'x'.repeat(5000) })).status === 413, 'S6 an owner body over 1 KB is refused');
  // P1 nothing about a visitor in storage or in the log
  const seen = [IP, '198.51.100.9', w4.id, w1.id];
  await srv.owner('keep');
  const blobs = []; const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else blobs.push(fs.readFileSync(p)); } }; walk(persist);
  const leaked = seen.filter((s) => blobs.some((b) => b.includes(Buffer.from(s))));
  check(blobs.length > 0 && leaked.length === 0, 'P1 the valley\'s storage holds no address and no visitor id', `${blobs.length} files read; found: ${leaked.join(', ')}`);
  check(!seen.some((s) => srv.log.includes(s)), 'P1 the server\'s log holds no address and no visitor id');
} finally { await srv.stop(); }

// S4 the whole valley: watchers at once, and the day's requests (fail closed, said kindly)
srv = await start({ vars: { LIMIT_WATCHERS: '3', LIMIT_DAYREQUESTS: '300', TICK_MS: '1000' } });
try {
  await live(srv);
  const ws = []; for (let i = 0; i < 4; i++) ws.push(await watcher(srv));
  await sleep(1500);
  const r = ws[3];
  check(ws.slice(0, 3).every((w) => !w.closed) && r.closed && r.closed.code === 4003 && /resting/.test(r.closed.reason), 'S4 over the valley\'s cap of watchers, the next is told the valley is resting', r.closed && r.closed.reason);
  for (const w of ws) try { w.ws.close(); } catch { /* closed */ }
  let st = null;
  for (let i = 0; i < 400 && !(st && st.status === 503); i++) st = await fetch(`${srv.url}/v/shared/status`, { headers: { 'x-test-ip': 'r' + i } });
  const body = st && await st.json();
  check(st && st.status === 503 && body.resting && /resting until midnight/.test(body.why), 'S4 over the day\'s cap of requests, the valley rests until midnight UTC and says so', body && body.why);
  const late = await watcher(srv);
  check(!late.opened || (late.closed && late.closed.code === 4003), 'S4 and nobody new joins while it rests');
  const t0 = Date.now(); const again = await fetch(`${srv.url}/v/shared/status`); check(again.status === 503, 'S4 the front remembers the rest and does not wake the valley for it', `${Date.now() - t0} ms`);
} finally { await srv.stop(); }

// S6 with no owner key set, the owner's paths are not there at all
srv = await start({ key: 'x', vars: { OWNER_KEY: '' } });
try {
  check((await fetch(srv.url + '/owner/hash', { method: 'POST', headers: { 'x-owner-key': '' }, body: '{}' })).status === 404 && (await fetch(srv.url + '/owner/restart', { method: 'POST', headers: { 'x-owner-key': 'x' }, body: '{}' })).status === 404, 'S6 with the secret unset, the owner\'s paths are off');
} finally { await srv.stop(); }

// S9 the deployed settings: no DEV, no secret, no account in wrangler.toml
const toml = fs.readFileSync(path.join(SERVER, 'wrangler.toml'), 'utf8');
check(!/^\s*DEV\s*=/m.test(toml) && !/OWNER_KEY\s*=/.test(toml) && !/account_id/.test(toml), 'S9 wrangler.toml sets no DEV switch, no key and no account');
check(fs.readFileSync(path.join(SERVER, '.gitignore'), 'utf8').includes('.dev.vars'), 'S9 the local secrets file is never committed');
done('security');
