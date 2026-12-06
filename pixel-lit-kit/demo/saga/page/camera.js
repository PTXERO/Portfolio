// Emberwick Saga, the page: the camera's place each frame (moved from demo/saga.js). Following whoever is chosen, kept
// within the valley, and what of the ground is in view (view.inRect), for every step after it.
import * as THREE from 'three';
import { sim, S, stage, ground2, HALF, state, view, wx, frame } from './hub.js?b=25';

const target = new THREE.Vector3(), at = [0, 0, -1];
function focus() {
  const { dt, fast } = view;
  // camera
  const who = state.sel ? S.people.find((p) => p.id === state.sel) : null;
  if (who && state.follow && !state.pan) { sim.pos(who, at); target.set(wx(at[0]), 0.8, wx(at[1])); stage.focus.lerp(target, 1 - Math.exp(-dt * (fast ? 12 : 3))); }
  stage.focus.x = Math.max(-HALF + 6, Math.min(HALF - 6, stage.focus.x)); stage.focus.z = Math.max(-HALF + 6, Math.min(HALF - 6, stage.focus.z)); stage.focus.y = 0.8;
  const hw = stage.width * stage.texel / 2, hh = stage.height * stage.texel / 2 / stage.back.y;
  const inRect = (x, z, margin) => { const dx = x - stage.focus.x, dz = z - stage.focus.z, a = dx * stage.right.x + dz * stage.right.z, b = dx * ground2.x + dz * ground2.z; return Math.abs(a) < hw + margin && Math.abs(b) < hh + margin + 3; };
  view.who = who; view.hw = hw; view.hh = hh; view.inRect = inRect;
}
export function installPage() {
  frame(20, 'focus', focus);
}
