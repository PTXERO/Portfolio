// Emberwick Saga, the shared valley's server: the pools of Influence (src/influence.js says what a pool is and what
// may be asked of it). They live in the valley's own Durable Object (src/valley.js), in its SQLite storage, beside the
// accounts (src/ledger.js). It keeps exactly this, and nothing else:
//
//   pools    id (a device's: the keyed hash of its secret; an account's: "a:" and the account's id), its points, the
//            New York day its free points were last given, the day and count of its pretend ads, the keyed hash of an
//            ad ticket and when it was given, for an account the day and count of devices whose points joined it, for
//            a device the day and count of what it last handed to an account, and the New York days it was made and
//            last seen. A device's pool not seen for sixty days is deleted.
//   spends   per pool: the page's number for a press, the power, what it cost, the world's moment it landed at and the
//            New York day (the newest hundred per pool: a number cannot be spent twice, and an account can download its own)
//
// The day's presses are the valley's day (its `day.presses`), and a place's share of them is a per-place count (keyed
// hashes of addresses, kept for the day: src/valley.js). Nothing here writes a log line about anybody.
//
// Every check and every change of a pool happens in one synchronous stretch after the last await (the keyed hashes and
// the session are worked out first): two asks at once for the same pool cannot both see the same balance. A press takes
// its cost before the valley applies it, and gives it back if the valley does not act on it.
import { INFLUENCE as I, COSTS, NAMES, SAND_COST, etDay, etMidnightAfter, untilWords, checkPoolBody, adProof } from './influence.js';
import { keyed, makeId } from './accounts.js';

const answer = (status, body, headers = {}) => ({ status, body, headers });
const no = (status, why, extra = {}, headers = {}) => answer(status, { ok: false, why, ...extra }, headers);
const DAY = 86400000;

export const POOL_TABLES = `
  CREATE TABLE IF NOT EXISTS pools (id TEXT PRIMARY KEY, points INTEGER NOT NULL DEFAULT 0, free_day INTEGER NOT NULL DEFAULT 0, ad_day INTEGER NOT NULL DEFAULT 0, ads INTEGER NOT NULL DEFAULT 0,
    ad_ticket TEXT, ad_at INTEGER NOT NULL DEFAULT 0, merge_day INTEGER NOT NULL DEFAULT 0, merges INTEGER NOT NULL DEFAULT 0, gave_day INTEGER NOT NULL DEFAULT 0, gave_ads INTEGER NOT NULL DEFAULT 0,
    made_day INTEGER NOT NULL, seen_day INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS spends (pool TEXT NOT NULL, n INTEGER NOT NULL, power TEXT NOT NULL, cost INTEGER NOT NULL, ms INTEGER NOT NULL, day INTEGER NOT NULL, PRIMARY KEY (pool, n));`;

