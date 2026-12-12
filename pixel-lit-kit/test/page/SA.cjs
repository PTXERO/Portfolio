// SA: they answer the sky (build 41). Lightning called down by a village, and a household the lightning drives away, seen
// on a phone (390x844, 2 pixels to the point, touch), on the world of the work at midday (test/scenes/fixtures/
// s1_w912@12.6), frames drawn by hand a tenth of a second apart (?manual=1). Each scene starts from that world bound
// afresh; the press is made through the belt's own power and a real tap on the land, and what follows is lived by the
// world itself (sim.stepMs), then drawn:
//   lookup    Bolt pressed beside the main village: those of it out of doors turn to where it came down and look up
//             (the 'lookup' pose), each saying what they saw, where and when; then run for their doors
//   going-in  a few seconds on: they are on their way in, at a run; within the hour nearly all are under a roof
//   card      one of them, in out of the storm: their card says what they saw, where, at what time, and that they went in
//   leaving   Bolt pressed three times on a home (staged: no tree taller than its roof beside it): the household packs and
//             sets off down the road, with the road's sign where it leaves; the Chronicle's line gives the numbers, and
//             within a few hours they are over the edge of the land, gone from the valley
//   moved     the Chronicle's line for it, its card open
// Run: node test/page/SA.cjs   (a few minutes; screenshots test/page/out/SA-*-phone.png, SHOTS=<dir> copies them)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const WORLD = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/scenes/fixtures/s1_w912@12.6.save.gz'))).toString('utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/sa/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
let failed = 0; const T0 = Date.now();
const check = (name, pass, detail = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`); if (!pass) failed++; };

(async () => {
  await new Promise((r) => server.listen(0, r));
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(GL), shots = [];
  const ctx = await browser.newContext(PHONE), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/saga.html?manual=1&rate=0&look=0`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  await page.evaluate(async () => {
    const sg = window.saga; await document.fonts.ready; sg.panel.fold();
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/sa/world')).text();
    window.__T = 5000; window.__fr = (n = 1) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); } };
    // a fresh world, bound; the main village; the belt shown
    window.__fresh = () => { sg.setRate(0); sg.bind(createSim({ state: text })); sg.layout(true); const S = sg.testDoor.sim.S; sg.setRate(1); window.__fr(3); if (document.querySelector('.belt').hidden) document.querySelector('.rail .powers').click(); window.__fr(1); return S.villages.filter((u) => u.pop > 0).sort((a, c) => c.pop - a.pop)[0]; };
    window.__pts = (name) => sg.stage.scene.children.filter((o) => o.isPoints && o.name === name).length;
    window.__ev = (from, type) => sg.testDoor.sim.S.events.filter((e) => e.id >= from && (!type || e.type === type));
  });
  const shot = async (name) => { const f = path.join(OUT, `SA-${name}-phone.png`); await page.screenshot({ path: f }); shots.push(f); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, path.basename(f))); } };
  const centre = async () => page.evaluate(() => { const f = window.saga.furniture.measure(); return [f.x + f.w / 2, f.y + f.h / 2]; });
  // a press through the belt: the power picked, a real tap in the middle of the picture, which is focused on (x, z)
  const press = async (k, x, z) => {
    await page.evaluate(([k, x, z]) => { window.saga.focusOn(x, z); window.__fr(2); const b = document.querySelector(`.belt [data-power=${k}]`); if (b.getAttribute('aria-pressed') !== 'true') b.click(); window.__fr(1); }, [k, x, z]);      // (a power picked stays picked)
    const [cx, cy] = await centre(); await page.touchscreen.tap(cx, cy);
    return page.evaluate(() => { window.__fr(1); return { why: document.querySelector('.belt .bt-why').textContent, gods: window.saga.testDoor.sim.S.gods }; });
  };

  // --- a bolt beside the village: they look up, and go in ------------------------------------------------------------------
  const v1 = await page.evaluate(() => {
    const v = window.__fresh(), sim = window.saga.testDoor.sim, S = sim.S;
    // (a spot of open ground 9 m off the village's fire, on the side most of its people are out on: nothing tall there)
    const free = (x, z) => !S.trees.some((t) => !t.stump && !t.gone && Math.hypot(t.x - x, t.z - z) < 3.5) && !S.buildings.some((b) => x > b.x - 3.5 && x < b.x + b.w + 3.5 && z > b.z - 3.5 && z < b.z + b.d + 3.5) && !S.people.some((p) => !p.gone && !p.in && Math.hypot(...((a) => [a[0] - x, a[1] - z])(sim.pos(p, [0, 0, -1]))) < 2);
    let spot = null; for (let r = 9; r < 20 && !spot; r += 1) for (let a = 0; a < 16 && !spot; a++) { const x = v.x + 0.5 + Math.cos(a / 16 * 6.283) * r, z = v.z + 0.5 + Math.sin(a / 16 * 6.283) * r; if (free(x, z)) spot = [x, z]; }
    spot = spot || [v.x + 9, v.z + 9];
    return { id: v.id, name: v.name, x: spot[0], z: spot[1], from: S.next, out: S.people.filter((p) => p.village === v.id && !p.gone && !p.in && !p.asleep).length };
  });
  await press('lightning', v1.x, v1.z);
  const L1 = await page.evaluate((v1) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S;
    let n = 0; for (; n < 120 && !window.__ev(v1.from, 'omen').length; n++) sim.stepMs(1000);       // (the bolt waits its turn: 20 s)
    const bolt = window.__ev(v1.from, 'omen')[0]; if (!bolt) return { none: true, n };
    sim.stepMs(1200);
    const sent = S.people.filter((p) => !p.gone && p.village === v1.id && p.shel && p.task && p.task.k === 'shelter');
    const looking = sent.filter((p) => p.act === 'lookup');
    const p = looking[0] || sent[0]; if (p) { const a = sim.pos(p, [0, 0, -1]); sg.focusOn(a[0], a[1]); }
    window.__fr(8);
    return { bolt: bolt.text, t: bolt.t, sent: sent.length, looking: looking.length, says: sent.slice(0, 4).map((q) => q.say), faced: looking.slice(0, 6).map((q) => { const a = sim.pos(q, [0, 0, -1]), h = Math.atan2(bolt.x - a[0], bolt.z - a[1]); return Math.abs(Math.atan2(Math.sin(q.heading - h), Math.cos(q.heading - h))) < 0.5; }), who: p && p.id };
  }, v1);
  await shot('lookup');
  check(`lookup: Bolt pressed by ${v1.name}: those out of doors look up at it (the lookup pose), turned to where it came down`, !L1.none && L1.looking >= 3 && L1.faced.filter(Boolean).length >= Math.ceil(L1.faced.length / 2), JSON.stringify({ bolt: L1.bolt, sent: L1.sent, looking: L1.looking, faced: L1.faced, out: v1.out }));
  check('lookup: each says what they saw, where and when, and that they are going in', L1.says.length >= 1 && L1.says.every((s) => /^(Saw lightning come down .+ at \d\d:\d\d|Heard the thunder at \d\d:\d\d)\. (Going in|Going in under the nearest roof|Nowhere to get in|Staying in)\.$/.test(s || '')), L1.says.join(' | '));
  const L2 = await page.evaluate((v1) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S;
    sim.stepMs(3500);
    const going = S.people.filter((p) => !p.gone && p.village === v1.id && p.task && p.task.k === 'shelter' && !p.in && p.task.steps[p.task.i]?.[0] === 'go' && p.leg);
    const p = going[0]; if (p) { const a = sim.pos(p, [0, 0, -1]); sg.focusOn(a[0], a[1]); sg.select(p.id, false); }
    window.__fr(8);
    return { going: going.length, run: going.filter((q) => q.act === 'run' || q.act === 'walk').length };
  }, v1);
  await shot('going-in');
  check('going-in: a few seconds on, they are on their way to their doors, on foot', L2.going >= 3 && L2.run >= 1, JSON.stringify(L2));
  const L3 = await page.evaluate((v1) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S;
    sim.stepMs(30 * 60000);
    const sent = S.people.filter((p) => !p.gone && p.village === v1.id && p.shel), inn = sent.filter((p) => p.in);
    const p = inn.find((q) => q.task && q.task.k === 'shelter' && q.shel[6]) || inn[0];
    if (p) { sg.select(p.id, false); sg.furniture.open(`p${p.id}`, { fresh: true }); sg.layout(true); window.__fr(30); }
    // (the card scrolled to the reason it gives, as a reader would scroll to it)
    const row = [...document.querySelectorAll('li, p, tr, div')].filter((el) => /out of the (storm|lightning)/.test(el.textContent) && el.children.length < 6).pop(); if (row) { row.scrollIntoView({ block: 'center' }); window.__fr(4); }
    const card = p ? JSON.stringify(sg.testDoor.ask({ q: 'card', ref: `p${p.id}` })) : '';
    return { sent: sent.length, in: inn.length, card: card.slice(0, 4000), p: p && p.name, shelOn: !!S.shel };
  }, v1);
  await shot('card');
  check('going-in: within half an hour nearly all sent in are under a roof', L3.sent >= 3 && L3.in >= 0.8 * L3.sent, JSON.stringify({ sent: L3.sent, in: L3.in }));
  check('card: their card says what they saw, where, at what time, and why they are in', /Saw lightning come down [^"]+ at \d\d:\d\d\. (Going in|Going in under the nearest roof)\.|Staying in\./.test(L3.card) && /(go|stay) in out of the (storm|lightning)/.test(L3.card) && /I saw lightning come down [^"]+ at \d\d:\d\d/.test(L3.card), `${L3.p}: ${(L3.card.match(/[^"]*(storm|lightning)[^"]*/g) || []).slice(0, 4).join(' | ') || L3.card.slice(0, 300)}`);
  const L4 = await page.evaluate((v1) => { const sim = window.saga.testDoor.sim, S = sim.S; for (let k = 0; k < 24 && S.shel; k++) sim.stepMs(600000); return { over: !S.shel, line: window.__ev(v1.from, 'sheltered').map((e) => e.text).pop(), out: S.people.filter((p) => !p.gone && p.village === v1.id && p.shel).length }; }, v1);
  check('passed: an hour after the bolt they come out, and the Chronicle says how many had gone in', L4.over && L4.out === 0 && /^The sky was quiet again\. \S+ had gone in out of it\.$|^The storm passed\. \S+ had gone in out of it\.$/.test(L4.line || ''), JSON.stringify(L4));

  // --- a household the lightning drives away -----------------------------------------------------------------------------
  const v2 = await page.evaluate(() => {
    const v = window.__fresh(), sim = window.saga.testDoor.sim, S = sim.S;
    const ok = (b) => b.kind === 'hut' && b.v === v.id && b.prog >= 1 && S.people.some((p) => p.home === b.id && !p.gone && p.age >= 16) && !S.trees.some((t) => !t.stump && !t.gone && Math.hypot(t.x - (b.x + b.w / 2), t.z - (b.z + b.d / 2)) < 3.5);
    const hut = S.buildings.find(ok); if (!hut) return { none: true };
    return { id: v.id, name: v.name, hut: hut.id, x: hut.x + hut.w / 2, z: hut.z + hut.d / 2, from: S.next, folk: S.people.filter((p) => p.home === hut.id && !p.gone).map((p) => p.id) };
  });
  if (v2.none) check('leaving: a home to strike', false, 'no hut with grown people and no tall tree beside it');
  else {
    // (the first through the belt and a tap; the two after it as the belt presses, sim.god, the power still picked: a tap
    // on a burning roof would open its card)
    await press('lightning', v2.x, v2.z); await page.evaluate(() => { const sim = window.saga.testDoor.sim; sim.stepMs(25000); window.__fr(2); });
    for (let k = 1; k < 3; k++) await page.evaluate((v2) => { const sim = window.saga.testDoor.sim; sim.god('lightning', v2.x, v2.z); sim.stepMs(25000); window.__fr(2); }, v2);
    const M = await page.evaluate((v2) => {
      const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, e = window.__ev(v2.from, 'moved')[0];
      const struck = window.__ev(v2.from, 'omen').map((x) => x.text);
      if (!e) return { none: true, hand: JSON.stringify(sim.hand().lightning), struck, folk: v2.folk.map((id) => { const p = S.people.find((q) => q.id === id); return p && [p.name, p.task && p.task.k, p.say]; }) };
      const signs = window.__pts('sign');
      sim.stepMs(9000);
      const folk = e.who.map((id) => S.people.find((q) => q.id === id)).filter(Boolean), walker = folk.find((p) => !p.gone && p.task && p.task.k === 'away' && p.age >= 16) || folk[0];
      if (walker) { const a = sim.pos(walker, [0, 0, -1]); sg.focusOn(a[0], a[1]); sg.select(walker.id, false); }
      window.__fr(10);
      return { e: e.text, id: e.id, d: e.d, n: folk.length, away: folk.filter((p) => p.task && p.task.k === 'away').length, walk: folk.filter((p) => p.age >= 1.2).length, packed: folk.filter((p) => p.carry && p.carry[0] === 'goods').length, says: walker && walker.say, why: walker && JSON.stringify(walker.why), signs, struck };
    }, v2);
    await shot('leaving');
    check('leaving: three bolts on their home in a day: the household packs and those who can walk set off by the road (a baby goes with the last of them), with the road\'s sign where it leaves', !M.none && M.n >= 1 && M.away === M.walk && M.packed >= 1 && M.signs >= 1, JSON.stringify(M.none ? M : { n: M.n, walk: M.walk, away: M.away, packed: M.packed, signs: M.signs }));
    check('leaving: the Chronicle gives the numbers, and the one leaving says why', !M.none && /^The \S+ household packed up and left .+ for good by the road: lightning had struck their home three times in one day\.$/.test(M.e) && M.d.n === 3 && /^Lightning has struck us three times in one day\. We are leaving .+\.$/.test(M.says || '') && /leave the valley/.test(M.why || ''), JSON.stringify({ e: M.e, says: M.says, why: M.why, struck: M.struck }));
    if (!M.none) {
      await page.evaluate((id) => { const sg = window.saga; sg.furniture.open(`e${id}`, { fresh: true }); sg.layout(true); window.__fr(30); }, M.id);
      await shot('moved');
      const G = await page.evaluate((v2) => { const sim = window.saga.testDoor.sim, S = sim.S, e = window.__ev(v2.from, 'moved')[0]; for (let k = 0; k < 36 && e.who.some((id) => S.people.some((q) => q.id === id && !q.gone)); k++) sim.stepMs(600000); return { left: e.who.filter((id) => S.people.some((q) => q.id === id && !q.gone)).length, dead: e.who.filter((id) => S.dead[id] && S.dead[id].left).length, n: e.who.length, card: document.querySelector('.card, .sheet, [data-ref]') ? document.body.innerText.includes('household packed up') : false }; }, v2);
      check('moved: the Chronicle\'s line is shown on its card; within six hours they are over the edge of the land, gone from the valley (not dead)', G.card && G.left === 0 && G.dead === G.n, JSON.stringify(G));
    }
  }

  check('phone: no page errors', !errors.length, errors.slice(0, 3).join(' | '));
  console.log(`screenshots: ${shots.map((f) => path.relative(root, f)).join(', ')}`);
  console.log(`(SA: ${((Date.now() - T0) / 1000).toFixed(1)} s)`);
  console.log(failed ? `${failed} failed` : 'all passed');
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
