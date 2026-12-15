// LS: standings on the page (build 64), seen on a phone (390x844, 2 pixels to the point, touch). The ten-year world
// (test/fixtures/saga-b24-y10) is bound in My valley and its standings taken up once (sim.takeUp(), as the page does on
// opening a world kept by an older build), held still.
//   card     People: each settlement's card carries its standing glyph and "Hamlet · 24 of 30", as sim.standing says it
//   page     a settlement's page: the standing word as its kicker; "What <name> is": the standing, the room line and
//            how many live there, the ladder (Camp, Hamlet, Village, Town) with its own step marked, and the lean
//            with its evidence, word for word as sim.standing says them
//   map      every settlement's label carries its standing's glyph (and says the standing to a screen reader); the legend shows the four standings
//   words    no text on these pages calls a place a "village" but as a standing; nothing scrolls sideways at 390 px
// No page errors. Run: node test/page/LS.cjs   (a minute; screenshots test/page/out/LS-*-phone.png, SHOTS=<dir> copies them)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const Y10 = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/fixtures/saga-b24-y10.json.gz'))).toString('utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/ls/y10') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(Y10); }
  fs.readFile(path.join(root, url), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
let failed = 0; const T0 = Date.now();
const check = (name, pass, detail = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`); if (!pass) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the villagers' own words (sayings and tales), and the standing itself, are the only "village" a page may show
const SAID = ['when the old village drowned', 'kept a whole village alive', 'salt enough for a whole village', 'A fire shared is a village.', 'A village is counted in its children.', 'while the whole village slept', 'as the village had come to tell it'];
const generic = (t) => { let x = t; for (const p of SAID) x = x.split(p).join(' '); return (x.match(/[^\n]*\bvillages?\b[^\n]*/gi) || []); };

(async () => {
  await new Promise((r) => server.listen(0, r));
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^LS-.*\.png$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  const browser = await chromium.launch(GL), ctx = await browser.newContext(PHONE), page = await ctx.newPage(), errors = [];
  await ctx.addInitScript(() => { try { localStorage.setItem('emberwick-valley-intro', 'true'); } catch { /* no storage */ } });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = async (name, full = false) => { const f = path.join(OUT, `LS-${name}-phone.png`); await page.screenshot({ path: f, fullPage: full }); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, path.basename(f))); } };
  const side = () => page.evaluate(() => { const d = document.documentElement, bad = []; if (d.scrollWidth > innerWidth) bad.push(`page ${d.scrollWidth}`); for (const s of ['#panel', '#sh-body']) { const e = document.querySelector(s); if (e && e.offsetParent !== null && e.scrollWidth > e.clientWidth + 1) bad.push(`${s} ${e.scrollWidth}>${e.clientWidth}`); } return bad; });
  await page.goto(`http://localhost:${server.address().port}/valley.html?seed=7&look=6&rate=0`);
  await page.waitForFunction(() => window.valley && window.valley.W && window.valley.moments && !document.body.classList.contains('loading'), null, { timeout: 180000, polling: 100 });
  const W = await page.evaluate(async () => {
    const A = window.valley, b = new URL(document.querySelector('link[rel=stylesheet]').href).search;
    const { createSim } = await import(`./demo/saga/sim.js${b}`), sim = createSim({ state: await (await fetch('/ls/y10')).text() });
    const before = sim.S.villages.filter((v) => sim.S.people.some((p) => !p.gone && p.village === v.id)).map((v) => sim.standing(v).word);
    const did = sim.takeUp();
    A.W.setRate(0); A.W.bind(sim); await document.fonts.ready;
    const vs = sim.S.villages.filter((v) => sim.S.people.some((p) => !p.gone && p.village === v.id)).map((v) => ({ id: v.id, name: v.name, st: sim.standing(v) }));
    return { before, did, vs };
  });
  await sleep(1000);
  check('taken up once: before it every settlement is a Camp; after it a storehouse and sixteen people make a Hamlet', W.did && W.before.every((w) => w === 'Camp') && W.vs.some((v) => v.st.word === 'Hamlet'), W.vs.map((v) => `${v.name}: ${v.st.card}`).join('; '));

  // --- People: the settlement cards
  await page.click('#tabs [data-v="people"]'); await sleep(500);
  const cards = await page.evaluate(() => [...document.querySelectorAll('#panel .vcard')].map((c) => ({ id: +c.dataset.id, lv: (c.querySelector('.lv span') || {}).textContent || '', glyph: !!c.querySelector('.lv svg, .lv .glyph') })));
  const want = new Map(W.vs.map((v) => [v.id, v]));
  check('card: each settlement with people carries its glyph and "<standing> · <people> of <room>", as sim.standing says it', cards.length === W.vs.length && cards.every((c) => want.get(c.id) && c.lv === want.get(c.id).st.card && c.glyph), cards.map((c) => `${c.id}: ${c.lv}${c.glyph ? '' : ' (no glyph)'}`).join('; '));
  await page.evaluate(() => { const c = document.querySelector('#panel .vcard'); c.scrollIntoView({ block: 'center' }); }); await sleep(300);
  await shot('card');
  let text = await page.evaluate(() => document.querySelector('#panel').innerText), bad = generic(text);
  check('card: no word on People calls a place a village', !bad.length, bad.slice(0, 3).join(' / '));

  // --- a settlement's page: the Hamlet if there is one
  const H = W.vs.find((v) => v.st.word === 'Hamlet') || W.vs[0];
  await page.click(`#panel .vcard[data-id="${H.id}"]`); await sleep(600);
  const pg = await page.evaluate(() => { const s = document.querySelector('#vv-what'); return { kicker: document.querySelector('#panel .vhead .kicker').textContent.trim(), h1: document.querySelector('#panel h1').textContent, h2: s ? s.querySelector('h2').textContent : '', text: s ? s.innerText.replace(/\s+/g, ' ') : '', head: s ? s.querySelector('.lvhead').textContent.trim() : '', steps: s ? [...s.querySelectorAll('.ladder-l span')].map((x) => x.textContent) : [], on: s ? s.querySelectorAll('.ladder .on').length : 0 }; });
  const st = H.st, flat = (t) => t.replace(/\s+/g, ' ');
  check(`page: ${H.name}'s kicker is its standing word, "${st.word}"`, pg.kicker === st.word && pg.h1 === H.name, `"${pg.kicker}" over "${pg.h1}"`);
  check(`page: "What ${H.name} is" says its standing, its room and how many live there, word for word`, pg.h2 === `What ${H.name} is` && pg.head === st.head && pg.text.includes(flat(`${st.roomLine} ${st.lives}`)), `${pg.head} / ${pg.text.slice(0, 160)}`);
  check('page: the ladder Camp, Hamlet, Village, Town, with its own step marked', pg.steps.join(',') === 'Camp,Hamlet,Village,Town' && pg.on >= 1, `${pg.steps.join(',')}; ${pg.on} marked`);
  check('page: the lean and its evidence, word for word', pg.text.includes(flat(st.lean.line)) && (!st.lean.landLine || pg.text.includes(st.lean.landLine)), `${st.lean.line} ${st.lean.landLine || ''}`);
  await shot('settlement');
  await page.evaluate(() => document.querySelector('#vv-what').scrollIntoView({ block: 'start' })); await sleep(300);
  await shot('settlement-what');
  text = await page.evaluate(() => document.querySelector('#panel').innerText); bad = generic(text).filter((l) => !/^\s*Village\s*$/i.test(l));
  check('page: no word on it calls a place a village (the ladder\'s "Village" is a standing)', !bad.length, bad.slice(0, 3).join(' / '));
  const sw = await side(); check('page: nothing scrolls sideways at 390 px', !sw.length, sw.join(', '));

  // --- the map
  await page.click('#tabs [data-v="valley"]'); await sleep(500); await page.click('#mapbtn'); await sleep(800);
  const mp = await page.evaluate(() => ({ labels: [...document.querySelectorAll('#mapmarks .mk.v')].map((b) => ({ word: (b.querySelector('svg[data-k]') || { dataset: {} }).dataset.k || '', glyph: !!b.querySelector('svg, .glyph'), aria: b.getAttribute('aria-label') })), legend: document.querySelector('.maplegend').innerText.replace(/\s+/g, ' '), lglyphs: document.querySelectorAll('.maplegend svg, .maplegend .glyph').length, text: document.querySelector('#sheet').innerText }));
  const byName = new Map(W.vs.map((v) => [v.name, v]));
  check('map: each settlement\'s label carries its standing\'s glyph, and says the standing to a screen reader', mp.labels.length >= W.vs.length && mp.labels.every((l) => { const v = byName.get(l.aria.split(',')[0]); return !v || (l.word === v.st.key && l.glyph && l.aria.includes(`a ${v.st.word.toLowerCase()}`)); }), mp.labels.map((l) => `${l.aria.split(',')[0]}: ${l.word}`).join('; '));
  check('map: the legend shows the four standings', ['Camp', 'Hamlet', 'Village', 'Town'].every((w) => mp.legend.includes(w)) && mp.lglyphs >= 4, mp.legend.slice(0, 120));
  bad = generic(mp.text).filter((l) => !/^\s*Village\s*$/.test(l) && !/^(Camp|Hamlet|Village|Town)$/.test(l.trim()));
  check('map: no word on it calls a place a village', !bad.length, bad.slice(0, 3).join(' / '));
  await shot('map');

  check('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(`(LS: ${((Date.now() - T0) / 1000).toFixed(1)} s)`); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
