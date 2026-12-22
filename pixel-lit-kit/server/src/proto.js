// Emberwick Saga, the shared valley's server: what may be said to it, and the limits it keeps. Plain functions, no
// Cloudflare bindings, so that node tests can hold them to their word (test/proto.mjs).
//
// A watcher's page says very little: who it is (an anonymous id made in its own browser), "send me the valley again"
// (when its copy has drifted from the server's), and, later, its presses. Every message is a small JSON object whose
// fields are checked strictly: a known kind, known fields only, each of the right type and size. Anything else is
// refused, and a connection that keeps sending what is refused is closed.

export const LIMITS = {
  msgBytes: 512,              // the largest message a watcher may send (a hello is about 40 bytes)
  msgsPerMinute: 20,          // per connection; a page sends a hello and, rarely, "send it again"
  helloWithinMs: 15000,       // a connection that has not said hello by then is closed (checked at the next tick)
  badBeforeClose: 3,          // refused messages a connection may send before it is closed
  snapEveryMs: 60000,         // the least time between two "send it again" a connection is answered
  watchers: 500,              // connections open at once, the whole valley (the 200-watcher trial fits); when full, the
                              // most crowded address gives up its oldest connection to a newcomer from elsewhere
  perIp: 8,                   // connections open at once from one address (an IPv4 address, or an IPv6 /64)
  joinsPerIp: 40,             // new connections from one address in ten minutes (sliding)
  statusPerIp: 60,            // status asks from one address in ten minutes (sliding)
  tiesPerIp: 30,              // (build 59) ties asks from one address in ten minutes (sliding; kept in memory only)
  lifeMs: 2 * 3600000,        // a connection is let go after two hours whatever it does (the page joins again by itself)
  idleMs: 180000,             // ... and after three minutes without a message or a keep-alive (a page pings only while seen)
  ticketMs: 120000,           // a join ticket (made by the front, bound to the address) lasts two minutes
  frontPerMinute: 120,        // asks from one address in a minute that the front lets through to the valley (in memory)
  dayRequests: 60000,         // the Durable Object requests let in, in a UTC day (alarms included), before the valley rests
  dayAll: 90000,              // ... and every request that reached it, refused ones too: it rests before Cloudflare's 100,000
  dayPerPrefix: 3000,         // one address's share of the day's requests: no one place can make the valley rest
  dayActiveS: 70000,          // estimated seconds of activity (duration) in a UTC day: 70,000 s x 128 MB = 8,960 GB-s of
                              // the Free plan's 13,000 GB-s (the valley's own alarms use about 250 s)
  dayRows: 80000,             // estimated rows written in a UTC day (the Free plan allows 100,000)
};
export const POWERS = ['lightning', 'rain', 'star', 'bounty', 'wolves', 'stranger', 'calm', 'warn', 'heal', 'hasten', 'blessing'];      // (build 58: hasten, blessing)
export const VALLEYS = ['shared'];                                // the valleys this server keeps (one, for now)

// An anonymous id: 16 random bytes made in the visitor's browser, written as 22 characters of base64url.
export const ID_RE = /^[A-Za-z0-9_-]{22}$/;

const SCHEMA = {
  hi: { id: (v) => typeof v === 'string' && ID_RE.test(v), b: (v) => Number.isInteger(v) && v >= 0 && v < 10000 },
  snap: {},
  press: { k: (v) => typeof v === 'string' && POWERS.includes(v), x: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 4096, z: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 4096, n: (v) => Number.isInteger(v) && v >= 0 && v < 2 ** 31 },
};
const REQUIRED = { hi: ['id'], snap: [], press: ['k', 'x', 'z', 'n'] };

// parse(raw) -> { ok: true, m } or { ok: false, why }. raw is what the socket gave: a string, or binary (refused).
export function parse(raw) {
  if (typeof raw !== 'string') return { ok: false, why: 'binary' };
  if (raw.length > LIMITS.msgBytes || new TextEncoder().encode(raw).length > LIMITS.msgBytes) return { ok: false, why: 'too big' };
  let m;
  try { m = JSON.parse(raw); } catch { return { ok: false, why: 'not json' }; }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { ok: false, why: 'not an object' };
  const kind = m.t, schema = typeof kind === 'string' && Object.hasOwn(SCHEMA, kind) ? SCHEMA[kind] : null;
  if (!schema) return { ok: false, why: 'unknown kind' };
  for (const k of Object.keys(m)) {
    if (k === 't') continue;
    if (!Object.hasOwn(schema, k)) return { ok: false, why: `unknown field ${k.slice(0, 20)}` };
    if (!schema[k](m[k])) return { ok: false, why: `bad ${k}` };
  }
  for (const k of REQUIRED[kind]) if (!Object.hasOwn(m, k)) return { ok: false, why: `missing ${k}` };
  return { ok: true, m };
}

