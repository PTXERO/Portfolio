// Emberwick, the new page: "You". How the page looks and moves (text size, less movement, save battery, theme), the
// optional account, privacy; the time control of each valley; and the scene in plain words for a screen reader.
import { $, html, raw, IC, px, because, setHtml, cap, many } from './dom.js?b=55';

const sw = (k, on, head, text) => html`<button class="set" role="switch" aria-checked="${!!on}" data-act="pref" data-k="${k}"><span class="tx"><b>${head}</b><span>${text}</span></span><span class="switch"></span></button>`;
const seg = (act, now, opts, label) => html`<div class="seg3" role="group" aria-label="${label}">${opts.map(([k, l]) => html`<button data-act="${act}" data-v="${k}" aria-pressed="${now === k}">${l}</button>`)}</div>`;

// --- the account: optional, nameless (the server makes a name and a code to come back with) ----------------------------
let acct = { step: '', code: '', err: '', busy: false };
function account(A) {
  const a = A.follows.account, me = a.me;
  if (!A.shared) return html`<div class="card pad"><p><b>No account is needed.</b> My valley, and who you follow in it, are kept in this browser only.</p></div>`;
  if (acct.step === 'made') return html`<div class="card pad"><p><b>You are ${me ? me.name : 'signed in'}.</b> This code is the only way back to your account. Write it down: it is shown once, and nobody can send it to you again.</p><p class="code" id="ac-code">${acct.code}</p><div class="btnrow"><button class="btn primary" data-act="acct" data-v="done">I have written it down</button></div></div>`;
  if (me) return html`<div class="card pad"><p>You are <b>${me.name}</b>. Who you follow in the shared valley, and your Influence, are kept with your account, so they are there on your other devices.</p>
    ${acct.err ? html`<p class="err" role="alert">${acct.err}</p>` : ''}
    <div class="btnrow"><button class="btn ghost" data-act="acct" data-v="download">Download what is kept</button><button class="btn ghost" data-act="acct" data-v="signout">Sign out</button></div>
    ${acct.step === 'erase' ? html`<label class="field"><span>To delete the account for good, type your code</span><input id="ac-in" autocomplete="off" autocapitalize="none" spellcheck="false"></label><div class="btnrow"><button class="btn ghost" data-act="acct" data-v="cancel">Keep it</button><button class="btn ghost danger" data-act="acct" data-v="eraseGo">Delete for good</button></div>` : html`<div class="btnrow"><button class="btn ghost danger" data-act="acct" data-v="erase">Delete my account</button></div>`}</div>`;
  if (acct.step === 'signin') return html`<div class="card pad"><label class="field"><span>Your code</span><input id="ac-in" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="the words and number you wrote down"></label>${acct.err ? html`<p class="err" role="alert">${acct.err}</p>` : ''}<div class="btnrow"><button class="btn ghost" data-act="acct" data-v="cancel">Back</button><button class="btn primary" data-act="acct" data-v="signinGo">Sign in</button></div></div>`;
  return html`<div class="card pad"><p><b>You don't need an account.</b> Everything works without one. An account only keeps who you follow and your Influence, so they are there on another device. It has no email, no password and no name of yours: the valley gives it a name.</p>
    ${acct.err ? html`<p class="err" role="alert">${acct.err}</p>` : ''}
    <div class="btnrow"><button class="btn ghost" data-act="acct" data-v="signin">I have a code</button><button class="btn primary" data-act="acct" data-v="start">${acct.busy ? 'Making one…' : 'Make an account'}</button></div></div>`;
}

