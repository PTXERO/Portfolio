import * as THREE from 'three';
import { UTIL, MAX_POINTS } from './glsl.js?b=19';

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
  const sunMap = (n) => new THREE.WebGLRenderTarget(n, n, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(n, n), format: THREE.RedFormat,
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
  const opt = { matrices: true, sun: true, lights: true, reuse: true, still: true, faces: true };
  const stamps = new WeakMap(), STAMP = 14;
  const stats = { roots: 0, still: 0, sunKept: false, sunCasters: 0, sunRect: [0, 0, 0, 0], lamps: 0, lampsAway: 0, lampsKept: 0, lampCasters: 0, faces: 0 };
  // Each lamp's cube is kept face by face: what each face last saw (sig), what it sees now (now).
  const face = () => ({ n: -1, v: new Float64Array(64) });
  const SQRT3 = Math.sqrt(3), SQRT2 = Math.sqrt(2), roots = [], hid = [], sigs = Array.from({ length: MAX_POINTS }, () => ({ sig: Array.from({ length: 6 }, face), now: Array.from({ length: 6 }, face), changed: 0, clear: false, wait: 0 }));
  const forget = (i) => { for (const f of sigs[i].sig) f.n = -1; };
  const sunSig = { was: face(), now: face() }, putSun = (v) => { const f = sunSig.now; if (f.n >= f.v.length) { const b = new Float64Array(f.v.length * 2); b.set(f.v); f.v = b; } f.v[f.n++] = v; };
  // How much shadow work a frame may do (setTier); as built, everything.
  const tier = { cubesPerFrame: MAX_POINTS, shadowLamps: MAX_POINTS, sway: true };
  let sunOn = true, sunClear = false;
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
    if (opt.sun || opt.lights) receivers();
    // Sun: an orthographic depth map over the area round the camera, moved in
    // whole shadow texels so its edges do not crawl when the camera pans.
    sunCamera.position.copy(uniforms.uSunDir.value); sunCamera.up.set(0, 1, 0); sunCamera.lookAt(0, 0, 0);
    sunCamera.updateMatrixWorld(true);
    lr.setFromMatrixColumn(sunCamera.matrixWorld, 0); lu.setFromMatrixColumn(sunCamera.matrixWorld, 1); ld.setFromMatrixColumn(sunCamera.matrixWorld, 2);
    const g = sunShadowSpan / sunShadowSize, snap = (v) => Math.round(v / g) * g;
    centre.set(0, 0, 0).addScaledVector(lr, snap(focus.dot(lr))).addScaledVector(lu, snap(focus.dot(lu))).addScaledVector(ld, snap(focus.dot(ld)));
    sunCamera.position.copy(centre).addScaledVector(ld, SUN_FAR / 2);
    sunCamera.updateMatrixWorld(true);
    uniforms.uSunShadowMat.value.multiplyMatrices(sunCamera.projectionMatrix, sunCamera.matrixWorldInverse);
    casters.overrideMaterial = depthOnly;
    hid.length = 0; sunTarget.scissorTest = false;
    if (opt.sun) {
      // Where on the sun's map those points can read: each place, as seen by the sun, and as far round it as the soft
      // edge's taps reach (0.4), the nudge off the surface (0.06) and a texel or two of rounding.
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
      const pad = 0.5 + 2 * g; u0 -= pad; u1 += pad; v0 -= pad; v1 += pad;
      // only those casters whose shadow can land in it, and only that part of the map drawn
      for (const c of roots) {
        const r = c.userData.r ?? Infinity, cu = c.position.dot(lr), cv = c.position.dot(lu);
        if (cu + r < u0 || cu - r > u1 || cv + r < v0 || cv - r > v1) { c.visible = false; hid.push(c); }
      }
      const cu = centre.dot(lr), cv = centre.dot(lu);
      const x0 = Math.max(0, Math.floor((u0 - cu + half) / g)), x1 = Math.min(sunShadowSize, Math.ceil((u1 - cu + half) / g));
      const y0 = Math.max(0, Math.floor((v0 - cv + half) / g)), y1 = Math.min(sunShadowSize, Math.ceil((v1 - cv + half) / g));
      sunTarget.scissor.set(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0)); sunTarget.scissorTest = true;
      stats.sunRect[0] = x0; stats.sunRect[1] = y0; stats.sunRect[2] = x1 - x0; stats.sunRect[3] = y1 - y0;
    }
    stats.sunCasters = roots.length - hid.length;
    if (!sunOn) {
      // no shadows by this light (setTier's sunShadows): its map cleared once, and nothing drawn into it
      stats.sunCasters = 0;
      if (!sunClear) { sunTarget.scissorTest = false; renderer.setRenderTarget(sunTarget); renderer.clear(true, true, false); sunClear = true; }
    } else if (!sunTarget.scissorTest || (sunTarget.scissor.z > 0 && sunTarget.scissor.w > 0)) {
      // Drawn already, if the sun stands where it stood, over the same part of its map, and every caster it draws stands
      // and is posed as it was (as a lamp's face is kept, below): with time stopped, a frame needs no sun pass.
      const S = sunSig.now, e = sunCamera.matrixWorld.elements, q = sunTarget.scissor; S.n = 0;
      putSun(sunShadowSize); putSun(+sunTarget.scissorTest); putSun(q.x); putSun(q.y); putSun(q.z); putSun(q.w); for (let m = 0; m < 16; m++) putSun(e[m]);
      for (const r of roots) { if (!r.visible) continue; const d = r.userData, w = r.matrixWorld.elements; putSun(r.id); putSun(d.pf ?? NaN); putSun(d.pt ?? 0); for (let m = 0; m < 16; m++) putSun(w[m]); }
      let same = opt.reuse && !sunClear && sunSig.was.n === S.n;
      for (let m = 0; same && m < S.n; m++) if (sunSig.was.v[m] !== S.v[m]) same = false;
      stats.sunKept = same;
      if (!same) {
        sunSig.now = sunSig.was; sunSig.was = S;
        sunClear = false;
        renderer.setRenderTarget(sunTarget);
        renderer.render(casters, sunCamera);
      }
    }
    for (const c of hid) c.visible = true;
    // Point lights: distance to the nearest caster in every direction.
    casters.overrideMaterial = distance;
    stats.lamps = stats.lampsAway = stats.lampsKept = stats.lampCasters = stats.faces = 0;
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
    // hidden while this light looks for blockers, and still blocks every other light. For each face of its cube, where
    // the lamp stands and what can show in that face (a caster whose sphere lies wholly outside the face's square
    // pyramid cannot) make a signature; a face whose signature is what it was last drawn with is drawn already.
    const hide = (i) => {
      const at = uniforms.uPointPos.value[i], far = SQRT3 * uniforms.uPointRange.value[i];
      hid.length = 0;
      for (const r of roots) { const d = r.userData; if (d.own === i || (opt.lights && r.position.distanceTo(at) - (d.r ?? Infinity) > far)) { r.visible = false; hid.push(r); } }
    };
    const put = (f, v) => { if (f.n >= f.v.length) { const b = new Float64Array(f.v.length * 2); b.set(f.v); f.v = b; } f.v[f.n++] = v; };
    for (const i of order) {
      const at = uniforms.uPointPos.value[i], range = uniforms.uPointRange.value[i], L = sigs[i], now = L.now;
      for (let f = 0; f < 6; f++) { now[f].n = 0; put(now[f], at.x); put(now[f], at.y); put(now[f], at.z); put(now[f], range); }
      hide(i);
      for (const r of roots) {
        if (!r.visible) continue;
        const d = r.userData, rr = d.r ?? Infinity, c0 = r.position.x - at.x, c1 = r.position.y - at.y, c2 = r.position.z - at.z, k = rr * SQRT2, e = r.matrixWorld.elements;
        for (let f = 0; f < 6; f++) {
          if (opt.faces && rr < Infinity) {
            const a = f >> 1, sgn = f & 1 ? -1 : 1, u = sgn * (a === 0 ? c0 : a === 1 ? c1 : c2), v = a === 0 ? c1 : a === 1 ? c2 : c0, w = a === 0 ? c2 : a === 1 ? c0 : c1;
            if (u <= -rr || u - v <= -k || u + v <= -k || u - w <= -k || u + w <= -k) continue;
          }
          const F = now[f]; put(F, r.id); put(F, d.pf ?? NaN); put(F, d.pt ?? 0); for (let m = 0; m < 16; m++) put(F, e[m]);
        }
      }
      for (const r of hid) r.visible = true;
      stats.lampCasters += roots.length - hid.length;
      // which faces see something other than what they were drawn with (NaN, a caster that is no sprite's, never matches)
      L.changed = 0;
      for (let f = 0; f < 6; f++) {
        const A = L.sig[f], B = now[f]; let same = opt.reuse && A.n === B.n;
        for (let m = 0; same && m < B.n; m++) if (A.v[m] !== B.v[m]) same = false;
        if (!same) L.changed |= 1 << f;
      }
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
      hide(i);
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
        renderer.setRenderTarget(target, f); renderer.render(casters, cube.children[f]);
        stats.faces++;
      }
      for (const r of hid) r.visible = true;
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
    //   sway: whether a swaying sprite's caster leans with it, so that its shadow moves in the wind (true).
    // And stage.sunShadows: false leaves the sun's map clear (no shadows by it, as for moonlight on a slow machine).
    setTier({ sunSize = sunShadowSize, cubeSize = pointShadowSize, taps = uniforms.uTaps.value, cubesPerFrame = tier.cubesPerFrame, shadowLamps = tier.shadowLamps, sway = tier.sway } = {}) {
      if (sunSize !== sunShadowSize) {
        sunShadowSize = sunSize; const old = sunTarget; sunTarget = sunMap(sunSize); uniforms.uSunShadow.value = sunTarget.depthTexture;
        old.depthTexture.dispose(); old.dispose(); sunClear = false; sunSig.was.n = -1;
      }
      if (cubeSize !== pointShadowSize) {
        pointShadowSize = cubeSize;
        cubes.forEach((c, i) => { c.target.dispose(); c.target = c.camera.renderTarget = cubeMap(cubeSize); uniforms.uPointShadow.value[i] = c.target.texture; forget(i); sigs[i].clear = false; });
      }
      uniforms.uTaps.value = Math.max(1, Math.min(8, taps | 0));
      tier.cubesPerFrame = Math.max(1, cubesPerFrame | 0); tier.shadowLamps = Math.max(0, shadowLamps | 0); tier.sway = !!sway;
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