// The origins whose pages may talk to the server: the site itself, the desktop app, and this machine for the tests. `extra` is the
// ALLOWED_ORIGINS setting (comma separated exact origins), for an origin added at deploy without a code change.
// The desktop app (desktop/) shows the same pages from its own files, under one fixed name: emberwick://app. No web page
// can have that origin (a browser gives it to nobody); a program that is not a browser can claim any origin it likes,
// this one or the site's, so the name is no secret and no key: the tickets, the limits and the accounts hold as before.
export const DESKTOP_ORIGIN = 'emberwick://app';
export const SITE_ORIGINS = ['https://ptxero.neocities.org', DESKTOP_ORIGIN];
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
export function originAllowed(origin, { extra = '', local = false } = {}) {
  if (typeof origin !== 'string' || origin.length > 200) return false;
  if (SITE_ORIGINS.includes(origin)) return true;
  if (extra && extra.split(',').map((s) => s.trim()).filter(Boolean).includes(origin)) return true;
  return local && LOCAL.test(origin);
}

// The headers every answer carries. The server sends data, never a page: nothing may run, frame or refer from it.
export const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'cross-origin-opener-policy': 'same-origin',
  'cache-control': 'no-store',
};

// --- addresses ------------------------------------------------------------------------------------------------------
// The place a request comes from, as the limits count it: an IPv4 address whole, an IPv6 address by its /64 (one
// household or machine is given a whole /64, so counting single IPv6 addresses would let one place count as millions).
// Anything else (the tests' made-up addresses) is taken as it is, cut to 64 characters.
export function prefixOf(ip) {
  const s = String(ip || '-').trim().toLowerCase().slice(0, 64);
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (v4) return v4[1];
  if (!s.includes(':') || !/^[0-9a-f:.]+$/.test(s)) return s;
  const [head, tail] = s.split('::');
  const h = head ? head.split(':') : [], t = tail === undefined ? null : tail ? tail.split(':') : [];
  if (t && t.length && t[t.length - 1].includes('.')) t.splice(t.length - 1, 1, '0', '0');     // (an IPv4 tail: two groups)
  const g = t === null ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return `${g.slice(0, 4).map((x) => (parseInt(x || '0', 16) || 0).toString(16)).join(':')}::/64`;
}

