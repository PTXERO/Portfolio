// Emberwick Saga, the page: the animals (moved from demo/saga.js). Sheep, deer and wolves at their size, walking, running,
// grazing or standing; and what a tap on one says.
import { sim, view, wx, time, frame } from './hub.js?b=37';
import { YEAR, MS } from '../sim.js?b=37';
import * as P from './props.js?b=37';
import { sheet, place, kill, shadow } from './sheets.js?b=37';
import { animals as copy, clock } from './news.js?b=37';

const at = [0, 0, -1];
export const beasts = new Map();
const BEAST = { sheep: () => P.makeSheep(), deer: () => P.makeDeer(), wolf: () => P.makeWolf() };
// The young are small: a lamb, a fawn or a cub is half its mother's size at first, three quarters by three months, grown by nine.
const SCALE = [0.5, 0.74, 1], sizeOf = (a) => { const y = (clock.ms / MS - a.born) / YEAR; return y < 0.25 ? 0 : y < 0.75 ? 1 : 2; };
const beastSheet = (a, k) => sheet(k === 2 ? a.type : `${a.type}:${k}`, () => { const m = BEAST[a.type](); m.object.scale.setScalar(SCALE[k]); return m; }, 8);
function animals() {
  const { dt, tempo, inRect } = view;
  // animals, from the page's copy of them (news.js)
  const alive = new Set();
  for (const a of copy.values()) {
    if (a.gone) continue; alive.add(a.id); sim.pos(a, at); let s = beasts.get(a.id); const k = sizeOf(a);
    if (s && s.size !== k) { kill(s); beasts.delete(a.id); s = null; }                                 // it has grown
    if (!s) { if (!inRect(wx(at[0]), wx(at[1]), 3)) continue; const sh = beastSheet(a, k); s = place(sh, at[0], at[1], { caster: shadow(sh) }); s.size = k; s.ax = at[0]; s.az = at[1]; s.walk = (a.id % 7) / 7; beasts.set(a.id, s); }
    const d = Math.hypot(at[0] - s.ax, at[1] - s.az), moving = !!a.leg, run = a.act === 'run'; s.ax = at[0]; s.az = at[1];
    if (moving && tempo) s.walk += Math.min(d / ((run ? 1.6 : 0.75) * SCALE[k]), dt * (run ? 4 : 2.4) / SCALE[k]);
    const [from, n] = moving ? [0, 4] : a.act === 'graze' ? [4, 2] : [6, 1];
    s.position.set(wx(at[0]), 0, wx(at[1])); s.face(a.heading).frame(from + (moving ? Math.floor(s.walk * n) % n : Math.floor(time * 0.8 * (tempo ? 1 : 0) + a.id) % n));
  }
  for (const [id, s] of beasts) if (!alive.has(id)) { kill(s); beasts.delete(id); }
}
// (What a tap on an animal finds and says is the teller's since build 37: demo/saga/tell/lines.js.)
// Another world bound (demo/saga.js bind): none of this one's animals is drawn any more.
export function clearBeasts() { for (const [, s] of beasts) kill(s); beasts.clear(); }
export function installPage() {
  frame(70, 'animals', animals);
}
