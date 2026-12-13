// Emberwick Saga, the shared valley's server: the ledger of anonymous accounts (src/accounts.js says what an account is).
// It lives inside the valley's own Durable Object (src/valley.js), in its SQLite storage, so that there is one object to
// keep awake and to count, not two. It keeps exactly this, and nothing else:
//
//   accounts     id (random), generated name, the UTC day it was made, today's count of downloads
//   credentials  how an account is got back: kind 'code' (the keyed hash of its recovery code); ready for kind 'passkey'
//                (a credential id, its public key and its signature count) when passkeys come, with no change of tables
//   sessions     the keyed hash of each signed-in device's token, when it was made, when it runs out
//   follows      the people, families, villages and legends an account follows
//   actions      the powers it used: its own number for the press, which power, the moment of the world, the UTC day, and
//                the event ids that came of it (all but the number, the power and the place are the valley's, never the page's)
//   counts       how many times it used each power (kept whole when old actions are let go)
//   callers      for the Chronicle's "called by Grey Heron": an event id, the name, and whose it was (until deleted)
//
// The day's counts (asks, accounts made, wrong codes, presses) are the valley's (its `day`), and so are the per-address
// counts (keyed hashes of addresses, kept for the day: src/valley.js). Nothing here writes a log line about anybody.
import { ACCOUNT_LIMITS as L, makeCode, normalCode, makeName, makeId, makeToken, TOKEN_RE, keyed, sameHex, allowance, checkBody, SIGNED_IN } from './accounts.js';
import { utcDay } from './proto.js';

const answer = (status, body, headers = {}) => ({ status, body, headers });
const no = (status, why, headers = {}) => answer(status, { ok: false, why }, headers);
const HOUR = 3600000, DAY = 86400000;

export const LEDGER_TABLES = `
  CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, made_day INTEGER NOT NULL, export_day INTEGER NOT NULL DEFAULT 0, exports INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS credentials (id TEXT PRIMARY KEY, account TEXT NOT NULL, kind TEXT NOT NULL, secret TEXT NOT NULL, sign_count INTEGER NOT NULL DEFAULT 0, made_day INTEGER NOT NULL);
  CREATE UNIQUE INDEX IF NOT EXISTS credentials_secret ON credentials (kind, secret);
  CREATE INDEX IF NOT EXISTS credentials_account ON credentials (account);
  CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, account TEXT NOT NULL, made INTEGER NOT NULL, expires INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account);
  CREATE TABLE IF NOT EXISTS follows (account TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, day INTEGER NOT NULL, PRIMARY KEY (account, kind, ref));
  CREATE TABLE IF NOT EXISTS actions (id INTEGER PRIMARY KEY AUTOINCREMENT, account TEXT NOT NULL, n INTEGER NOT NULL, power TEXT NOT NULL, ms INTEGER NOT NULL, day INTEGER NOT NULL, outcome TEXT NOT NULL, UNIQUE (account, n));
  CREATE TABLE IF NOT EXISTS counts (account TEXT NOT NULL, power TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (account, power));
  CREATE TABLE IF NOT EXISTS callers (event INTEGER PRIMARY KEY, account TEXT, name TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS callers_account ON callers (account);`;

export class Ledger {
  // v: the valley (its sql, storage, env, day counts, per-address counts, and its world for presses)
  constructor(v) { this.v = v; this.sql = v.sql; this.sql.exec(LEDGER_TABLES); }
  limit(k) { const x = Number(this.v.env[`LIMIT_${k.toUpperCase()}`]); return Number.isFinite(x) && x > 0 ? x : L[k]; }
  get pepper() { const p = this.v.env.ACCOUNT_PEPPER; return typeof p === 'string' && p.length >= 32 ? p : null; }
  wrote(n) { this.v.wrote(n); }

