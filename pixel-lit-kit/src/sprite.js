import * as THREE from 'three';
import { UTIL, LIGHT } from './glsl.js?b=15';

const HEAD = /* glsl */ `
uniform vec3 uOrigin;uniform float uSpan,uAnchor,uRoll,uFade;uniform vec2 uGrid,uTile;
varying vec2 vUv;varying vec3 vWorld;`;

const VERT = /* glsl */ `${UTIL}${LIGHT}${HEAD}
void main(){
  vec3 o=kitSnap(uOrigin);
  vec2 q=vec2(uv.x-.5,uv.y-uAnchor)*uSpan;float c=cos(uRoll),s=sin(uRoll);q=vec2(c*q.x-s*q.y,s*q.x+c*q.y);   // tipped over about its foot
  vWorld=o+uRight*q.x+uUp*q.y;
  vUv=(uTile+uv)/uGrid;
  gl_Position=uViewProj*vec4(vWorld,1.0);
}`;

const FRAG = /* glsl */ `${UTIL}${LIGHT}${HEAD}
uniform sampler2D uAlbedo,uSurface;uniform vec3 uTint;uniform float uGlow;
float b2(vec2 a){return fract(a.x*.5+a.y*a.y*.75);}
float b4(vec2 a){return b2(floor(a*.5))*.25+b2(a);}                 // ordered dither, 16 levels
void main(){
  vec4 a=texture2D(uAlbedo,vUv);if(a.a<.5)discard;
  // Seen through, a pixel at a time. The holes are fixed to the world's pixel grid, so two faded things in a row share them.
  if(uFade>0.0&&b4(mod(floor(vec2(dot(vWorld,uRight),dot(vWorld,uUp))/uTexel),4.0))<uFade)discard;
  vec4 s=texture2D(uSurface,vUv);
  vec3 nv=kitOctDecode(s.rg);float rc=cos(uRoll),rs=sin(uRoll);nv.xy=vec2(rc*nv.x-rs*nv.y,rs*nv.x+rc*nv.y);
  vec3 n=normalize(uRight*nv.x+uUp*nv.y+uBack*nv.z);
  // The card is flat, but each pixel knows how far in front of it it sits.
  vec3 p=vWorld+uBack*(s.a-.5)*uSpan;
  vec3 albedo=a.rgb*a.rgb;float kind=s.b;
  if(abs(kind-.25)<.1)albedo*=uTint;                      // palette swap
  vec3 rad;
  if(kind>.9)rad=albedo*uGlow;
  else{
    vec2 rnd=kitPixelNoise(vWorld);
    float sun=dot(n,uSunDir)>-.2?kitSunVis(p,n,rnd):0.0;
    rad=kitShade(albedo,n,p,step(.4,kind)*(1.0-step(.75,kind)),sun,rnd);
  }
  gl_FragDepth=kitDepth(p);
  gl_FragColor=vec4(rad,1.0);
}`;

const quad = new THREE.PlaneGeometry(1, 1);

// A camera-facing card that is lit per pixel from its baked normal and depth.
//   caster: a fresh instance of the model the sheet was baked from. It is
//   never drawn to the screen; it stands where the sprite stands, in the same
//   pose, and is what the lights see when they cast shadows.
//   casterPose: the same pose(object, t) function given to bakeSprite.
//   ownLight: index of a point light this sprite carries (a lantern). That
//   light passes straight through its holder: the holder neither shadows
//   itself nor throws a shadow from it. The holder still blocks every other
//   light, so it casts shadows on others from the fire, the sun and their lamps.
export function createSprite(stage, sheet, { tint = '#ffffff', glow = 1.5, caster = null, casterPose = null, ownLight = -1 } = {}) {
  const u = {
    ...stage.uniforms,
    uAlbedo: { value: sheet.albedo }, uSurface: { value: sheet.surface },
    uOrigin: { value: new THREE.Vector3() }, uSpan: { value: sheet.span }, uAnchor: { value: sheet.anchor },
    uGrid: { value: new THREE.Vector2(sheet.frames, sheet.directions) }, uTile: { value: new THREE.Vector2() },
    uTint: { value: new THREE.Color(tint) }, uGlow: { value: glow }, uRoll: { value: 0 }, uFade: { value: 0 },
    uOwnLight: { value: ownLight },
  };
  const mesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG }));
  mesh.frustumCulled = false;

  if (caster) {
    // A lamp must not shadow its own light.
    caster.traverse((m) => { if (m.isMesh && m.userData.kind === 'glow') m.visible = false; });
    stage.casters.add(caster);
  }
  // The drawn image snaps to the sheet's nearest direction; the true heading
  // drives the caster and anything attached to it, so lights and shadows turn
  // smoothly instead of jumping a whole step at a time.
  let heading = null;
  const sprite = {
    object: mesh, mesh, caster, uniforms: u, sheet,
    // Show a different sheet baked from the same model (another set of poses), keeping place and heading.
    use(next, pose = casterPose) {
      if (next === sheet && pose === casterPose) return this;
      sheet = next; casterPose = pose; this.sheet = next;
      u.uAlbedo.value = next.albedo; u.uSurface.value = next.surface; u.uSpan.value = next.span; u.uAnchor.value = next.anchor; u.uGrid.value.set(next.frames, next.directions);
      u.uTile.value.set(u.uTile.value.x % next.frames, heading == null ? u.uTile.value.y % next.directions : next.row(heading));
      return this;
    },
    // Tip the card over about its foot, in the plane of the screen (radians): a tree coming down.
    roll(angle) { u.uRoll.value = angle; return this; },
    // Let what stands behind show through: 0 is solid, 1 is gone, between is a dither of holes. Its shadow stays.
    fade(amount) { u.uFade.value = amount; return this; },
    position: u.uOrigin.value, tint: u.uTint.value,
    // heading in radians about Y; frame as a column index (wraps).
    face(angle) { heading = angle; u.uTile.value.y = sheet.row(angle); return this; },
    frame(index) { u.uTile.value.x = ((Math.floor(index) % sheet.frames) + sheet.frames) % sheet.frames; return this; },
    row(index) { heading = null; u.uTile.value.y = index % sheet.directions; return this; },
    // The true heading: the last angle given to face(), or the row's angle.
    get heading() { return heading ?? u.uTile.value.y / sheet.directions * Math.PI * 2; },
    // The heading the image is drawn at, snapped to the sheet's rows.
    get drawnHeading() { return u.uTile.value.y / sheet.directions * Math.PI * 2; },
    sync() {
      if (!caster) return;
      caster.visible = mesh.visible;
      caster.position.copy(u.uOrigin.value);
      caster.rotation.y = (sheet.spin ?? 0) + this.heading;
      if (casterPose) casterPose(caster, u.uTile.value.x / sheet.frames);
    },
  };
  // Remove the sprite and its caster from the stage. The sheet is yours to dispose.
  sprite.dispose = () => { stage.untrack(sprite); mesh.removeFromParent(); mesh.material.dispose(); caster?.removeFromParent(); };
  stage.track(sprite);
  return sprite;
}
