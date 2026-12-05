import * as THREE from 'three';
import { UTIL, MAX_POINTS } from './glsl.js?b=21';

// A stage is a low-resolution orthographic render: one world "texel" is one
// screen pixel, the camera only ever moves by whole texels, and the canvas is
// upscaled with nearest-neighbour. That is the whole pixel-art trick; the
// lighting on top of it is ordinary 3D shading.
//
// Shadows are real: the 3D models behind the sprites ("casters") are drawn
// into a depth map for the sun and a distance cube for every point light,
// each frame. Sprites and grass then ask those maps whether each light
// reaches each pixel.
export function createStage({
  canvas, width = 480, height = 270, texel = 1 / 32, pitch = 35, yaw = 45,
  sunShadowSize = 2048, sunShadowSpan = 28, pointShadowSize = 256,
} = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  canvas.style.imageRendering = 'pixelated';

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(
    -width * texel / 2, width * texel / 2, height * texel / 2, -height * texel / 2, 0.1, 200);
  const p = THREE.MathUtils.degToRad(pitch), y = THREE.MathUtils.degToRad(yaw);
  const back = new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
  camera.position.copy(back).multiplyScalar(60);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);

  // --- shadow casters -------------------------------------------------------
  const casters = new THREE.Scene();
  casters.background = new THREE.Color(1, 1, 1);          // "nothing in the way"
  // Only the depth is read back (the colour attachment is there because a target needs one): one byte a texel of it.
  // (Depth to 24 bits as built; to 16 on a lighter tier (setTier sunBits): steps of two millimetres over the map's 120 m
  // of depth, far finer than the shadows' own bias of five centimetres.)
  let sunBits = 24;
  const sunMap = (n, m = n) => new THREE.WebGLRenderTarget(n, m, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(n, m, sunBits === 16 ? THREE.UnsignedShortType : undefined), format: THREE.RedFormat,
  });
  let sunTarget = sunMap(sunShadowSize);
  const SUN_FAR = 120, half = sunShadowSpan / 2;
  const sunCamera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, SUN_FAR);
  sunCamera.layers.enable(1);                             // what is for the lights only (castOnly, in bake.js)
  const depthOnly = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const distance = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uLight: { value: new THREE.Vector3() }, uRange: { value: 1 } },
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: 'uniform vec3 uLight;uniform float uRange;varying vec3 vW;void main(){gl_FragColor=vec4(length(vW-uLight)/uRange);}',
  });
  // One distance a texel (kitShade reads .r): a quarter of the memory and of the bytes written.
  const cubeMap = (n) => new THREE.WebGLCubeRenderTarget(n, {
    type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
  });
  const cubes = Array.from({ length: MAX_POINTS }, () => {
    const target = cubeMap(pointShadowSize);
    const camera = new THREE.CubeCamera(0.05, 10, target); camera.layers.enable(1); for (const face of camera.children) face.layers.enable(1);
    return { target, camera };
  });

  const many = (make) => Array.from({ length: MAX_POINTS }, make);
  const uniforms = {
    uRight: { value: right }, uUp: { value: up }, uBack: { value: back },
    uTexel: { value: texel }, uTime: { value: 0 }, uRim: { value: 0.5 },
    uViewProj: { value: new THREE.Matrix4() },
    uSunDir: { value: new THREE.Vector3(-0.5, 0.75, 0.35).normalize() },
    uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
    uSkyColor: { value: new THREE.Color(0.4, 0.48, 0.6) },
    uGroundColor: { value: new THREE.Color(0.16, 0.14, 0.12) },
    uPointPos: { value: many(() => new THREE.Vector3()) },
    uPointColor: { value: many(() => new THREE.Color(0, 0, 0)) },
    uPointRange: { value: many(() => 0) },
    uPointShadow: { value: cubes.map((c) => c.target.texture) },
    uSunShadow: { value: sunTarget.depthTexture }, uSunShadowMat: { value: new THREE.Matrix4() },
    uSunDepth: { value: SUN_FAR - 0.1 }, uSunSpan: { value: sunShadowSpan },
    uSunSoft: { value: 0.09 },      // sun's apparent size: bigger = softer shadows
    uPointSoft: { value: 0.09 },    // lamp radius in world units: bigger = softer lamp shadows
    uShadows: { value: 1 },
    uOwnLight: { value: -1 },
    uTaps: { value: 8 },            // soft-edge samples (setTier)
  };

  // --- main target and post -------------------------------------------------
  const depthTexture = new THREE.DepthTexture(width, height);
  const target = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType, depthTexture,
  });
  const post = {
    tColor: { value: target.texture }, tDepth: { value: depthTexture },
    uInvViewProj: { value: new THREE.Matrix4() }, uViewProj: uniforms.uViewProj, uTime: uniforms.uTime,
    uPointPos: uniforms.uPointPos, uPointColor: uniforms.uPointColor, uPointRange: uniforms.uPointRange,
    uResolution: { value: new THREE.Vector2(width, height) },
    uPost: { value: 1 }, uMist: { value: 0.35 }, uVignette: { value: 0.5 }, uExposure: { value: 1 }, uHalo: { value: 0 },
    uMistColor: { value: new THREE.Color(0.75, 0.8, 0.85) },
  };
  const postScene = new THREE.Scene();
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: post, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: /* glsl */ `
      #define KIT_POINTS ${MAX_POINTS}
      #define KIT_DEPTH ${(camera.far - camera.near).toFixed(1)}
      uniform sampler2D tColor,tDepth;uniform mat4 uInvViewProj,uViewProj;uniform vec2 uResolution;
      uniform vec3 uPointPos[KIT_POINTS],uPointColor[KIT_POINTS];uniform float uPointRange[KIT_POINTS];
      uniform float uTime,uPost,uMist,uVignette,uExposure,uHalo;uniform vec3 uMistColor;varying vec2 vUv;
      ${UTIL}
      void main(){
        ivec2 px=ivec2(gl_FragCoord.xy);
        vec3 c=texelFetch(tColor,px,0).rgb;float d=texelFetch(tDepth,px,0).r;
        if(uPost>.5){
          float dither=kitBayer(px);
          if(d<1.0){
            // Drifting mist banks that hug the ground, in flat steps: a smooth
            // gradient would betray the pixel grid.
            vec4 w=uInvViewProj*vec4(vUv*2.0-1.0,d*2.0-1.0,1.0);w/=w.w;
            float bank=kitNoise(w.xz*.09+vec2(uTime*.04,0.0))*.7+kitNoise(w.xz*.23-vec2(0.0,uTime*.03))*.3;
            float m=smoothstep(.45,.8,bank)*(1.0-smoothstep(.2,2.2,w.y))*uMist;
            c=mix(c,uMistColor,floor(m*6.0+.5)/6.0);
          }
          // Lamps bloom into the air around them in flat rings. No dither:
          // a stipple over a dark hat reads as grime, not glow. The glow is in the
          // air about the lamp, so what stands well in front of the lamp hides it:
          // a tree between the eye and a fire is dark against the glow, not veiled by it.
          if(uHalo>0.0)for(int i=0;i<KIT_POINTS;i++){
            if(uPointRange[i]<=0.0)continue;
            vec4 q=uViewProj*vec4(uPointPos[i],1.0);
            float r=length((vUv-(q.xy/q.w*.5+.5))*uResolution)/(uPointRange[i]*5.0);
            float before=((q.z/q.w*.5+.5)-d)*KIT_DEPTH;      // how far in front of the lamp this surface is, in world units
            c+=uPointColor[i]*floor(exp(-r*r*2.2)*clamp(1.5-before,0.0,1.0)*4.0)/4.0*.06*uHalo;
          }
          c*=uExposure;
          // Vignette in four ordered-dither bands.
          float v=smoothstep(.45,.95,length((vUv-.5)*vec2(1.0,.8))*1.5)*uVignette;
          c*=1.0-floor(v*4.0+dither)/4.0*.6;
        }
        gl_FragColor=vec4(pow(max(c,0.0),vec3(1.0/2.2)),1.0);
      }`,
  }));
  postMesh.frustumCulled = false;
  postScene.add(postMesh);

  const focus = new THREE.Vector3(), sprites = [];
  const lr = new THREE.Vector3(), lu = new THREE.Vector3(), ld = new THREE.Vector3(), centre = new THREE.Vector3();
  function place() {
    camera.position.copy(focus).addScaledVector(back, 60);
    // Whole texels only, so nothing shimmers as the camera travels.
    const a = camera.position.dot(right), b = camera.position.dot(up);
    camera.position.addScaledVector(right, Math.round(a / texel) * texel - a);
    camera.position.addScaledVector(up, Math.round(b / texel) * texel - b);
    camera.updateMatrixWorld(true);
    uniforms.uViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    post.uInvViewProj.value.copy(uniforms.uViewProj.value).invert();
  }
  // --- shadow work only where it can show ------------------------------------------------------------------------------
  // Every pixel that asks a shadow map anything is a sprite's or the ground's (speech bubbles, rings and rain are unlit).
  // So each frame the stage works out where the surface points of such pixels can be: for each sprite that shows, a box
  // about its card (a pixel's point lies on the card's line of sight, at most half the card's span in front of it or
  // behind), cut to the frame; and under the frame a thin slab of ground, as high as the tallest blade of grass. Then:
  //   - the matrices of the casters that can be seen are brought up to date once (three.js would redo every one of them,
  //     seen or not, for the sun and again for each face of each lamp's cube: up to 37 times a frame);
  //   - the sun draws only the casters whose shadow can fall where such a pixel reads its map, and only into that part
  //     of the map (the rest of it goes stale, and nothing reads it);
  //   - a lamp whose range takes in none of those places is not drawn at all (no pixel reads its cube), its cube is drawn
  //     with only the casters near enough to show in it, and not drawn again while nothing within its reach has moved.
  // None of it changes a pixel: whatever is skipped is what no pixel would read.
  // opt: a switch for each, to compare with and without (all on).
  //   - and a caster that has not moved since its matrices were last worked out (its place, turn and size, the pose it
  //     stands in and how many parts it has, with no sheet baked since: a bake poses a model where it stands) keeps them.
  //   - each lamp's cube face is drawn with only the casters that can show in it (its square pyramid), and where some of
  //     them are moving, the ones standing still are kept in a layer of their own (a second cube), copied in and the
  //     moving ones drawn over it: a face is the nearest caster in each direction, whichever order they are drawn in.
  //   - on a lighter tier (setTier sunHold), the sun's map is drawn for a sun held still until it has moved that far,
  //     and kept where it lies while what is read stays inside it; then what stands still is drawn into a layer of its
  //     own when it changes, and each frame only that layer is copied in and what moves drawn over it (depth is the
  //     nearest caster, whichever order they are drawn in).
  //   - a caster of many parts is drawn in one piece, not part by part (see pieceFor): the same triangles, placed by the
  //     same arithmetic.
  const opt = { matrices: true, sun: true, lights: true, reuse: true, still: true, faces: true, cull: true, layers: true, merge: true };
  const stamps = new WeakMap(), STAMP = 14;
  const stats = { roots: 0, still: 0, moving: 0, sunKept: false, sunHeld: false, sunLayer: false, sunCasters: 0, sunRect: [0, 0, 0, 0], lamps: 0, lampsAway: 0, lampsKept: 0, lampCasters: 0, faces: 0, layered: 0, layers: 0 };
  // Moving and still: each caster as it stood when last looked at (its matrix, pose and frame), and the frame it last
  // moved in. One that has moved in the last MOVING frames is drawn over the still layers, not into them.
  const moves = new WeakMap(), dyn = [], MOVING = 45; let shadowFrame = 0;
  // Each lamp's cube is kept face by face: what each face last saw (sig), what it sees now (now).
  const face = () => ({ n: -1, v: new Float64Array(64) });
  const SQRT3 = Math.sqrt(3), SQRT2 = Math.sqrt(2), roots = [], hid = [], sigs = Array.from({ length: MAX_POINTS }, () => ({ sig: Array.from({ length: 6 }, face), now: Array.from({ length: 6 }, face), still: Array.from({ length: 6 }, face), held: Array.from({ length: 6 }, face), lists: Array.from({ length: 6 }, () => ({ a: [], m: [] })), near: [], changed: 0, clear: false, wait: 0 }));
  const forget = (i) => { for (const f of sigs[i].sig) f.n = -1; };
  const sunSig = { was: face(), now: face() };
  // How much shadow work a frame may do (setTier); as built, everything.
  const tier = { cubesPerFrame: MAX_POINTS, shadowLamps: MAX_POINTS, sway: true, sunHold: 0 };
  let sunOn = true, sunClear = false;
  // The still layers: a cube for each lamp (made when first wanted), and for a held sun its map and what it was drawn for.
  const stillCubes = [], white = casters.background;
  // The held sun (setTier sunHold): two layers, the one in use (front) and the next, drawn at the back a few casters a frame.
  // (A layer is only as big as the part of the map it covers, ox, oy its corner there, and is drawn by a camera of its own
  // that sees just that part, texel for texel as the sun's camera does.)
  const slot = () => ({ target: null, size: 0, ox: 0, oy: 0, cam: null, dir: new THREE.Vector3(), centre: new THREE.Vector3(), rect: [0, 0, 0, 0], roots: [], set: new Set(), snap: new Float64Array(64 * 18), n: 0, done: false });
  const held = { on: false, slots: [slot(), slot()], front: null, back: null, version: 0, m: [], list: [], c2: new THREE.Vector3() };
  const lr2 = new THREE.Vector3(), lu2 = new THREE.Vector3(), ld2 = new THREE.Vector3(), rect = [0, 0, 0, 0], rect2 = [0, 0, 0, 0]; let layerCam = null;
  // Render targets and cameras made after the stage was (the still layers) take their names' random numbers from a
  // stream of their own, so that a page that seeds Math.random draws the same numbers from it as it did before.
  let quietSeed = 1;
  const quiet = (make) => { const was = Math.random; Math.random = () => (quietSeed = (Math.imul(quietSeed, 1103515245) + 12345) >>> 0) / 4294967296; try { return make(); } finally { Math.random = was; } };
  // blank: a scene with nothing in it, to clear a lamp's cube with. Made when first wanted (a three.js object takes four
  // numbers from Math.random for its name, and a page that seeds Math.random should see the same ones as before).
  const order = [], want = []; let blank = null;
  const flat = new THREE.Vector3(back.x, 0, back.z).normalize();              // the ground's way into the picture
  let boxes = new Float64Array(6 * 256), nBoxes = 0;
  const slab = [0, 0, 0, 0, 0, 0];                                             // the ground slab: right, flat, height (lo, hi each)
  function receivers() {
    // the frame, in the camera's own axes (a point's coordinates along right, up and back)
    const t = texel, cx = camera.position.dot(right), cy = camera.position.dot(up);
    const L = cx + camera.left, R = cx + camera.right, B = cy + camera.bottom, T = cy + camera.top;
    // the ground under it: a blade drawn at a pixel can be rooted two pixels to the side and six below it
    const gOf = (sy) => sy * up.dot(flat) - sy * up.y / back.y * back.dot(flat);
    const g0 = gOf(B - 8 * t), g1 = gOf(T + t);
    slab[0] = L - 3 * t; slab[1] = R + 3 * t; slab[2] = Math.min(g0, g1); slab[3] = Math.max(g0, g1); slab[4] = 0; slab[5] = 8 * t / up.y;
    // each sprite that shows
    nBoxes = 0;
    for (const s of sprites) {
      if (!s.mesh.visible) continue;
      const u = s.uniforms, o = u.uOrigin.value, span = u.uSpan.value, ox = o.dot(right), oy = o.dot(up), oz = o.dot(back);
      let x0, x1, y0, y1;
      if (u.uRoll.value) { const k = 1.1181 * span; x0 = ox - k; x1 = ox + k; y0 = oy - k; y1 = oy + k; }
      else { x0 = ox - span / 2; x1 = ox + span / 2; y0 = oy - u.uAnchor.value * span; y1 = oy + (1 - u.uAnchor.value) * span; }
      x0 = Math.max(x0 - t, L); x1 = Math.min(x1 + t, R); y0 = Math.max(y0 - t, B); y1 = Math.min(y1 + t, T);
      if (x0 > x1 || y0 > y1) continue;                                        // not a pixel of it in the frame
      if (boxes.length < (nBoxes + 1) * 6) { const b = new Float64Array(boxes.length * 2); b.set(boxes); boxes = b; }
      const k = nBoxes++ * 6; boxes[k] = x0; boxes[k + 1] = x1; boxes[k + 2] = y0; boxes[k + 3] = y1; boxes[k + 4] = oz - span / 2 - t; boxes[k + 5] = oz + span / 2 + t;
    }
  }
  const gap = (v, lo, hi) => (v < lo ? lo - v : v > hi ? v - hi : 0);
  // Can any pixel's point be within this distance of p?
  function reaches(p, range) {
    const r2 = (range + 0.01) ** 2, a = p.dot(right), g = p.dot(flat), x = p.dot(right), y = p.dot(up), z = p.dot(back);
    if (gap(a, slab[0], slab[1]) ** 2 + gap(g, slab[2], slab[3]) ** 2 + gap(p.y, slab[4], slab[5]) ** 2 < r2) return true;
    for (let k = 0; k < nBoxes * 6; k += 6) if (gap(x, boxes[k], boxes[k + 1]) ** 2 + gap(y, boxes[k + 2], boxes[k + 3]) ** 2 + gap(z, boxes[k + 4], boxes[k + 5]) ** 2 < r2) return true;
    return false;
  }
  const same = (A, B) => { if (A.n !== B.n || A.n < 0) return false; for (let m = 0; m < B.n; m++) if (A.v[m] !== B.v[m]) return false; return true; };
  const put = (f, v) => { if (f.n >= f.v.length) { const b = new Float64Array(f.v.length * 2); b.set(f.v); f.v = b; } f.v[f.n++] = v; };
  const putCaster = (f, r) => { const d = r.userData, e = r.matrixWorld.elements; put(f, r.id); put(f, d.pf ?? NaN); put(f, d.pt ?? 0); for (let m = 0; m < 16; m++) put(f, e[m]); };
  // Draw only these casters (a, and b if given) into a target (a cube's face, or -1), over what it holds (keep) or not.
  function drawOnly(a, b, target, f, cam, keep) {
    for (const r of roots) r.visible = false;
    shown.length = 0;
    for (const r of a) show(r);
    if (b) for (const r of b) show(r);
    renderer.setRenderTarget(target, Math.max(0, f));
    const auto = renderer.autoClear;
    if (keep) { casters.background = null; renderer.autoClear = false; }
    renderer.render(casters, cam);
    if (keep) { casters.background = white; renderer.autoClear = auto; }
    if (shown.length) { for (const r of roots) r.visible = false; drawPieces(cam); }
    for (const r of roots) r.visible = true;
  }
  // Draw every caster that is to be seen into a target.
  function drawAll(target, cam) {
    renderer.setRenderTarget(target);
    shown.length = 0; swapped.length = 0;
    for (const r of roots) { if (!r.visible) continue; swapped.push(r); const P = pieceFor(r); if (P) { r.visible = false; if (P.cur.n) shown.push(P.mesh); } }
    renderer.render(casters, cam);
    if (shown.length) { for (const r of swapped) r.visible = false; drawPieces(cam); }
    for (const r of swapped) r.visible = true;
  }
  // In one piece: a caster of many parts (a person, an animal) is drawn into the shadow maps in one draw, not forty. The
  // corners of the parts it shows stay on the graphics card as they are, each marked with its part, and the draw is
  // handed every part's matrix as three.js hands a part its own (the camera's view of it, or for a lamp where it stands,
  // worked out here the same way): the same numbers into the same arithmetic, so the same depths and distances, texel
  // for texel, whichever order the triangles come in. (A part not on the camera's layers is put behind the camera,
  // where it covers nothing. opt.merge false draws part by part, to compare.)
  const PARTS = Math.max(0, Math.min(48, ((renderer.capabilities.maxVertexUniforms - 24) / 4) | 0));
  const pieces = new WeakMap(), pieceList = [], shown = [], swapped = [], mv = new THREE.Matrix4();
  const head = `uniform mat4 kitMat[${PARTS}];attribute float kitPart;`;
  const pieceSun = quiet(() => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { kitMat: { value: null } },
    // (as MeshBasicMaterial places a corner: see three.js's project_vertex)
    vertexShader: head + 'void main(){vec4 mvPosition=vec4(position,1.0);mvPosition=kitMat[int(kitPart)]*mvPosition;gl_Position=projectionMatrix*mvPosition;}',
    fragmentShader: 'void main(){gl_FragColor=vec4(1.0);}',
  }));
  const pieceLamp = quiet(() => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { kitMat: { value: null }, uLight: distance.uniforms.uLight, uRange: distance.uniforms.uRange },
    // (as distance does)
    vertexShader: head + 'varying vec3 vW;void main(){vec4 w=kitMat[int(kitPart)]*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: distance.fragmentShader,
  }));
  function show(r) {
    const P = pieceFor(r);
    if (!P) r.visible = true; else if (P.cur.n) shown.push(P.mesh);
  }
  // The pieces (shown), drawn over what the same target and camera have just been given: the casters' scene again, with
  // every caster hidden and only the pieces to be seen. (Each piece stays hidden at any other time.)
  function drawPieces(cam) {
    const over = casters.overrideMaterial, auto = renderer.autoClear;
    casters.overrideMaterial = over === distance ? pieceLamp : pieceSun; casters.background = null; renderer.autoClear = false;
    for (const m of shown) m.visible = true;
    renderer.render(casters, cam);
    for (const m of shown) m.visible = false;
    casters.overrideMaterial = over; casters.background = white; renderer.autoClear = auto;
  }
  // A caster's piece, made of the parts it shows now (a model can keep more parts than it shows: a crop's every stage, a
  // tool for each task): one for each set of parts it has been seen to show, the last few kept. Null for a caster that
  // cannot be drawn so (or not now: fewer than two parts showing, or more than one draw is handed matrices for).
  function pieceFor(r) {
    if (!opt.merge || !PARTS) return null;
    let P = pieces.get(r);
    if (P === null) return null;                                               // (one that cannot be: see parts)
    if (!P) {
      P = { root: r, all: [], geos: [], pv: [], iv: [], sets: new Map(), at: -1, cur: null, mesh: null };
      if (!parts(P)) { pieces.set(r, null); return null; }
      pieces.set(r, P); pieceList.push(P);
    }
    if (P.at !== shadowFrame) {
      P.at = shadowFrame;
      let key = look(P);
      if (key === null) { forgetSets(P); if (!parts(P) || (key = look(P)) === null) { pieces.set(r, null); P.root = null; return null; } }
      let S = P.sets.get(key);
      if (!S) { S = setOf(P); P.sets.set(key, S); if (P.sets.size > 8) { const [k0, S0] = P.sets.entries().next().value; S0.geo?.dispose(); P.sets.delete(k0); } }
      else { P.sets.delete(key); P.sets.set(key, S); }                        // (the most recently used last)
      P.cur = S;
      if (S.geo) P.mesh.geometry = S.geo;
    }
    return P.cur.n === 1 || P.cur.n > PARTS ? null : P;
  }
  // The caster's parts as they stand (in three.js's order), or false if it has one that cannot go into a piece.
  function parts(P) {
    const r = P.root, all = P.all, nodes = []; let ok = true; all.length = P.geos.length = P.pv.length = P.iv.length = 0;
    r.traverse((o) => {
      nodes.push(o);
      if (o.isLine || o.isPoints || o.isSprite) { ok = false; return; }
      if (!o.isMesh) return;
      const g = o.geometry, a = g.attributes.position;
      if (o.isSkinnedMesh || o.isInstancedMesh || o.isBatchedMesh || Array.isArray(o.material) || g.morphAttributes.position || !a || a.isInterleavedBufferAttribute || a.itemSize !== 3 || g.drawRange.start !== 0 || g.drawRange.count !== Infinity) { ok = false; return; }
      all.push(o); P.geos.push(g); P.pv.push(a.version); P.iv.push(g.index ? g.index.version : -1);
    });
    if (!ok || all.length < 2) return false;
    // (the tree as a list, each node with where its parent is in it and how many children it has)
    P.nodes = nodes; P.par = Int32Array.from(nodes, (o) => nodes.indexOf(o.parent)); P.nch = Int32Array.from(nodes, (o) => o.children.length); P.on = new Uint8Array(nodes.length);
    if (!P.mesh) P.mesh = quiet(() => {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), pieceSun); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.layers.enableAll();
      // each draw: every part's matrix, as three.js would work it out for that part on its own
      mesh.onBeforeRender = (_r, _s, cam, _g, mat) => {
        const S = P.cur, M = S.mat, lamp = mat === pieceLamp, L = cam.layers, V = cam.matrixWorldInverse;
        for (let p = 0; p < S.n; p++) {
          const o = S.parts[p], m = p * 16;
          if (o.layers.test(L)) { const e = lamp ? o.matrixWorld.elements : mv.multiplyMatrices(V, o.matrixWorld).elements; for (let i = 0; i < 16; i++) M[m + i] = e[i]; }
          else { M.fill(0, m, m + 16); M[m + 14] = 1e9; M[m + 15] = 1; }              // (behind the camera; for a lamp, far beyond its reach)
        }
        mat.uniforms.kitMat.value = M; mat.uniformsNeedUpdate = true;
      };
      return mesh;
    });
    if (!P.mesh.parent) casters.add(P.mesh);
    return true;
  }
  // Which of the caster's parts it shows now, as bits (one for each part, in order: three.js draws a part if it and all
  // it hangs from are visible and its material is, and it is on the camera's layers: every light's camera sees the same
  // layers as the sun's), sixteen to a character; null if its parts are not those its pieces were made of.
  function look(P) {
    const nodes = P.nodes, par = P.par, nch = P.nch, on = P.on, L = sunCamera.layers; let k = 0, word = 0, key = '';
    for (let i = 0; i < nodes.length; i++) {
      const o = nodes[i], up = par[i];
      if (o.children.length !== nch[i] || (i && o.parent !== nodes[up])) return null;          // (a part added, taken away or moved)
      const v = on[i] = i === 0 || (on[up] === 1 && o.visible) ? 1 : 0;
      if (!o.isMesh) continue;
      const g = o.geometry;
      if (P.geos[k] !== g || P.pv[k] !== g.attributes.position?.version || P.iv[k] !== (g.index ? g.index.version : -1)) return null;
      if (v && o.material.visible && o.layers.test(L)) word |= 1 << (k & 15);
      if ((++k & 15) === 0) { key += String.fromCharCode(word); word = 0; }
    }
    return key + String.fromCharCode(word);
  }
  // a piece of the parts showing now
  function setOf(P) {
    const S = { parts: [], n: 0, mat: null, geo: null }, r = P.root;
    for (const o of P.all) { let on = o.material.visible && o.layers.test(sunCamera.layers); for (let u = o; on && u && u !== r; u = u.parent) on = u.visible; if (on) S.parts.push(o); }
    S.n = S.parts.length; S.mat = new Float32Array(S.n * 16);
    if (S.n < 2 || S.n > PARTS) return S;
    let nv = 0, ni = 0;
    for (const o of S.parts) { const g = o.geometry, a = g.attributes.position; nv += a.count; ni += g.index ? g.index.count : a.count; }
    const pos = new Float32Array(nv * 3), part = new Float32Array(nv), idx = new Uint32Array(ni);
    let k = 0, j = 0;
    for (let p = 0; p < S.n; p++) {
      const g = S.parts[p].geometry, a = g.attributes.position, n = a.count;
      pos.set(a.array.subarray(0, n * 3), k * 3); part.fill(p, k, k + n);
      if (g.index) { const gi = g.index.array; for (let i = 0; i < g.index.count; i++) idx[j++] = k + gi[i]; } else for (let i = 0; i < n; i++) idx[j++] = k + i;
      k += n;
    }
    const G = S.geo = quiet(() => new THREE.BufferGeometry());
    G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('kitPart', new THREE.BufferAttribute(part, 1)); G.setIndex(new THREE.BufferAttribute(idx, 1));
    return S;
  }
  const forgetSets = (P) => { for (const S of P.sets.values()) S.geo?.dispose(); P.sets.clear(); };
  // (a piece whose caster has left the stage goes with it)
  function sweepPieces() {
    for (let i = pieceList.length - 1; i >= 0; i--) { const P = pieceList[i]; if (!P.root || P.root.parent !== casters) { casters.remove(P.mesh); forgetSets(P); if (P.root) pieces.delete(P.root); pieceList.splice(i, 1); } }
  }
  // Copy a still layer into the target it is the still part of (a cube's face f, or a map's rectangle, the layer's corner
  // lying at ox, oy on the map).
  function copyLayer(src, dst, f, bits, x0 = 0, y0 = 0, x1 = dst.width, y1 = dst.height, ox = 0, oy = 0) {
    renderer.setRenderTarget(dst, Math.max(0, f));
    const gl = renderer.getContext(), s = renderer.properties.get(src).__webglFramebuffer, d = renderer.properties.get(dst).__webglFramebuffer;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f >= 0 ? s[f] : s);
    gl.blitFramebuffer(x0 - ox, y0 - oy, x1 - ox, y1 - oy, x0, y0, x1, y1, bits, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f >= 0 ? d[f] : d);
  }
  // Turn a sun camera to face along dir (as the stage always has), and read its axes.
  function aim(cam, dir, a, b, c) {
    cam.position.copy(dir); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld(true);
    a.setFromMatrixColumn(cam.matrixWorld, 0); b.setFromMatrixColumn(cam.matrixWorld, 1); c.setFromMatrixColumn(cam.matrixWorld, 2);
  }
  // Where on a sun map with these axes the receivers' points can read: [u0, u1, v0, v1] along a and b.
  function rectFor(lr, lu, out) {
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    const add = (cu, eu, cv, ev) => { if (cu - eu < u0) u0 = cu - eu; if (cu + eu > u1) u1 = cu + eu; if (cv - ev < v0) v0 = cv - ev; if (cv + ev > v1) v1 = cv + ev; };
    const ar = right.dot(lr), af = flat.dot(lr), ay = lr.y, br = right.dot(lu), bf = flat.dot(lu), by = lu.y;
    { const a = (slab[0] + slab[1]) / 2, ea = (slab[1] - slab[0]) / 2, f = (slab[2] + slab[3]) / 2, ef = (slab[3] - slab[2]) / 2, y = (slab[4] + slab[5]) / 2, ey = (slab[5] - slab[4]) / 2;
      add(a * ar + f * af + y * ay, ea * Math.abs(ar) + ef * Math.abs(af) + ey * Math.abs(ay), a * br + f * bf + y * by, ea * Math.abs(br) + ef * Math.abs(bf) + ey * Math.abs(by)); }
    const xr = right.dot(lr), yr = up.dot(lr), zr = back.dot(lr), xu = right.dot(lu), yu = up.dot(lu), zu = back.dot(lu);
    for (let k = 0; k < nBoxes * 6; k += 6) {
      const x = (boxes[k] + boxes[k + 1]) / 2, ex = (boxes[k + 1] - boxes[k]) / 2, y = (boxes[k + 2] + boxes[k + 3]) / 2, ey = (boxes[k + 3] - boxes[k + 2]) / 2, z = (boxes[k + 4] + boxes[k + 5]) / 2, ez = (boxes[k + 5] - boxes[k + 4]) / 2;
      add(x * xr + y * yr + z * zr, ex * Math.abs(xr) + ey * Math.abs(yr) + ez * Math.abs(zr), x * xu + y * yu + z * zu, ex * Math.abs(xu) + ey * Math.abs(yu) + ez * Math.abs(zu));
    }
    const pad = 0.5 + 2 * (sunShadowSpan / sunShadowSize); out[0] = u0 - pad; out[1] = u1 + pad; out[2] = v0 - pad; out[3] = v1 + pad;
    return out;
  }
  const inside = (R, box, m = 0) => R[0] >= box[0] + m && R[1] <= box[1] - m && R[2] >= box[2] + m && R[3] <= box[3] - m;
  const fits = (R, c, a, b, m) => { const cu = c.dot(a), cv = c.dot(b); return R[0] >= cu - m && R[1] <= cu + m && R[2] >= cv - m && R[3] <= cv + m; };
  // The held sun. On a lighter tier (setTier sunHold) the sun's shadows are drawn for the sun as it stood until it has
  // moved that many degrees (a texel of shadow or less). Then what stands still is drawn once into a layer of its own (a
  // second map), over what is read and 4 m about it, and kept while all of it stands as it was; each frame only that
  // layer is copied in and whatever is not in it drawn over it. Depth is the nearest caster whichever order they are
  // drawn in, so the map is what drawing them all at once would give. The next layer (when the sun has turned that far,
  // or what is read nears the edge of the layer or of the map) is drawn at the back a few hundred parts a frame while
  // the front one is still in use, and takes over when it is finished and still good.
  const la = new THREE.Vector3(), lb = new THREE.Vector3(), lc = new THREE.Vector3();
  function build(L, d, c, R, a, b) {
    L.size = sunShadowSize;
    L.dir.copy(d); L.centre.copy(c); L.rect[0] = R[0] - 4; L.rect[1] = R[1] + 4; L.rect[2] = R[2] - 4; L.rect[3] = R[3] + 4;
    L.roots.length = 0; L.set.clear(); L.n = 0; L.done = false;
    for (let j = 0; j < roots.length; j++) {
      if (dyn[j]) continue;
      const r = roots[j], rr = r.userData.r ?? Infinity, pu = r.position.dot(a), pv = r.position.dot(b);
      if (!(pu + rr < L.rect[0] || pu - rr > L.rect[1] || pv + rr < L.rect[2] || pv - rr > L.rect[3])) { L.roots.push(r); L.set.add(r); }
    }
    if (L.snap.length < L.roots.length * 18) L.snap = new Float64Array(L.roots.length * 36);
    const gg = sunShadowSpan / sunShadowSize, cu = c.dot(a), cv = c.dot(b), n = sunShadowSize;
    const x0 = Math.max(0, Math.floor((L.rect[0] - cu + half) / gg)), x1 = Math.min(n, Math.ceil((L.rect[1] - cu + half) / gg));
    const y0 = Math.max(0, Math.floor((L.rect[2] - cv + half) / gg)), y1 = Math.min(n, Math.ceil((L.rect[3] - cv + half) / gg));
    const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), T = L.target;
    if (!T || T.width < w || T.height < h || T.width > w + 128 || T.height > h + 128) {
      if (T) { T.depthTexture.dispose(); T.dispose(); }
      L.target = quiet(() => sunMap(Math.min(n, Math.ceil(w / 64) * 64), Math.min(n, Math.ceil(h / 64) * 64)));
    }
    L.ox = x0; L.oy = y0; L.target.scissor.set(0, 0, w, h); L.target.scissorTest = true;
    // its camera: the sun's, turned the same way and standing in the same place, but seeing only the layer's texels
    if (!L.cam) L.cam = quiet(() => sunCamera.clone());
    const C = L.cam; aim(C, d, la, lb, lc);
    C.left = -half + x0 * gg; C.right = C.left + L.target.width * gg; C.bottom = -half + y0 * gg; C.top = C.bottom + L.target.height * gg; C.updateProjectionMatrix();
    C.position.copy(c).addScaledVector(lc, SUN_FAR / 2); C.updateMatrixWorld(true);
  }
  // The next few of a layer's casters (about `parts` meshes), drawn into it as each stands now.
  function chunk(L, parts) {
    const list = held.list, first = L.n === 0; let meshes = 0; list.length = 0;
    while (L.n < L.roots.length && (meshes < parts || !list.length)) {
      const r = L.roots[L.n], w = moves.get(r), d = r.userData, e = r.matrixWorld.elements, o = L.n * 18;
      for (let m = 0; m < 16; m++) L.snap[o + m] = e[m];
      L.snap[o + 16] = d.pf ?? -1; L.snap[o + 17] = d.pt ?? -1; meshes += w ? w[20] : 1; list.push(r); L.n++;
    }
    drawOnly(list, null, L.target, -1, L.cam, !first);
    if (L.n >= L.roots.length) L.done = true;
  }
  // Whether every caster drawn into a layer is still to be seen and stands as it was drawn.
  function good(L) {
    if (L.size !== sunShadowSize) return false;
    for (let k = 0; k < L.n; k++) {
      const r = L.roots[k], w = moves.get(r), d = r.userData, e = r.matrixWorld.elements, o = k * 18, s = L.snap;
      if (!w || w[19] !== shadowFrame || s[o + 16] !== (d.pf ?? -1) || s[o + 17] !== (d.pt ?? -1)) return false;
      for (let m = 0; m < 16; m++) if (s[o + m] !== e[m]) return false;
    }
    return true;
  }
  function castShadows() {
    for (const s of sprites) s.sync();
    // the casters that can be seen, each brought up to date once
    casters.matrixWorldAutoUpdate = !opt.matrices;
    roots.length = 0; stats.still = 0;
    const bakes = this ? this.bakes || 0 : NaN;                               // (NaN: nothing is ever the same)
    for (const c of casters.children) {
      if (!c.visible) continue;
      roots.push(c);
      if (!opt.matrices) continue;
      // Only a sprite's caster (sync() keeps its pose in userData) can be known to be still; anything else is redone.
      const d = c.userData, p = c.position, q = c.quaternion, k = c.scale;
      let st = stamps.get(c), same = opt.still && d.pf !== undefined && st !== undefined && c.matrixAutoUpdate;
      if (same) same = st[0] === bakes && st[1] === p.x && st[2] === p.y && st[3] === p.z && st[4] === q.x && st[5] === q.y && st[6] === q.z && st[7] === q.w && st[8] === k.x && st[9] === k.y && st[10] === k.z && st[11] === d.pf && st[12] === d.pt && st[13] === c.children.length;
      if (same) { stats.still++; continue; }
      c.updateMatrixWorld();
      if (!st) stamps.set(c, (st = new Float64Array(STAMP)));
      st[0] = bakes; st[1] = p.x; st[2] = p.y; st[3] = p.z; st[4] = q.x; st[5] = q.y; st[6] = q.z; st[7] = q.w; st[8] = k.x; st[9] = k.y; st[10] = k.z; st[11] = d.pf ?? NaN; st[12] = d.pt ?? NaN; st[13] = c.children.length;
    }
    stats.roots = roots.length;
    if ((shadowFrame & 63) === 0 && pieceList.length) sweepPieces();
    // which of them are moving: changed matrix, pose or frame in the last MOVING frames (one first seen counts as still)
    const layers = opt.layers && opt.matrices; shadowFrame++; dyn.length = roots.length; stats.moving = 0;
    for (let j = 0; j < roots.length; j++) {
      if (!layers) { dyn[j] = 0; continue; }
      const r = roots[j], d = r.userData, e = r.matrixWorld.elements; let w = moves.get(r), moved = false;
      if (!w) { w = new Float64Array(21); w[18] = -1e9; moves.set(r, w); w[16] = NaN; let k = 0; r.traverse((o) => { if (o.isMesh) k++; }); w[20] = k; }
      else if (w[16] !== (d.pf ?? -1) || w[17] !== (d.pt ?? -1)) moved = true;
      else for (let m = 0; m < 16; m++) if (w[m] !== e[m]) { moved = true; break; }
      if (moved) w[18] = shadowFrame;
      if (moved || w[16] !== w[16]) { for (let m = 0; m < 16; m++) w[m] = e[m]; w[16] = d.pf ?? -1; w[17] = d.pt ?? -1; }
      w[19] = shadowFrame; dyn[j] = shadowFrame - w[18] < MOVING ? 1 : 0; stats.moving += dyn[j];
    }
    if (opt.sun || opt.lights) receivers();
    // Sun: an orthographic depth map over the area round the camera, moved in
    // whole shadow texels so its edges do not crawl when the camera pans.
    // (Held, on a lighter tier: see "the held sun", below.)
    const g = sunShadowSpan / sunShadowSize, snap = (v) => Math.round(v / g) * g, sunDir = uniforms.uSunDir.value, DEG = Math.PI / 180;
    const hold = tier.sunHold > 0 && sunOn && opt.sun && layers;
    if (hold !== held.on) { held.on = hold; held.front = held.back = null; sunSig.was.n = -1; }
    stats.sunHeld = false; stats.sunLayer = false;
    let front = null, dirNow = sunDir, rebuild = null;
    if (hold) {
      // a layer finished at the back, and still good, takes over
      const B = held.back;
      if (B && B.done) { held.back = null; if (good(B)) { held.front = B; held.version++; } }
      front = held.front;
      if (front && !(front.size === sunShadowSize && front.dir.dot(sunDir) >= Math.cos(4 * tier.sunHold * DEG) && good(front))) front = null;
      if (front) dirNow = front.dir;
      else if (held.front && held.front.size === sunShadowSize && held.front.dir.dot(sunDir) >= Math.cos(tier.sunHold * DEG)) dirNow = held.front.dir;
    }
    aim(sunCamera, dirNow, lr, lu, ld);
    // Where on the sun's map those points can read: each place, as seen by the sun, and as far round it as the soft
    // edge's taps reach (0.4), the nudge off the surface (0.06) and a texel or two of rounding.
    const R = rect, [u0, u1, v0, v1] = opt.sun ? rectFor(lr, lu, R) : [Infinity, -Infinity, Infinity, -Infinity];
    centre.set(0, 0, 0).addScaledVector(lr, snap(focus.dot(lr))).addScaledVector(lu, snap(focus.dot(lu))).addScaledVector(ld, snap(focus.dot(ld)));
    if (hold) {
      if (front && !inside(R, front.rect)) front = null;
      if (front) centre.copy(front.centre);
      else {
        // The held sun's still layer, drawn again now: what stands still over what is read and a margin about it, for
        // the sun as it stood (unless it has turned too far) and where the map lay (unless what is read nears its edge).
        const P = held.front, L = held.slots[P === held.slots[0] ? 0 : 1];
        if (P && dirNow === P.dir && fits(R, P.centre, lr, lu, half - 4)) centre.copy(P.centre);
        held.back = null; rebuild = L;
      }
    }
    sunCamera.position.copy(centre).addScaledVector(ld, SUN_FAR / 2);
    sunCamera.updateMatrixWorld(true);
    uniforms.uSunShadowMat.value.multiplyMatrices(sunCamera.projectionMatrix, sunCamera.matrixWorldInverse);
    casters.overrideMaterial = depthOnly;
    if (rebuild) { build(rebuild, dirNow, centre, R, lr, lu); chunk(rebuild, Infinity); held.front = front = rebuild; held.version++; stats.layers++; }
    if (hold) stats.sunHeld = !front.dir.equals(sunDir);
    hid.length = 0; sunTarget.scissorTest = false;
    const cu = centre.dot(lr), cv = centre.dot(lu);
    if (opt.sun) {
      // only those casters whose shadow can land in it, and only that part of the map drawn
      if (!hold) for (const c of roots) {
        const r = c.userData.r ?? Infinity, pu = c.position.dot(lr), pv = c.position.dot(lu);
        if (pu + r < u0 || pu - r > u1 || pv + r < v0 || pv - r > v1) { c.visible = false; hid.push(c); }
      }
      const x0 = Math.max(0, Math.floor((u0 - cu + half) / g)), x1 = Math.min(sunShadowSize, Math.ceil((u1 - cu + half) / g));
      const y0 = Math.max(0, Math.floor((v0 - cv + half) / g)), y1 = Math.min(sunShadowSize, Math.ceil((v1 - cv + half) / g));
      sunTarget.scissor.set(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0)); sunTarget.scissorTest = true;
      stats.sunRect[0] = x0; stats.sunRect[1] = y0; stats.sunRect[2] = x1 - x0; stats.sunRect[3] = y1 - y0;
    }
    stats.sunCasters = roots.length - hid.length;
    const q = sunTarget.scissor;
    if (!sunOn) {
      // no shadows by this light (setTier's sunShadows): its map cleared once, and nothing drawn into it
      stats.sunCasters = 0;
      if (!sunClear) { sunTarget.scissorTest = false; renderer.setRenderTarget(sunTarget); renderer.clear(true, true, false); sunClear = true; }
    } else if (hold) {
      // The frame's map: the still layer where it is read, and over it whatever can shadow there and is not in the layer
      // as it stands (what moves, and anything that has come to stand still since the layer was drawn).
      const moving = held.m; moving.length = 0;
      for (const c of roots) {
        if (front.set.has(c)) continue;
        const r = c.userData.r ?? Infinity, pu = c.position.dot(lr), pv = c.position.dot(lu);
        if (!(pu + r < u0 || pu - r > u1 || pv + r < v0 || pv - r > v1)) moving.push(c);
      }
      const S = sunSig.now; S.n = 0;
      put(S, held.version); put(S, q.x); put(S, q.y); put(S, q.z); put(S, q.w); for (const c of moving) putCaster(S, c);
      stats.sunKept = !sunClear && opt.reuse && same(sunSig.was, S); stats.sunCasters = moving.length; stats.sunLayer = true;
      if (!stats.sunKept && q.z > 0 && q.w > 0) {
        sunSig.now = sunSig.was; sunSig.was = S; sunClear = false;
        copyLayer(front.target, sunTarget, -1, renderer.getContext().DEPTH_BUFFER_BIT, q.x, q.y, q.x + q.z, q.y + q.w, front.ox, front.oy);
        if (moving.length) drawOnly(moving, null, sunTarget, -1, sunCamera, true);
      }
      // Meanwhile the next layer is drawn at the back, a few casters a frame, before it is wanted: when the sun has turned
      // as far as it is held for, or what is read nears the edge of the layer or of the map.
      if (!held.back) {
        const turned = front.dir.dot(sunDir) < Math.cos(tier.sunHold * DEG), far = !fits(R, front.centre, lr, lu, half - 6);
        if (turned || far || !inside(R, front.rect, 1.5)) {
          const B = held.slots[front === held.slots[0] ? 1 : 0], d = turned ? sunDir : front.dir;
          if (!layerCam) layerCam = quiet(() => sunCamera.clone()); aim(layerCam, d, lr2, lu2, ld2);
          const R2 = rectFor(lr2, lu2, rect2), c2 = held.c2;
          if (turned || far) c2.set(0, 0, 0).addScaledVector(lr2, snap(focus.dot(lr2))).addScaledVector(lu2, snap(focus.dot(lu2))).addScaledVector(ld2, snap(focus.dot(ld2)));
          else c2.copy(front.centre);
          build(B, d, c2, R2, lr2, lu2);
          held.back = B;
        }
      }
      if (held.back && !held.back.done) chunk(held.back, 150);
    } else if (!sunTarget.scissorTest || (q.z > 0 && q.w > 0)) {
      // Drawn already, if the sun stands where it stood, over the same part of its map, and every caster it draws stands
      // and is posed as it was (as a lamp's face is kept, below): with time stopped, a frame needs no sun pass.
      const S = sunSig.now, e = sunCamera.matrixWorld.elements; S.n = 0;
      put(S, sunShadowSize); put(S, +sunTarget.scissorTest); put(S, q.x); put(S, q.y); put(S, q.z); put(S, q.w); for (let m = 0; m < 16; m++) put(S, e[m]);
      for (const r of roots) { if (!r.visible) continue; putCaster(S, r); }
      const kept = opt.reuse && !sunClear && same(sunSig.was, S);
      stats.sunKept = kept;
      if (!kept) {
        sunSig.now = sunSig.was; sunSig.was = S;
        sunClear = false;
        drawAll(sunTarget, sunCamera);
      }
    }
    for (const c of hid) c.visible = true;
    // Point lights: distance to the nearest caster in every direction.
    casters.overrideMaterial = distance;
    stats.lamps = stats.lampsAway = stats.lampsKept = stats.lampCasters = stats.faces = stats.layered = 0;
    order.length = 0; want.length = 0;
    for (let i = 0; i < MAX_POINTS; i++) {
      const range = uniforms.uPointRange.value[i], c = uniforms.uPointColor.value[i];
      if (range <= 0 || c.r + c.g + c.b <= 0) continue;
      stats.lamps++;
      if (opt.lights && !reaches(uniforms.uPointPos.value[i], range)) { stats.lampsAway++; continue; }   // no pixel it lights is in the frame
      order.push(i);
    }
    if (order.length > tier.shadowLamps) {
      // Only the lamps nearest the middle of the frame cast shadows (setTier); the others light without any: their
      // cubes are cleared once, to "nothing in the way".
      order.sort((a, b) => uniforms.uPointPos.value[a].distanceToSquared(focus) - uniforms.uPointPos.value[b].distanceToSquared(focus) || a - b);
      for (const i of order.splice(tier.shadowLamps)) {
        if (sigs[i].clear) continue;
        if (!blank) { blank = new THREE.Scene(); blank.background = new THREE.Color(1, 1, 1); }
        cubes[i].camera.update(renderer, blank); forget(i); sigs[i].clear = true;
      }
      order.sort((a, b) => a - b);
    }
    // The casters a lamp can see: those near enough to show in a face of its cube (no point of a face's view is further
    // than √3 times its range), less whoever carries it. A carried light passes through its holder: the holder is
    // left out while this light looks for blockers, and still blocks every other light. For each face of its cube, where
    // the lamp stands and what can show in that face (a caster whose sphere lies wholly outside the face's square
    // pyramid cannot) make a signature; a face whose signature is what it was last drawn with is drawn already. The
    // same, for only the casters standing still in a face, says whether its still layer is still good.
    for (const i of order) {
      const at = uniforms.uPointPos.value[i], range = uniforms.uPointRange.value[i], far = SQRT3 * range, L = sigs[i], now = L.now, still = L.still;
      for (let f = 0; f < 6; f++) {
        now[f].n = 0; put(now[f], at.x); put(now[f], at.y); put(now[f], at.z); put(now[f], range);
        still[f].n = 0; put(still[f], at.x); put(still[f], at.y); put(still[f], at.z); put(still[f], range);
        L.lists[f].a.length = 0; L.lists[f].m.length = 0;
      }
      L.near.length = 0;
      for (let j = 0; j < roots.length; j++) {
        const r = roots[j], d = r.userData;
        if (d.own === i || (opt.lights && r.position.distanceTo(at) - (d.r ?? Infinity) > far)) continue;
        L.near.push(r);
        const rr = d.r ?? Infinity, c0 = r.position.x - at.x, c1 = r.position.y - at.y, c2 = r.position.z - at.z, k = rr * SQRT2, moving = dyn[j];
        for (let f = 0; f < 6; f++) {
          if (opt.faces && rr < Infinity) {
            const a = f >> 1, sgn = f & 1 ? -1 : 1, u = sgn * (a === 0 ? c0 : a === 1 ? c1 : c2), v = a === 0 ? c1 : a === 1 ? c2 : c0, w = a === 0 ? c2 : a === 1 ? c0 : c1;
            if (u <= -rr || u - v <= -k || u + v <= -k || u - w <= -k || u + w <= -k) continue;
          }
          putCaster(now[f], r);
          if (moving) L.lists[f].m.push(r); else { L.lists[f].a.push(r); putCaster(still[f], r); }
        }
      }
      stats.lampCasters += L.near.length;
      // which faces see something other than what they were drawn with (NaN, a caster that is no sprite's, never matches)
      L.changed = 0;
      for (let f = 0; f < 6; f++) if (!(opt.reuse && same(L.sig[f], now[f]))) L.changed |= 1 << f;
      if (!L.changed) { stats.lampsKept++; L.wait = 0; continue; }
      want.push(i);
    }
    if (want.length > tier.cubesPerFrame) {
      // More lamps to draw than a frame may (setTier): the ones waiting longest first, and the rest a frame late.
      want.sort((a, b) => sigs[b].wait - sigs[a].wait || a - b);
      for (const i of want.splice(tier.cubesPerFrame)) sigs[i].wait++;
    }
    for (const i of want) {
      const at = uniforms.uPointPos.value[i], range = uniforms.uPointRange.value[i], L = sigs[i];
      L.wait = 0; L.clear = false;
      distance.uniforms.uLight.value.copy(at);
      distance.uniforms.uRange.value = range;
      const cube = cubes[i].camera, target = cubes[i].target;
      // (CubeCamera.update turns its six cameras to their faces the first time it is called: so must this)
      if (cube.coordinateSystem !== renderer.coordinateSystem) { cube.coordinateSystem = renderer.coordinateSystem; cube.updateCoordinateSystem(); }
      cube.position.copy(at);
      if (cube.children[0].far !== range) for (const c of cube.children) { c.far = range; c.updateProjectionMatrix(); }
      cube.updateMatrixWorld();
      // face by face, as CubeCamera.update draws them (these targets make no mipmaps)
      for (let f = 0; f < 6; f++) {
        if (!(L.changed & (1 << f))) continue;
        const A = L.sig[f], B = L.now[f]; L.sig[f] = B; L.now[f] = A;                 // what it is drawn with now
        const F = L.lists[f], cam = cube.children[f];
        if (layers && F.m.length && F.a.length) {
          // the still layer (drawn again if what stands still in this face has changed), copied in, and what moves over it
          const S = stillCubes[i] || (stillCubes[i] = quiet(() => cubeMap(pointShadowSize)));
          if (!same(L.held[f], L.still[f])) { const H = L.held[f]; L.held[f] = L.still[f]; L.still[f] = H; drawOnly(F.a, null, S, f, cam, false); stats.layers++; }
          const gl = renderer.getContext();
          copyLayer(S, target, f, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          drawOnly(F.m, null, target, f, cam, true); stats.layered++;
        } else drawOnly(opt.cull ? F.a : L.near, opt.cull ? F.m : null, target, f, cam, false);
        stats.faces++;
      }
    }
    renderer.setRenderTarget(null);
  }
  place();
  let scratch = null;                                                          // patch()'s copy of a rectangle

  return {
    renderer, scene, casters, camera, uniforms, post, focus, texel, right, up, back,
    // The shadow work skipped (see "shadow work only where it can show"): opt switches each kind off to compare, and
    // stats says what the last frame did.
    opt, stats,
    // Lighter shadows for a slower machine (Emberwick Saga's picture steps); as built, the defaults, nothing changes.
    //   sunSize, cubeSize: the sun's map and each lamp's cube, texels on a side (2048, 256);
    //   taps: samples for a soft shadow edge, 1 to 8 (8);
    //   cubesPerFrame: lamp cubes redrawn in one frame at most, those waiting longest first (all of them);
    //   shadowLamps: how many lamps cast shadows, the nearest the middle of the frame; the others still light (all);
    //   sway: whether a swaying sprite's caster leans with it, so that its shadow moves in the wind (true);
    //   sunHold: degrees the sun may move before its shadows follow (0, every frame); while it is held, what stands still
    //     is drawn into the sun's map only when it changes (into a second map, of what is read and a margin), and what
    //     moves over it each frame;
    //   sunBits: the depth kept in the sun's maps, 24 or 16 bits (24).
    // And stage.sunShadows: false leaves the sun's map clear (no shadows by it, as for moonlight on a slow machine).
    setTier({ sunSize = sunShadowSize, cubeSize = pointShadowSize, taps = uniforms.uTaps.value, cubesPerFrame = tier.cubesPerFrame, shadowLamps = tier.shadowLamps, sway = tier.sway, sunHold = tier.sunHold, sunBits: bits = sunBits } = {}) {
      if (sunSize !== sunShadowSize || (bits === 16 ? 16 : 24) !== sunBits) {
        sunShadowSize = sunSize; sunBits = bits === 16 ? 16 : 24; const old = sunTarget; sunTarget = sunMap(sunSize); uniforms.uSunShadow.value = sunTarget.depthTexture;
        old.depthTexture.dispose(); old.dispose(); sunClear = false; sunSig.was.n = -1;
        for (const L of held.slots) { if (L.target) { L.target.depthTexture.dispose(); L.target.dispose(); L.target = null; } L.size = 0; L.done = false; } held.front = held.back = null;
      }
      if (cubeSize !== pointShadowSize) {
        pointShadowSize = cubeSize;
        cubes.forEach((c, i) => { c.target.dispose(); c.target = c.camera.renderTarget = cubeMap(cubeSize); uniforms.uPointShadow.value[i] = c.target.texture; forget(i); sigs[i].clear = false; });
        stillCubes.forEach((c, i) => { c?.dispose(); stillCubes[i] = null; for (const f of sigs[i].held) f.n = -1; });
      }
      uniforms.uTaps.value = Math.max(1, Math.min(8, taps | 0));
      tier.cubesPerFrame = Math.max(1, cubesPerFrame | 0); tier.shadowLamps = Math.max(0, shadowLamps | 0); tier.sway = !!sway; tier.sunHold = Math.max(0, +sunHold || 0);
      return this;
    },
    get sunShadows() { return sunOn; }, set sunShadows(on) { sunOn = !!on; },
    get swayCasters() { return tier.sway; },
    get width() { return width; }, get height() { return height; },
    // Send one rectangle of a data texture's pixels to the graphics card, for a map that changes a little at a time
    // (texture.needsUpdate sends all of it). Before the texture has first been drawn there is nothing to patch, and
    // the whole of it is sent when it is.
    // The rectangle is copied out into a buffer of its own and sent as it is. (Pointing the upload into the middle of
    // the whole picture with UNPACK_ROW_LENGTH and the SKIP settings is shorter, but iPhone Safari's WebGL2 does not
    // send what that asks for, and the ground stops changing there until the page is loaded again.)
    patch(texture, x, y, w, h) {
      const gl = renderer.getContext(), held = renderer.properties.get(texture).__webglTexture, image = texture.image;
      if (!held || w <= 0 || h <= 0) { if (!held) texture.needsUpdate = true; return; }
      x = Math.max(0, x | 0); y = Math.max(0, y | 0); w = Math.min(image.width - x, w | 0); h = Math.min(image.height - y, h | 0); if (w <= 0 || h <= 0) return;
      const need = w * h * 4; if (!scratch || scratch.length < need) scratch = new Uint8Array(Math.max(need, (scratch?.length || 0) * 2));
      const rect = scratch.subarray(0, need), src = image.data, line = w * 4;
      for (let r = 0; r < h; r++) { const from = ((y + r) * image.width + x) * 4; rect.set(src.subarray(from, from + line), r * line); }
      renderer.state.bindTexture(gl.TEXTURE_2D, held);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rect);
    },
    // A new size for the picture, in texels. The world, its lights and its shadows stay as they are; only how
    // much of it fits in the frame changes. Even numbers keep the middle of the picture on a texel boundary.
    // Says whether anything changed: a canvas that changes size is wiped, so call render() again before the
    // page is next shown.
    resize(w, h) {
      if (w === width && h === height) return false;
      width = w; height = h;
      renderer.setSize(w, h, false);
      camera.left = -w * texel / 2; camera.right = w * texel / 2; camera.top = h * texel / 2; camera.bottom = -h * texel / 2;
      camera.updateProjectionMatrix();
      target.setSize(w, h);
      post.uResolution.value.set(w, h);
      return true;
    },
    // Sprites register here so their casters follow them.
    track(sprite) { sprites.push(sprite); },
    // The point on the ground (y = 0) under a place on the page, e.g. a pointer event's clientX/clientY.
    groundAt(clientX, clientY) {
      const box = renderer.domElement.getBoundingClientRect();
      const p = new THREE.Vector3((clientX - box.left) / box.width * 2 - 1, 1 - (clientY - box.top) / box.height * 2, 0).unproject(camera);
      return p.addScaledVector(back, -p.y / back.y);
    },
    untrack(sprite) { const i = sprites.indexOf(sprite); if (i >= 0) sprites.splice(i, 1); },
    // A caster whose parts were moved and put back meanwhile (a sheet drawn from it a few tiles at a time, bake.js
    // bakeLater): its matrices are worked out afresh next frame, however still it stands.
    moved(object) { stamps.delete(object); },
    // Point light i (0..5): position [x,y,z], linear colour [r,g,b], range in world units. range 0 turns it off.
    setLight(i, position, color, range) {
      uniforms.uPointPos.value[i].set(...position);
      uniforms.uPointColor.value[i].setRGB(...color);
      uniforms.uPointRange.value[i] = range;
    },
    render(time = 0) {
      uniforms.uTime.value = time;
      place();
      if (uniforms.uShadows.value > 0.5) castShadows.call(this);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCamera);
    },
    // The same picture drawn into a target of its own (`into`, or a new one, returned), not onto the page. A slow graphics
    // card builds what it needs to draw a picture (every shader, every way of drawing) the first time it draws it: drawn
    // once beforehand like this, where nothing waits for it, the first frame on the page is not held up by all that.
    rehearse(time = 0, into = null) {
      const out = into ?? new THREE.WebGLRenderTarget(width, height);
      uniforms.uTime.value = time;
      place();
      if (uniforms.uShadows.value > 0.5) castShadows.call(this);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(out);
      renderer.render(postScene, postCamera);
      renderer.setRenderTarget(null);
      return out;
    },
    // Integer upscale to fit the window.
    fit() {
      // A whole-number upscale where there is room; on a screen narrower than the buffer, shrink to fit.
      const room = Math.min(innerWidth / width, innerHeight / height), s = room >= 1 ? Math.floor(room) : room;
      canvas.style.width = width * s + 'px';
      canvas.style.height = height * s + 'px';
    },
    // RGBA bytes of the last frame, bottom row first. Call right after render().
    readPixels() {
      const gl = renderer.getContext(), out = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, out);
      return out;
    },
  };
}
