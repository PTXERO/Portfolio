// Emberwick, the new page: Powers. Four steps: choose a power, read what it does, choose where on the real picture, and
// read what came of it, in the record's own words. The powers, the valley's own allowances and what a press came to are
// the simulation's own (sim.god, sim.hand, read through the teller's 'belt').
// My valley: free and unlimited but for the valley's own allowances, and a press can be taken back.
// The shared valley (build 52): each power costs Influence (influence.js; the server's prices). The press goes to the
// server, which takes the cost, chooses the moment it lands (a few seconds on) and tells every page; this page shows it
// landing, then what came of it. A refusal says why, and when there will be enough. It cannot be taken back.
import { createSim } from '../saga/sim.js?b=69';
import { $, html, raw, IC, px, because, setHtml, cap, many } from './dom.js?b=69';
import { flame, inWords } from './influence.js?b=69';

// what each power is, in a sentence a newcomer can read (what it does to the world is the simulation's: tip, from the belt)
const P = {
  lightning: { name: 'Lightning', group: 'stir', icon: 'lightning', q: 'Where should lightning strike?', verb: 'Strike here' },
  wolves: { name: 'Wolves', group: 'stir', icon: 'wolves', q: 'Where should the wolves come?', verb: 'Send wolves' },
  star: { name: 'Falling star', group: 'stir', icon: 'star', q: 'Where should the star fall?', verb: 'Send a star' },
  rain: { name: 'Rain', group: 'help', icon: 'rain', q: 'Where is rain needed?', verb: 'Send rain' },
  bounty: { name: 'Bounty', group: 'help', icon: 'bounty', q: 'Where should the land bear?', verb: 'Bless the land' },
  stranger: { name: 'A new household', group: 'help', icon: 'stranger', q: 'Which settlement should they walk to?', verb: 'Send a household' },
  calm: { name: 'Calm a storm', group: 'help', icon: 'calm', q: 'Where should the sky clear?', verb: 'Calm the storm' },
  warn: { name: 'Warn a settlement', group: 'help', icon: 'warn', q: 'Which settlement should be warned?', verb: 'Send a warning' },
  heal: { name: 'Help the sick', group: 'help', icon: 'heal', q: 'Who needs help?', verb: 'Help them' },
  hasten: { name: 'Hasten', group: 'help', icon: 'hasten', q: 'Whose work should go faster?', verb: 'Hasten', who: true },
  blessing: { name: 'A blessing', group: 'help', icon: 'blessing', q: 'Which settlement should be blessed?', verb: 'Bless them' },
};
export const NAMES = Object.fromEntries(Object.entries(P).map(([k, p]) => [k, p.name]));
const belt = (A) => new Map(A.W.teller.answer({ q: 'belt' }).map((b) => [b.k, b]));
const pips = (left, max) => html`<span class="pips" aria-hidden="true">${Array.from({ length: max }, (_, i) => raw(`<i${i < left ? ' class="on"' : ''}></i>`))}</span>`;
const steps = (n) => html`<div class="steps" role="img" aria-label="Step ${n} of 4">${[1, 2, 3, 4].map((i) => raw(`<i${i <= n ? ' class="on"' : ''}></i>`))}<span>Step ${n} of 4</span></div>`;
const costChip = (n, cls = '') => html`<span class="cost ${cls}">${flame('px')}<b>${n}</b></span>`;
let aim = null, last = null, landing = null;                                   // aim: { k, x, z, near, w, who }; last: the press that can be taken back (My valley)

