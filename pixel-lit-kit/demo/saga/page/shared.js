// Emberwick Saga, the page: the shared valley's link to the server (build: the shared valley). Loaded only when the
// page is opened as the shared valley (saga.html?valley=shared); My valley never asks for it.
//
// The server lives the shared world. This page is sent the world as the server last kept it (its snapshot, gzipped) and
// lives its own copy on from there, in step with the server's clock: at each tick the server says the moment its world
// is at, and the page's copy follows that moment, so phone and desktop show the same moment. At each turn of the hour
// both take the world's tally (demo/saga/tally.js); where the page's differs from the server's (a different engine can
// differ in the last bit of an angle), the page asks for the valley again.
//
// What the page sends: a hello with an anonymous id made at random in this browser (kept in localStorage; nothing else is
// in it, and it is never counted for anything: Influence has its own device secret, demo/valley/influence.js), now and then "send the valley
// again", and a keep-alive every 30 s while the page is being looked at. Before each connection it asks the server for a
// join ticket (an empty POST). Nothing else about the visitor: no cookie, no name, no address of theirs beyond what any
// connection carries. It talks to the server only over wss:// and https:// (ws:// and http:// only to this machine,
// for the tests).
//
// Presses (build 52): a press on the shared valley is made over https (POST /i/press, demo/valley/influence.js), never
// over this connection. The server applies it at a moment of its own choosing a few seconds ahead and tells every page
// {t:'god', seq, ms, k, x, z, by, ev}; each page applies it to its own copy at that very moment (follow, below), so the
// copies stay the server's world. A snapshot says how many presses it holds (snap.gods): those are not applied again.
// A press told too late to apply (the page's copy already past its moment) asks for the valley again.
//
// The real clock and the Turning (build 55): a valley on the real clock says so in every head and tick (clock 'et', its
// glass, a Turning under way, the last Turnings; demo/saga/realclock.js). While it is turning the page's copy stands
// still where the Turning began ({t:'turning'}); when it is done ({t:'turned'}) the server sends the valley a year on,
// which the page opens in place of its copy. Sand added to the glass by anyone is told as {t:'sand', g, glass}: so many
// grains, never who.
//
// The world the server sends is checked before it is opened: no more than the size it was announced at (and never more
// than 16 MB unzipped), its hash the one the server kept with it, and no markup (no < or >, and no \u escapes, which
// could hide them) in its text.
import { tally, nextHour, HOUR } from '../tally.js?b=59';

