// Emberwick Saga, the page: the animals (moved from demo/saga.js). Sheep, deer and wolves at their size, walking, running,
// grazing or standing; and what a tap on one says.
import { sim, S, view, wx, time, village, years, frame, teller, picker } from './hub.js?b=34';
import { YEAR, DAY, MS } from '../sim.js?b=34';
import * as P from './props.js?b=34';
import { sheet, place, kill, shadow } from './sheets.js?b=34';
import { animals as copy, clock } from './news.js?b=34';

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
// What a touch on something that is neither a person nor a building says: an animal's sex and age and whether she is
// carrying, a tree's kind and years, a lamp, the path underfoot.
// A young one keeps by its mother only while it is at heel, as wild.js heel() has it: a lamb to four months, a fawn to
// eight. Wolf cubs run with the pack, not at their mother's heel.
const HEEL = { sheep: 4, deer: 8 };
// A grown sheep's fleece, from what is known of it. The flock is reckoned on the morning of the 40th day of the year
// (town.js): every sheep grown by then is to be shorn, and is in full fleece until it is. Shearing (work.js FX.shear)
// leaves held at 0. A lamb is marked shorn so that nobody shears it, and so is a sheep bought from a drover: neither has
// been shorn here, so neither is 'shorn this year'. Of a drover's sheep nothing is said: nobody here knows. A sheep the
// reckoning has never touched is the first flock before its first shearing, or else a ram from a drover.
function fleece(a, y, v) {
  if (a.type !== 'sheep' || y < 0.8) return '';
  if (a.shorn === undefined) return S.t < 40 * DAY + 5 ? ', in full fleece' : '';
  if (!a.shorn) return ', in full fleece';
  const since = S.t % YEAR - (40 * DAY + 5);                                 // hours since this year's reckoning; below 0, not yet
  if (a.held === 0) return !v?.pop ? '' : since < 0 ? ', shorn last year' : y - since / YEAR >= 0.8 ? ', shorn this year' : '';
  return a.mum ? ', in its first fleece' : '';
}
// What a tap on an animal says (and its card's line): what it is, its age, its young, its fleece, whose flock.
export function animalLine(a) {
  const y = (S.t - a.born) / YEAR, f = a.sex === 'f', small = y < 0.75, v = a.v && village(a.v), due = a.due ? Math.max(1, Math.round((a.due - S.t) / 24)) : 0;
  const name = a.type === 'sheep' ? (small ? `A ${f ? 'ewe' : 'ram'} lamb` : f ? 'A ewe' : 'A ram') : a.type === 'deer' ? (small ? `A ${f ? 'doe' : 'buck'} fawn` : f ? 'A doe' : 'A stag') : small ? `A wolf cub, ${f ? 'female' : 'male'}` : f ? 'A she-wolf' : 'A dog wolf';
  return `${name}, ${years(y)}${due ? `, ${a.type === 'sheep' ? 'in lamb' : 'carrying a fawn'}, due in ${due > 13 ? `${Math.round(due / 7)} weeks` : `${due} day${due === 1 ? '' : 's'}`}` : ''}${HEEL[a.type] && y * 12 < HEEL[a.type] && a.mum && S.animals.some((m) => m.id === a.mum && !m.gone) ? ', keeping by its mother' : ''}${fleece(a, y, v)}${v ? `. One of ${v.name}'s flock` : ''}.`;
}
function nearest(x, z) { let a = null, bd = 1.0; for (const o of S.animals) { if (o.gone) continue; sim.pos(o, at); const d = Math.hypot(at[0] - x, at[1] - z - 0.2); if (d < bd) { bd = d; a = o; } } return a ? [a, bd] : null; }
function tellAnimal(x, z) { const n = nearest(x, z); return n ? animalLine(n[0]) : null; }
function pickAnimal(x, z, s) { const n = nearest(x, z); return n ? [{ ref: `an${n[0].id}`, d: n[1], r: 1.0 * s }] : null; }
// Another world bound (demo/saga.js bind): none of this one's animals is drawn any more.
export function clearBeasts() { for (const [, s] of beasts) kill(s); beasts.clear(); }
export function installPage() {
  frame(70, 'animals', animals);
  teller(10, tellAnimal); picker(35, 'animal', pickAnimal);
}
