// Emberwick Saga, the page: the shared valley's link to the server (build: the shared valley). Loaded only when the
// page is opened as the shared valley (saga.html?valley=shared); My valley never asks for it.
//
// The server lives the shared world. This page is sent the world as the server last kept it (its snapshot, gzipped) and
// lives its own copy on from there, in step with the server's clock: at each tick the server says the moment its world
// is at, and the page's copy follows that moment, so phone and desktop show the same moment. At each turn of the hour
// both take the world's tally (demo/saga/tally.js); where the page's differs from the server's (a different engine can
// differ in the last bit of an angle), the page asks for the valley again.
//
// What the page sends: a hello with an anonymous id made at random in this browser (kept in localStorage so that a
// visitor's later presses can be counted against their own allowance; nothing else is in it), and now and then "send
// the valley again". Nothing else about the visitor: no cookie, no name, no address of theirs beyond what any
// connection carries. It talks to the server only over wss:// (ws:// only to this machine, for the tests).
import { tally, nextHour, HOUR } from '../tally.js?b=42';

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
const gunzip = async (parts) => new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).text();

// connect(url, on) -> link. on.world(text, head) a world to show (the first, or sent again); on.state(head) how the
// valley stands when there is no world to show yet (growing) or no connection (down, resting); on.tick(m).
export function connect(url, on) {
  const id = anonId();
  let ws = null, head = null, parts = [], tick = null, wait = 2000, closedFor = null, alive = 0, pinger = 0;
  const theirs = new Map(), mine = new Map();                       // tallies by the hour: the server's, this page's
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
    press(k, x, z, n) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'press', k, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, n })); },
    close() { closedFor = 'left'; clearInterval(pinger); try { ws?.close(1000); } catch { /* closed */ } },
  };
  const trim = (m) => { if (m.size > 48) for (const k of [...m.keys()].sort((a, b) => a - b).slice(0, m.size - 48)) m.delete(k); };
  function compare(ms) {
    const a = theirs.get(ms), b = mine.get(ms); if (!a || !b) return;
    if (a === b) { drift = 0; agreed++; return; }
    drift++; on.drift?.(ms, a, b); link.again('drift');
  }
  function open() {
    closedFor = null; parts = []; head = null;
    try { ws = new WebSocket(url); } catch (e) { closedFor = 'down'; on.state?.({ st: 'down', why: String(e && e.message) }); return later(); }
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => { wait = 2000; alive = performance.now(); ws.send(JSON.stringify({ t: 'hi', id })); clearInterval(pinger); pinger = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 30000); };
    ws.onmessage = async (e) => {
      alive = performance.now();
      if (typeof e.data !== 'string') {                              // a part of the snapshot that the last head announced
        if (!head || !head.snap) return;
        parts.push(new Uint8Array(e.data));
        if (parts.length === head.snap.parts) {
          const h = head, got = parts; parts = [];
          let text = null;
          try { text = await gunzip(got); } catch { text = null; }
          // (the world's own text never holds < or >: whatever does is not the world, and is not shown)
          if (!text || /[<>]/.test(text)) { on.state?.({ st: 'bad', why: 'The valley sent could not be read.' }); return; }
          theirs.clear(); mine.clear(); if (h.h) theirs.set(h.h[0], h.h[1]);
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
        else if (m.st === 'paused' && tick) tick = { ms: m.ms, pace: 0, recv: performance.now(), st: m.st };
        if (m.h) { theirs.set(m.h[0], m.h[1]); trim(theirs); compare(m.h[0]); }
        if (!head || !head.snap) on.state?.(m);
        on.tick?.(m);
      } else if (m.t === 'no') on.no?.(m);
    };
    ws.onclose = (e) => {
      clearInterval(pinger);
      if (closedFor === 'left') return;
      closedFor = e.code === 4003 ? 'resting' : e.code === 4010 ? 'new' : e.code === 4029 ? 'busy' : 'down';
      on.state?.({ st: closedFor, why: e.reason || '' });
      later(e.code === 4003 ? 300000 : e.code === 4010 ? 1000 : 0);
    };
  }
  function later(ms = 0) { const w = ms || wait; wait = Math.min(60000, wait * 2); setTimeout(() => { if (closedFor !== 'left') open(); }, w); }
  open();
  return link;
}

// Live the page's copy toward the link's goal for at most `budget` ms, an hour at most a stride so that each turn of the
// hour is landed on and tallied. `step(ms)` is the page's own (saga.js live: the sky is watched each stride).
export function follow(sim, link, step, budget = 12) {
  const goal = link.goal(); if (goal == null) return 0;
  const t0 = performance.now(), m0 = sim.ms();
  while (sim.ms() < goal && performance.now() - t0 < budget) {
    const ms = sim.ms(), to = Math.min(goal, nextHour(ms), ms + 60000);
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
  if (m.st === 'new') return 'A new shared valley is beginning.';
  if (m.st === 'bad') return m.why;
  if (m.st === 'down') return 'The shared valley cannot be reached just now. This page keeps trying; My valley is here meanwhile.';
  return '';
}
