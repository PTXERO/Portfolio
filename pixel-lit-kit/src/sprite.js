import * as THREE from 'three';
import { UTIL, LIGHT, WIND, kitWind, swayAt } from './glsl.js?b=29';

const HEAD = /* glsl */ `
uniform vec3 uOrigin;uniform float uSpan,uAnchor,uRoll,uFade,uSway;uniform vec2 uGrid,uTile;uniform vec4 uSwayShape;
varying vec2 vUv;varying vec3 vWorld;
// Swaying, worked out once a sprite: vSway = (lean in texels at the top, or 0 if no row moves; the gust; the root's row in
// the cell; 1/height), vSheet = (this tile's corner in the sheet, one texel of the sheet), vBend = (the bend's profile as
// a cubic in hr, texels across the cell). vCell: where in the cell this pixel is, in texels.
flat varying vec4 vSway,vSheet,vBend;varying vec2 vCell;`;

const VERT = /* glsl */ `${UTIL}${LIGHT}${WIND}${HEAD}
void main(){
  vec3 o=kitSnap(uOrigin);
  vec2 q=vec2(uv.x-.5,uv.y-uAnchor)*uSpan;float c=cos(uRoll),s=sin(uRoll);q=vec2(c*q.x-s*q.y,s*q.x+c*q.y);   // tipped over about its foot
  vWorld=o+uRight*q.x+uUp*q.y;
  vUv=(uTile+uv)/uGrid;
  gl_Position=uViewProj*vec4(vWorld,1.0);
  // In the wind: how far the top leans, worked out once for the whole sprite (nothing leans while it is tipped over).
  vSway=vec4(0.0);vSheet=vec4(0.0);vBend=vec4(0.0);vCell=vec2(0.0);
  if(uSway>0.0&&uRoll==0.0){
    float cellT=floor(uSpan/uTexel+.5),g=kitGust(uOrigin.xz),lean=kitSway(uOrigin.xz,g,uSway,uSwayShape.y);
    // hr^1.5, hr^2 or hr^2.5, as hr*(a+hr*(b+hr*c)): three multiply-adds a pixel where a power would cost far more
    vBend=vec4(uSwayShape.x<1.75?vec3(.4,.6,0.0):uSwayShape.x>2.25?vec3(0.0,.4,.6):vec3(0.0,1.0,0.0),cellT);
    float most=1.25*(vBend.x+1.25*(vBend.y+1.25*vBend.z));                 // the bend at the highest row it reaches
    vSway=vec4(abs(lean*most)<.5?0.0:lean,g,uAnchor*cellT-.5,1.0/uSwayShape.w);
    vSheet=vec4(uTile/uGrid,1.0/(uGrid*cellT));vCell=uv*cellT;
  }
}`;

