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

    // 9. Painted geometry: a mesh that has a colour on every vertex bakes in those colours, under one material.
    const { THREE, bakeSprite, createSprite, seenOnly, castOnly } = d.kit;
    const cube = new THREE.BoxGeometry(0.8, 0.8, 0.8).toNonIndexed(), paint = new Float32Array(cube.attributes.position.count * 3);
    for (let v = 0; v < cube.attributes.position.count; v++) paint.set(v < 18 ? [1, 0, 0] : [0, 0, 1], v * 3);       // three faces red, three blue
    cube.setAttribute('color', new THREE.BufferAttribute(paint, 3));
    const painted = new THREE.Group().add(new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color: '#ffffff' }))); painted.children[0].position.y = 0.4;
    const paintSheet = bakeSprite(stage, painted, { cell: 64, directions: 1 }), pa = readTarget(paintSheet, 0); let reds = 0, blues = 0, others = 0;
    for (let i = 0; i < pa.length; i += 4) if (pa[i + 3] > 127) { if (pa[i] > 200 && pa[i + 2] < 50) reds++; else if (pa[i + 2] > 200 && pa[i] < 50) blues++; else others++; }
    paintSheet.dispose();
    check('a painted mesh bakes its vertex colours', reds > 50 && blues > 50 && others === 0, `${reds} px red, ${blues} blue, ${others} neither, from one white material`);

    // 10. A part of a model for the eye only is drawn and throws no shadow; a part for the lights only throws one
    //     and is not drawn. (A ball in the air, so that its shadow lies on open grass.)
    const ball = () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8), new THREE.MeshBasicMaterial({ color: '#b0b0b0' })); m.position.y = 1.8; return m; };
    const forEye = new THREE.Group().add(seenOnly(ball())), forLights = new THREE.Group().add(castOnly(ball())), forBoth = new THREE.Group().add(ball());
    const drawn = (model) => { const sh = bakeSprite(stage, model, { cell: 96, directions: 1 }), a = readTarget(sh, 0); let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] > 127) n++; sh.dispose(); return n; };
    const shadowOf = (model) => { model.position.set(2.4, 0, 2.4); stage.casters.add(model); const px = only(() => false); stage.casters.remove(model); return px; };
    const seen = [forEye, forLights, forBoth].map(drawn), bare = only(() => false), thrown = [forEye, forLights, forBoth].map((m) => darker(bare, shadowOf(m)));
    check('parts for the eye only and for the lights only', seen[0] === seen[2] && seen[0] > 200 && seen[1] === 0 && thrown[0] === 0 && thrown[1] > 200 && thrown[1] === thrown[2],
      `drawn ${seen.join(' / ')} px, shadow ${thrown.join(' / ')} px (eye only / lights only / both)`);

    // 11. A lamp's halo is the air about it glowing: what stands well in front of the lamp hides it.
    //     (A drum between the eye and the fire, wide and tall enough to cover every ring of the halo.)
    hour(23);
    const halo = () => { const pic = (v) => { d.frame(3); for (let i = 1; i < lights.length; i++) lights[i] = 0; stage.post.uHalo.value = v; stage.render(3); return stage.readPixels(); }; return diff(pic(1), pic(0)); };
    const open = halo();
    const drum = new THREE.Group().add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 4, 24), new THREE.MeshBasicMaterial({ color: '#30343c' }))); drum.children[0].position.y = 2;
    const drumSheet = bakeSprite(stage, drum, { cell: 176, directions: 1, anchor: 0.2 }), wall = createSprite(stage, drumSheet);
    const front = stage.back.clone().setY(0).normalize().multiplyScalar(2.8); wall.position.set(front.x, 0, front.z); stage.scene.add(wall.object);
    const hid = halo(); wall.dispose(); drumSheet.dispose(); hour(15);
    check("a lamp's halo is hidden by what stands in front of it", open > 100 && hid === 0, `${open} px of halo about the fire in the open, ${hid} on a drum standing in front of it`);

    // 12. Wind: grass moves over time, and stands still with no wind.
    const wind = ground.uniforms.uWind, keepWind = wind.value, post = stage.post.uPost;
    d.frame(3); walkers.forEach((w) => (w.sprite.object.visible = false)); post.value = 0;
    for (let i = 0; i < lights.length; i++) lights[i] = 0;
    const still = (t) => { stage.render(t); return stage.readPixels(); };
    const windy = diff(still(3), still(3.6));
    wind.value = 0; const calm = diff(still(3), still(3.6)); wind.value = keepWind;
    check('wind animates grass', windy > W * H * 0.02 && calm === 0, `${windy} px move with wind, ${calm} without`);

    // 12b. Maps made of cells, softened by the kit's own arithmetic (a canvas's blur is not to be had in every browser).
    //      Any patch gives the numbers of the whole map; a level map stays level; and a slanting line of cells, which
    //      unsoftened is a row of squares touching at their corners, comes out as one even ribbon.
    {
      const { softener } = d.kit, n = 40, soft = softener(n, 8, 0.375), cells = new Float32Array(n * n * 2);
      for (let i = 0; i < n * n; i++) { cells[i * 2] = ((i * 37) % 11) * 20; cells[i * 2 + 1] = i % 7 ? 0 : 250; }
      const whole = soft(cells, 2, 0, 0, n * 8, n * 8), part = soft(cells, 2, 37, 101, 150, 190); let off = 0, lo = 1e9, hi = -1e9;
      for (let z = 0; z < 89; z++) for (let x = 0; x < 113; x++) for (let c = 0; c < 2; c++) off = Math.max(off, Math.abs(part[(z * 113 + x) * 2 + c] - whole[((z + 101) * n * 8 + x + 37) * 2 + c]));
      for (const v of soft(new Float32Array(n * n).fill(100), 1, 0, 0, n * 8, n * 8)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const line = new Float32Array(n * n); for (let k = 5; k < 35; k++) line[k * n + k] = 100;
      // how much path lies across the line where two of its cells meet, against across the middle of a cell
      const even = (blur) => { const v = softener(n, 2, blur)(line, 1, 0, 0, n * 2, n * 2), across = (t) => { let s = 0; for (let x = 0; x < n * 2; x++) { const z = t - x; if (z >= 0 && z < n * 2) s += v[z * n * 2 + x]; } return s; }; return across(4 * 20 + 3) / across(4 * 20 + 1); };
      check('a softened map: any patch equals the whole, level stays level, a slanting line is one ribbon', off < 1e-4 && Math.abs(lo - 100) < 1e-3 && Math.abs(hi - 100) < 1e-3 && even(0.75) > 0.97 && even(0.01) < 0.05,
        `patch off by ${off.toExponential(1)}, level map ${lo.toFixed(3)} to ${hi.toFixed(3)}, path where two cells meet ${(even(0.75) * 100).toFixed(1)}% of mid-cell (unsoftened ${(even(0.01) * 100).toFixed(0)}%)`);
    }
    // 12c. A map that changes a little at a time: stage.patch() sends one rectangle of it to the graphics card, and
    //      the picture is the one that sending the whole map gives.
    {
      const { THREE } = d.kit, data = new Uint8ClampedArray(64 * 64 * 4); for (let i = 0; i < 64 * 64; i++) { data[i * 4] = 220; data[i * 4 + 3] = 255; }
      const map = new THREE.DataTexture(data, 64, 64); map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
      const mask = ground.uniforms.uMask, keepMask = mask.value; mask.value = map; const grassy = still(3);
      for (let z = 22; z < 42; z++) for (let x = 22; x < 42; x++) data[(z * 64 + x) * 4] = 0;                          // bare earth in the middle
      stage.patch(map, 22, 22, 20, 20); const patched = still(3); map.needsUpdate = true; const sent = still(3);
      mask.value = keepMask; map.dispose();
      check('a patch of a map reaches the graphics card', diff(grassy, patched) > 500 && diff(patched, sent) === 0, `${diff(grassy, patched)} px changed by the patch, ${diff(patched, sent)} differ from sending the whole map`);
    }

    // 13. Pixel stability: pan by whole texels and the world shifts by whole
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