const enc = new TextEncoder();
const hexOf = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hmacKey = (raw) => crypto.subtle.importKey('raw', typeof raw === 'string' ? enc.encode(raw) : raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
const mac = async (key, text) => crypto.subtle.sign('HMAC', key, enc.encode(text));

// What an address is kept and counted as: HMAC(key of the day, its prefix), the key of the day being HMAC(secret, day).
// The secret is a Cloudflare secret (the accounts' pepper, else the owner's key), never in the database, so the hashes
// kept for the day's counts cannot be turned back into addresses from the database alone, and tomorrow's hashes of the
// same address are unrelated to today's. With no secret set, a random key held in memory is used instead.
let fallback = null;
export function secretOf(env) {
  for (const k of ['ACCOUNT_PEPPER', 'OWNER_KEY']) { const v = env[k]; if (typeof v === 'string' && v.length >= 32) return v; }
  return (fallback ||= hexOf(crypto.getRandomValues(new Uint8Array(32))));
}
const dayKeys = new Map();
export async function addressHash(secret, ip, day) {
  const id = `${day}:${secret.length}:${secret.slice(-6)}`;
  let k = dayKeys.get(id);
  if (!k) { k = await hmacKey(await mac(await hmacKey(secret), `address-day:${day}`)); if (dayKeys.size > 8) dayKeys.clear(); dayKeys.set(id, k); }
  return hexOf(await mac(k, prefixOf(ip))).slice(0, 32);
}
// A join ticket: the front makes one for an address (no Durable Object is woken for it), and a WebSocket is let through
// to the valley only with a ticket made in the last two minutes. The ticket names the place it was made for (its keyed
// hash, nothing of the address), and the socket is counted as that place's, wherever it comes from: a visitor whose
// connections leave by different addresses (a pool of exits, a relay) still gets in, and tickets made at one place and
// used from many are all counted against that one place (its 8 open, its 40 joins in ten minutes).
const ticketKeys = new Map();
async function ticketKey(secret) { let k = ticketKeys.get(secret); if (!k) { k = await hmacKey(await mac(await hmacKey(secret), 'ws-ticket')); ticketKeys.clear(); ticketKeys.set(secret, k); } return k; }
export async function makeTicket(secret, who, now = Date.now()) {
  return makeTicketAt(secret, who, (now + LIMITS.ticketMs).toString(36));
}
// ticketWho(secret, ticket) -> the place a good ticket was made for, or null
export async function ticketWho(secret, ticket, now = Date.now()) {
  if (typeof ticket !== 'string' || !/^[0-9a-z]{6,10}\.[0-9a-f]{32}\.[A-Za-z0-9_-]{22}$/.test(ticket)) return null;
  const [exp, who] = ticket.split('.'), at = parseInt(exp, 36);
  if (!(at > now && at <= now + LIMITS.ticketMs + 5000)) return null;
  return (await sameSecret(await makeTicketAt(secret, who, exp), ticket)) ? who : null;
}
async function makeTicketAt(secret, who, exp) { return `${exp}.${who}.${b64url(await mac(await ticketKey(secret), `${who}.${exp}`)).slice(0, 22)}`; }

// --- counting --------------------------------------------------------------------------------------------------------
// hit(state, now, max, span) -> { ok, st }: one more ask, if fewer than `max` were let in during the last `span` ms.
// Each key has its own window, and it slides: the times themselves are kept for small caps (exact), and for large ones
// the count of this window and the last, the last weighed by how much of it is still within the span. The state is a
// small plain object, kept in storage by the valley so that a restart does not forget it.
export function hit(st, now, max, span) {
  if (max <= 64) {
    const t = (st && Array.isArray(st.t) ? st.t : []).filter((x) => x > now - span);
    if (t.length >= max) return { ok: false, st: { t } };
    t.push(now); return { ok: true, st: { t } };
  }
  let s = st && Number.isFinite(st.s) ? { ...st } : { s: now, c: 0, p: 0 };
  const k = Math.floor((now - s.s) / span);
  if (k >= 1) { s = { s: s.s + k * span, c: 0, p: k === 1 ? s.c : 0 }; }
  const est = s.c + s.p * Math.max(0, 1 - (now - s.s) / span);
  if (est + 1 > max) return { ok: false, st: s };
  s.c++; return { ok: true, st: s };
}
// How many asks `hit` would count now (for a check that does not itself count).
export function seen(st, now, span) {
  if (!st) return 0;
  if (Array.isArray(st.t)) return st.t.filter((x) => x > now - span).length;
  const k = Math.floor((now - st.s) / span);
  if (k >= 2) return 0;
  if (k === 1) return st.c * Math.max(0, 1 - (now - st.s - span) / span);
  return st.c + st.p * Math.max(0, 1 - (now - st.s) / span);
}

// Read a request's body, but no more than `max` bytes of it, whatever its Content-Length says (or does not: chunked).
export async function readCapped(request, max) {
  const len = request.headers.get('content-length');
  if (len != null && +len > max) return null;
  if (!request.body) return '';
  const reader = request.body.getReader(), parts = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength; if (n > max) { try { await reader.cancel(); } catch { /* gone */ } return null; }
    parts.push(value);
  }
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.byteLength; }
  return new TextDecoder().decode(all);
}

// The UTC day a moment falls in (the Free plan's limits reset at 00:00 UTC).
export const utcDay = (ms) => Math.floor(ms / 86400000);

// Equal strings, compared in time that does not depend on where they differ (both are hashed first, so the length
// of the secret is not given away either). For the owner's key.
export async function sameSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  if (crypto.subtle.timingSafeEqual) return crypto.subtle.timingSafeEqual(x, y);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}
