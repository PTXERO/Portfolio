// Validation for the kit: loads the demo in headless Chromium and checks that
// each technique actually does its job. Run: node test/validate.cjs
// Needs Playwright (npm i -D playwright && npx playwright install chromium).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': file.endsWith('.html') ? 'text/html' : 'text/javascript' });
    res.end(data);
  });
});

server.listen(0, async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/?manual=1&mode=day`);
  await page.waitForFunction(() => window.demo, null, { timeout: 20000 });

  const results = await page.evaluate(() => {
    const d = window.demo, { stage, ground, sheets, walkers } = d, W = stage.width, H = stage.height;
    const out = [], check = (name, pass, detail) => out.push({ name, pass: !!pass, detail });
    const shot = (t = 3) => { d.frame(t); return stage.readPixels(); };
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
    const readTarget = (sheet, index) => {
      const gl = stage.renderer.getContext(), w = sheet.target.width, h = sheet.target.height, buf = new Uint8Array(w * h * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, stage.renderer.properties.get(sheet.target).__webglFramebuffer);
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + index);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
      stage.renderer.resetState();
      return buf;
    };
    const canvas = stage.renderer.domElement;

    // 1. Raster: low-res buffer, nearest-neighbour upscale by a whole number.
    const scale = canvas.clientWidth / canvas.width;
    check('low-res buffer, integer pixelated upscale',
      canvas.width === W && canvas.height === H && getComputedStyle(canvas).imageRendering === 'pixelated' && Number.isInteger(scale) && scale >= 2,
      `${canvas.width}x${canvas.height} shown at ${scale}x`);

    // 2. Bake: albedo is flat colour, surface carries varied normals and depth.
    const sheet = sheets.wanderer, albedo = readTarget(sheet, 0), surface = readTarget(sheet, 1);
    const colours = new Set(), normals = new Set(), depths = new Set(); let covered = 0;
    for (let i = 0; i < albedo.length; i += 4) if (albedo[i + 3] > 127) {
      covered++; colours.add(albedo[i] << 16 | albedo[i + 1] << 8 | albedo[i + 2]);
      normals.add(surface[i] << 8 | surface[i + 1]); depths.add(surface[i + 3]);
    }
    const cells = sheet.frames * sheet.directions;
    check('bake: sheet has every frame and direction', sheet.target.width === sheet.frames * sheet.cell && sheet.target.height === sheet.directions * sheet.cell && covered / cells > 200, `${cells} cells, ${Math.round(covered / cells)} px covered per cell`);
    check('bake: albedo is unlit flat colour', colours.size <= 12, `${colours.size} distinct colours`);
    check('bake: surface map holds normals and depth', normals.size > 200 && depths.size > 20, `${normals.size} distinct normals, ${depths.size} depth levels`);

    const hour = (h) => { d.clock.hour = h; };
    hour(15);

    // 3. Determinism: the same moment renders the same picture.
    const base = shot();
    check('deterministic frame', diff(base, shot()) === 0, 'two renders of t=3 are identical');

    // 4. Day cycle: the hour moves the sun, and the picture relights with no re-bake.
    const sun = stage.uniforms.uSunDir.value, at15 = sun.clone(), version = sheet.albedo.version;
    hour(8); const morning = shot(), turned = sun.angleTo(at15); hour(15);
    check('day cycle relights from baked normals', diff(base, morning) > W * H * 0.3 && turned > 0.5 && sheet.albedo.version === version,
      `${diff(base, morning)} px changed, sun turned ${(turned * 57.3).toFixed(0)} degrees, sheet untouched`);

    // 5. Sun shadows: real ones, from the shadow map. Sprites catch them too.
    const on = stage.uniforms.uShadows, lights = stage.uniforms.uPointRange.value;
    const only = (keep) => { d.frame(3); for (let i = 0; i < lights.length; i++) if (!keep(i)) lights[i] = 0; stage.render(3); return stage.readPixels(); };
    const darker = (lit, shaded) => { let n = 0; for (let i = 0; i < lit.length; i += 4) if (shaded[i] + shaded[i + 1] + shaded[i + 2] < lit[i] + lit[i + 1] + lit[i + 2]) n++; return n; };
    const sunLit = only(() => false); on.value = 0; const sunFlat = only(() => false); on.value = 1;
    check('sun casts shadows', darker(sunFlat, sunLit) > 4000, `${darker(sunFlat, sunLit)} px in shadow at 15:00`);

    // 6. Shadows scale with their light: at twilight the sun's shadows fade out.
    hour(18.05); const dimLit = only(() => false); on.value = 0; const dimFlat = only(() => false); on.value = 1;
    const total = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.max(0, a[i] + a[i + 1] + a[i + 2] - b[i] - b[i + 1] - b[i + 2]); return s; };
    hour(15);
    check('shadow depth follows light intensity', total(dimFlat, dimLit) < total(sunFlat, sunLit) * 0.25,
      `sun shadow weight ${total(sunFlat, sunLit)} at 15:00, ${total(dimFlat, dimLit)} at 18:03`);

    // 7. Every point light casts its own shadows.
    hour(23);
    for (const [name, keep] of [['fire', (i) => i === 0], ['lantern', (i) => i === 1]]) {
      const lit = only(keep); on.value = 0; const flat = only(keep); on.value = 1;
      check(`${name} casts shadows`, darker(flat, lit) > 800, `${darker(flat, lit)} px shadowed by the ${name} alone`);
    }
    // A held lantern passes straight through its holder: hiding the holder's
    // caster changes nothing in that lantern's light alone. The holder still
    // blocks the fire.
    const holder = walkers[0].sprite;
    const isolate = (keep, hide) => {
      d.frame(3);
      for (let i = 0; i < lights.length; i++) if (!keep(i)) lights[i] = 0;
      stage.uniforms.uSunColor.value.setRGB(0, 0, 0);          // no moon either
      const sync = holder.sync;
      if (hide) holder.sync = function () { sync.call(this); this.caster.visible = false; };
      stage.render(3); holder.sync = sync;
      return stage.readPixels();
    };
    const own = isolate((i) => i === 1, false), ownNoHolder = isolate((i) => i === 1, true);
    const fireWith = isolate((i) => i === 0, false), fireNoHolder = isolate((i) => i === 0, true);
    check('held lantern casts no shadow of its holder', diff(own, ownNoHolder) === 0 && diff(fireWith, fireNoHolder) > 100,
      `${diff(own, ownNoHolder)} px change in its own light without the holder; ${diff(fireWith, fireNoHolder)} px of the holder's fire shadow`);

    // Lights carried by walkers glide: over a sixtieth of a second no lantern
    // jumps, even as its sprite changes facing row.
    let jump = 0;
    for (let k = 0; k < 600; k++) {
      d.frame(3 + k / 60); const before = stage.uniforms.uPointPos.value.slice(1, 5).map((v) => v.clone());
      d.frame(3 + (k + 1) / 60);
      stage.uniforms.uPointPos.value.slice(1, 5).forEach((v, i) => { jump = Math.max(jump, v.distanceTo(before[i])); });
    }
    check('carried lights move smoothly', jump < 0.05, `largest lantern step per frame ${jump.toFixed(3)} world units over 10 s`);
    const fireLit = only(() => true), noFire = only((i) => i !== 0);
    check('point light reaches sprites and grass', diff(fireLit, noFire) > W * H * 0.05, `${diff(fireLit, noFire)} px lit by the fire`);
    hour(15);

    // 8. Palette swap: recolour a sprite by uniform.
    const tint = walkers[0].sprite.tint, keepTint = tint.clone();
    tint.set('#30d0a0'); const swapped = diff(base, shot()); tint.copy(keepTint);
    check('palette swap recolours tinted material only', swapped > 60 && swapped < 3000, `${swapped} px changed`);

    // 9. Wind: grass moves over time, and stands still with no wind.
    const wind = ground.uniforms.uWind, keepWind = wind.value, post = stage.post.uPost;
    d.frame(3); walkers.forEach((w) => (w.sprite.object.visible = false)); post.value = 0;
    for (let i = 0; i < lights.length; i++) lights[i] = 0;
    const still = (t) => { stage.render(t); return stage.readPixels(); };
    const windy = diff(still(3), still(3.6));
    wind.value = 0; const calm = diff(still(3), still(3.6)); wind.value = keepWind;
    check('wind animates grass', windy > W * H * 0.02 && calm === 0, `${windy} px move with wind, ${calm} without`);

    // 10. Pixel stability: pan by whole texels and the world shifts by whole
    //     pixels with nothing shimmering, shadows included.
    const N = 7, a = still(3);
    stage.focus.addScaledVector(stage.right, N * stage.texel); const b = still(3); stage.focus.set(0, 0, 0);
    let bad = 0, count = 0;
    for (let y = 0; y < H; y++) for (let x = N; x < W; x++) {
      const i = (y * W + x) * 4, j = (y * W + x - N) * 4; count++;
      if (a[i] !== b[j] || a[i + 1] !== b[j + 1] || a[i + 2] !== b[j + 2]) bad++;
    }
    check('camera pan is pixel-stable', bad <= count * 0.001, `${bad} of ${count} px differ after a ${N}px pan`);
    walkers.forEach((w) => (w.sprite.object.visible = true)); post.value = 1;
    return out;
  });

  if (errors.length) results.push({ name: 'no page errors', pass: false, detail: errors.join(' | ').slice(0, 300) });
  let failed = 0;
  for (const r of results) { if (!r.pass) failed++; console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}  (${r.detail})`); }
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
});
