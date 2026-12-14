// Emberwick Saga, the page: the camera's place each frame (moved from demo/saga.js). Following whoever is chosen (or
// flying to what a card shows), anywhere on the land (build 53: past the valley's rim too), and what of the ground is in view (view.inRect), for every step
// after it.
// Follow the story (build 32): off until the watcher turns it on (furniture.js: the rail's button), and then the camera
// drifts to whatever is most worth watching now, as sim.story.watch ranks it: a tale being told at a fire, or the story of
// what was written in the last hour (a fight, a birth, a fire, a raid), by its worth as the Chronicle ranks stories, the
// less the older it is. It stays at least twelve of the page's seconds where it went (a telling, until it is told), and
// moves on sooner only for something worth twice as much; then to the best it has not shown in the last five minutes, or
// it stays. Every move has its reason (story.why, the line over the picture: "Following: Haris is telling The First-Born
// of Millwick"), and a move to a place out of view is shown first by an arrow at the picture's edge (story.arrow, drawn by
// furniture.js). A tap or a drag on the picture turns it off. Off, it costs one test of story.on a frame, and asks nothing.
import * as THREE from 'three';
import { sim, stage, ground2, HALF, state, view, wx, frame } from './hub.js?b=59';
import { people } from './news.js?b=59';

const target = new THREE.Vector3(), at = [0, 0, -1];
export const story = { on: false, cur: null, why: '', since: 0, asked: -1e9, seen: new Map(), arrow: 0, to: null, wait: null, moves: 0 };
export const FAR = 30000;                                                 // metres past the valley's rim the picture may go
const DWELL = 12000, ASK = 1500, AGAIN = 300000, LEAD = 800, DRIFT = 30;
// turn it on or off (on: the person followed is let go, and the first choice is made on the next frame)
export function followStory(on) {
  story.on = !!on; story.cur = null; story.asked = -1e9; story.wait = null; story.arrow = 0; story.to = null; story.seen.clear();
  story.why = on ? 'Following the story: looking for what is worth watching' : '';
  if (on) { state.follow = false; } else if (state.fly && state.fly.slow) state.fly = null;
}
// where a choice is on the land, in tiles: its own spot, else where the one it is about is now
function spotOf(c) { if (c.at) return [c.at.x, c.at.z]; const p = c.who ? sim.person(c.who) : null; if (!p || p.gone) return null; const q = sim.pos(p, [0, 0, -1]); return [q[0], q[1]]; }
function steer(now) {
  // a move waiting for its arrow to be seen
  if (story.wait && now >= story.wait.at) { state.follow = false; state.fly = { x: story.wait.x, z: story.wait.z, slow: true }; story.wait = null; }
  if (now - story.asked < ASK) return;
  story.asked = now;
  // the stories of the last real minute of watching at this speed (at least the last hour of the valley's, at most a day)
  const hours = Math.max(1, Math.min(24, (state.rate || 0) / 60)), list = sim.story.watch({ hours });
  const cur = story.cur, live = cur ? list.find((c) => c.key === cur.key) || null : null;
  for (const [k, t] of story.seen) if (now - t > AGAIN) story.seen.delete(k);
  const best = list.find((c) => !story.seen.has(c.key) && spotOf(c)) || null;
  if (cur) {
    const held = now - story.since < DWELL || (cur.kind === 'telling' && live);
    if (held && !(best && best.score > 2 * (live ? live.score : cur.score) && now - story.since > 4000)) return;
    if (!best) { if (cur.kind === 'telling' && !live) { story.why = `Following the story: ${cur.text.replace(' is telling ', ' was telling ')}; nothing new to watch yet`; story.cur = { ...cur, kind: 'told' }; } return; }
  }
  if (!best) { story.why = 'Following the story: nothing to watch just now'; return; }
  const pos = spotOf(best); story.cur = best; story.since = now; story.seen.set(best.key, now); story.moves++;
  story.why = `Following: ${best.text}`; story.to = pos;
  const x = wx(pos[0]), z = wx(pos[1]), out = view.inRect ? !view.inRect(x, z, -2) : false;
  if (out) { story.arrow = now; story.wait = { x, z, at: now + LEAD }; } else { story.arrow = 0; story.wait = null; state.follow = false; state.fly = { x, z, slow: true }; }
}
function focus() {
  const { dt, fast } = view;
  if (story.on) steer(view.now);
  // camera
  const who = state.sel ? people.get(state.sel) || null : null;                     // (the page's copy of them: news.js)
  if (who && state.follow && !state.pan) { sim.pos(who, at); target.set(wx(at[0]), 0.8, wx(at[1])); stage.focus.lerp(target, 1 - Math.exp(-dt * (fast ? 12 : 3))); }
  // a card's thing flown into view (furniture.js, the camera rule; 'Show on the picture'): until it is there, or a finger
  // takes the land. (Following the story it drifts, at most DRIFT metres a second, slowly enough to see the land go by.)
  else if (state.fly && !state.pan) { target.set(state.fly.x, 0.8, state.fly.z); const d = Math.hypot(stage.focus.x - target.x, stage.focus.z - target.z), k = 1 - Math.exp(-dt * (state.fly.slow ? 1.4 : 5)); stage.focus.lerp(target, state.fly.slow && d * k > DRIFT * dt ? DRIFT * dt / d : k); if (Math.hypot(stage.focus.x - target.x, stage.focus.z - target.z) < 0.05) { stage.focus.x = target.x; stage.focus.z = target.z; state.fly = null; } }
  // (build 53: the land has no edge, and the picture may go past the valley's rim as far as anyone likes to pan. It is
  // held within FAR metres of the valley only so that the picture's own numbers stay exact to the texel.)
  stage.focus.x = Math.max(-HALF - FAR, Math.min(HALF + FAR, stage.focus.x)); stage.focus.z = Math.max(-HALF - FAR, Math.min(HALF + FAR, stage.focus.z)); stage.focus.y = 0.8;
  const hw = stage.width * stage.texel / 2, hh = stage.height * stage.texel / 2 / stage.back.y;
  const inRect = (x, z, margin) => { const dx = x - stage.focus.x, dz = z - stage.focus.z, a = dx * stage.right.x + dz * stage.right.z, b = dx * ground2.x + dz * ground2.z; return Math.abs(a) < hw + margin && Math.abs(b) < hh + margin + 3; };
  view.who = who; view.hw = hw; view.hh = hh; view.inRect = inRect;
}
export function installPage() {
  frame(20, 'focus', focus);
}
