// Emberwick Saga, the page: the four books (Village, People, Chronicle, Lore) as the page holds them (build 37). Their
// pages are made by the teller beside the simulation (demo/saga/tell/book_*.js) and asked for through the route
// (page/route.js): the page knows each book's name, key, question and help, and asks for its pages, a page's words (only
// when the key of what it shows has changed), a tap on its controls, the marks on the People book's rows, a name looked
// for. While the world runs ahead in the worker, a book shows what the worker last said of it and is drawn again when it
// says more (later).
// Also the catch-up card's words for somebody coming back (away), asked of the world as it runs.
import { UI } from './hub.js?b=39';
import { ask, askNow, live, tapOf } from './route.js?b=39';

const LATER = [];
// later(fn): fn() is told when the worker has said something new of a book that is open (furniture.js draws it again)
export function later(fn) { LATER.push(fn); }
const again = () => { for (const f of LATER) f(); };
const seen = new Map();                                                            // the words of each book's page last drawn, by id|page
const own = { inView: () => true };
function proxy(b) {
  const q = (o) => ({ q: 'book', id: b.id, ...o });
  const page = () => UI.state.book?.page ?? null;
  const spec = {
    label: b.label, key: b.key, question: b.question, help: b.help, swipe: b.swipe, ...(b.bar === undefined ? {} : { bar: b.bar }),
    pages: () => live(q({ op: 'pages' }), `${b.id}:pages`, again) || [],
    first: () => live(q({ op: 'first' }), `${b.id}:first`, again),
    // the key of what a page shows and its words, asked at once: the words wait for draw
    stamp: (pg) => {
      const k = `${b.id}|${pg}`, was = seen.get(k), a = live(q({ op: 'draw', page: pg, stamp: was?.stamp }), `${b.id}:draw:${pg}`, again);
      if (a && !a.same) seen.set(k, { stamp: a.stamp, html: a.html });
      return a ? a.stamp : null;
    },
    draw: (pg) => { const k = `${b.id}|${pg}`; let w = seen.get(k); if (!w || w.html == null) { const a = askNow(q({ op: 'draw', page: pg })); w = { stamp: a?.stamp ?? null, html: a?.html ?? '' }; seen.set(k, w); } return w.html; },
  };
  if (b.card) spec.card = (pg) => live(q({ op: 'card', page: pg }), `${b.id}:card:${pg}`, again);
  // a tap on a page's own controls, taken by the teller that drew it: true, the page is to be drawn again (a tap answered
  // by the worker draws it again when the answer comes)
  const took = (a) => { if (a === undefined) return false; return !!(a && a.ok); };
  const tapped = (o) => { let now; const r = ask(q({ page: page(), ...o }), (a) => { if (now === undefined) now = a; else if (a && a.ok) again(); }); now = r === undefined ? null : r; return took(r); };
  if (b.act) spec.act = (name, el) => tapped({ op: 'act', name, tap: tapOf(el, el.closest('.bkbody')) });
  if (b.why) spec.why = (x) => tapped({ op: 'why', x });
  if (b.marks) {
    // the marks of the People book's rows, each second: who is a child, asleep, indoors (the teller's), off the picture (the page's own)
    spec.patch = (body) => {
      const m = live(q({ op: 'marks' }), `${b.id}:marks`); if (!m) return;
      const by = new Map(m.map((x) => [x[0], x]));
      for (const li of body.querySelectorAll('li.who[data-who]')) {
        const x = by.get(+li.dataset.who); if (!x) continue;
        UI.setAttr(li, 'class', x[1]);
        const mk = li.querySelector('.mk'), shown = x[2] ? '⌂' : own.inView(`p${x[0]}`) ? '' : '·';
        UI.setText(mk, shown); UI.setAttr(mk, 'aria-label', x[2] ? 'indoors' : shown ? 'off the picture' : null);
      }
    };
    spec.set = (o) => Object.assign(own, o);
  }
  if (b.find) spec.input = (el) => { if (!el.dataset.find) return; const box = el.closest('.bkbody')?.querySelector('.found'); ask(q({ op: 'find', value: el.value }), (a) => { if (box && a) box.innerHTML = a.html; }); };
  UI.book(b.order, b.id, spec);
}
export function installPage() {
  for (const b of askNow({ q: 'books' }) || []) proxy(b);
}
// the catch-up card's words (furniture.js catchUp): of the world as it runs; while the worker runs it, what the world shown
// says until the worker's answer comes (then done is told again)
export function away(from, done) { let now; const r = ask({ q: 'away', from }, (a) => { if (now !== undefined && a) done(a); }); now = r === undefined ? null : r; return r ?? askNow({ q: 'away', from }); }
