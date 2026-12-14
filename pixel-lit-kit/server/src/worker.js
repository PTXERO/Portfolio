// Emberwick Saga, the shared valley's server: the front. Every request comes here first. It answers only a few paths,
// lets only the site's own pages in (their Origin), puts the security headers on everything, checks the owner's key for
// the owner's paths, and holds every other ask to its address's limits before it may wake the valley's Durable Object
// (src/valley.js, which keeps the accounts too: src/ledger.js).
//
//   GET  /                        a line saying what this is, and where the privacy note is
//   POST /v/shared/ticket         a join ticket for this address (two minutes; made here, no Durable Object woken)
//   GET  /v/shared/ws?t=<ticket>  a watcher's WebSocket (Origin must be the site's, and the ticket this address's)
//   GET  /v/shared/status         how the valley stands (JSON)
//   GET  /v/shared/ages           the ages before (build 55): each kept valley's number, seed, years, size (JSON)
//   GET  /v/shared/ties[?p=<id>|?v=<id>]   who is who to whom (build 59): one person's ties, a village's, or the whole
//                                 valley's, made from the world in memory (demo/saga/ties.js); villagers only, nothing
//                                 about a visitor; written nowhere
//   GET  /v/shared/age?e=<n>      one age before as it was kept: its last snapshot, gzipped (read-only; nothing in it is
//                                 about a visitor)
//   POST /a/{start,signin,me,follow,follows,export,delete,signout,signoutall}   anonymous accounts (off unless the
//                                 ACCOUNT_PEPPER secret is set). The device's session token comes in the Authorization
//                                 header, never a cookie.
//   POST /i/{pool,ad,press,sand}  Influence (off unless ACCOUNT_PEPPER is set): a pool's points, a pretend ad, a press on
//                                 the shared valley (src/influence.js, src/pools.js). The device's secret comes in the
//                                 body; an account's session token, if signed in, in the Authorization header.
//   POST /owner/{pace,restart,newage,turn,keep,hash,stream,day,a.stats,p.stats}   the owner's (header x-owner-key; off unless
//                                 OWNER_KEY is set). newage {confirm: <the valley's number>}: the valley kept as an age
//                                 before, read-only, and a new one begun (build 55).
//
// Before the valley is woken, in this order: the path, the Origin, the method, the size and shape of the body, the
// token's shape (an ask that needs a session and has none is refused here); then what this front remembers (the valley
// said it rests, or that this address has used its share of the day); then this address's rate (Cloudflare's rate
// limiting binding, and this isolate's own count). An address is counted by its prefix (IPv4 whole, IPv6 by /64), and
// only as a keyed hash (src/proto.js addressHash): the valley never sees an address. Nothing here writes a log line.
import { Valley } from './valley.js';
import { ACCOUNT_OPS, SIGNED_IN, TOKEN_RE, checkBody, bodyMax } from './accounts.js';
import { POOL_OPS, checkPoolBody, poolBodyMax } from './influence.js';
import { originAllowed, SECURITY_HEADERS, VALLEYS, sameSecret, LIMITS, utcDay, secretOf, addressHash, makeTicket, ticketWho, readCapped, hit } from './proto.js';

export { Valley };

const PRIVACY = 'https://ptxero.neocities.org/pixel-lit-kit/privacy.html';
// This isolate's memory: until when the valley (or its accounts) said it rests, which addresses have used their day's
// share, and each address's asks in the last minute. (Per isolate: a refusal the valley gives is cheap, and is then
// remembered here.)
const memo = { restingUntil: 0, acctUntil: 0, limited: new Map(), rate: new Map() };
const bounded = (m, max) => { if (m.size > max) m.clear(); return m; };

function withHeaders(res, origin) {
  if (res.status === 101) return res;      // (a WebSocket's switch: its headers are the runtime's)
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
  for (const k of ['x-resting', 'x-accounts-resting', 'x-limited-until']) out.headers.delete(k);
  if (origin) { out.headers.set('access-control-allow-origin', origin); out.headers.set('vary', 'Origin'); }
  return out;
}
const text = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...extra } });
// A WebSocket refused here is still answered as one, closed at once with its reason, so that the page can read it.
function closedSocket(code, why) { const pair = new WebSocketPair(); pair[1].accept(); pair[1].close(code, why); return new Response(null, { status: 101, webSocket: pair[0] }); }
// What the valley's answer says to remember (read before the headers are dropped).
function remember(get, who) {
  const r = +get('x-resting'); if (r > Date.now()) memo.restingUntil = r;
  const a = +get('x-accounts-resting'); if (a > Date.now()) memo.acctUntil = a;
  const l = +get('x-limited-until'); if (l > Date.now()) bounded(memo.limited, 20000).set(who, l);
}
const RESTING = 'The valley is resting until midnight (UTC): it has had as many visitors today as it can take for free.';
const LIMITED = 'Too many asks from here; try again later.';

