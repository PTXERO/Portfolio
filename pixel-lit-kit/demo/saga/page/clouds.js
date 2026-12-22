// Emberwick Saga, the page: clouds over the land nobody living knows (build 54). The picture is of what the villagers
// know: land none of them knows lies under cloud, drawn in the picture's own pixels (whole screen pixels, a few flat
// tones lit from the sun's side, the edges stepped by an ordered dither, no smooth fade), drifting downwind, billowing
// as it goes, darker and heavier in rain and storm, whiter and thinner at the edges on a fair day. Which land is known
// is the world's own record (land.js knownMask: in a world of the first generation, the valley; in one of the second,
// the pieces somebody living remembers), and nothing else: a piece is clouded exactly when it is not known.
//
// It is drawn cheaply: one flat sheet high over the land in view (one draw, a few dozen texture reads a pixel), reading a
// tiny map of the pieces round the picture, one texel a piece (20 m), softened only across a piece's border, never a
// tile's alpha. Whatever stands under the cloud is hidden; the cloud's edge lies inside the unknown piece, so that
// nobody standing on known ground is ever under it. What the picture shows is read back the same way for the tests
// (fogAt).
import * as THREE from 'three';
import { knownMask, farKnownSet, farKey, CH, pieceOf, pieceBox } from '../land.js?b=72';
import { S, N, HALF, stage, view, frame, time, sx, teller } from './hub.js?b=72';
import { airNow } from './weatherview.js?b=72';

