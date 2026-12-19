// Emberwick Saga, the shared valley's server: one valley, one Durable Object. It lives the Saga's own simulation (the
// very modules the page runs, demo/saga/sim.js and what it imports, bundled as they are: no copy, no fork), keeps one
// snapshot of the world and a stream of what happened to it in its own SQLite storage, and tells every watcher, over a
// hibernating WebSocket, where the world has got to.
//
// Time: the world is born from a fresh seed and first lived ahead (`growing`) to its lead, a few game years, in slices
// of a few seconds an alarm. Then it is `live`: its moment is the anchor's moment plus the time gone by since, times the
// pace (twelve: a game day is two hours). An alarm every ten seconds lives it up to that moment and tells the watchers;
// a server that was stopped or fell behind catches up a slice at a time. At each turn of the hour the world's tally
// (demo/saga/tally.js) goes into the stream, and, once five minutes have gone by since the last, the world is kept: the
// snapshot (its save text, gzipped, in parts) is replaced, in one transaction, with its full hash in the stream beside
// it. Brought back after a stop, the snapshot is opened and its hash checked against the one kept with it; then it is
// lived on from there, and comes out the same world (test/restore.mjs).
//
// Build 55, the restart: a valley begun now is of the second land (createSim gen 2: rivers, lakes, bridges, the known
// world) and keeps the real clock (CLOCK "et", demo/saga/realclock.js): its hour and day are New York's, one to one,
// and every Sunday at 7 pm there (or sooner, by the sand watchers add: src/pools.js sand) it lives one valley year in a
// moment, the Turning, lived in slices like its growing so that no alarm holds the object for long, and comes back on the
// same date and hour a year older. A valley begun before build 55 keeps its pace (twelve) and its first land until the
// owner begins a new age (owner op `newage`): the valley as it stands is archived read-only first (its last snapshot and
// its stream, in the ages tables), and stays openable by anyone (GET /v/shared/ages, /v/shared/age?e=<epoch>).
//
// What it keeps: the world, its snapshot, the stream (the tallies and hashes of the hours, and later the presses), its
// own counts for the day, the anonymous accounts (src/ledger.js: they live in this same object, so that there is only one
// object to wake, to keep in memory and to count), and per-address counts for the day. It keeps no address: the front
// (src/worker.js) hands it only a keyed hash of the address's prefix (HMAC with a key of the day derived from a Cloudflare
// secret), and those rows are deleted the day after. The anonymous id a page sends is held in memory while its connection
// is open, and nowhere else.
//
// Budgets: every request, alarm and WebSocket message is counted for the day, and so are an estimate of the time the
// object is busy (Cloudflare's duration) and of the rows it writes. A request is first held to its own address's limits
// and share of the day, and only then charged to the day: one address cannot make the valley rest for everyone. Over any
// of the day's caps the valley rests (fails closed) until 00:00 UTC, and says so with an `x-resting` header the front
// remembers on every path.
import { DurableObject } from 'cloudflare:workers';
import { createSim } from '../../demo/saga/sim.js?b=69';
import { MS } from '../../demo/saga/clock.js?b=69';
import { tally, nextHour } from '../../demo/saga/tally.js?b=69';
import { hashText } from '../../demo/saga/stats.js?b=69';
import { calendarOf, YEAR } from '../../demo/saga/clock.js?b=69';
import * as RC from '../../demo/saga/realclock.js?b=69';
import { ties } from '../../demo/saga/ties.js?b=69';
import { parse, LIMITS, utcDay, hit } from './proto.js';
import { Ledger } from './ledger.js';
import { Pools } from './pools.js';

const DAYMS = 24 * MS;
const PART = 512 * 1024;                     // a snapshot is kept and sent in parts of at most this many bytes
const KEEP_STREAM = 2000;                    // rows of the stream kept (a week of hours and more)
const CARRY = ['creates', 'lock', 'guesses', 'pools'];   // per-address counts that run over the day's turn (from yesterday's hash)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const gzip = async (text) => new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const gunzip = async (bytes) => new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
const WORDS = { lightning: 'lightning', rain: 'rain', star: 'falling stars', bounty: 'bounty', wolves: 'wolves', stranger: 'new households', calm: 'calming of storms', warn: 'warnings', heal: 'help for the sick', hasten: 'hastening', blessing: 'blessings' };
const BUSY_WINDOW = 360;                                             // (build 64: the alarms whose busy time is kept, an hour's)
const yield0 = () => new Promise((r) => setTimeout(r, 0));          // (lets the clock move on: in workerd time stands still between I/O)
const HOUR = 3600000;
const EPHEMERAL = new Set(['status', 'join', 'age', 'ties']);

// (hotfix 55) Cloudflare's Free plan allows 100,000 rows written a day, account-wide (index rows count too), and past it
// every write throws "Exceeded allowed rows written in Durable Objects free tier." until 00:00 UTC. Every SQL statement
// this object runs goes through counted() below: a write is counted by its cursor's own rowsWritten (what Cloudflare
// bills, indexes included), and a write that meets the quota error, or any write while writes are paused, throws a
// Resting error instead, which every write path catches: the valley goes on living in memory, and only what must be
// durable (an Influence spend, an account made, sand) is refused with 503 { why: 'resting' }.
const QUOTA = /Exceeded allowed rows written/i;
const WRITES = /^\s*(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER)\b/i;
export class Resting extends Error { constructor(until) { super('writes paused until ' + new Date(until).toISOString()); this.name = 'Resting'; this.resting = true; this.until = until; } }
const tableOf = (q) => { const m = /\b(?:INTO|FROM|UPDATE|TABLE(?: IF NOT EXISTS)?|INDEX(?: IF NOT EXISTS)?)\s+(\w+)/i.exec(q); return `${q.trim().split(/\s/)[0].toUpperCase()} ${m ? m[1] : '?'}`; };