// The server's address. (Set at deploy: server/DEPLOY.md.) ?server= may name another only on this machine, for the tests.
export const SERVER = 'wss://emberwick-valley.ptxero.workers.dev';
const LOCAL = /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
export function serverUrl(query, here = location) {
  const ask = query.get('server');
  if (ask && LOCAL.test(ask) && /^(localhost|127\.0\.0\.1)$/.test(here.hostname)) return `${ask}/v/shared/ws`;
  return `${SERVER}/v/shared/ws`;
}
// The anonymous id: 16 random bytes, made here, never derived from anything about the visitor.
export function anonId() {
  const make = () => { const b = crypto.getRandomValues(new Uint8Array(16)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  try { let id = localStorage.getItem('emberwick-shared-id'); if (!/^[A-Za-z0-9_-]{22}$/.test(id || '')) { id = make(); localStorage.setItem('emberwick-shared-id', id); } return id; } catch { return make(); }
}
// The snapshot unzipped, but never past `max` bytes (a small gzip can unzip to gigabytes): null if it would.
export const MAX_SNAP = 16 * 1024 * 1024;
export async function gunzip(parts, max = MAX_SNAP) {
  const reader = new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip')).getReader(), dec = new TextDecoder();
  let n = 0, out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength; if (n > max) { try { await reader.cancel(); } catch { /* gone */ } return null; }
    out += dec.decode(value, { stream: true });
  }
  return out + dec.decode();
}
// The snapshot as sent, checked: its size, its hash, no markup. -> the text, or null. (hash: the sim's own hashText, handed
// in by the host, demo/saga.js, which holds the world: a page file does not reach into the simulation; test/reads.cjs)
export async function openSnap(parts, snap, hash) {
  if (typeof hash !== 'function' || !snap || !(snap.parts >= 1 && snap.parts <= 32) || parts.length !== snap.parts) return null;
  if (parts.reduce((a, p) => a + p.byteLength, 0) > MAX_SNAP) return null;
  const size = Number.isInteger(snap.size) && snap.size > 0 ? Math.min(snap.size, MAX_SNAP) : MAX_SNAP;
  let text = null; try { text = await gunzip(parts, size * 4); } catch { text = null; }
  if (!text || text.length !== snap.size) return null;
  if (/[<>]|\\u/.test(text)) return null;
  if (hash(text) !== snap.hash) return null;
  return text;
}
// The server's https address, from its wss one.
export const httpOf = (wsUrl) => wsUrl.replace(/^ws/, 'http').replace(/\/v\/shared\/ws$/, '');

// connect(url, on) -> link. on.world(text, head) a world to show (the first, or sent again); on.state(head) how the
// valley stands when there is no world to show yet (growing) or no connection (down, resting); on.tick(m); on.hash(text) the
// sim's hash of a world's text (stats.js hashText, from the host), without which no world sent is opened.
export function connect(url, on) {
  const id = anonId();
  let ws = null, head = null, parts = [], tick = null, wait = 2000, closedFor = null, alive = 0, pinger = 0, waitSeen = null;
  const theirs = new Map(), mine = new Map();                       // tallies by the hour: the server's, this page's
  let gods = [], applied = 0;                                       // presses told and not yet applied (by seq); the last applied
  const callers = new Map();                                        // event id -> who called it ('' a device without an account)
  let againAt = -Infinity, drift = 0, agreed = 0;
  const link = {
    id, get head() { return head; }, get tick() { return tick; }, closedFor: () => closedFor, drift: () => drift, agreed: () => agreed,
    // The moment the page's copy should be at now: the server's last moment, on by the time since at its pace; never
    // more than three ticks beyond what the server has said (if it goes quiet, the page waits for it).
    goal(now = performance.now()) {
      if (!tick || !tick.pace) return tick ? tick.ms : null;
      const ahead = Math.min((now - tick.recv) * tick.pace, 30000 * tick.pace);
      return Math.floor(tick.ms + Math.max(0, ahead));
    },
    // The page's own tally at an hour: compared with the server's when both are known.
    mine(ms, t) { mine.set(ms, t); trim(mine); compare(ms); },
    // Ask for the valley again (a drifted copy, or a page come back after a long while). The server answers at most
    // once a minute; meanwhile the page goes on with its own copy.
    again(why) { const now = performance.now(); if (now - againAt < 61000 || !ws || ws.readyState !== 1) return false; againAt = now; ws.send(JSON.stringify({ t: 'snap' })); link.why = why; return true; },
    // the next press told and not yet applied, if any; applying it (follow does, at its moment)
    nextGod() { return gods[0] || null; },
    takeGod(sim, g) {
      gods.shift(); if (g.seq <= applied) return;
      const n0 = sim.S.next; sim.god(g.k, g.x, g.z, g.w || 0); applied = g.seq;
      const ev = sim.S.events.filter((e) => e.id >= n0).map((e) => e.id);
      for (const id of ev) callers.set(id, g.by); trimCallers();
      on.god?.(g, ev);
    },
    missedGod(g) { gods.shift(); if (g.seq > applied) { link.why = 'press'; againAt = -Infinity; link.again('press'); } },
    callerOf(id) { return callers.has(id) ? callers.get(id) : null; },
    close() { closedFor = 'left'; clearInterval(pinger); if (waitSeen) document.removeEventListener('visibilitychange', waitSeen); try { ws?.close(1000); } catch { /* closed */ } },
  };
  const trimCallers = () => { if (callers.size > 400) for (const k of [...callers.keys()].sort((a, b) => a - b).slice(0, callers.size - 400)) callers.delete(k); };
  const trim = (m) => { if (m.size > 48) for (const k of [...m.keys()].sort((a, b) => a - b).slice(0, m.size - 48)) m.delete(k); };
  function compare(ms) {
    const a = theirs.get(ms), b = mine.get(ms); if (!a || !b) return;
    if (a === b) { drift = 0; agreed++; return; }
    drift++; on.drift?.(ms, a, b); link.again('drift');
  }
  const seen = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
  async function open() {
    closedFor = null; parts = []; head = null;
    // a join ticket first (made by the server's front for this address, good for two minutes)
    let t = null;
    try { const r = await fetch(`${httpOf(url)}/v/shared/ticket`, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); const j = await r.json(); if (r.ok && typeof j.t === 'string' && /^[0-9a-z.A-Z_-]{1,80}$/.test(j.t)) t = j.t; else if (r.status === 503) { closedFor = 'resting'; on.state?.({ st: 'resting', why: j.why || '' }); return later(300000); } } catch { t = null; }
    if (closedFor === 'left') return;
    if (!t) { closedFor = 'down'; on.state?.({ st: 'down', why: '' }); return later(); }
    try { ws = new WebSocket(`${url}?t=${encodeURIComponent(t)}`); } catch (e) { closedFor = 'down'; on.state?.({ st: 'down', why: String(e && e.message) }); return later(); }
    ws.binaryType = 'arraybuffer';
    // keep-alives only while the page is being looked at: a page left in a hidden tab is let go by the server after a few
    // minutes, and joins again when it is looked at
    ws.onopen = () => { wait = 2000; alive = performance.now(); ws.send(JSON.stringify({ t: 'hi', id })); clearInterval(pinger); pinger = setInterval(() => { if (ws.readyState === 1 && seen()) ws.send('ping'); }, 30000); };
    ws.onmessage = async (e) => {
      alive = performance.now();
      if (typeof e.data !== 'string') {                              // a part of the snapshot that the last head announced
        if (!head || !head.snap) return;
        parts.push(new Uint8Array(e.data));
        if (parts.length >= head.snap.parts) {
          const h = head, got = parts; parts = [];
          // (the world's own text never holds < or >: whatever does, or is larger than announced, or is not the world
          // whose hash the server kept, is not opened)
          const text = await openSnap(got, h.snap, on.hash);
          if (!text) { on.state?.({ st: 'bad', why: 'The valley sent could not be read.' }); return; }
          theirs.clear(); mine.clear(); if (h.h) theirs.set(h.h[0], h.h[1]);
          applied = Math.max(0, h.snap.gods || 0); gods = gods.filter((g) => g.seq > applied);
          if (Array.isArray(h.by)) for (const r of h.by) if (Array.isArray(r) && Number.isInteger(r[0]) && typeof r[1] === 'string') callers.set(r[0], r[1].slice(0, 40));
          trimCallers();
          tick = { ms: h.ms, pace: h.pace, recv: h.recv, st: h.st };
          on.world(text, h);
        }
        return;
      }
      if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hi' || m.t === 'snap') {
        head = m; m.recv = performance.now(); parts = [];
        if (!m.snap) { tick = { ms: m.ms, pace: 0, recv: performance.now(), st: m.st }; on.state?.(m); }
      } else if (m.t === 'tick') {
        if (head && head.snap && m.st === 'live') tick = { ms: m.ms, pace: m.pace, recv: performance.now(), st: m.st };
        else if ((m.st === 'paused' || m.st === 'turning') && tick) tick = { ms: m.ms, pace: 0, recv: performance.now(), st: m.st };
        if (m.h) { theirs.set(m.h[0], m.h[1]); trim(theirs); compare(m.h[0]); }
        if (!head || !head.snap) on.state?.(m);
        on.tick?.(m);
      } else if (m.t === 'god') {
        // (only what a press can be: a known shape, else it is not applied)
        if (Number.isInteger(m.seq) && m.seq > applied && Number.isInteger(m.ms) && typeof m.k === 'string' && /^[a-z]{2,12}$/.test(m.k) && Number.isFinite(m.x) && Number.isFinite(m.z) && !gods.some((g) => g.seq === m.seq)) {
          gods.push({ seq: m.seq, ms: m.ms, k: m.k, x: m.x, z: m.z, by: typeof m.by === 'string' ? m.by.slice(0, 40) : '', ...(Number.isInteger(m.w) && m.w > 0 ? { w: m.w } : {}) }); gods.sort((a, b) => a.seq - b.seq);
          on.told?.(gods[gods.length - 1]);
        }
      } else if (m.t === 'no') on.no?.(m);
      // (build 55) the Turning begins (the copy stands where it began), is done (the valley a year on follows), sand
      else if (m.t === 'turning' && Number.isInteger(m.from) && Number.isInteger(m.to)) { if (tick) tick = { ms: Math.min(tick.ms, m.from), pace: 0, recv: performance.now(), st: 'turning' }; on.turning?.(m); }
      else if (m.t === 'turned' && Number.isInteger(m.from) && Number.isInteger(m.to)) on.turned?.(m);
      else if (m.t === 'sand' && Number.isInteger(m.g) && m.glass && typeof m.glass === 'object') on.sand?.(m);
    };
    ws.onclose = (e) => {
      clearInterval(pinger);
      if (closedFor === 'left') return;
      // 4011: let go while nobody looked (joins again when looked at); 4012: two hours are up (joins again at once);
      // 4001: the ticket was old (another at once); 4014: made room for someone new (tries again in a minute)
      if (e.code === 4011 || e.code === 4012 || e.code === 4001) {
        closedFor = 'again';
        if (e.code === 4011 && !seen()) { waitSeen = () => { if (seen()) { document.removeEventListener('visibilitychange', waitSeen); waitSeen = null; if (closedFor !== 'left') open(); } }; document.addEventListener('visibilitychange', waitSeen); return; }
        return later(1000);
      }
      closedFor = e.code === 4003 ? 'resting' : e.code === 4010 ? 'new' : e.code === 4029 || e.code === 4014 ? 'busy' : 'down';
      on.state?.({ st: closedFor, why: e.reason || '' });
      later(e.code === 4003 ? 300000 : e.code === 4010 ? 1000 : e.code === 4014 ? 60000 : 0);
    };
  }
  function later(ms = 0) { const w = ms || wait; if (!ms) wait = Math.min(60000, wait * 2); setTimeout(() => { if (closedFor !== 'left') open(); }, w); }
  open();
  return link;
}

