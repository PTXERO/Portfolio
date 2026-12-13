// Emberwick, the new page: Powers. In My valley, four steps: choose a power, read what it does, choose where on the
// real picture, and read what came of it, in the record's own words (with a way to take it back). The powers, their
// allowances and what a press came to are the simulation's own (sim.god, sim.hand, read through the teller's 'belt').
// In the shared valley a press is not sent yet: the page says so, and offers My valley.
import { createSim } from '../saga/sim.js?b=46';
import { $, html, raw, IC, px, because, setHtml, cap, many } from './dom.js?b=46';

// what each power is, in a sentence a newcomer can read (what it does to the world is the simulation's: tip, from the belt)
const P = {
  lightning: { name: 'Lightning', group: 'stir', icon: 'lightning', q: 'Where should lightning strike?', verb: 'Strike here' },
  wolves: { name: 'Wolves', group: 'stir', icon: 'wolves', q: 'Where should the wolves come?', verb: 'Send wolves' },
  star: { name: 'Falling star', group: 'stir', icon: 'star', q: 'Where should the star fall?', verb: 'Send a star' },
  rain: { name: 'Rain', group: 'help', icon: 'rain', q: 'Where is rain needed?', verb: 'Send rain' },
  bounty: { name: 'Bounty', group: 'help', icon: 'bounty', q: 'Where should the land bear?', verb: 'Bless the land' },
  stranger: { name: 'A new household', group: 'help', icon: 'stranger', q: 'Which village should they walk to?', verb: 'Send a household' },
  calm: { name: 'Calm a storm', group: 'help', icon: 'calm', q: 'Where should the sky clear?', verb: 'Calm the storm' },
  warn: { name: 'Warn a village', group: 'help', icon: 'warn', q: 'Which village should be warned?', verb: 'Send a warning' },
  heal: { name: 'Help the sick', group: 'help', icon: 'heal', q: 'Who needs help?', verb: 'Help them' },
};
const belt = (A) => new Map(A.W.teller.answer({ q: 'belt' }).map((b) => [b.k, b]));
const pips = (left, max) => html`<span class="pips" aria-hidden="true">${Array.from({ length: max }, (_, i) => raw(`<i${i < left ? ' class="on"' : ''}></i>`))}</span>`;
const steps = (n) => html`<div class="steps" role="img" aria-label="Step ${n} of 4">${[1, 2, 3, 4].map((i) => raw(`<i${i <= n ? ' class="on"' : ''}></i>`))}<span>Step ${n} of 4</span></div>`;
let aim = null, last = null;                                                    // aim: { k, x, z, near }; last: the press that can be taken back

function listBody(A) {
  const B = belt(A), tile = (k) => { const b = B.get(k), p = P[k]; return html`<button class="ptile ${b.left ? '' : 'out'}" data-act="power" data-k="${k}" aria-label="${p.name}. ${b.left} of ${b.max} left.">${px(p.icon)}<b>${p.name}</b>${pips(b.left, b.max)}<small>${b.left ? `${b.left} of ${b.max} left` : 'None left for now'}</small></button>`; };
  const of = (g) => Object.keys(P).filter((k) => P[k].group === g && B.has(k));
  return html`${steps(1)}<p class="muted">You can nudge the valley, a little. The villagers decide what to do about it.</p>
    <div class="glabel"><h3>Lend a hand</h3></div><div class="pgrid">${of('help').map(tile)}</div>
    <div class="glabel"><h3>Stir things up</h3></div><div class="pgrid">${of('stir').map(tile)}</div>
    <p class="note">You're in <b>My valley</b>. Try anything: you can take a power back afterwards.</p>`;
}
function sharedBody() {
  return html`<div class="center">${px('flame')}<h2>Coming soon to the shared valley</h2><p class="muted">Powers change the valley for everyone watching, so they will arrive here with shared limits. They are not switched on yet.</p></div>
    <div class="pgrid soon" aria-hidden="true">${Object.keys(P).slice(0, 6).map((k) => html`<span class="ptile out">${px(P[k].icon)}<b>${P[k].name}</b></span>`)}</div>
    ${because('Meanwhile', 'Every power works in My valley, a valley of your own on this device, at any speed you like.')}
    <div class="btnrow"><button class="btn ghost" data-act="closeSheet">Not now</button><button class="btn primary" data-act="valley" data-v="mine">Open My valley</button></div>`;
}
export function open(A) {
  if (A.W.replaying) return A.toast('A moment is being played again. Go back to now first.');
  A.openSheet({ title: 'Your powers', kind: 'powers', body: A.shared ? sharedBody() : listBody(A), closed: () => A.show() });
}
function detail(A, k) {
  const b = belt(A).get(k), p = P[k];
  A.openSheet({ title: p.name, kind: 'powers', closed: () => A.show(), body: html`${steps(2)}<div class="pdetail"><div class="top">${px(p.icon)}<p>${b.tip}</p></div>
    <p class="note">What the villagers do about it is up to them, and each will have a reason you can read.</p>
    <div class="allow">${pips(b.left, b.max)}<div><b>${b.left} of ${b.max} left</b><div class="muted small">${b.why}</div></div></div>
    ${b.left ? '' : because('Why the wait?', 'The valley can only take so much. A power comes back with time, so the story stays the villagers\' own.')}
    <div class="btnrow"><button class="btn ghost" data-act="powers">Back</button><button class="btn primary" data-act="aim" data-k="${k}" ${b.left ? '' : raw('disabled')}>${IC.pin}Choose where</button></div></div>` });
}