// the shared valley's pool, as the page last heard it: points, and the cost of a power
const purse = (A) => { const p = A.infl && A.infl.pool; return p ? { n: p.points, cost: (k) => p.costs[k], p } : null; };
function shortWhy(A, k) {
  const pu = purse(A); if (!pu) return null;
  const c = pu.cost(k), short = c - pu.n; if (short <= 0) return null;
  const p = pu.p, adsLeft = p.ads.max - p.ads.today, when = inWords(p.nextDay - Date.now());
  return `${P[k].name} costs ${c}; you have ${pu.n}. ${adsLeft >= short ? `Watch ${short === 1 ? 'a pretend ad' : `${short} pretend ads`}, or wait for ${p.free.n} free points at midnight Eastern (${when}).` : `${p.free.n} free points come at midnight Eastern (${when}).`}`;
}

function listBody(A) {
  const B = belt(A), sh = A.shared, pu = purse(A);
  const tile = (k) => {
    const b = B.get(k), p = P[k], c = pu ? pu.cost(k) : null, poor = sh && pu && c > pu.n;
    const say = sh ? (!b.left ? 'The valley has had enough for now' : poor ? `Costs ${c}: ${c - pu.n} more needed` : `Costs ${c}`) : b.left ? `${b.left} of ${b.max} left` : 'None left for now';
    return html`<button class="ptile ${b.left && !poor ? '' : 'out'}" data-act="power" data-k="${k}" aria-label="${p.name}. ${say}.">${px(p.icon)}<b>${p.name}</b>${sh ? (c != null ? costChip(c, poor ? 'short' : '') : '') : pips(b.left, b.max)}<small>${sh ? (!b.left ? 'Enough for now' : poor ? `${c - pu.n} more needed` : `${b.left} of ${b.max} today`) : say}</small></button>`;
  };
  const of = (g) => Object.keys(P).filter((k) => P[k].group === g && B.has(k));
  const head = sh
    ? html`${steps(1)}<button class="ipurse" data-act="influence">${flame('px ifl')}<span><b>${pu ? `${pu.n} Influence` : 'Finding your Influence…'}</b><small>${pu ? `of ${pu.p.cap}. ${pu.p.free.n} free a day, more from pretend ads. Tap to see.` : 'One moment.'}</small></span>${IC.chev}</button>
      <p class="muted">Powers here change the valley for everyone watching. Each costs Influence; the villagers decide what to do about it.</p>`
    : html`${steps(1)}<p class="muted">You can nudge the valley, a little. The villagers decide what to do about it.</p>`;
  return html`${head}
    <div class="glabel"><h3>Lend a hand</h3></div><div class="pgrid">${of('help').map(tile)}</div>
    <div class="glabel"><h3>Stir things up</h3></div><div class="pgrid">${of('stir').map(tile)}</div>
    <p class="note">${sh ? html`You're in the <b>shared valley</b>. A press here cannot be taken back. In <b>My valley</b> every power is free.` : html`You're in <b>My valley</b>. Try anything: you can take a power back afterwards.`}</p>`;
}
function closedBody(A) {
  return html`<div class="center">${px('flame')}<h2>Influence is not open here</h2><p class="muted">${A.infl && A.infl.st === 'down' ? 'The server cannot be reached just now, so powers on the shared valley cannot be sent.' : 'This server has no Influence switched on, so powers on the shared valley cannot be sent.'}</p></div>
    ${because('Meanwhile', 'Every power works in My valley, a valley of your own on this device, free and at any speed you like.')}
    <div class="btnrow"><button class="btn ghost" data-act="closeSheet">Not now</button><button class="btn primary" data-act="valley" data-v="mine">Open My valley</button></div>`;
}
export function open(A) {
  if (A.hg && A.hg.ageOpen) return A.toast('This is an age before, kept as it was: nothing can be done in it. Go back to the valley first.');
  if (A.W.replaying) return A.toast('A moment is being played again. Go back to now first.');
  if (A.shared && A.infl && !A.infl.pool && A.infl.st !== 'loading') A.infl.refresh(true).then(() => { if (A.sheetKind() === 'powers' && !aim && !landing) A.sheetBody(A.infl.pool ? listBody(A) : closedBody(A)); });
  A.openSheet({ title: 'Your powers', kind: 'powers', body: A.shared && A.infl && (A.infl.st === 'closed' || (A.infl.st === 'down' && !A.infl.pool)) ? closedBody(A) : listBody(A), closed: () => A.show() });
}
function detail(A, k) {
  const b = belt(A).get(k), p = P[k], sh = A.shared, pu = purse(A), c = pu ? pu.cost(k) : null, why = sh ? shortWhy(A, k) : null;
  const can = b.left && (!sh || (pu && !why));
  const valleyLine = sh ? html`<div class="muted small">The valley itself takes ${b.max} a day: ${b.left ? `${b.left} more today` : 'none more for now'}.</div>` : html`<div class="muted small">${b.why}</div>`;
  A.openSheet({ title: p.name, kind: 'powers', closed: () => A.show(), body: html`${steps(2)}<div class="pdetail"><div class="top">${px(p.icon)}<p>${b.tip}</p></div>
    <p class="note">What the villagers do about it is up to them, and each will have a reason you can read.</p>
    ${sh ? html`<div class="allow">${costChip(c ?? '?', why ? 'short' : '')}<div><b>Costs ${c ?? '…'} Influence</b>${pu ? html` · you have ${pu.n}` : ''}${valleyLine}</div></div>`
      : html`<div class="allow">${pips(b.left, b.max)}<div><b>${b.left} of ${b.max} left</b>${valleyLine}</div></div>`}
    ${!b.left ? because('Why the wait?', 'The valley can only take so much. A power comes back with time, so the story stays the villagers\' own.') : ''}
    ${b.left && why ? because('Not enough Influence yet', why) : ''}
    <div class="btnrow"><button class="btn ghost" data-act="powers">Back</button>${b.left && why ? html`<button class="btn primary" data-act="influence">${flame('px')}Get Influence</button>` : html`<button class="btn primary" data-act="aim" data-k="${k}" ${can ? '' : raw('disabled')}>${IC.pin}Choose where</button>`}</div></div>` });
}

