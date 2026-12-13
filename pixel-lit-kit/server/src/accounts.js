// Emberwick Saga, the shared valley's server: anonymous accounts, the plain parts (no Cloudflare bindings, so node tests
// can hold them to their word: test/accounts.mjs). The Durable Object that keeps them is src/ledger.js.
//
// An account is not a person: no email, no password, no real name. "Start" makes one: a random id, a generated name
// ("Grey Heron") and a recovery code shown once, which is the only way back to it on another device. The server keeps a
// keyed hash of the code (HMAC with a pepper that is a Cloudflare secret), never the code. A device holds a session
// token (random, kept in the page's storage, sent in a header, never a cookie); the server keeps its keyed hash, and
// the token is replaced as it is used and runs out if it is not.

export const ACCOUNT_LIMITS = {
  createsPerIp: 3,            // accounts made from one (hashed) address in a UTC day
  createsPerDay: 500,         // accounts made in a UTC day, the whole server
  guessesPerIp: 20,           // sign-in tries from one (hashed) address in an hour, right or wrong
  failsBeforeLock: 5,         // wrong codes from one (hashed) address before it is locked out ...
  lockMs: 60000,              // ... for this long, doubled with each further wrong code (up to a day)
  failsPerDay: 2000,          // wrong codes in a UTC day, the whole server, before sign-in rests until midnight
  callsPerAccount: 120,       // signed-in asks per account in ten minutes
  exportsPerDay: 10,          // "download my data" per account in a UTC day
  follows: 200,               // follows per account
  sessions: 5,                // devices signed in at once per account (the one that runs out soonest is let go)(the oldest is let go)
  sessionMs: 30 * 86400000,   // a session runs out this long after it was last renewed
  rotateMs: 86400000,         // a session used this long after it was made is replaced by a new one ...
  graceMs: 120000,            // ... and the old one still works this long (a page that asked twice at once)
  actionsKept: 1000,          // the newest actions kept per account (their counts are kept whole)
  ledgerRequests: 20000,        // Durable Object requests the accounts may spend in a UTC day (the valley has 60,000)
  pressesPerDay: 300,         // presses on the shared valley in a UTC day, everyone together
};

// --- the recovery code: four made-up words and four digits ---------------------------------------------------------
// A word is consonant-vowel-consonant-vowel-consonant from 16 consonants and 5 vowels: 16·5·16·5·16 = 102,400 words
// (16.6 bits each); four of them and four digits: 4 × 16.64 + 13.29 = 79.9 bits. Made from the platform's random bytes
// with rejection, so every word and digit is equally likely. Easy to say and to type, nothing to ship (no word list).
export const CONSONANTS = 'bdfghjklmnprstvz', VOWELS = 'aeiou';
export const CODE_BITS = 4 * Math.log2(16 * 5 * 16 * 5 * 16) + Math.log2(10000);
const WORD = `[${CONSONANTS}][${VOWELS}][${CONSONANTS}][${VOWELS}][${CONSONANTS}]`;
const CODE_RE = new RegExp(`^${WORD}-${WORD}-${WORD}-${WORD}-[0-9]{4}$`);

// a whole number below n, uniform (rejection sampling over bytes)
function below(n, rnd) {
  const lim = 256 - (256 % n);
  for (;;) { const b = rnd(); if (b < lim) return b % n; }
}
function byteSource() {
  let buf = new Uint8Array(0), i = 0;
  return () => { if (i >= buf.length) { buf = crypto.getRandomValues(new Uint8Array(64)); i = 0; } return buf[i++]; };
}
export function makeCode(rnd = byteSource()) {
  const word = () => [CONSONANTS, VOWELS, CONSONANTS, VOWELS, CONSONANTS].map((set) => set[below(set.length, rnd)]).join('');
  const digits = String(below(100, rnd) * 100 + below(100, rnd)).padStart(4, '0');
  return `${word()}-${word()}-${word()}-${word()}-${digits}`;
}
// What a person typed, made into the one way of writing it: lower case, words joined by "-" whatever was between them.
// null when it cannot be a code (then it is not even tried, and counts as a wrong guess).
export function normalCode(typed) {
  if (typeof typed !== 'string' || typed.length > 80) return null;
  const parts = typed.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const code = parts.join('-');
  return CODE_RE.test(code) ? code : null;
}

