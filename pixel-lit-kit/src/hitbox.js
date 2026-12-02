import * as THREE from 'three';

// Hitboxes. Every shape is a capsule: a segment a→b with a radius. A sphere is
// a capsule whose ends coincide; an upright capsule stands in for a cylinder.
// One primitive means one overlap test for everything.
//
//   const world = createHitboxes(stage);
//   world.add({ owner: rock, kind: 'body', a: [0, 0.4, 0], b: [0, 0.9, 0], radius: 0.6, fixed: true });
//   world.attach(sprite, character);          // a character's whole set, following its animation
//   world.update(); world.resolve();          // each frame: follow, then push solid bodies apart
//   for (const c of world.contacts()) ...     // who touches whom
//
// Kinds: 'body' blocks movement, 'hurt' can be struck, 'hit' strikes,
// 'block' stops a strike, 'item' is anything else carried.

const COLORS = { body: [0.15, 1.0, 0.35], hurt: [1.0, 0.8, 0.1], hit: [1.0, 0.12, 0.1], block: [0.2, 0.6, 1.0], item: [0.8, 0.4, 1.0], touch: [1.6, 1.6, 1.6] };
const d1 = new THREE.Vector3(), d2 = new THREE.Vector3(), r = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3();
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Closest points between segments p1→q1 and p2→q2, written to pa and pb.
// Returns the squared distance between them.
export function closestSegments(p1, q1, p2, q2, outA = pa, outB = pb) {
  d1.subVectors(q1, p1); d2.subVectors(q2, p2); r.subVectors(p1, p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), EPS = 1e-9;
  let s = 0, t = 0;
  if (a <= EPS && e <= EPS) { /* two points */ }
  else if (a <= EPS) t = clamp01(f / e);
  else {
    const c = d1.dot(r);
    if (e <= EPS) s = clamp01(-c / a);
    else {
      const b = d1.dot(d2), den = a * e - b * b;
      s = den > EPS ? clamp01((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp01(-c / a); } else if (t > 1) { t = 1; s = clamp01((b - c) / a); }
    }
  }
  outA.copy(p1).addScaledVector(d1, s); outB.copy(p2).addScaledVector(d2, t);
  return outA.distanceToSquared(outB);
}

export function createHitboxes(stage = null) {
  const boxes = [];
  const quat = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);

  // Which kinds meet, and what the meeting is called.
  const meeting = (x, y) => {
    if (x.kind === 'body' && y.kind === 'body') return x.solid && y.solid ? 'solid' : null;
    for (const [h, o] of [[x, y], [y, x]]) if (h.kind === 'hit') { if (o.kind === 'hurt') return 'hit'; if (o.kind === 'block') return 'block'; }
    return null;
  };

  const world = {
    boxes,
    // owner: anything with a .position (a sprite). Local ends a and b are
    // relative to `anchor` (an Object3D, e.g. a joint) if given, otherwise to
    // the owner's position and heading. fixed owners are never pushed.
    add({ owner = null, name = '', kind = 'body', a = [0, 0, 0], b = a, radius = 0.3, anchor = null, solid = kind === 'body', fixed = false, data = null }) {
      const box = {
        owner, name, kind, radius, anchor, solid, fixed, data, enabled: true, touching: false,
        la: new THREE.Vector3(...a), lb: new THREE.Vector3(...b), a: new THREE.Vector3(), b: new THREE.Vector3(),
      };
      boxes.push(box);
      return box;
    },
    // Add every hitbox a character describes (see createCharacter().hitboxes).
    // `character` must be the copy used as the sprite's caster, so its joints
    // are posed and placed where the sprite is.
    attach(sprite, character, { fixed = false, solid = true, data = null } = {}) {
      return character.hitboxes.map((h) => world.add({ ...h, owner: sprite, fixed, solid: h.kind === 'body' && solid, data }));
    },
    remove(owner) { for (let i = boxes.length - 1; i >= 0; i--) if (boxes[i].owner === owner || boxes[i] === owner) boxes.splice(i, 1); },
    of(owner) { return boxes.filter((x) => x.owner === owner); },

    // Move every box to where its owner and joints are now.
    update() {
      const synced = new Set();
      for (const x of boxes) {
        const o = x.owner;
        x.touching = false;
        x.live = x.enabled && o?.object?.visible !== false;
        if (!x.live) continue;
        if (x.anchor) {
          if (o && !synced.has(o)) { synced.add(o); o.sync?.(); (o.caster ?? x.anchor).updateWorldMatrix(true, true); }
          else if (!o) x.anchor.updateWorldMatrix(true, false);
          x.a.copy(x.la).applyMatrix4(x.anchor.matrixWorld); x.b.copy(x.lb).applyMatrix4(x.anchor.matrixWorld);
        } else {
          quat.setFromAxisAngle(UP, o?.heading ?? 0);
          x.a.copy(x.la).applyQuaternion(quat); x.b.copy(x.lb).applyQuaternion(quat);
          if (o?.position) { x.a.add(o.position); x.b.add(o.position); }
        }
      }
      return world;
    },

    // Every overlapping pair that means something: 'solid' (two bodies),
    // 'hit' (a striker on something that can be hurt), 'block' (a striker on a
    // shield). normal points from a to b; depth is how far they overlap.
    contacts() {
      const out = [];
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const x = boxes[i], y = boxes[j];
        if (!x.live || !y.live || (x.owner && x.owner === y.owner)) continue;
        const type = meeting(x, y); if (!type) continue;
        const reach = x.radius + y.radius, dist2 = closestSegments(x.a, x.b, y.a, y.b);
        if (dist2 >= reach * reach) continue;
        const dist = Math.sqrt(dist2), normal = pb.clone().sub(pa);
        if (dist > 1e-6) normal.multiplyScalar(1 / dist); else normal.set(1, 0, 0);
        const strike = type !== 'solid' && y.kind === 'hit';       // put the striker first
        x.touching = y.touching = true;
        out.push({ type, a: strike ? y : x, b: strike ? x : y, depth: reach - dist, normal: strike ? normal.negate() : normal, point: pa.clone().addScaledVector(pb.clone().sub(pa), dist > 1e-6 ? x.radius / reach : 0.5) });
      }
      return out;
    },

    // Push overlapping solid bodies apart along the ground. Fixed owners stay
    // put; two free owners share the push. Moves owner.position.
    resolve(passes = 3) {
      let moved = 0;
      for (let n = 0; n < passes; n++) {
        let any = false;
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          const x = boxes[i], y = boxes[j];
          if (!x.live || !y.live || x.owner === y.owner || meeting(x, y) !== 'solid' || (x.fixed && y.fixed)) continue;
          const reach = x.radius + y.radius; if (closestSegments(x.a, x.b, y.a, y.b) >= reach * reach) continue;
          let nx = pb.x - pa.x, nz = pb.z - pa.z, flat = Math.sqrt(nx * nx + nz * nz);
          if (flat < 1e-6) { nx = 1; nz = 0; flat = 0; } else { nx /= flat; nz /= flat; }
          // Overlap measured along the ground, so bodies slide rather than climb.
          const gap = Math.sqrt(Math.max(0, reach * reach - (pb.y - pa.y) * (pb.y - pa.y))) - flat; if (gap <= 0) continue;
          const sx = x.fixed ? 0 : y.fixed ? 1 : 0.5, sy = y.fixed ? 0 : x.fixed ? 1 : 0.5;
          shift(x.owner, -nx * gap * sx, -nz * gap * sx); shift(y.owner, nx * gap * sy, nz * gap * sy);
          any = true; moved++;
        }
        if (!any) break;
      }
      return moved;
    },

    // First box a ray meets. Returns { box, distance, point } or null.
    ray(origin, direction, { kinds = null, far = 100 } = {}) {
      const end = origin.clone().addScaledVector(direction.clone().normalize(), far);
      let best = null;
      for (const x of boxes) {
        if (!x.live || (kinds && !kinds.includes(x.kind))) continue;
        if (closestSegments(origin, end, x.a, x.b) > x.radius * x.radius) continue;
        // Step back from the closest approach to the surface.
        const along = pa.distanceTo(origin), miss = pa.distanceTo(pb), distance = Math.max(0, along - Math.sqrt(Math.max(0, x.radius * x.radius - miss * miss)));
        if (!best || distance < best.distance) best = { box: x, distance };
      }
      if (best) best.point = origin.clone().addScaledVector(direction.clone().normalize(), best.distance);
      return best;
    },
    // Every box within `radius` of a point.
    near(point, radius = 0, kinds = null) {
      return boxes.filter((x) => x.live && (!kinds || kinds.includes(x.kind)) && closestSegments(point, point, x.a, x.b) < (radius + x.radius) * (radius + x.radius));
    },

    debug: null,
    // Draw the boxes as outlines in the scene. Call after contacts() so
    // touching boxes show up white.
    draw(visible = true, kinds = null) {
      if (!stage) return;
      if (!world.debug) {
        const geometry = new THREE.BufferGeometry(), max = 60000;
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage));
        geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage));
        world.debug = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true }));
        world.debug.frustumCulled = false; world.debug.renderOrder = 999;
        stage.scene.add(world.debug);
      }
      world.debug.visible = visible; if (!visible) return;
      const pos = world.debug.geometry.attributes.position, col = world.debug.geometry.attributes.color;
      let n = 0;
      const line = (p, q, c) => { if (n + 2 > pos.count) return; pos.setXYZ(n, p.x, p.y, p.z); col.setXYZ(n++, ...c); pos.setXYZ(n, q.x, q.y, q.z); col.setXYZ(n++, ...c); };
      const u = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();
      const arc = (centre, e1, e2, rad, from, to, c, steps = 10) => {
        for (let i = 0; i < steps; i++) {
          const s = from + (to - from) * i / steps, t = from + (to - from) * (i + 1) / steps;
          p.copy(centre).addScaledVector(e1, Math.cos(s) * rad).addScaledVector(e2, Math.sin(s) * rad);
          q.copy(centre).addScaledVector(e1, Math.cos(t) * rad).addScaledVector(e2, Math.sin(t) * rad);
          line(p, q, c);
        }
      };
      // Each capsule is drawn as its outline seen from the camera: two sides
      // and two round ends. A body also gets its footprint on the ground.
      for (const x of boxes) {
        if (!x.live || (kinds && !kinds.includes(x.kind))) continue;
        const c = x.touching ? COLORS.touch : COLORS[x.kind] ?? COLORS.item, R = x.radius, TAU = Math.PI * 2;
        w.subVectors(x.b, x.a); w.addScaledVector(stage.back, -w.dot(stage.back));       // the axis as the camera sees it
        if (w.length() < 1e-4) { arc(x.a, stage.right, stage.up, R, 0, TAU, c, 14); }
        else {
          w.normalize(); u.crossVectors(w, stage.back).normalize();
          for (const side of [1, -1]) { p.copy(x.a).addScaledVector(u, R * side); q.copy(x.b).addScaledVector(u, R * side); line(p.clone(), q.clone(), c); }
          arc(x.b, u, w, R, 0, Math.PI, c, 7); arc(x.a, u, w, R, Math.PI, TAU, c, 7);
        }
        if (x.kind === 'body') { v.set((x.a.x + x.b.x) / 2, 0.02, (x.a.z + x.b.z) / 2); arc(v, X, Z, R, 0, TAU, c, 16); }
      }
      world.debug.geometry.setDrawRange(0, n); pos.needsUpdate = true; col.needsUpdate = true;
    },
  };

  function shift(owner, dx, dz) {
    if (!owner?.position || (!dx && !dz)) return;
    owner.position.x += dx; owner.position.z += dz;
    for (const x of boxes) if (x.owner === owner) { x.a.x += dx; x.a.z += dz; x.b.x += dx; x.b.z += dz; }
  }
  return world;
}