// step 3: where, on the real picture
function aimBars(A) {
  let top = $('#aimtop'), bot = $('#aimbottom');
  if (!top) { top = Object.assign(document.createElement('div'), { id: 'aimtop', className: 'aim-top glass' }); bot = Object.assign(document.createElement('div'), { id: 'aimbottom', className: 'aim-bottom glass' }); $('#stage').append(top, bot); }
  const p = P[aim.k], b = belt(A).get(aim.k);
  setHtml(top, html`${steps(3)}<h2>${p.q}</h2><p>Drag to look around. Tap the valley to choose a spot.</p>`);
  setHtml(bot, html`<div class="where">${px(p.icon, 'px aimico')}<div>${aim.x != null ? html`<b>${aim.near ? `${aim.near.at ? 'At' : 'Near'} ${aim.near.name}` : 'Out in the wild'}</b><small>${aim.near ? `${many(aim.near.pop, 'person lives', 'people live')} there · ` : ''}${b.left} of ${b.max} left</small>` : html`<b>Nowhere chosen yet</b><small>Tap the valley to aim</small>`}</div></div>
    <div class="row"><button class="btn glassy" data-act="aimCancel">Cancel</button><button class="btn primary" data-act="cast" ${aim.x != null ? '' : raw('disabled')}>${p.verb}</button></div>`);
}
function nearest(A, x, z) { let best = null; for (const v of A.read.villages(A.sim)) { const d = Math.hypot(v.x - x, v.z - z); if (!best || d < best.d) best = { name: v.name, pop: v.pop, d, at: d < 14, id: v.id }; } return best && best.d < 60 ? best : null; }
const dot = (on) => { let d = $('#aimdot'); if (!d) { d = Object.assign(document.createElement('i'), { id: 'aimdot' }); d.setAttribute('aria-hidden', 'true'); $('#stage').append(d); } d.hidden = !on; };
function stopAim(A) { dot(false); aim = null; A.onTap = null; document.body.classList.remove('aiming'); A.relayout(); }

function result(A, k, ev, when) {
  const sim = A.sim, p = P[k], b = belt(A).get(k), e = ev && typeof ev === 'object' ? ev : ev ? sim.S.events.find((x) => x.id === ev) : null;
  const head = e ? sim.said(e) : b.how === 'wait' ? 'Your press waits its turn.' : b.how === 'spent' ? 'None was left, so nothing new comes of it.' : b.how === 'none' ? 'Nothing came of it here, and it was not spent.' : 'It is done.';
  A.openSheet({ title: 'What happened', kind: 'powers', closed: () => A.show(), body: html`${steps(4)}<div class="pdetail"><div class="top">${px(p.icon)}<p class="lead"><b>${head}</b></p></div>
    <p class="muted small">${when}</p>
    ${because('Why this happened', html`You sent it. ${b.why}`)}
    <p class="note">What the villagers do about it is up to them. Watch the valley, or read it in Stories as it is written.</p>
    <div class="allow">${pips(b.left, b.max)}<div><b>${b.left} of ${b.max} left</b></div></div>
    <div class="btnrow">${last ? html`<button class="btn ghost" data-act="undoPower">${IC.undo}Take it back</button>` : ''}<button class="btn primary" data-act="closeSheet">Watch the valley</button></div></div>` });
}

export function install(A) {
  A.acts.powers = () => open(A);
  A.acts.power = (el) => detail(A, el.dataset.k);
  A.acts.aim = (el) => {
    A.closeSheet(); A.go('valley'); aim = { k: el.dataset.k, x: null, z: null, near: null };
    document.body.classList.add('aiming'); aimBars(A); A.relayout();
    A.onTap = (t) => { if (!aim) return false; aim.x = t.x; aim.z = t.z; aim.near = nearest(A, t.x, t.z); aimBars(A); A.W.flyTo(t.x, t.z); dot(true); return true; };
  };
  A.acts.aimCancel = () => { stopAim(A); open(A); };
  A.acts.cast = () => {
    if (!aim || aim.x == null) return; const W = A.W, { k, x, z } = aim, c = A.read.clock(W.sim);
    const before = W.sim.save(), rate = W.state.rate;
    stopAim(A);
    const ev = W.press(k, x, z); A.moments.pressed(k, x, z);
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
}