// Live the page's copy toward the link's goal for at most `budget` ms, an hour at most a stride so that each turn of the
// hour is landed on and tallied. `step(ms)` is the page's own (saga.js live: the sky is watched each stride).
// A press told by the server is applied when the copy reaches its moment (never stepped past: a stride ends there).
export function follow(sim, link, step, budget = 12) {
  const goal = link.goal(); if (goal == null) return 0;
  const t0 = performance.now(), m0 = sim.ms();
  for (;;) {
    const g = link.nextGod ? link.nextGod() : null;
    if (g && g.ms === sim.ms()) { link.takeGod(sim, g); continue; }
    if (g && g.ms < sim.ms()) { link.missedGod(g); continue; }
    if (sim.ms() >= goal || performance.now() - t0 >= budget) break;
    const ms = sim.ms(), to = Math.min(goal, nextHour(ms), ms + 60000, g ? g.ms : Infinity);
    step(to - ms);
    if (sim.ms() % HOUR === 0) link.mine(sim.ms(), tally(sim));
  }
  return sim.ms() - m0;
}

// What the shared valley's note says while there is no world to show (growing, resting, unreachable), and a way to
// My valley and to the privacy note. Plain text only (textContent): nothing the server sends becomes markup.
export function note(view) {
  const el = document.createElement('div'); el.className = 'svnote'; el.setAttribute('role', 'status');
  const p = document.createElement('p'), row = document.createElement('p');
  const mine = document.createElement('a'); mine.href = './saga.html'; mine.textContent = 'Open My valley';
  const priv = document.createElement('a'); priv.href = './privacy.html'; priv.textContent = 'What the server keeps';
  row.append(mine, ' · ', priv); el.append(p, row); view.append(el);
  return { set(t) { p.textContent = t; el.hidden = !t; }, remove() { el.remove(); } };
}
export function stateLine(m) {
  if (m.st === 'growing' && m.lead) {
    const done = Math.max(0, Math.min(1, (m.ms - 6 * HOUR) / (m.lead - 6 * HOUR))), years = (m.lead - 6 * HOUR) / (365 * 24 * HOUR);
    return `The shared valley is being lived ahead before anyone sees it: ${Math.round(done * 100)}% of its first ${years >= 1.5 ? `${Math.round(years)} years` : `${Math.round(years * 365)} days`}. This page opens it as soon as it is ready.`;
  }
  if (m.st === 'resting') return `${m.why || 'The valley is resting.'} My valley is here meanwhile.`;
  if (m.st === 'busy') return 'Too many pages are open to the shared valley from here. Close one and this page tries again.';
  if (m.st === 'new') return 'A new age is beginning in the shared valley. The age before is kept, and can still be opened.';
  if (m.st === 'turning') return 'The Turning: the shared valley is living a year in a moment.';
  if (m.st === 'bad') return m.why;
  if (m.st === 'down') return "The Valley can't be reached. We'll keep retrying to connect, in the meantime you can check out your private Valley.";
  return '';
}