  // --- the one door: the front Worker hands every account ask here (through the valley) -------------------------------
  // handle({ op, body, token, who, whoPrev }) -> { status, body, headers }. The front has checked the body's size and
  // shape and the token's shape; `who` is the keyed hash of the asker's address (today's), `whoPrev` yesterday's.
  async handle({ op, body, token, who, whoPrev }) {
    if (!this.pepper) return no(404, 'Accounts are not open yet.');
    const v = this.v, day = v.today(), now = Date.now();
    day.n++;
    if (v.resting) return no(503, 'The valley is resting until midnight (UTC), and accounts with it.', v.restingHeaders());
    if (v.acctResting) return no(503, 'Accounts are resting until midnight (UTC). The valley can still be watched.', { 'x-accounts-resting': String(v.midnight()) });
    const bad = checkBody(op, body); if (bad) return no(bad === 'unknown' ? 404 : 400, bad);
    if (op === 'press' && v.env.DEV !== '1') return no(404, 'unknown');          // (presses come later; the tests try them now)
    // this address's share of the accounts' day, checked before the day is charged
    const share = v.counter(who, 'acct');
    if ((share.n || 0) >= this.limit('acctPerIp')) return no(429, 'Too many asks from here today.', { 'retry-after': String(Math.ceil((v.midnight() - now) / 1000)), 'x-limited-until': String(v.midnight()) });
    const g = v.charge(who); if (g) return g;
    share.n = (share.n || 0) + 1; v.touch(who, 'acct'); day.acct++;
    if (op === 'start') return this.start(who, whoPrev);
    if (op === 'signin') return this.signin(who, whoPrev, body.code);
    if (!SIGNED_IN.includes(op)) return no(404, 'unknown');
    const s = await this.session(token);
    if (!s) return no(401, 'Not signed in (or the session ran out). Sign in again with your recovery code.');
    // (counted under a keyed hash of the account, so the per-place table never holds an account id)
    if (!v.limitHit(`acct:${(await keyed(this.pepper, 'calls', s.account)).slice(0, 32)}`, 'calls', this.limit('callsPerAccount'), 600000)) return no(429, 'Too many asks; wait a few minutes.', { 'retry-after': '600' });
    const out = await this[`op_${op}`](s, body, who, whoPrev);
    // A session a day old is replaced, but only once the ask has done what it was for (a refused ask leaves the device
    // signed in as it was), and never on signing out or deleting.
    if (out.status < 300 && !['delete', 'signout', 'signoutall'].includes(op) && this.dueRotate(s, now)) out.body.session = await this.rotate(s, now);
    return out;
  }