// step 3: where, on the real picture
function aimBars(A) {
  let top = $('#aimtop'), bot = $('#aimbottom');
  if (!top) { top = Object.assign(document.createElement('div'), { id: 'aimtop', className: 'aim-top glass' }); bot = Object.assign(document.createElement('div'), { id: 'aimbottom', className: 'aim-bottom glass' }); $('#stage').append(top, bot); }
  const p = P[aim.k], b = belt(A).get(aim.k), pu = A.shared ? purse(A) : null;
  const left = pu ? `costs ${pu.cost(aim.k)} of your ${pu.n} Influence` : `${b.left} of ${b.max} left`;
  setHtml(top, html`${steps(3)}<h2>${p.q}</h2><p>${p.who ? 'Drag to look around. Tap a villager at work.' : 'Drag to look around. Tap the valley to choose a spot.'}</p>`);
  if (p.who) {
    const h = aim.who, ok = h && !h.no;
    setHtml(bot, html`<div class="where">${px(p.icon, 'px aimico')}<div>${h ? html`<b>${h.name}</b><small>${h.no || `${h.now} · about ${h.left} of work left · ${left}`}</small>` : html`<b>Nobody chosen yet</b><small>${aim.x != null ? 'Nobody stood there. Tap closer to someone' : 'Tap a villager to choose them'}${pu ? ` · ${left}` : ''}</small>`}</div></div>
      <div class="row"><button class="btn glassy" data-act="aimCancel">Cancel</button><button class="btn primary" data-act="cast" ${ok ? '' : raw('disabled')}>${p.verb}${h && ok ? ` ${h.name}` : ''}${pu ? html` ${costChip(pu.cost(aim.k), 'onbtn')}` : ''}</button></div>`);
    return;
  }
  // (build 58) a blessing is not laid twice at once (sim.js blessAt): said before the press, not after
  const bv = aim.k === 'blessing' && aim.near ? A.sim.S.villages.find((u) => u.id === aim.near.id) : null;
  const bl = aim.k === 'blessing' && aim.x != null ? (!aim.near || aim.near.d >= 45 ? 'No settlement is near enough to bless. Tap one.' : bv && bv.bless ? `${bv.name} is blessed already, until ${A.read.time12((bv.bless.until / 3600000) % 24)}${A.shared ? ' Eastern' : ''}. A blessing is not laid twice at once.` : '') : '';
  setHtml(bot, html`<div class="where">${px(p.icon, 'px aimico')}<div>${aim.x != null ? html`<b>${aim.near ? `${aim.near.at ? 'At' : 'Near'} ${aim.near.name}` : 'Out in the wild'}</b><small>${aim.near ? `${many(aim.near.pop, 'person lives', 'people live')} there · ` : ''}${left}</small>` : html`<b>Nowhere chosen yet</b><small>Tap the valley to aim${pu ? ` · ${left}` : ''}</small>`}</div></div>
    ${bl ? html`<p class="aimno">${bl}</p>` : ''}
    <div class="row"><button class="btn glassy" data-act="aimCancel">Cancel</button><button class="btn primary" data-act="cast" ${aim.x != null && !bl ? '' : raw('disabled')}>${p.verb}${pu ? html` ${costChip(pu.cost(aim.k), 'onbtn')}` : ''}</button></div>`);
}
// (build 58) whom a Hasten would be aimed at: the villager tapped (the picture's own pick), or the nearest within 2.5 m;
// and, in the sim's own terms (sim.js hastenAt), why it could come to nothing: so the button says so before any press
function whoAt(A, t) {
  const sim = A.sim, S = sim.S, C = sim.C, m = /^p(\d+)$/.exec(t.ref || '');
  let p = m ? S.people.find((q) => q.id === +m[1] && !q.gone) : null;
  if (!p) { let d0 = 2.5; for (const q of S.people) { if (q.gone || q.in || q.away) continue; const a = sim.pos(q), d = Math.hypot(a[0] - t.x, a[1] - t.z); if (d < d0) { d0 = d; p = q; } } }
  if (!p) return null;
  const left = C.workLeft(p), mins = Math.max(1, Math.round(left / 60));
  const no = p.away ? `${p.name} is away from the valley` : p.asleep ? `${p.name} is asleep: there is no work to hasten` : p.task && p.task.hx ? `${p.name}'s work was hastened already; a task is hastened once` : left <= 300 ? `${p.name} is not at work just now (${p.say || 'resting'})` : '';
  return { id: p.id, name: p.name, now: p.say || '', left: mins >= 55 ? `${Math.round(mins / 6) / 10} hours` : many(mins, 'minute'), no };
}
function nearest(A, x, z) { let best = null; for (const v of A.read.villages(A.sim)) { const d = Math.hypot(v.x - x, v.z - z); if (!best || d < best.d) best = { name: v.name, pop: v.pop, d, at: d < 14, id: v.id }; } return best && best.d < 60 ? best : null; }
const dot = (on) => { let d = $('#aimdot'); if (!d) { d = Object.assign(document.createElement('i'), { id: 'aimdot' }); d.setAttribute('aria-hidden', 'true'); $('#stage').append(d); } d.hidden = !on; };
function stopAim(A) { dot(false); aim = null; A.onTap = null; document.body.classList.remove('aiming'); A.relayout(); }

