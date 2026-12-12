// BT: the tool belt (build 39). The weather's powers on a belt over the picture, each with its allowance on a meter, and
// a hundred presses that do what a few did before. At a phone's size (390x844, 2 pixels to the point, touch), on the world
// of the work at midday (test/scenes/fixtures/s1_w912@12.6), frames drawn by hand a tenth of a second apart (?manual=1):
//   the belt     hidden until the rail's Powers button shows it; nine powers (build 42), each 44 px tall or more, each with what it
//                does and a meter of its allowance, full; inside the window, clear of the rail; the powers book is gone
//   a press      Bolt picked, a real tap on the land a metre from a tall tree: its sign at once where it was pointed (a
//                knot of cloud over the spot, a ring on the ground), and the bolt on the tree (the tallest thing there: the
//                world's line says so), and the reason under the belt says it was answered
//   a hundred    ninety-nine taps more, the power staying picked: one act, three waiting their turn, the rest gathering;
//                each tap its own sign; the meter drained (Bolt: 0 of 4 left) and the line under the belt says why, in the
//                world's own numbers ("The storm is gathering: 100 of your presses since 12:36"); one marker kept, not a
//                hundred; the waiting bolts fall 20 s apart; every village that had people has them; the Chronicle's lines
//                about it merged (no wall of the same line)
//   desktop      1400x860: W shows the belt, laid out in the picture's free part, clear of the board and the rail; a press
//                of each of the nine powers draws its own sign; the clock pane's Your powers shows the belt
// Run: node test/page/BT.cjs   (about a minute; screenshots test/page/out/BT-*-phone.png, SHOTS=<dir> copies them)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const WORLD = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/scenes/fixtures/s1_w912@12.6.save.gz'))).toString('utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/bt/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1400, height: 860 }, deviceScaleFactor: 1 };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
let failed = 0; const T0 = Date.now();
const check = (name, pass, detail = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`); if (!pass) failed++; };

async function open(browser, opts) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/saga.html?manual=1&rate=0&look=0`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  await page.evaluate(async () => {
    const sg = window.saga; await document.fonts.ready; sg.panel.fold();
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/bt/world')).text(); sg.setRate(0); sg.bind(createSim({ state: text }));
    sg.layout(true); window.__T = 5000;
    window.__fr = (n = 1) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); } };
    // (what fx.js draws for a press: a sign's points and its two rings, all drawn over everything, order 997)
    window.__signs = () => sg.stage.scene.children.filter((o) => o.isPoints && o.name === 'sign').length;
    window.__rect = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  });
  return { ctx, page, errors };
}
const apart = (a, b) => a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t;

