// LV: leaving has a reason (build 43), seen on a phone (390x844, 2 pixels to the point, touch), on the world of the work
// at midday (test/scenes/fixtures/s1_w912@12.6: Emberwick has grown past thirty, and the harvest is in), frames drawn by
// hand a tenth of a second apart (?manual=1). The trip is set going as the village's own round would set it (a trip
// 'due' in S.trips, to the first free ground, the boldest grown one to walk out); everything after it is lived by the
// world itself (sim.stepMs), then drawn:
//   scout     the scout out on the ground, looking it over (the 'survey' pose: a hand shading the eyes), well away from
//             the village; their card's line says where they went and why, and the Chronicle has the reason
//   back      walking back home, having seen it: their line says they are going back to tell of it
//   telling   that evening at the fire: the scout tells of the ground, the village sitting round listening, each
//             listener's line naming the scout and the ground
//   leaving   a morning or two later the party sets off with what they can carry, each saying where they are going and
//             their own reason
//   journey   the leaving's line, its card open on who went and why, and who stayed and why
//   chronicle the founding in the Chronicle: the first fire, and the walk out to see the ground and the telling it came of
// Run: node test/page/LV.cjs   (a few minutes; screenshots test/page/out/LV-*-phone.png, SHOTS=<dir> copies them)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const WORLD = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/scenes/fixtures/s1_w912@12.6.save.gz'))).toString('utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/lv/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
let failed = 0; const T0 = Date.now();
const check = (name, pass, detail = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`); if (!pass) failed++; };

(async () => {
  await new Promise((r) => server.listen(0, r));
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^LV-.*\.png$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  const browser = await chromium.launch(GL), shots = [];
  const ctx = await browser.newContext(PHONE), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/saga.html?manual=1&rate=0&look=0`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  const shot = async (name) => { const f = path.join(OUT, `LV-${name}-phone.png`); await page.screenshot({ path: f }); shots.push(f); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, path.basename(f))); } };

  // the world bound; the trip set going as found() sets one (the first free ground within 75 m, reachable; the boldest grown
  // one not the head, nor the head's husband or wife, to walk out)
  const T = await page.evaluate(async () => {
    const sg = window.saga; await document.fonts.ready; sg.panel.fold();
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/lv/world')).text();
    window.__T = 5000; window.__fr = (n = 1) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); } };
    sg.setRate(0); sg.bind(createSim({ state: text })); sg.layout(true); sg.setRate(1); window.__fr(3);
    const sim = sg.testDoor.sim, S = sim.S, C = sim.C, N = S.N;
    window.__ev = (from, type) => S.events.filter((e) => e.id >= from && (!type || e.type === type));
    window.__trip = () => (S.trips || []).find((t) => t.id === window.__tid);
    window.__see = (p, sel = true) => { const a = sim.pos(p, [0, 0, -1]); sg.focusOn(a[0], a[1]); if (sel) sg.select(p.id, false); window.__fr(10); };
    const v = S.villages.filter((u) => u.pop > 0).sort((a, c) => c.pop - a.pop)[0], d = (a, b, x, z) => Math.hypot(a - x, b - z);
    const site = S.sites.find((s) => S.villages.every((u) => u.pop === 0 || d(u.x, u.z, s.x, s.z) > 30) && d(s.x, s.z, v.x, v.z) < 75 && S.land.occ[s.z * N + s.x] === 0 && C.T.path(v.sx, v.sz, s.x + 0.5, s.z + 0.5).length > 2);
    if (!site) return { none: 'no free ground' };
    const by = S.people.filter((p) => !p.gone && p.village === v.id && p.age >= 16 && p.age < 42 && p.id !== v.head && p.spouse !== v.head && !p.sick && !p.asleep).sort((a, c) => (c.g.nerve + c.g.zest) - (a.g.nerve + a.g.zest))[0];
    if (!by) return { none: 'nobody to walk out' };
    const pl = C.placeAt(site.x + 0.5, site.z + 0.5, 6), where = pl ? `at ${pl.name}` : `${C.compass(site.x - v.x, site.z - v.z)} of ${v.name}`;
    const t = { id: S.next++, v: v.id, by: by.id, x: site.x, z: site.z, where, why: null, brief: '', st: 'due', t: S.t, t0: 0, back: 0, saw: null, said: '', ev: 0, told: 0, heard: [], go: 0, u: 0, end: 0, over: v.cond.crowd || 0 };
    (S.trips || (S.trips = [])).push(t); v.trip = t.id; window.__tid = t.id;
    return { v: v.id, name: v.name, pop: S.people.filter((p) => !p.gone && p.village === v.id).length, by: by.id, who: by.name, where, x: site.x, z: site.z, from: S.next, hour: S.t % 24 };
  });
  if (T.none) { check('a trip to set going', false, T.none); await browser.close(); server.close(); process.exit(1); }
  console.log(`(${T.name}, ${T.pop} people at ${T.hour.toFixed(2)} h: ${T.who} to walk out to the ground ${T.where})`);

  // --- scout: out on the ground, looking it over ----------------------------------------------------------------------------
  const A = await page.evaluate((T) => {
    const sim = window.saga.testDoor.sim, S = sim.S, p = S.people.find((q) => q.id === T.by);
    for (let k = 0; k < 6 * 60 && window.__trip().st === 'due'; k++) sim.stepMs(60000);
    const t = window.__trip(), e = window.__ev(T.from, 'scout')[0]; const say0 = p.say;
    for (let k = 0; k < 3 * 360 && !(p.act === 'survey' && !p.leg) && t.st === 'out'; k++) sim.stepMs(10000);
    sim.stepMs(20000); window.__see(p);
    const a = sim.pos(p, [0, 0, -1]), v = S.villages.find((u) => u.id === T.v);
    return { st: t.st, e: e && e.text, say0, act: p.act, task: p.task && p.task.k, say: p.say, why: JSON.stringify(p.why), far: Math.hypot(a[0] - v.x - 0.5, a[1] - v.z - 0.5), on: Math.hypot(a[0] - t.x - 0.5, a[1] - t.z - 0.5), card: JSON.stringify(window.saga.testDoor.ask({ q: 'card', ref: `p${p.id}` })).slice(0, 3000) };
  }, T);
  await shot('scout');
  check(`scout: ${T.who} walks out from ${T.name} for a reason on record, and the Chronicle says so`, A.st === 'out' && new RegExp(`^${T.who}(?: \\S+)? walked out from ${T.name} to look at the ground ${T.where}: .+\\.$`).test(A.e || ''), JSON.stringify({ st: A.st, e: A.e }));
  check('scout: out on the ground, well away from the village, looking it over (the survey pose)', A.act === 'survey' && A.task === 'scout' && A.far > 15 && A.on < 6, JSON.stringify({ act: A.act, task: A.task, far: A.far.toFixed(1), on: A.on.toFixed(1) }));
  check('scout: setting out, their line says where they are going and why', /^Walking out to look at the ground .+: .+\.$/.test(A.say0 || ''), A.say0);
  check('scout: their line says where they are, and their card why they went', /^Out on the ground .+, looking it over\.$/.test(A.say || '') && /go and look at new ground/.test(A.why) && A.card.includes('look at new ground'), `${A.say} · ${A.why}`);

  // --- back: walking home, having seen it ---------------------------------------------------------------------------------------
  const B = await page.evaluate((T) => {
    const sim = window.saga.testDoor.sim, S = sim.S, p = S.people.find((q) => q.id === T.by), t = window.__trip();
    for (let k = 0; k < 6 * 360 && !(t.saw && p.leg) && t.st === 'out'; k++) sim.stepMs(10000);
    sim.stepMs(15000); window.__see(p);
    const note = p.mind.map((m) => m[1]).filter((x) => / here\.$/.test(x)).pop();
    return { saw: !!t.saw, said: t.said, leg: !!p.leg, say: p.say, note, act: p.act };
  }, T);
  await shot('back');
  check('back: having seen the ground (soil, water, wood and stone, in words), the scout walks back home to tell of it', B.saw && B.leg && /^Walking back to .+ to tell of the ground .+\.$/.test(B.say || '') && /soil/.test(B.said) && /here\.$/.test(B.note || ''), JSON.stringify(B));

  // --- telling: that evening at the fire --------------------------------------------------------------------------------------
  const C1 = await page.evaluate((T) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, p = S.people.find((q) => q.id === T.by), t = window.__trip(), v = S.villages.find((u) => u.id === T.v);
    const sitting = () => S.people.filter((q) => !q.gone && q.task && q.task.k === 'listen' && q.task.held === p.id && !q.leg && q.task.steps[q.task.i]?.[0] === 'do');
    for (let k = 0; k < 30 * 60 && !(v.telling && v.telling.report === t.id && p.act === 'tell' && sitting().length >= 3); k++) { if (t.st === 'told' || t.st === 'off') break; sim.stepMs(30000); }
    sim.stepMs(20000);
    const L = sitting(); sg.focusOn(v.x + 0.5, v.z + 0.5); sg.select(p.id, false); window.__fr(12);
    return { st: t.st, on: !!(v.telling && v.telling.report === t.id), act: p.act, say: p.say, n: L.length, says: L.slice(0, 4).map((q) => q.say), whys: L.slice(0, 3).map((q) => JSON.stringify(q.why)), hour: (S.t % 24).toFixed(2) };
  }, T);
  await shot('telling');
  check('telling: that evening the scout tells of the ground at the fire, and the village sits round listening', C1.on && C1.act === 'tell' && C1.n >= 3 && /^Telling of the ground .+: .+\.$/.test(C1.say || ''), JSON.stringify({ st: C1.st, on: C1.on, act: C1.act, n: C1.n, say: C1.say, hour: C1.hour }));
  check('telling: each listener\'s line and reason name the scout and the ground', C1.says.length >= 1 && C1.says.every((s) => new RegExp(`^(${T.who} is back from the ground ${T.where}\\. Going to hear what (he|she) saw|Listening to ${T.who} tell of the ground ${T.where})\\.$`).test(s || '')) && C1.whys.every((w) => new RegExp(`${T.who} walked out to look at new ground and (is|was) telling of it`).test(w)), C1.says.join(' | '));

  // --- leaving: the party sets off, each with a reason of their own --------------------------------------------------------------
  const D = await page.evaluate((T) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, t = window.__trip();
    for (let k = 0; k < 4 * 24 && !(t.st === 'told' && S.t >= t.go - 1) && t.st !== 'went' && t.st !== 'off'; k++) sim.stepMs(3600000);      // (to the morning they set off: then a little at a time)
    for (let k = 0; k < 4 * 24 * 60 && !window.__ev(T.from, 'exodus').length && t.st !== 'off'; k++) sim.stepMs(30000);
    const ex = window.__ev(T.from, 'exodus')[0], told = window.__ev(T.from, 'scouted')[0]; if (!ex) return { none: true, st: t.st, told: told && told.text, stayed: window.__ev(T.from, 'stayed').map((e) => e.text) };
    sim.stepMs(12000);
    const party = ex.who.map((id) => S.people.find((q) => q.id === id)).filter(Boolean), go = party.filter((q) => q.age >= 16 && q.task && q.task.k === 'settle');
    const p = go.find((q) => q.leg && q.carry && q.carry[0] === 'goods') || go[0]; if (p) window.__see(p);
    return { e: ex.text, id: ex.id, told: told && told.text, n: party.length, walking: go.filter((q) => q.leg).length, packed: party.filter((q) => q.carry && q.carry[0] === 'goods').length, says: go.slice(0, 5).map((q) => q.say), past: go.slice(0, 5).map((q) => { const m = (q.say || '').match(/: (.+)\.$/); return m ? sim.C.past(m[1]) : ''; }), whys: go.slice(0, 5).map((q) => JSON.stringify(q.why)), go: ex.d.go, stay: ex.d.stay };
  }, T);
  await shot('leaving');
  if (D.none) check('leaving: a party leaves for the ground', false, JSON.stringify(D));
  else {
    check('leaving: the telling was heard, and a morning or two later a party packs what it can carry and sets off for the ground', /told of it at the fire in .+ heard it\.$/.test(D.told || '') && new RegExp(`^.+? and .+ others? packed what they could carry and left ${T.name} for the ground ${T.where}, to found a new settlement there\\.$`).test(D.e) && D.walking >= 2 && D.packed >= 1, JSON.stringify({ told: D.told, e: D.e, n: D.n, walking: D.walking, packed: D.packed }));
    check('leaving: each says where they are going and their own reason, and their card gives the same', D.says.length >= 2 && D.says.every((s, i) => { const m = (s || '').match(/^Leaving .+ for the ground .+: (.+)\.$/); return m && D.whys[i].includes('go and settle') && D.whys[i].includes(D.past[i]); }) && new Set(D.go.filter((g) => !/^my (mother|father) goes$/.test(g[1])).map((g) => g[1])).size >= 2, D.says.join(' | '));

    // --- journey: the leaving's card, who went and who stayed and why ---------------------------------------------------------
    const J = await page.evaluate((id) => { const sg = window.saga; sg.furniture.open(`e${id}`, { fresh: true }); sg.UI.sheet('full'); sg.layout(true); window.__fr(30); const box = [...document.querySelectorAll('details, section, div')].filter((el) => /Who went/.test(el.textContent) && el.children.length < 30).pop(); if (box) { box.scrollIntoView({ block: 'start' }); window.__fr(4); } return { text: document.body.textContent, card: JSON.stringify(sg.testDoor.ask({ q: 'card', ref: `e${id}` })).slice(0, 6000) }; }, D.id);
    await shot('journey');
    const reasons = D.go.map((g) => g[1]).concat(D.stay.map((s) => s[1]));
    check('journey: the leaving\'s card shows who went and who stayed, each with their reason', /Who went, who stayed, and why|Who went, and why/.test(J.text) && D.go.concat(D.stay).every((g) => J.text.includes(g[1].charAt(0).toUpperCase() + g[1].slice(1))) && (!D.stay.length || /Who stayed, and why/.test(J.text)), `${D.go.length} went, ${D.stay.length} stayed: ${reasons.slice(0, 6).join(' | ')}; not on the card: ${D.go.concat(D.stay).filter((g) => !J.text.includes(g[1].charAt(0).toUpperCase() + g[1].slice(1))).map((g) => g[1]).join(' | ')}`);

    // --- chronicle: the founding as a story -----------------------------------------------------------------------------------
    const F = await page.evaluate(async (T) => {
      const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, UI = sg.UI;
      for (let k = 0; k < 48 * 6 && !window.__ev(T.from, 'founding').length; k++) sim.stepMs(600000);
      const fe = window.__ev(T.from, 'founding')[0]; if (!fe) return { none: true };
      UI.closeAll(); for (let i = 0; i < 200 && (UI.state.stack.length || UI.state.book); i++) await new Promise((r) => setTimeout(r, 5));
      UI.openBook('chronicle', 'year'); sg.layout(true); window.__fr(2); sg.furniture.second(); UI.sheet('full'); sg.layout(true); sg.furniture.second(); window.__fr(4);
      const book = sg.testDoor.told.books().find((b) => b.id === 'chronicle'), i = book.rows().findIndex((s) => s.key === `founding:${fe.v}`);
      const li = i >= 0 ? document.querySelector(`.bkbody li.cl.st[data-s="${i}"]`) : null;
      if (li) { const body = document.querySelector('.bkbody'); body.scrollTop += li.getBoundingClientRect().top - body.getBoundingClientRect().top - 4; window.__fr(4); }
      return { e: fe.text, row: li ? li.textContent : '', i };
    }, T);
    await shot('chronicle');
    check('chronicle: the founding is told as a story: the first fire lit, and the walk out to see the ground and the telling it came of', !F.none && new RegExp(`led \\S+ people out of ${T.name} to new ground and lit the first fire of .+ there, .+ ${T.who}(?: \\S+)? walked out to look at that ground( because .+)? and came back to tell of it at the fire`).test(F.row), JSON.stringify({ e: F.e, i: F.i, row: (F.row || '').slice(0, 400) }));
  }

  check('phone: no page errors', !errors.length, errors.slice(0, 3).join(' | '));
  console.log(`screenshots: ${shots.map((f) => path.relative(root, f)).join(', ')}`);
  console.log(`(LV: ${((Date.now() - T0) / 1000).toFixed(1)} s)`);
  console.log(failed ? `${failed} failed` : 'all passed');
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
