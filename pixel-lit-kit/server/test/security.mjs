// The shared valley's server, held to server/SECURITY.md: each mitigation there names the check here that proves it.
import { start, live, watcher, until, check, done, sleep, ORIGIN, anonId, SERVER, KIT, ticketFor } from './lib.mjs';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import { SECURITY_HEADERS, parse, originAllowed, DESKTOP_ORIGIN, sameSecret, LIMITS, prefixOf, hit, readCapped, addressHash, makeTicket, ticketWho } from '../src/proto.js';
import { openSnap, MAX_SNAP } from '../../demo/saga/page/shared.js';
import { hashText } from '../../demo/saga/stats.js';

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
check(DESKTOP_ORIGIN === 'emberwick://app' && originAllowed(DESKTOP_ORIGIN) && ['emberwick://app/', 'emberwick://app:80', 'emberwick://other', 'emberwick://app.evil.example', 'Emberwick://app', 'emberwick:app', 'emberwick://', 'https://app', 'http://app', 'file://', 'emberwick://app,https://evil.example'].every((o) => !originAllowed(o) && !originAllowed(o, { local: true })), 'S2 the desktop app\'s one origin is allowed, by its exact name only');
check(await sameSecret('a'.repeat(64), 'a'.repeat(64)) && !(await sameSecret('a'.repeat(64), 'a'.repeat(63) + 'b')) && !(await sameSecret('', '')), 'S6 the owner key compare (hashed, constant time) says equal only for equal keys');

