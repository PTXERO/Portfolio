import * as THREE from 'three';
import { UTIL } from './glsl.js';

// A stage is a low-resolution orthographic render: one world "texel" is one
// screen pixel, the camera only ever moves by whole texels, and the canvas is
// upscaled with nearest-neighbour. That is the whole pixel-art trick; the
// lighting on top of it is ordinary 3D shading.
export function createStage({
  canvas, width = 480, height = 270, texel = 1 / 32, pitch = 35, yaw = 45,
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

  const vec3s = () => [0, 1, 2, 3].map(() => new THREE.Vector3());
  const uniforms = {
    uRight: { value: right }, uUp: { value: up }, uBack: { value: back },
    uTexel: { value: texel }, uTime: { value: 0 }, uRim: { value: 0.5 },
    uViewProj: { value: new THREE.Matrix4() },
    uSunDir: { value: new THREE.Vector3(-0.5, 0.75, 0.35).normalize() },
    uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
    uSkyColor: { value: new THREE.Color(0.4, 0.48, 0.6) },
    uGroundColor: { value: new THREE.Color(0.16, 0.14, 0.12) },
    uPointPos: { value: vec3s() }, uPointColor: { value: [0, 1, 2, 3].map(() => new THREE.Color(0, 0, 0)) },
    uPointRange: { value: [0, 0, 0, 0] },
  };

  const depthTexture = new THREE.DepthTexture(width, height);
  depthTexture.format = THREE.DepthStencilFormat;
  depthTexture.type = THREE.UnsignedInt248Type;
  const target = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    type: THREE.HalfFloatType, depthTexture, stencilBuffer: true,
  });

  const post = {
    tColor: { value: target.texture }, tDepth: { value: depthTexture },
    uInvViewProj: { value: new THREE.Matrix4() }, uTime: uniforms.uTime,
    uPost: { value: 1 }, uMist: { value: 0.35 }, uVignette: { value: 0.5 },
    uMistColor: { value: new THREE.Color(0.75, 0.8, 0.85) },
  };
  const postScene = new THREE.Scene();
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: post, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: /* glsl */ `
      uniform sampler2D tColor,tDepth;uniform mat4 uInvViewProj;
      uniform float uTime,uPost,uMist,uVignette;uniform vec3 uMistColor;varying vec2 vUv;
      ${UTIL}
      void main(){
        ivec2 px=ivec2(gl_FragCoord.xy);
        vec3 c=texelFetch(tColor,px,0).rgb;float d=texelFetch(tDepth,px,0).r;
        if(uPost>.5){
          if(d<1.0){
            // Drifting mist banks that hug the ground, in flat steps: a smooth
            // gradient would betray the pixel grid.
            vec4 w=uInvViewProj*vec4(vUv*2.0-1.0,d*2.0-1.0,1.0);w/=w.w;
            float bank=kitNoise(w.xz*.09+vec2(uTime*.04,0.0))*.7+kitNoise(w.xz*.23-vec2(0.0,uTime*.03))*.3;
            float m=smoothstep(.45,.8,bank)*(1.0-smoothstep(.2,2.2,w.y))*uMist;
            c=mix(c,uMistColor,floor(m*6.0+.5)/6.0);
          }
          // Vignette in four ordered-dither bands.
          float v=smoothstep(.45,.95,length((vUv-.5)*vec2(1.0,.8))*1.5)*uVignette;
          c*=1.0-floor(v*4.0+kitBayer(px))/4.0*.6;
        }
        gl_FragColor=vec4(pow(max(c,0.0),vec3(1.0/2.2)),1.0);
      }`,
  }));
  postMesh.frustumCulled = false;
  postScene.add(postMesh);

  const focus = new THREE.Vector3();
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
  place();

  return {
    renderer, scene, camera, uniforms, post, focus, width, height, texel, right, up, back,
    render(time = 0) {
      uniforms.uTime.value = time;
      place();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCamera);
    },
    // Integer upscale to fit the window.
    fit() {
      const s = Math.max(1, Math.floor(Math.min(innerWidth / width, innerHeight / height)));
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