// --- generated names ------------------------------------------------------------------------------------------------
// What the Chronicle calls an account ("called by Grey Heron"). Never typed by anybody. Not unique: a name says who
// pressed, among a few, not who somebody is.
const SHADES = ['Grey', 'Brown', 'Red', 'Little', 'Pale', 'Dusky', 'Golden', 'Spotted', 'Barred', 'Crested', 'Hooded', 'Ringed',
  'Tawny', 'Black', 'White', 'Green', 'Blue', 'Rusty', 'Speckled', 'Long-tailed', 'Wood', 'Marsh', 'Rock', 'Hill'];
const BIRDS = ['Heron', 'Wren', 'Thrush', 'Lark', 'Finch', 'Owl', 'Kestrel', 'Plover', 'Swift', 'Martin', 'Dove', 'Crake',
  'Linnet', 'Pipit', 'Warbler', 'Curlew', 'Bunting', 'Shrike', 'Robin', 'Nuthatch', 'Starling', 'Rook', 'Jay', 'Goose',
  'Teal', 'Grebe', 'Snipe', 'Sparrow', 'Chat', 'Tit', 'Kite', 'Falcon'];
export function makeName(rnd = byteSource()) { return `${SHADES[below(SHADES.length, rnd)]} ${BIRDS[below(BIRDS.length, rnd)]}`; }
export const NAME_RE = /^[A-Z][a-z-]+ [A-Z][a-z]+$/;

// --- ids and tokens -------------------------------------------------------------------------------------------------
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const makeId = () => b64url(crypto.getRandomValues(new Uint8Array(16)));          // 22 characters, 128 bits
export const makeToken = () => b64url(crypto.getRandomValues(new Uint8Array(32)));       // 43 characters, 256 bits
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const ACCOUNT_RE = /^[A-Za-z0-9_-]{22}$/;

// A keyed hash (HMAC-SHA-256 with the pepper, a Cloudflare secret): what is kept in place of a code or a token. Without
// the pepper a stolen database cannot be used to try codes offline. `what` keeps the two kinds apart.
export async function keyed(pepper, what, value) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${what}:${value}`)));
  return [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// Equal hex strings, in time that does not depend on where they differ.
export function sameHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (crypto.subtle.timingSafeEqual) return crypto.subtle.timingSafeEqual(x, y);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}

// --- allowances -----------------------------------------------------------------------------------------------------
// Presses an account may make on the shared valley in a UTC day, on top of the valley's own cap for everyone: a new
// account one, one more for each week it has been kept, five at most. A crowd of new accounts made at once gains little.
export const allowance = (ageDays) => Math.min(5, 1 + Math.floor(Math.max(0, ageDays) / 7));

// --- what may be asked ----------------------------------------------------------------------------------------------
export const FOLLOW_KINDS = ['person', 'family', 'village', 'legend'];
export const REF_RE = /^[A-Za-z0-9_.:-]{1,40}$/;
const str = (re) => (v) => typeof v === 'string' && re.test(v);
const BODY = {
  start: {},
  signin: { code: (v) => typeof v === 'string' && v.length <= 80 },
  me: {},
  follow: { kind: (v) => FOLLOW_KINDS.includes(v), ref: str(REF_RE), on: (v) => typeof v === 'boolean' },
  export: {},
  delete: { confirm: (v) => v === 'delete' },
  signout: {},
  press: { power: str(/^[a-z]{2,12}$/), ms: (v) => Number.isInteger(v) && v >= 0 && v < 2 ** 52, outcome: (v) => Array.isArray(v) && v.length <= 8 && v.every((x) => Number.isInteger(x) && x >= 0 && x < 2 ** 40) },
};
const NEEDS = { signin: ['code'], follow: ['kind', 'ref', 'on'], delete: ['confirm'], press: ['power', 'ms', 'outcome'] };
export const ACCOUNT_OPS = Object.keys(BODY);
export const SIGNED_IN = ['me', 'follow', 'export', 'delete', 'signout', 'press'];

// checkBody(op, body) -> null when it is right, or why it is not. Known fields only, each of the right type.
export function checkBody(op, body) {
  if (!Object.hasOwn(BODY, op)) return 'unknown';
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'not an object';
  const schema = BODY[op];
  for (const k of Object.keys(body)) {
    if (!Object.hasOwn(schema, k)) return `unknown field ${k.slice(0, 20)}`;
    if (!schema[k](body[k])) return `bad ${k}`;
  }
  for (const k of NEEDS[op] || []) if (!Object.hasOwn(body, k)) return `missing ${k}`;
  return null;
}
