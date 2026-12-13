// Emberwick Saga, the shared valley's server: the front. Every request comes here first. It answers only a few paths,
// lets only the site's own pages in (their Origin), puts the security headers on everything, checks the owner's key
// for the owner's paths, and hands the rest to the valley's Durable Object (src/valley.js).
//
//   GET  /                        a line saying what this is, and where the privacy note is
//   GET  /v/shared/ws             a watcher's WebSocket (Origin must be the site's)
//   GET  /v/shared/status         how the valley stands (JSON)
//   POST /a/{start,signin,me,follow,export,delete,signout}   anonymous accounts (src/ledger.js; off unless the
//                                 ACCOUNT_PEPPER secret is set). The device's session token comes in the Authorization
//                                 header, never a cookie.
//   POST /owner/{pace,restart,keep,hash,stream,a.stats}   the owner's (header x-owner-key; off unless the OWNER_KEY secret is set)
//
// Nothing here writes a log line about a visitor. The connecting address is passed to the valley in memory, where it
// is hashed with a salt of the day and only counted; it is never stored.
import { Valley } from './valley.js';
import { Ledger } from './ledger.js';
import { ACCOUNT_OPS } from './accounts.js';
import { originAllowed, SECURITY_HEADERS, VALLEYS, sameSecret } from './proto.js';

export { Valley, Ledger };

const PRIVACY = 'https://ptxero.neocities.org/pixel-lit-kit/privacy.html';
let restingUntil = 0;                       // (this front's memory of the valley saying it rests: until 00:00 UTC)
let accountsRestUntil = 0;                  // (and of the accounts saying so)
const midnight = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };

function withHeaders(res, origin) {
  if (res.status === 101) return res;      // (a WebSocket's switch: its headers are the runtime's)
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
  if (origin) { out.headers.set('access-control-allow-origin', origin); out.headers.set('vary', 'Origin'); }
  return out;
}
const text = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...extra } });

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
      if (method !== 'POST' || origin) return withHeaders(text('Not here.', 404), null);
      const key = env.OWNER_KEY;
      if (!key || key.length < 32) return withHeaders(text('Not here.', 404), null);          // off while the secret is unset
      if (!(await sameSecret(request.headers.get('x-owner-key') || '', key))) return withHeaders(text('No.', 403), null);
      const len = +(request.headers.get('content-length') || 0); if (len > 1024) return withHeaders(text('Too big.', 413), null);
      let args = {};
      try { const t = await request.text(); if (t.length > 1024) throw new Error('big'); args = t ? JSON.parse(t) : {}; } catch { return withHeaders(text('Bad body.', 400), null); }
      if (!args || typeof args !== 'object' || Array.isArray(args)) return withHeaders(text('Bad body.', 400), null);
      if (parts[1].startsWith('a.')) return withHeaders(json(await env.LEDGER.get(env.LEDGER.idFromName('accounts')).owner(parts[1].slice(2))), null);
      const valley = env.VALLEY.get(env.VALLEY.idFromName('shared'));
      return withHeaders(json(await valley.owner(parts[1], args)), null);
    }

    if (parts[0] === 'a' && parts.length === 2 && ACCOUNT_OPS.includes(parts[1])) {
      // An account ask comes only from the site's pages (a browser always sends its Origin with a POST), as a small JSON
      // object. The session token, if any, is in the Authorization header.
      if (!allowed) return withHeaders(text('This server talks only to the Emberwick pages.', 403), null);
      if (method !== 'POST') return withHeaders(text('POST only.', 405), origin);
      if (Date.now() < accountsRestUntil) return withHeaders(json({ ok: false, why: 'Accounts are resting until midnight (UTC). The valley can still be watched.' }, 503), origin);
      if (url.search) return withHeaders(text('No query here.', 414), origin);
      const len = +(request.headers.get('content-length') || 0); if (len > 1024) return withHeaders(json({ ok: false, why: 'too big' }, 413), origin);
      let body;
      try { const t = await request.text(); if (t.length > 1024) return withHeaders(json({ ok: false, why: 'too big' }, 413), origin); body = t ? JSON.parse(t) : {}; } catch { return withHeaders(json({ ok: false, why: 'not json' }, 400), origin); }
      const auth = request.headers.get('authorization') || '';
      const token = auth.length <= 60 && auth.startsWith('Bearer ') ? auth.slice(7) : null;
      const ip = (local && request.headers.get('x-test-ip')) || request.headers.get('cf-connecting-ip') || '-';
      const out = await env.LEDGER.get(env.LEDGER.idFromName('accounts')).handle({ op: parts[1], body, token, ip });
      if (out.headers['x-resting'] === '1') { accountsRestUntil = midnight(); delete out.headers['x-resting']; }
      return withHeaders(json(out.body, out.status, out.headers), origin);
    }

    if (parts[0] === 'v' && parts.length === 3 && VALLEYS.includes(parts[1]) && (parts[2] === 'ws' || parts[2] === 'status') && method === 'GET') {
      if (parts[2] === 'ws' && !allowed) return withHeaders(text('This server talks only to the Emberwick pages.', 403), null);
      if (Date.now() < restingUntil) return withHeaders(json({ resting: true, why: 'The valley is resting until midnight (UTC).' }, 503), allowed ? origin : null);
      if (url.search.length > 64) return withHeaders(text('Too long.', 414), null);
      const headers = new Headers();
      headers.set('x-ip', (local && request.headers.get('x-test-ip')) || request.headers.get('cf-connecting-ip') || '-');
      if (parts[2] === 'ws') { headers.set('upgrade', request.headers.get('upgrade') || ''); }
      const valley = env.VALLEY.get(env.VALLEY.idFromName(parts[1]));
      const res = await valley.fetch(new Request(`https://valley/${parts[1]}/${parts[2]}`, { method: 'GET', headers }));
      if (res.headers.get('x-resting') === '1') { const d = new Date(); restingUntil = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); }
      return withHeaders(res, allowed ? origin : null);
    }
    return withHeaders(text('Not here.', 404), null);
  },
};
