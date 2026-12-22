// Emberwick, the new page: Influence (build 52). On the shared valley every viewer has a pool of Influence, spent on the
// powers. The server owns every number (server/src/pools.js): this page only asks and shows what it is told. Points come
// from visiting (three free the first time the pool is seen in a day, the day turning at midnight in New York) and from
// pretend ads (one each, ten a day; demo/valley/ad.js), and a pool holds thirty at most. My valley needs none.
//
// Whose pool: without an account, this device's. The page makes a random secret once (32 bytes, kept in this browser's
// storage, sent only in the body of an ask to the server, which keeps only a keyed hash of it); nothing about the device
// is read. Signed in to an account (demo/valley/follows.js, the same session the account uses), the pool is the
// account's, the same on every device, and this device's points join it.
//
//   the counter   on the bar, the shared valley only: the points now; a tap opens the pool
//   the pool      how many, where they come from (one line), today's free points and ads, a pretend ad, what powers cost
//   presses       powers.js asks press(k, x, z): the server takes the cost, chooses the moment and applies it
// Every gain and every spend is animated on the counter (a chip rises or falls, the number rolls), and said in words.
import { $, html, raw, px, because, setHtml, many } from './dom.js?b=71';
import * as ad from './ad.js?b=71';

const DEV = 'emberwick-pool-device', ACCT = 'emberwick-account';
const NAME = { lightning: 'Lightning', wolves: 'Wolves', star: 'Falling star', rain: 'Rain', bounty: 'Bounty', stranger: 'A new household', calm: 'Calm a storm', warn: 'Warn a settlement', heal: 'Help the sick', hasten: 'Hasten', blessing: 'A blessing' };
const ORDER = ['hasten', 'blessing', 'calm', 'warn', 'rain', 'heal', 'bounty', 'star', 'lightning', 'wolves', 'stranger'];
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
function deviceSecret() {
  const make = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  try { let s = localStorage.getItem(DEV); if (!/^[A-Za-z0-9_-]{43}$/.test(s || '')) { s = make(); localStorage.setItem(DEV, s); } return s; } catch { return make(); }
}
// "in 5 hours" / "in 12 minutes"
export function inWords(ms) { const m = Math.max(1, Math.ceil(ms / 60000)); if (m < 60) return `in ${many(m, 'minute')}`; return `in ${many(Math.ceil(m / 60), 'hour')}`; }
export const flame = (cls = 'pxi') => px('flame', cls);

