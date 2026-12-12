// Emberwick Saga, the page: its own copy of the people and the animals, kept from the simulation's messages (build 35,
// the plan's rehearsal for a server). The page draws people and animals from this copy alone (folk.js, beasts.js, fx.js's
// ring), never from the simulation's own people and animals.
// What comes (sim.news(), demo/saga/sim.js 'the first messages'): 'picture', everyone and every animal as they are, when
// the page begins to listen and again after a skip or a catch-up; 'act', an act begun, with who, what, where from and to,
// when and for how long, and for the last act of each in a moment what is needed to draw them now (s); 'state', the same
// without an act (the hour's round, a god's hand); 'gone', one taken out of the world; 'sky', a stroke from the sky (a
// bolt of lightning, a falling star, a bloom), handed on to fx.js and weatherview.js to draw.
// Each frame, before anything is drawn, the page listens (sim.listen(true): after a skip or a catch-up that brings a fresh
// picture first) and takes what has come. While time is let pass or caught up the simulation notes nothing (demo/saga.js
// leap, repay: listen(false)), so a skip or a catch-up costs what it did; a frame drawn meanwhile is given one fresh picture.
// The copy keeps the world's order (a newcomer's number is higher than any before, as the world adds them at its end).
import { sim, frame } from './hub.js?b=40';

export const people = new Map(), animals = new Map();
export const clock = { ms: 0 };                                                    // the simulation's time when the copy was last brought up to date
export const sky = [];                                                             // strokes from the sky not yet taken up (fx.js, weatherview.js)
const top = { p: 0, a: 0 };
function put(map, s, of) {
  if (map.has(s.id) || s.id > top[of]) { map.set(s.id, s); if (s.id > top[of]) top[of] = s.id; return; }
  map.set(s.id, s); const all = [...map.values()].sort((a, b) => a.id - b.id); map.clear(); for (const r of all) map.set(r.id, r);
}
// Take in what the simulation has sent, in order.
export function apply(list) {
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (m.k === 'picture') {
      people.clear(); animals.clear(); top.p = top.a = 0;
      for (const s of m.people) { people.set(s.id, s); top.p = Math.max(top.p, s.id); }
      for (const s of m.animals) { animals.set(s.id, s); top.a = Math.max(top.a, s.id); }
    } else if (m.k === 'gone') (m.of === 'a' ? animals : people).delete(m.who);
    else if (m.k === 'sky') sky.push(m);
    else if (m.s) put(m.of === 'a' ? animals : people, m.s, m.of);
  }
}
// Listen, and bring the copy up to date (each frame, first; and when a world is bound, before anything is drawn of it).
export function catchUp() { sim.listen(true); const list = sim.news(); if (list.length) apply(list); clock.ms = sim.ms(); }
// Another world bound (demo/saga.js bind): nothing of the last one is kept.
export function clearNews() { people.clear(); animals.clear(); sky.length = 0; top.p = top.a = 0; }
export function installPage() {
  frame(-5, 'news', catchUp);
}
