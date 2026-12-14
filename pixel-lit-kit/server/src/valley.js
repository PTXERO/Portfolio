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
import { createSim } from '../../demo/saga/sim.js?b=42';
import { MS } from '../../demo/saga/clock.js?b=42';
import { tally, nextHour } from '../../demo/saga/tally.js?b=42';
import { hashText } from '../../demo/saga/stats.js?b=42';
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
const WORDS = { lightning: 'lightning', rain: 'rain', star: 'falling stars', bounty: 'bounty', wolves: 'wolves', stranger: 'new households', calm: 'calming of storms', warn: 'warnings', heal: 'help for the sick' };
const yield0 = () => new Promise((r) => setTimeout(r, 0));          // (lets the clock move on: in workerd time stands still between I/O)

export class Valley extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS snap (part INTEGER PRIMARY KEY, data BLOB NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS stream (ms INTEGER NOT NULL, kind TEXT NOT NULL, epoch INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (epoch, ms, kind))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS addr (who TEXT NOT NULL, k TEXT NOT NULL, d INTEGER NOT NULL, v TEXT NOT NULL, PRIMARY KEY (who, k))');
    this.ledger = new Ledger(this);
    this.pools = new Pools(this, this.ledger); this.ledger.pools = this.pools;
    this.skew = 0;                          // (DEV only: the tests move the pools' clock, owner op `skew`)
    this.sim = null; this.v = null; this.snapMeta = null; this.snapParts = null; this.busy = false; this.restored = null;
    this.addr = new Map(); this.dirty = new Set(); this.flushedAt = 0;      // per-address counts: read through, written behind
    this.cost = [];                         // the last alarms: how long each took and how much world it lived (for the status)
    this.lastTally = null;
    this.day = this.freshDay(this.meta('day'));
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));     // (a page's keep-alive: answered without waking, and not charged)
    ctx.blockConcurrencyWhile(async () => { if (!(await ctx.storage.getAlarm())) await ctx.storage.setAlarm(Date.now() + 1000); });
  }

  // --- settings --------------------------------------------------------------------------------------------------------
  get pace() { return this.v ? this.v.pace : 12; }
  conf(k, d) { const v = Number(this.env[k]); return Number.isFinite(v) && v > 0 ? v : d; }
  limit(k) { return this.conf(`LIMIT_${k.toUpperCase()}`, LIMITS[k]); }
  meta(k) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
  setMeta(k, v) { this.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', k, JSON.stringify(v)); }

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
    return d.a >= this.limit('dayRequests') || d.n >= this.limit('dayAll') || d.act / 1000 >= this.limit('dayActiveS') || d.rows >= this.limit('dayRows');
  }
  get acctResting() { return this.resting || this.today().acct >= this.ledger.limit('ledgerRequests'); }
  restingHeaders() { return { 'x-resting': String(this.midnight()) }; }
  wrote(n) { this.today().rows += n; }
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
  touch(who, k) { this.dirty.add(`${who}|${k}`); }
  limitHit(who, k, max, span, whoPrev = null) {
    const st = this.counter(who, k, whoPrev), r = hit(st, Date.now(), max, span);
    for (const x of Object.keys(st)) delete st[x];
    Object.assign(st, r.st); this.touch(who, k);
    return r.ok;
  }
  flush(force = false) {
    const now = Date.now();
    if (!this.dirty.size && !this.dayDirty) return;
    if (!force && now - this.flushedAt < 2000) return;
    const d = this.today().d, keys = [...this.dirty];
    this.dirty.clear(); this.dayDirty = false; this.flushedAt = now; this.wrote(keys.length + 1);
    this.ctx.storage.transactionSync(() => {
      for (const key of keys) { const st = this.addr.get(key); if (!st) continue; const i = key.lastIndexOf('|'); this.sql.exec('INSERT OR REPLACE INTO addr (who, k, d, v) VALUES (?, ?, ?, ?)', key.slice(0, i), key.slice(i + 1), d, JSON.stringify(st)); }
      this.setMeta('day', this.day);
    });
  }

  // --- the world -------------------------------------------------------------------------------------------------------
  // Make sure the world is in memory: brought back from the snapshot, or, if there is none, a new valley begun.
  ensure() { return this.sim ? Promise.resolve() : (this.ensuring ||= this.bringBack().finally(() => { this.ensuring = null; })); }
  async bringBack() {
    if (this.sim) return;
    this.v = this.meta('valley');
    if (!this.v) return this.begin({});
    const sm = this.meta('snap');
    if (!sm) return this.begin({ seed: this.v.seed, leadDays: (this.v.lead - 6 * MS) / DAYMS });      // (begun, but stopped before it was first kept)
    const parts = this.sql.exec('SELECT data FROM snap ORDER BY part').toArray().map((r) => new Uint8Array(r.data));
    const text = await gunzip(new Blob(parts));
    this.sim = createSim({ state: text }); this.sim.listen(false);
    const h = hashText(text), again = this.sim.hash();
    this.restored = { at: Date.now(), ms: this.sim.S.ms, hash: again, kept: sm.hash, ok: h === sm.hash && again === sm.hash };
    this.snapMeta = sm; this.snapParts = parts;
    console.log(`valley ${this.v.epoch} brought back at ${this.sim.S.ms}: ${this.restored.ok ? 'the same world' : 'NOT the same world'}`);
  }
  // A new valley from a fresh seed (or the one given), lived ahead to its lead before anybody sees it.
  async begin({ seed = 0, leadDays = 0, pace = 0, tried = null }) {
    const was = this.v || this.meta('valley');
    seed = seed || 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 2147483646);
    const lead = Math.round((leadDays || this.conf('LEAD_DAYS', 3 * 365)) * DAYMS);
    this.sim = createSim({ seed }); this.sim.listen(false);
    this.v = { epoch: (was ? was.epoch : 0) + (tried && was ? 0 : 1), seed, state: 'growing', lead: this.sim.S.ms + lead, pace: pace || (was ? was.pace : this.conf('PACE', 12)), anchorMs: 0, anchorAt: 0, began: tried && was ? was.began : Date.now(), tried: tried || [] };
    this.setMeta('valley', this.v);
    this.snapMeta = null; this.snapParts = null; this.lastTally = null;
    await this.keep(true);
    console.log(`valley ${this.v.epoch} begun: growing ${Math.round(lead / DAYMS)} days ahead`);
  }
  // The moment the world should be at now.
  goal(now = Date.now()) {
    const v = this.v;
    return v.state === 'growing' ? v.lead : v.state === 'paused' ? v.anchorMs : v.anchorMs + Math.max(0, Math.floor((now - v.anchorAt) * v.pace));
  }
  // Live the world toward its goal for at most `budget` ms of this machine's time, an hour of the world at most a stride
  // (each turn of the hour lands exactly on the hour, for the tally). Returns what it did.
  async live(budget) {
    const S = this.sim.S, t0 = Date.now(), m0 = S.ms; let hours = 0, kept = false;
    let goal = this.goal(t0);
    while (S.ms < goal) {
      const to = Math.min(goal, nextHour(S.ms));
      this.sim.stepMs(to - S.ms);
      if (S.ms % MS === 0) {                                     // the turn of an hour: its tally, and now and then the world kept
        hours++;
        const t = tally(S); this.lastTally = [S.ms, t];
        this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', S.ms, 'tally', this.v.epoch, t); this.wrote(1);
        const every = this.v.state === 'growing' ? 60000 : 300000;
        if (!this.snapMeta || Date.now() - this.snapMeta.at >= every) { await this.keep(); kept = true; }
        if (this.v.state === 'growing' && S.ms >= this.v.lead) break;
      }
      await yield0();
      if (Date.now() - t0 >= budget) break;
      if (this.v.state === 'live') goal = this.goal();
    }
    // A valley that has emptied, or opens with too few to watch (a fresh seed can die out), is not opened: another seed
    // is tried in its place, up to five times, and the reason is kept with the valley (v.tried).
    const few = this.conf('OPEN_PEOPLE', 10);
    if (this.v.state === 'growing' && (S.people.length === 0 || (S.ms >= this.v.lead && S.people.length < few)) && (this.v.tried || []).length < 5) {
      const why = { seed: this.v.seed, day: Math.floor((S.ms - 6 * MS) / DAYMS), people: S.people.length, why: S.people.length ? `only ${S.people.length} alive when it was to open (fewer than ${few})` : 'everyone had died' };
      console.log(`valley ${this.v.epoch}: seed ${why.seed} not opened: ${why.why} on day ${why.day}; another seed is tried`);
      const tried = [...(this.v.tried || []), why], lead = (this.v.lead - 6 * MS) / DAYMS;
      await this.begin({ leadDays: lead, tried });
      return { lived: 0, hours, kept: true, took: Date.now() - t0, behind: this.goal() - this.sim.S.ms };
    }
    if (this.v.state === 'growing' && S.ms >= this.v.lead) {
      this.v.state = 'live'; this.v.anchorMs = S.ms; this.v.anchorAt = Date.now(); this.setMeta('valley', this.v);
      await this.keep(); kept = true;
      console.log(`valley ${this.v.epoch} opened at ${S.ms}`);
      for (const ws of this.watchers()) { const at = ws.deserializeAttachment(); if (at && at.id) this.sendWorld(ws, 'hi'); }      // (those who waited while it grew)
    }
    return { lived: S.ms - m0, hours, kept, took: Date.now() - t0, behind: this.goal() - S.ms };
  }
  // Keep the world: the snapshot replaced whole, with its hash, in one transaction.
  async keep(first = false) {
    const S = this.sim.S, text = this.sim.save(), bytes = await gzip(text), h = hashText(text);
    const parts = []; for (let i = 0; i < bytes.length; i += PART) parts.push(bytes.slice(i, i + PART));
    const sm = { epoch: this.v.epoch, ms: S.ms, hash: h, tally: tally(S), parts: parts.length, size: text.length, gz: bytes.length, at: Date.now(), gods: this.v.gods || 0 };
    this.ctx.storage.transactionSync(() => {
      if (first) this.sql.exec('DELETE FROM stream WHERE epoch <= ?', this.v.epoch);      // (a new valley, or another seed tried: its stream begins empty)
      this.sql.exec('DELETE FROM snap');
      parts.forEach((p, i) => this.sql.exec('INSERT INTO snap (part, data) VALUES (?, ?)', i, p));
      this.setMeta('snap', sm); this.setMeta('day', this.day);
      this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', S.ms, 'kept', this.v.epoch, h);
    });
    this.snapMeta = sm; this.snapParts = parts; this.wrote(parts.length + 3);
    const n = this.sql.exec('SELECT COUNT(*) AS n FROM stream').one().n;
    if (n > KEEP_STREAM + 200) this.sql.exec('DELETE FROM stream WHERE rowid IN (SELECT rowid FROM stream ORDER BY epoch, ms LIMIT ?)', n - KEEP_STREAM);
  }

  // --- the alarm: the world lives on ---------------------------------------------------------------------------------
  async alarm() {
    const t0 = Date.now(), day = this.today(); day.n++; day.a++; this.wrote(1);
    if (this.busy) { await this.ctx.storage.setAlarm(Date.now() + 1000); return; }
    this.busy = true;
    try {
      await this.ensure();
      const slice = this.conf('SLICE_MS', 5000);
      const r = this.v.state === 'paused' ? { lived: 0, hours: 0, took: 0, behind: 0 } : await this.live(slice);
      this.cost.push({ at: Date.now(), took: r.took, lived: r.lived, hours: r.hours, kept: !!r.kept, people: this.sim.S.people.length }); if (this.cost.length > 30) this.cost.shift();
      this.closeSilent();
      this.broadcast(this.tick());
      if (this.cleaned !== day.d) { this.cleaned = day.d; this.sql.exec('DELETE FROM addr WHERE d < ?', day.d - 1); this.pools.tidy(); }      // (yesterday's are kept a day, for CARRY)
      this.flush(true);
      const tick = this.conf('TICK_MS', 10000), wait = this.v.state === 'growing' || r.behind > tick * this.pace ? 500 : tick;
      await this.ctx.storage.setAlarm(Date.now() + wait);
    } catch (e) {
      console.log(`alarm failed: ${e && e.message}`);
      await this.ctx.storage.setAlarm(Date.now() + 30000);
    } finally { this.busy = false; this.spent(t0, 30); }
  }
  tick() {
    const v = this.v, S = this.sim.S;
    return { t: 'tick', st: v.state, ms: this.shownMs(), at: Date.now(), pace: v.state === 'live' ? v.pace : 0, h: this.lastTally, w: this.watchers().length, ...(v.state === 'growing' ? { lead: v.lead } : {}) };
  }
  // The moment the watchers are told the world is at: never past where it should be by now (a press lives the server's
  // world a few seconds ahead, to the moment it lands; the pages are not hurried there with it).
  shownMs() { const S = this.sim.S; return this.v.state === 'live' ? Math.min(S.ms, Math.max(this.goal(), this.v.anchorMs)) : S.ms; }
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
      if (url.pathname.endsWith('/status')) {
        if (this.resting) return json({ resting: true, why: 'The valley is resting until midnight (UTC): it has had as many visitors today as it can take for free.' }, 503, this.restingHeaders());
        if (!this.limitHit(who, 'status', this.limit('statusPerIp'), 600000)) return json({ why: 'Too many asks from here; try again in a few minutes.' }, 429);
        const g = this.charge(who); if (g) return json(g.body, g.status, g.headers);
        await this.ensure();
        return json(this.status());
      }
      if (url.pathname.endsWith('/ws')) return this.join(request, who);
      return json({ why: 'not here' }, 404);
    } finally { this.spent(t0, 5); this.flush(); }
  }
  // An Influence ask, from the front (src/pools.js does it).
  async influence(ask) {
    const t0 = Date.now();
    try { return await this.pools.handle(ask); } finally { this.spent(t0, 5); this.flush(); }
  }
  // An account ask, from the front (src/ledger.js does it).
  async account(ask) {
    const t0 = Date.now();
    try { return await this.ledger.handle(ask); } finally { this.spent(t0, 5); this.flush(); }
  }
  status() {
    const v = this.v, S = this.sim.S, sm = this.snapMeta;
    return { valley: v.epoch, state: v.state, ms: S.ms, goal: this.goal(), pace: v.pace, people: S.people.length, villages: S.villages.filter((x) => x.pop > 0).length,
      lead: v.state === 'growing' ? { ms: v.lead, done: S.ms / v.lead } : null, watchers: this.watchers().length,
      kept: sm ? { ms: sm.ms, hash: sm.hash, tally: sm.tally, size: sm.size, gz: sm.gz, parts: sm.parts } : null, tally: this.lastTally, restored: this.restored, seedsTried: v.tried || [],
      cost: this.cost.slice(-10) };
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
    try { return await this.message(ws, raw); } finally { this.spent(t0, 2); this.flush(); }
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
    const head = { t: kind, valley: v.epoch, st: v.state, ms: this.shownMs(), at: Date.now(), by: this.callersRecent(), pace: v.state === 'live' ? v.pace : 0, h: this.lastTally, w: this.watchers().length,
      ...(v.state === 'growing' ? { lead: v.lead, began: v.began } : {}), snap: sm && v.state !== 'growing' ? { ms: sm.ms, hash: sm.hash, tally: sm.tally, parts: sm.parts, gz: sm.gz, size: sm.size, gods: sm.gods || 0 } : null };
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
    if (op === 'skew' && this.env.DEV === '1') {                // (the tests: the pools' clock moved, as a clock trick would)
      const ms = args.ms; if (!(Number.isInteger(ms) && Math.abs(ms) <= 400 * 86400000)) return { ok: false, why: 'ms within 400 days' };
      this.skew = ms; return { ok: true, skew: ms };
    }
    if (op === 'day') return { ok: true, today: { ...day, act: Math.round(day.act), activeS: Math.round(day.act / 1000), gbs: Math.round(day.act / 1000 * 0.128 * 10) / 10 }, caps: { dayRequests: this.limit('dayRequests'), dayAll: this.limit('dayAll'), dayPerPrefix: this.limit('dayPerPrefix'), dayActiveS: this.limit('dayActiveS'), dayRows: this.limit('dayRows') }, resting: this.resting, acctResting: this.acctResting };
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
  async godPress(power, x, z, name, account = null) {
    while (this.busy) await sleep(20);
    this.busy = true;
    try {
      await this.ensure();
      if (this.v.state === 'growing') return { ok: false, why: 'The valley is not open yet.' };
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
      this.sim.god(power, x, z);
      const after = this.sim.hand()[power], events = S.events.filter((e) => e.id >= n0).map((e) => e.id);
      this.v.gods = (this.v.gods || 0) + 1; this.setMeta('valley', this.v);
      const g = { t: 'god', seq: this.v.gods, ms: S.ms, k: power, x, z, by: name || '', ev: events };
      this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', S.ms, `god${g.seq}`, this.v.epoch, JSON.stringify({ seq: g.seq, k: power, x, z, how: after.how, ev: events, account: !!account }));
      for (const ev of events) this.sql.exec('INSERT OR REPLACE INTO callers (event, account, name) VALUES (?, ?, ?)', ev, account, name || '');
      this.wrote(1 + events.length);
      await this.keep();
      this.broadcast(g);
      return { ok: true, ms: S.ms, seq: g.seq, events, how: after.how, no: after.no || '', landsIn: pace ? Math.round((S.ms - goal) / pace) : 0 };
    } finally { this.busy = false; }
  }
  // Live the world exactly to a moment, taking the tally at each turn of the hour as live() does.
  stepTo(ms) {
    while (this.sim.S.ms < ms) {
      this.sim.stepMs(Math.min(ms, nextHour(this.sim.S.ms)) - this.sim.S.ms);
      const S = this.sim.S;
      if (S.ms % MS === 0) { const t = tally(S); this.lastTally = [S.ms, t]; this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', S.ms, 'tally', this.v.epoch, t); this.wrote(1); }
    }
  }
  // who called the latest presses (event id, name; '' for a device without an account), for a page sent the valley
  callersRecent() { return this.sql.exec('SELECT event, name FROM callers ORDER BY event DESC LIMIT 60').toArray().map((r) => [r.event, r.name]); }
  async ownerDo(op, args) {
    if (op === 'pace') {
      const pace = args.pace;
      if (!(Number.isFinite(pace) && pace >= 0 && pace <= 120)) return { ok: false, why: 'pace is 0 (paused) to 120' };
      if (this.v.state === 'growing') { this.v.pace = pace || this.v.pace; this.setMeta('valley', this.v); return { ok: true, pace: this.v.pace }; }
      const r = await this.live(this.conf('SLICE_MS', 5000));          // up to now at the old pace first
      if (pace === 0) { this.v.state = 'paused'; this.v.anchorMs = this.sim.S.ms; }
      else { if (this.v.state === 'paused') this.v.state = 'live'; this.v.pace = pace; this.v.anchorMs = this.sim.S.ms; this.v.anchorAt = Date.now(); }
      this.setMeta('valley', this.v); await this.keep();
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
    if (op === 'keep') { await this.keep(); return { ok: true, ms: this.sim.S.ms, hash: this.snapMeta.hash }; }
    if (op === 'hash') return { ok: true, seed: this.v.seed, valley: this.v.epoch, ms: this.sim.S.ms, hash: this.sim.hash(), tally: tally(this.sim.S), state: this.v.state };
    if (op === 'to' && this.env.DEV === '1') {                  // (the tests: paused, and lived exactly to a moment)
      const ms = args.ms; if (!(Number.isInteger(ms) && ms >= this.sim.S.ms && ms - this.sim.S.ms <= 30 * DAYMS)) return { ok: false, why: 'a later moment, within 30 days' };
      this.v.state = 'paused'; this.v.anchorMs = ms; this.setMeta('valley', this.v);
      while (this.sim.S.ms < ms) { this.sim.stepMs(Math.min(ms, nextHour(this.sim.S.ms)) - this.sim.S.ms); if (this.sim.S.ms % MS === 0) this.lastTally = [this.sim.S.ms, tally(this.sim.S)]; }
      await this.keep();
      return { ok: true, ms: this.sim.S.ms, hash: this.sim.hash(), tally: tally(this.sim.S) };
    }
    if (op === 'save' && this.env.DEV === '1') return { ok: true, ms: this.sim.S.ms, text: this.sim.save() };
    if (op === 'stream') { const n = Number.isInteger(args.n) ? Math.max(1, Math.min(500, args.n)) : 50; return { ok: true, rows: this.sql.exec('SELECT ms, kind, data FROM stream WHERE epoch = ? ORDER BY ms DESC, kind LIMIT ?', this.v.epoch, n).toArray() }; }
    return { ok: false, why: 'unknown' };
  }
}