export class Valley extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.raw = ctx.storage.sql; this.sql = this.counted(this.raw);
    this.paused = null; this.rowsBy = {}; this.fakeQuota = false;
    // (a table is made only when it is missing: a statement that makes nothing is not asked of storage at all, so an object
    // woken while the day's writes are spent still starts)
    this.made = new Set(this.raw.exec("SELECT name FROM sqlite_master WHERE type = 'table'").toArray().map((r) => r.name));
    const table = (name, q) => { if (!this.made.has(name)) this.safe(() => this.sql.exec(q)); };
    table('meta', 'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    table('snap', 'CREATE TABLE IF NOT EXISTS snap (part INTEGER PRIMARY KEY, data BLOB NOT NULL)');
    table('stream', 'CREATE TABLE IF NOT EXISTS stream (ms INTEGER NOT NULL, kind TEXT NOT NULL, epoch INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (epoch, ms, kind))');
    table('addr', 'CREATE TABLE IF NOT EXISTS addr (who TEXT NOT NULL, k TEXT NOT NULL, d INTEGER NOT NULL, v TEXT NOT NULL, PRIMARY KEY (who, k))');
    // (build 55) the ages before, read-only: each one's last snapshot in parts and its stream; and the sand added since the
    // last Turning, per pool (a pool's keyed id, as in src/pools.js, and its grains: to count how many added sand, never who)
    table('ages', 'CREATE TABLE IF NOT EXISTS ages (epoch INTEGER NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (epoch, part))');
    table('agestream', 'CREATE TABLE IF NOT EXISTS agestream (epoch INTEGER NOT NULL, ms INTEGER NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (epoch, ms, kind))');
    // (hotfix 55) an age's stream is kept as a few gzipped parts (its rows as JSON), not row by row
    table('agez', 'CREATE TABLE IF NOT EXISTS agez (epoch INTEGER NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (epoch, part))');
    table('sand', 'CREATE TABLE IF NOT EXISTS sand (pool TEXT PRIMARY KEY, g INTEGER NOT NULL)');
    this.ledger = new Ledger(this);
    this.pools = new Pools(this, this.ledger); this.ledger.pools = this.pools;
    this.skew = 0;                          // (DEV only: the tests move the pools' clock, owner op `skew`)
    // (DEV only: the tests set the real clock's "now": CLOCK_AT, a moment the server's start stands for, and owner op `clock`)
    this.cskew = env.DEV === '1' && Number(env.CLOCK_AT) > 0 ? Number(env.CLOCK_AT) - Date.now() : 0;
    this.keeps = 0;
    this.sim = null; this.v = null; this.snapMeta = null; this.snapParts = null; this.busy = false; this.restored = null;
    this.addr = new Map(); this.dirty = new Set(); this.flushedAt = 0;      // per-address counts: read through, written behind
    this.cost = [];                         // the last alarms: how long each took and how much world it lived (for the status)
    this.lastTally = null;
    this.day = this.freshDay(this.made.has('meta') ? this.meta('day') : null);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));     // (a page's keep-alive: answered without waking, and not charged)
    ctx.blockConcurrencyWhile(async () => { try { if (!(await ctx.storage.getAlarm())) await this.alarmIn(1000); } catch (e) { console.log(`no alarm set: ${e && e.message}`); } });
  }

  // --- writing: counted, and paused when the day's rows are spent (hotfix 55) -----------------------------------------------
  counted(raw) {
    const self = this;
    const run = (q, a) => {
      const w = WRITES.test(q);
      if (w && self.paused && !self.probing) throw new Resting(self.paused.until);
      let c, rows;
      try {
        if (w && self.fakeQuota) throw new Error('Exceeded allowed rows written in Durable Objects free tier.');      // (DEV: the tests' quota)
        c = raw.exec(q, ...a); if (!w) return c;
        rows = c.toArray();
      } catch (e) { if (QUOTA.test(String(e && e.message))) { self.pause('quota'); throw new Resting(self.paused.until); } throw e; }
      self.count(tableOf(q), c.rowsWritten || 0);
      return { toArray: () => rows, one: () => { if (rows.length !== 1) throw new Error('expected one row'); return rows[0]; }, [Symbol.iterator]: () => rows[Symbol.iterator](), rowsWritten: c.rowsWritten, rowsRead: c.rowsRead, columnNames: c.columnNames };
    };
    return { exec: (q, ...a) => run(q, a), get databaseSize() { return raw.databaseSize; } };
  }
  // Writes paused: on the quota's error (until 00:00 UTC, tried again every hour in between, by one small write), or by the
  // valley's own count of the day's rows (dayRows, a little under the plan's 100,000: until 00:00 UTC).
  pause(why) {
    if (this.paused) return;
    const now = Date.now(), mid = this.midnight();
    this.paused = { why, since: now, until: mid, probe: why === 'quota' ? Math.min(mid + 60000, now + HOUR) : mid + 60000, tries: 0 };
    console.log(`writes paused (${why}) until ${new Date(mid).toISOString()}: the valley lives on in memory`);
  }
  // May the valley write now? Paused: once the time to try again has come, one small write is tried (a probe); if it goes
  // through, writing resumes (and the next alarm keeps the world as it stands in memory).
  writesOk() {
    const now = Date.now();
    if (!this.paused) { if (this.today().rows >= this.limit('dayRows')) this.pause('budget'); return !this.paused; }
    if (now < this.paused.probe) return false;
    this.probing = true;
    try {
      this.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', 'probe', JSON.stringify(now));
      console.log(`writes resume (paused ${Math.round((now - this.paused.since) / 60000)} min, ${this.paused.why})`);
      this.paused = null; this.resumed = now;
      return true;
    } catch (e) {
      if (!e.resting) throw e;
      this.paused.tries++; this.paused.until = Math.max(this.paused.until, this.midnight()); this.paused.probe = Math.min(this.midnight() + 60000, now + HOUR);
      return false;
    } finally { this.probing = false; }
  }
  // A write that may be put off: false if writes are paused (or the quota is met now). Never throws for the quota.
  safe(fn) { if (this.paused && !this.writesOk()) return false; try { fn(); return true; } catch (e) { if (e && e.resting) return false; throw e; } }
  // A transaction (all or nothing), through the quota's error too (a commit that meets it is a Resting error).
  tx(fn) {
    if (this.paused) throw new Resting(this.paused.until);
    try { return this.ctx.storage.transactionSync(fn); } catch (e) { if (!e.resting && QUOTA.test(String(e && e.message))) { this.pause('quota'); throw new Resting(this.paused.until); } throw e; }
  }
  // Over the soft budget (DAY_SOFT_ROWS, 70,000): what can wait (the tallies, a snapshot that is not owed) waits for 00:00 UTC.
  get frugal() { return this.today().rows >= this.conf('DAY_SOFT_ROWS', 70000); }
  // The answer to an ask that must be kept while writes are paused (no x-resting: the front must not close every path).
  restingAnswer() {
    const until = this.paused ? Math.max(this.paused.until, this.midnight()) : this.midnight();
    return { status: 503, body: { ok: false, why: 'resting', resting: 'writes', until, say: `The valley's record book is full for today; it keeps living and writes again at ${new Date(until).toISOString().slice(11, 16)} UTC.` }, headers: { 'retry-after': String(Math.max(60, Math.ceil((until - Date.now()) / 1000))) } };
  }
  // The alarm set, counted as a row written; one that cannot be set (the quota) is set again by the next ask.
  async alarmIn(ms) {
    try { if (this.fakeQuota === 'all') throw new Error('Exceeded allowed rows written in Durable Objects free tier.'); await this.ctx.storage.setAlarm(Date.now() + ms); this.count('setAlarm', 1); this.alarmLost = false; }
    catch (e) { this.alarmLost = true; if (QUOTA.test(String(e && e.message))) this.pause('quota'); else throw e; }
  }
  // (a lost alarm, set again by whoever comes; the world is lived up to now first, as an alarm would)
  async heal() {
    if (!this.alarmLost || this.busy) return;
    await this.alarmIn(500);
    if (!this.alarmLost || !this.sim || Date.now() - (this.healedAt || 0) < 5000) return;
    this.healedAt = Date.now(); this.busy = true;      // (still no alarm: whoever asks has the world lived up to now, as an alarm would)
    try { if (this.v.state !== 'paused') await this.live(this.conf('SLICE_MS', 5000)); this.broadcast(this.tick()); } finally { this.busy = false; }
  }
  count(k, n) { if (!n) return; const key = `${this.v ? this.v.state : '-'} ${k}`; this.rowsBy[key] = (this.rowsBy[key] || 0) + n; if (this.day) this.today().rows += n; }

  // --- settings --------------------------------------------------------------------------------------------------------
  get pace() { return this.v ? this.v.pace : 12; }
  // (build 55) the real clock: the server's own clock, never a page's (the tests may move it, with DEV only)
  now() { return Date.now() + (this.env.DEV === '1' ? this.cskew : 0); }
  get real() { return !!this.v && this.v.clock === 'et'; }
  conf(k, d) { const v = Number(this.env[k]); return Number.isFinite(v) && v > 0 ? v : d; }
  limit(k) { return this.conf(`LIMIT_${k.toUpperCase()}`, LIMITS[k]); }
  meta(k) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
  setMeta(k, v) { this.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', k, JSON.stringify(v)); }
  keepMeta(k, v) { return this.safe(() => this.setMeta(k, v)); }      // (one that can wait: the next snapshot writes the valley's meta again)

  // --- the day's counts -------------------------------------------------------------------------------------------------
  // n: every request that reached this object (refused ones too; a WebSocket message is a twentieth, as the Free plan
  // counts it); a: those let in (alarms included); acct: of those, the accounts'; made, fails, presses: accounts made,
  // wrong codes, presses; act: estimated ms busy (duration); rows: estimated rows written. Kept in storage at least every
  // few seconds that they change (and with every snapshot), so that a restart loses at most those seconds.
  freshDay(was) {
    const d = utcDay(Date.now()), z = { d, n: 0, a: 0, acct: 0, made: 0, fails: 0, presses: 0, act: 0, rows: 0 };
    return was && was.d === d ? { ...z, ...was, a: was.a ?? was.n ?? 0 } : z;
  }
  today() { if (utcDay(Date.now()) !== this.day.d) { this.day = this.freshDay(null); this.addr.clear(); this.dirty.clear(); this.dayDirty = true; } return this.day; }
  midnight() { return (utcDay(Date.now()) + 1) * 86400000; }
  get resting() {
    const d = this.today();
    return d.a >= this.limit('dayRequests') || d.n >= this.limit('dayAll') || d.act / 1000 >= this.limit('dayActiveS');      // (rows: writes pause, the valley stays open)
  }
  get acctResting() { return this.resting || this.today().acct >= this.ledger.limit('ledgerRequests'); }
  restingHeaders() { return { 'x-resting': String(this.midnight()) }; }
  wrote() { /* (hotfix 55: rows are counted where they are written, in counted(), by what SQLite reports) */ }
  // Time busy, as Cloudflare bills it (wall time while handling something; nothing while idle between alarms, since the
  // object can always hibernate: no timers, no standard WebSockets). workerd's clock stands still without I/O, so each
  // kind of work is counted at least a floor.
  spent(t0, floor) { this.today().act += Math.max(floor, Date.now() - t0); }

  // Let a request in: this address's share of the day first, and only then the day itself. -> null, or a refusal.
  charge(who, w = 1) {
    const day = this.today();
    if (this.resting) return { status: 503, body: { ok: false, resting: true, why: 'The valley is resting until midnight (UTC): it has had as many visitors today as it can take for free.' }, headers: this.restingHeaders() };
    const s = this.counter(who, 'day');
    if ((s.n || 0) + w > this.limit('dayPerPrefix')) return { status: 429, body: { ok: false, why: 'Too many asks from here today; try again tomorrow.' }, headers: { 'x-limited-until': String(this.midnight()), 'retry-after': String(Math.ceil((this.midnight() - Date.now()) / 1000)) } };
    s.n = (s.n || 0) + w; this.touch(who, 'day'); day.a += w;
    return null;
  }

  // --- per-address counts ---------------------------------------------------------------------------------------------
  // Keyed by `who` (the front's keyed hash of the address's prefix, today's) and a kind. Kept in the addr table (who, kind,
  // day, state) and read through a small cache; written behind, at most every two seconds and at every alarm (a wrong
  // code at once). Rows older than yesterday are deleted. A few kinds (CARRY) run over the day's turn: on the first ask of
  // a day they start from yesterday's row for the same address (the front sends yesterday's hash as well).
  counter(who, k, whoPrev = null) {
    const key = `${who}|${k}`;
    let st = this.addr.get(key);
    if (st) return st;
    const d = this.today().d;
    const row = this.sql.exec('SELECT v FROM addr WHERE who = ? AND k = ? AND d = ?', who, k, d).toArray()[0];
    st = row ? JSON.parse(row.v) : null;
    if (!st && whoPrev && CARRY.includes(k)) { const old = this.sql.exec('SELECT v FROM addr WHERE who = ? AND k = ? AND d = ?', whoPrev, k, d - 1).toArray()[0]; if (old) { st = JSON.parse(old.v); this.dirty.add(key); } }
    st ||= {};
    if (this.addr.size > 5000) { this.flush(true); this.addr.clear(); }
    this.addr.set(key, st);
    return st;
  }
  // (hotfix 55) the ten-minute windows of asks (status, joins, ages) are kept in memory only: a restart forgets them,
  // which lets a place ask a few more times, never more than the day's share; every other kind is written behind
  touch(who, k) { if (!EPHEMERAL.has(k)) this.dirty.add(`${who}|${k}`); }
  limitHit(who, k, max, span, whoPrev = null) {
    const st = this.counter(who, k, whoPrev), r = hit(st, Date.now(), max, span);
    for (const x of Object.keys(st)) delete st[x];
    Object.assign(st, r.st); this.touch(who, k);
    return r.ok;
  }
  flush(force = false) {
    const now = Date.now();
    if (!this.dirty.size && !this.dayDirty) return;
    if (!force && now - this.flushedAt < (this.frugal ? 120000 : 20000)) return;      // (written behind: a place's counts at most every 20 s)
    if (this.paused && !this.writesOk()) return;
    const d = this.today().d, keys = [...this.dirty], dayToo = this.dayDirty || now - (this.dayAt || 0) >= 300000;
    this.dirty.clear(); this.dayDirty = false; this.flushedAt = now;
    try {
      this.tx(() => {
        for (const key of keys) { const st = this.addr.get(key); if (!st) continue; const i = key.lastIndexOf('|'); this.sql.exec('INSERT OR REPLACE INTO addr (who, k, d, v) VALUES (?, ?, ?, ?)', key.slice(0, i), key.slice(i + 1), d, JSON.stringify(st)); }
        if (dayToo) this.setMeta('day', this.day);      // (the day's counts: every five minutes at most, and with every snapshot)
      });
      if (dayToo) this.dayAt = now;
    } catch (e) { if (!e.resting) throw e; for (const k of keys) this.dirty.add(k); this.dayDirty = true; }
  }

  // --- the world -------------------------------------------------------------------------------------------------------
  // Make sure the world is in memory: brought back from the snapshot, or, if there is none, a new valley begun.
  ensure() { return this.sim ? Promise.resolve() : (this.ensuring ||= this.bringBack().finally(() => { this.ensuring = null; })); }
  async bringBack() {
    if (this.sim) return;
    this.v = this.meta('valley');
    if (!this.v) return this.begin({});
    const sm = this.meta('snap');
    // (begun, but stopped before it was first kept; or its first snapshot could not be written, so the one there is the
    // valley before it or another seed's: hotfix 55): grown again from its own seed, the same valley (number, seed, land)
    if (!sm || sm.epoch !== this.v.epoch || (sm.seed != null && sm.seed !== this.v.seed)) {
      console.log(`valley ${this.v.epoch}: no snapshot of its own (${sm ? `one of valley ${sm.epoch}` : 'none'}); grown again from seed ${this.v.seed}`);
      return this.begin({ seed: this.v.seed, leadDays: this.v.leadDays ?? (this.v.lead - 6 * MS) / DAYMS, gen: this.v.gen || 1, again: true });
    }
    const parts = this.sql.exec('SELECT data FROM snap ORDER BY part').toArray().map((r) => new Uint8Array(r.data));
    const text = await gunzip(new Blob(parts));
    this.sim = createSim({ state: text }); this.sim.listen(false);
    const h = hashText(text), again = this.sim.hash();
    // (build 67: a world kept by build 65.1 with settlements past the rim takes them up as it opens, sim.js createSim: the
    // world opened is then the one kept, taken up, and is kept again at once below)
    const took = this.sim.rimTaken;
    this.restored = { at: Date.now(), ms: this.sim.S.ms, hash: again, kept: sm.hash, ok: h === sm.hash && (again === sm.hash || !!took), ...(took ? { rimTaken: took } : null) };
    this.snapMeta = sm; this.snapParts = parts;
    console.log(`valley ${this.v.epoch} brought back at ${this.sim.S.ms}: ${this.restored.ok ? 'the same world' : 'NOT the same world'}`);
    // (build 64) a world kept before standings were kept (an open valley of build 63) takes them up once, now, and is
    // kept again at once with them, so that the world every page is sent has them (standing.js takeUp; a growing valley
    // takes them up as it opens)
    if (this.v.state !== 'growing' && this.sim.S.lvAt == null && this.sim.takeUp()) { console.log(`valley ${this.v.epoch}: standings taken up at ${this.sim.S.ms}`); await this.keep(false, true); }
    if (took) { console.log(`valley ${this.v.epoch}: settlements past the rim taken up as lived land at ${this.sim.S.ms}: ${JSON.stringify(took)}`); await this.keep(false, true); }
  }
  // A new valley from a fresh seed (or the one given), lived ahead to its lead before anybody sees it.
  // (build 55) Of the second land (gen 2) unless asked otherwise, and on the real clock unless CLOCK is "pace": then it is
  // lived ahead to the same date and hour as now in New York, as many years on as the lead (the year it opens in), and
  // opens on it.
  async begin({ seed = 0, leadDays = 0, pace = 0, tried = null, gen = 0, again = false }) {
    const was = this.v || this.meta('valley');
    seed = seed || 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 2147483646);
    leadDays = leadDays || this.conf('LEAD_DAYS', 3 * 365);
    gen = gen || Math.round(this.conf('GEN', 2));
    const lead = Math.round(leadDays * DAYMS), real = (this.env.CLOCK || 'et') !== 'pace';
    this.sim = createSim({ seed, gen }); this.sim.listen(false);
    const opens = 1 + Math.round(leadDays / 365);
    const same = !!was && (!!tried || again);      // (another seed tried, or the same valley grown again: its number kept)
    this.v = { epoch: (was ? was.epoch : 0) + (same ? 0 : 1), seed, gen, state: 'growing', lead: real ? Math.max(this.sim.S.ms + MS, RC.aligned(this.now(), opens)) : this.sim.S.ms + lead, leadDays, pace: real ? 1 : pace || (was && !was.clock ? was.pace : this.conf('PACE', 12)), anchorMs: 0, anchorAt: 0, began: same ? was.began : Date.now(), tried: tried || (again && was.tried) || [],
      ...(real ? { clock: 'et', opens, anchor: null, glass: null, turning: null, turns: [] } : {}) };
    if (!again) this.safe(() => this.sql.exec('DELETE FROM sand'));
    this.keepMeta('valley', this.v);
    this.snapMeta = null; this.snapParts = null; this.lastTally = null;
    await this.keep(true);
    console.log(`valley ${this.v.epoch} begun: growing ${Math.round(lead / DAYMS)} days ahead`);
  }
  // The moment the world should be at now.
  goal(now = Date.now()) {
    const v = this.v;
    if (v.clock === 'et') {
      if (v.state === 'growing') return v.lead;
      if (v.state === 'turning') return v.turning.to;
      if (v.state === 'paused' || !v.anchor) return v.anchorMs;
      return RC.goalOf(v.anchor, this.now());
    }
    return v.state === 'growing' ? v.lead : v.state === 'paused' ? v.anchorMs : v.anchorMs + Math.max(0, Math.floor((now - v.anchorAt) * v.pace));
  }
  // Live the world toward its goal for at most `budget` ms of this machine's time, an hour of the world at most a stride
  // (each turn of the hour lands exactly on the hour, for the tally). Returns what it did.
  async live(budget) {
    const S = this.sim.S, t0 = Date.now(), m0 = S.ms; let hours = 0, kept = false;
    // (build 64.1) an open valley that was already running when build 64 came, and so never brought back, takes its
    // standings up here once instead, and is kept at once with them
    if (this.v.state !== 'growing' && S.lvAt == null && this.sim.takeUp()) { console.log(`valley ${this.v.epoch}: standings taken up at ${S.ms}`); await this.keep(false, true); }
    // (build 67) and a world of the second land still holding settlements past the rim as records (build 65.1) takes them up
    // here once, as lived land (town.js rimTakeUp), and is kept at once with them
    if ((S.gen || 1) >= 2 && this.sim.takeUpRim) { const took = this.sim.takeUpRim(); if (took) { console.log(`valley ${this.v.epoch}: settlements past the rim taken up as lived land at ${S.ms}: ${JSON.stringify(took)}`); await this.keep(false, true); } }
    // (build 68) and one whose settlements founded by a party have no last split on record writes their founding there,
    // once, so each waits a year from its founding before it sends founders (town.js splitTakeUp), and is kept at once
    if ((S.gen || 1) >= 2 && this.sim.takeUpSplits) { const took = this.sim.takeUpSplits(); if (took) { console.log(`valley ${this.v.epoch}: founding written as the last split of ${took.join(', ')} at ${S.ms}`); await this.keep(false, true); } }
    if (this.real && this.v.state === 'growing') this.v.lead = Math.max(this.v.lead, RC.aligned(this.now(), this.v.opens));      // (the date it opens on moves on while it grows)
    let goal = this.goal(t0);
    while (S.ms < goal) {
      const to = Math.min(goal, nextHour(S.ms));
      this.sim.stepMs(to - S.ms);
      if (S.ms % MS === 0) {                                     // the turn of an hour: its tally, and now and then the world kept
        hours++;
        const t = tally(S); this.lastTally = [S.ms, t];
        this.tallyRow(S.ms, t);
        // (build 65, the brake's step 1: while nobody watches and the object is busy, the valley is kept to storage half as
        // often. Only the writing of snapshots stretches; the world lives exactly as it would: see brakeStep())
        const every = this.v.state === 'growing' || this.v.state === 'turning' ? 60000 : this.conf('KEEP_MS', 600000) * (this.brake >= 1 && !this.watchers().length ? 2 : 1);
        if ((!this.snapMeta || Date.now() - this.snapMeta.at >= every) && Date.now() - (this.keptTry || 0) >= Math.min(every, 60000)) { this.keptTry = Date.now(); if (await this.keep()) kept = true; }
        if (this.v.state === 'growing' && S.ms >= this.v.lead) break;
      }
      await yield0();
      if (Date.now() - t0 >= budget) break;
      if (this.v.state === 'live') goal = this.goal();
    }
    if (this.v.state === 'turning' && S.ms >= this.v.turning.to) { await this.turned(); kept = true; }
    // A valley that has emptied, or opens with too few to watch (a fresh seed can die out), is not opened: another seed
    // is tried in its place, up to five times, and the reason is kept with the valley (v.tried).
    const few = this.conf('OPEN_PEOPLE', 10);
    if (this.v.state === 'growing' && (S.people.length === 0 || (S.ms >= this.v.lead && S.people.length < few)) && (this.v.tried || []).length < 5) {
      const why = { seed: this.v.seed, day: Math.floor((S.ms - 6 * MS) / DAYMS), people: S.people.length, why: S.people.length ? `only ${S.people.length} alive when it was to open (fewer than ${few})` : 'everyone had died' };
      console.log(`valley ${this.v.epoch}: seed ${why.seed} not opened: ${why.why} on day ${why.day}; another seed is tried`);
      const tried = [...(this.v.tried || []), why], lead = this.v.leadDays ?? (this.v.lead - 6 * MS) / DAYMS;
      await this.begin({ leadDays: lead, tried, gen: this.v.gen || 1 });
      return { lived: 0, hours, kept: true, took: Date.now() - t0, behind: this.goal() - this.sim.S.ms };
    }
    if (this.v.state === 'growing' && S.ms >= this.v.lead && this.real && S.ms < RC.aligned(this.now(), this.v.opens) - MS) {      // (the date moved on while it grew: on to it)
      this.v.lead = RC.aligned(this.now(), this.v.opens); this.keepMeta('valley', this.v);
    } else if (this.v.state === 'growing' && S.ms >= this.v.lead) {
      this.v.state = 'live'; this.v.anchorMs = S.ms; this.v.anchorAt = Date.now();
      if (this.sim.takeUp()) console.log(`valley ${this.v.epoch}: standings taken up as it opens`);      // (build 64: a grown world takes up its standings once, as it opens)
      if (this.real) { const now = this.now(); this.v.anchor = { ms: S.ms, w: RC.wall(now) - (RC.aligned(now, this.v.opens) - S.ms) }; this.v.glass = RC.freshGlass(now); }
      this.keepMeta('valley', this.v);
      kept = await this.keep(false, true);
      console.log(`valley ${this.v.epoch} opened at ${S.ms}${kept ? '' : ' (not kept yet: writes are paused)'}`);
      for (const ws of this.watchers()) { const at = ws.deserializeAttachment(); if (at && at.id) this.sendWorld(ws, 'hi'); }      // (those who waited while it grew)
    }
    if (this.v.state === 'turning') { this.v.turning.busy = (this.v.turning.busy || 0) + (Date.now() - t0); this.v.turning.alarms = (this.v.turning.alarms || 0) + 1; }      // (in memory: kept with the valley at its snapshots, not at every alarm)
    return { lived: S.ms - m0, hours, kept, took: Date.now() - t0, behind: this.goal() - S.ms };
  }

  // An hour's tally into the stream (hotfix 55: what the rows allow). Growing and turning, the last three days before
  // the valley opens (or the Turning ends) are written hour by hour and before them one hour a week, not 8,760 a year;
  // over the day's soft budget none (the stream is a record, not the world: the world is in the snapshot).
  tallyRow(ms, t) {
    const v = this.v;
    if (v.state === 'growing' || v.state === 'turning') { const end = v.state === 'growing' ? v.lead : v.turning.to; if (ms < end - 3 * DAYMS && ms % (7 * DAYMS) !== 0) return; }
    if (this.frugal) return;
    this.safe(() => this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', ms, 'tally', v.epoch, t));
  }

  // --- the Turning (build 55) -----------------------------------------------------------------------------------------
  // It begins: the valley is lived up to now first; then it is to live on one valley year, to the same date and hour in
  // New York a year on (realclock.js nearest), in slices at each alarm as it grew at first (an alarm lives at most
  // SLICE_MS of it, half a second apart, so no one request holds the object long), and no page is sent it until it is done:
  // they are told it is under way. The world as it stood is kept first, so a server stopped in the middle goes on from it.
  async turn(why) {
    if (!this.real || this.v.state !== 'live') return false;
    await this.live(this.conf('SLICE_MS', 5000));                        // (up to now first)
    if (this.v.state !== 'live') return false;
    const now = this.now(), S = this.sim.S, from = S.ms, g = this.v.glass || RC.freshGlass(now);
    const to = RC.turnTarget(now, from);
    this.v.state = 'turning';
    this.v.turning = { from, to, at: now, next: S.next, year: calendarOf(to / MS).year, why, sand: g.sand, people: this.sandPeople(), n: g.n + 1, busy: 0, alarms: 0 };
    this.keepMeta('valley', this.v);
    this.safe(() => this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', from, 'turn', this.v.epoch, JSON.stringify({ n: g.n + 1, from, to, at: now, why, sand: g.sand })));
    await this.keep(false, true);
    console.log(`valley ${this.v.epoch}: the Turning ${g.n + 1} begins (${why}): ${from} to ${to}`);
    this.broadcast({ t: 'turning', ...this.clockHead().turning, why });
    return true;
  }
  // It is done: the year lived stands for the moment the Turning began, so the valley lives on from there to now (the
  // minutes the Turning took, caught up at once); the glass starts again from that moment, empty; every page is sent the
  // valley a year on.
  async turned() {
    const v = this.v, t = v.turning;
    v.anchor = { ms: t.to, w: RC.wall(t.at) - (RC.nearest(t.at, t.to) - t.to) };
    v.state = 'live';
    const rec = { n: t.n, at: t.at, done: this.now(), from: t.from, to: t.to, year: t.year, next: t.next, why: t.why, sand: t.sand, people: t.people, busy: t.busy, alarms: t.alarms };
    v.turns = [...(v.turns || []), rec].slice(-10);
    v.glass = RC.freshGlass(t.at, t.n); v.turning = null;
    if (!this.safe(() => this.sql.exec('DELETE FROM sand'))) this.sandStale = true;      // (cleared when writes resume)
    this.keepMeta('valley', v);
    this.safe(() => this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', t.to, 'turned', v.epoch, JSON.stringify(rec)));
    await this.keep(false, true);
    console.log(`valley ${v.epoch}: the Turning ${t.n} done, ${t.alarms} alarms, ${t.busy} ms busy`);
    this.broadcast({ t: 'turned', ...rec });
    for (const ws of this.watchers()) { const at = ws.deserializeAttachment(); if (at && at.id) this.sendWorld(ws, 'hi'); }
  }
  // Sand for the glass, from a pool (src/pools.js has checked the pool, and takes its cost only if this says yes). All
  // in one synchronous stretch. -> { ok, seq, g, glass, sooner } or { ok: false, why }
  sandIn(pool, g) {
    const v = this.v, now = this.now();
    if (!this.real || !v.glass) return { ok: false, why: 'This valley has no hourglass yet: it keeps its old pace until the new age begins. Nothing was spent.' };
    if (v.state === 'turning') return { ok: false, why: 'The Turning is under way: the glass is being turned over. Nothing was spent.' };
    if (v.state !== 'live') return { ok: false, why: 'The valley is not open yet. Nothing was spent.' };
    if (!this.writesOk()) return { ok: false, resting: true, why: 'resting' };
    const gl = v.glass, room = RC.room(gl, now), at = RC.turnAt(gl);
    if (room <= 0) return { ok: false, why: `The glass is full: it turns ${RC.etWords(at).day} at ${RC.etWords(at).time} Eastern. Nothing was spent.` };
    if (g > room) return { ok: false, why: `The glass can take only ${room} more grain${room === 1 ? '' : 's'} now. Nothing was spent.`, room };
    const soon = RC.sooner(gl, g);
    if (soon <= 0) return { ok: false, why: `The glass cannot turn sooner than three days after the last Turning: ${RC.etWords(at).date} at ${RC.etWords(at).time} Eastern. Sand would not bring it sooner, so nothing was spent.` };
    gl.sand += g; v.sandSeq = (v.sandSeq || 0) + 1;
    try {
      this.tx(() => {
        this.sql.exec('INSERT INTO sand (pool, g) VALUES (?, ?) ON CONFLICT (pool) DO UPDATE SET g = g + excluded.g', pool, g);
        this.setMeta('valley', v);
        this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', this.sim.S.ms, `sand${v.sandSeq}`, v.epoch, JSON.stringify({ g, sand: gl.sand, at: RC.turnAt(gl), sooner: soon }));
      });
    } catch (e) { if (!e.resting) throw e; gl.sand -= g; v.sandSeq--; return { ok: false, resting: true, why: 'resting' }; }
    const m = { t: 'sand', seq: v.sandSeq, g, sooner: soon, glass: this.clockHead().glass };
    this.broadcast(m);
    return { ok: true, ...m };
  }

  // --- the ages before (build 55) ---------------------------------------------------------------------------------------
  // A new age: the valley as it stands is kept first (a snapshot now), then copied, parts and stream, into the ages, read-
  // only and for good; then a new valley is begun (of the second land, on the real clock). One-shot: the owner names the
  // valley it ends (its number), so the same ask made twice does nothing the second time.
  agesList() { return this.meta('ages') || []; }
  async newAge({ confirm, seed = 0, leadDays = 0 }) {
    const v = this.v;
    if (confirm !== v.epoch) return { ok: false, why: `confirm must be the number of the valley this ends (${v.epoch})` };
    if (!(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 31) || !(Number.isFinite(leadDays) && leadDays >= 0 && leadDays <= 20 * 365)) return { ok: false, why: 'seed is a whole number, leadDays 0 to 7300' };
    if (v.state === 'growing') return { ok: false, why: 'the valley is still growing: there is no age to keep yet' };
    if (v.state === 'turning') return { ok: false, why: 'a Turning is under way: ask again when it is done' };
    if (this.agesList().some((a) => a.epoch === v.epoch)) return { ok: false, why: 'that age is kept already' };
    if (!this.writesOk()) return { ok: false, why: 'resting', until: this.restingAnswer().body.until };
    if (v.state === 'live') await this.live(this.conf('SLICE_MS', 5000));
    if (!(await this.keep(false, true))) return { ok: false, why: 'resting', until: this.restingAnswer().body.until };
    const S = this.sim.S, sm = this.snapMeta, cal = calendarOf(S.ms / MS), t = tally(S);
    const age = { epoch: v.epoch, seed: v.seed, gen: v.gen || 1, clock: v.clock || 'pace', began: v.began, ended: Date.now(), ms: S.ms, year: cal.year, day: cal.day,
      hash: sm.hash, size: sm.size, gz: sm.gz, parts: sm.parts, tally: t, alive: S.people.filter((p) => !p.gone).length, villages: S.villages.filter((x) => x.pop > 0).map((x) => x.name).slice(0, 8), gods: v.gods || 0, turns: (v.turns || []).length };
    // (hotfix 55) its stream as a few gzipped parts (rows of [ms, kind, data], JSON), not a row written for each row
    const rows = this.sql.exec('SELECT ms, kind, data FROM stream WHERE epoch = ? ORDER BY ms, kind', v.epoch).toArray().map((r) => [r.ms, r.kind, r.data]);
    const z = await gzip(JSON.stringify(rows)), zp = []; for (let i = 0; i < z.length; i += PART) zp.push(z.slice(i, i + PART));
    age.stream = { rows: rows.length, gz: z.length, parts: zp.length };
    const list = [...this.agesList(), age];
    try {
      this.tx(() => {
        this.snapParts.forEach((p, i) => this.sql.exec('INSERT OR REPLACE INTO ages (epoch, part, data) VALUES (?, ?, ?)', v.epoch, i, p));
        zp.forEach((p, i) => this.sql.exec('INSERT OR REPLACE INTO agez (epoch, part, data) VALUES (?, ?, ?)', v.epoch, i, p));
        this.setMeta('ages', list);
      });
    } catch (e) { if (!e.resting) throw e; return { ok: false, why: 'resting', until: this.restingAnswer().body.until }; }
    console.log(`valley ${v.epoch} kept as an age before (${age.size} bytes, year ${age.year}); a new age begins`);
    await this.begin({ seed, leadDays, gen: 2 });
    for (const ws of this.watchers()) try { ws.close(4010, 'A new age is beginning. The age before is kept and can still be opened.'); } catch { /* gone */ }
    return { ok: true, kept: age, valley: this.v.epoch, seed: this.v.seed, gen: this.v.gen, clock: this.v.clock || 'pace', lead: this.v.lead };
  }
  // An age before, as kept: its parts, joined (gzipped save text, as a snapshot is sent).
  ageBytes(epoch) {
    const a = this.agesList().find((x) => x.epoch === epoch); if (!a) return null;
    const parts = this.sql.exec('SELECT data FROM ages WHERE epoch = ? ORDER BY part', epoch).toArray().map((r) => new Uint8Array(r.data));
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out.length === a.gz ? out : null;
  }

  // Keep the world: the snapshot replaced whole, with its hash, in one transaction.
  // -> true if kept. Not while writes are paused (then false, and nothing is thrown); over the day's soft budget only one
  // that is owed (`must`: the valley opening, a press, a Turning, writes resuming) or the first in two hours.
  // (hotfix 55) The valley's meta is written with it, so what only memory had (a Turning's count of alarms, the valley
  // opened while writes were paused) is kept with the world it goes with.
  async keep(first = false, must = false) {
    if (this.paused && !this.writesOk()) return false;
    if (!first && !must && this.frugal && this.snapMeta && Date.now() - this.snapMeta.at < 2 * HOUR) return false;
    const S = this.sim.S, text = this.sim.save(), bytes = await gzip(text), h = hashText(text);
    const parts = []; for (let i = 0; i < bytes.length; i += PART) parts.push(bytes.slice(i, i + PART));
    const sm = { epoch: this.v.epoch, seed: this.v.seed, ms: S.ms, hash: h, tally: tally(S), parts: parts.length, size: text.length, gz: bytes.length, at: Date.now(), gods: this.v.gods || 0, state: this.v.state };
    try {
      this.tx(() => {
        if (first) this.sql.exec('DELETE FROM stream WHERE epoch <= ?', this.v.epoch);      // (a new valley, or another seed tried: its stream begins empty)
        const had = this.snapParts ? this.snapParts.length : -1;
        // (parts written in place: a part that is already there is replaced, one more is added, one fewer deleted; no
        // part's row is deleted and written again when its number stays)
        parts.forEach((p, i) => this.sql.exec('INSERT INTO snap (part, data) VALUES (?, ?) ON CONFLICT (part) DO UPDATE SET data = excluded.data', i, p));
        if (had < 0 || had > parts.length) this.sql.exec('DELETE FROM snap WHERE part >= ?', parts.length);
        this.setMeta('snap', sm); this.setMeta('day', this.day); this.setMeta('valley', this.v);
        this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', S.ms, 'kept', this.v.epoch, h);
      });
    } catch (e) { if (e && e.resting) return false; throw e; }
    this.snapMeta = sm; this.snapParts = parts; this.dayAt = Date.now();
    // the stream trimmed now and then (a row deleted is a row written, an index row too: a hundred at a time, not one)
    if (++this.keeps % 10 === 0 || first) {
      const n = this.sql.exec('SELECT COUNT(*) AS n FROM stream').one().n;
      if (n > KEEP_STREAM + 100) this.safe(() => this.sql.exec('DELETE FROM stream WHERE rowid IN (SELECT rowid FROM stream ORDER BY epoch, ms LIMIT ?)', n - KEEP_STREAM));
    }
    return true;
  }

  // --- the alarm: the world lives on ---------------------------------------------------------------------------------
  async alarm() {
    const t0 = Date.now(), day = this.today(); day.n++; day.a++;
    if (this.busy) { await this.alarmIn(1000); return; }
    this.busy = true; let wait = 30000;
    try {
      await this.ensure();
      if (this.paused) this.writesOk();                                 // (time to try writing again?)
      if (this.resumed) { this.resumed = 0; await this.afterPause(); }
      const slice = this.conf('SLICE_MS', 5000);
      if (this.real && this.v.state === 'live' && this.v.glass && this.now() >= RC.turnAt(this.v.glass)) await this.turn('glass');      // (build 55: the Turning comes)
      const r = this.v.state === 'paused' ? { lived: 0, hours: 0, took: 0, behind: 0 } : await this.live(slice);
      this.cost.push({ at: Date.now(), took: r.took, lived: r.lived, hours: r.hours, kept: !!r.kept, people: this.sim.S.people.length }); if (this.cost.length > 30) this.cost.shift();
      this.closeSilent();
      this.broadcast(this.tick());
      if (this.cleaned !== day.d && this.safe(() => { this.sql.exec('DELETE FROM addr WHERE d < ?', day.d - 1); this.pools.tidy(); })) this.cleaned = day.d;      // (yesterday's are kept a day, for CARRY)
      this.flush();
      // (every TICK_MS, watched or not: an alarm set is a row written, 8,640 a day, but an object left without one for
      // long is let go and must open its snapshot again at the next ask; IDLE_TICK_MS can stretch it when nobody watches)
      // (build 65, the brake's step 2: while the object is busy and nobody watches, the idle tick stretches to six ticks at
      // least; a valley behind its clock still catches up at once, so the world is where it would be: see brakeStep())
      const tick = this.conf('TICK_MS', 10000), idle = this.watchers().length ? tick : Math.max(tick, this.conf('IDLE_TICK_MS', tick), this.brake >= 2 ? 6 * tick : 0);
      wait = this.v.state === 'growing' || this.v.state === 'turning' || r.behind > tick * this.pace ? 500 : idle;
      this.idleAlarm = wait > tick;
    } catch (e) {
      console.log(`alarm failed: ${e && e.message}`);
    } finally { this.busy = false; this.spent(t0, 30); }
    await this.busyTime(t0);
    this.brakeStep();
    await this.alarmIn(wait);
  }
  // (build 65, plan 7.4 as the owner answered it) The brake: never a world input. Nothing here reaches the world, no birth
  // or founding is slowed, and no number from here is read by anything the world does. Three steps by the share of the
  // last hour the object was busy (busyHead().share): from BRAKE_1 (0.5), snapshots are kept half as often while nobody
  // watches; from BRAKE_2 (0.7), the idle tick stretches while nobody watches; from BRAKE_3 (0.85), the operator is
  // alerted in the log, once an hour at most. BRAKE_FORCE forces a step (the server's test, test/brake.mjs).
  brakeStep() {
    const h = this.busyHead(), share = h.n >= 30 ? h.share : 0, force = this.conf('BRAKE_FORCE', 0);
    const lv = force ? Math.min(3, force) : share >= this.conf('BRAKE_3', 0.85) ? 3 : share >= this.conf('BRAKE_2', 0.7) ? 2 : share >= this.conf('BRAKE_1', 0.5) ? 1 : 0;
    if (lv !== (this.brake || 0)) console.log(`brake step ${lv} (busy ${Math.round(share * 100)}% of the last ${h.n} alarms${force ? ', forced' : ''})`);
    this.brake = lv;
    if (lv >= 3 && Date.now() - (this.alerted || 0) >= HOUR) { this.alerted = Date.now(); console.log(`ALERT operator: valley ${this.v && this.v.epoch} busy ${Math.round(share * 100)}% of the last ${h.n} alarms (p95 ${h.p95} ms, most ${h.max} ms)`); }
  }
  // (build 64, plan 7.4: measuring only) How long each alarm kept the object busy, read across an awaited storage call
  // (workerd's clock stands still while code runs and moves on at I/O, so the time taken shows only after an await): t0
  // as the alarm began, an awaited storage call after its work, t1 after that. The last 360 alarms (an hour at one every
  // ten seconds) are kept in memory, each alarm's busy time is logged, and the status shows the window: count, last,
  // mean, 95th percentile, most, and the share of the time between the first and the last that was busy.
  // Nothing acts on it yet, and it is never a world input: no number from here ever reaches the world, and no birth or
  // founding is ever slowed by it (owner, answer 3). The steps to come, each invisible to the world: 1, unwatched windows
  // turn more slowly; 2, the idle tick stretches when nobody watches (IDLE_TICK_MS); 3, the operator is paged.
  async busyTime(t0) {
    try { await this.ctx.storage.getAlarm(); } catch { /* (the reading is all this is for) */ }
    const t1 = Date.now(), ms = Math.max(0, t1 - t0), w = this.busyWin || (this.busyWin = []);
    w.push([t0, ms]); if (w.length > BUSY_WINDOW) w.shift();
    console.log(`alarm busy ${ms} ms`);
  }
  busyHead() {
    const w = this.busyWin || []; if (!w.length) return { n: 0 };
    const ms = w.map((x) => x[1]).sort((a, b) => a - b), sum = ms.reduce((a, b) => a + b, 0), span = w[w.length - 1][0] + w[w.length - 1][1] - w[0][0];
    return { n: w.length, last: w[w.length - 1][1], mean: Math.round(sum / w.length), p95: ms[Math.min(ms.length - 1, Math.ceil(0.95 * ms.length) - 1)], max: ms[ms.length - 1], share: span > 0 ? Math.round((1000 * sum) / span) / 1000 : 0 };
  }
  // Writes have resumed (hotfix 55): the valley as it stands in memory is kept at once (its meta with it), the sand of a
  // Turning done while paused is cleared, and the day's counts written.
  async afterPause() {
    if (this.sandStale && this.safe(() => this.sql.exec('DELETE FROM sand'))) this.sandStale = false;
    await this.keep(false, true);
    this.dayDirty = true; this.flush(true);
  }
  writesHead() { return this.paused ? { writes: 'paused', writesUntil: Math.max(this.paused.until, this.midnight()) } : {}; }
  tick() {
    const v = this.v, S = this.sim.S;
    return { t: 'tick', st: v.state, ms: this.shownMs(), at: Date.now(), pace: this.livePace(), h: this.lastTally, w: this.watchers().length, ...(v.state === 'growing' ? { lead: v.lead } : {}), ...this.clockHead(), ...this.writesHead() };
  }
  // The pace the pages follow now: the valley's; on the real clock one, but none while the clocks have gone back an hour
  // in November and the valley waits for them (its goal behind where it is).
  livePace() { const v = this.v; if (v.state !== 'live') return 0; if (!this.real) return v.pace; return this.goal() >= this.sim.S.ms - 2000 ? 1 : 0; }
  // (build 55) what the pages are told of the real clock and the glass: the clock, the year, the glass (when it last
  // turned, its Sunday, the sand added, how many added it, when it turns as it stands), a Turning under way, and the
  // Turnings so far (the last few). Nothing about anybody.
  clockHead() {
    const v = this.v; if (!this.real) return {};
    const g = v.glass, now = this.now();
    return { clock: 'et', now, year: calendarOf(this.sim.S.ms / MS).year, gen: v.gen || 1,
      glass: g ? { last: g.last, due: g.due, sand: g.sand, n: g.n, fallen: RC.fallen(g, now), at: RC.turnAt(g), people: this.sandPeople() } : null,
      turning: v.state === 'turning' ? { from: v.turning.from, to: v.turning.to, at: v.turning.at, ms: this.sim.S.ms, next: v.turning.next, year: v.turning.year } : null,
      turns: (v.turns || []).slice(-3) };
  }
  sandPeople() { return this.sandStale ? 0 : this.sql.exec('SELECT COUNT(*) AS n FROM sand').one().n; }      // (a Turning done while writes were paused: none yet)
  // The moment the watchers are told the world is at: never past where it should be by now (a press lives the server's
  // world a few seconds ahead, to the moment it lands; the pages are not hurried there with it).
  shownMs() { const S = this.sim.S; if (this.v.state === 'turning') return this.v.turning.from; return this.v.state === 'live' ? Math.min(S.ms, Math.max(this.goal(), this.v.anchorMs)) : S.ms; }
  watchers() { return this.ctx.getWebSockets('w'); }
  broadcast(m) { const s = JSON.stringify(m); for (const ws of this.watchers()) { const a = ws.deserializeAttachment(); if (a && a.id) try { ws.send(s); } catch { /* gone */ } } }
  // Connections are let go: one that never said hello (after 15 s); any after two hours (the page joins again at once);
  // and one that has said nothing and sent no keep-alive for three minutes (the page pings only while it is being looked
  // at, and joins again when it is). Keep-alives are answered by the runtime without waking this object; the runtime
  // keeps the time of the last one (getWebSocketAutoResponseTimestamp).
  closeSilent() {
    const now = Date.now(), life = this.limit('lifeMs'), idle = this.limit('idleMs');
    for (const ws of this.watchers()) {
      const a = ws.deserializeAttachment(); if (!a) continue;
      let why = null;
      if (!a.id) { if (now - a.at > LIMITS.helloWithinMs) why = [4008, 'No hello was said.']; }
      else if (now - a.at > life) why = [4012, 'Time to join again (a connection lasts two hours).'];
      else {
        let last = a.last || a.at; try { const t = this.ctx.getWebSocketAutoResponseTimestamp(ws); if (t) last = Math.max(last, +t); } catch { /* none */ }
        if (now - last > idle) why = [4011, 'Nobody seems to be looking; this page joins again when it is looked at.'];
      }
      if (why) try { ws.close(why[0], why[1]); } catch { /* gone */ }
    }
  }

  // --- requests from the front (src/worker.js) -------------------------------------------------------------------------
  // `x-who` is the front's keyed hash of the address's prefix (never the address).
  async fetch(request) {
    const t0 = Date.now(); this.today().n++;
    const url = new URL(request.url), who = (request.headers.get('x-who') || '-').slice(0, 64);
    try {
      await this.heal(); this.writesOk();      // (over the day's own cap of rows: paused; paused and its time come: tried again)
      if (url.pathname.endsWith('/status')) {
        if (this.resting) return json({ resting: true, why: 'The valley is resting until midnight (UTC): it has had as many visitors today as it can take for free.' }, 503, this.restingHeaders());
        if (!this.limitHit(who, 'status', this.limit('statusPerIp'), 600000)) return json({ why: 'Too many asks from here; try again in a few minutes.' }, 429);
        const g = this.charge(who); if (g) return json(g.body, g.status, g.headers);
        await this.ensure();
        return json(this.status());
      }
      if (url.pathname.endsWith('/ws')) return this.join(request, who);
      // (build 55) the ages before: a list, and one age's last snapshot (gzipped, as the snapshot of the valley is sent)
      if (url.pathname.endsWith('/ages') || url.pathname.endsWith('/age')) {
        if (this.resting) return json({ resting: true, why: 'The valley is resting until midnight (UTC): it has had as many visitors today as it can take for free.' }, 503, this.restingHeaders());
        const one = url.pathname.endsWith('/age');
        if (!this.limitHit(who, one ? 'age' : 'status', one ? 6 : this.limit('statusPerIp'), 600000)) return json({ why: 'Too many asks from here; try again in a few minutes.' }, 429);
        const g = this.charge(who); if (g) return json(g.body, g.status, g.headers);
        if (!one) return json({ ages: this.agesList() });
        const bytes = this.ageBytes(Number(url.searchParams.get('e')));
        return bytes ? new Response(bytes, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=86400, immutable' } }) : json({ why: 'No such age.' }, 404);
      }
      // (build 59) who is who to whom: one person's ties (?p=<id>), a village's (?v=<id>), or the whole valley's
      if (url.pathname.endsWith('/ties')) {
        if (this.resting) return json({ resting: true, why: 'The valley is resting until midnight (UTC): it has had as many visitors today as it can take for free.' }, 503, this.restingHeaders());
        if (!this.limitHit(who, 'ties', this.limit('tiesPerIp'), 600000)) return json({ why: 'Too many asks from here; try again in a few minutes.' }, 429);
        const g = this.chargeQuiet(who); if (g) return json(g.body, g.status, g.headers);
        await this.ensure();
        if (this.v.state !== 'live' && this.v.state !== 'paused') return json({ why: this.v.state === 'turning' ? 'The year is turning; ask again when it has turned.' : 'The valley is still growing.' }, 503, { 'retry-after': '60' });
        const body = this.tiesBody(url.searchParams);
        return body ? new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8' } }) : json({ why: 'Nobody of that number lives in the valley.' }, 404);
      }
      return json({ why: 'not here' }, 404);
    } finally { this.spent(t0, 5); this.flush(); }
  }
  // (build 59) The ties message (demo/saga/ties.js), made from the world in memory when asked and never written anywhere:
  // the last few made are kept until the world moves on, so asks in the same moment cost one making. Nothing in it is
  // about a visitor.
  tiesBody(q) {
    const ms = this.sim.S.ms, p = q.get('p'), v = q.get('v'), key = p != null ? `p${+p}` : v != null ? `v${+v}` : 'all';
    if (!this.tiesMemo || this.tiesMemo.ms !== ms || this.tiesMemo.sim !== this.sim) this.tiesMemo = { ms, sim: this.sim, m: new Map() };
    const m = this.tiesMemo.m; if (m.has(key)) return m.get(key);
    const w = ties(this.sim, p != null ? { person: +p } : v != null ? { village: +v } : {}), body = w ? JSON.stringify(w) : null;
    if (m.size >= 16) m.clear(); m.set(key, body); return body;
  }
  // (build 59) the day's share for an ask that writes nothing: held to this address's share and counted to the day in
  // memory, without marking its row to be written (a row already due to be written takes the count along)
  chargeQuiet(who, w = 1) {
    const day = this.today();
    if (this.resting) return { status: 503, body: { ok: false, resting: true, why: 'The valley is resting until midnight (UTC): it has had as many visitors today as it can take for free.' }, headers: this.restingHeaders() };
    const s = this.counter(who, 'day');
    if ((s.n || 0) + w > this.limit('dayPerPrefix')) return { status: 429, body: { ok: false, why: 'Too many asks from here today; try again tomorrow.' }, headers: { 'x-limited-until': String(this.midnight()), 'retry-after': String(Math.ceil((this.midnight() - Date.now()) / 1000)) } };
    s.n = (s.n || 0) + w; day.a += w;
    return null;
  }
  // An Influence ask, from the front (src/pools.js does it).
  async influence(ask) {
    const t0 = Date.now();
    try { await this.heal(); return await this.pools.handle(ask); } catch (e) { if (e && e.resting) return this.restingAnswer(); throw e; } finally { this.spent(t0, 5); this.flush(); }
  }
  // An account ask, from the front (src/ledger.js does it).
  async account(ask) {
    const t0 = Date.now();
    try { await this.heal(); return await this.ledger.handle(ask); } catch (e) { if (e && e.resting) return this.restingAnswer(); throw e; } finally { this.spent(t0, 5); this.flush(); }
  }
  status() {
    const v = this.v, S = this.sim.S, sm = this.snapMeta;
    return { valley: v.epoch, state: v.state, ms: S.ms, goal: this.goal(), pace: v.pace, people: S.people.length, villages: S.villages.filter((x) => x.pop > 0).length,
      lead: v.state === 'growing' ? { ms: v.lead, done: S.ms / v.lead } : null, watchers: this.watchers().length,
      kept: sm ? { ms: sm.ms, hash: sm.hash, tally: sm.tally, size: sm.size, gz: sm.gz, parts: sm.parts } : null, tally: this.lastTally, restored: this.restored, seedsTried: v.tried || [],
      cost: this.cost.slice(-10), busy: { ...this.busyHead(), brake: this.brake || 0, alerted: this.alerted || 0 }, gen: v.gen || 1, ...this.clockHead(), ages: this.agesList().map((a) => ({ epoch: a.epoch, year: a.year, ended: a.ended })),
      writes: this.paused ? 'paused' : 'ok', ...(this.paused ? { writesUntil: Math.max(this.paused.until, this.midnight()) } : {}) };
  }
  // A refused WebSocket is not taken here at all (no socket held by this object, so nothing keeps it awake): the answer
  // names the close code and its reason, and the front answers the page with a socket closed with them.
  refuse(code, why, headers = {}) {
    return new Response(null, { status: 409, headers: { ...headers, 'x-close-code': String(code), 'x-close-why': why } });
  }
  async join(request, who) {
    if (request.headers.get('upgrade') !== 'websocket') return json({ why: 'a WebSocket is expected' }, 426);
    const now = Date.now();
    if (this.resting) return this.refuse(4003, 'The valley is resting until midnight (UTC): it has had as many visitors today as it can take for free.', this.restingHeaders());
    // this address's own limits first, then its share of the day, then the day
    const mine = this.ctx.getWebSockets(`ip:${who}`).length;
    if (mine >= this.limit('perIp')) return this.refuse(4029, 'Too many open from here.');
    if (!this.limitHit(who, 'join', this.limit('joinsPerIp'), 600000)) return this.refuse(4029, 'Too many joins from here; try again in a few minutes.');
    const g = this.charge(who); if (g) return this.refuse(g.status === 503 ? 4003 : 4029, g.body.why, g.headers);
    // Full: the address with the most connections open gives up its oldest to the newcomer, if it has more than the
    // newcomer's address would have; otherwise the newcomer is told the valley is full. A crowd from a few places cannot
    // keep everyone else out.
    const all = this.watchers();
    if (all.length >= this.limit('watchers')) {
      const by = new Map();
      for (const ws of all) {
        const tag = this.ctx.getTags(ws).find((t) => t.startsWith('ip:')), a = ws.deserializeAttachment() || {};
        const e = by.get(tag) || { n: 0, at: Infinity, ws: null }; e.n++; if ((a.at ?? 0) < e.at) { e.at = a.at ?? 0; e.ws = ws; } by.set(tag, e);
      }
      let top = null; for (const e of by.values()) if (!top || e.n > top.n) top = e;
      if (!top || top.n <= mine + 1) return this.refuse(4003, 'The valley is full: as many people are watching as it can take. Try again soon.');
      try { top.ws.close(4014, 'Made room for someone new: too many were open from one place.'); } catch { /* gone */ }
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], ['w', `ip:${who}`]);
    pair[1].serializeAttachment({ at: now, id: null, n: 0, w: now, bad: 0, snapAt: 0, last: now, who });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  // --- what a watcher says -------------------------------------------------------------------------------------------
  async webSocketMessage(ws, raw) {
    const t0 = Date.now(); this.today().n += 1 / 20;
    try { await this.heal(); return await this.message(ws, raw); } finally { this.spent(t0, 2); this.flush(); }
  }
  async message(ws, raw) {
    const a = ws.deserializeAttachment() || { at: Date.now(), n: 0, w: Date.now(), bad: 0, snapAt: 0 }, now = Date.now();
    if (this.ctx.getTags(ws).includes('x')) return;
    a.last = now;
    const g = this.charge(a.who || '-', 1 / 20);
    if (g && g.status === 429) { ws.serializeAttachment(a); return ws.close(4029, 'Too many from here today.'); }
    if (now - a.w >= 60000) { a.w = now; a.n = 0; }
    if (++a.n > LIMITS.msgsPerMinute) { ws.serializeAttachment(a); return ws.close(4029, 'Too many messages.'); }
    const p = parse(raw);
    if (!p.ok) {
      a.bad++; ws.serializeAttachment(a);
      if (p.why === 'too big' || p.why === 'binary' || a.bad >= LIMITS.badBeforeClose) return ws.close(p.why === 'too big' ? 1009 : 1008, 'Refused.');
      return ws.send(JSON.stringify({ t: 'no', why: 'That message was refused.' }));
    }
    const m = p.m;
    if (m.t === 'hi') {
      if (a.id) { ws.serializeAttachment(a); return; }
      a.id = m.id; a.snapAt = now; ws.serializeAttachment(a);
      await this.ensure();
      if (this.idleAlarm && !this.busy) { this.idleAlarm = false; await this.alarmIn(this.conf('TICK_MS', 10000)); }      // (someone watches now: ticks again every TICK_MS)
      return this.sendWorld(ws, 'hi');
    }
    if (!a.id) { a.bad++; ws.serializeAttachment(a); return ws.close(1008, 'Say hello first.'); }
    if (m.t === 'snap') {
      if (now - a.snapAt < LIMITS.snapEveryMs) { ws.serializeAttachment(a); return ws.send(JSON.stringify({ t: 'no', why: 'wait', next: a.snapAt + LIMITS.snapEveryMs })); }
      a.snapAt = now; ws.serializeAttachment(a);
      await this.ensure();
      return this.sendWorld(ws, 'snap');
    }
    if (m.t === 'press') {
      ws.serializeAttachment(a);
      return ws.send(JSON.stringify({ t: 'no', k: m.k, n: m.n, why: 'A press is not taken over this connection: powers on the shared valley are spent from your pool of Influence (the Powers sheet).' }));
    }
  }
  // The valley as it is: how it stands now, then the kept snapshot in parts (binary), which the page lives on to now.
  sendWorld(ws, kind) {
    const v = this.v, S = this.sim.S, sm = this.snapMeta;
    const head = { t: kind, valley: v.epoch, st: v.state, ms: this.shownMs(), at: Date.now(), by: this.callersRecent(), pace: this.livePace(), h: this.lastTally, w: this.watchers().length,
      ...(v.state === 'growing' ? { lead: v.lead, began: v.began } : {}), ...this.clockHead(), ...this.writesHead(), ages: this.agesList().map((a) => a.epoch),
      snap: sm && v.state !== 'growing' && v.state !== 'turning' ? { ms: sm.ms, hash: sm.hash, tally: sm.tally, parts: sm.parts, gz: sm.gz, size: sm.size, gods: sm.gods || 0 } : null };
    try {
      ws.send(JSON.stringify(head));
      if (head.snap) for (const p of this.snapParts) ws.send(p);
    } catch { /* gone */ }
  }
  async webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch { /* closed */ } }
  async webSocketError() { /* the runtime closes it */ }

  // --- the owner (src/worker.js has checked the key) -----------------------------------------------------------------
  async owner(op, args = {}) {
    const t0 = Date.now(), day = this.today(); day.n++; day.a++;
    if (op.startsWith('a.')) { try { return this.ledger.owner(op.slice(2), args); } finally { this.spent(t0, 5); this.flush(true); } }
    if (op === 'p.stats') return { ok: true, ...this.pools.stats() };
    if (op === 'quota' && this.env.DEV === '1') {               // (the tests: the Free plan's quota met, and met no more)
      if (args.on === true || args.on === false || args.on === 'all') this.fakeQuota = args.on === true ? 'sql' : args.on;      // ('all': setAlarm too)
      if (args.probe && this.paused) this.paused.probe = 0;      // (as if 00:00 UTC had come)
      if (Number.isInteger(args.rows)) this.today().rows = args.rows;
      if (this.fakeQuota) this.keepMeta('probe', Date.now());      // (the next write meets it: here, now)
      return { ok: true, fake: this.fakeQuota, paused: this.paused, rows: this.today().rows };
    }
    if (op === 'skew' && this.env.DEV === '1') {                // (the tests: the pools' clock moved, as a clock trick would)
      const ms = args.ms; if (!(Number.isInteger(ms) && Math.abs(ms) <= 400 * 86400000)) return { ok: false, why: 'ms within 400 days' };
      this.skew = ms; return { ok: true, skew: ms };
    }
    if (op === 'day') return { ok: true, rowsBy: this.rowsBy, writes: this.paused ? 'paused' : 'ok', paused: this.paused, today: { ...day, act: Math.round(day.act), activeS: Math.round(day.act / 1000), gbs: Math.round(day.act / 1000 * 0.128 * 10) / 10 }, caps: { dayRequests: this.limit('dayRequests'), dayAll: this.limit('dayAll'), dayPerPrefix: this.limit('dayPerPrefix'), dayActiveS: this.limit('dayActiveS'), dayRows: this.limit('dayRows') }, resting: this.resting, acctResting: this.acctResting };
    while (this.busy) await sleep(20);          // (never while an alarm is living the world)
    this.busy = true;
    try { await this.ensure(); return await this.ownerDo(op, args); } finally { this.busy = false; this.spent(t0, 5); this.flush(true); }
  }
  // A press, applied by the valley to its own world (src/pools.js has taken its cost). The valley chooses the moment it
  // lands: a few seconds of real time after now (PRESS_LEAD_MS) and up to as many again, drawn from the platform's random
  // bytes, which no page can know or choose; it lives its world to that moment, asks the hand whether the power can act
  // there (a power the valley has had all it can take of is refused before anything changes, and costs nothing), applies
  // it, keeps the world (so a server brought back has it, and a page sent the valley has it), and tells every watcher the
  // press: which power, where, at which moment, its number in this valley, and who called it. Each page applies it to its
  // own copy at that moment, as the server did. The moment and the events are the valley's: nothing of them is the page's.
  async godPress(power, x, z, name, account = null, w = 0) {
    while (this.busy) await sleep(20);
    this.busy = true;
    try {
      await this.ensure();
      if (this.v.state === 'growing') return { ok: false, why: 'The valley is not open yet.' };
      if (this.v.state === 'turning') return { ok: false, why: 'The Turning is under way: the valley is living its year. Nothing was spent.' };
      if (!this.writesOk()) return { ok: false, resting: true, why: 'resting' };
      if (this.v.state === 'live') await this.live(this.conf('SLICE_MS', 5000));          // (up to now first)
      const S = this.sim.S, now = Date.now(), goal = this.goal(now), pace = this.v.state === 'live' ? this.v.pace : 0;
      const lead = this.conf('PRESS_LEAD_MS', 6000), r = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
      let at = Math.max(S.ms + 1, goal + Math.round(pace * lead * (1 + r)));      // (presses close together do not push each other later)
      if (at % MS === 0) at += 1;                                // (never on the turn of an hour, where the tally is taken)
      this.stepTo(at);
      const h = this.sim.hand()[power];
      if (!(h.q === 0 && h.a >= 1 && S.ms >= h.ready) && !(h.a - h.q >= 1)) {
        const gameMs = Math.max(0, (h.q + 1 - h.a) * (h.per / h.max)) * MS;
        return { ok: false, why: `The valley has had all the ${WORDS[power] || power} it can take for now. It comes back with time; nothing was spent.`, retryAt: pace ? now + Math.ceil(gameMs / pace) : null };
      }
      const n0 = S.next;
      this.sim.god(power, x, z, w);
      const after = this.sim.hand()[power], events = S.events.filter((e) => e.id >= n0).map((e) => e.id);
      this.v.gods = (this.v.gods || 0) + 1;
      const g = { t: 'god', seq: this.v.gods, ms: S.ms, k: power, x, z, ...(w ? { w } : {}), by: name || '', ev: events };      // (build 58: w, whom a hasten is aimed at)
      // (the press has acted on the world: what is written of it now cannot undo that, so a write the quota stops waits
      // for the snapshot kept when writes resume)
      this.safe(() => this.tx(() => {
        this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', S.ms, `god${g.seq}`, this.v.epoch, JSON.stringify({ seq: g.seq, k: power, x, z, ...(w ? { w } : {}), how: after.how, ev: events, account: !!account }));
        for (const ev of events) this.sql.exec('INSERT OR REPLACE INTO callers (event, account, name) VALUES (?, ?, ?)', ev, account, name || '');
      }));
      await this.keep(false, true);
      this.broadcast(g);
      return { ok: true, ms: S.ms, seq: g.seq, events, how: after.how, no: after.no || '', landsIn: pace ? Math.round((S.ms - goal) / pace) : 0 };
    } finally { this.busy = false; }
  }
  // Live the world exactly to a moment, taking the tally at each turn of the hour as live() does.
  stepTo(ms) {
    while (this.sim.S.ms < ms) {
      this.sim.stepMs(Math.min(ms, nextHour(this.sim.S.ms)) - this.sim.S.ms);
      const S = this.sim.S;
      if (S.ms % MS === 0) { const t = tally(S); this.lastTally = [S.ms, t]; this.tallyRow(S.ms, t); }
    }
  }
  // who called the latest presses (event id, name; '' for a device without an account), for a page sent the valley
  callersRecent() { return this.sql.exec('SELECT event, name FROM callers ORDER BY event DESC LIMIT 60').toArray().map((r) => [r.event, r.name]); }
  async ownerDo(op, args) {
    if (op === 'newage') return this.newAge(args);                     // (build 55: the valley kept as an age before, and a new one begun)
    if (op === 'turn') { const ok = await this.turn('owner'); return ok ? { ok: true, turning: this.clockHead().turning } : { ok: false, why: this.real ? `the valley is ${this.v.state}` : 'this valley keeps the old pace: it has no Turning' }; }
    if (op === 'clock' && this.env.DEV === '1') {                // (the tests: the real clock moved to a moment)
      const ms = args.ms; if (!Number.isInteger(ms)) return { ok: false, why: 'ms' };
      this.cskew = ms - Date.now(); return { ok: true, now: this.now() };
    }
    if (op === 'pace' && this.real) {                              // (on the real clock: 0 stops it, 1 lets it go on, catching up to the date)
      const pace = args.pace; if (pace !== 0 && pace !== 1) return { ok: false, why: 'on the real clock, pace is 0 (paused) or 1' };
      if (this.v.state === 'growing' || this.v.state === 'turning') return { ok: false, why: `the valley is ${this.v.state}` };
      if (pace === 0) { await this.live(this.conf('SLICE_MS', 5000)); this.v.state = 'paused'; this.v.anchorMs = this.sim.S.ms; } else if (this.v.state === 'paused') this.v.state = 'live';
      await this.keep(false, true); this.broadcast(this.tick());
      return { ok: true, pace, ms: this.sim.S.ms };
    }
    if (op === 'pace') {
      const pace = args.pace;
      if (!(Number.isFinite(pace) && pace >= 0 && pace <= 120)) return { ok: false, why: 'pace is 0 (paused) to 120' };
      if (this.v.state === 'growing') { this.v.pace = pace || this.v.pace; this.keepMeta('valley', this.v); return { ok: true, pace: this.v.pace }; }
      const r = await this.live(this.conf('SLICE_MS', 5000));          // up to now at the old pace first
      if (pace === 0) { this.v.state = 'paused'; this.v.anchorMs = this.sim.S.ms; }
      else { if (this.v.state === 'paused') this.v.state = 'live'; this.v.pace = pace; this.v.anchorMs = this.sim.S.ms; this.v.anchorAt = Date.now(); }
      await this.keep(false, true);
      this.broadcast(this.tick());
      return { ok: true, pace, ms: this.sim.S.ms, behind: r.behind };
    }
    if (op === 'restart') {
      const seed = args.seed ?? 0, leadDays = args.leadDays ?? 0;
      if (!(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 31) || !(Number.isFinite(leadDays) && leadDays >= 0 && leadDays <= 20 * 365)) return { ok: false, why: 'seed is a whole number, leadDays 0 to 7300' };
      await this.begin({ seed, leadDays });
      for (const ws of this.watchers()) try { ws.close(4010, 'A new valley is beginning.'); } catch { /* gone */ }
      return { ok: true, valley: this.v.epoch, seed: this.v.seed };
    }
    if (op === 'keep') { if (!(await this.keep(false, true))) return { ok: false, why: 'resting' }; return { ok: true, ms: this.sim.S.ms, hash: this.snapMeta.hash }; }
    if (op === 'hash') return { ok: true, seed: this.v.seed, gen: this.v.gen || 1, valley: this.v.epoch, ms: this.sim.S.ms, hash: this.sim.hash(), tally: tally(this.sim.S), state: this.v.state };
    if (op === 'to' && this.env.DEV === '1') {                  // (the tests: paused, and lived exactly to a moment)
      const ms = args.ms; if (!(Number.isInteger(ms) && ms >= this.sim.S.ms && ms - this.sim.S.ms <= 30 * DAYMS)) return { ok: false, why: 'a later moment, within 30 days' };
      this.v.state = 'paused'; this.v.anchorMs = ms;
      while (this.sim.S.ms < ms) { this.sim.stepMs(Math.min(ms, nextHour(this.sim.S.ms)) - this.sim.S.ms); if (this.sim.S.ms % MS === 0) this.lastTally = [this.sim.S.ms, tally(this.sim.S)]; }
      await this.keep(false, true);
      return { ok: true, ms: this.sim.S.ms, hash: this.sim.hash(), tally: tally(this.sim.S) };
    }
    if (op === 'save' && this.env.DEV === '1') return { ok: true, ms: this.sim.S.ms, text: this.sim.save() };
    // (DEV only: build 67's measures of the object's memory, server/test/cost.mjs and the handover: a world kept elsewhere,
    // fetched from the address given, opened here as a world brought back is, paused, and kept)
    if (op === 'load' && this.env.DEV === '1') {
      const r = await fetch(String(args.url)); if (!r.ok) return { ok: false, why: `fetch ${r.status}` };
      const text = await r.text(); this.sim = createSim({ state: text }); this.sim.listen(false);
      this.v.state = 'paused'; this.v.anchorMs = this.sim.S.ms; this.keepMeta('valley', this.v);
      const kept = await this.keep(false, true);
      return { ok: true, ms: this.sim.S.ms, people: this.sim.S.people.length, kept: !!kept, size: text.length, box: this.sim.S.land.box || null };
    }
    if (op === 'stream') { const n = Number.isInteger(args.n) ? Math.max(1, Math.min(500, args.n)) : 50; return { ok: true, rows: this.sql.exec('SELECT ms, kind, data FROM stream WHERE epoch = ? ORDER BY ms DESC, kind LIMIT ?', this.v.epoch, n).toArray() }; }
    return { ok: false, why: 'unknown' };
  }
}
