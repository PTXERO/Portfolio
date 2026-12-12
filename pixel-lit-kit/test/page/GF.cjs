// GF: gifts that do not kill (build 40). The god's stranger, good year, wolves and falling star, as the world now answers
// them, seen on a phone (390x844, 2 pixels to the point, touch), on the world of the work at midday
// (test/scenes/fixtures/s1_w912@12.6), frames drawn by hand a tenth of a second apart (?manual=1). Each scene starts from
// that world bound afresh; the press is made through the belt's own power and a real tap on the land, and what follows
// is lived by the world itself (sim.stepMs), then drawn:
//   road      Guest pressed by the main village: a household (two to five, of one family) comes in at the edge of the
//             land with the stranger's sign, its grown ones carrying sacks; the Chronicle says how long the store lasts
//             with them and how far off the harvest is; their card's line says where they are going and why
//   bounty    the main village's store emptied to a few days' food (staged), Bloom pressed by it: the store fills to
//             twenty days, the line says so in numbers, the bloom is drawn at the store
//   wolves    Pack pressed: a pack walks in from the edge; lived on until it sets off back to the hills; the line says
//             why, a wolf's card says why, the wolves walk out and are gone, with the wolves' rings where they set off
//   star      Star pressed by people out of doors: the finder carries the lump to the smithy or the fire, the village's
//             hands work it (sparks at each heat), and it ends as tools or a named blade, each step a line with reasons
// Run: node test/page/GF.cjs   (a few minutes; screenshots test/page/out/GF-*-phone.png, SHOTS=<dir> copies them)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const WORLD = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/scenes/fixtures/s1_w912@12.6.save.gz'))).toString('utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/gf/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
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
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/gf/world')).text();
    window.__T = 5000; window.__fr = (n = 1) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); } };
    // a fresh world, bound; the main village; the belt shown
    window.__fresh = () => { sg.setRate(0); sg.bind(createSim({ state: text })); sg.layout(true); const S = sg.testDoor.sim.S; sg.setRate(1); window.__fr(3); if (document.querySelector('.belt').hidden) document.querySelector('.rail .powers').click(); window.__fr(1); return S.villages.filter((u) => u.pop > 0).sort((a, c) => c.pop - a.pop)[0]; };
    window.__pts = (name) => sg.stage.scene.children.filter((o) => o.isPoints && o.name === name).length;
    window.__ev = (from, type) => sg.testDoor.sim.S.events.filter((e) => e.id >= from && (!type || e.type === type));
  });
  const shot = async (name) => { const f = path.join(OUT, `GF-${name}-phone.png`); await page.screenshot({ path: f }); shots.push(f); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, path.basename(f))); } };
  const centre = async () => page.evaluate(() => { const f = window.saga.furniture.measure(); return [f.x + f.w / 2, f.y + f.h / 2]; });
  // a press through the belt: the power picked, a real tap in the middle of the picture, which is focused on (x, z)
  const press = async (k, x, z) => {
    await page.evaluate(([k, x, z]) => { window.saga.focusOn(x, z); window.__fr(2); document.querySelector(`.belt [data-power=${k}]`).click(); window.__fr(1); }, [k, x, z]);
    const [cx, cy] = await centre(); await page.touchscreen.tap(cx, cy);
    return page.evaluate(() => { window.__fr(1); return { why: document.querySelector('.belt .bt-why').textContent, gods: window.saga.testDoor.sim.S.gods }; });
  };

  // --- a household on the road ----------------------------------------------------------------------------------------
  const v1 = await page.evaluate(() => { const v = window.__fresh(); return { x: v.x, z: v.z, id: v.id, name: v.name, from: window.saga.testDoor.sim.S.next }; });
  const P1 = await press('stranger', v1.x + 2, v1.z + 2);
  const R = await page.evaluate((v1) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, e = window.__ev(v1.from).find((x) => x.type === 'stranger' || x.type === 'refused');
    if (!e || e.type === 'refused') return { e: e && e.text, why: document.querySelector('.belt .bt-why').textContent };
    sg.focusOn(e.x, e.z); window.__fr(2); const signs = window.__pts('sign');
    sim.stepMs(15000); sg.focusOn(...(() => { const p = S.people.find((q) => q.id === e.who[0]); const a = sim.pos(p, [0, 0, -1]); return [a[0], a[1]]; })()); window.__fr(12);
    const folk = e.who.map((id) => S.people.find((q) => q.id === id)), card = sg.testDoor.ask({ q: 'card', ref: `p${folk[0].id}` });
    return { e: e.text, d: e.d, n: folk.length, fam: new Set(folk.map((p) => p.family)).size, carry: folk.filter((p) => p.carry && p.carry[0] === 'grain').length, says: folk[0].say, signs, card: JSON.stringify(card).slice(0, 2000) };
  }, v1);
  await shot('road');
  check('road: Guest pressed: a household of two to five, one family, comes up the road, the grown ones carrying corn, with the stranger\'s sign where they come in', R.n >= 2 && R.n <= 5 && R.fam === 1 && R.carry === 2 && R.signs >= 1, JSON.stringify({ n: R.n, carry: R.carry, signs: R.signs, e: R.e }));
  check('road: the Chronicle says how long the store lasts with them and how far off the harvest is; their own line says why they come', /store (will|would) last \S+ days, and (the harvest is \S+ days off|it is harvest now)/.test(R.e || '') && /(road|edge of the land|Going on to)/.test(R.says || '') && R.card.includes(R.says.slice(0, 30)), `${R.e} / ${R.says}`);
  check('road: the belt says a household a week: none left, the next in days', /^Stranger: Your press was answered at \d\d:\d\d\. 0 of 1 left; one more in [67] days\.$/.test(P1.why), P1.why);

  // --- the good year feeds the hungry ---------------------------------------------------------------------------------
  const v2 = await page.evaluate(() => { const v = window.__fresh(), S = window.saga.testDoor.sim.S, sim = window.saga.testDoor.sim; for (const k of ['stew', 'bread', 'meat', 'fish', 'berries']) v.stock[k] = 0; v.stock.grain = Math.round(3 * 3.05 * S.people.filter((p) => p.village === v.id && !p.gone && p.age >= 1).length); return { x: v.x, z: v.z, sx: v.sx, sz: v.sz, id: v.id, name: v.name, days: sim.foodDays(v), from: S.next }; });
  await press('bounty', v2.x + 3, v2.z + 3);
  const F = await page.evaluate((v2) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, v = S.villages.find((u) => u.id === v2.id), e = window.__ev(v2.from, 'plenty')[0];
    sg.focusOn(v2.sx, v2.sz); window.__fr(12);
    return { e: e && e.text, d: e && e.d, days: sim.foodDays(v), bloom: sg.stage.scene.children.some((o) => o.isLineLoop && o.visible && o.scale.x > 1.5) };
  }, v2);
  await shot('bounty');
  check(`bounty: ${v2.name}'s store, staged at ${v2.days.toFixed(1)} days, is filled to twenty by the good year, and the line says so in numbers`, F.e && F.days >= 19.5 && F.d.d1 === Math.round(F.days) && new RegExp(`holds \\S+ days' food now; it held \\S+\\.$`).test(F.e), JSON.stringify(F));

  // --- wolves come in, hunt, and leave ----------------------------------------------------------------------------------
  const v3 = await page.evaluate(() => { const v = window.__fresh(); return { x: v.x, z: v.z, from: window.saga.testDoor.sim.S.next }; });
  await press('wolves', v3.x + 12, v3.z + 8);
  const W1 = await page.evaluate((v3) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, pk = S.packs.find((p) => p.sent); if (!pk) return { none: true };
    // lived on (in the world's own time) until the pack sets off back to the hills, at most six days; drawn as it goes
    let n = 0; for (; n < 6 * 24 * 60 && pk.mode !== 'leave' && S.packs.includes(pk); n++) sim.stepMs(60000);
    const left = window.__ev(v3.from, 'wolves').filter((e) => /set off back to the hills/.test(e.text)).pop(), wolves = S.animals.filter((a) => a.pack === pk.id && !a.gone);
    if (wolves[0]) { const a = sim.pos(wolves[0], [0, 0, -1]); sg.focusOn(a[0], a[1]); }
    // the card as they set off; a few seconds on, each is on its way (or, set off at the very edge, already over it)
    const card = wolves[0] ? JSON.stringify(sg.testDoor.ask({ q: 'card', ref: `an${wolves[0].id}` })) : '';
    window.__fr(4); sim.stepMs(3000); window.__fr(6);
    return { hours: n / 60, mode: pk.mode, line: left && left.text, wolves: wolves.length, walking: wolves.filter((a) => a.leg || a.gone).length, st: wolves.map((a) => [a.gone, !!a.leg, a.act, Math.round(a.x), Math.round(a.z)]), to: [pk.x, pk.z], card: card.slice(0, 3000), pk: pk.id, lines: window.__ev(v3.from, 'wolves').map((e) => e.text) };
  }, v3);
  await shot('wolves-leaving');
  check('wolves: the called pack sets off back to the hills within six days, and the line says why', W1.mode === 'leave' && /set off back to the hills: (there was nothing left here to hunt|a night's raiding.* had not fed them|they had hunted here five days)\.$/.test(W1.line || ''), JSON.stringify({ hours: W1.hours, mode: W1.mode, line: W1.line, lines: W1.lines }));
  check('wolves: they walk out, and a wolf\'s card says its pack is going back to the hills, and why', W1.walking >= 1 && /going back to the hills: /.test(W1.card), `${W1.walking} of ${W1.wolves} walking ${JSON.stringify([W1.st, W1.to])}; ${W1.card.match(/[^"]*going back to the hills[^"]*/)?.[0] || W1.card.slice(0, 200)}`);
  const W2 = await page.evaluate((pk) => { const sim = window.saga.testDoor.sim, S = sim.S; for (let i = 0; i < 48 && S.animals.some((a) => a.pack === pk && !a.gone); i++) sim.stepMs(600000); window.__fr(2); return { left: S.animals.filter((a) => a.pack === pk && !a.gone).length, packs: S.packs.filter((p) => p.sent).length }; }, W1.pk);
  check('wolves: within eight hours they are gone over the edge of the land, and the pack with them', W2.left === 0 && W2.packs === 0, JSON.stringify(W2));

  // --- the smith at star-iron -------------------------------------------------------------------------------------------
  const v4 = await page.evaluate(() => {
    const v = window.__fresh(), sim = window.saga.testDoor.sim, S = sim.S, out = S.people.filter((p) => p.village === v.id && !p.gone && !p.in && !p.asleep && p.age >= 18);
    const p = out[0], a = p ? sim.pos(p, [0, 0, -1]) : [v.x + 4, v.z + 4]; return { x: a[0] + 3, z: a[1] + 3, id: v.id, name: v.name, from: S.next };
  });
  await press('star', v4.x, v4.z);
  const ST = await page.evaluate((v4) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S;
    let n = 0; const work = () => S.people.find((p) => !p.gone && p.task && p.task.k === 'starwork');
    for (; n < 24 * 60 && !window.__ev(v4.from, 'skyiron').length; n++) sim.stepMs(60000);                 // carried to the forge
    const carried = window.__ev(v4.from, 'skyiron')[0];
    for (; n < 4 * 24 * 60 && !work(); n++) sim.stepMs(60000);                                                   // taken up as a job
    const sm = work(); if (!sm) return { carried: carried && carried.text, n };
    const say0 = sm.say, card0 = JSON.stringify(sg.testDoor.ask({ q: 'card', ref: `p${sm.id}` }));
    // to the moment before a heat ends, then drawn: the sparks fly at the next one
    for (let k = 0; k < 600 && sm.task && sm.task.k === 'starwork' && !(sm.task.steps[sm.task.i]?.[0] === 'do' && sm.task.t1 - S.ms < 3000 && sm.task.t1 > S.ms); k++) sim.stepMs(10000);
    const a = sim.pos(sm, [0, 0, -1]); sg.focusOn(a[0], a[1]); window.__fr(2); let sparks = 0;
    for (let k = 0; k < 60 && !sparks; k++) { window.__fr(1); sparks = window.__pts('sparks'); }
    const say = say0, card = card0;
    return { carried: carried && carried.text, smith: sm.name, say, sparks, card: card.slice(0, 3000), n, sm: sm.id };
  }, v4);
  await shot('star-iron');
  check('star: the finder carries the sky-iron to the smithy or the fire, and the line says where', /carried the sky-iron to (the smithy|the fire) at /.test(ST.carried || ''), ST.carried || `nothing after ${ST.n} min`);
  check('star: the village\'s hands work it, the sparks flying at the heat; the smith\'s line says why', ST.sparks >= 1 && /sky-iron/.test(ST.say || '') && ST.card.includes('sky-iron'), JSON.stringify({ smith: ST.smith, say: ST.say, sparks: ST.sparks }));
  const ST2 = await page.evaluate((v4) => { const sim = window.saga.testDoor.sim; for (let k = 0; k < 600 && !window.__ev(v4.from, 'skyiron').some((e) => / into \S+ tools| named it /.test(e.text)); k++) sim.stepMs(30000); return window.__ev(v4.from, 'skyiron').map((e) => e.text); }, v4);
  check('star: it ends as tools that keep their edge, or a named blade, said in the Chronicle', ST2.some((t) => /worked the sky-iron at .* into \S+ tools for .*keeps its edge/.test(t) || /beat the sky-iron into a blade at .* and named it \S+\.$/.test(t)), ST2.join(' | '));

  check('phone: no page errors', !errors.length, errors.slice(0, 3).join(' | '));
  console.log(`screenshots: ${shots.map((f) => path.relative(root, f)).join(', ')}`);
  console.log(`(GF: ${((Date.now() - T0) / 1000).toFixed(1)} s)`);
  console.log(failed ? `${failed} failed` : 'all passed');
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