// --- H1/H2/M2 addresses, counting, tickets (no server needed) -----------------------------------------------------------
check(prefixOf('2001:db8:1:2:aaaa::1') === prefixOf('2001:0db8:0001:0002:ffff:ffff:ffff:ffff') && prefixOf('2001:db8:1:2::1') !== prefixOf('2001:db8:1:3::1') && prefixOf('::ffff:198.51.100.7') === '198.51.100.7' && prefixOf('198.51.100.7') !== prefixOf('198.51.100.8') && prefixOf('2001:db8::') === '2001:db8:0:0::/64',
  'H2 an IPv6 address counts by its /64 (one household is one place), an IPv4 address whole', prefixOf('2001:db8:1:2:aaaa::1'));
{
  const SECRET = 'k'.repeat(64), d = 20800;
  const a = await addressHash(SECRET, '2001:db8:1:2::5', d), b = await addressHash(SECRET, '2001:db8:1:2:ffff::9', d), c = await addressHash(SECRET, '2001:db8:1:2::5', d + 1), e = await addressHash('j'.repeat(64), '2001:db8:1:2::5', d);
  const plain = crypto.createHash('sha256').update('2001:db8:1:2::/64').digest('hex').slice(0, 32);
  check(a === b && a !== c && a !== e && /^[0-9a-f]{32}$/.test(a) && a !== plain, 'H2/M2 an address is kept only as a keyed hash of its prefix: the same all day, unrelated the next day, and not a plain hash');
  const t = await makeTicket(SECRET, a), now = Date.now();
  const forged = t.split('.'); forged[1] = c;
  check((await ticketWho(SECRET, t)) === a && (await ticketWho(SECRET, forged.join('.'))) === null && (await ticketWho('j'.repeat(64), t)) === null && (await ticketWho(SECRET, t, now + LIMITS.ticketMs + 10000)) === null && (await ticketWho(SECRET, t.slice(0, -1) + (t.endsWith('A') ? 'B' : 'A'))) === null && (await ticketWho(SECRET, null)) === null,
    'H2 a join ticket names the place it was made for, cannot be changed to name another, lasts two minutes, and cannot be made without the secret');
}
{
  // sliding, per key: "3 in a day" cannot become 6 across a boundary; each key has its own window
  const DAY = 86400000, t0 = 1e12;
  let st = null, ok = []; for (const t of [t0, t0 + 1000, t0 + 2000, t0 + 3000, t0 + DAY - 1000, t0 + DAY + 2500]) { const r = hit(st, t, 3, DAY); st = r.st; ok.push(r.ok); }
  let big = null, n = 0; for (let i = 0; i < 300; i++) { const r = hit(big, t0 + i * 1000, 100, 600000); big = r.st; if (r.ok) n++; }
  let other = hit(null, t0 + 3000, 3, DAY);
  check(ok.join() === 'true,true,true,false,false,true' && n === 100 && other.ok, 'M2 limits slide, per key: three a day are three in any 24 hours, a large cap holds over its span, another key is apart', `${ok.join()} | ${n} of 300`);
}
{
  const big = new Request('http://x/', { method: 'POST', body: new ReadableStream({ start(c) { for (let i = 0; i < 10; i++) c.enqueue(new Uint8Array(500)); c.close(); } }), duplex: 'half' });
  const small = new Request('http://x/', { method: 'POST', body: '{"a":1}' });
  check(big.headers.get('content-length') === null && (await readCapped(big, 1024)) === null && (await readCapped(small, 1024)) === '{"a":1}', 'L2 a body is read no further than its cap, also when it comes chunked (no Content-Length)');
}
// L3/M4 the page opens a snapshot only if it is the size announced, its hash the server's, and free of markup (the host
// hands it the sim's hash, as the page does since 008ee51)
{
  const gz = (t) => [new Uint8Array(zlib.gzipSync(Buffer.from(t)))];
  const good = JSON.stringify({ people: [{ name: 'Ada' }], said: 'She said "yes".' }), head = (t) => ({ parts: 1, size: t.length, hash: hashText(t) });
  const ok = await openSnap(gz(good), head(good), hashText);
  const wrongHash = await openSnap(gz(good), { ...head(good), hash: '00000000' }, hashText);
  const hidden = JSON.stringify({ name: '\u003cimg src=x onerror=alert(1)\u003e' }), sneaky = await openSnap(gz(hidden), head(hidden), hashText);
  const markup = '{"name":"<b>"}', marked = await openSnap(gz(markup), head(markup), hashText);
  const bomb = 'a'.repeat(MAX_SNAP + 10), bombed = await openSnap(gz(bomb), { parts: 1, size: 100, hash: hashText(bomb) }, hashText);
  const lied = await openSnap(gz(good), { ...head(good), size: good.length - 5 }, hashText);
  const nohash = await openSnap(gz(good), head(good));
  check(ok === good && !wrongHash && !sneaky && !marked && !bombed && !lied && !nohash, 'L3/M4 the page opens the snapshot only at its announced size (never past 16 MB unzipped), with the hash the server kept, and with no markup (not even as \\u escapes)');
}
// M4 the page's own defences, read from the files as published
{
  const html = fs.readFileSync(path.join(KIT, 'saga.html'), 'utf8'), csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]*)"/) || [])[1] || '';
  const dir = Object.fromEntries(csp.split(';').map((x) => x.trim().split(/\s+/)).filter((x) => x[0]).map(([k, ...v]) => [k, v]));
  const inline = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${crypto.createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
  check(dir['script-src'] && dir['script-src'][0] === "'self'" && dir['script-src'].slice(1).every((h) => inline.includes(h)) && inline.every((h) => dir['script-src'].includes(h)) && !csp.includes('unsafe-inline\' ; script') && !dir['script-src'].includes("'unsafe-inline'") && !dir['script-src'].includes("'unsafe-eval'"),
    'M4 saga.html: scripts only from the site itself, and its two inline scripts by their hashes (no unsafe-inline, no eval)', (dir['script-src'] || []).join(' ').slice(0, 80));
  check((dir['connect-src'] || []).join(' ') === "'self' https://emberwick-valley.ptxero.workers.dev wss://emberwick-valley.ptxero.workers.dev" && (dir['object-src'] || []).join() === "'none'" && (dir['base-uri'] || []).join() === "'none'" && (dir['default-src'] || []).join() === "'self'",
    'M4 saga.html: connections only to the site and the shared valley\'s server (https and wss), no plugins, no <base>', csp.slice(0, 120));
  const priv = fs.readFileSync(path.join(KIT, 'privacy.html'), 'utf8');
  check(/default-src 'none'/.test(priv) && /object-src 'none'/.test(priv) && /base-uri 'none'/.test(priv), 'M4 privacy.html carries its own strict policy (nothing runs at all)');
  const iv = fs.readFileSync(path.join(KIT, 'demo/saga/page/inview.js'), 'utf8'), cards = fs.readFileSync(path.join(KIT, 'demo/saga/tell/cards.js'), 'utf8'), lives = fs.readFileSync(path.join(KIT, 'demo/saga/tell/lives.js'), 'utf8');
  check(/data-ref="\$\{esc\(r\)\}"/.test(iv) && !/="\$\{r\}"/.test(iv) && /data-ref="\$\{esc\(ref\)\}"/.test(cards) && /data-ref="\$\{esc\(ref\)\}"/.test(lives), 'M4 world-made refs are escaped in attributes (inview.js, the cards\' links, the lives\' chips)');
  const acct = fs.readFileSync(path.join(KIT, 'demo/saga/page/account.js'), 'utf8'), shr = fs.readFileSync(path.join(KIT, 'demo/saga/page/shared.js'), 'utf8');
  check(!/innerHTML|insertAdjacentHTML|outerHTML/.test(acct + shr), 'M4 the shared valley\'s own modules put nothing the server says into markup (no innerHTML at all)');
}
// L8 the repository check names where and which rule, never the text it found
{
  const src = fs.readFileSync(path.join(KIT, 'test/secrets.cjs'), 'utf8'), line = src.split('\n').find((l) => /console\.log\(`FAIL \$\{rel\}/.test(l)) || '';
  check(line && !/m\[0\]|\$\{m\b|slice\(0, 12\)/.test(line), 'L8 test/secrets.cjs prints only the file, the line and the rule of a match, never what matched', line.trim().slice(0, 100));
}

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
  // S2 the desktop app (emberwick://app): its preflight, its ticket, its socket and an account ask are answered as the
  // site's are, by name; a name like it is not
  {
    const D = DESKTOP_ORIGIN, near = 'emberwick://app.evil.example';
    const dpre = await fetch(srv.url + '/a/me', { method: 'OPTIONS', headers: { origin: D, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization, content-type' } });
    const dtick = await fetch(srv.url + '/v/shared/ticket', { method: 'POST', headers: { origin: D, 'x-test-ip': 'desk-1' } }), dt = await dtick.json();
    const dacct = await fetch(srv.url + '/a/start', { method: 'POST', headers: { origin: D, 'x-test-ip': 'desk-1', 'content-type': 'application/json' }, body: '{}' });
    const dstat = await fetch(srv.url + '/v/shared/status', { headers: { origin: D, 'x-test-ip': 'desk-1' } });
    check(dpre.status === 204 && dpre.headers.get('access-control-allow-origin') === D && dtick.status === 200 && typeof dt.t === 'string' && dtick.headers.get('access-control-allow-origin') === D && dacct.status !== 403 && dacct.headers.get('access-control-allow-origin') === D && dstat.status === 200 && dstat.headers.get('access-control-allow-origin') === D,
      'S2 the desktop app\'s origin is answered, by name: preflight, ticket, an account ask, the status', `${dpre.status} ${dtick.status} ${dacct.status} ${dstat.status}`);
    const dw = await watcher(srv, { origin: D, ip: 'desk-1' }); await until(() => dw.msgs.find((m) => m.t === 'hi') || dw.closed, 10000);
    check(dw.opened && dw.msgs.some((m) => m.t === 'hi'), 'S2 a WebSocket from the desktop app is let in and greeted', JSON.stringify(dw.closed));
    try { dw.ws.close(); } catch { /* closed */ }
    const npre = await fetch(srv.url + '/v/shared/ticket', { method: 'POST', headers: { origin: near, 'x-test-ip': 'desk-2' } });
    const nw = await watcher(srv, { origin: near, ip: 'desk-2', ticket: dt.t });
    check(npre.status === 403 && !npre.headers.get('access-control-allow-origin') && !nw.opened, 'S2 an origin that only looks like the desktop app\'s is refused: no ticket, no socket');
  }
  // H2 tickets: none, another address's, or one from the right address are each told apart (before the valley is woken)
  const n0t = (await srv.day()).n, t0t = Date.now();
  const nt = await watcher(srv, { ip: '192.0.2.50', ticket: false }); await until(() => nt.closed, 5000);
  const bad = await watcher(srv, { ip: '192.0.2.50', ticket: 'zzzzzzzz.' + '0'.repeat(32) + '.' + 'A'.repeat(22) }); await until(() => bad.closed, 5000);
  const n1t = (await srv.day()).n;
  const yes = await watcher(srv, { ip: '192.0.2.50' }); await until(() => yes.msgs.find((m) => m.t === 'hi') || yes.closed, 10000);
  check(nt.closed && nt.closed.code === 4001 && bad.closed && bad.closed.code === 4001 && n1t - n0t <= 2 + Math.ceil((Date.now() - t0t) / 1000) && yes.msgs.some((m) => m.t === 'hi'), 'H2 a WebSocket needs a good join ticket: none, or a made-up one, is refused at the front (the valley not woken)', `${nt.closed && nt.closed.code} ${bad.closed && bad.closed.code}; valley asks ${n1t - n0t} (alarms)`);
  try { yes.ws.close(); } catch { /* closed */ }
  // ... and a socket counts as the place its ticket was made for, wherever it comes from: one place's ticket used from
  // ten other addresses opens that place's 8, no more (and a visitor whose connections leave by several exits gets in)
  const oneT = await ticketFor(srv, { ip: '192.0.2.51' });
  const spread = []; for (let i = 0; i < 10; i++) spread.push(await watcher(srv, { ip: `198.51.100.${60 + i}`, ticket: oneT }));
  await sleep(1500);
  const spreadIn = spread.filter((w) => !w.closed).length, spreadOut = spread.filter((w) => w.closed && w.closed.code === 4029).length;
  check(spreadIn === LIMITS.perIp && spreadOut === 10 - LIMITS.perIp, `H2 a socket counts as the place its ticket was made for: one place's ticket used from ten addresses opens ${LIMITS.perIp}, the rest refused`, `${spreadIn} open, ${spreadOut} refused`);
  for (const w of spread) try { w.ws.close(); } catch { /* closed */ }
  await sleep(500);
  // L1 the public status says nothing of the day's counts; the owner's does
  const pub = await srv.status(), od = await srv.day();
  check(!('today' in pub) && !JSON.stringify(pub).includes('cap') && od && od.a > 0, 'L1 the day\'s request count and its cap are the owner\'s to see, not in the public status', Object.keys(pub).join(','));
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
  check(why && /Influence/.test(why.why) && h1.hash === h0.hash && h1.ms === h0.ms, 'S8 a press on the shared valley is refused with its reason, and changes nothing (hash)', why && why.why);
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
  check((await call({})).status === 404, 'S6/L11 an owner path without the key is "not here" (the same as when the paths are off)');
  check((await call({ 'x-owner-key': srv.key.slice(0, -1) + (srv.key.endsWith('0') ? '1' : '0') })).status === 404, 'S6/L11 a key one character off is "not here" too');
  check((await call({ 'x-owner-key': srv.key })).status === 200, 'S6 the key is taken');
  check((await call({ 'x-owner-key': srv.key, origin: ORIGIN })).status === 404, 'S6 the owner paths are not there for a page (an Origin)');
  check((await fetch(srv.url + '/owner/hash', { method: 'GET', headers: { 'x-owner-key': srv.key } })).status === 404, 'S6 only POST');
  check((await fetch(srv.url + '/owner/pace', { method: 'POST', headers: { 'x-owner-key': srv.key }, body: 'x'.repeat(5000) })).status === 413, 'S6 an owner body over 1 KB is refused');
  const neg = await srv.owner('stream', { n: -1 }), lots = await srv.owner('stream', { n: 1e9 });
  check(neg.ok && neg.rows.length === 1 && lots.ok && lots.rows.length <= 500, 'L7 the owner\'s stream is clamped (n = -1 is not "all of it")', `${neg.rows.length}, ${lots.rows.length}`);
  // P1 nothing about a visitor in storage or in the log
  const seen = [IP, '198.51.100.9', w4.id, w1.id];
  // (build 59) T1 who is who to whom: the whole valley, a village, one person; pages only; villagers only; never written
  {
    const ask = (q, ip = 'ties-1', origin = ORIGIN) => fetch(`${srv.url}/v/shared/ties${q}`, { headers: { ...(origin ? { origin } : {}), 'x-test-ip': ip } });
    const rows0 = (await srv.owner('day')).rowsBy || {};
    const noOrigin = await ask('', 'ties-0', ''), odd = await ask('?x=1'), all = await ask(''), w = await all.json();
    check(noOrigin.status === 403 && odd.status === 400, 'T1 ties: only from the site\'s pages, and only ?p=<n> or ?v=<n>', `${noOrigin.status} ${odd.status}`);
    const keys = Object.keys(w).sort().join(','), node = w.nodes && w.nodes[0];
    check(all.status === 200 && w.v === 2 && keys === 'edges,fams,nodes,others,scope,t,tales,v,villages,why' && w.nodes.length > 0 && node.length === 9 && typeof node[1] === 'string' && w.edges.every((e) => e.length >= 3 && e.length <= 13) && all.headers.get('cache-control') === 'no-store',
      'T1 ties: the whole valley as one compact message (nodes [id, name, family, village, age, female, skin, hair, cloth], edges), kept by no cache (no-store, as everything the server sends)', `${all.status} ${keys} ${w.nodes && w.nodes.length} people, ${w.edges && w.edges.length} ties, ${JSON.stringify(w).length} bytes`);
    const vis = JSON.stringify(w), stray = seen.filter((x) => vis.includes(x));
    check(stray.length === 0 && !/"(ip|who|account|anon|follow)/.test(vis), 'T1 ties: nothing about a visitor in it (no id, address, account or follow)', stray.join(','));
    const me = w.nodes.find((n) => w.edges.some((e) => e[0] === n[0] || e[1] === n[0])) || w.nodes[0], one = await ask(`?p=${me[0]}`), o = await one.json();
    const ids = new Set(o.nodes.map((n) => n[0])), tied = new Set([me[0]]); for (const e of w.edges) { if (e[0] === me[0] && (e[2] <= 2 || Math.abs(e[3]) > 30)) tied.add(e[1]); if (e[1] === me[0] && (e[2] <= 2 || Math.abs(e[4] ?? 0) > 30 || e[2] >= 3)) tied.add(e[0]); }
    check(one.status === 200 && o.scope[0] === 'person' && o.scope[1] === me[0] && ids.has(me[0]) && [...tied].every((id) => ids.has(id)) && o.edges.every((e) => ids.has(e[0]) && ids.has(e[1])) && JSON.stringify(o).length <= vis.length,
      'T1 ties: one person\'s ties hold them, everyone tied to them, and only ties among those', `${o.nodes.length} people, ${o.edges.length} ties, ${JSON.stringify(o).length} bytes`);
    const v0 = w.villages[0][0], vil = await (await ask(`?v=${v0}`)).json(), none = await ask('?p=987654321');
    check(vil.scope[0] === 'village' && vil.nodes.every((n) => vil.villages[n[3]][0] === v0) && none.status === 404, 'T1 ties: a village\'s, everyone in it; a person nobody is, 404', `${vil.nodes.length} in ${vil.villages[0][1]}`);
    let lim = 0; for (let i = 0; i < LIMITS.tiesPerIp + 2; i++) { const r = await ask('', 'ties-2'); if (r.status === 429) lim++; }
    check(lim >= 1 && (await ask('', 'ties-3')).status === 200, `T1 ties: ${LIMITS.tiesPerIp} asks from one address in ten minutes, then refused; another address is apart`, `${lim} refused`);
    for (let i = 0; i < 40; i++) await ask('', `ties-w${i}`);
    await sleep(21000); await ask('', 'ties-4');
    const addrRows = (r) => Object.entries(r).filter(([k]) => k.endsWith(' addr')).reduce((a, [, n]) => a + n, 0), rows1 = (await srv.owner('day')).rowsBy || {};
    check(addrRows(rows1) - addrRows(rows0) < 10, 'T1 ties: asking writes nothing (asks from 40 new addresses add no per-address rows: their counts are kept in memory)', `addr rows ${addrRows(rows0)} -> ${addrRows(rows1)}`);
  }
  await srv.owner('keep');
  const blobs = []; const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else blobs.push(fs.readFileSync(p)); } }; walk(persist);
  const leaked = seen.filter((s) => blobs.some((b) => b.includes(Buffer.from(s))));
  check(blobs.length > 0 && leaked.length === 0, 'P1 the valley\'s storage holds no address and no visitor id', `${blobs.length} files read; found: ${leaked.join(', ')}`);
  const plainHashes = seen.slice(0, 2).flatMap((s) => [crypto.createHash('sha256').update(s).digest('hex').slice(0, 24), crypto.createHash('sha256').update(s).digest('hex').slice(0, 32)]);
  check(!plainHashes.some((h) => blobs.some((b) => b.includes(Buffer.from(h)))), 'P1 nor a plain (unkeyed) hash of an address');
  check(!seen.some((s) => srv.log.includes(s)), 'P1 the server\'s log holds no address and no visitor id');
} finally { await srv.stop(); }

// S4 the whole valley: watchers at once, and the day's requests (fail closed, said kindly)
srv = await start({ vars: { LIMIT_WATCHERS: '3', LIMIT_DAYREQUESTS: '300', TICK_MS: '1000' } });
try {
  await live(srv);
  const ws = []; for (let i = 0; i < 4; i++) ws.push(await watcher(srv));
  await sleep(1500);
  const r = ws[3];
  check(ws.slice(0, 3).every((w) => !w.closed) && r.closed && r.closed.code === 4003 && /full/.test(r.closed.reason), 'S4 over the valley\'s cap of watchers (each from a place of its own), the next is told the valley is full', r.closed && r.closed.reason);
  for (const w of ws) try { w.ws.close(); } catch { /* closed */ }
  let st = null;
  for (let i = 0; i < 400 && !(st && st.status === 503); i++) st = await fetch(`${srv.url}/v/shared/status`, { headers: { 'x-test-ip': 'r' + i } });
  const body = st && await st.json();
  check(st && st.status === 503 && body.resting && /resting until midnight/.test(body.why), 'S4 over the day\'s cap of requests, the valley rests until midnight UTC and says so', body && body.why);
  const late = await watcher(srv); await until(() => late.closed, 5000);
  check(!late.opened || (late.closed && late.closed.code === 4003), 'S4 and nobody new joins while it rests');
  const t0 = Date.now(); const again = await fetch(`${srv.url}/v/shared/status`); check(again.status === 503, 'S4 the front remembers the rest and does not wake the valley for it', `${Date.now() - t0} ms`);
  // M1 the rest is honoured on every path, and none of them wakes the valley
  const n0 = (await srv.day()).n, tl = Date.now();
  const lateWs = await watcher(srv, { ip: 'late-1' }); await until(() => lateWs.closed, 5000);
  const acctAsk = await fetch(`${srv.url}/a/start`, { method: 'POST', headers: { origin: ORIGIN, 'x-test-ip': 'late-2' }, body: '{}' });
  const stAsk = await fetch(`${srv.url}/v/shared/status`, { headers: { 'x-test-ip': 'late-3' } });
  const n1 = (await srv.day()).n;
  check(lateWs.closed && lateWs.closed.code === 4003 && acctAsk.status === 503 && stAsk.status === 503 && n1 - n0 <= 2 + Math.ceil((Date.now() - tl) / 1000), 'M1 while it rests, a socket (closed 4003), an account ask and the status are all refused by the front, without waking the valley', `ws ${lateWs.closed && lateWs.closed.code}, a/start ${acctAsk.status}, status ${stAsk.status}; valley asks meanwhile ${n1 - n0} (the owner's own and alarms)`);
} finally { await srv.stop(); }

// H1 one address flooding cannot make the valley rest for everyone: its own limits and its share of the day are checked
// before the day is charged. (Caps lowered: 300 a day, 30 for one address; the front's own per-minute count raised, so
// that the valley's checks are what is tried; Cloudflare's rate limiting binding still stops some.)
srv = await start({ vars: { LIMIT_DAYREQUESTS: '300', LIMIT_DAYPERPREFIX: '30', LIMIT_FRONTPERMINUTE: '100000', LIMIT_STATUSPERIP: '1000', TICK_MS: '1000', ACCOUNT_PEPPER: crypto.randomBytes(32).toString('hex') } });
try {
  await live(srv);
  const codes = {};
  for (let i = 0; i < 250; i++) { const r = await fetch(`${srv.url}/v/shared/status`, { headers: { 'x-test-ip': '203.0.113.200' } }); codes[r.status] = (codes[r.status] || 0) + 1; }
  // the same /64 from many IPv6 addresses is one place
  for (let i = 0; i < 40; i++) { const r = await fetch(`${srv.url}/v/shared/status`, { headers: { 'x-test-ip': `2001:db8:77:1:${i.toString(16)}::1` } }); codes[`v6-${r.status}`] = (codes[`v6-${r.status}`] || 0) + 1; }
  const d = await srv.day(), other = await fetch(`${srv.url}/v/shared/status`, { headers: { 'x-test-ip': '198.51.100.250' } });
  check(!codes[503] && codes[429] > 0 && codes[200] <= 30 && (codes['v6-200'] || 0) <= 30 && !d.resting && d.a < 300 && other.status === 200, 'H1 a flood from one address (and from one IPv6 /64) is refused once it has used its share, and never makes the valley rest: another address is still let in', `${JSON.stringify(codes)}; the day let in ${Math.round(d.a)} of 300`);
  const n0 = (await srv.day()).n, tf = Date.now();
  const fronts = []; for (let i = 0; i < 100; i++) fronts.push((await fetch(`${srv.url}/a/me`, { method: 'POST', headers: { origin: ORIGIN, 'x-test-ip': '203.0.113.201' }, body: '{}' })).status);
  const bad = []; for (let i = 0; i < 20; i++) bad.push((await fetch(`${srv.url}/a/me`, { method: 'POST', headers: { origin: ORIGIN, 'x-test-ip': '203.0.113.201', authorization: 'Bearer short' }, body: '{}' })).status);
  const n1 = (await srv.day()).n;
  check(fronts.every((x) => x === 401) && bad.every((x) => x === 401) && n1 - n0 <= 2 + Math.ceil((Date.now() - tf) / 1000), 'H1 account asks with no token or a malformed one are refused at the front: 120 of them woke the valley not once', `valley asks meanwhile ${n1 - n0} (alarms)`);
} finally { await srv.stop(); }

// H2 a squat: 500 connections from 63 places, every one saying hello and kept alive, cannot keep a newcomer out: the most
// crowded place gives up its oldest connection. And a place already holding its eight is still refused.
srv = await start({ vars: { TICK_MS: '2000' } });
try {
  await live(srv);
  const squat = [];
  for (let p = 0; p < 63 && squat.length < LIMITS.watchers; p++) for (let i = 0; i < LIMITS.perIp && squat.length < LIMITS.watchers; i++) squat.push(watcher(srv, { ip: `198.18.${p}.1`, hello: true }));
  const all = await Promise.all(squat);
  await until(async () => (await srv.status()).watchers >= LIMITS.watchers, 30000, 500);
  const full = (await srv.status()).watchers, refusedSquat = all.filter((w) => w.closed).length;
  const pinger = setInterval(() => { for (const w of all) if (!w.closed) try { w.ws.send('ping'); } catch { /* gone */ } }, 1000);
  const fromSquat = await watcher(srv, { ip: '198.18.0.1' }); await until(() => fromSquat.closed, 5000);
  const newcomer = await watcher(srv, { ip: '192.0.2.200' });
  const got = await until(() => newcomer.msgs.find((m) => m.t === 'hi') || newcomer.closed, 20000);
  await sleep(1000);
  const evicted = all.filter((w) => w.closed && w.closed.code === 4014).length;
  clearInterval(pinger);
  check(full === LIMITS.watchers && refusedSquat === 0 && fromSquat.closed && fromSquat.closed.code === 4029 && got && !newcomer.closed && newcomer.msgs.some((m) => m.t === 'hi') && evicted === 1,
    `H2 ${LIMITS.watchers} connections from 63 places cannot lock a newcomer out: the newcomer is let in and the most crowded place gives up one (code 4014); a place already holding ${LIMITS.perIp} is still refused`, `${full} open; newcomer ${newcomer.closed ? `refused ${newcomer.closed.code}` : 'in'}; ${evicted} made room`);
  for (const w of [...all, newcomer]) try { w.ws.close(); } catch { /* closed */ }
} finally { await srv.stop(); }

// H2 a connection does not live for ever: silent (no message, no keep-alive) it is let go; kept alive, it is let go after
// its lifetime all the same (the page joins again by itself). (Here: idle 3 s, life 9 s.)
srv = await start({ vars: { TICK_MS: '1000', LIMIT_IDLEMS: '3000', LIMIT_LIFEMS: '9000' } });
try {
  await live(srv);
  await sleep(2500);
  const quiet = await watcher(srv, { ip: '192.0.2.61' }), chatty = await watcher(srv, { ip: '192.0.2.62' });
  await until(() => quiet.msgs.length && chatty.msgs.length, 10000);
  const pinger = setInterval(() => { try { chatty.ws.send('ping'); } catch { /* gone */ } }, 700);
  const t0 = Date.now();
  const one = await until(async () => (await srv.status()).watchers === 1, 8000, 250);
  const t1 = Date.now() - t0;
  const none = await until(async () => (await srv.status()).watchers === 0, 15000, 250);
  const t2 = Date.now() - t0;
  clearInterval(pinger);
  check(!!one && t1 >= 2000 && !!none && t2 >= 6000, 'H2 a silent connection is let go after its idle time; one kept alive with pings (answered without waking the valley) only after its lifetime', `silent gone at ${(t1 / 1000).toFixed(1)} s, kept-alive gone at ${(t2 / 1000).toFixed(1)} s${quiet.closed ? ` (${quiet.closed.code})` : ''}${chatty.closed ? ` (${chatty.closed.code})` : ''}`);
  const src = fs.readFileSync(path.join(KIT, 'demo/saga/page/shared.js'), 'utf8');
  check(/e\.code === 4011/.test(src) && /e\.code === 4012/.test(src) && /visibilitychange/.test(src) && /seen\(\)\) ws\.send\('ping'\)/.test(src), 'H2 the page pings only while it is looked at, and joins again by itself (at once after its lifetime; when looked at again after an idle close)');
} finally { await srv.stop(); }

