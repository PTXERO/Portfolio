import * as THREE from 'three';

// Material kinds, stored in the surface map's blue channel.
export const KIND = { matte: 0, tint: 0.25, metal: 0.5, glow: 1 };

// A part of a model can be for the eye only, or for the lights only.
//   seenOnly(object)   it is drawn into the sheet, and throws no shadow when the model stands as a sprite's caster
//   castOnly(object)   it throws a shadow, and is never drawn
// A tree's leaves are for the eye and a plain shape under its crown is for the lights: the picture keeps every
// leaf, the lights draw a dozen triangles, and no leaf throws a speck of shade on the next.
// (Layer 1 is seen by the stage's shadow cameras alone, layer 2 by the baker alone; layer 0, where everything
// starts, by both.)
export const seenOnly = (object) => { object.traverse((o) => o.layers.set(2)); return object; };
export const castOnly = (object) => { object.traverse((o) => o.layers.set(1)); return object; };

const VERT = /* glsl */ `precision highp float;
in vec3 position;in vec3 normal;
uniform mat4 modelViewMatrix,projectionMatrix;uniform mat3 normalMatrix;uniform float uDist;
out vec3 vN;out float vD;
#ifdef PAINTED
in vec3 color;out vec3 vC;
#endif
void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.0);vN=normalMatrix*normal;vD=mv.z+uDist;gl_Position=projectionMatrix*mv;
#ifdef PAINTED
  vC=color;
#endif
}`;

const FRAG = /* glsl */ `precision highp float;
in vec3 vN;in float vD;uniform vec3 uColor;uniform float uKind,uSpan;
#ifdef PAINTED
in vec3 vC;
#endif
layout(location=0)out vec4 oAlbedo;layout(location=1)out vec4 oSurface;
vec2 oct(vec3 n){
  n/=abs(n.x)+abs(n.y)+abs(n.z);
  vec2 e=n.z>=0.0?n.xy:(1.0-abs(n.yx))*vec2(n.x>=0.0?1.0:-1.0,n.y>=0.0?1.0:-1.0);
  return e*.5+.5;
}
void main(){
  vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
  vec3 c=uColor;
#ifdef PAINTED
  c*=vC;
#endif
  oAlbedo=vec4(sqrt(c),1.0);                                    // gamma-2 colour, coverage
  oSurface=vec4(oct(n),uKind,clamp(.5+vD/uSpan,0.0,1.0));       // normal, material, depth
}`;

// A sheet needs a depth buffer only while it is being drawn. So every sheet is drawn in one scratch target that
// has one (it grows to the largest sheet asked for), and is then copied, pixel for pixel, into a target of its own
// that has none. A sheet kept for the life of the page costs two textures and nothing else.
const COPY_VERT = /* glsl */ `precision highp float;in vec3 position;void main(){gl_Position=vec4(position.xy,0.0,1.0);}`;
const COPY_FRAG = /* glsl */ `precision highp float;uniform sampler2D uA,uB;
layout(location=0)out vec4 oAlbedo;layout(location=1)out vec4 oSurface;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);oAlbedo=texelFetch(uA,p,0);oSurface=texelFetch(uB,p,0);}`;
const scratches = new WeakMap();
function scratchFor(renderer, width, height) {
  let s = scratches.get(renderer);
  if (!s) {
    const material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: COPY_VERT, fragmentShader: COPY_FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { uA: { value: null }, uB: { value: null } },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); quad.frustumCulled = false;
    s = { target: null, material, scene: new THREE.Scene().add(quad), camera: new THREE.Camera() };
    scratches.set(renderer, s);
  }
  if (!s.target || s.target.width < width || s.target.height < height) {
    const w = Math.max(width, s.target ? s.target.width : 0), h = Math.max(height, s.target ? s.target.height : 0);
    if (s.target) s.target.dispose();
    s.target = new THREE.WebGLRenderTarget(w, h, { count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    s.material.uniforms.uA.value = s.target.textures[0]; s.material.uniforms.uB.value = s.target.textures[1];
  }
  return s;
}
// Let the scratch go (a lighter picture step does whenever nothing is left to draw): the next sheet makes it again.
export function freeScratch(renderer) { const s = scratches.get(renderer); if (s && s.target) { s.target.dispose(); s.target = null; s.material.uniforms.uA.value = s.material.uniforms.uB.value = null; return true; } return false; }

// The baking materials. Every mesh is drawn with one of these, chosen by its colour, its kind and whether its geometry
// is painted vertex by vertex. They are kept from one bake to the next and never thrown away (unless very many colours
// have been seen), because throwing the last of them away throws away their compiled shader program too, and building
// that again took about three quarters of every bake (a hut's sheet: 62 ms, 15 ms with the materials kept). The size of
// the sheet being baked is one uniform shared by them all, set at the start of each bake.
const SHARED = { uSpan: { value: 1 }, uDist: { value: 20 } }, MATERIALS = new Map(), MOST = 512;
let bakeNo = 0;
function bakingMaterial(colour, kind, painted) {
  const key = `${colour.r},${colour.g},${colour.b}|${kind}|${painted ? 1 : 0}`;
  let entry = MATERIALS.get(key);
  if (entry) MATERIALS.delete(key);                              // most recently used goes to the end
  else {
    entry = {
      material: new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG,
        side: THREE.DoubleSide, blending: THREE.NoBlending, defines: painted ? { PAINTED: 1 } : {},
        uniforms: { uColor: { value: colour.clone() }, uKind: { value: kind }, uSpan: SHARED.uSpan, uDist: SHARED.uDist },
      }),
    };
    // Too many kept: the one used longest ago goes, unless it is in use in this very bake.
    for (const [k, e] of MATERIALS) { if (MATERIALS.size < MOST) break; if (e.used === bakeNo) continue; e.material.dispose(); MATERIALS.delete(k); }
  }
  entry.used = bakeNo; MATERIALS.set(key, entry);
  return entry.material;
}
// How many baking materials are kept, and a way to let them all go (the next bake builds its shader program afresh).
export const bakeMaterials = {
  get size() { return MATERIALS.size; },
  clear() { for (const e of MATERIALS.values()) e.material.dispose(); MATERIALS.clear(); },
};

