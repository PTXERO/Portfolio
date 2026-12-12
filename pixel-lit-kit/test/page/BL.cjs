// BL: blessings (build 42). Three powers that answer harms, seen on a phone (390x844, 2 pixels to the point, touch), on
// the world of the work at midday (test/scenes/fixtures/s1_w912@12.6), frames drawn by hand a tenth of a second apart
// (?manual=1). Each scene starts from that world bound afresh; the press is made through the belt's own power and a real
// tap on the land, and what follows is lived by the world itself (sim.stepMs), then drawn:
//   belt      nine powers on the belt, each 44 px tall or more, inside the window, nothing scrolling sideways
//   calm      lightning pointed at the main village until a storm gathers and its people are sent in (sim.god, the belt's
//             own call); then Calm pressed over them: its sign at once; the storm breaks up into rain, the cloud drawn
//             breaking apart over the spot; those sent in come out, saying why; the Chronicle says when, and how many
//   calm-card one coming out: their card's line and reason say the storm broke up, and when
//   warn      a pack called toward the main village (sim.god); when it is within 40 m, Omen pressed over the village: its
//             sign, a white heron circling over it; those out of doors look up, the grown keep watch toward the wolves,
//             the children go in; each says what they saw and what it was taken for; the Chronicle gives the distance
//   warn-card one keeping watch: the card says why
//   puzzled   Omen pressed over a village with no harm coming: they look up and say nobody can say what it meant
//   heal      one of the village given the lung fever and lying abed at home (staged: C.onset, how bad it is set high);
//             Heal pressed on their roof: a warm glow over it, they sit up, the case eases (kept with it), whoever is
//             beside them sees it; the Chronicle says whose illness eased, when
//   heal-card their card: the line, the reason (sit up · my lung fever eased at ...), and the body row "eased at ..."
//   nothing   Heal pressed on bare ground: nothing happens, nothing is spent, and the belt says why
// Run: node test/page/BL.cjs   (a few minutes; screenshots test/page/out/BL-*-phone.png, SHOTS=<dir> copies them)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const WORLD = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/scenes/fixtures/s1_w912@12.6.save.gz'))).toString('utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/bl/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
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
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/bl/world')).text();
    window.__T = 5000; window.__fr = (n = 1) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); } };
    // a fresh world, bound; the main village; the belt shown
    window.__fresh = () => { if (sg.UI && sg.UI.closeAll) sg.UI.closeAll(); sg.setRate(0); sg.bind(createSim({ state: text })); sg.layout(true); const S = sg.testDoor.sim.S; sg.setRate(1); window.__fr(3); if (document.querySelector('.belt').hidden) document.querySelector('.rail .powers').click(); window.__fr(1); return S.villages.filter((u) => u.pop > 0).sort((a, c) => c.pop - a.pop)[0]; };
    window.__pts = (name) => sg.stage.scene.children.filter((o) => o.isPoints && o.name === name).length;
    window.__ev = (from, type) => sg.testDoor.sim.S.events.filter((e) => e.id >= from && (!type || e.type === type));
  });
  const shot = async (name) => { const f = path.join(OUT, `BL-${name}-phone.png`); await page.screenshot({ path: f }); shots.push(f); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, path.basename(f))); } };
  const centre = async () => page.evaluate(() => { const f = window.saga.furniture.measure(); return [f.x + f.w / 2, f.y + f.h / 2]; });
  // a press through the belt: the power picked, a real tap in the middle of the picture, which is focused on (x, z)
  const press = async (k, x, z) => {
    await page.evaluate(([k, x, z]) => { window.saga.focusOn(x, z); window.__fr(2); const b = document.querySelector(`.belt [data-power=${k}]`); if (b.getAttribute('aria-pressed') !== 'true') b.click(); window.__fr(1); }, [k, x, z]);      // (a power picked stays picked)
    const [cx, cy] = await centre(); await page.touchscreen.tap(cx, cy);
    return page.evaluate(() => { window.__fr(1); return { why: document.querySelector('.belt .bt-why').textContent, gods: window.saga.testDoor.sim.S.gods, signs: window.__pts('sign') }; });
  };

  // --- the belt: nine powers --------------------------------------------------------------------------------------------
  const B0 = await page.evaluate(() => { const v = window.__fresh(), btns = [...document.querySelectorAll('.belt [data-power]')], r = document.querySelector('.belt').getBoundingClientRect();
    return { n: btns.length, keys: btns.map((b) => b.dataset.power), tall: btns.every((b) => b.getBoundingClientRect().height >= 44), tips: btns.every((b) => b.title.length > 8), l: r.left, r: r.right, W: innerWidth, sw: document.documentElement.scrollWidth }; });
  check('belt: nine powers (the three blessings with the six), each 44 px tall or more with what it does; inside the window, nothing scrolls sideways', B0.n === 9 && ['calm', 'warn', 'heal'].every((k) => B0.keys.includes(k)) && B0.tall && B0.tips && B0.l >= 0 && B0.r <= B0.W && B0.sw <= B0.W, JSON.stringify(B0));

  // --- calm a storm -----------------------------------------------------------------------------------------------------
  const C1 = await page.evaluate(() => {
    const v = window.__fresh(), sg = window.saga, sim = sg.testDoor.sim, S = sim.S;
    for (let k = 0; k < 6; k++) sim.god('lightning', v.x + 12, v.z + 10 + k * 0.3);
    let n = 0; for (; n < 40 && S.weather.kind !== 'storm'; n++) sim.stepMs(300000);
    let staged = false; if (S.weather.kind !== 'storm') { staged = true; S.weather.kind = 'storm'; sim.C.shelter('gather', v.x + 12, v.z + 10, 0, [v.id]); }      // (the season's warmth may not let one gather: then staged)
    sim.stepMs(20 * 60000);
    const sent = S.people.filter((p) => !p.gone && p.shel && p.task && p.task.k === 'shelter' && !p.asleep).length;
    return { id: v.id, name: v.name, x: v.x + 2.5, z: v.z + 4.5, from: S.next, staged, sent, storm: S.weather.kind, mins: n * 5 };
  });
  const P1 = await press('calm', C1.x, C1.z);
  const C2 = await page.evaluate((C1) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S;
    let n = 0; for (; n < 40 && !window.__ev(C1.from, 'calm').length; n++) sim.stepMs(30000);
    const e = window.__ev(C1.from, 'calm')[0]; window.__fr(12);
    const out = S.people.filter((p) => !p.gone && p.task && p.task.k === 'calmed'), p = out.find((q) => !q.in) || out[0];
    return { e: e && e.text, id: e && e.id, weather: S.weather.kind, cloud: window.__pts('calm'), out: out.length, says: out.slice(0, 3).map((q) => q.say), who: p && p.id, why: document.querySelector('.belt .bt-why').textContent };
  }, C1);
  await shot('calm');
  check('calm: its sign at once where it was pressed', P1.signs >= 1, `sign points ${P1.signs}`);
  check(`calm: the storm over ${C1.name} breaks up into rain, the cloud drawn breaking apart, and the Chronicle says when, calmed by your hand (storm ${C1.staged ? 'staged' : `gathered from the bolts in ${C1.mins} min`})`, C2.weather === 'rain' && C2.cloud >= 1 && /^The storm over .+ broke up at \d\d:\d\d, calmed by your hand, and only a light rain was left\.( \S+ came out from under their roofs\.)?$/.test(C2.e || ''), JSON.stringify({ e: C2.e, weather: C2.weather, cloud: C2.cloud }));
  check('calm: those sent in come out, each saying the storm broke up and when', C1.sent >= 1 && C2.out >= 1 && C2.says.every((s) => /^The storm broke up at \d\d:\d\d\. Coming out\.$/.test(s || '')), JSON.stringify({ sent: C1.sent, out: C2.out, says: C2.says }));
  const C3 = await page.evaluate((who) => { const sg = window.saga, sim = sg.testDoor.sim; if (!who) return { none: true }; const p = sim.S.people.find((q) => q.id === who), a = sim.pos(p, [0, 0, -1]); sg.focusOn(a[0], a[1]); sg.select(p.id, false); sg.furniture.open(`p${p.id}`, { fresh: true }); sg.layout(true); window.__fr(20);
    const row = [...document.querySelectorAll('li, p, tr, div')].filter((el) => /storm broke up/.test(el.textContent) && el.children.length < 6).pop(); if (row) { row.scrollIntoView({ block: 'center' }); window.__fr(4); }
    return { card: JSON.stringify(sg.testDoor.ask({ q: 'card', ref: `p${p.id}` })).slice(0, 5000), name: p.name }; }, C2.who);
  await shot('calm-card');
  check('calm-card: the one coming out says why on their card: come out · the storm broke up at ..', !C3.none && /come out/.test(C3.card) && /the storm broke up at \d\d:\d\d/.test(C3.card), `${C3.name}: ${(C3.card || '').match(/[^"]*storm broke up[^"]*/g)?.slice(0, 3).join(' | ')}`);

  // --- warn a village: wolves near ------------------------------------------------------------------------------------
  const W1 = await page.evaluate(() => {
    const v = window.__fresh(), sg = window.saga, sim = sg.testDoor.sim, S = sim.S;
    sim.god('wolves', v.x + 14, v.z + 10);
    let n = 0; for (; n < 60 && !(sim.C.harmAt(v)?.k === 'wolves'); n++) sim.stepMs(60000);
    return { id: v.id, name: v.name, x: v.x + 0.5, z: v.z + 2.5, from: S.next, harm: sim.C.harmAt(v), n, out: S.people.filter((p) => p.village === v.id && !p.gone && !p.in && !p.asleep).length };
  });
  await press('warn', W1.x, W1.z);
  const W2 = await page.evaluate((W1) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, e = window.__ev(W1.from, 'warned')[0];
    sim.stepMs(300); window.__fr(6);
    const ps = S.people.filter((p) => !p.gone && p.village === W1.id && p.task && (p.task.k === 'warned' || (p.shel && p.shel[2] === 'warn')));
    const watch = ps.filter((p) => /Keeping watch\.$/.test(p.say || '')), inn = ps.filter((p) => /Going in( under the nearest roof)?\.$/.test(p.say || '')), look = ps.filter((p) => p.act === 'lookup');
    return { e: e && e.text, d: e && e.d, heron: window.__pts('heron'), n: ps.length, watch: watch.length, inn: inn.length, look: look.length, says: ps.slice(0, 4).map((p) => p.say), who: (watch[0] || ps[0])?.id };
  }, W1);
  await shot('warn');
  check(`warn: a white heron drawn circling over ${W1.name}; the Chronicle names the harm the world has (wolves ${W1.harm ? W1.harm.n : '?'} m off)`, W2.heron >= 1 && W1.harm && W1.harm.k === 'wolves' && new RegExp(`^A white heron circled three times over ${W1.name} at \\d\\d:\\d\\d, sent by your hand\\. ${W1.name} took it as a warning: wolves were ${W1.harm.n} m from the village\\.$`).test(W2.e || ''), JSON.stringify({ e: W2.e, heron: W2.heron, harm: W1.harm }));
  check('warn: those who saw it look up, then the grown keep watch and the young go in, each saying what they saw', W2.n >= 2 && W2.look >= 1 && W2.watch >= 1 && W2.says.every((s) => /^A white heron circled over .+ at \d\d:\d\d: wolves were near\. (Keeping watch|Going in|Going in under the nearest roof|Nowhere to get in)\.$/.test(s || '')), JSON.stringify(W2));
  const W3 = await page.evaluate((who) => { const sg = window.saga, sim = sg.testDoor.sim; if (!who) return { none: true }; sim.stepMs(20000); const p = sim.S.people.find((q) => q.id === who), a = sim.pos(p, [0, 0, -1]); sg.focusOn(a[0], a[1]); sg.select(p.id, false); sg.furniture.open(`p${p.id}`, { fresh: true }); sg.layout(true); window.__fr(20);
    const row = [...document.querySelectorAll('li, p, tr, div')].filter((el) => /white heron/.test(el.textContent) && el.children.length < 6).pop(); if (row) { row.scrollIntoView({ block: 'center' }); window.__fr(4); }
    return { card: JSON.stringify(sg.testDoor.ask({ q: 'card', ref: `p${p.id}` })).slice(0, 5000), name: p.name, act: p.act }; }, W2.who);
  await shot('warn-card');
  check('warn-card: their card gives the reason: keep watch for the wolves · a white heron circled over .. and wolves were N m from ..', !W3.none && /keep watch for the wolves|go in from the wolves/.test(W3.card) && /a white heron circled over .+ at \d\d:\d\d, and wolves were \d+ m from /.test(W3.card), `${W3.name} (${W3.act}): ${(W3.card || '').match(/[^"]*white heron[^"]*/g)?.slice(0, 3).join(' | ')}`);

  // --- warn a village with no harm coming: puzzled --------------------------------------------------------------------
  const Q1 = await page.evaluate(() => { const sg = window.saga; window.__fresh(); const sim = sg.testDoor.sim, S = sim.S; const v = S.villages.filter((u) => u.pop > 0).find((u) => !sim.C.harmAt(u) && S.people.some((p) => p.village === u.id && !p.gone && !p.in && !p.asleep)); return v ? { id: v.id, name: v.name, x: v.x + 0.5, z: v.z + 2.5, from: S.next } : { none: true }; });
  if (Q1.none) check('puzzled: a village with no harm coming', false, 'every village had a harm coming');
  else {
    await press('warn', Q1.x, Q1.z);
    const Q2 = await page.evaluate((Q1) => { const sim = window.saga.testDoor.sim, S = sim.S, e = window.__ev(Q1.from, 'warned')[0]; sim.stepMs(1500); window.__fr(6); const ps = S.people.filter((p) => !p.gone && p.village === Q1.id && p.task && p.task.k === 'wonder'); return { e: e && e.text, n: ps.length, says: ps.slice(0, 3).map((p) => p.say) }; }, Q1);
    check(`puzzled: with no harm coming to ${Q1.name}, they say nobody can say what it meant, and the Chronicle says no harm was found`, Q2.n >= 1 && Q2.says.every((s) => /^A white heron circled over .+ at \d\d:\d\d\. Nobody can say what it meant\.$/.test(s)) && /could find no harm coming, and wondered what it meant\.$/.test(Q2.e || ''), JSON.stringify(Q2));
  }

  // --- help the sick ----------------------------------------------------------------------------------------------------
  const H1 = await page.evaluate(() => {
    const v = window.__fresh(), sg = window.saga, sim = sg.testDoor.sim, S = sim.S;
    const p = S.people.filter((q) => q.village === v.id && !q.gone && q.age >= 16 && q.home && S.buildings.some((b) => b.id === q.home && b.prog >= 1) && !q.sick).sort((a, b) => a.id - b.id)[0];
    sim.C.onset(p, { k: 'chest', src: ['k', 'chill', 0], how: 'chest' }); p.sick.sev = 0.7; p.sick.pk = Math.max(p.sick.pk, 0.8);
    let n = 0; for (; n < 90 && !(p.asleep && p.in && p.task && p.task.abed); n++) sim.stepMs(60000);
    const b = S.buildings.find((x) => x.id === p.in);
    return { id: p.id, name: p.name, abed: !!(p.asleep && p.in), x: b ? b.x + b.w / 2 : p.x, z: b ? b.z + b.d / 2 : p.z, sev: p.sick.sev, from: S.next, mins: n, say: p.say };
  });
  await press('heal', H1.x, H1.z);
  const H2 = await page.evaluate((H1) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, e = window.__ev(H1.from, 'eased')[0], p = S.people.find((q) => q.id === H1.id);
    window.__fr(6);
    const saw = S.people.filter((c) => c.mind.some((m) => new RegExp(`^Saw ${p.name}'s .+ ease at`).test(m[1]))).map((c) => c.name);
    return { e: e && e.text, glow: window.__pts('heal'), task: p.task && p.task.k, act: p.act, asleep: p.asleep, say: p.say, eased: p.sick && p.sick.eased, sev: p.sick && p.sick.sev, saw };
  }, H1);
  await shot('heal');
  check(`heal: ${H1.name}, lying abed with the lung fever, is eased: a warm glow over the roof, they sit up, the case eases`, H1.abed && H2.glow >= 1 && H2.task === 'eased' && !H2.asleep && H2.eased && H2.eased[3] < H2.eased[2] && /^My lung fever eased at \d\d:\d\d\. Sitting up\.$/.test(H2.say || ''), JSON.stringify({ H1, H2 }));
  check('heal: the Chronicle says whose illness eased, and when, by your hand', new RegExp(`^At \\d\\d:\\d\\d, by your hand, ${H1.name}'s lung fever eased(\\. .+ saw it)?\\.$`).test(H2.e || ''), H2.e);
  const H3 = await page.evaluate((id) => { const sg = window.saga, sim = sg.testDoor.sim, p = sim.S.people.find((q) => q.id === id); sg.select(p.id, false); sg.furniture.open(`p${p.id}`, { fresh: true }); sg.layout(true); window.__fr(20);
    const row = [...document.querySelectorAll('li, p, tr, div')].filter((el) => /eased at/.test(el.textContent) && el.children.length < 6).pop(); if (row) { row.scrollIntoView({ block: 'center' }); window.__fr(4); }
    return { card: JSON.stringify(sg.testDoor.ask({ q: 'card', ref: `p${p.id}` })).slice(0, 6000) }; }, H1.id);
  await shot('heal-card');
  check('heal-card: the card says why they sat up (my lung fever eased at ..) and the case is shown eased', /sit up/.test(H3.card) && /my lung fever eased at \d\d:\d\d/.test(H3.card) && /eased at \d\d:\d\d by a blessing/.test(H3.card), (H3.card.match(/[^"]*eased[^"]*/g) || []).slice(0, 4).join(' | '));
  const H4 = await page.evaluate((H1) => { const sg = window.saga, sim = sg.testDoor.sim, S = sim.S; sim.stepMs(11 * 60000); const a0 = sim.hand().heal.a;      // (past the ten minutes' wait after the last)
 const v = S.villages.filter((u) => u.pop > 0)[0]; return { a0, x: v.x + 30, z: v.z - 30 }; }, H1);
  const P4 = await press('heal', H4.x, H4.z);
  const H5 = await page.evaluate(() => ({ a: window.saga.testDoor.sim.hand().heal.a, how: window.saga.testDoor.sim.hand().heal.how }));
  check('nothing: Heal pressed where nobody is sick does nothing, is not spent, and the belt says why', H5.how === 'none' && Math.abs(H5.a - H4.a0) < 0.01 && /Nothing came of your press at \d\d:\d\d: nobody sick was within reach of where you pressed\. It was not spent\./.test(P4.why), JSON.stringify({ ...H5, a0: H4.a0, why: P4.why }));

  check('phone: no page errors', !errors.length, errors.slice(0, 3).join(' | '));
  console.log(`screenshots: ${shots.map((f) => path.relative(root, f)).join(', ')}`);
  console.log(`(BL: ${((Date.now() - T0) / 1000).toFixed(1)} s)`);
  console.log(failed ? `${failed} failed` : 'all passed');
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