// H3 the day's duration (estimated busy time) is counted, and over its cap the valley rests (fails closed). (Here 0.5 s.)
srv = await start({ vars: { TICK_MS: '500', LIMIT_DAYACTIVES: '0.5' } });
try {
  await live(srv).catch(() => null);
  const rest = await until(async () => { const r = await fetch(`${srv.url}/v/shared/status`, { headers: { 'x-test-ip': 'h3-' + Math.random() } }); return r.status === 503 && r; }, 30000, 500);
  const od = await srv.owner('day'), d = od.today;
  check(!!rest && d.act >= 500 && od.resting, 'H3 over the day\'s estimated duration the valley rests until midnight (fails closed)', `estimated ${d.act} ms busy`);
} finally { await srv.stop(); }
{
  const toml = fs.readFileSync(path.join(SERVER, 'wrangler.toml'), 'utf8'), v = fs.readFileSync(path.join(SERVER, 'src/valley.js'), 'utf8');
  check(!/class_name = "Ledger"/.test(toml) && /deleted_classes = \["Ledger"\]/.test(toml) && /new Ledger\(this\)/.test(v) && !/\.accept\(\)/.test(v) && !/setInterval/.test(v),
    'H3 one Durable Object only (the accounts live in the valley\'s): no second object to keep awake; and nothing in it stops hibernation (no standard accept(), no interval timers)');
}

