// Emberwick, the new page: pictures of moments. A story's picture must show that moment actually happening, so there
// are only two kinds, and an honest third:
//   a still    the picture as it was drawn when the line was written, taken then because the place was on the screen
//              (or taken when the moment was played again)
//   a replay   the world is deterministic: from a kept point shortly before (the whole world as it stood, put away as
//              time goes by), a copy is lived forward to just before the line and shown on the picture, living at one
//              second to the second, with the camera on those the line names. Presses of a power made since the point
//              are made again at their own instants. The copy must write the very line (the same number and words) or
//              the replay is not shown, the point is let go, and the card says no picture was kept.
//   neither    "No picture of this moment was kept", with the reason. Never a stand-in.
// Kept points: every three hours of the valley's time (six when it runs fast), the newest sixteen, and a week of
// midnights behind them; while time is let pass, only the last two days of it. They are kept in this browser
// (IndexedDB, gzipped; in memory where that is not allowed), under the valley they belong to.
import { createSim, MS } from '../saga/sim.js?b=62';

const DB = 'emberwick-valley', STORE = 'moments', FINE = 16, NIGHTS = 7, DAY = 24 * MS, LEAD = 2 * 60000;
// lines told or settled rather than done (nothing to see at their instant): their replay is the deed behind them
const TOLD = new Set(['custom', 'belief', 'legend', 'epithet', 'rumour', 'place', 'season', 'winter', 'head', 'truth', 'crowding', 'feud', 'war', 'peace', 'warend', 'scarcity', 'plenty', 'famine', 'drought', 'age']);
const asked = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function gzip(text) { try { return await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); } catch { return new Blob([text]); } }
async function gunzip(blob) { try { return await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text(); } catch { return await blob.text(); } }

