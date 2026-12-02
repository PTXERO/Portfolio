// Validation for the modular characters: loads the workshop in headless
// Chromium and checks that every slot, option and clip does what it claims.
// Run: node test/characters.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'text/javascript' });
    res.end(data);
  });
});

server.listen(0, async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/characters.html?manual=1&hour=13`);
  await page.waitForFunction(() => window.workshop, null, { timeout: 60000 });

  const results = await page.evaluate(async () => {
    const kit = await import('./src/index.js');
    const { createCharacter, completeSpec, bakeSprite, SLOTS, CLIPS, PRESETS, randomSpec } = kit;
    const { stage } = window.workshop;
    const out = [], check = (name, pass, detail) => out.push({ name, pass: !!pass, detail });
    // Bake front and back views and return the albedo sheet's bytes.
    const bake = (spec, clip = 'idle', frames = 1) => {
      const c = createCharacter(spec); c.object.rotation.y = Math.atan2(stage.back.x, stage.back.z);       // face the camera
      const sheet = bakeSprite(stage, c.object, { cell: 96, directions: 2, frames, pose: c.pose(clip) });       // front and back
      const gl = stage.renderer.getContext(), w = sheet.target.width, h = sheet.target.height, buf = new Uint8Array(w * h * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, stage.renderer.properties.get(sheet.target).__webglFramebuffer);
      gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      stage.renderer.resetState(); sheet.dispose(); c.dispose();
      return buf;
    };
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n++; return n; };
    const solid = (a) => { let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i]) n++; return n; };
    const clone = (s) => JSON.parse(JSON.stringify(s));
    // Everything on at once, and a bare body to try single parts on.
    const full = completeSpec({ slots: Object.fromEntries(SLOTS.map((s) => [s.id, { v: s.options[1] }])) });
    const bare = completeSpec({ slots: Object.fromEntries(SLOTS.map((s) => [s.id, { v: s.group === 'Body' ? s.options[1] : 'none' }])) });

    // 1. Every option of every slot builds, bakes, and is visible.
    const base = bake(full), plain = bake(bare), dull = [];
    let options = 0;
    for (const s of SLOTS) for (const v of s.options) {
      if (v === 'none') continue; options++;
      const on = clone(bare), off = clone(bare); on.slots[s.id].v = v; off.slots[s.id].v = 'none';
      if (diff(bake(on), bake(off)) < 4) dull.push(`${s.id}:${v}`);
    }
    check('every option of every slot builds and shows', dull.length === 0, `${options} options across ${SLOTS.length} slots` + (dull.length ? `, invisible: ${dull.join(' ')}` : ''));

    // 2. Every slot can be removed, and removing it changes the picture.
    const stuck = SLOTS.filter((s) => {
      const on = clone(bare), off = clone(bare); on.slots[s.id].v = s.options[1]; off.slots[s.id].v = 'none';
      return !s.options.includes('none') || diff(bake(on), bake(off)) < 4 || (s.group !== 'Body' && diff(bake(off), plain) !== 0);
    }).map((s) => s.id);
    check('every slot is removable', stuck.length === 0, stuck.length ? `stuck: ${stuck.join(' ')}` : `${SLOTS.length} slots, body parts included`);

    // 3. With every slot removed nothing is drawn.
    const none = clone(full); for (const s of SLOTS) none.slots[s.id].v = 'none';
    check('removing everything leaves nothing', solid(bake(none)) === 0, `${solid(bake(none))} px`);

    // 4. Colour is per slot.
    const fixed = SLOTS.filter((s) => s.color !== false).filter((s) => {
      const a = clone(bare), b = clone(bare); a.slots[s.id].v = b.slots[s.id].v = s.options[1]; a.slots[s.id].c = '#ff00ff'; b.slots[s.id].c = '#00ff40';
      return diff(bake(a), bake(b)) < 4;
    }).map((s) => s.id);
    check('every wearable slot takes its own colour', fixed.length === 0, fixed.length ? `ignored: ${fixed.join(' ')}` : 'ok');

    // 5. Build sliders reshape the model.
    const tall = clone(full); tall.build.height = 1.2; const wide = clone(full); wide.build.bulk = 1.4;
    check('height and build reshape the body', diff(base, bake(tall)) > 100 && diff(base, bake(wide)) > 100, `${diff(base, bake(tall))} / ${diff(base, bake(wide))} px`);

    // 6. Every clip moves, and loops: the pose at t=1 equals the pose at t=0.
    const flat = (c) => { c.object.updateMatrixWorld(true); const a = []; c.object.traverse((o) => a.push(...o.matrixWorld.elements)); return a; };
    const gap = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);
    const still = [], open = [];
    for (const clip of CLIPS) {
      const c = createCharacter(PRESETS.Ranger), pose = c.pose(clip);
      pose(null, 0); const a = flat(c); pose(null, 0.3); const b = flat(c); pose(null, 1); const z = flat(c);
      if (gap(a, b) < 0.02) still.push(clip); if (gap(a, z) > 1e-6) open.push(clip);
      c.dispose();
    }
    check('every clip animates and loops seamlessly', still.length === 0 && open.length === 0, `${CLIPS.join(', ')}` + (still.length ? ` still: ${still}` : '') + (open.length ? ` open: ${open}` : ''));

    // 7. Every part moves during a walk: each mesh changes place between frames.
    const frozen = [];
    for (const s of SLOTS) for (const v of s.options) {
      if (v === 'none') continue;
      const only = clone(none); only.slots[s.id].v = v;
      const c = createCharacter(only), pose = c.pose('walk'), spots = (t) => { pose(null, t); c.object.updateMatrixWorld(true); const a = []; c.object.traverse((o) => { if (o.isMesh) a.push(...o.matrixWorld.elements); }); return a; };
      const a = spots(0.1), b = spots(0.35);
      // Compare mesh by mesh (16 numbers each).
      let dead = 0; for (let i = 0; i < a.length; i += 16) { let m = 0; for (let j = 0; j < 16; j++) m = Math.max(m, Math.abs(a[i + j] - b[i + j])); if (m < 1e-4) dead++; }
      if (dead) frozen.push(`${s.id}:${v}(${dead})`);
      c.dispose();
    }
    check('every mesh of every part moves in the walk', frozen.length === 0, frozen.length ? `frozen: ${frozen.join(' ')}` : `${options} parts`);

    // 8. Follow-through: a cape trails further at a run than at a walk.
    const trail = (clip) => { const c = createCharacter(PRESETS.Knight), pose = c.pose(clip); let m = 0; for (let f = 0; f < 8; f++) { pose(null, f / 8); c.object.traverse((o) => { if (o.isMesh && o.geometry.type === 'LatheGeometry') m += o.parent.rotation.x / 8; }); } c.dispose(); return m; };
    check('cloth trails harder the faster you go', trail('run') > trail('walk') + 0.1 && trail('walk') > trail('idle') + 0.1, `idle ${trail('idle').toFixed(2)}, walk ${trail('walk').toFixed(2)}, run ${trail('run').toFixed(2)} rad`);

    // 9. Carried lamps register as lights and stay upright while the arm swings.
    const monk = createCharacter(PRESETS.Monk), pm = monk.pose('run'); let tilt = 0;
    for (let f = 0; f < 8; f++) { pm(null, f / 8); monk.object.updateMatrixWorld(true); const e = monk.rig.upright[0].item.matrixWorld.elements; tilt = Math.max(tilt, 1 - e[5]); }
    check('lamps are lights and hang upright', monk.lights.length === 1 && tilt < 1e-4, `${monk.lights.length} light, max tilt ${tilt.toExponential(1)}`);

    // 10. A planted staff keeps its foot on the ground through the stride.
    const shep = createCharacter(PRESETS.Shepherd), ps = shep.pose('walk'); let drift = 0;
    for (let f = 0; f < 8; f++) { ps(null, f / 8); shep.object.updateMatrixWorld(true); drift = Math.max(drift, Math.abs(shep.rig.upright[0].item.matrixWorld.elements[13] - 1.05)); }
    check('a staff stays planted while its holder bobs', drift < 1e-4, `max drift ${drift.toExponential(1)}`);

    // 11. Presets differ from each other; random specs are valid and varied.
    const shots = Object.values(PRESETS).map((p) => bake(p)); let same = 0;
    for (let i = 0; i < shots.length; i++) for (let j = i + 1; j < shots.length; j++) if (diff(shots[i], shots[j]) < 200) same++;
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const rolls = Array.from({ length: 12 }, () => JSON.stringify(randomSpec(rnd)));
    check('presets and random characters are distinct', same === 0 && new Set(rolls).size === 12 && rolls.every((r) => solid(bake(JSON.parse(r))) > 300), `${shots.length} presets, 12 random`);

    // 12. The workshop: changing a slot rebuilds the sprite on screen.
    const w = window.workshop, snap = () => { w.frame(2); return stage.readPixels(); };
    w.state.lineup = false; w.setSpec(PRESETS.Knight, 'Knight'); w.build(); const before = snap();
    const less = clone(PRESETS.Knight); less.slots.cloak.v = 'none'; less.slots.hat.v = 'none'; w.setSpec(less); w.build(); const after = snap();
    check('the workshop rebakes when a part is taken off', diff(before, after) > 60, `${diff(before, after)} px changed`);
    return out;
  });

  let failed = 0;
  for (const r of results) { if (!r.pass) failed++; console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}  (${r.detail})`); }
  if (errors.length) { failed++; console.log('Page errors:\n  ' + errors.join('\n  ')); }
  console.log(failed ? `\n${failed} check(s) failed` : `\nAll ${results.length} checks passed`);
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
});