export class Pools {
  // v: the valley (its sql, storage, env, day counts, per-address counts, its world for presses); ledger: the accounts
  constructor(v, ledger) { this.v = v; this.ledger = ledger; this.sql = v.sql; try { this.sql.exec(POOL_TABLES); } catch (e) { if (!e.resting) throw e; } this.busy = new Set(); }
  limit(k) { const x = Number(this.v.env[`INFLUENCE_${k.toUpperCase()}`]); return Number.isFinite(x) && x > 0 ? x : I[k]; }
  get limits() { return Object.fromEntries(Object.keys(I).map((k) => [k, this.limit(k)])); }
  // The server's clock (the tests may move it, with DEV only: owner op `skew`). Never a page's.
  now() { return Date.now() + (this.v.env.DEV === '1' ? this.v.skew || 0 : 0); }
  row(id) { return this.sql.exec('SELECT * FROM pools WHERE id = ?', id).toArray()[0] || null; }
  put(p) {
    this.sql.exec(`INSERT OR REPLACE INTO pools (id, points, free_day, ad_day, ads, ad_ticket, ad_at, merge_day, merges, gave_day, gave_ads, made_day, seen_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      p.id, p.points, p.free_day, p.ad_day, p.ads, p.ad_ticket ?? null, p.ad_at, p.merge_day, p.merges, p.gave_day, p.gave_ads, p.made_day, p.seen_day);
    this.v.wrote(1);
  }
  fresh(id, d) { return { id, points: 0, free_day: 0, ad_day: 0, ads: 0, ad_ticket: null, ad_at: 0, merge_day: 0, merges: 0, gave_day: 0, gave_ads: 0, made_day: d, seen_day: d }; }
  // today's pretend ads (a clock that went back does not start a new day: the later of the two days is kept)
  adsToday(p, d) { return p.ad_day >= d ? p.ads : 0; }

  // --- the one door: the front Worker hands every pool ask here (through the valley) ------------------------------------
  // handle({ op, body, token, who, whoPrev }) -> { status, body, headers }. The front has checked the body's size and shape;
  // `token` is a session token's shape, or null (no account: the device's own pool).
  async handle({ op, body, token, who, whoPrev }) {
    const v = this.v, day = v.today(), pepper = this.ledger.pepper;
    day.n++;
    if (!pepper) return no(404, 'Influence is not open yet.');
    if (v.resting) return no(503, 'The valley is resting until midnight (UTC), and Influence with it.', {}, v.restingHeaders());
    if (v.acctResting) return no(503, 'Influence is resting until midnight (UTC). The valley can still be watched.', {}, { 'x-accounts-resting': String(v.midnight()) });
    const bad = checkPoolBody(op, body); if (bad) return no(bad === 'unknown' ? 404 : 400, bad);
    // (hotfix 55) while the day's writes are spent, nothing that must be kept is taken (a spend, sand, an ad's point, a pool
    // made): the answer says so (why 'resting'); the pool can still be looked at as it was last kept
    const writes = v.writesOk();
    if (!writes && op !== 'pool') return v.restingAnswer();
    const share = v.counter(who, 'acct');
    if ((share.n || 0) >= this.ledger.limit('acctPerIp')) return no(429, 'Too many asks from here today.', {}, { 'retry-after': String(Math.ceil((v.midnight() - Date.now()) / 1000)), 'x-limited-until': String(v.midnight()) });
    const g = v.charge(who); if (g) return g;
    share.n = (share.n || 0) + 1; v.touch(who, 'acct'); day.acct++;
    // Whose pool: worked out before anything is read, as every await is (the keyed hashes, the session).
    const devId = await keyed(pepper, 'pool', body.dev);
    let s = null, acct = null;
    if (token) {
      s = await this.ledger.session(token);
      if (!s) return no(401, 'Not signed in (or the session ran out). Sign in again with your recovery code; until then this device\'s own pool is used.');
      acct = this.ledger.account(s.account);
      if (!acct) return no(401, 'That account is gone.');
    }
    const id = s ? `a:${s.account}` : devId;
    const rateKey = `pool:${(await keyed(pepper, 'calls', id)).slice(0, 32)}`;
    const ticketHash = op === 'ad' && body.ticket ? await keyed(pepper, 'ad', body.ticket) : null;
    const newTicket = op === 'ad' && body.step === 'start' ? makeId() : null, newHash = newTicket ? await keyed(pepper, 'ad', newTicket) : null;
    if (op === 'press' || op === 'sand') await v.ensure();      // (the world in memory, before the synchronous stretch)
    // --- from here to the press's own wait, nothing is awaited: the pool is read, checked and written in one go ---------
    if (!v.limitHit(rateKey, 'pool', this.limit('asksPerPool'), 600000)) return no(429, 'Too many asks for this pool; wait a few minutes.', {}, { 'retry-after': '600' });
    const now = this.now(), d = etDay(now);
    let p = this.row(id), made = false;
    if (!writes) return p ? answer(200, { ok: true, pool: this.view(p, now, s), granted: 0, merged: null, made: false, writes: 'paused', until: v.restingAnswer().body.until }) : v.restingAnswer();
    if (!p) {
      if (op !== 'pool') return no(404, 'No pool here yet: open the pool first.');
      if (!s && !v.limitHit(who, 'pools', this.limit('newPoolsPerIp'), DAY, whoPrev)) return no(429, 'Enough new pools from this place today. Influence is kept per device: clearing this site\'s data starts an empty one.', {}, { 'retry-after': '86400' });
      p = this.fresh(id, d); made = true;
    }
    let merged = null;
    if (s) merged = this.merge(p, devId, d);
    let granted = 0;
    if (d > p.free_day) { granted = Math.max(0, Math.min(this.limit('cap'), p.points + this.limit('freePerDay')) - p.points); p.points += granted; p.free_day = d; }
    if (made || granted || merged || p.seen_day !== d) { p.seen_day = Math.max(p.seen_day, d); this.put(p); }
    const name = acct ? acct.name : '';
    if (op === 'pool') return answer(200, { ok: true, pool: this.view(p, now, s), granted, merged, made });
    if (op === 'ad') return this.ad(p, body, ticketHash, [newTicket, newHash], now, d, s);
    if (op === 'sand') return this.sand(p, body, now, d, s, acct, rateKey);
    return this.press(p, body, now, d, s, acct, name, who, rateKey);
  }

  // What the page is told of a pool: its points, the cap, the day's free points and ads, when the day turns, the costs.
  view(p, now, s) {
    const d = etDay(now), next = etMidnightAfter(now);
    return { points: p.points, cap: this.limit('cap'), whose: s ? 'account' : 'device', free: { n: this.limit('freePerDay'), today: p.free_day >= d }, ads: { today: this.adsToday(p, d), max: this.limit('adsPerDay'), ms: this.limit('adMs'), points: this.limit('adPoints') }, nextDay: next, costs: COSTS };
  }

  // A device's points joining the account it has signed in to (the merge rule, README build 52): the device's points are
  // added to the account's, up to the cap; the same day's free points are not given twice (if both had them today, the
  // device's three stay behind); the day's ads of both together count against the ten (ads over it bring no points);
  // the device's pool is emptied but kept, so it cannot have today's free points again; three devices a day at most may
  // join one account (a fourth keeps its points until tomorrow). Nothing links the device to the account afterwards.
  merge(a, devId, d) {
    const dv = this.row(devId); if (!dv) return null;
    const newAds = this.adsToday(dv, d) - (dv.gave_day === d ? dv.gave_ads : 0);
    const freeNew = dv.free_day >= d && dv.gave_day !== d;
    if (dv.points <= 0 && !freeNew && newAds <= 0) return null;
    const merges = a.merge_day === d ? a.merges : 0;
    if (merges >= this.limit('mergesPerDay')) return { moved: 0, later: true };
    let moved = dv.points;
    if (freeNew) { if (a.free_day >= d) moved -= Math.min(moved, this.limit('freePerDay')); else a.free_day = d; }
    const adsA = this.adsToday(a, d), over = Math.max(0, adsA + newAds - this.limit('adsPerDay'));
    moved -= Math.min(moved, over * this.limit('adPoints'));
    if (newAds > 0) { a.ads = Math.min(this.limit('adsPerDay'), adsA + newAds); a.ad_day = d; }
    const before = a.points; a.points = Math.min(this.limit('cap'), a.points + moved);
    a.merge_day = d; a.merges = merges + 1;
    dv.points = 0; dv.gave_ads = this.adsToday(dv, d); dv.gave_day = d;
    this.put(dv);
    return { moved: a.points - before };
  }

  // A pretend ad. 'start': a ticket (its keyed hash is kept with the time); 'done': with that ticket, no sooner than the
  // ad's length, a point. Ten a day; none while the pool is full.
  ad(p, { step }, ticketHash, [ticket, hash], now, d, s) {
    const ads = this.adsToday(p, d), max = this.limit('adsPerDay'), next = etMidnightAfter(now);
    if (step === 'start') {
      if (ads >= max) return no(429, `That is ${max} ads today, the most a day. More after midnight in New York, in ${untilWords(next - now)}.`, { pool: this.view(p, now, s), retryAt: next });
      if (p.points >= this.limit('cap')) return no(409, `Your pool is full (${this.limit('cap')}). Spend some first.`, { pool: this.view(p, now, s) });
      p.ad_ticket = hash; p.ad_at = now; this.put(p);              // (a ticket started again replaces the last)
      return answer(200, { ok: true, ticket, ms: this.limit('adMs'), pool: this.view(p, now, s) });
    }
    if (!ticketHash || !p.ad_ticket || ticketHash !== p.ad_ticket) return no(409, 'That ad was not started here (or it was ended already).', { pool: this.view(p, now, s) });
    const why = adProof({ started: p.ad_at, now, limits: this.limits });
    if (why) { if (now - p.ad_at > this.limit('adMaxMs')) { p.ad_ticket = null; p.ad_at = 0; this.put(p); } return no(409, why, { pool: this.view(p, now, s) }); }
    p.ad_ticket = null; p.ad_at = 0;                 // (a ticket is good once)
    if (ads >= max) { this.put(p); return no(429, `That is ${max} ads today, the most a day. More after midnight in New York, in ${untilWords(next - now)}.`, { pool: this.view(p, now, s), retryAt: next }); }
    const before = p.points;
    p.points = Math.min(this.limit('cap'), p.points + this.limit('adPoints')); p.ads = ads + 1; p.ad_day = Math.max(p.ad_day, d);
    this.put(p);
    return answer(200, { ok: true, granted: p.points - before, pool: this.view(p, now, s) });
  }

  // A press on the shared valley: its cost taken first, the valley asked to apply it, the cost given back if the valley
  // does not act on it. What comes of it (the moment it lands, its events, whether it acted, waits its turn, or found
  // nothing to answer) is the valley's.
  async press(p, { k, x, z, n }, now, d, s, acct, name, who, rateKey) {
    const v = this.v, day = v.today(), cost = COSTS[k], next = etMidnightAfter(now);
    if (this.sql.exec('SELECT 1 FROM spends WHERE pool = ? AND n = ?', p.id, n).toArray().length) return no(409, 'That press was already made.', { pool: this.view(p, now, s) });
    if (this.busy.has(p.id)) return no(409, 'Your last press is still landing; wait a moment.', { pool: this.view(p, now, s) });
    if (day.presses >= this.ledger.limit('pressesPerDay')) return no(429, 'The valley has had as many powers today as it can take. More after midnight (UTC).', { pool: this.view(p, now, s), retryAt: v.midnight() });
    if ((v.counter(who, 'presses').n || 0) >= this.ledger.limit('pressesPerIp')) return no(429, 'Enough powers from this place today.', { pool: this.view(p, now, s), retryAt: v.midnight() });
    if (p.points < cost) {
      const short = cost - p.points, free = this.limit('freePerDay'), adsLeft = this.limit('adsPerDay') - this.adsToday(p, d);
      const when = adsLeft >= short ? `Watch ${short === 1 ? 'a pretend ad' : `${short} pretend ads`}, or wait for the free points at midnight in New York (in ${untilWords(next - now)}).` : `Free points come at midnight in New York, in ${untilWords(next - now)}${short > free ? ` (${free} a day)` : ''}.`;
      return no(402, `${NAMES[k]} costs ${cost}; you have ${p.points}. ${when}`, { pool: this.view(p, now, s), short, retryAt: next });
    }
    if (!v.limitHit(rateKey, 'presses', this.limit('pressesPerPool'), 600000)) return no(429, 'That is enough powers for a few minutes.', { pool: this.view(p, now, s) });
    // taken now, in the same stretch as the checks
    p.points -= cost;
    try { v.tx(() => { this.put(p); this.sql.exec('INSERT INTO spends (pool, n, power, cost, ms, day) VALUES (?, ?, ?, ?, ?, ?)', p.id, n, k, cost, 0, d); }); }      // (all or nothing: hotfix 55)
    catch (e) { p.points += cost; throw e; }
    this.busy.add(p.id);
    let done;
    try { done = await v.godPress(k, x, z, name, !!s); } catch (e) { done = { ok: false, why: 'The valley could not take that just now.' }; console.log(`press failed: ${e && e.message}`); } finally { this.busy.delete(p.id); }
    const q = this.row(p.id) || p, giveBack = !done.ok || done.how === 'none';
    if (giveBack) { q.points = Math.min(this.limit('cap'), q.points + cost); this.put(q); }
    if (!done.ok) { this.sql.exec('DELETE FROM spends WHERE pool = ? AND n = ?', p.id, n); v.wrote(1); return no(409, done.why, { pool: this.view(q, this.now(), s), retryAt: done.retryAt || null, given: cost }); }
    const spent = giveBack ? 0 : cost;
    this.v.tx(() => {
      this.sql.exec('UPDATE spends SET cost = ?, ms = ? WHERE pool = ? AND n = ?', spent, done.ms, p.id, n);
      this.sql.exec('DELETE FROM spends WHERE pool = ? AND rowid NOT IN (SELECT rowid FROM spends WHERE pool = ? ORDER BY rowid DESC LIMIT ?)', p.id, p.id, this.limit('spendsKept'));
      if (acct) {
        this.sql.exec('INSERT INTO actions (account, n, power, ms, day, outcome) VALUES (?, ?, ?, ?, ?, ?)', acct.id, n, k, done.ms, day.d, JSON.stringify(done.events));
        this.sql.exec('INSERT INTO counts (account, power, n) VALUES (?, ?, 1) ON CONFLICT (account, power) DO UPDATE SET n = n + 1', acct.id, k);
        this.sql.exec('DELETE FROM actions WHERE account = ? AND id NOT IN (SELECT id FROM actions WHERE account = ? ORDER BY id DESC LIMIT ?)', acct.id, acct.id, this.ledger.limit('actionsKept'));
      }
      day.presses++;
    });
    const pr = v.counter(who, 'presses'); pr.n = (pr.n || 0) + 1; v.touch(who, 'presses');
    v.wrote(acct ? 4 : 2);
    return answer(200, { ok: true, k, cost: spent, given: giveBack ? cost : 0, how: done.how, no: done.no || '', ms: done.ms, seq: done.seq, events: done.events, landsIn: done.landsIn, pool: this.view(q, this.now(), s) });
  }

  // Sand for the Turning's glass (build 55): a point a grain. Everything in one synchronous stretch: the pool checked, the
  // valley asked whether its glass takes the sand (it says no, and why, when it is full, turning, or held by the three
  // days, or when the grains would not bring the Turning sooner), and only then the cost taken and the spend kept.
  sand(p, { g, n }, now, d, s, acct, rateKey) {
    const v = this.v, cost = g * SAND_COST, next = etMidnightAfter(now);
    if (this.sql.exec('SELECT 1 FROM spends WHERE pool = ? AND n = ?', p.id, n).toArray().length) return no(409, 'That was already added.', { pool: this.view(p, now, s) });
    if (p.points < cost) return no(402, `${g} grain${g === 1 ? '' : 's'} cost${g === 1 ? 's' : ''} ${cost}; you have ${p.points}. Free points come at midnight in New York, in ${untilWords(next - now)}.`, { pool: this.view(p, now, s), short: cost - p.points, retryAt: next });
    if (!v.limitHit(rateKey, 'presses', this.limit('pressesPerPool'), 600000)) return no(429, 'That is enough for a few minutes.', { pool: this.view(p, now, s) });
    const r = v.sandIn(p.id, g);
    if (!r.ok) return r.resting ? v.restingAnswer() : no(409, r.why, { pool: this.view(p, now, s), room: r.room ?? null });
    p.points -= cost; this.put(p);
    this.v.tx(() => {
      this.sql.exec('INSERT INTO spends (pool, n, power, cost, ms, day) VALUES (?, ?, ?, ?, ?, ?)', p.id, n, 'sand', cost, v.sim.S.ms, d);
      this.sql.exec('DELETE FROM spends WHERE pool = ? AND rowid NOT IN (SELECT rowid FROM spends WHERE pool = ? ORDER BY rowid DESC LIMIT ?)', p.id, p.id, this.limit('spendsKept'));
      if (acct) this.sql.exec('INSERT INTO counts (account, power, n) VALUES (?, ?, 1) ON CONFLICT (account, power) DO UPDATE SET n = n + 1', acct.id, 'sand');
    });
    v.wrote(acct ? 3 : 2);
    return answer(200, { ok: true, g, cost, seq: r.seq, sooner: r.sooner, glass: r.glass, pool: this.view(p, now, s) });
  }

  // --- an account's own (ledger.js: export and delete) ----------------------------------------------------------------
  ofAccount(id) {
    const p = this.row(`a:${id}`);
    return { pool: p ? { points: p.points, freeDay: p.free_day, adsDay: p.ad_day, ads: p.ads, madeDay: p.made_day, seenDay: p.seen_day, kept: 'New York days are counted from 1 January 1970' } : null,
      spends: this.sql.exec('SELECT n, power, cost, ms, day FROM spends WHERE pool = ? ORDER BY rowid', `a:${id}`).toArray() };
  }
  eraseAccount(id) {
    const n = this.sql.exec('SELECT COUNT(*) AS n FROM spends WHERE pool = ?', `a:${id}`).one().n + this.sql.exec('SELECT COUNT(*) AS n FROM pools WHERE id = ?', `a:${id}`).one().n;
    this.sql.exec('DELETE FROM spends WHERE pool = ?', `a:${id}`); this.sql.exec('DELETE FROM pools WHERE id = ?', `a:${id}`); this.sql.exec('DELETE FROM sand WHERE pool = ?', `a:${id}`);      // (build 55: its share of the glass's count of people, too)
    return n;
  }
  // device pools not seen for keepDays (the valley's first alarm of a UTC day)
  tidy() {
    const d = etDay(this.now()) - this.limit('keepDays');
    const old = this.sql.exec("SELECT id FROM pools WHERE id NOT LIKE 'a:%' AND seen_day < ?", d).toArray();
    for (const r of old) { this.sql.exec('DELETE FROM spends WHERE pool = ?', r.id); this.sql.exec('DELETE FROM pools WHERE id = ?', r.id); }
    if (old.length) this.v.wrote(old.length * 2);
    return old.length;
  }
  stats() { const one = (q) => this.sql.exec(q).one().n; return { pools: one('SELECT COUNT(*) AS n FROM pools'), accountPools: one("SELECT COUNT(*) AS n FROM pools WHERE id LIKE 'a:%'"), spends: one('SELECT COUNT(*) AS n FROM spends'), points: one('SELECT COALESCE(SUM(points), 0) AS n FROM pools') }; }
}