// The furthest any part of an object reaches from its own origin as it stands now (its matrices just brought up to
// date by a render), hidden parts too, from each part's bounding sphere.
const centre = new THREE.Vector3();
function reachOf(object, most) {
  object.traverse((m) => {
    const g = m.geometry; if (!g || !g.attributes?.position) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const s = g.boundingSphere; centre.copy(s.center).applyMatrix4(m.matrixWorld);
    most = Math.max(most, centre.length() + s.radius * m.matrixWorld.getMaxScaleOnAxis());
  });
  return most;
}

// Render a 3D object into a sprite sheet: `frames` columns by `directions`
// rows of `cell`-pixel tiles, as two textures.
//   albedo  : flat colour (no lighting at all), alpha = coverage
//   surface : RG view-space normal (octahedral), B material kind, A depth
// The sheet is rendered with the stage's own camera angle and texel size, so
// a sprite pixel is exactly a screen pixel and its normal and depth are true.
//   pose(object, t) is called with t in [0,1) for each frame column.
//   Meshes take their colour from material.color and their kind from
//   mesh.userData.kind ('matte' | 'tint' | 'metal' | 'glow'). A geometry
//   with a `color` attribute is painted vertex by vertex instead (linear
//   RGB, times material.color): a whole tree, leaves and bark, in one mesh.
//   The object may already be standing in the world (as a sprite's shadow
//   caster, say): it is baked as if at the origin and then put back exactly
//   as it was. In that case pass `spin`, the model's own resting rotation
//   about Y, because its current rotation is wherever it happens to be facing.
export function bakeSprite(stage, object, options) {
  const job = bakeLater(stage, object, options);
  // (A page that is spreading its sheets over frames can take the job instead, for as long as it sets stage.later: it
  // is handed the job, and the sheet comes back with nothing drawn in it yet.)
  if (stage.later) { stage.later(job); return job.sheet; }
  return job.step();
}