const FRAG = /* glsl */ `${UTIL}${LIGHT}${WIND}${HEAD}
uniform sampler2D uAlbedo,uSurface;uniform vec3 uTint;uniform float uGlow;
float b2(vec2 a){return fract(a.x*.5+a.y*a.y*.75);}
float b4(vec2 a){return b2(floor(a*.5))*.25+b2(a);}                 // ordered dither, 16 levels
void main(){
  vec2 uv=vUv;
  if(vSway.x!=0.0){
    // Swaying: each row of the picture slides sideways by a whole number of texels, nothing at the root and more and more
    // up the plant (hr is the row's height over the plant's height), so it bends without a single new colour. A moved
    // pixel brings its own normal and depth along, so it is lit and shadowed where it now stands.
    vec2 loc=floor(vCell);float hr=clamp((loc.y-vSway.z)*vSway.w,0.0,1.25);
    float x=floor(vSway.x*hr*(vBend.x+hr*(vBend.y+hr*vBend.z))+.5);
    if(x!=0.0){
      x=loc.x-x;
      if(x<0.0||x>=vBend.w)discard;                              // never from the next frame's picture
      uv=vSheet.xy+(vec2(x,loc.y)+.5)*vSheet.zw;
    }
  }
  vec4 a=texture2D(uAlbedo,uv);if(a.a<.5)discard;
  // Seen through, a pixel at a time. The holes are fixed to the world's pixel grid, so two faded things in a row share them.
  if(uFade>0.0&&b4(mod(floor(vec2(dot(vWorld,uRight),dot(vWorld,uUp))/uTexel),4.0))<uFade)discard;
  vec4 s=texture2D(uSurface,uv);
  vec3 nv=kitOctDecode(s.rg);float rc=cos(uRoll),rs=sin(uRoll);nv.xy=vec2(rc*nv.x-rs*nv.y,rs*nv.x+rc*nv.y);
  vec3 n=normalize(uRight*nv.x+uUp*nv.y+uBack*nv.z);
  // The card is flat, but each pixel knows how far in front of it it sits.
  vec3 p=vWorld+uBack*(s.a-.5)*uSpan;
  vec3 albedo=a.rgb*a.rgb;float kind=s.b;
  if(abs(kind-.25)<.1)albedo*=uTint;                      // palette swap
  // A gust brightens the tops in whole bands, as it does the grass: ears of corn turning their pale sides to it.
  if(uSwayShape.z>0.0)albedo*=1.0+uSwayShape.z*(floor(vSway.y*3.0+.5)/3.0-.4)*clamp((floor(vCell.y)-vSway.z)*vSway.w,0.0,1.0)*min(1.0,uWind);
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

const quad = new THREE.PlaneGeometry(1, 1), tilt = new THREE.Quaternion(), axis = new THREE.Vector3();
// A number for each pose function, so that a stage can tell whether a caster stands as it did last frame.
const poses = new WeakMap(); let poseCount = 0;
const poseId = (fn) => { let id = poses.get(fn); if (!id) poses.set(fn, (id = ++poseCount)); return id; };

// A camera-facing card that is lit per pixel from its baked normal and depth.
//   caster: a fresh instance of the model the sheet was baked from. It is
//   never drawn to the screen; it stands where the sprite stands, in the same
//   pose, and is what the lights see when they cast shadows.
//   casterPose: the same pose(object, t) function given to bakeSprite.
//   ownLight: index of a point light this sprite carries (a lantern). That
//   light passes straight through its holder: the holder neither shadows
//   itself nor throws a shadow from it. The holder still blocks every other
//   light, so it casts shadows on others from the fire, the sun and their lamps.
// A sprite can sway in the stage's wind (see sway() below): off unless asked for.
export function createSprite(stage, sheet, { tint = '#ffffff', glow = 1.5, caster = null, casterPose = null, ownLight = -1 } = {}) {
  kitWind(stage);
  const u = {
    ...stage.uniforms,
    uAlbedo: { value: sheet.albedo }, uSurface: { value: sheet.surface },
    uOrigin: { value: new THREE.Vector3() }, uSpan: { value: sheet.span }, uAnchor: { value: sheet.anchor },
    uGrid: { value: new THREE.Vector2(sheet.frames, sheet.directions) }, uTile: { value: new THREE.Vector2() },
    uTint: { value: new THREE.Color(tint) }, uGlow: { value: glow }, uRoll: { value: 0 }, uFade: { value: 0 },
    uOwnLight: { value: ownLight }, uSway: { value: 0 }, uSwayShape: { value: new THREE.Vector4(2, 3.1, 0, 1) },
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
  let heading = null, tilted = false;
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
    // Sway in the wind (0, the default, stands still). amount: how many texels the top leans in a gust of an ordinary
    // breeze (uWind 1); a gale leans it further. The root stays where it is and the rows above slide over by whole
    // texels, more the higher they are: hr^curve of the lean (curve 1.5, 2 or 2.5: higher keeps the lower part stiffer),
    // hr being the row's height over `height` texels (by default the sheet's `top`, if it says how tall the model stands
    // on the screen, else the top of the cell). rate: how fast it
    // sways on its own between gusts, in radians a second (small plants quicker). band: how much a gust brightens the
    // top, in whole steps, as it does the grass's tips (for corn). Its caster leans with it, so its shadow does too.
    sway(amount, { curve = 2, rate = 3.1, band = 0, height = sheet.top || (1 - sheet.anchor) * sheet.cell } = {}) {
      u.uSway.value = amount; u.uSwayShape.value.set(curve, rate, band, Math.max(1, height)); return this;
    },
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
      // Nothing looks at the caster of a sprite that is not shown: it is placed and posed again when it next is.
      if (!mesh.visible) return;
      // What the stage's shadow cameras go by (stage.js): how far the model can reach from its foot, which light it
      // carries, and which pose it stands in (the pose function and the frame).
      const d = caster.userData; d.r = (sheet.reach ?? Infinity) + 0.25; d.own = u.uOwnLight.value;
      d.pf = casterPose ? poseId(casterPose) : 0; d.pt = casterPose ? u.uTile.value.x / sheet.frames : 0;
      caster.position.copy(u.uOrigin.value);
      if (u.uSway.value > 0 || tilted) {
        // A swaying caster tilts about its root, so that its top moves as far as the picture's top: by whole texels too.
        caster.rotation.set(0, (sheet.spin ?? 0) + this.heading, 0); tilted = false;
        const o = u.uOrigin.value, lean = u.uSway.value > 0 && mesh.visible && !u.uRoll.value && stage.swayCasters !== false ? Math.round(swayAt(u, o.x, o.z, u.uSway.value, u.uSwayShape.value.y)) : 0;
        if (lean) { tilt.setFromAxisAngle(axis.set(stage.right.z, 0, -stage.right.x).normalize(), lean * stage.up.y / u.uSwayShape.value.w); caster.quaternion.premultiply(tilt); tilted = true; }
      } else caster.rotation.y = (sheet.spin ?? 0) + this.heading;
      if (casterPose) casterPose(caster, u.uTile.value.x / sheet.frames);
    },
  };
  // Remove the sprite and its caster from the stage. The sheet is yours to dispose.
  sprite.dispose = () => { stage.untrack(sprite); mesh.removeFromParent(); mesh.material.dispose(); caster?.removeFromParent(); };
  stage.track(sprite);
  return sprite;
}