function result(A, k, ev, when, o = {}) {
  const sim = A.sim, p = P[k], b = belt(A).get(k), e = ev && typeof ev === 'object' ? ev : ev ? sim.S.events.find((x) => x.id === ev) : null;
  const how = o.how ?? b.how;
  const head = e ? sim.said(e) : how === 'wait' ? 'Your press waits its turn.' : how === 'spent' ? 'None was left, so nothing new comes of it.' : how === 'none' ? 'Nothing came of it here, and it was not spent.' : 'It is done.';
  const why = A.shared ? html`You called it${o.name ? html` (as <b>${o.name}</b>)` : ''}. ${how === 'wait' ? 'The valley acts on it when its own wait between two of these is over.' : how === 'none' ? `There was nothing for it to answer there, so your ${o.given} Influence ${o.given === 1 ? 'was' : 'were'} given back.` : ''}` : html`You sent it. ${b.why}`;
  const pu = purse(A);
  A.openSheet({ title: 'What happened', kind: 'powers', closed: () => A.show(), body: html`${steps(4)}<div class="pdetail"><div class="top">${px(p.icon)}<p class="lead"><b>${head}</b></p></div>
    <p class="muted small">${when}</p>
    ${because('Why this happened', why)}
    <p class="note">What the villagers do about it is up to them. Watch the valley, or read it in Stories as it is written.${A.shared ? ' Everyone watching saw it too, and Stories says who called it.' : ''}</p>
    ${A.shared ? html`<div class="allow">${costChip(o.cost ? `−${o.cost}` : '0', 'spent')}<div><b>${o.cost ? `${o.cost} Influence spent` : 'Nothing spent'}</b>${pu ? html` · ${pu.n} left` : ''}</div></div>` : html`<div class="allow">${pips(b.left, b.max)}<div><b>${b.left} of ${b.max} left</b></div></div>`}
    <div class="btnrow">${!A.shared && last ? html`<button class="btn ghost" data-act="undoPower">${IC.undo}Take it back</button>` : ''}<button class="btn primary" data-act="closeSheet">Watch the valley</button></div></div>` });
}
// the shared valley: the press is on its way; the moment it lands is the server's (a few seconds on)
function landingBody(A, k, secs) {
  const p = P[k];
  return html`${steps(4)}<div class="land"><div class="landring${A.calm() ? ' calm' : ''}" style="--t:${Math.max(1, secs)}s" aria-hidden="true">${px(p.icon)}</div>
    <h2>${p.name} is on its way</h2><p class="muted" id="land-in" role="status">It lands in about ${many(Math.max(1, secs), 'second')}, for everyone watching.</p></div>`;
}
function refused(A, k, j) {
  const p = P[k], poor = j.status === 402;
  A.openSheet({ title: 'Not this time', kind: 'powers', closed: () => A.show(), body: html`<div class="pdetail"><div class="top">${px(p.icon)}<p class="lead"><b>${p.name} was not sent.</b></p></div>
    ${because('Why', j.why || 'The server did not take it.', j.retryAt ? `You can try again ${inWords(j.retryAt - Date.now())}.` : '')}
    ${j.given ? html`<p class="note">Nothing was spent.</p>` : ''}
    <div class="btnrow"><button class="btn ghost" data-act="powers">Back to powers</button>${poor ? html`<button class="btn primary" data-act="influence">${flame('px')}Get Influence</button>` : html`<button class="btn primary" data-act="closeSheet">Watch the valley</button>`}</div></div>` });
}

