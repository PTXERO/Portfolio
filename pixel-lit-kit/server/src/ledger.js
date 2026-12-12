// Emberwick Saga, the shared valley's server: the ledger, one SQLite-backed Durable Object that keeps the anonymous
// accounts (src/accounts.js says what an account is). It keeps exactly this, and nothing else:
//
//   accounts     id (random), generated name, the UTC day it was made, today's count of downloads
//   credentials  how an account is got back: kind 'code' (the keyed hash of its recovery code); ready for kind 'passkey'
//                (a credential id, its public key and its signature count) when passkeys come, with no change of tables
//   sessions     the keyed hash of each signed-in device's token, when it was made, when it runs out
//   follows      the people, families, villages and legends an account follows
//   actions      the powers it used: which, the moment of the world, the UTC day, the event ids that came of it
//   counts       how many times it used each power (kept whole when old actions are let go)
//   callers      for the Chronicle's "called by Grey Heron": an event id, the name, and whose it was (until deleted)
//   meta         the day's counts for the whole server (requests, accounts made, wrong codes, presses)
//
// No address, no browser, no device: an address is hashed in memory with a salt made at random each UTC day, only to
// count, and is never written down. Nothing here writes a log line about anybody.
import { DurableObject } from 'cloudflare:workers';
import { ACCOUNT_LIMITS as L, makeCode, normalCode, makeName, makeId, makeToken, TOKEN_RE, keyed, sameHex, allowance, checkBody, SIGNED_IN, FOLLOW_KINDS } from './accounts.js';
import { windowCounter, utcDay } from './proto.js';

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const answer = (status, body, headers = {}) => ({ status, body, headers });
const no = (status, why, headers = {}) => answer(status, { ok: false, why }, headers);

