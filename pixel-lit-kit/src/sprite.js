import * as THREE from 'three';
import { UTIL, LIGHT } from './glsl.js';

const HEAD = /* glsl */ `
uniform vec3 uOrigin;uniform float uSpan,uAnchor;uniform vec2 uGrid,uTile;
varying vec2 vUv;varying vec3 vWorld;`;

const VERT = /* glsl */ `${LIGHT}${HEAD}
void main(){
  vec3 o=kitSnap(uOrigin);
  vWorld=o+uRight*(uv.x-.5)*uSpan+uUp*(uv.y-uAnchor)*uSpan;
  vUv=(uTile+uv)/uGrid;
  gl_Position=uViewProj*vec4(vWorld,1.0);
}`;

const FRAG = /* glsl */ `${UTIL}${LIGHT}${HEAD}
uniform sampler2D uAlbedo,uSurface;uniform vec3 uTint;uniform float uGlow;
void main(){
  vec4 a=texture2D(uAlbedo,vUv);if(a.a<.5)discard;
  vec4 s=texture2D(uSurface,vUv);
  vec3 nv=kitOctDecode(s.rg),n=normalize(uRight*nv.x+uUp*nv.y+uBack*nv.z);
  // The card is flat, but each pixel knows how far in front of it it sits.
  vec3 p=vWorld+uBack*(s.a-.5)*uSpan;
  vec3 albedo=a.rgb*a.rgb;float kind=s.b;
  if(abs(kind-.25)<.1)albedo*=uTint;                      // palette swap
  vec3 rad=kind>.9?albedo*uGlow:kitShade(albedo,n,p,step(.4,kind)*(1.0-step(.75,kind)),1.0);
  gl_FragDepth=kitDepth(p);
  gl_FragColor=vec4(rad,1.0);
}`;

const SHADOW_VERT = /* glsl */ `${LIGHT}${HEAD}
uniform float uLift,uReach;varying float vHeight;
void main(){
  vec3 o=kitSnap(uOrigin);
  // Stand the card upright and turn it to face the sun, so the shadow keeps
  // its full width whatever the sun's bearing. Screen rows map to world
  // height through the camera's tilt.
  vec2 flat_=normalize(uSunDir.xz+vec2(1e-5,0.0));
  vec3 across=vec3(flat_.y,0.0,-flat_.x);
  vHeight=(uv.y-uAnchor)*uSpan/uUp.y;
  vec3 src=o+across*(uv.x-.5)*uSpan;
  // Slide every point along the sun ray until it meets the ground.
  vec2 off=flat_*min(uReach,vHeight*length(uSunDir.xz)/max(.15,uSunDir.y));
  vec3 g=vec3(src.x-off.x,o.y+.01,src.z-off.y);
  vUv=(uTile+uv)/uGrid;
  // Lifted toward the lens so the shadow lies over the grass tips, not under them.
  gl_Position=uViewProj*vec4(g+uBack*uLift,1.0);
}`;

const SHADOW_FRAG = /* glsl */ `${HEAD}
uniform sampler2D uAlbedo;uniform vec3 uInk;uniform float uOpacity;varying float vHeight;
void main(){
  if(vHeight<0.0||texture2D(uAlbedo,vUv).a<.5)discard;
  gl_FragColor=vec4(uInk,uOpacity);
}`;

// Shared by every sprite shadow so the darkness can be set in one place.
export const shadowLook = { uInk: { value: new THREE.Color(0.03, 0.04, 0.08) }, uOpacity: { value: 0.45 } };

const quad = new THREE.PlaneGeometry(1, 1);

// A camera-facing card that is lit per pixel from its baked normal and depth,
// plus an optional shadow projected from the same card onto the ground.
export function createSprite(stage, sheet, { tint = '#ffffff', glow = 1.5, shadow = true } = {}) {
  const u = {
    ...stage.uniforms,
    uAlbedo: { value: sheet.albedo }, uSurface: { value: sheet.surface },
    uOrigin: { value: new THREE.Vector3() }, uSpan: { value: sheet.span }, uAnchor: { value: sheet.anchor },
    uGrid: { value: new THREE.Vector2(sheet.frames, sheet.directions) }, uTile: { value: new THREE.Vector2() },
    uTint: { value: new THREE.Color(tint) }, uGlow: { value: glow },
  };
  // In the transparent queue only so it draws after the shadows; it is opaque.
  const mesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, blending: THREE.NoBlending }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const group = new THREE.Group();
  group.add(mesh);

  let shade = null;
  if (shadow) {
    shade = new THREE.Mesh(quad, new THREE.ShaderMaterial({
      uniforms: { ...u, ...shadowLook, uLift: { value: 0.3 }, uReach: { value: 6 } },
      vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, side: THREE.DoubleSide,
      transparent: true, depthWrite: false,
      // One darkening per pixel however many shadows overlap there.
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    }));
    shade.frustumCulled = false;
    shade.renderOrder = 1;
    group.add(shade);
  }

  return {
    object: group, mesh, shadow: shade, uniforms: u, sheet,
    position: u.uOrigin.value, tint: u.uTint.value,
    // heading in radians about Y; frame as a column index (wraps).
    face(heading) { u.uTile.value.y = sheet.row(heading); return this; },
    frame(index) { u.uTile.value.x = ((Math.floor(index) % sheet.frames) + sheet.frames) % sheet.frames; return this; },
    row(index) { u.uTile.value.y = index % sheet.directions; return this; },
  };
}
