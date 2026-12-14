// Emberwick, the new page: name tags. A name under each person in the picture, for those who want them: off unless
// switched on in Settings (You), and remembered. A tap on a name opens that person's short page, as a tap on them does.
// The tags are moved when a frame of the picture has been drawn (world.js 'drawn'), from where the camera put each
// person: only a transform is written, and only when it changed; nothing of the page's layout is read. With the tags
// off, nothing here runs. At most sixteen show, those followed first and then the nearest the middle, and a name that
// would lie over another is left out.
import { $ } from './dom.js?b=53';
import { peek } from './people.js?b=53';

const MOST = 16;
export function install(A) {
  const W = A.W, layer = $('#tags'), pool = new Map(), at = [0, 0];
  let off = null, turn = 0;
  const clear = () => { for (const t of pool.values()) t.el.remove(); pool.clear(); };
  function draw() {
    const box = A.stageBox(); if (!box || W.replaying || W.switching) return clear();
    turn++;
    const list = [];
    W.eachShown((id, x, z) => {
      W.screenOf(x, 0, z, at); const px = at[0] - box.x, py = at[1] - box.y;
      if (px < 8 || py < 70 || px > box.w - 8 || py > box.h - 30) return;
      const had = pool.has(id), fol = A.follows.has('person', id);
      list.push([id, px, py, (fol ? 0 : had ? 1e6 : 2e6) + (px - box.w / 2) ** 2 + (py - box.h / 2) ** 2, fol]);
    });
    list.sort((a, b) => a[3] - b[3]);
    const placed = [];
    for (const [id, px, py, , fol] of list) {
      if (placed.length >= MOST) break;
      let t = pool.get(id);
      const name = t ? t.name : A.read.anyone(A.sim, id)?.name; if (!name) continue;
      const w = name.length * 8 + 22;
      if (placed.some((q) => Math.abs(q[0] - px) < (q[2] + w) / 2 + 2 && Math.abs(q[1] - py) < 26)) continue;
      placed.push([px, py, w]);
      if (!t) {
        const el = document.createElement('button'); el.className = 'tag'; el.dataset.act = 'peek'; el.dataset.id = id; el.setAttribute('aria-label', `${name}: open`);
        el.append(Object.assign(document.createElement('span'), { textContent: name }));
        t = { el, name, x: -1e9, y: -1e9, fol: null, turn }; pool.set(id, t); layer.append(el);
      }
      if (t.fol !== fol) { t.fol = fol; t.el.classList.toggle('fol', fol); }
      if (Math.abs(t.x - px) > 0.4 || Math.abs(t.y - py) > 0.4) { t.x = px; t.y = py; t.el.style.transform = `translate(calc(${px.toFixed(1)}px - 50%),${(py + 2).toFixed(1)}px)`; }
      t.turn = turn;
    }
    for (const [id, t] of pool) if (t.turn !== turn) { t.el.remove(); pool.delete(id); }
  }
  A.setTags = (on) => {
    layer.hidden = !on;
    if (on && !off) off = W.on('drawn', draw);
    if (!on && off) { off(); off = null; clear(); }
    W.wake();
  };
  A.acts.peek = (el) => peek(A, +el.dataset.id);
  W.on('valley', clear);
  if (A.prefs.tags) A.setTags(true);
}
