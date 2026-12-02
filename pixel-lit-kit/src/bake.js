import * as THREE from 'three';

// Material kinds, stored in the surface map's blue channel.
export const KIND = { matte: 0, tint: 0.25, metal: 0.5, glow: 1 };

const VERT = /* glsl */ `precision highp float;
in vec3 position;in vec3 normal;
uniform mat4 modelViewMatrix,projectionMatrix;uniform mat3 normalMatrix;uniform float uDist;
out vec3 vN;out float vD;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);vN=normalMatrix*normal;vD=mv.z+uDist;gl_Position=projectionMatrix*mv;}`;

const FRAG = /* glsl */ `precision highp float;
in vec3 vN;in float vD;uniform vec3 uColor;uniform float uKind,uSpan;
layout(location=0)out vec4 oAlbedo;layout(location=1)out vec4 oSurface;
vec2 oct(vec3 n){
  n/=abs(n.x)+abs(n.y)+abs(n.z);
  vec2 e=n.z>=0.0?n.xy:(1.0-abs(n.yx))*vec2(n.x>=0.0?1.0:-1.0,n.y>=0.0?1.0:-1.0);
  return e*.5+.5;
}
void main(){
  vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
  oAlbedo=vec4(sqrt(uColor),1.0);                               // gamma-2 colour, coverage
  oSurface=vec4(oct(n),uKind,clamp(.5+vD/uSpan,0.0,1.0));       // normal, material, depth
}`;

// Render a 3D object into a sprite sheet: `frames` columns by `directions`
// rows of `cell`-pixel tiles, as two textures.
//   albedo  : flat colour (no lighting at all), alpha = coverage
//   surface : RG view-space normal (octahedral), B material kind, A depth
// The sheet is rendered with the stage's own camera angle and texel size, so
// a sprite pixel is exactly a screen pixel and its normal and depth are true.
//   pose(object, t) is called with t in [0,1) for each frame column.
//   Meshes take their colour from material.color and their kind from
//   mesh.userData.kind ('matte' | 'tint' | 'metal' | 'glow').
export function bakeSprite(stage, object, {
  cell = 64, directions = 8, frames = 1, pose = null, anchor = 1 / 8,
} = {}) {
  const { renderer, texel } = stage;
  const span = cell * texel, dist = 20;
  const target = new THREE.WebGLRenderTarget(frames * cell, directions * cell, {
    count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true,
  });
  const camera = new THREE.OrthographicCamera(-span / 2, span / 2, span * (1 - anchor), -span * anchor, 0.1, dist * 2);
  camera.quaternion.copy(stage.camera.quaternion);
  camera.position.copy(stage.back).multiplyScalar(dist);
  camera.updateMatrixWorld(true);

  const scene = new THREE.Scene();
  const parent = object.parent, spin = object.rotation.y;
  scene.add(object);
  const swapped = [];
  object.traverse((m) => {
    if (!m.isMesh) return;
    swapped.push([m, m.material]);
    m.material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG,
      side: THREE.DoubleSide, blending: THREE.NoBlending,
      uniforms: {
        uColor: { value: m.material.color.clone() }, uSpan: { value: span }, uDist: { value: dist },
        uKind: { value: KIND[m.userData.kind] ?? 0 },
      },
    });
  });

  const keep = { auto: renderer.autoClear, color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(target);
  renderer.clear();
  target.scissorTest = true;
  for (let d = 0; d < directions; d++) for (let f = 0; f < frames; f++) {
    object.rotation.y = spin + (d / directions) * Math.PI * 2;
    if (pose) pose(object, f / frames);
    target.viewport.set(f * cell, d * cell, cell, cell);
    target.scissor.set(f * cell, d * cell, cell, cell);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  }
  target.scissorTest = false;
  target.viewport.set(0, 0, target.width, target.height);
  renderer.setRenderTarget(null);
  renderer.autoClear = keep.auto;
  renderer.setClearColor(keep.color, keep.alpha);

  for (const [m, material] of swapped) { m.material.dispose(); m.material = material; }
  object.rotation.y = spin;
  if (pose) pose(object, 0);
  scene.remove(object);
  if (parent) parent.add(object);

  return {
    albedo: target.textures[0], surface: target.textures[1], target,
    cell, directions, frames, span, anchor, spin,
    // Row for a world heading (radians about Y, 0 = the model's own +Z).
    row(heading) { return ((Math.round(heading / (Math.PI * 2) * directions) % directions) + directions) % directions; },
    dispose() { target.dispose(); },
  };
}
