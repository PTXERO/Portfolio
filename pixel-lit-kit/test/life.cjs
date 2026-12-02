// Validation for Emberwick, the living-world demo: runs the simulation for
// days without drawing, then checks the picture. Run: node test/life.cjs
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
  await page.goto(`http://localhost:${server.address().port}/life.html?manual=1`);
  await page.waitForFunction(() => window.life, null, { timeout: 120000 });

  const results = await page.evaluate(async () => {
    const { createSim, PLACES } = await import('./demo/life/sim.js');
    const out = [], check = (name, pass, detail) => out.push({ name, pass: !!pass, detail });
    const DAYS = 6, far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

    // Run six days, watching everyone.
    const run = (seed) => {
      const sim = createSim({ seed }), stats = sim.people.map(() => ({ slept: new Set(), ate: new Set(), walked: 0, use: {}, bad: 0 }));
      const start = sim.people.map((p) => ({ ...p.rel })), track = { woodUp: 0, woodDown: 0, foodUp: 0, foodDown: 0, stokes: 0, overlap: 0, noonPasture: 0, nightPen: 0, noons: 0, nights: 0 };
      let wood = sim.wood, food = sim.food, fuel = sim.fuel;
      for (let i = 0; i < DAYS * 24 * 20; i++) {
        const before = sim.people.map((p) => p.moved);
        sim.step(0.05);
        if (sim.wood > wood) track.woodUp++; if (sim.wood < wood) track.woodDown++; if (sim.food > food + 0.5) track.foodUp++; if (sim.food < food) track.foodDown++; if (sim.fuel > fuel + 0.1) track.stokes++;
        wood = sim.wood; food = sim.food; fuel = sim.fuel;
        sim.people.forEach((p, k) => {
          const st = stats[k]; if (p.asleep) st.slept.add(sim.day); if (p.doing === 'eating' || p.doing === 'feasting' || p.doing === 'slipping away') st.ate.add(sim.day);
          st.walked += p.moved - before[k]; st.use[p.doing] = (st.use[p.doing] ?? 0) + 0.05;
          if (Object.values(p.needs).some((v) => !(v >= 0 && v <= 1)) || !Number.isFinite(p.x + p.z)) st.bad++;
        });
        if (i % 20 === 0) {
          track.overlap = Math.max(track.overlap, ...sim.boxes.contacts().filter((c) => c.type === 'solid' && (c.a.fixed || c.b.fixed)).map((c) => c.depth), 0);
          const mid = sim.sheep.reduce((a, s) => ({ x: a.x + s.x / 6, z: a.z + s.z / 6 }), { x: 0, z: 0 });
          if (Math.abs(sim.hour - 13) < 0.5) { track.noons++; if (far(mid, PLACES.pasture) < 4) track.noonPasture++; }
          if (Math.abs(sim.hour - 2) < 0.5) { track.nights++; if (far(mid, PLACES.pen) < 4) track.nightPen++; }
        }
      }
      return { sim, stats, start, track };
    };
    const t0 = performance.now(), { sim, stats, start, track } = run(7), ms = performance.now() - t0;

    // 1. Runs for days, fast, with every number sane.
    check('six days run cleanly, far faster than real time', sim.day >= DAYS && stats.every((s) => s.bad === 0) && ms < 20000, `${ms.toFixed(0)} ms for ${DAYS} days`);

    // 2. Everyone keeps themselves alive: sleeps every day, eats most days.
    const days = [2, 3, 4, 5, 6], sleepless = sim.people.filter((p, k) => days.some((d) => !stats[k].slept.has(d))).map((p) => p.name);
    const unfed = sim.people.filter((p, k) => days.filter((d) => stats[k].ate.has(d)).length < 3).map((p) => p.name);
    check('everyone sleeps every day and eats', sleepless.length === 0 && unfed.length === 0, sleepless.length || unfed.length ? `sleepless: ${sleepless} unfed: ${unfed}` : '10 people, days 2 to 6');

    // 3. Nobody is stuck, and nobody ends up inside a tree or a tent.
    const idle = sim.people.filter((p, k) => stats[k].walked / DAYS < 15).map((p) => p.name);
    check('nobody gets stuck or walks through things', idle.length === 0 && track.overlap < 0.12, `least-travelled walks ${Math.min(...stats.map((s) => s.walked / DAYS)).toFixed(0)} units a day, deepest overlap ${track.overlap.toFixed(3)}`);

    // 4. The camp economy turns over: wood cut and burned, food gathered and eaten, the fire tended.
    check('wood, food and fire are produced and consumed', track.woodUp >= DAYS && track.woodDown >= DAYS * 2 && track.foodUp >= DAYS && track.foodDown >= DAYS * 8 && track.stokes >= DAYS * 2,
      `wood +${track.woodUp}/-${track.woodDown}, food +${track.foodUp}/-${track.foodDown}, fire fed ${track.stokes} times`);

    // 5. Individuals: each spends their days differently, by calling.
    const hours = (name, doing) => Object.entries(stats[sim.people.findIndex((p) => p.name === name)].use).filter(([k]) => doing.some((d) => k.startsWith(d))).reduce((a, [, v]) => a + v, 0) / DAYS;
    const wood1 = hours('Sorrel', ['cutting', 'chopping', 'hauling']), wood2 = hours('Aldric', ['cutting', 'chopping', 'hauling']), flock = hours('Oren', ['watching', 'leading', 'bringing']), berries = hours('Wren', ['picking', 'carrying']), patrol = hours('Bram', ['on patrol']), sat = hours('Ysolt', ['sitting']);
    check('people live different lives', wood1 > 3 && wood1 > wood2 * 3 && flock > 4 && berries > 3 && patrol > 1 && sat > 4, `Sorrel cuts ${wood1.toFixed(1)} h/day (Aldric ${wood2.toFixed(1)}), Oren with flock ${flock.toFixed(1)}, Wren picking ${berries.toFixed(1)}, Bram patrols ${patrol.toFixed(1)}, Ysolt sits ${sat.toFixed(1)}`);

    // 6. Relationships move, both ways, and memories form.
    let warmer = 0, cooler = 0; sim.people.forEach((p, k) => { for (const id in p.rel) { const d = p.rel[id] - start[k][id]; if (d > 0.1) warmer++; if (d < -0.1) cooler++; } });
    check('relationships and memories change with what happens', warmer >= 8 && cooler >= 1 && sim.people.every((p) => p.memory.length >= 3), `${warmer} ties warmed, ${cooler} cooled`);

    // 7. Things happen: the chronicle records several different kinds of event.
    const kinds = ['fast friends', 'story of', 'pantry', 'sheep', 'feast', 'flowers', 'scattered', 'fire'].filter((k) => sim.log.some((l) => l.text.includes(k)));
    check('the chronicle fills with different kinds of event', sim.log.length >= 20 && kinds.length >= 5, `${sim.log.length} entries: ${kinds.join(', ')}`);

    // 8. The flock keeps its own day: pasture at noon, pen at night.
    check('the flock goes out by day and comes home at night', track.noonPasture >= track.noons - 1 && track.nightPen >= track.nights - 1 && track.noons >= 4, `${track.noonPasture}/${track.noons} noons at pasture, ${track.nightPen}/${track.nights} nights in the pen`);

    // 9. Same seed, same history; another seed, another history.
    const again = run(7).sim.log.map((l) => l.text).join('|'), other = run(8).sim.log.map((l) => l.text).join('|'), first = sim.log.map((l) => l.text).join('|');
    check('a seed replays exactly, a new seed tells a new story', again === first && other !== first, 'seeds 7, 7 and 8');

    // 10. The picture: sprites sit where the people are, in a clip that exists.
    const L = window.life, shot = () => { L.frame(L.t = (L.t ?? 10) + 0.05); return L.stage.readPixels(); };
    shot(); const off = L.view.people.filter((v) => Math.hypot(v.sprite.position.x - v.p.x, v.sprite.position.z - v.p.z) > 1e-6).length;
    check('every person and sheep has a sprite in step with the simulation', off === 0 && L.view.people.length === 10 && L.view.sheep.length === 6, `${L.view.people.length} people, ${L.view.sheep.length} sheep`);

    // 11. Night looks like night, and carried lamps light it.
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n; };
    const lum = (a) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += a[i] + a[i + 1] + a[i + 2]; return s / a.length; };
    L.state.selected = null; L.stage.focus.set(0, 0.8, 0);
    L.sim.step((13 - L.sim.hour + 24) % 24); const noon = shot(); L.sim.step(9.5); const late = shot();
    const lamps = L.stage.uniforms.uPointColor.value.filter((c) => c.r + c.g + c.b > 0.01).length;
    check('day and night look different, and lamps come on', lum(noon) > lum(late) * 1.5 && diff(noon, late) > noon.length / 8 && lamps >= 1, `brightness ${lum(noon).toFixed(0)} at noon, ${lum(late).toFixed(0)} at ${L.sim.hour.toFixed(1)}h, ${lamps} lights`);

    // 12. The page: choosing someone shows their mind; the chronicle is listed.
    L.select(L.sim.people[3]); L.paint(true);
    const card = document.querySelector('.card').textContent, items = document.querySelectorAll('.chronicle li').length;
    check('the page shows the chosen person and the chronicle', card.includes('Sorrel') && card.includes('Remembers') && document.querySelectorAll('.need').length === 4 && items >= 3 && L.state.selected.name === 'Sorrel', `${items} chronicle lines`);
    return out;
  });

  let failed = 0;
  for (const r of results) { if (!r.pass) failed++; console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}  (${r.detail})`); }
  if (errors.length) { failed++; console.log('Page errors:\n  ' + errors.join('\n  ')); }
  console.log(failed ? `\n${failed} check(s) failed` : `\nAll ${results.length} checks passed`);
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
});