// The same sheet, drawn a few tiles at a time, so that a slow machine can spread a person's sheet over several frames:
// job.step(ms) draws tiles until `ms` have gone by (at least one tile; all of them if no time is given) and returns the
// sheet once its last tile is drawn, null until then. job.sheet is there from the start, with nothing in it yet.
// Between steps the object stands exactly as it was (in its place, pose and materials, with its parent), so a model
// that is a sprite's shadow caster can be drawn while it stands in the world; and each step leaves its own tiles
// finished in the sheet's own target, so that other sheets can be baked in between. job.cancel() lets it go.
// The tiles come out exactly as a sheet baked at once.
export function bakeLater(stage, object, {
  cell = 64, directions = 8, frames = 1, pose = null, anchor = 1 / 8, spin = object.rotation.y,
} = {}) {
  const { renderer, texel } = stage;
  const span = cell * texel, dist = 20, width = frames * cell, height = directions * cell, total = frames * directions;
  const target = new THREE.WebGLRenderTarget(width, height, {
    count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false,
  });
  // (A page short of graphics memory (stage.lean) keeps the flat colour in five bits a channel: the colours a model is
  // painted in are flat, so each comes out at most a shade off; the normals and depth keep all eight.)
  if (stage.lean) target.textures[0].type = THREE.UnsignedShort5551Type;
  const camera = new THREE.OrthographicCamera(-span / 2, span / 2, span * (1 - anchor), -span * anchor, 0.1, dist * 2);
  camera.quaternion.copy(stage.camera.quaternion);
  camera.layers.enable(2);                                       // what is for the eye only
  camera.position.copy(stage.back).multiplyScalar(dist);
  camera.updateMatrixWorld(true);
  const sheet = {
    albedo: target.textures[0], surface: target.textures[1], target,
    cell, directions, frames, span, anchor, spin,
    // How far any part of the model reaches from its foot, in any frame, seen or not: what the stage's shadow cameras
    // may skip a caster by (see stage.js).
    reach: 0,
    // Row for a world heading (radians about Y, 0 = the model's own +Z).
    row(heading) { return ((Math.round(heading / (Math.PI * 2) * directions) % directions) + directions) % directions; },
    dispose() { target.dispose(); },
  };
  let next = 0, done = false, gone = false;
  function step(ms = Infinity) {
    if (done || gone) return done ? sheet : null;
    const t0 = performance.now(), from = next, whole = from === 0 && ms === Infinity;
    if (whole) stage.bakes = (stage.bakes || 0) + 1;               // sheets baked so far (a frame that bakes one is a slow frame)
    const scratch = scratchFor(renderer, width, height), draw = scratch.target;
    const scene = new THREE.Scene();
    const parent = object.parent, was = { position: object.position.clone(), turn: object.rotation.y, visible: object.visible };
    object.position.set(0, 0, 0); object.visible = true;
    scene.add(object);
    // Every mesh is drawn with a baking material. A pose may add meshes of its own (a tool picked up for the
    // first time), so the model is looked over again before each tile.
    bakeNo++; SHARED.uSpan.value = span; SHARED.uDist.value = dist;
    // Meshes that share a material would be drawn one material after another, and where two faces lie in one plane the
    // one drawn last shows: so each is drawn in the order it was first seen in, as when every mesh had a material of its own.
    const swapped = [], seen = new Set();
    const swap = (m) => {
      if (!m.isMesh || seen.has(m)) return;
      seen.add(m); swapped.push([m, m.material, m.renderOrder]);
      m.material = bakingMaterial(m.material.color, KIND[m.userData.kind] ?? 0, !!m.geometry.attributes.color);
      m.renderOrder = m.renderOrder * 65536 + swapped.length;
    };
    object.traverse(swap);

    const keep = { auto: renderer.autoClear, color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
    renderer.autoClear = false;
    renderer.setClearColor(0x000000, 0);
    if (whole) {
      // all at once: the scratch cleared in one go
      draw.scissorTest = false; draw.viewport.set(0, 0, draw.width, draw.height);
      renderer.setRenderTarget(draw);
      renderer.clear();
    }
    draw.scissorTest = true;
    do {
      const d = Math.floor(next / frames), f = next % frames;
      object.rotation.y = spin + (d / directions) * Math.PI * 2;
      if (pose) { pose(object, f / frames); object.traverse(swap); }
      draw.viewport.set(f * cell, d * cell, cell, cell);
      draw.scissor.set(f * cell, d * cell, cell, cell);
      renderer.setRenderTarget(draw);
      if (!whole) renderer.clear();                              // (a tile at a time: just this tile's part of the scratch)
      renderer.render(scene, camera);
      if (d === 0) sheet.reach = reachOf(object, sheet.reach);   // (turning it about its own upright changes no distance from its foot)
      next++;
    } while (next < total && performance.now() - t0 < ms);
    draw.scissorTest = false;
    // and out of the scratch, into its own two textures: the lot, or row by row just the tiles this step drew
    if (whole) { renderer.setRenderTarget(target); renderer.render(scratch.scene, scratch.camera); }
    else {
      target.scissorTest = true;
      for (let k = from; k < next;) {
        const d = Math.floor(k / frames), f = k % frames, n = Math.min(next - k, frames - f);
        target.scissor.set(f * cell, d * cell, n * cell, cell);
        renderer.setRenderTarget(target); renderer.render(scratch.scene, scratch.camera);
        k += n;
      }
      target.scissorTest = false;
    }
    renderer.setRenderTarget(null);
    renderer.autoClear = keep.auto;
    renderer.setClearColor(keep.color, keep.alpha);

    for (const [m, material, order] of swapped) { m.material = material; m.renderOrder = order; }
    if (pose) pose(object, 0);
    scene.remove(object);
    if (parent) parent.add(object);
    object.position.copy(was.position); object.rotation.y = was.turn; object.visible = was.visible;
    if (parent && !whole) stage.moved?.(object);                 // (it stands as it did, but its parts were moved meanwhile)
    done = next >= total;
    if (done && !whole) stage.bakes = (stage.bakes || 0) + 1;
    return done ? sheet : null;
  }
  return {
    sheet, step,
    get done() { return done; },
    // the share of its tiles drawn so far
    get progress() { return next / total; },
    cancel() { if (!done && !gone) { gone = true; target.dispose(); } },
  };
}
