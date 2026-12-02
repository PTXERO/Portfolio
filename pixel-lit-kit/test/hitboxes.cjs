// Validation for hitboxes: the capsule maths, pushing bodies apart, and the
// boxes characters carry. Run: node test/hitboxes.cjs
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
    const THREE = await import('three');
    const { createHitboxes, closestSegments, createCharacter, completeSpec, PRESETS } = await import('./src/index.js');
    const out = [], check = (name, pass, detail) => out.push({ name, pass: !!pass, detail });
    const V = (x, y, z) => new THREE.Vector3(x, y, z), thing = (x, z) => ({ position: V(x, 0, z) });
    const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

    // 1. Segment distance: crossing, parallel, end-to-end and point cases.
    const cases = [
      [V(-1, 0, 0), V(1, 0, 0), V(0, 1, -1), V(0, 1, 1), 1],          // crossing, one unit apart
      [V(0, 0, 0), V(2, 0, 0), V(0, 0, 3), V(2, 0, 3), 9],            // parallel
      [V(0, 0, 0), V(1, 0, 0), V(3, 0, 0), V(5, 0, 0), 4],            // end to end
      [V(0, 0, 0), V(0, 0, 0), V(0, 2, 0), V(0, 2, 0), 4],            // two points
      [V(0, 5, 0), V(0, 5, 0), V(-1, 0, 0), V(1, 0, 0), 25],          // point and segment
    ];
    const wrong = cases.filter(([a, b, c, d, want]) => !near(closestSegments(a, b, c, d), want)).length;
    check('capsule distance is exact in every arrangement', wrong === 0, `${cases.length} cases`);

    // 2. Overlap depth and normal for two spheres.
    let w = createHitboxes();
    const A = thing(0, 0), B = thing(0.5, 0);
    w.add({ owner: A, radius: 0.4 }); w.add({ owner: B, radius: 0.3 });
    let c = w.update().contacts();
    check('overlap reports depth and direction', c.length === 1 && near(c[0].depth, 0.2) && near(c[0].normal.x, 1), `depth ${c[0]?.depth.toFixed(3)}`);

    // 3. Resolve separates two free bodies evenly and leaves them just touching.
    w.resolve(); const gap = B.position.x - A.position.x;
    check('free bodies push apart evenly', near(gap, 0.7, 1e-4) && near(A.position.x, -0.1, 1e-4) && w.update().contacts().length === 0, `A ${A.position.x.toFixed(2)}, B ${B.position.x.toFixed(2)}`);

    // 4. A fixed body does not move; the free one takes the whole push.
    w = createHitboxes(); const rock = thing(0, 0), man = thing(0.3, 0.1);
    w.add({ owner: rock, radius: 0.6, fixed: true }); w.add({ owner: man, radius: 0.25 });
    w.update().resolve();
    check('fixed bodies stand their ground', rock.position.x === 0 && rock.position.z === 0 && near(Math.hypot(man.position.x, man.position.z), 0.85, 1e-4), `walker pushed to ${Math.hypot(man.position.x, man.position.z).toFixed(3)}`);

    // 5. A walker pressed into a wall of bodies slides along instead of sticking or passing through.
    w = createHitboxes(); const walker = thing(-2, 0.2); w.add({ owner: walker, radius: 0.25 });
    for (let i = -2; i <= 2; i++) w.add({ owner: thing(0, i * 0.5), radius: 0.3, fixed: true });
    let through = false;
    for (let i = 0; i < 300; i++) { walker.position.x += 0.02; walker.position.z += 0.01; w.update().resolve(); if (walker.position.x > -0.5 && Math.abs(walker.position.z) < 1.2) through = true; }
    check('a walker slides round a wall, never through it', !through && walker.position.x > 0.5, `ended at x ${walker.position.x.toFixed(2)}, z ${walker.position.z.toFixed(2)}`);

    // 6. Kinds: a hit box reports hurt and block boxes, ignores bodies, and never its own owner.
    w = createHitboxes(); const me = thing(0, 0), you = thing(0.5, 0);
    w.add({ owner: me, kind: 'hit', name: 'sword', a: [0.5, 1, 0], radius: 0.1 }); w.add({ owner: me, kind: 'hurt', name: 'self', a: [0.5, 1, 0], radius: 0.2 });
    w.add({ owner: you, kind: 'hurt', name: 'head', a: [0, 1, 0], radius: 0.2 }); w.add({ owner: you, kind: 'block', name: 'shield', a: [0, 1, 0.1], radius: 0.2 }); w.add({ owner: you, kind: 'body', a: [0, 1, 0], radius: 0.3 });
    c = w.update().contacts();
    check('strikes meet hurt and shield boxes only', c.length === 2 && c.every((k) => k.a.name === 'sword') && c.map((k) => k.type).sort().join() === 'block,hit', c.map((k) => `${k.type}:${k.b.name}`).join(' '));

    // 7. Ray picking finds the nearest box and the distance to its surface.
    w = createHitboxes(); w.add({ owner: thing(0, 5), name: 'far', a: [0, 1, 0], radius: 0.5 }); w.add({ owner: thing(0, 2), name: 'near', a: [0, 1, 0], radius: 0.5 });
    const hit = w.update().ray(V(0, 1, 0), V(0, 0, 1)), miss = w.ray(V(3, 1, 0), V(0, 0, 1));
    check('a ray picks the nearest box', hit?.box.name === 'near' && near(hit.distance, 1.5, 1e-4) && miss === null, `hit ${hit?.box.name} at ${hit?.distance.toFixed(2)}`);

    // 8. Characters: boxes exist only for the parts that exist.
    const names = (spec) => createCharacter(spec).hitboxes.map((h) => h.name);
    const knight = names(PRESETS.Knight), cut = JSON.parse(JSON.stringify(PRESETS.Knight));
    cut.slots.head.v = 'none'; cut.slots.arms.v = 'none'; cut.slots.right.v = 'none'; cut.slots.left.v = 'none';
    const less = names(cut), bare = completeSpec({ slots: Object.fromEntries(Object.keys(PRESETS.Knight.slots).map((k) => [k, { v: 'none' }])) });
    check('hitboxes are as modular as the parts', knight.includes('head') && knight.includes('shield') && knight.some((n) => n.includes('sword')) && !less.includes('head') && !less.includes('shield') && !less.some((n) => n.includes('arm') || n.includes('sword')) && less.includes('torso') && names(bare).length === 0,
      `knight ${knight.length} boxes, cut down ${less.length}, nothing ${names(bare).length}`);

    // 9. Boxes follow the animation: a sword's box travels with the swinging arm, the head's with the bob.
    const shop = window.workshop, world = shop.world;
    shop.state.clip = 'run'; shop.setSpec(PRESETS.Knight, 'Knight'); shop.build();
    shop.state.target = null; shop.state.turn = false; shop.hero.sprite.position.set(-6, 0, -6);
    const mine = () => world.of(shop.hero.sprite), where = (name) => mine().find((b) => b.name.includes(name)).a.clone();
    shop.frame(0); const s0 = where('sword'), h0 = where('head'), b0 = where('body');
    shop.frame(0.2); const s1 = where('sword'), h1 = where('head'), b1 = where('body');
    check('boxes follow the animated joints', s0.distanceTo(s1) > 0.05 && h0.distanceTo(h1) > 0.005 && b0.distanceTo(b1) < 1e-6, `sword moved ${s0.distanceTo(s1).toFixed(2)}, head ${h0.distanceTo(h1).toFixed(3)}, body ${b0.distanceTo(b1).toFixed(3)}`);

    // 10. Boxes sit on the picture: every joint box lies inside the body's reach, at the sprite.
    const body = mine().find((b) => b.kind === 'body'), at = shop.hero.sprite.position;
    const stray = mine().filter((b) => b.kind === 'hurt' && Math.hypot(b.a.x - at.x, b.a.z - at.z) > 0.9).length;
    check('boxes are placed at their sprite', near(body.a.x, at.x, 1e-6) && near(body.a.z, at.z, 1e-6) && stray === 0 && body.b.y + body.radius > 1.6, `body top ${(body.b.y + body.radius).toFixed(2)}, ${stray} stray`);

    // 11. In the workshop: walking at a lineup member is stopped at its body, and the contact is reported.
    const target = shop.lineup[0].sprite.position; shop.state.clip = 'walk'; shop.build();
    const now = shop.hero.sprite.position;          // build() made a new sprite where the old one stood
    now.set(target.x - 0.3, 0, target.z - 2.5); shop.walkTo({ x: target.x, z: target.z });
    let closest = 9, solid = false, t = 1;
    for (let i = 0; i < 160; i++) { shop.frame(t += 0.05); closest = Math.min(closest, Math.hypot(now.x - target.x, now.z - target.z)); if (shop.state.contacts.some((k) => k.type === 'solid')) solid = true; }
    const reach = mine().find((b) => b.kind === 'body').radius + world.of(shop.lineup[0].sprite).find((b) => b.kind === 'body').radius;
    check('a character cannot walk through another', closest > reach - 0.03 && closest < reach + 0.3 && solid, `stopped ${closest.toFixed(2)} apart, bodies reach ${reach.toFixed(2)}`);

    // 12. The sword reaching someone reports which part it touched; the debug overlay draws.
    const hits = new Set(); shop.state.target = null;
    for (let a = 0; a < 6.3; a += 0.3) { shop.state.heading = a; shop.frame(t += 0.05); shop.state.contacts.filter((k) => k.type !== 'solid' && k.a.owner === shop.hero.sprite).forEach((k) => hits.add(k.b.name)); }
    check('a weapon reports the part it touches', hits.size > 0 && world.debug.visible && world.debug.geometry.drawRange.count > 100, `touched: ${[...hits].join(', ')}`);
    return out;
  });

  let failed = 0;
  for (const r of results) { if (!r.pass) failed++; console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}  (${r.detail})`); }
  if (errors.length) { failed++; console.log('Page errors:\n  ' + errors.join('\n  ')); }
  console.log(failed ? `\n${failed} check(s) failed` : `\nAll ${results.length} checks passed`);
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
});
