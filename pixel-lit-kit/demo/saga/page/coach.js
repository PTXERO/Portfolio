// Emberwick Saga, the page: the first visit (UI-1), explained once, in three steps, over the picture:
//   1 tap anyone    how the valley began (its founding, as the chronicle has it) and an ask: tap anyone; 'waiting for your
//                   tap' where Next will be. It goes on only when a person is really tapped (a finger or the mouse on the
//                   picture, never a script); anything else tapped opens its card as ever and the step stays. On a phone
//                   the box stands at the foot of the free part of the picture, so that the folk above it can be tapped.
//   2 this is time  the strip's clock marked: a second is a second; behind it, speed, letting time pass, turning back
//   3 the weather   the rail's Powers marked: you are not their ruler, you are the weather
// Skip (or Esc) ends it at any step. Once ended it is never shown again in this browser (the viewer's setting 'coached'),
// unless asked for: Comfort's 'Show me around again', or ?first=1. Somebody coming back to a kept world never sees it.
// After it, each book has its small '?', and no book opens with a paragraph of explanation.
// It schedules nothing: it changes when somebody taps (and is read again with the furniture's second while it shows,
// written only where it changed), and its marks are classes on the furniture.
import { UI } from './hub.js?b=70';
import { askNow } from './route.js?b=70';

export function installPage() { UI.setting('coached', { default: false }); }

// createCoach({clock, powers, place(el), done(how)}) -> { el, start(), skip(), tapped(ref, trusted), refresh(), on, step }
// clock and powers: the elements steps 2 and 3 mark; place(el): sets where the card stands (the free rect's top);
// done('skip' | 'done'): told when it ends.
export function createCoach(o) {
  const doc = document;
  const h = (tag, attrs, ...kids) => { const el = doc.createElement(tag); if (attrs) for (const k in attrs) if (attrs[k] != null && attrs[k] !== false) el.setAttribute(k, attrs[k] === true ? '' : attrs[k]); for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : doc.createTextNode(String(c))); return el; };
  const num = h('p', { class: 'ck-n' }), title = h('h2', { class: 'ck-t', id: 'coach-title' }), text = h('div', { class: 'ck-x' });
  const skipBtn = h('button', { type: 'button', class: 'ck-skip' }, 'Skip'), nextBtn = h('button', { type: 'button', class: 'ck-next' }, 'Next');
  const wait = h('span', { class: 'ck-wait', role: 'status' }, 'waiting for your tap');
  const el = h('section', { class: 'coach', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'coach-title', hidden: true }, num, title, text, h('div', { class: 'row' }, wait, skipBtn, nextBtn));
  let step = 0;
  const founding = () => askNow({ q: 'founding' }) || '';                       // (the founding line, as the teller writes it)
  const STEPS = [
    null,
    () => { const f = founding(); return ['Tap anyone', `${f ? `<p>${f}</p>` : ''}<p class="ask">Everyone here is busy with something. Tap a person to see what they are doing, and why.</p>`]; },
    () => ['This is time', '<p>The clock up here is theirs: a second is a second. Tap it to make time run faster, let a night or a season go by, or turn back to an earlier moment. The four books below ask how each settlement is doing, who is who, what happened, and what they believe. A person\'s card opens their life and their family, and the Map shows where each year\'s stories happened.</p>'],
    () => ['You are the weather', '<p>You are not their ruler. Rain, lightning, wolves, a stranger, a bounty, a falling star: pick a power, then a place on the land, and watch what they decide it meant.</p>'],
  ];
  let shown = '';
  function paint() {
    UI.setAttr(el, 'hidden', !step);
    if (o.clock.classList.contains('coach-mark') !== (step === 2)) o.clock.classList.toggle('coach-mark', step === 2);
    if (o.powers.classList.contains('coach-mark') !== (step === 3)) o.powers.classList.toggle('coach-mark', step === 3);
    if (!step) { shown = ''; return; }
    const [t, html] = STEPS[step]();
    UI.setText(num, `${step} of 3`); UI.setText(title, t); if (html !== shown) { shown = html; text.innerHTML = html; }
    UI.setText(nextBtn, step === 3 ? 'Done' : 'Next'); UI.setAttr(nextBtn, 'hidden', step === 1); UI.setAttr(wait, 'hidden', step !== 1);
    UI.setAttr(el, 'data-step', String(step));
    o.place?.(el);
  }
  function end(how) { if (!step) return; step = 0; UI.set('coached', true); paint(); o.done?.(how); }
  skipBtn.onclick = () => end('skip');
  nextBtn.onclick = () => { if (step >= 3) end('done'); else { step++; paint(); } };
  el.addEventListener('click', (e) => { const a = e.target.closest('a[data-ref]'); if (a) { e.preventDefault(); o.open?.(a.dataset.ref); } });
  return {
    el,
    start() { step = 1; paint(); },
    skip() { const was = !!step; end('skip'); return was; },
    // a tap on the picture opened ref: a real tap (trusted) on a person moves step 1 on
    tapped(ref, trusted) { if (step === 1 && trusted && UI.kindOf(ref) === 'person') { step = 2; paint(); return true; } return false; },
    place() { if (step) o.place?.(el); },
    // each second while it shows (the world it tells of may have been changed under it): written only if it differs
    refresh() { if (step) paint(); },
    get on() { return !!step; }, get step() { return step; },
  };
}