export function install(A) {
  A.acts.powers = () => open(A);
  A.acts.power = (el) => detail(A, el.dataset.k);
  A.acts.aim = (el) => {
    A.closeSheet(); A.go('valley'); aim = { k: el.dataset.k, x: null, z: null, near: null };
    document.body.classList.add('aiming'); aimBars(A); A.relayout();
    A.onTap = (t) => {
      if (!aim) return false; aim.x = t.x; aim.z = t.z; aim.near = nearest(A, t.x, t.z);
      if (P[aim.k].who) { aim.who = whoAt(A, t); aim.w = aim.who ? aim.who.id : 0; if (aim.who) { const q = A.sim.S.people.find((u) => u.id === aim.w), a = A.sim.pos(q); aim.x = a[0]; aim.z = a[1]; } }
      aimBars(A); A.W.flyTo(aim.x, aim.z); dot(true); return true;
    };
  };
  A.acts.aimCancel = () => { stopAim(A); open(A); };
  A.acts.cast = async () => {
    if (!aim || aim.x == null || (P[aim.k].who && !(aim.who && !aim.who.no)) || $('#aimbottom [data-act=cast]')?.disabled) return; const W = A.W, { k, x, z } = aim, w = aim.w || 0, c = A.read.clock(W.sim);
    if (A.shared) return castShared(A, k, x, z, w);
    const before = W.sim.save(), rate = W.state.rate;
    stopAim(A);
    const ev = W.press(k, x, z, w); A.moments.pressed(k, x, z, w);
    last = { before, k, at: W.sim.ms(), rate };
    W.flyTo(x, z);
    setTimeout(() => result(A, k, ev, `${c.time} · ${c.date}`), A.calm() ? 300 : 1600);
  };
  // take it back: the valley returns to the moment before the press (My valley only)
  A.acts.undoPower = () => {
    if (!last) return; const l = last; last = null;
    try { A.W.bind(createSim({ state: l.before })); A.moments.keepPoint?.(true); } catch (e) { console.warn(e); return A.toast('It could not be taken back.'); }
    A.closeSheet(); A.drawTime(); A.toast(`${P[l.k].name} is taken back. The valley is at the moment before you pressed.`);
  };
  A.W.on('world', () => { if (aim) stopAim(A); });
  A.W.on('moved', () => { if (aim) dot(false); });
  // a press told by the server, applied to this page's copy at its moment (shared.js follow): the valley's own record
  // of it goes to the moments kept (so a moment played again has it), and the press this page is waiting on is shown
  A.W.on('god', (g) => {
    A.moments?.pressed?.(g.k, g.x, g.z, g.w || 0);
    if (landing && landing.seq === g.seq) landed(A, g);
    else if (!landing && !A.W.covered) A.say(`${P[g.k] ? P[g.k].name : 'A power'}, called by ${g.by || 'a visitor'}.`);
  });
}