export async function createMoments(W, { valley, on = {} }) {
  let db = null; const mem = new Map();                                            // (where the database is not allowed: this visit only)
  try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); db = await Promise.race([asked(r), new Promise((_, no) => setTimeout(() => no(new Error('no answer')), 2500))]); } catch { db = null; }
  const tx = (mode) => db.transaction(STORE, mode).objectStore(STORE);
  const put = async (key, val) => { if (db) try { await asked(tx('readwrite').put(val, key)); return; } catch { /* full, or gone: memory */ } mem.set(key, val); };
  const get = async (key) => { if (mem.has(key)) return mem.get(key); if (db) try { return await asked(tx('readonly').get(key)); } catch { return null; } return null; };
  const del = async (key) => { mem.delete(key); if (db) try { await asked(tx('readwrite').delete(key)); } catch { /* gone */ } };
  const pre = `${valley}|`;
  let points = [], stills = new Map(), presses = [];                              // points: [{ms, key}] oldest first; stills: event id -> key
  if (db) try {
    for (const key of await asked(tx('readonly').getAllKeys())) {
      if (typeof key !== 'string') continue;
      if (!key.startsWith(pre)) { if (!/^[ms]/.test(key)) continue; const other = key.split('|')[0]; if (other[0] === valley[0] && other !== valley) del(key); continue; }      // (another valley of this kind: its moments are let go)
      const [, kind, n] = key.split('|');
      if (kind === 'p') points.push({ ms: +n, key }); else if (kind === 's') stills.set(+n, key); else if (kind === 'g') presses = (await get(key)) || [];
    }
    points.sort((a, b) => a.ms - b.ms);
  } catch { /* nothing kept */ }
  // what lies ahead of the valley as it now stands is another valley's (a kept copy gone back to, a power taken back)
  function trim() {
    const now = W.sim.ms(), last = W.lastEv();
    for (const p of points.filter((q) => q.ms > now)) del(p.key);
    points = points.filter((q) => q.ms <= now);
    for (const [ev, key] of [...stills]) if (ev > last) { del(key); stills.delete(ev); urls.delete(ev); }
    presses = presses.filter((g) => g.ms <= now);
  }
  const urls = new Map();
  trim();

  // --- keeping points ---------------------------------------------------------------------------------------------------
  const offs = [];                                                                 // (what this listens to, let go when the other valley comes on: close)
  W.setPointDue((before, after, k) => {
    if (W.replaying) return false;
    if (k) { const left = k.until - after; if (left > 10 * DAY) return false; if (left > 2 * DAY) return Math.floor(after / DAY) !== Math.floor(before / DAY); return Math.floor(after / (6 * MS)) !== Math.floor(before / (6 * MS)); }
    const every = (W.state.rate > 100 ? 6 : 3) * MS;
    return Math.floor(after / every) !== Math.floor(before / every);
  });
  let busy = false;
  async function keepPoint(again = false) {
    if (busy || W.replaying) return; busy = true;
    try {
      const sim = W.sim, ms = sim.ms(), key = `${pre}p|${ms}`, had = points.find((p) => p.ms === ms);
      if (had && !again) return;
      const text = sim.save();
      if (!had) points.push({ ms, key }); points.sort((a, b) => a.ms - b.ms);
      await put(key, { ms, blob: await gzip(text) });
      // the newest sixteen, and behind them the first of each day for a week
      const old = points.slice(0, Math.max(0, points.length - FINE)), days = new Map();
      for (const p of old) { const d = Math.floor(p.ms / DAY); if (!days.has(d)) days.set(d, p); }
      const nights = new Set([...days.values()].slice(-NIGHTS));
      for (const p of old) if (!nights.has(p)) { del(p.key); points.splice(points.indexOf(p), 1); }
    } finally { busy = false; }
  }
  offs.push(W.on('point', () => { keepPoint(); }));
  // a power pressed: made again when a moment after it is played (and a point is kept straight after it)
  function pressed(kind, x, z, w = 0) { presses.push({ ms: W.sim.ms(), kind, x, z, ...(w ? { w } : {}) }); presses = presses.slice(-200); put(`${pre}g|0`, presses); keepPoint(true); }

  // --- stills, taken as lines are written ------------------------------------------------------------------------------
  let seenEv = W.lastEv(), stillAt = 0;
  function watchLines() {
    if (W.replaying || W.covered || W.state.skip || W.catching || W.switching) { seenEv = W.lastEv(); return; }
    const S = W.sim.S, E = S.events; let best = null;
    for (let i = E.length - 1; i >= 0 && E[i].id > seenEv; i--) { const e = E[i]; if (e.w >= 2 && e.x != null && inView(e.x, e.z) && (!best || e.w > best.w)) best = e; }
    seenEv = W.lastEv();
    if (best && performance.now() - stillAt > 4000 && (W.state.rate <= 20 || W.shared)) { stillAt = performance.now(); takeStill(best.id); }
  }
  const inView = (x, z) => W.inView(x, z);
  async function takeStill(ev) {
    const blob = await W.still(); if (!blob) return false;
    const key = `${pre}s|${ev}`; stills.set(ev, key); urls.delete(ev); await put(key, { ev, blob });
    if (stills.size > 60) { const [old, k] = stills.entries().next().value; stills.delete(old); urls.delete(old); del(k); }
    on.still?.(ev); return true;
  }
  offs.push(W.on('second', watchLines));
  offs.push(W.on('world', () => { if (!W.replaying && !W.switching) { trim(); seenEv = W.lastEv(); } }));
  function close() { for (const f of offs.splice(0)) f(); W.setPointDue(null); for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); }
  async function stillUrl(ids) {
    for (const ev of ids) {
      if (urls.has(ev)) return urls.get(ev);
      const key = stills.get(ev); if (!key) continue;
      const rec = await get(key); if (!rec || !rec.blob) { stills.delete(ev); continue; }
      const u = URL.createObjectURL(rec.blob); urls.set(ev, u); return u;
    }
    return null;
  }

  // --- what picture a story has ------------------------------------------------------------------------------------------
  // (build 50) What a replay shows must be something done, in one place, at one moment: a line that is told or settled
  // (a custom, a belief, a name given to a place, a war declared...) has nothing to see at its own instant, so its
  // replay is the deed behind it (the line it names as its cause: the death a taboo is kept for), or there is none.
  const byId = (id) => (id == null ? null : W.sim.S.events.find((x) => x.id === id) || null);
  const seen = (e) => !!e && !TOLD.has(e.type) && ((e.who && e.who.length > 0) || e.x != null);
  function momentOf(c) {
    const lead = byId(c.lead); if (seen(lead)) return { e: lead, behind: false };
    const why = c.st && c.st.why && c.st.why.id != null ? byId(c.st.why.id) : lead && lead.because && lead.because.length ? byId(lead.because[0]) : null;
    return seen(why) ? { e: why, behind: true } : null;
  }
  const timeOf = (e) => Math.round(e.t * MS);
  const pointFor = (ms) => { let best = null; for (const p of points) if (p.ms <= ms - 20000) best = p; else break; return best; };
  // -> { still (a url or null), replay (whether it can be played again), behind (the deed behind the story is what plays:
  // its line), why (when neither: the reason, in a sentence) }
  async function pictureFor(c) {
    const ids = [c.lead, ...(c.ids || [])].filter(Boolean), still = await stillUrl(ids), m = momentOf(c), at = m ? timeOf(m.e) : 0, p = m ? pointFor(at) : null, replay = !!p && at - p.ms <= 8 * DAY && !W.state.skip;
    let why = '';
    if (!still && !replay) {
      const first = points[0], it = m && m.behind ? 'What lay behind it' : 'It';
      why = !m ? 'It was settled by word, not done in one place at one moment, so there is no moment of it to play again.'
        : !first ? 'This device has not kept any moments of this valley yet. They are kept from now on, while the valley is open here.'
        : at < first.ms ? `${it} happened before the oldest moment kept on this device (${W.sim.calendar(first.ms / MS).label}).`
        : `The moments kept on this device do not reach ${m.behind ? 'what lay behind it' : 'it'}.`;
    }
    return { still, replay, behind: replay && m.behind ? W.sim.said(m.e) : '', why };
  }

  // --- playing a moment again --------------------------------------------------------------------------------------------
  let playing = null;
  const sleep = () => new Promise((r) => setTimeout(r, 0));
  // play(c, o): o.said(line) while it is found; resolves to { ok, why }. The valley comes back when it ends or is stopped.
  async function play(c, o = {}) {
    if (playing || W.replaying) return { ok: false, why: 'A moment is already being played.' };
    const m = momentOf(c); if (!m) return { ok: false, why: 'It was settled by word, not done in one place at one moment, so there is no moment of it to play again.' };
    const lead = m.e, at = timeOf(lead), p = pointFor(at);
    if (!p) return { ok: false, why: 'No moment kept on this device reaches it.' };
    const run = playing = { stop: false, c, from: 0, at, until: 0 };
    try {
      o.said?.('Finding the moment…');
      const rec = await get(p.key); if (!rec) throw new Error('lost');
      const copy = createSim({ state: await gunzip(rec.blob) }), start = Math.max(p.ms, at - LEAD), todo = presses.filter((g) => g.ms > p.ms && g.ms <= start).map((g) => ({ ...g }));
      const live = (to) => { for (const g of todo) if (!g.done && g.ms <= to) { copy.stepMs(g.ms - copy.ms()); copy.god(g.kind, g.x, g.z, g.w || 0); g.done = true; } copy.stepMs(to - copy.ms()); };
      for (let t0 = performance.now(); copy.ms() < start;) {
        live(Math.min(start, copy.ms() + 600000));
        if (performance.now() - t0 > 24) { o.said?.(`Finding the moment… ${Math.round(100 * (copy.ms() - p.ms) / Math.max(1, start - p.ms))}%`); await sleep(); t0 = performance.now(); if (run.stop) return { ok: false, why: 'Stopped.' }; }
      }
      // the copy must come to the very line: lived on unseen to the line's instant first, and only then shown from before it
      const proof = copy.fork(); for (const g of presses) if (g.ms > start && g.ms <= at) { proof.stepMs(g.ms - proof.ms()); proof.god(g.kind, g.x, g.z, g.w || 0); }
      proof.stepMs(at + 1000 - proof.ms());
      const same = proof.S.events.find((x) => x.id === lead.id);
      if (!same || proof.said(same) !== W.sim.said(lead)) { del(p.key); points = points.filter((q) => q !== p); return { ok: false, why: 'The moment kept before it does not lead to this line any more, so it is not shown.' }; }
      const who = (lead.who || []).map((id) => copy.S.people.find((q) => q.id === id && !q.gone)).find((q) => q && !q.in) || null;
      const spot = lead.x != null ? { x: lead.x, z: lead.z } : c.at && !m.behind ? c.at : who ? { x: copy.pos(who)[0], z: copy.pos(who)[1] } : (() => { const v = copy.S.villages.find((u) => u.id === lead.v); return v ? { x: v.x, z: v.z } : null; })();
      if (!spot) return { ok: false, why: 'Nobody it names could be found on the picture at that moment, so there is nothing to show.' };
      // (lived on at the page's own pace to a few seconds before the line, then at one second to the second through it)
      const slowAt = Math.max(copy.ms(), at - 6000), fast = 12;
      run.from = copy.ms(); run.until = at + 12000; run.copy = copy; run.line = m.behind ? `What lay behind it: ${W.sim.said(lead)}` : '';
      const real = (ms) => (Math.min(ms, slowAt) - run.from) / fast + Math.max(0, ms - slowAt);
      W.show(copy, { at: spot, slowAt, fast, presses: presses.filter((g) => g.ms > start && g.ms <= run.until).map((g) => ({ ...g })) });
      if (who) W.watch(who.id);                                                  // (the camera on whom the line names, out of doors: they come to the spot)
      o.began?.(run);
      let took = false;
      await new Promise((done) => {
        const t = setInterval(() => {
          const now = W.sim.ms();
          if (!took && now >= at + 1500) { took = true; takeStill(lead.id); }
          o.tick?.(real(now) / real(run.until));
          if (run.stop || now >= run.until || !W.replaying) { clearInterval(t); done(); }
        }, 120);
      });
      return { ok: true, why: '' };
    } catch (e) { console.warn('A moment could not be played again.', e); return { ok: false, why: 'The moment kept on this device could not be opened.' }; }
    finally { playing = null; if (W.replaying) W.back(); o.ended?.(); }
  }
  const stop = () => { if (playing) playing.stop = true; };

  return { pictureFor, play, stop, pressed, keepPoint, takeStill, close, get playing() { return playing; }, get points() { return points.map((p) => p.ms); }, get stills() { return [...stills.keys()]; } };
}
