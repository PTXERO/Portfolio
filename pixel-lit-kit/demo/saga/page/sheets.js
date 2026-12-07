// Emberwick Saga, the page: sprites and the sheets they are drawn from (moved from demo/saga.js). A sheet is baked once
// for a model and kept by its key; a sprite places one on the ground. What the lights see of a model, its shadow caster
// and the pose of that caster frame by frame, are made here too.
import * as THREE from 'three';
import { bakeSprite, createSprite } from '../../../src/index.js?b=28';
import { stage, wx } from './hub.js?b=28';

export const sprites = new Set(), sheets = new Map();
export function place(sh, x, z, options = {}) { const s = createSprite(stage, sh, options); s.position.set(wx(x), 0, wx(z)); stage.scene.add(s.object); sprites.add(s); return s; }
export function kill(s) { sprites.delete(s); s.dispose(); }
// The smallest cell that holds a model whole, in every frame and from every side it is drawn from, and where its
// origin falls in that cell. (A wide thing on the ground reaches well below its own middle on the screen.)
// (Every part is measured, shown in that frame or not; so a frame whose parts all stand just where they stood in a frame
// already measured, as in a tree's seasons or a building's steps, which only show and hide parts, is not measured again;
// a banner, whose cloth is moved point by point, is measured in every frame.)
const probe = new THREE.Vector3();
function fit(m, directions) {
  const n = m.frames ?? 1, R = stage.right, U = stage.up, lean = Math.hypot(U.x, U.z), met = []; let W = 0, lo = 0, hi = 0, top = 0;
  for (let f = 0; f < n; f++) {
    m.pose?.(m.object, f / n); m.object.updateMatrixWorld(true);
    if (n > 1) { const at = []; m.object.traverse((o) => { if (o.isMesh) at.push(o.geometry, o.geometry.attributes.position.version, ...o.matrixWorld.elements); }); if (met.some((b) => b.length === at.length && b.every((x, i) => x === at[i]))) continue; met.push(at); }
    m.object.traverse((o) => {
      if (!o.isMesh) return; const at = o.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) {
        probe.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld); top = Math.max(top, probe.y);
        if (directions > 1) { const r = Math.hypot(probe.x, probe.z); W = Math.max(W, r); lo = Math.min(lo, probe.y * U.y - r * lean); hi = Math.max(hi, probe.y * U.y + r * lean); }
        else { const y = probe.dot(U); W = Math.max(W, Math.abs(probe.dot(R))); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      }
    });
  }
  if (n > 1) m.pose(m.object, 0);
  const t = stage.texel, cell = Math.ceil((Math.max(2 * W, hi - lo) / t + 6) / 8) * 8;
  return { cell, anchor: (Math.ceil(-lo / t) + 3) / cell, top: top * U.y / t };          // top: how tall it stands on the screen, in texels
}
export function sheet(key, make, directions = 4) { let s = sheets.get(key); if (!s) { const m = make(), f = fit(m, directions); s = bakeSprite(stage, m.object, { ...f, directions, frames: m.frames ?? 1, pose: m.pose }); s.model = m; s.top = f.top; sheets.set(key, s); } return s; }
// What the lights see: a copy of the model (sharing its geometry) that shows the same parts as the frame being drawn.
// (What a model keeps for the eye only, a tree's leaves say, the lights pass over; what it keeps for the lights only, they see.)
function visible(sh) {
  if (sh.vis) return sh.vis; const m = sh.model, n = sh.frames, list = []; m.object.traverse((o) => list.push(o)); sh.vis = [];
  for (let f = 0; f < n; f++) { m.pose?.(m.object, f / n); sh.vis.push(Uint8Array.from(list, (o) => (o.visible && o.userData.kind !== 'glow' ? 1 : 0))); }
  m.pose?.(m.object, 0); return sh.vis;
}
export const shadowPose = (sh) => { if (sh.frames < 2) return null; const vis = visible(sh), n = sh.frames; return (obj, t) => { const f = Math.round(t * n) % n; if (obj.userData.shown === f) return; obj.userData.shown = f; let i = 0; obj.traverse((o) => { if (i) o.visible = vis[f][i] === 1; i++; }); }; };
export const shadow = (sh) => sh.model.object.clone();
export const prop = (key, make, x, z, dirs = 4, o = {}) => { const sh = sheet(key, make, dirs); return place(sh, x, z, o.noShadow ? o : { caster: shadow(sh), casterPose: shadowPose(sh), ...o }); };
// (A thing's sheet made while a frame's budget holds, as on a lighter picture step, is drawn a few tiles a frame, as a
// person's is (folk.js bakeBit): making(make) makes its sprites with every new sheet handed to those jobs, and whatever
// uses one is not shown until it is whole.)
export const sheetJobs = [], takeSheet = (job) => { job.sheet.pending = true; sheetJobs.push(job); };
export const making = (make) => { stage.later = takeSheet; try { return make(); } finally { stage.later = null; } };