async function castShared(A, k, x, z, w = 0) {
  const W = A.W, c = A.read.clock(W.sim);
  stopAim(A); W.flyTo(x, z);
  A.openSheet({ title: 'Sending', kind: 'powers', closed: () => A.show(), body: landingBody(A, k, 0) });
  const j = await A.infl.press(k, x, z, w);
  if (!j.ok) { landing = null; return refused(A, k, j); }
  const secs = Math.ceil((j.landsIn || 0) / 1000), me = A.follows && A.follows.account && A.follows.account.me;
  landing = { seq: j.seq, k, j, when: `${c.time} · ${c.date}`, name: me ? me.name : '', done: false };
  if (A.sheetKind() === 'powers') A.sheetBody(landingBody(A, k, secs), 'Landing');
  const t0 = performance.now(), mine = landing;
  const count = setInterval(() => { const el = $('#land-in'); if (!el || mine.done) return clearInterval(count); const s = Math.max(0, secs - Math.floor((performance.now() - t0) / 1000)); el.textContent = s ? `It lands in about ${many(s, 'second')}, for everyone watching.` : 'Landing now…'; }, 250);
  // (a page that is hidden or behind does not apply it at once: what the server said is shown after a while anyway)
  setTimeout(() => { if (landing === mine && !mine.done) landed(A, null); }, (j.landsIn || 0) + 12000);
}
function landed(A, g) {
  const l = landing; if (!l || l.done) return; l.done = true; landing = null;
  const ev = l.j.events && l.j.events.length ? l.j.events[0] : null;
  const show = () => {
    if (A.sheetKind() !== 'powers') { const e = ev && A.sim.S.events.find((x) => x.id === ev); return A.toast(e ? A.sim.said(e) : `${P[l.k].name} landed.`, { label: 'Stories', go: () => A.go('stories') }); }
    result(A, l.k, ev, l.when, { how: l.j.how, cost: l.j.cost, given: l.j.given, name: l.name });
  };
  if (g && !A.calm()) setTimeout(show, 900); else show();
}