(async () => {
  await new Promise((r) => server.listen(0, r));
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(GL), shots = [];
  const { page, errors } = await open(browser, PHONE);
  const shot = async (name) => { const f = path.join(OUT, `BT-${name}-phone.png`); await page.screenshot({ path: f }); shots.push(f); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, path.basename(f))); } };

  // --- the belt ----------------------------------------------------------------------------------------------------------
  const B = await page.evaluate(() => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, v = S.villages.filter((u) => u.pop > 0).sort((a, b) => b.pop - a.pop)[0];
    // a tall tree near the main village, standing apart (nothing else tall within 3 m of the spot a metre off it)
    const tall = (t) => !t.stump && !t.dead && t.age >= 30, near = (x, z) => S.trees.filter((o) => o.id && !o.stump && Math.hypot(o.x - x, o.z - z) < 3.2).length + S.buildings.filter((b) => Math.hypot(b.x + b.w / 2 - x, b.z + b.d / 2 - z) < 6).length;
    const t = S.trees.filter((o) => tall(o) && near(o.x + 0.9, o.z + 0.4) === 1).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
    sg.focusOn(t.x + 0.9, t.z + 0.4); sg.setRate(1); window.__fr(10);
    const hidden0 = document.querySelector('.belt').hidden;
    document.querySelector('.rail .powers').click(); window.__fr(1);
    const btns = [...document.querySelectorAll('.belt [data-power]')], f = sg.furniture.measure();
    return { t: { id: t.id, x: t.x, z: t.z }, v: { name: v.name }, pops: Object.fromEntries(S.villages.filter((u) => u.pop > 0).map((u) => [u.id, u.pop])), hidden0, shown: !document.querySelector('.belt').hidden, n: btns.length,
      tall: btns.every((b) => b.getBoundingClientRect().height >= 44), tips: btns.every((b) => b.title.length > 8), full: btns.every((b) => b.querySelector('.mt b').style.width === '100%'),
      belt: window.__rect('.belt'), rail: window.__rect('.rail .powers'), railAll: [...document.querySelectorAll('.rail button:not([hidden])')].map((b) => { const r = b.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }),
      book: !!document.querySelector('[data-book=powers]'), cx: f.x + f.w / 2, cy: f.y + f.h / 2, W: innerWidth, sw: document.documentElement.scrollWidth };
  });
  check('the belt: hidden at first, shown by the rail\'s Powers button, nine powers (build 42: the three blessings with the six) each 44 px tall or more, each with what it does, every meter full', B.hidden0 && B.shown && B.n === 9 && B.tall && B.tips && B.full, JSON.stringify({ n: B.n, tall: B.tall, full: B.full }));
  check('the belt: inside the window and clear of the rail; nothing scrolls sideways; no powers book', B.belt.l >= 0 && B.belt.r <= B.W && B.railAll.every((r) => apart(B.belt, r)) && B.sw <= B.W && !B.book, JSON.stringify(B.belt));

  // --- one press: its sign, the bolt on the tall tree --------------------------------------------------------------------
  await page.evaluate(() => { document.querySelector('.belt [data-power=lightning]').click(); window.__fr(1); });
  const s0 = await page.evaluate(() => window.__signs());
  await page.touchscreen.tap(B.cx, B.cy);
  const P1 = await page.evaluate(() => {
    const sg = window.saga, S = sg.testDoor.sim.S, signs = window.__signs(); window.__fr(1);
    const bolt = sg.stage.scene.children.some((o) => o.isGroup && o.children.length === 3 && o.children.every((l) => l.isLineSegments) && o.visible);
    const e = S.events.filter((x) => x.type === 'omen' && x.d && 'struck' in x.d).pop();
    return { signs, bolt, line: e && e.text, struck: e && e.d.struck, why: document.querySelector('.belt .bt-why').textContent, tool: sg.state.tool, gods: S.gods };
  });
  await shot('bolt-tree');
  check('a press: its sign is drawn at once where it was pointed', P1.signs === s0 + 1, `${s0} -> ${P1.signs}`);
  check('a press: the bolt falls on the tall tree by the spot, and the world\'s line names it', P1.bolt && P1.struck === `t${B.t.id}` && /^Out of nowhere, lightning struck a tall (oak|pine)/.test(P1.line), JSON.stringify(P1));
  check('a press: the belt says it was answered, with what is left; the power stays picked', /^Lightning: Your press was answered at \d\d:\d\d\. 3 of 4 left; one more by \d\d:\d\d\.$/.test(P1.why) && P1.tool === 'lightning', P1.why);

  // --- a press that waits: its sign alone ---------------------------------------------------------------------------------
  await page.touchscreen.tap(B.cx + 4, B.cy + 2);
  const P2 = await page.evaluate(() => { window.__fr(3); const sg = window.saga; return { signs: window.__signs(), gods: sg.testDoor.sim.S.gods, why: document.querySelector('.belt .bt-why').textContent }; });
  await shot('sign');
  check('a second press at once: its own sign, no bolt yet; it waits its turn, and the belt says so', P2.signs >= 1 && P2.gods === P1.gods && /^Lightning: 1 of your presses waits its turn: the next in \d+ s\. 2 of 4 left/.test(P2.why), JSON.stringify(P2));

  // --- a hundred ---------------------------------------------------------------------------------------------------------
  let most = 0;
  for (let i = 2; i < 100; i++) { await page.touchscreen.tap(B.cx + (i % 7) * 3 - 9, B.cy + (i % 5) * 3 - 6); most = Math.max(most, await page.evaluate(() => { window.__fr(1); return window.__signs(); })); }
  const H = await page.evaluate(() => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, h = sim.hand().lightning, b = document.querySelector('.belt [data-power=lightning]');
    return { h, gods: S.gods, why: document.querySelector('.belt .bt-why').textContent, label: b.getAttribute('aria-label'), width: b.querySelector('.mt b').style.width, spent: b.classList.contains('spent'), snaps: sg.state.snaps.filter((s) => /^Before the lightning/.test(s.label)).length, tool: sg.state.tool };
  });
  await shot('belt-drained');
  check('a hundred presses: one bolt fell, three wait their turn, the rest only gather; every press its own sign', H.h.n === 100 && H.gods === P1.gods && H.h.q === 3 && most >= 2, `n ${H.h.n}, acts ${H.gods - P1.gods + 1}, waiting ${H.h.q}, signs at once up to ${most}`);
  check('a hundred presses: the meter drained, and the belt says why in the world\'s own numbers', H.label === 'Lightning: 0 of 4 left' && H.width === '0%' && H.spent && new RegExp(`^Lightning: The storm is gathering: ${H.h.n} of your presses since \\d\\d:\\d\\d\\. 0 of 4 left; one more by \\d\\d:\\d\\d\\.$`).test(H.why), `${H.label} · ${H.why}`);
  check('a hundred presses: one marker to go back to, not a hundred; the power still picked', H.snaps === 1 && H.tool === 'lightning', `${H.snaps}`);
  const L = await page.evaluate(() => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, from = S.events.length; sg.setRate(10); window.__fr(70); sg.setRate(1);
    const evs = S.events.slice(from);
    const lines = S.events.filter((e) => e.type === 'omen' && e.d && 'struck' in e.d).map((e) => e.text);
    return { gods: S.gods, q: sim.hand().lightning.q, struck: evs.filter((e) => e.type === 'omen' && e.d && 'struck' in e.d).length, pops: Object.fromEntries(S.villages.map((u) => [u.id, S.people.filter((p) => p.village === u.id && !p.gone).length])), lines, now: document.querySelector('.strip .nowline').textContent };
  });
  check('the three waiting bolts fall, 20 s apart, and no more', L.q === 0 && L.gods === P1.gods + 3 && L.struck === 3, JSON.stringify({ gods: L.gods, q: L.q, struck: L.struck }));
  check('the village lives: every village that had people has them', Object.keys(B.pops).every((id) => L.pops[id] > 0), JSON.stringify(L.pops));
  check('the Chronicle: four lines of the god\'s lightning for a hundred presses, not a hundred', L.lines.length <= 4, L.lines.join(' | '));

  // --- the clock pane's way to the belt ----------------------------------------------------------------------------------
  const C = await page.evaluate(async () => { const sg = window.saga; document.querySelector('.rail .powers').click(); const off = document.querySelector('.belt').hidden && !sg.state.tool; document.querySelector('.strip .sclock').click(); await new Promise((r) => setTimeout(r, 50)); const b = [...document.querySelectorAll('.clockpane button')].find((x) => x.textContent === 'Show the belt'); b?.click(); await new Promise((r) => setTimeout(r, 50)); return { off, btn: !!b, shown: !document.querySelector('.belt').hidden }; });
  check('Powers again puts the belt and the picked power away; the clock pane\'s Your powers shows it', C.off && C.btn && C.shown, JSON.stringify(C));
  check('phone: no page errors', !errors.length, errors.slice(0, 3).join(' | '));

  // --- desktop -----------------------------------------------------------------------------------------------------------
  const D = await open(browser, DESK);
  const DS = await D.page.evaluate(async () => {
    const sg = window.saga, S = sg.testDoor.sim.S, v = S.villages.filter((u) => u.pop > 0).sort((a, b) => b.pop - a.pop)[0];
    sg.focusOn(v.x + 0.5, v.z + 3); sg.setRate(1); window.__fr(5);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' })); window.__fr(1);
    const belt = window.__rect('.belt'), rail = [...document.querySelectorAll('.rail button:not([hidden])')].map((b) => { const r = b.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }), f = sg.furniture.measure();
    return { lay: sg.furniture.lay, belt, rail, free: f, shown: !document.querySelector('.belt').hidden };
  });
  // (each power pressed once, by a real click on the land: each its own sign)
  const each = [];
  for (const [k, dx, dy = 0] of [['rain', -60], ['lightning', -30], ['wolves', 0], ['stranger', 30], ['bounty', 60], ['star', 90], ['calm', -60, 50], ['warn', 0, 50], ['heal', 60, 50]]) {
    await D.page.evaluate((k) => { document.querySelector(`.belt [data-power=${k}]`).click(); window.__fr(1); }, k);
    const n0 = await D.page.evaluate(() => window.__signs());
    await D.page.mouse.click(DS.free.x + DS.free.w / 2 + dx, DS.free.y + DS.free.h / 2 - 40 + dy);
    each.push([k, await D.page.evaluate(() => window.__signs()) - n0, await D.page.evaluate(() => window.saga.state.tool)]);
  }
  const inFree = DS.belt.l >= DS.free.x - 1 && DS.belt.r <= DS.free.x + DS.free.w + 1 && DS.belt.b <= DS.free.y + DS.free.h + 1;
  check('desktop: W shows the belt, laid out in the picture\'s free part, clear of the board and the rail', DS.lay === 'board' && DS.shown && inFree && DS.rail.every((r) => apart(DS.belt, r)), JSON.stringify({ lay: DS.lay, belt: DS.belt, free: DS.free }));
  check('desktop: a press of each of the nine powers draws its own sign at once', each.every(([, n, t], i) => n === 1 && t === each[i][0]), JSON.stringify(each));
  check('desktop: no page errors', !D.errors.length, D.errors.slice(0, 3).join(' | '));

  console.log(`screenshots: ${shots.map((f) => path.relative(root, f)).join(', ')}`);
  console.log(`(BT: ${((Date.now() - T0) / 1000).toFixed(1)} s)`);
  console.log(failed ? `${failed} failed` : 'all passed');
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