const MW = 32, H = 7.5;                                  // pieces across the map of what is known round the picture; the sheet's height (m)
let mesh = null, mask = null, ox = NaN, oz = NaN, known = null, knownAt = -1, drift = new THREE.Vector2(), shownKey = '', uni = null;
const vert = `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const frag = `
precision highp float;
varying vec3 vW;
uniform sampler2D uMask; uniform vec2 uOrigin; uniform float uCH, uHalf, uH, uTime, uHeavy, uDark;
uniform vec2 uDrift; uniform vec3 uBack, uSun; uniform vec3 uHi, uMid, uLow, uDeep;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
// round puffs, one to a cell, each swelling and shrinking a little in its own time: how far into the nearest one (0..1)
float puffs(vec2 p, float t){
  vec2 c=floor(p); float h=0.0;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 k=c+vec2(float(i),float(j)); float a=h2(k), b=h2(k+17.3);
    vec2 o=k+vec2(0.2+0.6*a,0.2+0.6*b); float r=0.62+0.3*h2(k+5.1)+0.07*sin(t*0.35+a*6.28);
    h=max(h,1.0-length(p-o)/r);
  }
  return h;
}
float sky(vec2 g, float t){ vec2 q=g/8.5+uDrift; return max(puffs(q,t), 0.7*puffs(g/4.1+uDrift*1.6+vec2(3.7,1.3),t*1.3)); }
void main(){
  // the ground this pixel of the sheet stands over, along the line of sight: what the cloud hides
  vec2 g = vW.xz - uBack.xz * (uH / uBack.y);
  vec2 t = (g + uHalf) / uCH - uOrigin;                    // in pieces, from the map's corner
  float m = texture2D(uMask, t / ${MW.toFixed(1)}).r;     // 1 inside unknown land, 0 on known, 0.5 on the border between
  float h = sky(g, uTime);
  // the edge: billows push it out a little, never past the border between known and unknown (m 0.5)
  if (m - 0.77 + 0.25 * h < 0.0) discard;
  // lit from above: a pixel whose cloud rises further up the screen is on a billow's under side, in its shadow; one
  // where it falls away is on its top, in the light
  float hs = sky(g - uBack.xz * 0.6, uTime);
  float k = 0.42 + h * 0.45 - (hs - h) * 2.6 - uHeavy * 0.2 - clamp((0.85 - m) * 1.6, 0.0, 0.25);
  vec3 c = k > 0.78 ? uHi : k > 0.52 ? uMid : k > 0.3 ? uLow : uDeep;
  gl_FragColor = vec4(c * (1.0 - 0.62 * uDark) + vec3(0.01, 0.02, 0.06) * uDark, 1.0);       // (by night, dim and blue)
}`;
function make() {
  mask = new THREE.DataTexture(new Uint8Array(MW * MW * 4), MW, MW); mask.minFilter = mask.magFilter = THREE.LinearFilter; mask.needsUpdate = true;
  uni = {
    uMask: { value: mask }, uOrigin: { value: new THREE.Vector2() }, uCH: { value: CH }, uHalf: { value: HALF }, uH: { value: H }, uTime: { value: 0 }, uHeavy: { value: 0 }, uDark: { value: 0 },
    uDrift: { value: drift }, uBack: { value: stage.back }, uSun: { value: new THREE.Vector3(-0.5, 0.75, 0.35).normalize() },
    uHi: { value: new THREE.Color('#f3efe6') }, uMid: { value: new THREE.Color('#d8d4cf') }, uLow: { value: new THREE.Color('#aeb1bb') }, uDeep: { value: new THREE.Color('#878c9b') },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vert, fragmentShader: frag, depthWrite: false, depthTest: false, transparent: false });
  mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 50; mesh.frustumCulled = false; mesh.visible = false;
  stage.scene.add(mesh);
}
// What is known, as the picture draws it: worked out afresh twice a second of the picture (and whenever another world is
// bound), from the world's own record.
// (build 60: and the pieces past the rim that scouts walked or told of, land.js farKnownSet)
let farKn = new Set(), farStr = '';
// (build 67: the record is kept over the land's box, which grows with the land lived on: PB, its pieces)
let PB = [0, 0, 0, 0];
function knownNow() { if (!known || time - knownAt > 0.5 || time < knownAt) { known = knownMask(S); PB = pieceBox(S); farKn = farKnownSet(S); farStr = `${PB.join()}|${[...farKn].sort().join(';')}`; knownAt = time; } return known; }
const knownPiece = (kn, n, px, pz) => { const [a, b, w, h] = PB; return px < a || pz < b || px >= a + w || pz >= b + h ? farKn.has(farKey(px, pz)) : !!kn[(pz - b) * w + px - a]; };
const nK = () => 0;
// Is the ground at tile (x, z) under cloud? When its piece is not known: in the valley, nobody living remembers it; past
// its rim, nobody living walked it or heard it told of by one who did (build 60).
export function fogAt(x, z) {
  if (!S) return false; const cx = pieceOf(x), cz = pieceOf(z), n = nK();
  return !knownPiece(knownNow(), n, cx, cz);
}
function step() {
  if (!S || !stage) return;
  if (!mesh) make();
  const r = stage.right, g = { x: -stage.back.x, z: -stage.back.z }, hw = stage.width * stage.texel / 2 + 6, hh = stage.height * stage.texel / 2 / Math.max(0.2, stage.back.y) + 12;
  const fx = sx(stage.focus.x), fz = sx(stage.focus.z), cx = pieceOf(fx), cz = pieceOf(fz), a = cx - MW / 2, b = cz - MW / 2, n = nK(), kn = knownNow();
  // is any unknown land in reach of the picture? (a box round the view, in pieces)
  const ex = Math.abs(r.x) * hw + Math.abs(g.x) * hh, ez = Math.abs(r.z) * hw + Math.abs(g.z) * hh;
  let any = false;
  for (let qz = pieceOf(fz - ez); qz <= pieceOf(fz + ez) && !any; qz++) for (let qx = pieceOf(fx - ex); qx <= pieceOf(fx + ex); qx++) if (!knownPiece(kn, n, qx, qz)) { any = true; break; }
  mesh.visible = any; if (!any) return;
  // the map of the pieces round the picture: 255 unknown, 0 known (made again when the picture moves on a piece or the
  // knowledge changes)
  const key = `${a},${b},${kn.join('')},${farStr}`;
  if (key !== shownKey) {
    shownKey = key; const d = mask.image.data;
    for (let j = 0; j < MW; j++) for (let i = 0; i < MW; i++) { const px = a + i, pz = b + j, u = knownPiece(kn, n, px, pz) ? 0 : 255, o = (j * MW + i) * 4; d[o] = d[o + 1] = d[o + 2] = u; d[o + 3] = 255; }
    mask.needsUpdate = true; ox = a; oz = b;
  }
  uni.uOrigin.value.set(ox, oz); uni.uHalf.value = HALF;
  // the sheet: over the view, high enough to stand over every tree and roof
  mesh.position.set(stage.focus.x + stage.back.x * (H / stage.back.y), H, stage.focus.z + stage.back.z * (H / stage.back.y));
  mesh.scale.set(4 * (hw + hh), 4 * (hw + hh), 1);
  // downwind, quicker the harder it blows; heavier and darker in rain, snow and storm
  const air = airNow(), W = S.weather, wind = air ? air.uWind.value : 0.6, dir = air ? air.uWindDir.value : { x: 0.8, y: 0.6 }, dt = view.dt || 0;
  drift.x -= dir.x * dt * (0.02 + 0.03 * wind); drift.y -= dir.y * dt * (0.02 + 0.03 * wind);
  const heavy = W.kind === 'storm' ? 1 : W.kind === 'rain' || W.kind === 'snow' ? 0.7 : 0.15;
  uni.uHeavy.value += (heavy - uni.uHeavy.value) * Math.min(1, dt * 0.5);
  uni.uDark.value = Math.min(1, (view.dark || 0) * 0.95 + (W.kind === 'storm' ? 0.3 : W.kind === 'rain' ? 0.15 : 0));
  uni.uTime.value = time;
}
// Whether the sheet was drawn on the last frame (for the tests).
export const cloudsShown = () => !!(mesh && mesh.visible);
// Another world bound: what was known there is not known here.
export function forgetClouds() { known = null; farKn = new Set(); farStr = ''; shownKey = ''; if (mesh) mesh.visible = false; }
// What a tap on cloud says (before the land beyond's own line): the truth of it, in the world's own terms.
function cloudLine(x, z) {
  if (!S || !fogAt(x, z)) return null;
  const [a, b, w, h] = pieceBox(S), cx = pieceOf(x), cz = pieceOf(z);
  if (cx >= a && cz >= b && cx < a + w && cz < b + h) return 'Cloud lies over this ground: nobody living remembers it. Nobody has walked here, or within ten metres of it, for two years, or those who did are dead. It clears when somebody walks this way.';
  return `Cloud lies over this land ${S.land.box ? 'past the edge of the land lived on' : 'past the rim of the valley'}. No one living has been here, or heard of it from anyone who has. It clears when a scout walks it.`;
}
export function installPage() {
  frame(103, 'clouds', step);
  teller(94, cloudLine);
}