  // "Start": a new account, its name, its recovery code (shown once: only its keyed hash is kept) and a session.
  async start(who, whoPrev) {
    const v = this.v, day = v.today(), now = Date.now();
    if (day.made >= this.limit('createsPerDay')) return no(503, 'No new accounts today; try again after midnight (UTC). You can still watch.');
    if (!v.limitHit(who, 'creates', this.limit('createsPerIp'), DAY, whoPrev)) return no(429, 'Enough new accounts from here today.', { 'retry-after': '86400' });
    const id = makeId(), name = makeName(), code = makeCode(), token = makeToken();
    const codeHash = await keyed(this.pepper, 'code', code), tokenHash = await keyed(this.pepper, 'session', token);
    const expires = now + this.limit('sessionMs');
    v.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO accounts (id, name, made_day) VALUES (?, ?, ?)', id, name, utcDay(now));
      this.sql.exec('INSERT INTO credentials (id, account, kind, secret, made_day) VALUES (?, ?, ?, ?, ?)', makeId(), id, 'code', codeHash, utcDay(now));
      this.sql.exec('INSERT INTO sessions (hash, account, made, expires) VALUES (?, ?, ?, ?)', tokenHash, id, now, expires);
      day.made++;
    });
    this.wrote(6); v.flush(true);
    return answer(200, { ok: true, account: { id, name }, code, session: { token, expires } });
  }

  // A wrong code from an address: counted (its lock doubles), for the address's share and for the whole server; kept at
  // once, so that a restart does not forget it.
  failed(who, whoPrev, now) {
    const v = this.v, day = v.today();
    const l = v.counter(who, 'lock', whoPrev); l.fails = (l.fails || 0) + 1;
    const over = l.fails - this.limit('failsBeforeLock');
    if (over >= 0) l.until = now + Math.min(DAY, this.limit('lockMs') * 2 ** over);
    v.touch(who, 'lock');
    const f = v.counter(who, 'fails'); f.n = (f.n || 0) + 1; v.touch(who, 'fails');
    day.fails++; v.flush(true);
    return l.until > now ? { 'retry-after': String(Math.ceil((l.until - now) / 1000)) } : {};
  }
  // Whether this address may try a code now, or why not.
  // (Deleting, which needs a session as well, is not stopped by the whole server's rest: only by this address's own.)
  mayTry(who, whoPrev, now, signedIn = false) {
    const v = this.v, day = v.today();
    if (!signedIn && day.fails >= this.limit('failsPerDay')) return no(503, 'Signing in is resting until midnight (UTC). You can still watch.');
    const l = v.counter(who, 'lock', whoPrev);
    if (l.until && now < l.until) return no(429, 'Too many wrong codes from here; wait a while.', { 'retry-after': String(Math.ceil((l.until - now) / 1000)) });
    if ((v.counter(who, 'fails').n || 0) >= this.limit('failsPerIp')) return no(429, 'Too many wrong codes from here today.', { 'retry-after': String(Math.ceil((v.midnight() - now) / 1000)) });
    if (!v.limitHit(who, 'guesses', this.limit('guessesPerIp'), HOUR, whoPrev)) return no(429, 'Too many tries from here; wait an hour.', { 'retry-after': '3600' });
    return null;
  }
  // The account a code opens, or null (the keyed hash is made even for what cannot be a code, so a wrong shape takes as
  // long as a wrong code).
  async byCode(typed) {
    const code = normalCode(typed);
    const h = await keyed(this.pepper, 'code', code || `x${typed}`);
    const row = code ? this.sql.exec("SELECT account, secret FROM credentials WHERE kind = 'code' AND secret = ?", h).toArray()[0] : null;
    return row && sameHex(row.secret, h) ? row.account : null;
  }

  // Sign in with the recovery code: a new session on this device. Wrong codes are counted per address, with a lock that
  // doubles (kept in storage, and carried over the day's turn), and for the whole server.
  async signin(who, whoPrev, typed) {
    const now = Date.now();
    const refused = this.mayTry(who, whoPrev, now); if (refused) return refused;
    const account = await this.byCode(typed);
    if (!account) return no(401, 'That code does not open an account.', this.failed(who, whoPrev, now));
    const l = this.v.counter(who, 'lock', whoPrev); if (l.fails) { l.fails = 0; l.until = 0; this.v.touch(who, 'lock'); }
    const acct = this.sql.exec('SELECT id, name FROM accounts WHERE id = ?', account).toArray()[0];
    const token = await this.newSession(account, now);
    return answer(200, { ok: true, account: { id: acct.id, name: acct.name }, session: token });
  }
  async newSession(account, now) {
    const token = makeToken(), expires = now + this.limit('sessionMs');
    this.sql.exec('INSERT INTO sessions (hash, account, made, expires) VALUES (?, ?, ?, ?)', await keyed(this.pepper, 'session', token), account, now, expires);
    const extra = this.sql.exec('SELECT hash FROM sessions WHERE account = ? ORDER BY expires DESC LIMIT -1 OFFSET ?', account, this.limit('sessions')).toArray();
    for (const r of extra) this.sql.exec('DELETE FROM sessions WHERE hash = ?', r.hash);
    this.wrote(2 + extra.length);
    return { token, expires };
  }
  // The session a token names, or null. Nothing is changed here (but a session that has run out is let go).
  async session(token) {
    if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
    const now = Date.now(), h = await keyed(this.pepper, 'session', token);
    const row = this.sql.exec('SELECT hash, account, made, expires FROM sessions WHERE hash = ?', h).toArray()[0];
    if (!row || !sameHex(row.hash, h)) return null;
    if (row.expires <= now) { this.sql.exec('DELETE FROM sessions WHERE hash = ?', h); this.wrote(1); return null; }
    return { account: row.account, hash: h, made: row.made, expires: row.expires };
  }
  // One made more than a day ago is replaced: the new token goes back with the answer, and the old one keeps working for
  // two minutes more (a page that asked twice at once), then not at all.
  dueRotate(s, now) { return now - s.made >= this.limit('rotateMs') && s.expires > now + this.limit('graceMs'); }
  async rotate(s, now) {
    const fresh = await this.newSession(s.account, now);
    this.sql.exec('UPDATE sessions SET expires = ? WHERE hash = ?', now + this.limit('graceMs'), s.hash); this.wrote(1);
    return fresh;
  }

  // --- signed in ---------------------------------------------------------------------------------------------------------
  account(id) { return this.sql.exec('SELECT id, name, made_day, export_day, exports FROM accounts WHERE id = ?', id).toArray()[0]; }
  allowanceOf(a) {
    const per = allowance(utcDay(Date.now()) - a.made_day);
    const used = this.sql.exec('SELECT COUNT(*) AS n FROM actions WHERE account = ? AND day = ?', a.id, utcDay(Date.now())).one().n;
    return { perDay: per, usedToday: used, left: Math.max(0, per - used) };
  }
  counts(id) { return Object.fromEntries(this.sql.exec('SELECT power, n FROM counts WHERE account = ? ORDER BY power', id).toArray().map((r) => [r.power, r.n])); }
  follows(id) { return this.sql.exec('SELECT kind, ref, day FROM follows WHERE account = ? ORDER BY kind, ref', id).toArray(); }

  async op_me(s) {
    const a = this.account(s.account);
    return answer(200, { ok: true, account: { id: a.id, name: a.name, madeDay: a.made_day }, allowance: this.allowanceOf(a), follows: this.follows(a.id), counts: this.counts(a.id) });
  }
  // Follow (or let go of) one thing; or many at once (`follows`: a browser's own follows, taken along when it signs in),
  // as far as the cap allows.
  async op_follow(s, { kind, ref, on }) {
    if (on) {
      const n = this.sql.exec('SELECT COUNT(*) AS n FROM follows WHERE account = ?', s.account).one().n;
      const has = this.sql.exec('SELECT 1 FROM follows WHERE account = ? AND kind = ? AND ref = ?', s.account, kind, ref).toArray().length;
      if (!has && n >= this.limit('follows')) return no(409, `Following ${this.limit('follows')} already; let one go first.`);
      this.sql.exec('INSERT OR IGNORE INTO follows (account, kind, ref, day) VALUES (?, ?, ?, ?)', s.account, kind, ref, utcDay(Date.now()));
    } else this.sql.exec('DELETE FROM follows WHERE account = ? AND kind = ? AND ref = ?', s.account, kind, ref);
    this.wrote(1);
    return answer(200, { ok: true, follows: this.follows(s.account) });
  }
  async op_follows(s, { items }) {
    let n = this.sql.exec('SELECT COUNT(*) AS n FROM follows WHERE account = ?', s.account).one().n, took = 0, left = 0;
    const d = utcDay(Date.now());
    this.v.ctx.storage.transactionSync(() => {
      for (const [kind, ref] of items) {
        const has = this.sql.exec('SELECT 1 FROM follows WHERE account = ? AND kind = ? AND ref = ?', s.account, kind, ref).toArray().length;
        if (has) continue;
        if (n >= this.limit('follows')) { left++; continue; }
        this.sql.exec('INSERT INTO follows (account, kind, ref, day) VALUES (?, ?, ?, ?)', s.account, kind, ref, d); n++; took++;
      }
    });
    this.wrote(took);
    return answer(200, { ok: true, took, left, follows: this.follows(s.account) });
  }
  // A use of a power (DEV only in this build). The page says only which power, where, and its own number for the press;
  // the valley checks it against the account's allowance (accounts only), the address's share and the valley's day, then
  // applies it to its own world itself and records what came of it: the moment and the event ids are the valley's. A
  // number already used by the account is refused (UNIQUE (account, n)): a press cannot be replayed.
  async op_press(s, { power, x, z, n }, who) {
    const v = this.v, a = this.account(s.account), al = this.allowanceOf(a), day = v.today();
    if (this.sql.exec('SELECT 1 FROM actions WHERE account = ? AND n = ?', a.id, n).toArray().length) return no(409, 'That press was already made.');
    if (day.presses >= this.limit('pressesPerDay')) return no(429, 'The valley has had enough powers for today.');
    if ((v.counter(who, 'presses').n || 0) >= this.limit('pressesPerIp')) return no(429, 'Enough powers from here today.');
    if (al.left <= 0) return no(429, al.perDay ? `${al.perDay} a day for this account (more as it grows older).` : 'A new account has no powers in its first week.', { 'retry-after': '86400' });
    const done = await v.apply(power, x, z);
    if (!done.ok) return no(409, done.why);
    const outcome = done.events;
    v.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO actions (account, n, power, ms, day, outcome) VALUES (?, ?, ?, ?, ?, ?)', a.id, n, power, done.ms, day.d, JSON.stringify(outcome));
      this.sql.exec('INSERT INTO counts (account, power, n) VALUES (?, ?, 1) ON CONFLICT (account, power) DO UPDATE SET n = n + 1', a.id, power);
      for (const ev of outcome) this.sql.exec('INSERT OR IGNORE INTO callers (event, account, name) VALUES (?, ?, ?)', ev, a.id, a.name);
      this.sql.exec('DELETE FROM actions WHERE account = ? AND id NOT IN (SELECT id FROM actions WHERE account = ? ORDER BY id DESC LIMIT ?)', a.id, a.id, this.limit('actionsKept'));
      day.presses++;
    });
    const p = v.counter(who, 'presses'); p.n = (p.n || 0) + 1; v.touch(who, 'presses');
    this.wrote(3 + outcome.length);
    return answer(200, { ok: true, ms: done.ms, events: outcome, allowance: this.allowanceOf(a), counts: this.counts(a.id) });
  }
  // "Download my data": everything kept for the account, and what is kept in its place where that is a hash.
  async op_export(s) {
    const a = this.account(s.account), d = utcDay(Date.now());
    const n = a.export_day === d ? a.exports : 0;
    if (n >= this.limit('exportsPerDay')) return no(429, `${this.limit('exportsPerDay')} downloads a day; try tomorrow.`, { 'retry-after': '86400' });
    this.sql.exec('UPDATE accounts SET export_day = ?, exports = ? WHERE id = ?', d, n + 1, a.id); this.wrote(1);
    const data = {
      about: 'Everything the Emberwick shared valley keeps for this account. Nothing else is kept: no address, no browser, no email, no real name.',
      account: { id: a.id, name: a.name, madeDay: new Date(a.made_day * 86400000).toISOString().slice(0, 10), downloadsToday: n + 1 },
      credentials: this.sql.exec('SELECT kind, made_day FROM credentials WHERE account = ?', a.id).toArray().map((r) => ({ kind: r.kind, madeDay: new Date(r.made_day * 86400000).toISOString().slice(0, 10), kept: r.kind === 'code' ? 'a keyed hash (HMAC-SHA-256) of the recovery code; the code itself is not kept' : 'the passkey\'s public key and signature count' })),
      sessions: this.sql.exec('SELECT hash, made, expires FROM sessions WHERE account = ? ORDER BY made', a.id).toArray().map((r) => ({ made: new Date(r.made).toISOString(), expires: new Date(r.expires).toISOString(), thisDevice: r.hash === s.hash, kept: 'a keyed hash of the token; the token itself is only on the device' })),
      follows: this.follows(a.id).map((f) => ({ kind: f.kind, ref: f.ref, since: new Date(f.day * 86400000).toISOString().slice(0, 10) })),
      actions: this.sql.exec('SELECT n, power, ms, day, outcome FROM actions WHERE account = ? ORDER BY id', a.id).toArray().map((r) => ({ press: r.n, power: r.power, worldMs: r.ms, day: new Date(r.day * 86400000).toISOString().slice(0, 10), outcomeEvents: JSON.parse(r.outcome) })),
      counts: this.counts(a.id),
      allowance: this.allowanceOf(a),
      chronicle: this.sql.exec('SELECT event, name FROM callers WHERE account = ? ORDER BY event', a.id).toArray(),
    };
    return answer(200, { ok: true, data }, { 'content-disposition': 'attachment; filename="emberwick-account.json"' });
  }
  // "Delete my account", with the recovery code as well as the session: the account, its code's hash, its sessions,
  // follows, actions and counts are erased. The Chronicle's lines that named it say "someone". A wrong code here counts
  // as a wrong code at sign-in (the same lock, the same caps).
  async op_delete(s, { code }, who, whoPrev) {
    const now = Date.now();
    const refused = this.mayTry(who, whoPrev, now, true); if (refused) return refused;
    const account = await this.byCode(code);
    if (account !== s.account) return no(403, 'That is not this account\'s recovery code. Deleting needs it.', this.failed(who, whoPrev, now));
    const id = s.account, erased = {};
    this.v.ctx.storage.transactionSync(() => {
      const count = (t, col = 'account') => this.sql.exec(`SELECT COUNT(*) AS n FROM ${t} WHERE ${col} = ?`, id).one().n;
      for (const t of ['follows', 'actions', 'counts', 'sessions', 'credentials']) { erased[t] = count(t); this.sql.exec(`DELETE FROM ${t} WHERE account = ?`, id); }
      erased.chronicleLines = count('callers');
      this.sql.exec("UPDATE callers SET account = NULL, name = 'someone' WHERE account = ?", id);
      erased.accounts = count('accounts', 'id'); this.sql.exec('DELETE FROM accounts WHERE id = ?', id);
    });
    this.wrote(Object.values(erased).reduce((x, y) => x + y, 0));
    return answer(200, { ok: true, erased, chronicle: 'now says "someone"' });
  }
  async op_signout(s) { this.sql.exec('DELETE FROM sessions WHERE hash = ?', s.hash); this.wrote(1); return answer(200, { ok: true }); }
  // "Sign out everywhere": every session of the account is let go (a lost phone, a shared computer).
  async op_signoutall(s) {
    const n = this.sql.exec('SELECT COUNT(*) AS n FROM sessions WHERE account = ?', s.account).one().n;
    this.sql.exec('DELETE FROM sessions WHERE account = ?', s.account); this.wrote(n);
    return answer(200, { ok: true, sessions: n });
  }

  // --- the owner's --------------------------------------------------------------------------------------------------------
  owner(op, args = {}) {
    if (op === 'stats') {
      const one = (q) => this.sql.exec(q).one().n;
      const d = this.v.today();
      return { ok: true, accounts: one('SELECT COUNT(*) AS n FROM accounts'), sessions: one('SELECT COUNT(*) AS n FROM sessions'), follows: one('SELECT COUNT(*) AS n FROM follows'), actions: one('SELECT COUNT(*) AS n FROM actions'), today: { asks: d.acct, made: d.made, fails: d.fails, presses: d.presses }, open: !!this.pepper };
    }
    if (op === 'dump' && this.v.env.DEV === '1') {                     // (the tests: every table, to see what is kept)
      const out = {};
      for (const t of ['accounts', 'credentials', 'sessions', 'follows', 'actions', 'counts', 'callers', 'addr']) out[t] = this.sql.exec(`SELECT * FROM ${t}`).toArray();
      out.meta = this.sql.exec("SELECT * FROM meta WHERE k = 'day'").toArray();
      return { ok: true, tables: out };
    }
    if (op === 'age' && this.v.env.DEV === '1') {                      // (the tests: every account made `days` earlier)
      const days = args.days; if (!(Number.isInteger(days) && days >= 0 && days <= 400)) return { ok: false, why: 'days 0 to 400' };
      this.sql.exec('UPDATE accounts SET made_day = made_day - ?', days);
      return { ok: true };
    }
    return { ok: false, why: 'unknown' };
  }
}