function view(A) {
  return {
    render: () => { const p = A.prefs; return html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><span class="kicker">${A.shared ? 'Shared valley' : 'My valley'}</span><h1 tabindex="-1">You</h1></div></header>
      <section class="sect first"><h2>Reading and movement</h2><div class="card">
        <div class="setlbl">Text size</div>${seg('text', p.text, [['n', 'Normal'], ['l', 'Large'], ['xl', 'Largest']], 'Text size')}
        ${sw('still', p.still, 'Less movement', 'Turns off slides, flickers and effects on this page.')}
        ${sw('battery', p.battery, 'Save battery', 'A simpler picture that is easier on your phone.')}
        ${sw('matters', p.matters, 'Show me what matters', 'The picture moves by itself to what is happening.')}
        ${sw('tags', p.tags, 'Name tags', 'Names under the people in the picture. Tap a name to open that person.')}
        <div class="setlbl">Colours</div>${seg('theme', p.theme, [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], 'Colours')}
        <button class="rowlink" data-act="describe"><span class="tx"><b>Describe the scene</b><span>What is happening in the valley, as plain text. Made for screen readers.</span></span>${IC.chev}</button>
      </div></section>
      <section class="sect"><h2>Account <span class="muted small">optional</span></h2><div id="yv-acct">${account(A)}</div></section>
      <section class="sect"><h2>About</h2><div class="card">
        <a class="rowlink" href="./privacy.html"><span class="tx"><b>Privacy</b><span>What this page keeps, and where.</span></span>${IC.chev}</a>
        <a class="rowlink" href="./saga.html"><span class="tx"><b>The old page</b><span>The earlier Emberwick, with its books and its map.</span></span>${IC.chev}</a>
      </div><p class="note">Every line you read here is true of the valley, and every choice has a reason on record. Nothing is made up for show.</p></section></div>`; },
  };
}
export function open(A) { acct.err = ''; A.push('you', view(A)); }

// --- time: each valley's own control ---------------------------------------------------------------------------------------
const SKIPS = [['An hour', 1], ['Until morning', -1], ['A day', 24], ['A week', 168], ['A season', 24 * 91], ['A year', 24 * 365]];
function timeBody(A) {
  const W = A.W, c = A.read.clock(W.sim), st = W.state;
  const top = html`<p><b class="clock big">${c.time}</b> · ${c.part} · ${c.date}</p><p class="muted small">${A.read.weather(W.sim)}</p><div class="sunline"><span>${IC.sun} Sunrise ${c.up}</span><span>Sunset ${c.down} ${IC.moon}</span></div>`;
  if (A.shared) { const n = W.sharedNow.watchers; return html`${top}
    ${W.sharedNow.clock === 'et' ? html`${because('Real time, New York’s', 'A second here is a second there. Its hour, its date and its season are those of New York today, summer time and all. The valley keeps going when you close this page.')}
    ${because('The Turning', 'Every Sunday at 7:00 pm in New York the valley lives one whole year in a moment, and comes back on the same date and hour, a year older. Sand added to the hourglass brings it sooner, never sooner than three days after the last.')}`
    : because(W.state.rate > 1 ? `${W.state.rate} times real time` : 'Real time', W.state.rate > 1 ? `An hour here is ${Math.round(60 / W.state.rate)} minutes there. This valley began before the hourglass and keeps its old pace until its new age begins.` : 'A second here is a second there. The valley keeps going when you close this page.')}
    ${n != null ? html`<p class="pad0"><b>${many(n, 'person is', 'people are')} watching</b> this same moment now.</p>` : ''}
    <p class="note">The shared valley can't be sped up, because everyone watches the same moment. Want to go faster? <b>My valley</b> lets you.</p>
    <div class="btnrow">${W.sharedNow.clock === 'et' ? html`<button class="btn ghost" data-act="hourglass">The hourglass</button>` : ''}<button class="btn ghost" data-act="valley" data-v="mine">Open My valley</button><button class="btn primary" data-act="closeSheet">OK</button></div>`; }
  const sp = [[0, 'Pause', ''], [1, '1×', 'real time'], [10, '10×', ''], [100, '100×', ''], [1000, '1000×', 'fastest']];
  return html`${top}<h3>How fast?</h3><div class="speed" role="group" aria-label="Speed">${sp.map(([v, l, s]) => html`<button data-act="speed" data-v="${v}" aria-pressed="${!st.skip && st.rate === v}"><span>${l}${s ? html`<small>${s}</small>` : ''}</span></button>`)}</div>
    <p class="muted small">At 1000×, a whole day takes 86 seconds. Any speed works on a phone; the picture gets simpler if it has to.</p>
    <h3 class="sub3">Or skip ahead</h3><p class="muted small">The valley lives through it properly. You just don't have to watch.</p>
    ${st.skip ? html`<div class="btnrow"><button class="btn primary" data-act="stopSkip">Stop here</button></div>` : html`<div class="skips">${SKIPS.map(([l, h]) => html`<button class="btn ghost" data-act="skip" data-h="${h}" data-l="${l}">${l}</button>`)}</div>`}`;
}
export function timeSheet(A) { A.openSheet({ title: A.shared ? 'Time in the valley' : 'Time and speed', kind: 'time', body: timeBody(A), tick: (root) => setHtml(root, timeBody(A)) }); }

// --- the scene in words -----------------------------------------------------------------------------------------------------
export function describe(A) {
  const sim = A.sim, c = A.read.clock(sim), vs = A.read.villages(sim), now = A.read.happening(sim, A.W.state.rate);
  const up = sim.S.people.filter((p) => !p.gone && !p.asleep).length, n = sim.S.people.filter((p) => !p.gone).length;
  A.openSheet({ title: 'The scene in words', kind: 'describe', body: html`<p>It is ${c.time}, ${c.part.toLowerCase()}, ${c.date}. ${A.read.weather(sim)}.</p>
    <p>${many(n, 'person lives', 'people live')} in the valley, in ${many(vs.length, 'village')}. ${up} ${up === 1 ? 'is' : 'are'} awake.</p>
    <ul class="plain">${vs.map((v) => html`<li><button class="inl" data-act="village" data-id="${v.id}">${v.name}</button>: ${v.line}.</li>`)}</ul>
    ${now ? html`<h3 class="sub3">Happening now</h3><p>${now.quote ? html`${now.quote}: “${now.text}”` : now.text}</p>${now.why ? because('Why?', html`“${now.why}.”`) : ''}${now.who ? html`<div class="btnrow"><button class="btn ghost" data-act="person" data-id="${now.who.id}">Open ${now.who.name}'s page</button></div>` : ''}` : ''}
    <p class="note">Everything on the People, Stories and Tales pages is written as text too.</p>` });
}

export function install(A) {
  const again = () => { if ($('#yv-acct')) setHtml($('#yv-acct'), account(A)); };
  A.acts.text = (el) => { A.prefs.text = el.dataset.v; A.savePrefs(); A.redraw(); A.relayout(); };
  A.acts.theme = (el) => { A.prefs.theme = el.dataset.v; A.savePrefs(); A.redraw(); };
  A.acts.pref = (el) => {
    const k = el.dataset.k, on = !A.prefs[k]; A.prefs[k] = on; A.savePrefs();
    if (k === 'battery') { A.W.look.set(on ? 3 : 'auto', performance.now()); A.toast(on ? 'Saving battery: the picture is simpler now.' : 'The picture chooses its own detail again.'); }
    if (k === 'matters') { A.W.followStory(on); if (on) A.toast('The picture now moves to what is happening. Drag it to take over.'); }
    if (k === 'still') A.toast(on ? 'Less movement: slides and effects are off.' : 'Movement is back on.');
    if (k === 'tags') { A.setTags(on); A.toast(on ? 'Name tags are on. Tap a name in the picture to open that person.' : 'Name tags are off.'); }
    el.setAttribute('aria-checked', String(on));
  };
  A.acts.speed = (el) => { const W = A.W; if (W.state.skip) W.pass(0); W.setRate(+el.dataset.v); A.drawTime(); A.sheetBody(timeBody(A)); };
  A.acts.skip = (el) => {
    const W = A.W; let h = +el.dataset.h;
    if (h < 0) { const sun = W.sim.sun(), t = W.S.t % 24; h = ((sun.up + 0.5 - t) % 24 + 24) % 24 || 24; }
    if (W.state.rate === 0) W.setRate(W.state.was || 1);
    W.pass(h, { label: el.dataset.l }); A.closeSheet(); A.go('valley'); A.drawTime();
    A.toast(`Skipping ahead: ${el.dataset.l.toLowerCase()}. The valley is living through it.`);
  };
  A.acts.acct = async (el) => {
    const a = A.follows.account, v = el.dataset.v, code = () => ($('#ac-in')?.value || '').trim();
    acct.err = '';
    if (v === 'cancel' || v === 'done') { acct.step = ''; acct.code = ''; return again(); }
    if (v === 'signin' || v === 'erase') { acct.step = v; again(); return $('#ac-in')?.focus(); }
    if (acct.busy) return; acct.busy = true; again();
    try {
      if (v === 'start') { const r = await a.start(); if (r.ok) { acct.step = 'made'; acct.code = r.code; } else acct.err = r.why; }
      else if (v === 'signinGo') { const r = await a.signin(code()); if (r.ok) { acct.step = ''; A.toast(`Welcome back, ${r.name}.`); } else acct.err = r.why; }
      else if (v === 'signout') { await a.signout(false); acct.step = ''; A.toast('Signed out. Who you follow stays with the account.'); }
      else if (v === 'eraseGo') { const r = await a.erase(code()); if (r.ok) { acct.step = ''; A.toast('Your account is deleted.'); } else acct.err = r.why; }
      else if (v === 'download') { const r = await a.download(); if (r.ok) { const u = URL.createObjectURL(new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' })), l = document.createElement('a'); l.href = u; l.download = 'emberwick-account.json'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); } else acct.err = r.why; }
    } finally { acct.busy = false; again(); }
  };
  A.onFollows(again);
}
