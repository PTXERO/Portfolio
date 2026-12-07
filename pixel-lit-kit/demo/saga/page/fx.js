// Emberwick Saga, the page: marks laid over the picture (moved from demo/saga.js). The ring under whoever is chosen, and
// the aim where a power of the weather would land.
import * as THREE from 'three';
import { WALKS } from '../sim.js?b=26';
import { sim, stage, ground2, view, wx, TAU, frame } from './hub.js?b=26';
import { folk } from './folk.js?b=26';

const at = [0, 0, -1];
export let ring = null, aim = null;
// The ring under whoever is chosen. It lies on the ground where their figure is drawn, as wide as they are, and it is
// drawn in two halves: the far half before anybody stands on it (after the ground: see bind()), so their figure hides
// it as it would a ring painted on the ground; the near half last of all, tested against what is drawn in front of it,
// so a house or a wall between it and the eye hides it as it hides them. That half is drawn a little nearer the eye than
// it lies (0.6 m along the line of sight: the view is square-on, so it is drawn on the same pixels), so the grass at
// their feet and their own figure do not hide it; anything further in front, a house they stand behind, does.
const circle = (from, n) => new THREE.BufferGeometry().setFromPoints(Array.from({ length: n }, (_, i) => { const a = (from + i / 20) * TAU; return new THREE.Vector3(Math.cos(a) * 0.5, 0.03, Math.sin(a) * 0.5); }));
function placeRing() {
  const { who } = view;
  // The ring goes where the figure is drawn (through a doorway, on the door's path, not the room's middle) and is as wide
  // as they are; once the doorway has taken them it marks nothing, so it goes too.
  const we = who && folk.get(who.id);
  ring.visible = !!who && !who.in && who.age >= WALKS && !(we && we.sprite.object.visible && we.fade >= 1);
  if (ring.visible) { if (we) ring.position.set(wx(we.x), 0, wx(we.z)); else { sim.pos(who, at); ring.position.set(wx(at[0]), 0, wx(at[1])); } ring.scale.setScalar(we ? Math.max(0.5, Math.min(1, we.tall / 0.95)) : 1); }
}
export function installPage() {
  ring = new THREE.Group(); ring.name = 'selection'; ring.rotation.y = Math.atan2(ground2.x, ground2.z);       // local +z towards the camera
  const nearer = new THREE.Vector3(0, stage.back.y, Math.hypot(stage.back.x, stage.back.z)).multiplyScalar(0.6);      // (towards the eye, in the ring's own frame)
  for (const [from, order, front] of [[0.5, -1, false], [0, 998, true]]) {
    const half = new THREE.Line(circle(from, 11), new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.5), depthTest: front, depthWrite: false, transparent: front }));
    if (front) half.position.copy(nearer);
    half.renderOrder = order; half.frustumCulled = false; ring.add(half);
  }
  stage.scene.add(ring);
  aim = new THREE.LineLoop(circle(0, 20), new THREE.LineBasicMaterial({ color: new THREE.Color(0.6, 1.4, 1.8), depthTest: false, transparent: true })); aim.renderOrder = 998; aim.frustumCulled = false; aim.scale.setScalar(3); aim.visible = false; stage.scene.add(aim);
  frame(92, 'ring', placeRing);
}