// S6 with no owner key set, the owner's paths are not there at all
srv = await start({ key: 'x', vars: { OWNER_KEY: '', DEV: '0', ACCOUNT_PEPPER: crypto.randomBytes(32).toString('hex') } });
try {
  check((await fetch(srv.url + '/owner/hash', { method: 'POST', headers: { 'x-owner-key': '' }, body: '{}' })).status === 404 && (await fetch(srv.url + '/owner/restart', { method: 'POST', headers: { 'x-owner-key': 'x' }, body: '{}' })).status === 404, 'S6 with the secret unset, the owner\'s paths are off');
  // M3 without DEV (as deployed) there is no press path at all
  const pr = await fetch(srv.url + '/a/press', { method: 'POST', headers: { origin: 'https://ptxero.neocities.org', authorization: `Bearer ${'a'.repeat(43)}` }, body: JSON.stringify({ power: 'rain', x: 1, z: 1, n: 1 }) });
  check(pr.status === 404, 'M3 as deployed (no DEV), the press path does not exist', String(pr.status));
} finally { await srv.stop(); }

// S9 the deployed settings: no DEV, no secret, no account in wrangler.toml
const toml = fs.readFileSync(path.join(SERVER, 'wrangler.toml'), 'utf8');
check(!/^\s*DEV\s*=/m.test(toml) && !/OWNER_KEY\s*=/.test(toml) && !/account_id/.test(toml), 'S9 wrangler.toml sets no DEV switch, no key and no account');
check(fs.readFileSync(path.join(SERVER, '.gitignore'), 'utf8').includes('.dev.vars'), 'S9 the local secrets file is never committed');
done('security');
