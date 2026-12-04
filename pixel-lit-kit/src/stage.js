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
  const sunDepth = new THREE.DepthTexture(sunShadowSize, sunShadowSize);
  const sunTarget = new THREE.WebGLRenderTarget(sunShadowSize, sunShadowSize, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: sunDepth,
  });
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
  const cubes = Array.from({ length: MAX_POINTS }, () => {
    const target = new THREE.WebGLCubeRenderTarget(pointShadowSize, {
      type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    });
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
    uSunShadow: { value: sunDepth }, uSunShadowMat: { value: new THREE.Matrix4() },
    uSunDepth: { value: SUN_FAR - 0.1 }, uSunSpan: { value: sunShadowSpan },
    uSunSoft: { value: 0.09 },      // sun's apparent size: bigger = softer shadows
    uPointSoft: { value: 0.09 },    // lamp radius in world units: bigger = softer lamp shadows
    uShadows: { value: 1 },
    uOwnLight: { value: -1 },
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
  function castShadows() {
    for (const s of sprites) s.sync();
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
    renderer.setRenderTarget(sunTarget);
    renderer.render(casters, sunCamera);
    // Point lights: distance to the nearest caster in every direction.
    casters.overrideMaterial = distance;
    for (let i = 0; i < MAX_POINTS; i++) {
      const range = uniforms.uPointRange.value[i], c = uniforms.uPointColor.value[i];
      if (range <= 0 || c.r + c.g + c.b <= 0) continue;
      distance.uniforms.uLight.value.copy(uniforms.uPointPos.value[i]);
      distance.uniforms.uRange.value = range;
      const cube = cubes[i].camera;
      cube.position.copy(uniforms.uPointPos.value[i]);
      if (cube.children[0].far !== range) for (const face of cube.children) { face.far = range; face.updateProjectionMatrix(); }
      // A carried light passes through its holder: hide the holder while this
      // light looks for blockers. The holder still blocks every other light.
      const holders = sprites.filter((sp) => sp.caster && sp.caster.visible && sp.uniforms.uOwnLight.value === i);
      for (const sp of holders) sp.caster.visible = false;
      cube.update(renderer, casters);
      for (const sp of holders) sp.caster.visible = true;
    }
    renderer.setRenderTarget(null);
  }
  place();
  let scratch = null;                                                          // patch()'s copy of a rectangle

  return {
    renderer, scene, casters, camera, uniforms, post, focus, texel, right, up, back,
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
      if (uniforms.uShadows.value > 0.5) castShadows();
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
