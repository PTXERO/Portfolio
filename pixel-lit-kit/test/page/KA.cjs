// KA: keeping apart from the sick (build 45), seen on a phone (390x844, 2 pixels to the point, touch), on the world of the
// work at midday (test/scenes/fixtures/s1_w912@12.6), frames drawn by hand a tenth of a second apart (?manual=1).
// A cough is brought in as the storyteller brings one (C.sickForce: a stranger who comes over the hills coughing), and
// given to a grown villager the way any cough passes, by a dose on record (C.expose); the world then lives until it shows
// and others have come to know of it by seeing it. Three of them are then sent to sit by the fire (the plans the sim's own
// choice makes, the place chosen by the sim: C.seat):
//   aside     one who knows sits first; the sick one then sits down close by them; they get up and move away, saying why
//             ("Moving away from X: she has been coughing since ..."), and the card's reason for it says the same
//   apart     settled again, 3 m or more from the sick one, they say so ("Sitting apart from X: ..."), and so does a third
//             who comes to the fire after, choosing a place apart: the ring at the fire has a gap round the sick one
//   card      the card of one sitting apart: what is going through their mind says why
//   knowing   everyone who knows of it on record came to know it by seeing it or being told (as test/honest.mjs checks)
// Run: node test/page/KA.cjs   (a minute or two; screenshots test/page/out/KA-*-phone.png, SHOTS=<dir> copies them)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const WORLD = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/scenes/fixtures/s1_w912@12.6.save.gz'))).toString('utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/ka/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
let failed = 0; const T0 = Date.now();
const check = (name, pass, detail = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`); if (!pass) failed++; };
const SINCE = '(?:since last night|since this morning|since this afternoon|since this evening|since yesterday|for days)';

(async () => {
  await new Promise((r) => server.listen(0, r));
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^KA-.*\.png$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  const browser = await chromium.launch(GL), shots = [];
  const ctx = await browser.newContext(PHONE), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/saga.html?manual=1&rate=0&look=0`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  const shot = async (name) => { const f = path.join(OUT, `KA-${name}-phone.png`); await page.screenshot({ path: f }); shots.push(f); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, path.basename(f))); } };

  // --- the cough: brought in, given to a grown villager, lived until it shows and others know of it ---------------------
  const K = await page.evaluate(async () => {
    const sg = window.saga; await document.fonts.ready; sg.panel.fold();
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/ka/world')).text();
    window.__T = 5000; window.__fr = (n = 1) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); } };
    sg.setRate(0); sg.bind(createSim({ state: text })); sg.layout(true); sg.setRate(1); window.__fr(3);
    const sim = sg.testDoor.sim, S = sim.S, C = sim.C;
    window.__see = (x, z, id) => { sg.focusOn(x, z); if (id) sg.select(id, false); window.__fr(12); };
    const v = S.villages.filter((u) => u.pop > 0).sort((a, c) => c.pop - a.pop)[0];
    const e = C.sickForce(v, 'cough', { now: true }), st = S.ills[S.ills.length - 1], a = C.living(C.eventById(e).who[0]);
    const q = S.people.filter((p) => !p.gone && p.village === v.id && p.age >= 18 && p.age < 50 && !p.sick && !p.inc && p.id !== v.head).sort((x, y) => x.id - y.id)[0];
    C.expose(q, st, 40, ['p', a.id, 'fire'], 'fire');
    const others = () => (q.sick && q.sick.kn ? q.sick.kn.map((k) => C.living(k[0])).filter((p) => p && !p.gone && p.village === v.id && p.age >= 16 && !C.kinWord(p, q) && !p.sick && !p.inc) : []);
    for (let k = 0; k < 6 * 24 * 6 && !(q.sick && others().length >= 3); k++) sim.stepMs(600000);
    return { v: v.id, name: v.name, q: q.id, qn: q.name, sick: !!q.sick, k: q.sick ? q.sick.k : '', kn: q.sick ? q.sick.kn.length : 0, ok: others().map((p) => p.id), hour: S.t % 24, how: q.sick ? q.sick.kn.map((k) => k[1]) : [] };
  });
  check(`knowing: ${K.qn} of ${K.name} has the cough, and others have come to know it, by seeing it or being told`, K.sick && K.k === 'cough' && K.ok.length >= 3 && K.how.every((h) => h === 'saw' || h === 'told'), JSON.stringify({ kn: K.kn, others: K.ok.length, how: [...new Set(K.how)], hour: K.hour.toFixed(2) }));
  if (!(K.sick && K.ok.length >= 2)) { await browser.close(); server.close(); process.exit(1); }

  // --- aside: R sits first; the sick one sits down beside R; R gets up and moves away --------------------------------------
  const A = await page.evaluate((K) => {
    const sim = window.saga.testDoor.sim, S = sim.S, C = sim.C, v = S.villages.find((u) => u.id === K.v), q = C.living(K.q), r = C.living(K.ok[0]), fx = v.x + 0.5, fz = v.z + 0.5;
    const sit = (p, s, line) => C.plan(p, 'social', [['go', ...s], ['face', fx, fz], ['fx', 'company', 'fire'], ['do', 1800, 'sit']], line);
    // (the sick one is kept from the fire while R takes a place: lying down a while at home, as one sick may)
    C.plan(q, 'idle', [['do', 900, 'idle']], 'Taking it easy.');
    sit(r, C.seat(r, v), v.fuel > 0 ? 'Going to sit by the fire.' : 'Going to sit at the hearth.');
    for (let k = 0; k < 120 && !(r.act === 'sit' && !r.leg); k++) sim.stepMs(5000);
    const r0 = [r.x, r.z];
    sit(q, C.seat(q, v, 1.9, r.x, r.z), v.fuel > 0 ? 'Going to sit by the fire.' : 'Going to sit at the hearth.');
    let moved = null; for (let k = 0; k < 600 && !moved; k++) { sim.stepMs(1000); const m = r.mind.find((x) => /^Moving away from /.test(x[1])); if (m) moved = m[1]; }
    let walked = false; for (let k = 0; k < 20 && moved && !walked; k++) { sim.stepMs(500); walked = !!r.leg; }
    const mid = sim.pos(r, [0, 0, -1]), qa = sim.pos(q, [0, 0, -1]);
    window.__see((mid[0] + qa[0]) / 2, (mid[1] + qa[1]) / 2, r.id);
    return { rn: r.name, moved, say: r.say, why: r.why && r.why[0], walking: walked, gap0: Math.hypot(r0[0] - q.x, r0[1] - q.z), q: [q.x, q.z, q.act] };
  }, K);
  await shot('aside');
  check(`aside: ${A.rn}, sitting at the fire, gets up as ${K.qn} sits down close by and moves away, saying why`, !!A.moved && new RegExp(`^Moving away from ${K.qn}: (?:she|he) has been coughing ${SINCE}\\.$`).test(A.moved) && A.walking, JSON.stringify(A));
  check('aside: the reason kept for the card (shown in the past tense) says the same', A.why && A.why[0] === `sit apart from ${K.qn}` && new RegExp(`^(?:she|he) has been coughing ${SINCE}$`).test(A.why[2]), JSON.stringify(A.why));

  // --- apart: R settled again, and P coming to the fire after, each 3 m or more from the sick one ------------------------
  const B = await page.evaluate((K) => {
    const sg = window.saga, sim = sg.testDoor.sim, S = sim.S, C = sim.C, v = S.villages.find((u) => u.id === K.v), q = C.living(K.q), r = C.living(K.ok[0]), p = C.living(K.ok[1]), fx = v.x + 0.5, fz = v.z + 0.5;
    for (let k = 0; k < 300 && !(r.act === 'sit' && !r.leg); k++) sim.stepMs(1000);
    C.plan(p, 'social', [['go', ...C.seat(p, v, 1.9, q.x, q.z)], ['face', fx, fz], ['fx', 'company', 'fire'], ['do', 1800, 'sit']], v.fuel > 0 ? 'Going to sit by the fire.' : 'Going to sit at the hearth.');
    for (let k = 0; k < 600 && !(p.act === 'sit' && !p.leg); k++) sim.stepMs(1000);
    sim.stepMs(2000);
    // (the line about this sick one: with another sick at the fire too, each is kept apart from and said, one line each)
    const lineOf = (x) => (x.mind.slice().reverse().find((m) => m[1].startsWith(`Sitting apart from ${q.name}: `)) || [0, ''])[1];
    const lastApart = (x) => (x.mind.slice().reverse().find((m) => /^Sitting apart from /.test(m[1])) || [0, ''])[1];      // (the newest such line, as the card shows it)
    const ring = S.people.filter((x) => !x.gone && C.seatedHere(x, v, fx, fz)).map((x) => [x.name, +Math.hypot(x.x - q.x, x.z - q.z).toFixed(2)]);
    window.__see(fx, fz, p.id); sg.UI.sheet('full'); sg.layout(true); window.__fr(6);
    const card = JSON.stringify(sg.testDoor.ask({ q: 'card', ref: `p${p.id}` }));
    // (what is going through their mind, opened as a tap on it opens it, the newest first)
    const det = document.querySelector('details.sec[data-key="mind"]'); if (det) { det.open = true; det.scrollIntoView({ block: 'start' }); } window.__fr(6);
    const opened = !!det && det.open && (det.querySelector('ol') || det).textContent.includes(lastApart(p));
    return { rn: r.name, pn: p.name, r: lineOf(r), p: lineOf(p), dr: Math.hypot(r.x - q.x, r.z - q.z), dp: Math.hypot(p.x - q.x, p.z - q.z), ring, card: card.includes(lastApart(p).replace(/"/g, '\\"')) && !!lastApart(p), text: opened };
  }, K);
  check(`apart: ${B.rn}, settled again, sits ${B.dr.toFixed(1)} m from ${K.qn} and says why`, B.dr >= 3 && new RegExp(`^Sitting apart from ${K.qn}: (?:she|he) has been coughing ${SINCE}\\.$`).test(B.r), B.r);
  check(`apart: ${B.pn}, coming to the fire after, chooses a place ${B.dp.toFixed(1)} m from ${K.qn} and says why`, B.dp >= 3 && new RegExp(`^Sitting apart from ${K.qn}: (?:she|he) has been coughing ${SINCE}\\.$`).test(B.p), B.p);
  await shot('card');
  check(`card: ${B.pn}'s card, open on the phone, says why (what is going through their mind, opened)`, B.card && B.text, JSON.stringify({ card: B.card, text: B.text }));
  // (the picture of the ring itself, the card down)
  await page.evaluate((K) => { const sg = window.saga, sim = sg.testDoor.sim, v = sim.S.villages.find((u) => u.id === K.v); sg.UI.closeAll(); sg.layout(true); window.__see(v.x + 0.5, v.z + 0.5); }, K);
  await shot('apart');
  check('apart: those sitting round the fire leave a gap round the sick one: nobody but their own within 3 m', B.ring.filter(([n, d]) => n !== K.qn && d < 3).length === 0 || B.ring.filter(([n, d]) => n !== K.qn && d < 3).every(([n]) => n !== B.rn && n !== B.pn), JSON.stringify(B.ring));

  check('phone: no page errors', !errors.length, errors.slice(0, 3).join(' | '));
  console.log(`screenshots: ${shots.map((f) => path.relative(root, f)).join(', ')}`);
  console.log(`(KA: ${((Date.now() - T0) / 1000).toFixed(1)} s)`);
  console.log(failed ? `${failed} failed` : 'all passed');
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