export class Ledger extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = this.sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, made_day INTEGER NOT NULL, export_day INTEGER NOT NULL DEFAULT 0, exports INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS credentials (id TEXT PRIMARY KEY, account TEXT NOT NULL, kind TEXT NOT NULL, secret TEXT NOT NULL, sign_count INTEGER NOT NULL DEFAULT 0, made_day INTEGER NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS credentials_secret ON credentials (kind, secret);
      CREATE INDEX IF NOT EXISTS credentials_account ON credentials (account);
      CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, account TEXT NOT NULL, made INTEGER NOT NULL, expires INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account);
      CREATE TABLE IF NOT EXISTS follows (account TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, day INTEGER NOT NULL, PRIMARY KEY (account, kind, ref));
      CREATE TABLE IF NOT EXISTS actions (n INTEGER PRIMARY KEY AUTOINCREMENT, account TEXT NOT NULL, power TEXT NOT NULL, ms INTEGER NOT NULL, day INTEGER NOT NULL, outcome TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS actions_account ON actions (account, n);
      CREATE TABLE IF NOT EXISTS counts (account TEXT NOT NULL, power TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (account, power));
      CREATE TABLE IF NOT EXISTS callers (event INTEGER PRIMARY KEY, account TEXT, name TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS callers_account ON callers (account);`);
    this.salt = null;
    this.creates = windowCounter(86400000); this.guesses = windowCounter(3600000); this.calls = windowCounter(600000);
    this.locks = new Map();                 // hashed address -> { fails, until } (memory only)
    const d = this.meta('day'); this.day = d && d.d === utcDay(Date.now()) ? d : { d: utcDay(Date.now()), n: 0, made: 0, fails: 0, presses: 0 };
  }

  // --- settings and the day's counts -----------------------------------------------------------------------------------
  limit(k) { const v = Number(this.env[`LIMIT_${k.toUpperCase()}`]); return Number.isFinite(v) && v > 0 ? v : L[k]; }
  meta(k) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
  setMeta(k, v) { this.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', k, JSON.stringify(v)); }
  today() { const d = utcDay(Date.now()); if (d !== this.day.d) this.day = { d, n: 0, made: 0, fails: 0, presses: 0 }; return this.day; }
  keepDay() { this.setMeta('day', this.day); }
  get pepper() { const p = this.env.ACCOUNT_PEPPER; return typeof p === 'string' && p.length >= 32 ? p : null; }
  async hashIp(ip) {
    const d = utcDay(Date.now());
    if (!this.salt || this.salt.d !== d) this.salt = { d, s: crypto.getRandomValues(new Uint8Array(32)) };
    const data = new Uint8Array([...this.salt.s, ...new TextEncoder().encode(String(ip || '-').slice(0, 64))]);
    return hex(await crypto.subtle.digest('SHA-256', data)).slice(0, 24);
  }

  // --- the one door: the front Worker hands every account ask here ------------------------------------------------------
  // handle({ op, body, token, ip }) -> { status, body, headers }. The body has been size-checked by the front.
  async handle({ op, body, token, ip }) {
    if (!this.pepper) return no(404, 'Accounts are not open yet.');
    const day = this.today(); day.n++;
    if (day.n > this.limit('ledgerRequests')) return no(503, 'Accounts are resting until midnight (UTC). The valley can still be watched.', { 'x-resting': '1' });
    const bad = checkBody(op, body); if (bad) return no(bad === 'unknown' ? 404 : 400, bad);
    if (op === 'press' && this.env.DEV !== '1') return no(404, 'unknown');          // (presses come from the valley, later; the tests try them now)
    const who = await this.hashIp(ip);
    if (op === 'start') return this.start(who);
    if (op === 'signin') return this.signin(who, body.code);
    if (!SIGNED_IN.includes(op)) return no(404, 'unknown');
    const s = await this.session(token);
    if (!s) return no(401, 'Not signed in (or the session ran out). Sign in again with your recovery code.');
    if (!this.calls.hit(s.account, Date.now(), this.limit('callsPerAccount'))) return no(429, 'Too many asks; wait a few minutes.', { 'retry-after': '600' });
    const out = await this[`op_${op}`](s, body);
    if (s.renewed && out.status < 300 && op !== 'delete' && op !== 'signout') out.body.session = s.renewed;
    return out;
  }

  // "Start": a new account, its name, its recovery code (shown once: only its keyed hash is kept) and a session.
  async start(who) {
    const day = this.today(), now = Date.now();
    if (day.made >= this.limit('createsPerDay')) return no(503, 'No new accounts today; try again after midnight (UTC). You can still watch.');
    if (!this.creates.hit(who, now, this.limit('createsPerIp'))) return no(429, 'Enough new accounts from here today.', { 'retry-after': '86400' });
    const id = makeId(), name = makeName(), code = makeCode(), token = makeToken();
    const codeHash = await keyed(this.pepper, 'code', code), tokenHash = await keyed(this.pepper, 'session', token);
    const expires = now + this.limit('sessionMs');
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO accounts (id, name, made_day) VALUES (?, ?, ?)', id, name, utcDay(now));
      this.sql.exec('INSERT INTO credentials (id, account, kind, secret, made_day) VALUES (?, ?, ?, ?, ?)', makeId(), id, 'code', codeHash, utcDay(now));
      this.sql.exec('INSERT INTO sessions (hash, account, made, expires) VALUES (?, ?, ?, ?)', tokenHash, id, now, expires);
      day.made++; this.keepDay();
    });
    return answer(200, { ok: true, account: { id, name }, code, session: { token, expires } });
  }

  // Sign in with the recovery code: a new session on this device. Wrong codes are counted per (hashed) address, with a
  // lock that doubles, and for the whole server.
  async signin(who, typed) {
    const now = Date.now(), day = this.today();
    if (day.fails >= this.limit('failsPerDay')) return no(503, 'Signing in is resting until midnight (UTC). You can still watch.');
    const lock = this.locks.get(who);
    if (lock && now < lock.until) return no(429, 'Too many wrong codes from here; wait a while.', { 'retry-after': String(Math.ceil((lock.until - now) / 1000)) });
    if (!this.guesses.hit(who, now, this.limit('guessesPerIp'))) return no(429, 'Too many tries from here; wait an hour.', { 'retry-after': '3600' });
    const code = normalCode(typed);
    // (the keyed hash is made even for what cannot be a code, so a wrong shape takes as long as a wrong code)
    const h = await keyed(this.pepper, 'code', code || `x${typed}`);
    const row = code ? this.sql.exec("SELECT account, secret FROM credentials WHERE kind = 'code' AND secret = ?", h).toArray()[0] : null;
    if (!row || !sameHex(row.secret, h)) {
      const l = this.locks.get(who) || { fails: 0, until: 0 }; l.fails++;
      const over = l.fails - this.limit('failsBeforeLock');
      if (over >= 0) l.until = now + Math.min(86400000, this.limit('lockMs') * 2 ** over);
      this.locks.set(who, l); day.fails++; this.keepDay();
      return no(401, 'That code does not open an account.', l.until > now ? { 'retry-after': String(Math.ceil((l.until - now) / 1000)) } : {});
    }
    this.locks.delete(who);
    const acct = this.sql.exec('SELECT id, name FROM accounts WHERE id = ?', row.account).toArray()[0];
    const token = await this.newSession(row.account, now);
    return answer(200, { ok: true, account: { id: acct.id, name: acct.name }, session: token });
  }
  async newSession(account, now) {
    const token = makeToken(), expires = now + this.limit('sessionMs');
    this.sql.exec('INSERT INTO sessions (hash, account, made, expires) VALUES (?, ?, ?, ?)', await keyed(this.pepper, 'session', token), account, now, expires);
    const extra = this.sql.exec('SELECT hash FROM sessions WHERE account = ? ORDER BY expires DESC LIMIT -1 OFFSET ?', account, this.limit('sessions')).toArray();
    for (const r of extra) this.sql.exec('DELETE FROM sessions WHERE hash = ?', r.hash);
    return { token, expires };
  }
  // The session a token names, or null. One made more than a day ago is replaced: the new token goes back with the
  // answer, and the old one keeps working for two minutes more (a page that asked twice at once), then not at all.
  async session(token) {
    if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
    const now = Date.now(), h = await keyed(this.pepper, 'session', token);
    const row = this.sql.exec('SELECT hash, account, made, expires FROM sessions WHERE hash = ?', h).toArray()[0];
    if (!row || !sameHex(row.hash, h)) return null;
    if (row.expires <= now) { this.sql.exec('DELETE FROM sessions WHERE hash = ?', h); return null; }
    const s = { account: row.account, hash: h, renewed: null };
    if (now - row.made >= this.limit('rotateMs') && row.expires > now + this.limit('graceMs')) {
      s.renewed = await this.newSession(row.account, now);
      this.sql.exec('UPDATE sessions SET expires = ? WHERE hash = ?', now + this.limit('graceMs'), h);
    }
    return s;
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
  async op_follow(s, { kind, ref, on }) {
    if (on) {
      const n = this.sql.exec('SELECT COUNT(*) AS n FROM follows WHERE account = ?', s.account).one().n;
      const has = this.sql.exec('SELECT 1 FROM follows WHERE account = ? AND kind = ? AND ref = ?', s.account, kind, ref).toArray().length;
      if (!has && n >= this.limit('follows')) return no(409, `Following ${this.limit('follows')} already; let one go first.`);
      this.sql.exec('INSERT OR IGNORE INTO follows (account, kind, ref, day) VALUES (?, ?, ?, ?)', s.account, kind, ref, utcDay(Date.now()));
    } else this.sql.exec('DELETE FROM follows WHERE account = ? AND kind = ? AND ref = ?', s.account, kind, ref);
    return answer(200, { ok: true, follows: this.follows(s.account) });
  }
  // A use of a power, as the valley will record it when presses open: within the account's allowance and the valley's cap
  // for the day; the action, its count, and the Chronicle's caller lines for the events that came of it.
  async op_press(s, { power, ms, outcome }) {
    const a = this.account(s.account), al = this.allowanceOf(a), day = this.today();
    if (day.presses >= this.limit('pressesPerDay')) return no(429, 'The valley has had enough powers for today.');
    if (al.left <= 0) return no(429, `${al.perDay} a day for this account (more as it grows older).`, { 'retry-after': '86400' });
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO actions (account, power, ms, day, outcome) VALUES (?, ?, ?, ?, ?)', a.id, power, ms, day.d, JSON.stringify(outcome));
      this.sql.exec('INSERT INTO counts (account, power, n) VALUES (?, ?, 1) ON CONFLICT (account, power) DO UPDATE SET n = n + 1', a.id, power);
      for (const ev of outcome) this.sql.exec('INSERT OR REPLACE INTO callers (event, account, name) VALUES (?, ?, ?)', ev, a.id, a.name);
      this.sql.exec('DELETE FROM actions WHERE account = ? AND n NOT IN (SELECT n FROM actions WHERE account = ? ORDER BY n DESC LIMIT ?)', a.id, a.id, this.limit('actionsKept'));
      day.presses++; this.keepDay();
    });
    return answer(200, { ok: true, allowance: this.allowanceOf(a), counts: this.counts(a.id) });
  }
  // "Download my data": everything kept for the account, and what is kept in its place where that is a hash.
  async op_export(s) {
    const a = this.account(s.account), d = utcDay(Date.now());
    const n = a.export_day === d ? a.exports : 0;
    if (n >= this.limit('exportsPerDay')) return no(429, `${this.limit('exportsPerDay')} downloads a day; try tomorrow.`, { 'retry-after': '86400' });
    this.sql.exec('UPDATE accounts SET export_day = ?, exports = ? WHERE id = ?', d, n + 1, a.id);
    const data = {
      about: 'Everything the Emberwick shared valley keeps for this account. Nothing else is kept: no address, no browser, no email, no real name.',
      account: { id: a.id, name: a.name, madeDay: new Date(a.made_day * 86400000).toISOString().slice(0, 10), downloadsToday: n + 1 },
      credentials: this.sql.exec('SELECT kind, made_day FROM credentials WHERE account = ?', a.id).toArray().map((r) => ({ kind: r.kind, madeDay: new Date(r.made_day * 86400000).toISOString().slice(0, 10), kept: r.kind === 'code' ? 'a keyed hash (HMAC-SHA-256) of the recovery code; the code itself is not kept' : 'the passkey\'s public key and signature count' })),
      sessions: this.sql.exec('SELECT hash, made, expires FROM sessions WHERE account = ? ORDER BY made', a.id).toArray().map((r) => ({ made: new Date(r.made).toISOString(), expires: new Date(r.expires).toISOString(), thisDevice: r.hash === s.hash, kept: 'a keyed hash of the token; the token itself is only on the device' })),
      follows: this.follows(a.id).map((f) => ({ kind: f.kind, ref: f.ref, since: new Date(f.day * 86400000).toISOString().slice(0, 10) })),
      actions: this.sql.exec('SELECT power, ms, day, outcome FROM actions WHERE account = ? ORDER BY n', a.id).toArray().map((r) => ({ power: r.power, worldMs: r.ms, day: new Date(r.day * 86400000).toISOString().slice(0, 10), outcomeEvents: JSON.parse(r.outcome) })),
      counts: this.counts(a.id),
      allowance: this.allowanceOf(a),
      chronicle: this.sql.exec('SELECT event, name FROM callers WHERE account = ? ORDER BY event', a.id).toArray(),
    };
    return answer(200, { ok: true, data }, { 'content-disposition': 'attachment; filename="emberwick-account.json"' });
  }
  // "Delete my account": the account, its code's hash, its sessions, follows, actions and counts are erased. The
  // Chronicle's lines that named it say "someone" (or keep the generated name, if the owner set KEEP_NAMES=1).
  async op_delete(s) {
    const id = s.account, keep = this.env.KEEP_NAMES === '1';
    const erased = {};
    this.ctx.storage.transactionSync(() => {
      const count = (t, col = 'account') => this.sql.exec(`SELECT COUNT(*) AS n FROM ${t} WHERE ${col} = ?`, id).one().n;
      for (const t of ['follows', 'actions', 'counts', 'sessions', 'credentials']) { erased[t] = count(t); this.sql.exec(`DELETE FROM ${t} WHERE account = ?`, id); }
      erased.chronicleLines = count('callers');
      if (keep) this.sql.exec('UPDATE callers SET account = NULL WHERE account = ?', id);
      else this.sql.exec("UPDATE callers SET account = NULL, name = 'someone' WHERE account = ?", id);
      erased.accounts = count('accounts', 'id'); this.sql.exec('DELETE FROM accounts WHERE id = ?', id);
    });
    return answer(200, { ok: true, erased, chronicle: keep ? 'kept the generated name' : 'now says "someone"' });
  }
  async op_signout(s) { this.sql.exec('DELETE FROM sessions WHERE hash = ?', s.hash); return answer(200, { ok: true }); }

  // --- the owner's --------------------------------------------------------------------------------------------------------
  async owner(op) {
    if (op === 'stats') {
      const one = (q) => this.sql.exec(q).one().n;
      return { ok: true, accounts: one('SELECT COUNT(*) AS n FROM accounts'), sessions: one('SELECT COUNT(*) AS n FROM sessions'), follows: one('SELECT COUNT(*) AS n FROM follows'), actions: one('SELECT COUNT(*) AS n FROM actions'), today: this.today(), open: !!this.pepper };
    }
    if (op === 'dump' && this.env.DEV === '1') {                     // (the tests: every table, to see what is kept)
      const out = {};
      for (const t of ['accounts', 'credentials', 'sessions', 'follows', 'actions', 'counts', 'callers', 'meta']) out[t] = this.sql.exec(`SELECT * FROM ${t}`).toArray();
      return { ok: true, tables: out };
    }
    return { ok: false, why: 'unknown' };
  }
}
export { FOLLOW_KINDS };
