// Emberwick Saga, the shared valley's server: Influence, the plain parts (no Cloudflare bindings, so node tests can hold
// them to their word: test/cheat.mjs). The Durable Object that keeps the pools is src/pools.js.
//
// Every viewer of the shared valley has a pool of Influence. Points come two ways: three free points the first time the
// pool is seen on a day (the day turns at midnight in New York, America/New_York), and one for each pretend ad watched,
// ten a day at most. A pool holds thirty at most. Points are spent on the powers, each at its own cost; My valley needs
// none. The server owns every number: the page only shows what it is told.
//
// Whose pool: a device without an account holds a random secret (32 bytes, made in the browser, kept in its storage);
// the server keeps only a keyed hash of it (HMAC with the accounts' pepper, a Cloudflare secret), so the pool cannot be
// found from the database without the pepper, nor claimed without the secret. Nothing about the device is read: no
// fingerprint, no address (the per-place limits use the front's keyed hash of the address, as everywhere else). With an
// account the pool is the account's and follows it to every device; a device's points join it when that device signs in
// (pools.js merge).
import { POWERS } from './proto.js';

export const INFLUENCE = {
  freePerDay: 3,              // free points the first time a pool is seen in a New York day (for visiting)
  cap: 30,                    // the most a pool holds; free points over it are not given
  adPoints: 1,                // points for one pretend ad watched to its end
  adsPerDay: 10,              // pretend ads a pool may be paid for in a New York day
  adMs: 5000,                 // the least time between an ad's start and its end (the pretend ad's length)
  adMaxMs: 600000,            // an ad started longer ago than this cannot be ended (start again)
  newPoolsPerIp: 4,           // new device pools from one place in any 24 hours (sliding, carried over the UTC day's turn)
  mergesPerDay: 3,            // devices whose points may join one account in a New York day
  asksPerPool: 120,           // asks per pool in ten minutes (sliding)
  pressesPerPool: 20,         // presses per pool in ten minutes (sliding)
  keepDays: 60,               // a device pool not seen for this many days is deleted (accounts' pools go with the account)
  spendsKept: 100,            // the newest spends kept per pool (to refuse a press number used twice, and for the export)
};

// A grain of sand for the Turning's glass costs one point (build 55, O75: the mockup's numbers).
export const SAND_COST = 1;
// What each power costs, and why (README, build 52). Chosen from what one press can do to the valley: a blessing that
// only answers a harm, and costs nothing when there is none to answer, is 1; a gift or a stroke that changes a place or
// a person is 2; what brings new mouths or a hunting pack, and so changes a village for years, is 3.
export const COSTS = {
  calm: 1,        // clears a storm over a spot (nothing if there is none)
  warn: 1,        // warns a village of what is coming (nothing if nothing is)
  rain: 2,        // rain out of a clear sky: puts out fires, can end a drought
  heal: 2,        // eases the sick at a spot (nothing if nobody there is sick): can save lives
  bounty: 2,      // feeds the hungriest village near the spot, or makes the land richer
  star: 2,        // a falling star: an omen and a lump of metal for a smith
  lightning: 2,   // strikes the tallest thing: a tree, a roof, or somebody standing in the open
  wolves: 3,      // a hungry pack called in from the edge: it hunts for days, and can kill
  stranger: 3,    // a whole household walks in: new mouths, new kin, for good
  // (build 58, O74/O75: the owner's prices) a hand to the work, labour and time only. Nothing to answer (nobody at work
  // there, a task hastened already, a village blessed already) and it costs nothing, as a blessing of build 42 does
  hasten: 3,      // one person's task in hand: what is left of its work takes half the time, an hour less at most; once a task
  blessing: 5,    // a village's work goes 15% faster for six hours; not on a village blessed already
};
for (const k of POWERS) if (!COSTS[k]) throw new Error(`no cost for ${k}`);
// their names, as the page says them (demo/valley/powers.js), for the server's refusals
export const NAMES = { calm: 'Calming a storm', warn: 'Warning a settlement', rain: 'Rain', heal: 'Helping the sick', bounty: 'A bounty', star: 'A falling star', lightning: 'Lightning', wolves: 'Wolves', stranger: 'A new household', hasten: 'Hasten', blessing: 'A blessing' };

