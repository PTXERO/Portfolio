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
  watchers: 500,              // connections open at once, the whole valley (the 200-watcher trial fits)
  perIp: 8,                   // connections open at once from one (hashed) address
  joinsPerIp: 40,             // new connections from one (hashed) address in ten minutes
  statusPerIp: 60,            // status asks from one (hashed) address in ten minutes
  dayRequests: 60000,         // the most Durable Object requests the valley lets itself spend in a UTC day, alarms
                              // included, before it rests (the Free plan's daily limit is 100,000)
};

export const POWERS = ['lightning', 'rain', 'star', 'bounty', 'wolves', 'stranger', 'calm', 'warn', 'heal'];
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

// The origins whose pages may talk to the server: the site itself, and this machine for the tests. `extra` is the
// ALLOWED_ORIGINS setting (comma separated exact origins), for an origin added at deploy without a code change.
export const SITE_ORIGINS = ['https://ptxero.neocities.org'];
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

// A fixed-window counter keyed by a string, kept in memory only (never in storage): for the per-address limits.
export function windowCounter(spanMs) {
  let start = 0, counts = new Map();
  return {
    hit(key, now, max) {
      if (now - start >= spanMs) { start = now; counts = new Map(); }
      const n = (counts.get(key) || 0) + 1; counts.set(key, n); return n <= max;
    },
    get size() { return counts.size; },
  };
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
