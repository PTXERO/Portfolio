// W2: the second common work on the page (build 69), seen on a phone (390x844, 2 pixels to the point, touch). A world of
// the second land (seed 7) is lived in node until its Hamlet, near full, puts a second work to itself at the fire (about
// two and a half years in), and then to five moments, each bound in My valley and held still:
//   debate   the work put at the fire at dusk: "Happening now" says who is putting what
//   ropes    a team on the ropes (the haul or the heave): four or more of them at it at once, each one's own act the
//            pull, and the event kept names them
//   raising  the work under way: the card says "Raising the <work> · k of n", the page lists the ten steps with the one
//            under way marked, and "Why this work?" gives every voice at the fire, word for word as kept
//   raised   the work dedicated: the settlement a Village, "Village · <people> of 48" on its card, its room line the
//            work's own, the work by its name with who was on the ropes and who gave, the work's glyph on the card,
//            on the map and in the map's legend
//   roof     an evening of rain (the weather held wet from five o'clock, the one thing here that is not lived): people
//            sit under the roof, and each one's page says so with the reason
// No page errors; nothing scrolls sideways at 390 px. Run: node test/page/W2.cjs   (about four minutes; screenshots
// test/page/out/W2-*-phone.png, SHOTS=<dir> copies them)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const WORLDS = {};
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]), m = /^\/wk\/(\w+)$/.exec(url);
  if (m && WORLDS[m[1]]) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLDS[m[1]]); }
  fs.readFile(path.join(root, url), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
let failed = 0; const T0 = Date.now();
const check = (name, pass, detail = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`); if (!pass) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SECOND = { hall: 'a hall', loft: 'a net loft', barn: 'a shearing barn' };

(async () => {
  const { createSim } = await import(pathToFileURL(path.join(root, 'demo/saga/sim.js')).href);
  const w = createSim({ seed: +(process.env.W2_SEED || 7), gen: 2 }); w.listen(false); const S = w.S, C = w.C, MIN = 60000;
  // lived a day at a time until a Hamlet is within four of its room, then ten minutes at a time
  for (let d = 0; d < 1500 && !S.villages.some((v) => (v.lv || 0) === 1 && C.members(v).length >= C.room(v) - 4); d++) w.step(86400);
  const at = { debate: null, ropes: null, raising: null, raised: null }, d0 = Math.floor(S.t / 24);
  const onRopes = (b) => S.people.filter((q) => !q.gone && !q.leg && q.task && q.task.k === 'build' && q.task.j === b.id && q.task.steps[q.task.i] && q.task.steps[q.task.i][0] === 'do' && (q.task.steps[q.task.i][2] === 'haul' || q.task.steps[q.task.i][2] === 'heave'));
  for (let i = 0; i < 400 * 24 * 6 && !at.raised; i++) {
    w.stepMs((at.debate && !at.ropes ? 1 : 10) * MIN);
    const v = S.villages.find((u) => u.telling && SECOND[u.telling.debate] && u.telling.until > S.t && u.telling.voices.length >= 4);
    // (a debate that was set aside comes again: the moment kept is the last one put before the work was begun)
    if (v && !at.ropes && (!at.debate || at.debate.until !== v.telling.until)) { at.debate = { v: v.id, by: v.telling.by, k: v.telling.debate, until: v.telling.until }; WORLDS.debate = w.save(); }
    for (const u of S.villages) {
      const b = C.workOf(u); if (!b || !SECOND[b.kind]) continue;
      const team = onRopes(b);
      if (!at.ropes && team.length >= 4) { at.ropes = { v: u.id, b: b.id, n: team.length, act: team[0].task.steps[team[0].task.i][2], step: b.step }; WORLDS.ropes = w.save(); }
      if (!at.raising && b.step >= 5) { at.raising = { v: u.id }; WORLDS.raising = w.save(); }
    }
    const c = at.raising && S.villages.find((u) => C.raised2Of(u));
    if (c) { w.stepMs(20 * 60 * MIN); at.raised = { v: c.id, day: Math.floor(S.t / 24) }; WORLDS.raised = w.save(); }
  }
  check('a Hamlet near its room puts a second work at the fire, hauls and heaves on ropes, raises it and dedicates it', !!(at.debate && at.ropes && at.raising && at.raised), `${JSON.stringify(at)} (fine steps from day ${d0})`);
  if (!at.raised) { console.log('1 failed'); process.exit(1); }
  // an evening of rain: the weather held wet from five o'clock until somebody has sat down under the roof
  let roof = null;
  { while ((S.t % 24) < 16.9 || (S.t % 24) > 17.1) w.stepMs(2 * MIN);
    const v = S.villages.find((u) => u.id === at.raised.v), b = C.raised2Of(v), wet = () => { S.weather.kind = 'rain'; };
    for (let i = 0; i < 6 * 60 && !roof; i++) { wet(); w.stepMs(MIN); wet(); const inn = S.people.filter((p) => !p.gone && p.in === b.id && p.task && /in the /.test(p.say || '')); if (inn.length >= 3) { roof = { v: v.id, b: b.id, n: inn.length, p: inn[0].id }; WORLDS.roof = w.save(); } } }
  check('an evening of rain: people go in under the roof and sit', !!roof, JSON.stringify(roof));

  await new Promise((r) => server.listen(0, r));
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^W2-.*\.png$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  const browser = await chromium.launch(GL), ctx = await browser.newContext(PHONE), page = await ctx.newPage(), errors = [];
  await ctx.addInitScript(() => { try { localStorage.setItem('emberwick-valley-intro', 'true'); } catch { /* no storage */ } });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = async (name) => { const f = path.join(OUT, `W2-${name}-phone.png`); await page.screenshot({ path: f }); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, `W2-${name}-phone.png`)); } };
  const side = () => page.evaluate(() => { const d = document.documentElement, bad = []; if (d.scrollWidth > innerWidth) bad.push(`page ${d.scrollWidth}`); for (const s of ['#panel', '#sh-body']) { const e = document.querySelector(s); if (e && e.offsetParent && e.scrollWidth > e.clientWidth + 1) bad.push(`${s} ${e.scrollWidth}`); } return bad; });
  await page.goto(`http://localhost:${server.address().port}/valley.html?seed=7&look=6&rate=0`);
  await page.waitForFunction(() => window.valley && window.valley.W && window.valley.moments && !document.body.classList.contains('loading'), null, { timeout: 180000, polling: 100 });
  const bind = (name) => page.evaluate(async (name) => {
    const A = window.valley, b = new URL(document.querySelector('link[rel=stylesheet]').href).search;
    const { createSim } = await import(`./demo/saga/sim.js${b}`), sim = createSim({ state: await (await fetch(`/wk/${name}`)).text() });
    A.W.setRate(0); A.W.bind(sim); await document.fonts.ready; window.__wk = sim; return true;
  }, name);
  const fly = async (x, z) => { await page.click('#tabs [data-v="valley"]'); await sleep(400); await page.evaluate(({ x, z }) => window.valley.W.flyTo(x, z), { x, z }); await sleep(2500); };
  const nowLine = () => page.evaluate(() => { const e = document.querySelector('#now'); return e && e.offsetParent ? e.innerText.replace(/\s+/g, ' ') : ''; });

  // --- the debate
  await bind('debate'); await sleep(1500);
  const dv = await page.evaluate(({ v }) => { const sim = window.__wk, u = sim.S.villages.find((x) => x.id === v), tg = u.telling; return { x: u.x + 0.5, z: u.z + 0.5, name: u.name, by: sim.person(tg.by).name, k: tg.debate, st: sim.standing(u).word }; }, at.debate);
  await fly(dv.x, dv.z);
  let now = await nowLine();
  check('debate: a Hamlet\'s second work is put at the fire, and "Happening now" says who is putting what', dv.st === 'Hamlet' && now.includes(`${dv.by} is putting ${SECOND[dv.k]} to ${dv.name} at the fire`) && /Why\?/.test(now), now.slice(0, 200));
  await shot('debate');

  // --- on the ropes
  await bind('ropes'); await sleep(1500);
  const rp = await page.evaluate(({ v, b }) => {
    const sim = window.__wk, S = sim.S, bd = S.buildings.find((x) => x.id === b), on = S.people.filter((q) => !q.gone && !q.leg && q.task && q.task.k === 'build' && q.task.j === b && q.task.steps[q.task.i] && q.task.steps[q.task.i][0] === 'do' && /^(haul|heave)$/.test(q.task.steps[q.task.i][2]));
    return { x: bd.x + bd.w / 2, z: bd.z + bd.d / 2 + 2, n: on.length, front: on.every((q) => q.z > bd.z + bd.d), says: on.map((q) => q.say).slice(0, 2) };
  }, at.ropes);
  await fly(rp.x, rp.z);
  check(`ropes: four or more are on the ropes together at the ${at.ropes.act}, out in front of the work`, rp.n >= 4 && rp.front, `${rp.n} at it; ${rp.says.join(' | ')}`);
  await shot('ropes');

  // --- the raising: the card and the page
  await bind('raising'); await sleep(1200);
  const rv = await page.evaluate(({ v }) => { const sim = window.__wk, u = sim.S.villages.find((x) => x.id === v); return { id: v, name: u.name, w: sim.works(u) }; }, at.raising);
  await page.click('#tabs [data-v="people"]'); await sleep(600);
  const card = await page.evaluate((id) => { const c = document.querySelector(`#panel .vcard[data-id="${id}"] .raising`); return c ? c.textContent : ''; }, rv.id);
  const R = rv.w.raising;
  check('raising: the card says "Raising the <work> · k of 10"', R.n === 10 && card === `Raising the ${R.word} · ${R.step} of ${R.n}`, card);
  await page.click(`#panel .vcard[data-id="${rv.id}"]`); await sleep(700);
  const pg = await page.evaluate(() => { const s = [...document.querySelectorAll('#panel section.sect')].find((x) => /^Raising the /.test((x.querySelector('h2') || {}).textContent || '')); if (!s) return null; s.querySelectorAll('details').forEach((d) => { d.open = true; }); s.style.scrollMarginTop = '84px'; s.scrollIntoView({ block: 'start' }); return { h2: s.querySelector('h2').textContent, steps: [...s.querySelectorAll('.steps li')].map((l) => [l.textContent, l.className]), voices: [...s.querySelectorAll('.voice')].map((x) => x.innerText.replace(/\s+/g, ' ')) }; });
  check('raising: its page lists the ten steps, those done struck through and the one under way marked', !!pg && pg.h2 === `Raising the ${R.word}` && pg.steps.length === 10 && pg.steps.every(([, c], i) => (i < R.step ? c === 'done' : i === R.step ? c === 'here' : c === '')), pg ? JSON.stringify(pg.steps.map((s) => s[1])) : 'no section');
  const deb = await page.evaluate(({ v }) => { const sim = window.__wk, u = sim.S.villages.find((x) => x.id === v), b = sim.C.workOf(u), e = sim.S.events.find((x) => x.id === b.common.deb); return e.d.voices.filter((c) => c[1] !== 'n').map((c) => sim.voiceWords(c, u.name, e.d.work, e.d.other)); }, at.raising);
  check('raising: "Why this work?" gives every voice at the fire, word for word', !!pg && deb.length > 0 && deb.every((t) => pg.voices.some((x) => x.includes(`“${t}”`))), `${deb.length} voices; ${pg ? pg.voices.slice(0, 2).join(' | ') : ''}`);
  await sleep(300); await shot('raising');
  let sw = await side(); check('raising: nothing scrolls sideways at 390 px', !sw.length, sw.join(', '));

  // --- raised: a Village
  await bind('raised'); await sleep(1200);
  const cv = await page.evaluate(({ v }) => { const sim = window.__wk, u = sim.S.villages.find((x) => x.id === v); return { id: v, name: u.name, st: sim.standing(u), pop: sim.S.people.filter((p) => !p.gone && p.village === v).length, x: u.x, z: u.z }; }, at.raised);
  const D = cv.st.works.raised2;
  await page.click('#tabs [data-v="people"]'); await sleep(500);
  const vc = await page.evaluate((id) => { const c = document.querySelector(`#panel .vcard[data-id="${id}"]`); return { lv: (c.querySelector('.lv span') || {}).textContent || '', k: (c.querySelector('.lv svg[data-k]') || { dataset: {} }).dataset.k || '' }; }, cv.id);
  check('raised: the card says "Village · <people> of 48" and carries the work\'s own glyph', vc.lv === `Village · ${cv.pop} of 48` && vc.lv === cv.st.card && vc.k === D.k, `${vc.lv} [${vc.k}]`);
  await page.click(`#panel .vcard[data-id="${cv.id}"]`); await sleep(700);
  const cp = await page.evaluate((name) => { const w = document.querySelector('#vv-what'), k = [...document.querySelectorAll('#panel section.sect')].find((x) => (x.querySelector('h2') || {}).textContent === name); if (k) k.querySelectorAll('details').forEach((d) => { d.open = true; }); return { kicker: document.querySelector('#panel .vhead .kicker').textContent.trim(), what: w ? w.innerText.replace(/\s+/g, ' ') : '', work: k ? k.innerText.replace(/\s+/g, ' ') : '' }; }, D.name);
  check('raised: the settlement is a Village, and its room line is its own work\'s, word for word', cp.kicker === 'Village' && cv.st.word === 'Village' && cp.what.includes(cv.st.roomLine) && cv.st.roomLine.startsWith(`Room for 48: ${D.roomLine}.`), cv.st.roomLine);
  check('raised: the work by its name, with its room line, who was on the ropes, who gave and why this work', !!cp.work && cp.work.toLowerCase().includes(D.roomLine.toLowerCase()) && /Who was on the ropes/.test(cp.work) && /Who gave/.test(cp.work) && /Why this work\?/.test(cp.work), cp.work.slice(0, 200));
  await page.evaluate(() => { const e = document.querySelector('#vv-what'); e.style.scrollMarginTop = '84px'; e.scrollIntoView({ block: 'start' }); }); await sleep(300);
  await shot('raised');
  sw = await side(); check('raised: nothing scrolls sideways at 390 px', !sw.length, sw.join(', '));
  await page.click('#tabs [data-v="valley"]'); await sleep(500); await page.click('#mapbtn'); await sleep(900);
  const mp = await page.evaluate((name) => { const m = [...document.querySelectorAll('#mapmarks .mk.v')].find((b) => (b.getAttribute('aria-label') || '').startsWith(`${name},`)); return { k: m ? (m.querySelector('svg[data-k]') || { dataset: {} }).dataset.k || '' : '', aria: m ? m.getAttribute('aria-label') : '', legend: (document.querySelector('.maplegend') || {}).innerText || '' }; }, cv.name);
  const LEG = { hall: 'A hall', loft: 'A net loft', barn: 'A shearing barn' }[D.k];
  check('map: the Village carries its work\'s glyph, says "a village" to a screen reader, and the legend names the work', mp.k === D.k && mp.aria.includes('a village') && mp.legend.includes(LEG), `${mp.k}; ${mp.aria.slice(0, 80)}; ${mp.legend.replace(/\s+/g, ' ').slice(0, 120)}`);
  await shot('map');
  await page.keyboard.press('Escape'); await sleep(300); await page.evaluate(() => { const b = document.querySelector('#sheet [data-act="close"], #sh-close'); if (b) b.click(); }); await sleep(300);

  // --- under the roof in the rain
  if (roof) {
    await bind('roof'); await sleep(1500);
    const rf = await page.evaluate(({ b }) => { const sim = window.__wk, S = sim.S, bd = S.buildings.find((x) => x.id === b), inn = S.people.filter((p) => !p.gone && p.in === b); return { x: bd.x + bd.w / 2, z: bd.z + bd.d / 2 + 1, n: inn.length, wx: S.weather.kind, says: inn.map((p) => p.say).filter(Boolean).slice(0, 3), who: inn.filter((p) => /in the /.test(p.say || '')).map((p) => p.id) }; }, roof);
    await fly(rf.x, rf.z); await shot('roof');
    await page.click('#tabs [data-v="people"]'); await sleep(500);
    await page.evaluate((id) => { const b = document.createElement('button'); b.dataset.act = 'person'; b.dataset.id = id; b.id = 'w2-open'; document.querySelector('#panel .view').appendChild(b); b.click(); }, rf.who[0]); await sleep(800);
    const pl = await page.evaluate(() => { const d = document.querySelector('#panel .doing'); if (d) d.querySelectorAll('details').forEach((x) => { x.open = true; }); return d ? { kick: d.querySelector('.kicker').innerText.replace(/\s+/g, ' '), line: d.querySelector('.line').innerText, all: d.innerText.replace(/\s+/g, ' ') } : null; });
    check('roof: in the rain people are under the roof', rf.wx === 'rain' && rf.n >= 3, `${rf.n} under it; ${rf.says.join(' | ')}`);
    check('roof: the page of one of them says where they are, indoors, and the reason is the rain', !!pl && /in the (hall|net loft|shearing barn)/.test(pl.line) && /indoors/i.test(pl.kick) && /rain/.test(pl.all), pl ? pl.all.slice(0, 220) : 'no page');
    await shot('roof-page');
  }

  check('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(`(W2: ${((Date.now() - T0) / 1000).toFixed(1)} s)`); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