// (hotfix 55) the asks the valley's object answers, behind the front's try (see fetch)
async function askValley(valley, { infl, acct, ws, door, body, token, who, sockWho, secret, ip, now, parts, url, cors }) {
  if (infl) {
    const whoPrev = infl === 'pool' ? await addressHash(secret, ip, utcDay(now) - 1) : null;
    const out = await valley.influence({ op: infl, body, token, who, whoPrev });
    remember((k) => out.headers[k], who);
    return withHeaders(json(out.body, out.status, out.headers), cors);
  }
  if (acct) {
    const whoPrev = ['start', 'signin', 'delete'].includes(acct) ? await addressHash(secret, ip, utcDay(now) - 1) : null;
    const out = await valley.account({ op: acct, body, token, who, whoPrev });
    remember((k) => out.headers[k], who);
    return withHeaders(json(out.body, out.status, out.headers), cors);
  }
  const headers = new Headers({ 'x-who': sockWho || who });
  if (ws) headers.set('upgrade', 'websocket');
  const res = await valley.fetch(new Request(`https://valley/${parts[1]}/${door}${door === 'age' || door === 'ties' ? url.search : ''}`, { method: 'GET', headers }));
  remember((k) => res.headers.get(k), sockWho || who);
  if (ws && res.status !== 101) return closedSocket(Number(res.headers.get('x-close-code')) || 1011, res.headers.get('x-close-why') || 'Not now.');
  return withHeaders(res, cors);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), method = request.method, origin = request.headers.get('origin');
    const local = env.DEV === '1';
    const allowed = origin ? originAllowed(origin, { extra: env.ALLOWED_ORIGINS || '', local }) : false;
    // A page from anywhere else gets nothing: no CORS answer, no WebSocket.
    if (origin && !allowed) return withHeaders(text('This server talks only to the Emberwick pages.', 403), null);
    if (method === 'OPTIONS') {
      if (!allowed) return withHeaders(text('', 403), null);
      const r = new Response(null, { status: 204, headers: { 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '7200' } });
      return withHeaders(r, origin);
    }
    const parts = url.pathname.split('/').filter(Boolean);
    if (method === 'GET' && parts.length === 0) return withHeaders(text(`Emberwick Saga: the shared valley's server. It keeps the world and anonymous counts, nothing about you. Privacy: ${PRIVACY}\n`), allowed ? origin : null);

    if (parts[0] === 'owner' && parts.length === 2) {
      // Off, wrong key, from a page, or not a POST: all the same "not here", so nothing tells whether the paths are on.
      const key = env.OWNER_KEY;
      if (method !== 'POST' || origin || !key || key.length < 32 || !(await sameSecret(request.headers.get('x-owner-key') || '', key))) return withHeaders(text('Not here.', 404), null);
      const t = await readCapped(request, 1024); if (t == null) return withHeaders(text('Too big.', 413), null);
      let args = {};
      try { args = t ? JSON.parse(t) : {}; } catch { return withHeaders(text('Bad body.', 400), null); }
      if (!args || typeof args !== 'object' || Array.isArray(args)) return withHeaders(text('Bad body.', 400), null);
      const valley = env.VALLEY.get(env.VALLEY.idFromName('shared'));
      try { return withHeaders(json(await valley.owner(parts[1], args)), null); } catch (e) { return withHeaders(json({ ok: false, why: `the valley threw: ${String(e && e.message).slice(0, 200)}` }, 503), null); }
    }

    const acct = parts[0] === 'a' && parts.length === 2 && ACCOUNT_OPS.includes(parts[1]) ? parts[1] : null;
    const infl = parts[0] === 'i' && parts.length === 2 && POOL_OPS.includes(parts[1]) ? parts[1] : null;
    const door = parts[0] === 'v' && parts.length === 3 && VALLEYS.includes(parts[1]) && ['ws', 'status', 'ticket', 'ages', 'age', 'ties'].includes(parts[2]) ? parts[2] : null;
    if (!acct && !door && !infl) return withHeaders(text('Not here.', 404), null);
    const cors = allowed ? origin : null;
    // Accounts, tickets and sockets only from the site's pages (a browser always sends its Origin with these).
    if ((acct || infl || door !== 'status') && !allowed) return withHeaders(text('This server talks only to the Emberwick pages.', 403), null);
    const ws = door === 'ws';
    if (ws && request.headers.get('upgrade') !== 'websocket') return withHeaders(text('A WebSocket is expected.', 426), cors);
    if ((acct || infl || door === 'ticket') ? method !== 'POST' : method !== 'GET') return withHeaders(text(acct || infl ? 'POST only.' : 'Not this way.', 405), cors);
    if (acct || infl ? url.search : url.search.length > 96) return withHeaders(text(acct || infl ? 'No query here.' : 'Too long.', 414), cors);
    if (door === 'age' ? !/^\?e=\d{1,6}$/.test(url.search) : door === 'ages' && url.search) return withHeaders(text('Not this way.', 400), cors);
    if (door === 'ties' && url.search && !/^\?[pv]=\d{1,9}$/.test(url.search)) return withHeaders(text('Not this way.', 400), cors);
    // An account ask: its body (read no further than its cap, whatever the headers say), its shape, and its token's shape,
    // all before anything is woken.
    let body = null, token = null;
    if (acct) {
      const t = await readCapped(request, bodyMax(acct));
      if (t == null) return withHeaders(json({ ok: false, why: 'too big' }, 413), cors);
      try { body = t ? JSON.parse(t) : {}; } catch { return withHeaders(json({ ok: false, why: 'not json' }, 400), cors); }
      const bad = checkBody(acct, body); if (bad) return withHeaders(json({ ok: false, why: bad }, bad === 'unknown' ? 404 : 400), cors);
      const auth = request.headers.get('authorization') || '';
      token = auth.startsWith('Bearer ') && TOKEN_RE.test(auth.slice(7)) ? auth.slice(7) : null;
      if (SIGNED_IN.includes(acct) && !token) return withHeaders(json({ ok: false, why: 'Not signed in (or the session ran out). Sign in again with your recovery code.' }, 401), cors);
    }
    // An Influence ask: the same (its token is optional: without one, the device's own pool).
    if (infl) {
      const t = await readCapped(request, poolBodyMax);
      if (t == null) return withHeaders(json({ ok: false, why: 'too big' }, 413), cors);
      try { body = t ? JSON.parse(t) : {}; } catch { return withHeaders(json({ ok: false, why: 'not json' }, 400), cors); }
      const bad = checkPoolBody(infl, body); if (bad) return withHeaders(json({ ok: false, why: bad }, bad === 'unknown' ? 404 : 400), cors);
      const auth = request.headers.get('authorization');
      if (auth != null) { token = auth.startsWith('Bearer ') && TOKEN_RE.test(auth.slice(7)) ? auth.slice(7) : null; if (!token) return withHeaders(json({ ok: false, why: 'That is not a session token.' }, 401), cors); }
    }

    // What this front remembers, then this address's rate.
    const now = Date.now(), secret = secretOf(env);
    const ip = (local && request.headers.get('x-test-ip')) || request.headers.get('cf-connecting-ip') || '-';
    const who = await addressHash(secret, ip, utcDay(now));
    const refuse = (status, why, code, extra = {}) => (ws ? closedSocket(code, why) : withHeaders(json({ ok: false, why, ...extra }, status, status === 429 ? { 'retry-after': '60' } : {}), cors));
    if (now < memo.restingUntil) return refuse(503, RESTING, 4003, { resting: true });
    if ((acct || infl) && now < memo.acctUntil) return refuse(503, 'Accounts are resting until midnight (UTC). The valley can still be watched.', 4003);
    if ((memo.limited.get(who) || 0) > now) return refuse(429, LIMITED, 4029);
    if (env.DOOR) { try { const { success } = await env.DOOR.limit({ key: who }); if (!success) return refuse(429, LIMITED, 4029); } catch { /* the binding is best effort */ } }
    const perMin = Number(env.LIMIT_FRONTPERMINUTE) > 0 ? Number(env.LIMIT_FRONTPERMINUTE) : LIMITS.frontPerMinute;
    const r = hit(memo.rate.get(who), now, perMin, 60000); bounded(memo.rate, 20000).set(who, r.st);
    if (!r.ok) return refuse(429, LIMITED, 4029);

    if (door === 'ticket') return withHeaders(json({ ok: true, t: await makeTicket(secret, who, now), ms: LIMITS.ticketMs }), cors);
    // (a socket is counted as the place its ticket was made for: see proto.js)
    const sockWho = ws ? await ticketWho(secret, url.searchParams.get('t'), now) : null;
    if (ws && !sockWho) return closedSocket(4001, 'No join ticket (or an old one): this page asks for another.');
    if (sockWho && (memo.limited.get(sockWho) || 0) > now) return refuse(429, LIMITED, 4029);

    const valley = env.VALLEY.get(env.VALLEY.idFromName(parts[0] === 'v' ? parts[1] : 'shared'));
    // (hotfix 55) whatever the valley's object throws, the front answers: never Cloudflare's error page (1101)
    try { return await askValley(valley, { infl, acct, ws, door, body, token, who, sockWho, secret, ip, now, parts, url, cors }); } catch (e) {
      console.log(`the valley threw: ${e && e.message}`);
      return ws ? closedSocket(1011, 'The valley could not answer just now; this page tries again.') : withHeaders(json({ ok: false, why: 'The valley could not answer just now. Try again in a moment.' }, 503, { 'retry-after': '30' }), cors);
    }
  },
};

