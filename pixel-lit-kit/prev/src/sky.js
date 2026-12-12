import * as THREE from 'three';

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const smooth = (lo, hi, x) => { const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo))); return t * t * (3 - 2 * t); };

// Drives the stage's lighting from an hour of the day (0..24).
// The sun rises at 6, peaks at 12 and sets at 18; a full moon takes over at
// night. Near the horizon the direct light fades out, so its shadows fade with
// it and only the sky's fill and your own lamps remain: twilight.
export function createDayCycle(stage, { peak = 58 } = {}) {
  const sun = new THREE.Vector3(), moon = new THREE.Vector3(), tilt = THREE.MathUtils.degToRad(peak);
  const state = { hour: 12, daylight: 1, sunHeight: 1 };
  return {
    state,
    set(hour) {
      const u = stage.uniforms, post = stage.post, a = (hour - 6) / 24 * Math.PI * 2;
      sun.set(Math.cos(a), Math.sin(a) * Math.sin(tilt), Math.sin(a) * Math.cos(tilt) * 0.9 + 0.25).normalize();
      moon.set(-sun.x, -sun.y, -sun.z * 0.6 + 0.3).normalize();
      const day = sun.y > 0, body = day ? sun : moon, fade = smooth(0.0, 0.14, body.y);
      const direct = day
        ? mix([1.6, 0.5, 0.14], [1.15, 1.05, 0.92], smooth(0.05, 0.55, sun.y)).map((v) => v * fade)
        : [0.075, 0.11, 0.22].map((v) => v * fade);
      // Keep the ray off the horizon so shadows stay a finite length.
      u.uSunDir.value.set(body.x, Math.max(body.y, 0.1), body.z).normalize();
      u.uSunColor.value.setRGB(...direct);
      const sky = mix(mix([0.014, 0.022, 0.06], [0.3, 0.22, 0.36], smooth(-0.3, 0.02, sun.y)), [0.38, 0.5, 0.66], smooth(0.02, 0.45, sun.y));
      u.uSkyColor.value.setRGB(...sky);
      u.uGroundColor.value.setRGB(...sky.map((v, i) => v * 0.28 + direct[i] * 0.1));
      u.uRim.value = 0.4 + 0.9 * (1 - smooth(0.1, 0.6, body.y));
      const daylight = smooth(-0.12, 0.3, sun.y);
      post.uExposure.value = 1.3 - 0.3 * daylight;        // eyes open up at night
      post.uHalo.value = 1 - daylight;
      post.uMist.value = 0.12 + 0.4 * (1 - smooth(0.0, 0.4, Math.abs(sun.y)));        // thickest at dawn and dusk
      post.uMistColor.value.setRGB(...sky.map((v, i) => v * 1.5 + direct[i] * 0.3));
      Object.assign(state, { hour, daylight, sunHeight: sun.y });
      return state;
    },
  };
}
