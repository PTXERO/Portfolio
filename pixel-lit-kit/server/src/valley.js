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
// What it keeps: the world, its snapshot, the stream (the tallies and hashes of the hours, and later the presses), and
// its own counts. It keeps nothing about a visitor: an address is hashed in memory with a salt made at random each UTC
// day and never written anywhere, only to count connections; the anonymous id a page sends is held in memory while its
// connection is open, and nowhere else.
import { DurableObject } from 'cloudflare:workers';
import { createSim } from '../../demo/saga/sim.js?b=42';
import { MS } from '../../demo/saga/clock.js?b=42';
import { tally, nextHour } from '../../demo/saga/tally.js?b=42';
import { hashText } from '../../demo/saga/stats.js?b=42';
import { parse, LIMITS, windowCounter, utcDay } from './proto.js';

const DAYMS = 24 * MS;
const PART = 512 * 1024;                     // a snapshot is kept and sent in parts of at most this many bytes
const KEEP_STREAM = 2000;                    // rows of the stream kept (a week of hours and more)

const gzip = async (text) => new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const gunzip = async (bytes) => new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
const yield0 = () => new Promise((r) => setTimeout(r, 0));          // (lets the clock move on: in workerd time stands still between I/O)
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export class Valley extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS snap (part INTEGER PRIMARY KEY, data BLOB NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS stream (ms INTEGER NOT NULL, kind TEXT NOT NULL, epoch INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (epoch, ms, kind))');
    this.sim = null; this.v = null; this.snapMeta = null; this.snapParts = null; this.busy = false; this.restored = null;
    this.salt = null; this.joins = windowCounter(600000); this.asks = windowCounter(600000);
    this.cost = [];                         // the last alarms: how long each took and how much world it lived (for the status)
    this.lastTally = null;
    const day = this.meta('day'); this.day = day && day.d === utcDay(Date.now()) ? day : { d: utcDay(Date.now()), n: 0 };
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));     // (a page's keep-alive: answered without waking, and not charged)
    ctx.blockConcurrencyWhile(async () => { if (!(await ctx.storage.getAlarm())) await ctx.storage.setAlarm(Date.now() + 1000); });
  }

  // --- settings --------------------------------------------------------------------------------------------------------
  get pace() { return this.v ? this.v.pace : 12; }
  conf(k, d) { const v = Number(this.env[k]); return Number.isFinite(v) && v > 0 ? v : d; }
  limit(k) { return this.conf(`LIMIT_${k.toUpperCase()}`, LIMITS[k]); }
  meta(k) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
  setMeta(k, v) { this.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', k, JSON.stringify(v)); }

  // The day's count of requests this object has handled (alarms included; an incoming WebSocket message is a twentieth,
  // as the Free plan counts it). Over the day's cap the valley rests: no new watcher, no status, until 00:00 UTC.
  spend(n = 1) { const d = utcDay(Date.now()); if (d !== this.day.d) this.day = { d, n: 0 }; this.day.n += n; }
  get resting() { return utcDay(Date.now()) === this.day.d && this.day.n >= this.limit('dayRequests'); }

  // The address of whoever is asking, hashed with today's salt (made at random in memory, never kept): for counting only.
  async hashIp(ip) {
    const d = utcDay(Date.now());
    if (!this.salt || this.salt.d !== d) this.salt = { d, s: crypto.getRandomValues(new Uint8Array(32)) };
    const data = new Uint8Array([...this.salt.s, ...new TextEncoder().encode(String(ip || '-').slice(0, 64))]);
    return hex(await crypto.subtle.digest('SHA-256', data)).slice(0, 24);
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
        this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', S.ms, 'tally', this.v.epoch, t);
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
      for (const ws of this.ctx.getWebSockets()) { const at = ws.deserializeAttachment(); if (at && at.id) this.sendWorld(ws, 'hi'); }      // (those who waited while it grew)
    }
    return { lived: S.ms - m0, hours, kept, took: Date.now() - t0, behind: this.goal() - S.ms };
  }
  // Keep the world: the snapshot replaced whole, with its hash, in one transaction.
  async keep(first = false) {
    const S = this.sim.S, text = this.sim.save(), bytes = await gzip(text), h = hashText(text);
    const parts = []; for (let i = 0; i < bytes.length; i += PART) parts.push(bytes.slice(i, i + PART));
    const sm = { epoch: this.v.epoch, ms: S.ms, hash: h, tally: tally(S), parts: parts.length, size: text.length, gz: bytes.length, at: Date.now() };
    this.ctx.storage.transactionSync(() => {
      if (first) this.sql.exec('DELETE FROM stream WHERE epoch <= ?', this.v.epoch);      // (a new valley, or another seed tried: its stream begins empty)
      this.sql.exec('DELETE FROM snap');
      parts.forEach((p, i) => this.sql.exec('INSERT INTO snap (part, data) VALUES (?, ?)', i, p));
      this.setMeta('snap', sm); this.setMeta('day', this.day);
      this.sql.exec('INSERT OR REPLACE INTO stream (ms, kind, epoch, data) VALUES (?, ?, ?, ?)', S.ms, 'kept', this.v.epoch, h);
    });
    this.snapMeta = sm; this.snapParts = parts;
    const n = this.sql.exec('SELECT COUNT(*) AS n FROM stream').one().n;
    if (n > KEEP_STREAM + 200) this.sql.exec('DELETE FROM stream WHERE rowid IN (SELECT rowid FROM stream ORDER BY epoch, ms LIMIT ?)', n - KEEP_STREAM);
  }

  // --- the alarm: the world lives on ---------------------------------------------------------------------------------
  async alarm() {
    if (this.busy) { await this.ctx.storage.setAlarm(Date.now() + 1000); return; }
    this.busy = true; this.spend();
    try {
      await this.ensure();
      const slice = this.conf('SLICE_MS', 5000);
      const r = this.v.state === 'paused' ? { lived: 0, hours: 0, took: 0, behind: 0 } : await this.live(slice);
      this.cost.push({ at: Date.now(), took: r.took, lived: r.lived, hours: r.hours, kept: !!r.kept, people: this.sim.S.people.length }); if (this.cost.length > 30) this.cost.shift();
      this.closeSilent();
      this.broadcast(this.tick());
      const tick = this.conf('TICK_MS', 10000), wait = this.v.state === 'growing' || r.behind > tick * this.pace ? 500 : tick;
      await this.ctx.storage.setAlarm(Date.now() + wait);
    } catch (e) {
      console.log(`alarm failed: ${e && e.message}`);
      await this.ctx.storage.setAlarm(Date.now() + 30000);
    } finally { this.busy = false; }
  }
  tick() {
    const v = this.v, S = this.sim.S;
    return { t: 'tick', st: v.state, ms: S.ms, at: Date.now(), pace: v.state === 'live' ? v.pace : 0, h: this.lastTally, w: this.ctx.getWebSockets().length, ...(v.state === 'growing' ? { lead: v.lead } : {}) };
  }
  broadcast(m) { const s = JSON.stringify(m); for (const ws of this.ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (a && a.id) try { ws.send(s); } catch { /* gone */ } } }
  // Connections that never said hello are let go.
  closeSilent() {
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (a && !a.id && now - a.at > LIMITS.helloWithinMs) try { ws.close(4008, 'No hello was said.'); } catch { /* gone */ } }
  }

  // --- requests from the front (src/worker.js) -------------------------------------------------------------------------
  async fetch(request) {
    this.spend();
    const url = new URL(request.url), ip = await this.hashIp(request.headers.get('x-ip'));
    if (url.pathname.endsWith('/status')) {
      if (this.resting) return json({ resting: true, why: 'The valley is resting until midnight (UTC): it has had as many visitors today as it can take for free.' }, 503, { 'x-resting': '1' });
      if (!this.asks.hit(ip, Date.now(), this.limit('statusPerIp'))) return json({ why: 'Too many asks from here; try again in a few minutes.' }, 429);
      await this.ensure();
      return json(this.status());
    }
    if (url.pathname.endsWith('/ws')) return this.join(request, ip);
    return json({ why: 'not here' }, 404);
  }
  status() {
    const v = this.v, S = this.sim.S, sm = this.snapMeta;
    return { valley: v.epoch, state: v.state, ms: S.ms, goal: this.goal(), pace: v.pace, people: S.people.length, villages: S.villages.filter((x) => x.pop > 0).length,
      lead: v.state === 'growing' ? { ms: v.lead, done: S.ms / v.lead } : null, watchers: this.ctx.getWebSockets().length,
      kept: sm ? { ms: sm.ms, hash: sm.hash, tally: sm.tally, size: sm.size, gz: sm.gz, parts: sm.parts } : null, tally: this.lastTally, restored: this.restored, seedsTried: v.tried || [],
      today: { requests: Math.round(this.day.n), cap: this.limit('dayRequests') }, cost: this.cost.slice(-10) };
  }
  async join(request, ip) {
    if (request.headers.get('upgrade') !== 'websocket') return json({ why: 'a WebSocket is expected' }, 426);
    const now = Date.now(), refuse = (code, why) => { const pair = new WebSocketPair(); pair[1].accept(); pair[1].close(code, why); return new Response(null, { status: 101, webSocket: pair[0] }); };
    if (this.resting) return refuse(4003, 'The valley is resting until midnight (UTC): it has had as many visitors today as it can take for free.');
    if (this.ctx.getWebSockets().length >= this.limit('watchers')) return refuse(4003, 'The valley is resting: as many people are watching as it can take. Try again soon.');
    if (this.ctx.getWebSockets(`ip:${ip}`).length >= this.limit('perIp')) return refuse(4029, 'Too many open from here.');
    if (!this.joins.hit(ip, now, this.limit('joinsPerIp'))) return refuse(4029, 'Too many joins from here; try again in a few minutes.');
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [`ip:${ip}`]);
    pair[1].serializeAttachment({ at: now, id: null, n: 0, w: now, bad: 0, snapAt: 0 });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  // --- what a watcher says -------------------------------------------------------------------------------------------
  async webSocketMessage(ws, raw) {
    this.spend(1 / 20);
    const a = ws.deserializeAttachment() || { at: Date.now(), n: 0, w: Date.now(), bad: 0, snapAt: 0 }, now = Date.now();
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
      return ws.send(JSON.stringify({ t: 'no', k: m.k, n: m.n, why: 'Powers on the shared valley are coming soon. Every press there must be checked by the server against allowances that everyone watching shares, and that is the next build.' }));
    }
  }
  // The valley as it is: how it stands now, then the kept snapshot in parts (binary), which the page lives on to now.
  sendWorld(ws, kind) {
    const v = this.v, S = this.sim.S, sm = this.snapMeta;
    const head = { t: kind, valley: v.epoch, st: v.state, ms: S.ms, at: Date.now(), pace: v.state === 'live' ? v.pace : 0, h: this.lastTally, w: this.ctx.getWebSockets().length,
      ...(v.state === 'growing' ? { lead: v.lead, began: v.began } : {}), snap: sm && v.state !== 'growing' ? { ms: sm.ms, hash: sm.hash, tally: sm.tally, parts: sm.parts, gz: sm.gz, size: sm.size } : null };
    try {
      ws.send(JSON.stringify(head));
      if (head.snap) for (const p of this.snapParts) ws.send(p);
    } catch { /* gone */ }
  }
  async webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch { /* closed */ } }
  async webSocketError() { /* the runtime closes it */ }

  // --- the owner (src/worker.js has checked the key) -----------------------------------------------------------------
  async owner(op, args = {}) {
    this.spend();
    while (this.busy) await new Promise((r) => setTimeout(r, 20));          // (never while an alarm is living the world)
    this.busy = true;
    try { await this.ensure(); return await this.ownerDo(op, args); } finally { this.busy = false; }
  }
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
      for (const ws of this.ctx.getWebSockets()) try { ws.close(4010, 'A new valley is beginning.'); } catch { /* gone */ }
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
    if (op === 'stream') return { ok: true, rows: this.sql.exec('SELECT ms, kind, data FROM stream WHERE epoch = ? ORDER BY ms DESC, kind LIMIT ?', this.v.epoch, Math.min(500, args.n || 50)).toArray() };
    return { ok: false, why: 'unknown' };
  }
}