const RESTING_WORDS = (until) => `The valley's record book is full for today; it keeps living and writes again at ${new Date(until > 0 ? until : Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;      // (hotfix 55: why 'resting', the day's writes spent)
export function createInfluence(A) {
  let base = null, dev = null, pool = null, st = 'off', adOn = false, line = '', shownN = null, checkAt = 0;
  const mine = new Set();                                         // event ids that came of this viewer's own presses
  const hears = [];
  const told = () => { for (const f of hears) f(pool); draw(); };

  async function ask(op, body = {}) {
    if (!base) return { ok: false, why: 'Influence belongs to the shared valley.', status: 0 };
    const headers = { 'content-type': 'application/json' }, me = load(ACCT);
    if (me && me.token && me.expires > Date.now()) headers.authorization = `Bearer ${me.token}`;
    let r, j = null;
    try { r = await fetch(`${base}/i/${op}`, { method: 'POST', headers, body: JSON.stringify({ dev, ...body }), credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); j = await r.json(); } catch { return { ok: false, why: 'The server cannot be reached just now. Try again in a moment.', status: 0 }; }
    if (!j || typeof j !== 'object') j = { ok: false, why: 'The server said something unexpected.' };
    if (j.why === 'resting') j = { ...j, why: RESTING_WORDS(j.until) };
    if (j.pool && typeof j.pool.points === 'number') { const was = pool ? pool.points : null; pool = j.pool; if (was != null && pool.points !== was && op === 'pool') animate(pool.points - was); }
    if (r.status === 404 && /not open/.test(j.why || '')) st = 'closed';
    return { ...j, status: r.status };
  }

  // the pool, asked again (on entering the shared valley, signing in or out, and when the day may have turned)
  async function refresh(quiet = false) {
    if (!A.shared) { st = 'off'; draw(); return; }
    if (!base) { const m = await import(`../saga/page/shared.js${new URL(import.meta.url).search}`); base = m.httpOf(m.serverUrl(A.query)); dev = deviceSecret(); }
    if (st === 'off') st = 'loading';
    const j = await ask('pool');
    if (!A.shared) return;
    if (j.ok) {
      st = 'ok'; checkAt = Date.now();
      if (!quiet && j.granted > 0) { animate(j.granted); A.toast(`${j.granted} free Influence for visiting today.`); }
      if (j.merged && j.merged.moved > 0) A.toast(`This device's ${j.merged.moved} Influence joined your account.`);
    } else if (st !== 'closed') { st = 'down'; line = j.why || ''; }
    told();
  }

  // --- the counter on the bar -------------------------------------------------------------------------------------------
  const btn = $('#inflbtn');
  function draw() {
    if (!btn) return;
    const on = A.shared && st !== 'off' && st !== 'closed';
    btn.hidden = !on; document.body.classList.toggle('has-infl', on);
    if (!on) return;
    const n = pool ? pool.points : null;
    setHtml(btn, html`${flame('px ifl')}<span class="itx"><small>Influence</small><b id="infl-n">${n == null ? '…' : n}</b></span>`);
    btn.setAttribute('aria-label', n == null ? 'Influence: finding your pool. Open it.' : `Influence: ${n} of ${pool.cap}. Open your pool.`);
    shownN = n;
    if (A.sheetKind && A.sheetKind() === 'influence' && !adOn) A.sheetBody(poolBody());
  }
  // a gain (n > 0) or a spend (n < 0): the chip and the counter's own movement; words go with it elsewhere
  function animate(n) {
    if (!btn || !n) return;
    const calm = A.calm();
    btn.classList.remove('gain', 'spend'); void btn.offsetWidth; btn.classList.add(n > 0 ? 'gain' : 'spend');
    if (calm) return;
    const chip = document.createElement('span'); chip.className = `ichip ${n > 0 ? 'up' : 'down'}`; chip.textContent = n > 0 ? `+${n}` : `−${-n}`; chip.setAttribute('aria-hidden', 'true');
    const r = btn.getBoundingClientRect(); chip.style.left = `${r.left + r.width / 2}px`; chip.style.top = `${r.top + r.height / 2}px`;
    document.body.append(chip); setTimeout(() => chip.remove(), 1400);
    if (n < 0) {                                                    // embers fly from the counter down to the valley
      const stage = A.stageBox && A.stageBox(), to = stage ? { x: stage.x + stage.w / 2, y: stage.y + stage.h * 0.45 } : { x: innerWidth / 2, y: innerHeight / 2 };
      for (let i = 0; i < Math.min(9, 3 * -n); i++) {
        const e = document.createElement('i'); e.className = 'ember'; e.setAttribute('aria-hidden', 'true');
        e.style.left = `${r.left + r.width / 2}px`; e.style.top = `${r.top + r.height / 2}px`;
        e.style.setProperty('--dx', `${to.x - (r.left + r.width / 2) + (i - 4) * 14}px`); e.style.setProperty('--dy', `${to.y - (r.top + r.height / 2) + ((i * 37) % 40) - 20}px`); e.style.animationDelay = `${i * 45}ms`;
        document.body.append(e); setTimeout(() => e.remove(), 1500);
      }
    }
  }

  // --- the pool sheet ---------------------------------------------------------------------------------------------------
  function poolBody() {
    if (st === 'loading' || !pool) return html`<div class="center"><i class="spinner dark" aria-hidden="true"></i><p class="muted">Finding your pool…</p></div>`;
    if (st === 'down' && !pool) return because('Not just now', line || 'The server cannot be reached just now.');
    const p = pool, now = Date.now(), ads = p.ads, me = A.follows && A.follows.account && A.follows.account.me;
    const adMax = ads.today >= ads.max, full = p.points >= p.cap;
    return html`<div class="ipool"><div class="ibig">${flame('px ifl')}<b id="ip-n">${p.points}</b><span>of ${p.cap}</span></div>
      <p class="iline">${p.free.n} free every day you visit, and ${ads.points} for each pretend ad, up to ${ads.max} a day.</p></div>
      <ul class="itoday">
        <li class="${p.free.today ? 'done' : ''}">${raw(p.free.today ? '<span class="ok" aria-hidden="true">✓</span>' : '<span class="no" aria-hidden="true">·</span>')}<span>Today's ${p.free.n} free points: ${p.free.today ? 'given' : 'come when you visit'}. More ${inWords(p.nextDay - now)} (midnight Eastern).</span></li>
        <li>${raw('<span class="no" aria-hidden="true">▶</span>')}<span>Pretend ads today: ${ads.today} of ${ads.max}.</span></li>
      </ul>
      ${line ? html`<p class="err" role="alert">${line}</p>` : ''}
      <div class="btnrow"><button class="btn primary" data-act="adWatch" ${adMax || full ? raw('disabled') : ''}>${raw('<span aria-hidden="true">▶</span>')}${adMax ? `${ads.max} ads today: more tomorrow` : full ? 'Your pool is full' : `Watch a pretend ad (+${ads.points})`}</button></div>
      <h3 class="sub3">What powers cost here</h3>
      <div class="icosts">${ORDER.filter((k) => p.costs[k]).map((k) => html`<div class="icost${p.costs[k] > p.points ? ' short' : ''}">${px(k)}<span>${NAME[k]}</span><b>${flame('px')}${p.costs[k]}</b></div>`)}</div>
      <p class="note">${me ? html`This pool is your account's (<b>${me.name}</b>): it is the same on every device you sign in on.` : html`This pool is kept for this device only. An account (in You) keeps it on all your devices.`} In <b>My valley</b> every power is free.</p>`;
  }
  function openPool() { line = ''; A.openSheet({ title: 'Your influence', kind: 'influence', body: poolBody(), closed: () => { adOn = false; } }); if (st !== 'loading' && Date.now() - checkAt > 20000) refresh(true); }
  // A pretend ad: a ticket from the server, the ad played, the ticket ended (the server checks the time).
  async function watchAd() {
    if (adOn) return; adOn = true; line = '';
    const s = await ask('ad', { step: 'start' });
    if (!s.ok) { adOn = false; line = s.why || 'No ad just now.'; return draw(); }
    const box = $('#sh-body'); A.sheetBody('', 'Pretend ad');
    const watched = await ad.play(box, s.ms || 5000, A.calm());
    if (!watched) { adOn = false; line = 'Stopped before the end, so no point.'; A.sheetBody(poolBody(), 'Your influence'); return; }
    const d = await ask('ad', { step: 'done', ticket: s.ticket });
    adOn = false;
    if (A.sheetKind && A.sheetKind() === 'influence') A.sheetBody(poolBody(), 'Your influence');
    if (d.ok) { animate(d.granted); A.toast(`+${d.granted} Influence for watching. You have ${d.pool.points}.`); const big = $('#ip-n'); if (big && !A.calm()) { big.classList.remove('roll'); void big.offsetWidth; big.classList.add('roll'); } }
    else { line = d.why || 'No point this time.'; draw(); }
  }

  // --- presses (powers.js) ----------------------------------------------------------------------------------------------
  async function press(k, x, z, w = 0) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
    const j = await ask('press', { k, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, n, ...(w ? { w } : {}) });
    if (j.ok) { for (const e of j.events || []) mine.add(e); if (j.cost) animate(-j.cost); if (j.given) A.toast(`Nothing to answer there, so your ${j.given} Influence ${j.given === 1 ? 'was' : 'were'} given back.`); }
    draw();
    return j;
  }
  // --- sand for the hourglass (hourglass.js, build 55): a grain a point, taken by the server only once it has fallen ------
  async function sand(g) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
    const j = await ask('sand', { g, n });
    if (j.ok && j.cost) animate(-j.cost);
    draw();
    return j;
  }
  // who called an event's power, as the Chronicle says it: 'you', a generated name, 'a visitor' (a device without an
  // account), or null (not a press, or not known to this page)
  function calledBy(id) {
    if (mine.has(id)) return 'you';
    const by = A.W && A.W.link && A.W.link.callerOf ? A.W.link.callerOf(id) : null;
    return by == null ? null : by || 'a visitor';
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden && A.shared && pool && Date.now() >= pool.nextDay) refresh(); });
  setInterval(() => { if (!document.hidden && A.shared && pool && Date.now() >= pool.nextDay) refresh(); }, 60000);
  const I = {
    refresh, press, sand, calledBy, openPool, watchAd, animate, on: (fn) => hears.push(fn),
    get pool() { return pool; }, get st() { return st; }, get mine() { return mine; },
    cost: (k) => (pool && pool.costs ? pool.costs[k] : null),
    leave() { st = 'off'; draw(); },
  };
  return I;
}

export function install(A) {
  const I = createInfluence(A); A.infl = I;
  A.acts.influence = () => I.openPool();
  A.acts.adWatch = () => I.watchAd();
  // signing in or out changes whose pool it is: asked again then (follows.js tells of every change of the list; the
  // account is compared, so that following somebody does not ask the server)
  let who = null;
  A.onFollows?.(() => { const id = A.follows && A.follows.account && A.follows.account.me ? A.follows.account.me.id : null; if (id !== who) { who = id; if (A.shared && I.st !== 'off') I.refresh(true); } });
}
