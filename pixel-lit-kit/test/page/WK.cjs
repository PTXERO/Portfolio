// WK: the first common work on the page (build 65), seen on a phone (390x844, 2 pixels to the point, touch). A world of
// the second land (seed 11) is lived in node to three moments and bound in My valley, held still at each:
//   debate   a work being put to the settlement at the fire at dusk: "Happening now" says who is putting what, with why;
//            the picture is flown to the fire, the one putting it stood and the rest sat round
//   raising  the work under way: the settlement's card says "Raising the <work> · k of n", its page lists the steps with
//            the one under way marked, and "Why this work?" gives every voice at the fire, word for word as kept
//   culture  the work raised: the settlement a Hamlet, its room line the work's own, the work's name and its Steward's
//            tally, and who gave to it
// No page errors; nothing scrolls sideways at 390 px. Run: node test/page/WK.cjs   (a few minutes; screenshots
// test/page/out/WK-*-phone.png, SHOTS=<dir> copies them)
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

(async () => {
  // the three moments, lived in node: the debate begun (a few voices in), the raising under way, the work dedicated
  const { createSim } = await import(pathToFileURL(path.join(root, 'demo/saga/sim.js')).href);
  const w = createSim({ seed: 11, gen: 2 }); w.listen(false); const S = w.S, MIN = 60000;
  const at = { debate: null, raising: null, culture: null };
  for (let i = 0; i < 400 * 24 * 6 && !at.culture; i++) {
    w.stepMs(10 * MIN);
    const v = S.villages.find((u) => u.telling && u.telling.debate && u.telling.until > S.t && u.telling.voices.length >= 4);
    if (!at.debate && v) { at.debate = { v: v.id, by: v.telling.by, k: v.telling.debate }; WORLDS.debate = w.save(); w.stepMs(8 * 60 * MIN); i += 48; }
    const r = at.debate && !at.raising && S.villages.find((u) => { const b = w.C.workOf(u); return b && b.step >= 2; });
    if (r) { at.raising = { v: r.id }; WORLDS.raising = w.save(); }
    const c = at.raising && S.villages.find((u) => { const b = w.C.raisedOf(u); return b && b.common.ded; });
    if (c) { w.stepMs(20 * 60 * MIN); at.culture = { v: c.id }; WORLDS.culture = w.save(); }
  }
  check('seed 11 of the second land puts a work at the fire, raises it and dedicates it within its first year', !!(at.debate && at.raising && at.culture), JSON.stringify(at));
  if (!at.culture) { server.close(); console.log('1 failed'); process.exit(1); }

  await new Promise((r) => server.listen(0, r));
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^WK-.*\.png$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  const browser = await chromium.launch(GL), ctx = await browser.newContext(PHONE), page = await ctx.newPage(), errors = [];
  await ctx.addInitScript(() => { try { localStorage.setItem('emberwick-valley-intro', 'true'); } catch { /* no storage */ } });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = async (name, full = false) => { const f = path.join(OUT, `WK-${name}-phone.png`); await page.screenshot({ path: f, fullPage: full }); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, `WK-${name}-phone.png`)); } };
  const side = () => page.evaluate(() => { const d = document.documentElement, bad = []; if (d.scrollWidth > innerWidth) bad.push(`page ${d.scrollWidth}`); for (const s of ['#panel', '#sh-body']) { const e = document.querySelector(s); if (e && e.offsetParent && e.scrollWidth > e.clientWidth + 1) bad.push(`${s} ${e.scrollWidth}`); } return bad; });
  await page.goto(`http://localhost:${server.address().port}/valley.html?seed=7&look=6&rate=0`);
  await page.waitForFunction(() => window.valley && window.valley.W && window.valley.moments && !document.body.classList.contains('loading'), null, { timeout: 180000, polling: 100 });
  const bind = (name) => page.evaluate(async (name) => {
    const A = window.valley, b = new URL(document.querySelector('link[rel=stylesheet]').href).search;
    const { createSim } = await import(`./demo/saga/sim.js${b}`), sim = createSim({ state: await (await fetch(`/wk/${name}`)).text() });
    A.W.setRate(0); A.W.bind(sim); await document.fonts.ready; window.__wk = sim; return true;
  }, name);

  // --- the debate: happening now, and the picture at the fire
  await bind('debate'); await sleep(1500);
  const dv = await page.evaluate(({ v }) => { const sim = window.__wk, u = sim.S.villages.find((x) => x.id === v), tg = u.telling; return { x: u.x + 0.5, z: u.z + 0.5, name: u.name, by: sim.person(tg.by).name, k: tg.debate, sat: sim.S.people.filter((q) => !q.gone && q.task && q.task.k === 'listen').length }; }, at.debate);
  await page.click('#tabs [data-v="valley"]'); await sleep(400);
  await page.evaluate(({ x, z }) => window.valley.W.flyTo(x, z), dv); await sleep(2500);
  const now = await page.evaluate(() => { const e = document.querySelector('#now'); return e && e.offsetParent ? e.innerText : ''; });
  const word = { granary: 'a granary', smokehouse: 'a smokehouse', fold: 'a hay barn and fold' }[dv.k];
  check('debate: "Happening now" says who is putting what to the settlement at the fire, and why', now.includes(`${dv.by} is putting ${word} to ${dv.name} at the fire`) && /Why\?/.test(now), now.replace(/\s+/g, ' ').slice(0, 200));
  check('debate: the rest sit round to hear it', dv.sat >= 3, `${dv.sat} sitting to hear ${dv.by}`);
  await shot('debate');

  // --- the raising: the card and the page
  await bind('raising'); await sleep(1200);
  const rv = await page.evaluate(({ v }) => { const sim = window.__wk, u = sim.S.villages.find((x) => x.id === v); return { id: v, name: u.name, w: sim.works(u) }; }, at.raising);
  await page.click('#tabs [data-v="people"]'); await sleep(600);
  const card = await page.evaluate((id) => { const c = document.querySelector(`#panel .vcard[data-id="${id}"] .raising`); return c ? c.textContent : ''; }, rv.id);
  const R = rv.w.raising;
  check('raising: the card says "Raising the <work> · k of n"', card === `Raising the ${R.word} · ${R.step} of ${R.n}`, card);
  await page.click(`#panel .vcard[data-id="${rv.id}"]`); await sleep(700);
  const pg = await page.evaluate(() => { const s = document.querySelector('#vv-work'); if (!s) return null; s.querySelectorAll('details').forEach((d) => { d.open = true; }); return { h2: s.querySelector('h2').textContent, steps: [...s.querySelectorAll('.steps li')].map((l) => [l.textContent, l.className]), voices: [...s.querySelectorAll('.voice')].map((x) => x.innerText.replace(/\s+/g, ' ')), text: s.innerText }; });
  check('raising: its page lists the steps, those done struck through and the one under way marked', !!pg && pg.h2 === `Raising the ${R.word}` && pg.steps.length === R.n && pg.steps.every(([, c], i) => (i < R.step ? c === 'done' : i === R.step ? c === 'here' : c === '')), pg ? JSON.stringify(pg.steps.map((s) => s[1])) : 'no section');
  const deb = await page.evaluate(({ v }) => { const sim = window.__wk, u = sim.S.villages.find((x) => x.id === v), b = sim.C.workOf(u), e = sim.S.events.find((x) => x.id === b.common.deb); return e.d.voices.filter((c) => c[1] !== 'n').map((c) => sim.voiceWords(c, u.name, e.d.work, e.d.other)); }, at.raising);
  check('raising: "Why this work?" gives every voice at the fire, word for word', !!pg && deb.length > 0 && deb.every((t) => pg.voices.some((x) => x.includes(`“${t}”`))), `${deb.length} voices; ${pg ? pg.voices.slice(0, 2).join(' | ') : ''}`);
  await page.evaluate(() => { const e = document.querySelector('#vv-work'); e.style.scrollMarginTop = '84px'; e.scrollIntoView({ block: 'start' }); }); await sleep(300);
  await shot('raising');
  let sw = await side(); check('raising: nothing scrolls sideways at 390 px', !sw.length, sw.join(', '));

  // --- the culture: the work raised, the settlement a Hamlet
  await bind('culture'); await sleep(1200);
  const cv = await page.evaluate(({ v }) => { const sim = window.__wk, u = sim.S.villages.find((x) => x.id === v); return { id: v, name: u.name, st: sim.standing(u) }; }, at.culture);
  await page.click('#tabs [data-v="people"]'); await sleep(500);
  await page.click(`#panel .vcard[data-id="${cv.id}"]`); await sleep(700);
  const cp = await page.evaluate(() => { const w = document.querySelector('#vv-what'), k = document.querySelector('#vv-work'); if (k) k.querySelectorAll('details').forEach((d) => { d.open = true; }); return { kicker: document.querySelector('#panel .vhead .kicker').textContent.trim(), what: w ? w.innerText.replace(/\s+/g, ' ') : '', work: k ? k.innerText.replace(/\s+/g, ' ') : '', h2: k ? k.querySelector('h2').textContent : '' }; });
  const D = cv.st.works.raised;
  check('culture: the settlement is a Hamlet, and its room line is its own work\'s, word for word', cp.kicker === 'Hamlet' && cv.st.word === 'Hamlet' && cp.what.includes(cv.st.roomLine) && cv.st.roomLine.startsWith(`Room for 30: ${D.roomLine}.`), cv.st.roomLine);
  check('culture: the work by its name, with the Steward\'s tally and who gave', cp.h2 === D.name && cp.work.includes(D.tally) && /Who gave/.test(cp.work), `${cp.h2}: ${cp.work.slice(0, 160)}`);
  await page.evaluate(() => { const e = document.querySelector('#vv-what'); e.style.scrollMarginTop = '84px'; e.scrollIntoView({ block: 'start' }); }); await sleep(300);
  await shot('culture');
  sw = await side(); check('culture: nothing scrolls sideways at 390 px', !sw.length, sw.join(', '));

  check('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(`(WK: ${((Date.now() - T0) / 1000).toFixed(1)} s)`); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
