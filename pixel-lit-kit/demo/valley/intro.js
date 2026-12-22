// Emberwick, the new page: the first visit. Three short cards over the valley, shown once in this browser (the
// address's intro=0 leaves them out; intro=1 shows them again). Skip, Escape or the browser's back ends them at any
// card. They say what the page is and how to use it; nothing in them is about any villager.
import { $, html, px } from './dom.js?b=72';

const KEY = 'emberwick-valley-intro';
const CARDS = [
  ['flame', 'A valley that lives', 'Everyone here lives a real life: they work, eat, fall in love and grow old. Tap anyone in the picture to read what they are doing, and why.'],
  ['house', 'Two valleys', 'The shared valley runs in real time, and everyone watching sees the same moment. My valley is yours alone: speed it up, skip ahead, and use your powers.'],
  ['heal', 'Follow someone', 'Follow a person, a family or a settlement. When you come back, their news comes first.'],
];
let at = 0, on = false;
function card(i, swap) {
  const [icon, head, text] = CARDS[i], last = i === CARDS.length - 1;
  return html`<div class="icard${swap ? ' next' : ''}"><div class="ihead">${px(icon)}<h2 id="in-title">${head}</h2></div><p>${text}</p>
    <div class="idots" role="img" aria-label="Card ${i + 1} of ${CARDS.length}">${CARDS.map((_, k) => html`<i class="${k === i ? 'on' : ''}"></i>`)}</div>
    <div class="btnrow">${last ? '' : html`<button class="btn ghost" data-act="introSkip">Skip</button>`}<button class="btn primary" data-act="introNext" id="in-next">${last ? 'Start watching' : 'Next'}</button></div></div>`;
}
export function offer(A) {
  const ask = A.query.get('intro');
  if (ask === '0' || (ask !== '1' && A.store.get(KEY, false))) return false;
  A.store.set(KEY, true);
  const el = $('#intro'); at = 0; on = true;
  el.innerHTML = String(card(0, false)); el.hidden = false;
  A.openLayer('intro', () => { on = false; el.hidden = true; el.innerHTML = ''; });
  $('#in-next', el).focus({ preventScroll: true });
  return true;
}
export function install(A) {
  const el = $('#intro');
  A.acts.introSkip = () => A.closeLayer('intro');
  A.acts.introNext = () => { if (!on) return; if (at >= CARDS.length - 1) return A.closeLayer('intro'); at++; el.innerHTML = String(card(at, true)); $('#in-next', el).focus({ preventScroll: true }); };
  el.addEventListener('keydown', (e) => A.trap(el, e));
}