// --- the New York day -------------------------------------------------------------------------------------------------
// US Eastern time: UTC-5, and UTC-4 from 2:00 local on the second Sunday of March to 2:00 local on the first Sunday of
// November (the rule since 2007). Worked out here rather than asked of Intl, so that it is the same in every runtime;
// test/cheat.mjs holds it to Intl's America/New_York over several years. The day is the server's clock's, never a page's.
const DAY = 86400000, HOUR = 3600000;
const sunday = (y, m, nth) => { const dow = new Date(Date.UTC(y, m, 1)).getUTCDay(); return 1 + ((7 - dow) % 7) + 7 * (nth - 1); };
export function etOffset(ms) {
  const y = new Date(ms).getUTCFullYear();
  const on = Date.UTC(y, 2, sunday(y, 2, 2), 7), off = Date.UTC(y, 10, sunday(y, 10, 1), 6);     // 2:00 EST = 7:00 UTC; 2:00 EDT = 6:00 UTC
  return ms >= on && ms < off ? -4 * HOUR : -5 * HOUR;
}
export const etDay = (ms) => Math.floor((ms + etOffset(ms)) / DAY);
// The moment the New York day after the one `ms` falls in begins (its midnight, in UTC ms).
export function etMidnightAfter(ms) {
  const d = etDay(ms) + 1;
  for (const h of [4, 5]) { const t = d * DAY + h * HOUR; if (etDay(t) === d && etDay(t - 1) === d - 1) return t; }
  return d * DAY + 5 * HOUR;
}
// "midnight in New York" said plainly for a refusal: in how long, rounded up to the hour or minute
export function untilWords(ms) {
  const m = Math.max(1, Math.ceil(ms / 60000));
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'}`;
  const h = Math.ceil(m / 60); return `${h} hour${h === 1 ? '' : 's'}`;
}

// --- what may be asked ------------------------------------------------------------------------------------------------
// The device's secret: 32 random bytes as 43 characters of base64url (the same shape as a session token, never the same
// value: the page makes it, and the server keeps only its keyed hash, made with another label).
export const DEVICE_RE = /^[A-Za-z0-9_-]{43}$/;
export const TICKET_RE = /^[A-Za-z0-9_-]{22}$/;
const coord = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 4096;
const dev = (v) => typeof v === 'string' && DEVICE_RE.test(v);
const BODY = {
  // how the pool stands (the day's free points are given here, the first time in a New York day; a device that has
  // signed in gives its points to the account here)
  pool: { dev },
  // a pretend ad: 'start' gives a ticket, 'done' with that ticket (no sooner than adMs later) gives a point
  ad: { dev, step: (v) => v === 'start' || v === 'done', ticket: (v) => typeof v === 'string' && TICKET_RE.test(v) },
  // a press: only which power, where, and the page's own number for it (each number once per pool). No amount, no
  // moment, no outcome: the cost is the server's (COSTS), and so are when it lands and what comes of it.
  // (build 58: w, for hasten only, whom it is aimed at: a person's number. Optional; the valley finds whether they are
  // there and at work, and a press that finds nothing to hasten costs nothing)
  press: { dev, k: (v) => typeof v === 'string' && POWERS.includes(v), x: coord, z: coord, n: (v) => Number.isInteger(v) && v >= 0 && v < 2 ** 31, w: (v) => Number.isInteger(v) && v >= 1 && v < 2 ** 31 },
  // (build 55) sand for the Turning's glass: how many grains (a point each; never more than a pool can hold), and the
  // page's own number for it (each number once per pool, shared with the presses). The glass and when it turns are the
  // server's.
  sand: { dev, g: (v) => Number.isInteger(v) && v >= 1 && v <= INFLUENCE.cap, n: (v) => Number.isInteger(v) && v >= 0 && v < 2 ** 31 },
};
const NEEDS = { pool: ['dev'], ad: ['dev', 'step'], press: ['dev', 'k', 'x', 'z', 'n'], sand: ['dev', 'g', 'n'] };
export const POOL_OPS = Object.keys(BODY);
export const poolBodyMax = 512;
export function checkPoolBody(op, body) {
  if (!Object.hasOwn(BODY, op)) return 'unknown';
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'not an object';
  const schema = BODY[op];
  for (const k of Object.keys(body)) {
    if (!Object.hasOwn(schema, k)) return `unknown field ${k.slice(0, 20)}`;
    if (!schema[k](body[k])) return `bad ${k}`;
  }
  for (const k of NEEDS[op]) if (!Object.hasOwn(body, k)) return `missing ${k}`;
  if (op === 'ad' && body.step === 'done' && !body.ticket) return 'missing ticket';
  if (op === 'press' && Object.hasOwn(body, 'w') && body.k !== 'hasten') return 'w is for hasten only';
  return null;
}

// --- the rewarded ad's proof ------------------------------------------------------------------------------------------
// The one place a real rewarded-ad network's proof would be checked (its server-side verification callback, signed by
// the network, naming the ticket as its custom data). In this build there is no ad network: the page shows a pretend ad,
// labelled as one, for adMs, and the proof is only the server's own ticket and the time gone by since it gave it.
export function adProof({ started, now, limits = INFLUENCE }) {
  if (!(started > 0)) return 'No ad was started (or it was ended already).';
  if (now - started < limits.adMs) return 'The ad has not finished yet.';
  if (now - started > limits.adMaxMs) return 'That ad was started too long ago; start another.';
  return null;
}
