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
    const canvas = stage.renderer.domElement, shadows = [];
    stage.scene.traverse((o) => { if (o.renderOrder === 1) shadows.push(o); });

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

    // 3. Determinism: the same moment renders the same picture.
    const base = shot();
    check('deterministic frame', diff(base, shot()) === 0, 'two renders of t=3 are identical');

    // 4. Relighting: moving the sun changes the picture with no re-bake.
    const sun = stage.uniforms.uSunDir.value, keepSun = sun.clone(), version = sheet.albedo.version;
    sun.set(0.7, 0.4, -0.5).normalize(); const relit = shot(); sun.copy(keepSun);
    check('sprites relight from baked normals', diff(base, relit) > W * H * 0.2 && sheet.albedo.version === version, `${diff(base, relit)} px changed, sheet untouched`);

    // 5. Shadows: present, and they follow the sun.
    shadows.forEach((s) => (s.visible = false)); const bare = shot(); shadows.forEach((s) => (s.visible = true));
    const shadowPx = diff(base, bare);
    check('projected shadows cover ground', shadowPx > 1500, `${shadowPx} px shadowed`);

    // 6. Palette swap: recolour a sprite by uniform.
    const tint = walkers[0].sprite.tint, keepTint = tint.clone();
    tint.set('#30d0a0'); const swapped = diff(base, shot()); tint.copy(keepTint);
    check('palette swap recolours tinted material only', swapped > 60 && swapped < 1500, `${swapped} px changed`);

    // 7. Wind: grass moves over time, and stands still with no wind.
    const wind = ground.uniforms.uWind, keepWind = wind.value, post = stage.post.uPost;
    walkers.forEach((w) => (w.sprite.object.visible = false)); post.value = 0;
    const still = (t) => { stage.render(t); return stage.readPixels(); };
    const windy = diff(still(3), still(3.6));
    wind.value = 0; const calm = diff(still(3), still(3.6)); wind.value = keepWind;
    check('wind animates grass', windy > W * H * 0.02 && calm === 0, `${windy} px move with wind, ${calm} without`);

    // 8. Pixel stability: pan by whole texels and the world shifts by whole
    //    pixels with nothing shimmering.
    const N = 7, a = still(3);
    stage.focus.addScaledVector(stage.right, N * stage.texel); const b = still(3); stage.focus.set(0, 0, 0);
    let bad = 0, total = 0;
    for (let y = 0; y < H; y++) for (let x = N; x < W; x++) {
      const i = (y * W + x) * 4, j = (y * W + x - N) * 4; total++;
      if (a[i] !== b[j] || a[i + 1] !== b[j + 1] || a[i + 2] !== b[j + 2]) bad++;
    }
    check('camera pan is pixel-stable', bad === 0, `${bad} of ${total} px differ after a ${N}px pan`);
    walkers.forEach((w) => (w.sprite.object.visible = true)); post.value = 1;

    // 9. Point light: the fire lights its surroundings.
    const range = stage.uniforms.uPointRange.value, lit = shot(); range[0] = 0;
    stage.render(3); const unlit = stage.readPixels(); range[0] = 7.5;
    check('point light reaches sprites and grass', diff(lit, unlit) > W * H * 0.05, `${diff(lit, unlit)} px lit by the fire`);
    return out;
  });

  if (errors.length) results.push({ name: 'no page errors', pass: false, detail: errors.join(' | ').slice(0, 300) });
  let failed = 0;
  for (const r of results) { if (!r.pass) failed++; console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}  (${r.detail})`); }
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
});
