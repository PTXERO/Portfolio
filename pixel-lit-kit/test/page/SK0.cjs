// SK0 on the page, at phone size (390 x 844): the card of one lying abed with a fever, and the Chronicle's 'because' for a
// sickness. The world is lived in node first (the scene fixture s1_w912 with a stranger carrying the cough, on until the
// cough is going round and someone lies abed with it at home), handed to the page as its save, and bound there.
//   - the card leads with 'lie abed', and its reason names the illness; the body line reads what it is doing to them
//     (ILL[k].ing: "coughing");
//   - each sickness entry of the Chronicle opens on its true chain, "They say: ..." and "(<village> does not know this.)",
//     and no entry there opens on "No cause on record";
//   - the because block fits the phone's card, with nothing running off its right side;
//   - looking (taps on the card and the Chronicle) does not change the world: the packed save is the same after.
// Screenshots: test/page/out/SK0-abed-phone.png, test/page/out/SK0-because-phone.png (test/page/out is not committed).
// Run: node test/page/SK0.cjs        (about a minute)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), { pathToFileURL } = require('url');

const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
let world = '';
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/sk0-world.save')) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(world); }
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

(async () => {
  const t0 = Date.now();
  // ---- the world, lived in node ----
  const { createSim, MS } = await import(pathToFileURL(path.join(root, 'demo/saga/sim.js')).href);
  const { ILL } = await import(pathToFileURL(path.join(root, 'demo/saga/sick.js')).href);
  const w = createSim({ state: zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/scenes/fixtures/s1_w912.save.gz'))).toString('utf8') });
  const v = w.S.villages.find((u) => u.pop); w.C.sickForce(v, 'cough');
  const abed = () => w.S.people.find((p) => !p.gone && p.sick && p.asleep && p.in && /^Lying abed: /.test(p.say || '') && p.why?.[0]?.[0] === 'lie abed');
  let who = null;
  for (let h = 0; h < 24 * 30 && !(who && w.S.outbreaks.some((o) => !o.t1 && o.n >= 6)); h++) { w.stepMs(MS); who = abed(); }
  world = w.save();
  console.log(`(the world: ${who ? `${who.name} lies abed (${who.say})` : 'nobody abed'}, ${w.S.outbreaks.find((o) => !o.t1)?.n ?? 0} cases, lived in ${((Date.now() - t0) / 1000).toFixed(1)} s)`);

  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [], results = [];
  const check = (name, pass, detail = '') => results.push({ name, pass: !!pass, detail });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/saga.html?seed=1&manual=1&rate=1`);
  await page.waitForFunction(() => window.saga && window.saga.panel, null, { timeout: 120000 });
  // bound with the page's own modules (the stamp it loaded them with), held still
  const info = await page.evaluate(async (id) => {
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/sk0-world.save')).text();
    const sg = window.saga, sim = createSim({ state: text }); sg.setRate(0); sg.bind(sim);
    let T = performance.now(); for (let i = 0; i < 3; i++) { T += 100; sg.frame(T); }
    const es = sim.S.events.filter((e) => ['sick', 'ill', 'outbreak'].includes(e.type)), ev = es.map((e) => e.id), whys = Object.fromEntries(es.map((e) => [e.id, e.d?.why || '']));
    return { stamp: b, ev, whys, before: sim.save(), sick: sim.S.people.filter((p) => !p.gone && p.sick).length, id };
  }, who ? who.id : 0);
  fs.mkdirSync(OUT, { recursive: true });
  if (await page.$('.mast .begin')) { await page.click('.mast .begin'); await page.waitForTimeout(150); }      // (the title card folded away, as the first tap does)

  // ---- the card of one lying abed ----
  if (who) {
    await page.evaluate((id) => { window.saga.select(id, false); window.saga.panel.show('people'); window.saga.panel.update(true); }, who.id);
    await page.waitForTimeout(300);
    const card = await page.evaluate(() => {
      const c = document.querySelector('.card'), pick = c?.querySelector('.weigh li.pick'), body = [...(c?.querySelectorAll('p.fam') || [])].map((p) => p.textContent).find((t) => t.startsWith('Body:'));
      return { pick: pick ? pick.querySelector('span')?.firstChild?.textContent : null, why: pick?.querySelector('small')?.textContent || '', body: body || '', text: c ? c.textContent.slice(0, 200) : '' };
    });
    const k = who.sick.k, name = ILL[k].name, ing = ILL[k].ing;
    check("the abed person's card leads with 'lie abed'", card.pick === 'lie abed', `${card.pick}: ${card.text}`);
    check('its reason names the illness', card.why.includes(name), `"${card.why}" (${name})`);
    check(`the body line reads what it does to them ("${ing}")`, card.body.includes(ing), card.body);
    await page.screenshot({ path: path.join(OUT, 'SK0-abed-phone.png') });
  } else check('someone lay abed with the cough in 30 days', false, 'nobody');

  // ---- the Chronicle's 'because' ----
  await page.evaluate(() => { window.saga.panel.show('chronicle'); window.saga.panel.update(true); });
  const opened = [];
  // (the great ones are listed and opened with a tap; a single case's entry ('ill') is opened as a tap on it in a card's
  // life opens it: the Chronicle, with that entry open)
  const open = async (id) => { const sel = `ol.chron li.ev[data-e="${id}"]`; if (await page.$(sel)) { await page.click(sel); } else await page.evaluate((x) => { const ui = window.saga.panel.ui; ui.tab = 'chronicle'; ui.open = x; window.saga.panel.update(true); }, id); await page.waitForTimeout(150); };
  const shut = async () => { await page.evaluate(() => { window.saga.panel.ui.open = 0; window.saga.panel.update(true); }); };
  // (every sickness entry of the world, not only the last few)
  for (const id of info.ev.slice().reverse()) {
    await open(id);
    opened.push(await page.evaluate((id) => {
      const li = document.querySelector(`ol.chron li.ev[data-e="${id}"]`), c = document.querySelector('ol.chron li.ev.cause.sick'), say = document.querySelector('ol.chron li.ev.say'), card = document.querySelector('.saga .sheet, .saga aside, .saga .panel') || document.body;
      const r = c?.getBoundingClientRect(), spans = c ? [...c.querySelectorAll('span, small')] : [];
      return { id, block: !!c, entry: li?.querySelector('span')?.textContent || '', lines: c ? [...c.querySelectorAll(':scope > span')].map((s) => s.textContent) : [], note: c?.querySelector(':scope > small')?.textContent || '', say: say?.textContent || '',
        noCause: [...document.querySelectorAll('ol.chron li.ev.cause')].some((x) => /No cause on record/.test(x.textContent)),
        width: r ? Math.round(r.width) : 0, right: r ? Math.round(r.right) : 0, over: spans.some((s) => s.scrollWidth > s.clientWidth + 1) || (c ? c.scrollWidth > c.clientWidth + 1 : false), vw: innerWidth };
    }, id));
    await shut();
  }
  // (the picture: the entry with the longest true chain)
  const first = opened.slice().sort((x, y) => y.lines.length - x.lines.length || y.id - x.id)[0];
  if (first) { await open(first.id); await page.evaluate((id) => document.querySelector(`ol.chron li.ev[data-e="${id}"]`)?.scrollIntoView({ block: 'start' }), first.id); await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, 'SK0-because-phone.png') }); }
  check(`each sickness entry opens on its true chain (${opened.length} entries, each led by the case's own d.why)`, opened.length > 0 && opened.every((o) => o.block && o.lines.length >= 1 && o.lines.length <= 3 && !!info.whys[o.id] && o.lines[0] === info.whys[o.id]), opened.map((o) => `${o.entry.slice(0, 60)} -> ${o.lines.join(' | ').slice(0, 220)}`).join(' // '));
  check('"They say: ..." where the village has said something', opened.some((o) => /^They say: /.test(o.say)), opened.map((o) => o.say.slice(0, 90)).join(' // '));
  check('"(<village> does not know this.)"', opened.every((o) => / does not know this\.\)$/.test(o.note)), opened.map((o) => o.note).join(' // '));
  check("no sickness entry opens on 'No cause on record', nor without its sickness 'because' block", opened.every((o) => o.block && !o.noCause), opened.filter((o) => !o.block || o.noCause).map((o) => o.entry.slice(0, 60)).join(' // '));
  check('the because block fits the 375 px card (nothing runs off its right side)', opened.every((o) => o.width > 0 && o.width <= 375 && o.right <= o.vw && !o.over), opened.map((o) => `${o.width} px wide, right edge ${o.right}${o.over ? ', overflows' : ''}`).join('; '));
  const after = await page.evaluate(() => window.saga.sim.save());
  check('looking changes nothing: the packed save is the same after the taps', after === info.before, `${info.before.length} bytes`);
  if (errors.length) check('no page errors', false, errors.join(' | ').slice(0, 300));
  let failed = 0;
  for (const r of results) { if (!r.pass) failed++; console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}  (${r.detail})`); }
  console.log(`\n${results.length - failed}/${results.length} checks passed in ${((Date.now() - t0) / 1000).toFixed(1)} s; screenshots in ${path.relative(root, OUT)}`);
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
