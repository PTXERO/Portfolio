// VX on the page: the new page (valley.html), in headless Chromium, on a phone (375x812 touch 2x) and a desktop (1400x860).
// A world of ten years (test/fixtures/saga-b24-y10) is bound in My valley (?seed: a new valley kept nowhere), held still.
//   shell    five places at the foot with words under their icons; the valley switch; the time pill opens the time
//            control (Pause, 1x, 10x, 100x, 1000x, Skip ahead); nothing scrolls sideways at 375 px, on any page
//   valley   the picture is drawn; "Happening now" says something; a tap on the picture opens a sheet (a dialog that
//            keeps the focus and closes on Escape)
//   people   villages on top, everyone below, the search narrows; a person's page has Right now, Why?, How they are
//            doing, On their mind; Follow follows (and is remembered)
//   tree     the family tree opens from real kin: the first of the line carries a came-from mark, a branch opens in
//            place, the slider takes it back through the years, the list says the same
//   stories  the feed has stories, each with the one "Why?" block; a story with no moment kept says so honestly; a
//            power pressed after a point was kept gives a story whose moment is played again (and a real still of it)
//   years    (build 48) the feed leads to the years: one line a year as sim.story.annals names it; Year 5 opens on its
//            name, what it was, why so named and its stories; a year closed (sealed at once) reads as it did, its stories kept
//   powers   the four steps in My valley (choose, read, where on the real picture, what happened), and Take it back
//   tales    legends and village ways from the lore; a legend's page says what truly happened
//   away     time away with somebody followed dying in it: a banner, opened by a tap; the memorial card comes first
//            and offers somebody to follow next; it ends "You're all caught up"
//   you      text size (Normal, Large, Largest), Less movement, Save battery, theme; the account is optional
//   a11y     buttons and links 44 px high or more; body text 16 px or more; ink on paper 4.5:1 in both themes
//   desk     the rail, the picture and the page side by side
//   mine     My valley kept in this browser: there again on the next visit, and the old page opens the same one
//   shared   the shared valley opens first; out of reach, the page says so and offers My valley
//   live     (with the server's wrangler installed) a local server's valley: Live and who is watching, real time
//            explained with no speeds, powers with their cost in Influence and the pool's counter, a follow kept here and then by the optional account
//   part 2:
//   frame    the picture is drawn only between the top bar and the places at the foot (beside the rail on a desktop);
//            lane `cost`: the same ten-year world live at 1x on saga.html and on valley.html in one browser, taking
//            turns, each frame timed to the end of its drawing: valley.html's picture is no larger and its frame costs
//            no more (the quickest tenth of each side's frames, within 5%, timed up to three times)
//   ahead    a day let pass is lived in the Saga's worker while the page goes on drawing, and comes out the very world
//            the page would have lived (the same hash as a copy lived here); a year let pass can be stopped; time away
//            is caught up there too
//   loads    the old page's shell, route, teller's cards and books and furniture are not asked for
//   switch   Shared valley / My valley change places without the page being loaded again (lanes shared and live)
//   tags     name tags are off, and nothing is written to the page at rest; switched on in Settings, each name lies
//            under its person; a tap on one opens that person; switched off, they are gone
//   map      the whole valley in a sheet: the land, every village by name, where things are happening (the record's
//            own lines); a tap on a village or anywhere on the map flies the picture there
//   intro    the first visit: three cards at most, Skip on each but the last, shown once (lane intro)
//   sort     People: those followed first, by village, the living or the dead
//   share    a person or a story as a link, copied with navigator.clipboard (and the older way when that is refused);
//            the link opens that person or story; nothing is asked of any host but this machine
// No page errors anywhere. Run: node test/page/VX.cjs   (OUT=<dir> for the screenshots; default test/page/out/;
// ONLY=phone,desk,mine,shared,live,intro,cost picks lanes)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');

const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = process.env.OUT || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const Y10 = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/fixtures/saga-b24-y10.json.gz'))).toString('utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/vx/y10') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(Y10); }
  fs.readFile(path.join(root, url), (err, data) => { if (err) { res.writeHead(404); return res.end(); }
    // (valley.html's own Content-Security-Policy, with this machine's test server let in: otherwise exactly as published)
    if (url === '/valley.html') data = Buffer.from(data.toString('utf8').replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:* ws://127.0.0.1:*"));
    res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const SIZES = { ph: { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, dk: { viewport: { width: 1400, height: 860 }, deviceScaleFactor: 1 } };
const results = [], check = (name, pass, detail = '') => { results.push({ name, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  (${detail})`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SEEN = () => { try { localStorage.setItem('emberwick-valley-intro', 'true'); } catch { /* no storage */ } };

async function open(browser, size, query = 'seed=7&look=6&rate=0') {
  const ctx = await browser.newContext({ ...SIZES[size], permissions: ['clipboard-read', 'clipboard-write'] }), page = await ctx.newPage(), errors = [], asked = new Set(), hosts = new Set();
  page.on('request', (r) => { const u = new URL(r.url()); if (!/^(https?|wss?):$/.test(u.protocol)) return; asked.add(u.pathname); hosts.add(u.hostname); });
  await ctx.addInitScript(SEEN);                                                   // (the first visit's cards have been seen: the intro has a lane of its own)
  page.on('pageerror', (e) => errors.push(`${e.message} ${(e.stack || '').split('\n')[1] || ''}`)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/valley.html?${query}`);
  await page.waitForFunction(() => window.valley && window.valley.W && window.valley.moments && !document.body.classList.contains('loading'), null, { timeout: 180000, polling: 100 });
  await page.evaluate(async () => {
    const A = window.valley, b = new URL(document.querySelector('link[rel=stylesheet]').href).search;
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/vx/y10')).text();
    A.W.setRate(0); A.W.bind(createSim({ state: text })); await document.fonts.ready;
  });
  await sleep(1200);
  const side = () => page.evaluate(() => { const d = document.documentElement, bad = []; if (d.scrollWidth > innerWidth) bad.push(`page ${d.scrollWidth}`); for (const s of ['#panel', '#sh-body', '#tabs', '#tree']) { const e = document.querySelector(s); if (e && e.offsetParent !== null && e.scrollWidth > e.clientWidth + 1) bad.push(`${s} ${e.scrollWidth}>${e.clientWidth}`); } return bad; });
  // every button and link that can be seen: 44 px high or more (a link inside a sentence is as high as its line and is left out)
  const small = () => page.evaluate(() => [...document.querySelectorAll('#panel button,#panel a,#sheet.on button,#sheet.on a,#tabs button,.stage-top button,.stage-bottom button,#tree button,#recap.on button')].filter((e) => { const r = e.getBoundingClientRect(); return e.offsetParent !== null && r.width > 0 && !e.classList.contains('sr') && !e.classList.contains('tn') && !e.classList.contains('tap') && (r.height < 43.5 || r.width < 43.5); }).map((e) => `${(e.dataset.act || e.tagName)}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`).slice(0, 8));
  const shot = (name) => page.screenshot({ path: path.join(OUT, `VX-${name}.png`) });
  const settle = (ms = 450) => sleep(ms);
  return { ctx, page, errors, side, small, shot, settle, asked, hosts };
}

async function phone(browser) {
  const { ctx, page, errors, side, small, shot, settle, asked, hosts } = await open(browser, 'ph');
  const sideways = [], smalls = [];
  const look = async (where) => { const s = await side(); if (s.length) sideways.push(`${where}: ${s.join(', ')}`); const m = await small(); if (m.length) smalls.push(`${where}: ${m.join(', ')}`); };

  // --- shell and valley ---
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#tabs .tab')].map((b) => b.textContent.trim()));
  check('shell: five places with words under the icons', tabs.join(',') === 'Valley,Stories,Powers,People,Tales', tabs.join(','));
  const sw = await page.evaluate(() => [...document.querySelectorAll('.seg [data-act="valley"]')].map((b) => `${b.textContent.trim()}:${b.getAttribute('aria-pressed')}`));
  check('shell: the valley switch, My valley chosen', sw.join(',') === 'Shared valley:false,My valley:true', sw.join(','));
  const drawn = await page.evaluate(() => { const c = document.querySelector('#picture'), r = c.getBoundingClientRect(), bar = document.querySelector('#bar').getBoundingClientRect(), tabs = document.querySelector('#tabs').getBoundingClientRect(); return { w: c.width, h: c.height, cw: r.width, top: r.top, bottom: r.bottom, bar: bar.bottom, tabs: tabs.top, now: document.querySelector('#now').textContent.trim(), nowHidden: document.querySelector('#now').hidden, pill: document.querySelector('#timepill').textContent.trim() }; });
  check('valley: the picture is drawn only between the top bar and the places at the foot', drawn.w > 100 && drawn.h > 100 && Math.abs(drawn.cw - 375) <= 8 && drawn.top >= drawn.bar - 6 && drawn.bottom <= drawn.tabs + 6, `${drawn.w}x${drawn.h} canvas, from ${Math.round(drawn.top)} to ${Math.round(drawn.bottom)} px; the bar ends at ${Math.round(drawn.bar)}, the places begin at ${Math.round(drawn.tabs)}`);
  const OLD = ['/demo/saga.js', '/demo/saga.css', '/demo/saga/tell.js', '/demo/saga/page/route.js', '/demo/saga/page/manifest.js', '/demo/saga/page/furniture.js', '/demo/saga/page/cards.js', '/demo/saga/page/books.js', '/demo/saga/page/clockpane.js', '/demo/saga/page/belt.js', '/demo/saga/page/map.js', '/demo/saga/page/coach.js', '/demo/saga/tell/cards.js', '/demo/saga/tell/lives.js', '/demo/saga/tell/book_people.js', '/demo/saga/tell/book_chronicle.js', '/demo/saga/tell/map.js', '/demo/saga/runahead.js'];
  const old = OLD.filter((f) => asked.has(f)), still = ['hub.js', 'sheets.js', 'news.js', 'shell.js'].filter((f) => asked.has(`/demo/saga/page/${f}`));
  check("loads: the old page's shell is not made, and its route, teller, cards, books and furniture are not asked for", old.length === 0 && asked.has('/demo/valley/app.js'), old.join(', ') || `${asked.size} files; of the picture's own, still asked for: ${still.join(', ')}`);
  const rest = await page.evaluate(() => new Promise((res) => { let n = 0; const o = new MutationObserver((m) => { n += m.length; }); o.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); setTimeout(() => { o.disconnect(); res({ n, hidden: document.querySelector('#tags').hidden, tags: document.querySelectorAll('.tag').length }); }, 2000); }));
  check('tags: off unless switched on, and the page writes nothing at rest', rest.hidden && rest.tags === 0 && rest.n <= 2, `${rest.n} changes to the page in 2 s, ${rest.tags} tags`);
  check('valley: "Happening now" says something', !drawn.nowHidden && /Happening now/i.test(drawn.now) && drawn.now.length > 30, drawn.now.slice(0, 80));
  check('valley: the time pill says the hour, paused', /\d:\d\d [ap]m/.test(drawn.pill) && /Paused/.test(drawn.pill), drawn.pill);
  await look('valley'); await shot('valley-phone');
  // a tap on the picture: the fire of the first village, flown to the middle of what is free
  await page.evaluate(() => { const A = window.valley, v = A.sim.S.villages[0]; A.W.flyTo(v.x, v.z); });
  await sleep(1800);
  const mid = await page.evaluate(() => { const A = window.valley, v = A.sim.S.villages[0], S = A.sim.S, st = A.W.stage, c = document.querySelector('#picture').getBoundingClientRect(), p = st.focus.clone().set(v.x - S.N / 2, 0, v.z - S.N / 2).project(st.camera); return [c.left + (p.x + 1) / 2 * c.width, c.top + (1 - p.y) / 2 * c.height]; });
  await page.touchscreen.tap(mid[0], mid[1]); await settle(600);
  let sheet = await page.evaluate(() => ({ on: document.querySelector('#sheet').classList.contains('on'), title: document.querySelector('#sh-title').textContent, modal: document.querySelector('#sheet').getAttribute('aria-modal'), inside: document.querySelector('#sheet').contains(document.activeElement), said: document.querySelector('#said').hidden ? '' : document.querySelector('#said').textContent }));
  check('valley: a tap on the picture opens its sheet (a dialog, the focus in it)', sheet.on && sheet.modal === 'true' && sheet.inside && sheet.title.length > 2, `"${sheet.title}"`);
  await look('tap sheet'); await shot('tap-sheet-phone');
  await page.keyboard.press('Escape'); await settle();
  check('valley: Escape closes the sheet', !(await page.evaluate(() => document.querySelector('#sheet').classList.contains('on'))), '');
  // the time control
  await page.click('#timepill'); await settle();
  const speeds = await page.evaluate(() => ({ speeds: [...document.querySelectorAll('#sheet .speed button')].map((b) => b.textContent.trim().replace(/\s+/g, ' ')), skips: [...document.querySelectorAll('#sheet .skips button')].map((b) => b.textContent.trim()) }));
  check('time: Pause, 1x, 10x, 100x, 1000x and Skip ahead', speeds.speeds.length === 5 && /^Pause/.test(speeds.speeds[0]) && /^1000×/.test(speeds.speeds[4]) && speeds.skips.length === 6, `${speeds.speeds.join(' | ')} ; ${speeds.skips.join(', ')}`);
  await look('time sheet'); await shot('time-phone');
  await page.keyboard.press('Escape'); await settle();

  // --- the map of the whole valley ---
  await page.click('#mapbtn'); await settle(600);
  const mp = await page.evaluate(() => {
    const A = window.valley, cv = document.querySelector('#mapcv'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, cols = new Set();
    for (let i = 0; i < d.length; i += 4 * 97) cols.add(`${d[i]},${d[i + 1]},${d[i + 2]}`);
    const dot = A.read.dots(A.sim).some((p) => { const [a, b] = A.mapAt(p.x, p.z), x = Math.round(a * cv.width), y = Math.round(b * cv.width), i = (y * cv.width + x) * 4, hex = `#${[d[i], d[i + 1], d[i + 2]].map((n) => n.toString(16).padStart(2, '0')).join('')}`; return hex === p.color.toLowerCase(); });
    return { on: document.querySelector('#sheet').classList.contains('on'), title: document.querySelector('#sh-title').textContent, w: cv.width, colours: cols.size, dot,
      villages: [...document.querySelectorAll('#mapmarks .mk.v')].map((b) => [...b.querySelector('span').childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim()).join(','), names: A.read.villages(A.sim).map((v) => v.name).join(','), marks: document.querySelectorAll('#mapmarks .mk.h').length, hap: A.read.happenings(A.sim, A.W.state.rate).length,
      rows: [...document.querySelectorAll('#maplist .rowlink b')].map((b) => b.textContent), watch: A.sim.story.watch({ hours: 1 }).map((c) => `${c.text.replace(/\.$/, '')}.`), here: !!document.querySelector('#mapmarks .here'), legend: document.querySelector('.maplegend').innerText.replace(/\s+/g, ' ') };
  });
  check('map: the known world in a sheet (build 53: the valley, and land nobody knows round it): the land, every village by name, people as dots, what the picture shows', mp.on && mp.colours >= 6 && mp.villages === mp.names && mp.villages.length > 5 && mp.dot && mp.here && /A person/.test(mp.legend) && /Unknown land/.test(mp.legend) && mp.title === 'The known world', `"${mp.title}": ${mp.w} px, ${mp.colours} colours sampled; ${mp.villages}`);
  check("map: where things are happening is the record's own (sim.story.watch)", mp.marks === mp.hap && mp.rows.length === mp.hap && mp.rows.every((t) => mp.watch.includes(t)), `${mp.marks} marks; ${mp.rows.map((t) => `"${t.slice(0, 50)}"`).join(', ') || 'nothing happening just now'}`);
  await look('map'); await shot('map-phone');
  const near = (to) => page.evaluate((to) => { const A = window.valley, f = A.W.stage.focus, N = A.sim.S.N; return Math.hypot(f.x + N / 2 - to.x, f.z + N / 2 - to.z); }, to);
  const landed = () => page.waitForFunction(() => !window.valley.W.state.fly && !document.querySelector('#sheet').classList.contains('on'), null, { timeout: 20000, polling: 100 }).catch(() => {});
  const mv = await page.evaluate(() => { const b = document.querySelectorAll('#mapmarks .mk.v')[1], r = b.querySelector('i').getBoundingClientRect(); return { x: +b.dataset.x, z: +b.dataset.z, cx: r.left + r.width / 2, cy: r.top + r.height / 2, name: b.getAttribute('aria-label').split(',')[0] }; });
  await page.touchscreen.tap(mv.cx, mv.cy); await landed(); await settle(300);
  const d1 = await near(mv);
  check('map: a tap on a village flies the picture there, and the sheet closes', d1 < 3 && await page.evaluate(() => document.body.dataset.show === 'stage'), `${mv.name}: ${d1.toFixed(1)} tiles from it`);
  await page.click('#mapbtn'); await settle(600);
  const mc = await page.evaluate(() => { const r = document.querySelector('#mapcv').getBoundingClientRect(), far = (x, y) => [...document.querySelectorAll('#mapmarks .mk')].every((b) => { const q = b.getBoundingClientRect(); return Math.hypot(q.left + q.width / 2 - x, q.top + q.height / 2 - y) > 40; }); for (const [u, v] of [[0.5, 0.3], [0.3, 0.5], [0.7, 0.5], [0.5, 0.7], [0.4, 0.4], [0.6, 0.6]]) { const x = r.left + r.width * u, y = r.top + r.height * v; if (far(x, y)) return [x, y]; } return [r.left + r.width * 0.5, r.top + r.height * 0.5]; });
  await page.touchscreen.tap(mc[0], mc[1]); await landed(); await settle(300);
  const fl = await page.evaluate(() => window.valley.flewTo), d2 = fl ? await near(fl) : 99;
  check('map: a tap anywhere on the map flies the picture to that spot', !!fl && d2 < 3 && Math.hypot(fl.x - mv.x, fl.z - mv.z) > 3, fl ? `tile ${fl.x.toFixed(0)}, ${fl.z.toFixed(0)}: ${d2.toFixed(1)} tiles from it` : 'nowhere');
  // (build 53) the land has no edge: the picture goes past the valley's rim, and a tap there says what is there
  await page.evaluate(() => window.valley.W.flyTo(-30, 50)); await page.waitForFunction(() => !window.valley.W.state.fly, null, { timeout: 20000, polling: 100 }).catch(() => {}); await settle(800);
  const rim = await page.evaluate(() => { const A = window.valley, f = A.W.stage.focus, N = A.sim.S.N; return { x: f.x + N / 2, z: f.z + N / 2 }; });
  const past = await page.evaluate(() => { const r = document.querySelector('#stage').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.touchscreen.tap(past[0], past[1]); await settle(700);
  const said = await page.evaluate(() => document.body.innerText.match(/[^\n]*past the rim of the valley[^\n]*/)?.[0] || '');
  check('no edge: the picture goes past the valley\'s rim, and a tap there says it is land nobody living knows', rim.x < -20 && Math.abs(rim.z - 50) < 3 && /No one living has been here/.test(said), `at ${rim.x.toFixed(1)}, ${rim.z.toFixed(1)}: "${said.slice(0, 90)}"`);
  // (build 54) clouds over the land nobody living knows: drawn past the rim, and where the picture clouds the land is
  // exactly where the world's record says nobody knows it (every piece round the valley and in it)
  const fog = await page.evaluate(() => { const W = window.valley.W, S = window.valley.sim.S, N = S.N; let bad = 0, n = 0; for (let z = -30; z < N + 30; z += 10) for (let x = -30; x < N + 30; x += 10) { n++; const inV = x >= 0 && z >= 0 && x < N && z < N; if (W.fogAt(x, z) !== !inV) bad++; } return { shown: W.cloudsShown(), bad, n, said: '' }; });
  check('clouds: land past the rim lies under drifting clouds, and the clouds lie exactly over the land nobody living knows (a world of the first land: all of the valley is known)', fog.shown && fog.bad === 0, `shown ${fog.shown}, ${fog.bad} of ${fog.n} places wrong`);
  await look('beyond'); await shot('beyond-phone');
  await page.evaluate(() => { const A = window.valley, v = A.sim.S.villages[0]; A.W.focusOn(v.x, v.z); }); await settle(300);

  // --- people ---
  await page.click('#tabs [data-v="people"]'); await settle();
  const ppl = await page.evaluate(() => ({ villages: document.querySelectorAll('#panel .vcard').length, rows: document.querySelectorAll('#pl-rows .rowlink').length, living: window.valley.sim.S.people.filter((p) => !p.gone).length, h: [...document.querySelectorAll('#panel h2')].map((h) => h.firstChild.textContent.trim()) }));
  check('people: settlements on top, everyone below', ppl.villages >= 2 && ppl.rows === ppl.living && ppl.h.join(',') === 'Following,Settlements,Everyone', `${ppl.villages} villages, ${ppl.rows} rows of ${ppl.living}, ${ppl.h.join(',')}`);
  await look('people'); await shot('people-phone');
  // staging for the catch-up: somebody with a family, made very old (so that they die of age within days)
  const who = await page.evaluate(() => { const A = window.valley, S = A.sim.S; const p = S.people.filter((q) => !q.gone && q.age > 22 && q.age < 55 && !q.sick && q.kids.length && !S.villages.some((v) => v.head === q.id)).sort((a, b) => b.kids.length - a.kids.length || a.id - b.id)[0]; return { id: p.id, name: p.name, family: p.family }; });
  await page.fill('#pl-q', who.name); await settle(200);
  const found = await page.evaluate((n) => [...document.querySelectorAll('#pl-rows .rowlink b')].map((b) => b.textContent).every((t) => t.toLowerCase().includes(n.toLowerCase())) && document.querySelectorAll('#pl-rows .rowlink').length, who.name);
  check('people: the search narrows the list', found >= 1 && found < ppl.rows, `"${who.name}": ${found} rows`);
  await page.click(`#pl-rows .rowlink[data-id="${who.id}"]`); await settle();
  const pv = await page.evaluate(() => { const t = document.querySelector('#panel').innerText; return { h1: document.querySelector('#panel h1').textContent, now: /Right now/i.test(t), why: /Why\?/.test(t), doing: /How .+ is doing/.test(t), mind: /On .+'s mind/.test(t), line: (document.querySelector('#panel .doing .line') || {}).textContent || '', because: (document.querySelector('#panel .doing .because') || {}).textContent || '', needs: document.querySelectorAll('#pv-needs .need').length, also: !!document.querySelector('#pv-doing details') }; });
  check('person: Right now, Why?, How they are doing, On their mind', pv.h1 === who.name && pv.now && pv.why && pv.doing && pv.mind && pv.line.length > 3 && pv.because.length > 8 && pv.needs === 6, `${pv.h1}: "${pv.line}" / "${pv.because.slice(0, 70)}"${pv.also ? ' / what else: yes' : ''}`);
  await look('person'); await shot('person-phone');
  // their line and their reason are the simulation's own
  const own = await page.evaluate((id) => { const p = window.valley.sim.S.people.find((q) => q.id === id), t = document.querySelector('#panel .doing').textContent; return { say: !p.say || t.includes(p.say), why: !(p.why[0] && p.why[0][2]) || t.toLowerCase().includes(p.why[0][2].toLowerCase()) }; }, who.id);
  check('person: the line is their own (p.say) and the reason the one recorded (p.why)', own.say && own.why, JSON.stringify(own));
  await page.click('#panel .fbtn[data-kind="person"]'); await settle(300);
  const fol = await page.evaluate((id) => ({ pressed: document.querySelector('#panel .fbtn[data-kind="person"]').getAttribute('aria-pressed'), has: window.valley.follows.has('person', id), toast: (document.querySelector('#toasts .toast') || {}).textContent || '', kept: JSON.stringify(localStorage.getItem('emberwick-follows-mine') || '').includes(`\\"ref\\":\\"${id}\\"`) }), who.id);
  check('person: Follow follows, says so, and is kept in this browser', fol.pressed === 'true' && fol.has && /Following/.test(fol.toast) && fol.kept, fol.toast);
  await shot('person-followed-phone');
  // sharing: a link, copied
  await page.click('#panel [data-act="share"]'); await settle();
  const sh = await page.evaluate(() => ({ on: document.querySelector('#sheet').classList.contains('on'), title: document.querySelector('#sh-title').textContent, link: document.querySelector('#sharelink').value, note: document.querySelector('#sh-body').innerText.replace(/\s+/g, ' ') }));
  check("share: a person's link names the valley and the person, and says where it opens", sh.on && sh.title === `Share ${who.name}` && /[?&]valley=mine/.test(sh.link) && sh.link.includes(`person=${who.id}`) && /this browser only/.test(sh.note), sh.link);
  await look('share'); await shot('share-phone');
  await page.click('#sheet [data-act="shareCopy"]'); await settle(300);
  const cp = await page.evaluate(async () => ({ clip: await navigator.clipboard.readText().catch((e) => `ERR ${e.message}`), said: document.querySelector('#sharesaid').innerText.trim() }));
  check('share: Copy link puts it on the clipboard (navigator.clipboard), and says so', cp.clip === sh.link && /Link copied/.test(cp.said), `"${cp.said}"`);
  const fb = await page.evaluate(async () => {
    Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: () => Promise.reject(new Error('refused')) });
    document.querySelector('#sheet [data-act="shareCopy"]').click(); await new Promise((r) => setTimeout(r, 300));
    const i = document.querySelector('#sharelink'), r = { said: document.querySelector('#sharesaid').innerText.trim(), sel: i.selectionStart === 0 && i.selectionEnd === i.value.length };
    delete navigator.clipboard.writeText; return r;
  });
  check('share: with the clipboard refused, the link is copied the older way, or left selected to copy by hand', fb.sel && /Link copied|copy it by hand/.test(fb.said), `"${fb.said}"`);
  await page.keyboard.press('Escape'); await settle();

  // --- the family tree ---
  await page.click('#panel [data-act="tree"]'); await settle(700);
  const tr = await page.evaluate((id) => ({ open: !document.querySelector('#tree').hidden, title: document.querySelector('#ttitle').textContent, nodes: document.querySelectorAll('#tnodes .tn').length, sel: (document.querySelector('#tnodes .tn.sel') || { dataset: {} }).dataset.tn, came: (document.querySelector('#tnodes .came') || {}).textContent || '', more: document.querySelectorAll('#tnodes .tmore[aria-expanded="false"]').length, fol: document.querySelectorAll('#tnodes .tn.fol').length, real: [...document.querySelectorAll('#tnodes .tn')].every((e) => !!window.valley.sim.person(+e.dataset.tn)), offer: (document.querySelector('#tsel .toffer') || {}).textContent || '' }), who.id);
  check('tree: opens on the person, from real kin, the first of the line marked with where they came from', tr.open && tr.nodes >= 3 && +tr.sel === who.id && tr.real && /Came to the valley|First on record/.test(tr.came) && tr.fol >= 1, `${tr.title}: ${tr.nodes} people, mark "${tr.came}"`);
  check('tree: following the children is offered, not done', /children too\?/.test(tr.offer) && !(await page.evaluate((id) => window.valley.sim.S.people.find((p) => p.id === id).kids.some((k) => window.valley.follows.has('person', k)), who.id)), tr.offer.slice(0, 60));
  await look('tree'); await shot('tree-phone');
  // a branch opens in place
  const grew = await page.evaluate(async () => { const b = document.querySelector('#tnodes .tmore[aria-expanded="false"]'); if (!b) return null; const n0 = document.querySelectorAll('#tnodes .tn').length; b.click(); await new Promise((r) => setTimeout(r, 400)); return [n0, document.querySelectorAll('#tnodes .tn').length]; });
  check('tree: a branch opens in place', !grew || grew[1] > grew[0], grew ? `${grew[0]} -> ${grew[1]} people` : 'every branch is already open');
  const back = await page.evaluate(async () => { const s = document.querySelector('#tyear'), vis = () => document.querySelectorAll('#tnodes .tn:not(.hid)').length, n1 = vis(); s.value = 1; s.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 100)); const n0 = vis(), lab = document.querySelector('#tylabel').textContent; s.value = s.max; s.dispatchEvent(new Event('input', { bubbles: true })); return { n1, n0, lab }; });
  check('tree: the slider takes it back through the years', back.n0 < back.n1 && /Year 1/.test(back.lab), `${back.n0} in Year 1, ${back.n1} now`);
  await page.click('#tlistb'); await settle(200);
  const list = await page.evaluate(() => ({ rows: document.querySelectorAll('#tlistv .rowlink').length, nodes: document.querySelectorAll('#tnodes .tn').length }));
  check('tree: the list says the same people', list.rows === list.nodes && list.rows > 0, `${list.rows} rows, ${list.nodes} in the tree`);
  await look('tree list'); await page.click('#tlistb'); await settle(200);
  await page.click('#tchips [data-v="taught"]'); await settle(200); await shot('tree-taught-phone');
  await page.click('#tback'); await settle();
  check('tree: Back closes it, the person\'s page is still there', await page.evaluate((n) => document.querySelector('#tree').hidden && document.querySelector('#panel h1').textContent === n, who.name), '');

  // --- people: sorted and filtered ---
  await page.click('#tabs [data-v="people"]'); await settle();
  await page.fill('#pl-q', ''); await settle(200);
  const pressed = (act) => page.evaluate((act) => (document.querySelector(`#panel [data-act="${act}"][aria-pressed="true"]`) || { dataset: {} }).dataset.v, act);
  const s1 = await page.evaluate(() => ({ first: +document.querySelector('#pl-rows .rowlink').dataset.id, head: (document.querySelector('#pl-rows .grouph') || {}).textContent || '', rows: document.querySelectorAll('#pl-rows .rowlink').length }));
  check('people: the living, those followed first', await pressed('plshow') === 'living' && await pressed('plsort') === 'fol' && s1.first === who.id && /^You follow/.test(s1.head) && s1.rows === ppl.living, `first: ${s1.first === who.id ? who.name : s1.first}, under "${s1.head}"; ${s1.rows} rows`);
  await page.click('#panel [data-act="plsort"][data-v="village"]'); await settle(250);
  const s2 = await page.evaluate(() => { const S = window.valley.sim.S, heads = [...document.querySelectorAll('#pl-rows .grouph')]; return { groups: heads.map((h) => h.firstChild.textContent).join(','), want: S.villages.filter((v) => S.people.some((p) => !p.gone && p.village === v.id)).map((v) => v.name).join(','), right: heads.every((h) => { const v = S.villages.find((u) => u.name === h.firstChild.textContent); return v && [...h.nextElementSibling.querySelectorAll('.rowlink')].every((r) => S.people.find((p) => p.id === +r.dataset.id).village === v.id); }), rows: document.querySelectorAll('#pl-rows .rowlink').length }; });
  check('people: by village, each under its own village', s2.groups === s2.want && s2.right && s2.rows === ppl.living, `${s2.groups}; ${s2.rows} rows`);
  await look('people by village'); await shot('people-village-phone');
  await page.click('#panel [data-act="plshow"][data-v="dead"]'); await settle(250);
  const s3 = await page.evaluate(() => { const S = window.valley.sim.S, rows = [...document.querySelectorAll('#pl-rows .rowlink')]; return { rows: rows.length, dead: Object.values(S.dead).filter((p) => !p.left).length, all: rows.every((r) => !!S.dead[+r.dataset.id] && /^Died /.test(r.querySelector('.tx span').textContent)), n: document.querySelector('#pl-n').textContent }; });
  check('people: the dead, each with the day they died', s3.rows === s3.dead && s3.dead > 0 && s3.all && s3.n.startsWith(String(s3.dead)), `${s3.rows} rows of ${s3.dead} dead (${s3.n})`);
  await look('people, the dead'); await shot('people-dead-phone');
  await page.click('#panel [data-act="plsort"][data-v="name"]'); await page.click('#panel [data-act="plshow"][data-v="living"]'); await settle(250);
  const s4 = await page.evaluate(() => { const n = [...document.querySelectorAll('#pl-rows .rowlink b')].map((b) => b.textContent.split(' ')[0]); return { rows: n.length, sorted: n.every((x, i) => !i || n[i - 1] <= x), groups: document.querySelectorAll('#pl-rows .grouph').length }; });
  check('people: A to Z', s4.sorted && s4.rows === ppl.living && s4.groups === 0, `${s4.rows} rows`);
  await page.click('#panel [data-act="plsort"][data-v="fol"]'); await settle(200);

  // --- stories ---
  await page.click('#tabs [data-v="stories"]'); await settle();
  const feed = await page.evaluate(() => ({ cards: document.querySelectorAll('#panel .story').length, whys: document.querySelectorAll('#panel .story .why').length, chips: [...document.querySelectorAll('#panel .chips .chip')].map((c) => c.textContent).slice(0, 3), first: (document.querySelector('#panel .story h2') || {}).textContent || '', truth: (() => { const S = window.valley.sim.S, all = window.valley.sim.story.stories({ from: Math.max(0, S.t - 30 * 24), to: S.t + 1, words: 'in the last thirty days' }).stories; return [...document.querySelectorAll('#panel .story')].every((c) => all.some((s) => s.key === c.dataset.key && s.text === c.querySelector('h2').textContent)); })() }));
  check('stories: a feed of the record\'s own stories, each with its "Why?"', feed.cards >= 5 && feed.whys === feed.cards && feed.truth && feed.chips[0] === 'Everything' && feed.chips[1] === 'Big moments', `${feed.cards} cards; "${feed.first.slice(0, 60)}"`);
  await look('stories'); await shot('stories-phone');
  await page.click('#panel .story details.why summary'); await settle(200);
  const why = await page.evaluate(() => { const d = document.querySelector('#panel .story details.why[open]'); return d ? d.innerText.replace(/\s+/g, ' ').slice(0, 160) : ''; });
  check('stories: "Why did this happen?" opens on the cause on record', why.length > 40, why);
  await shot('stories-why-phone');
  await page.click('#panel .story .cardbtn'); await settle(700);
  const sd = await page.evaluate(() => ({ back: !!document.querySelector('#panel .vhead .back'), pic: (document.querySelector('#sd-pic') || {}).innerText || '', still: !!document.querySelector('#sd-pic .still') }));
  check('story: with no moment kept on this device it says so, and why', sd.back && !sd.still && /No picture of this moment was kept/.test(sd.pic) && sd.pic.length > 60, sd.pic.replace(/\s+/g, ' ').slice(0, 150));
  await look('story'); await shot('story-nopicture-phone');
  await page.click('#panel [data-act="share"][data-kind="story"]'); await settle();
  const ss = await page.evaluate(() => ({ link: document.querySelector('#sharelink').value, line: (document.querySelector('#sh-body .lead') || {}).textContent || '', text: document.querySelector('#panel .story h2').textContent, key: document.querySelector('#panel [data-act="share"]').dataset.ref }));
  check("share: a story's link names the story, under the record's own sentence", ss.line === ss.text && new URL(ss.link).searchParams.get('story') === ss.key && ss.key.length > 1, ss.link);
  await page.keyboard.press('Escape'); await settle();
  await page.goBack(); await settle();
  check('story: the browser\'s back is the feed again', await page.evaluate(() => document.querySelector('#panel h1').textContent === 'Stories'), '');
  // the years (build 48): the feed opens on them; one line a year, as the record names it; a year opens on its stories
  const yb = await page.evaluate(() => { const b = document.querySelector('#panel .yearsbtn'), A = window.valley.sim.story.annals(); return { first: b ? 1 : 0, text: b ? b.innerText.replace(/\s+/g, ' ') : '', last: A.length ? `Year ${A[A.length - 1].y}: ${A[A.length - 1].name}` : '' }; });
  check('years: the feed leads to the years, newest first', yb.first > 0 && yb.text.includes(yb.last), `"${yb.text.slice(0, 90)}"`);
  await page.click('#panel [data-act="annals"]'); await settle(600);
  const yl = await page.evaluate(() => ({ h: document.querySelector('#panel h1').textContent, rows: [...document.querySelectorAll('#panel .annals [data-act="year"]')].map((b) => b.querySelector('b').textContent.replace(/ \(so far\)$/, '')), want: window.valley.sim.story.annals().map((a) => `Year ${a.y}: ${a.name}`).reverse() }));
  check('years: one line a year, named as the record names it', yl.h === 'The years' && yl.rows.length >= 10 && yl.rows.join('|') === yl.want.join('|'), yl.rows.slice(-6).join('; '));
  await look('years'); await shot('years-phone');
  await page.click('#panel [data-act="year"][data-y="5"]'); await settle(600);
  const y5 = await page.evaluate(() => { const a = window.valley.sim.story.annal(5); return { h: document.querySelector('#panel h1').textContent, says: (document.querySelector('#panel .quote') || {}).textContent || '', want: a.says, name: a.name, cards: document.querySelectorAll('#panel .story').length, why: !!document.querySelector('#panel details.why, #panel .why') }; });
  check('years: a year opens with its name, what it was, why it is so named, and its stories', y5.h.toLowerCase() === y5.name.toLowerCase() && y5.says === y5.want && y5.cards > 0 && y5.why, `"${y5.h}": ${y5.says.slice(0, 80)} (${y5.cards} stories)`);
  await look('year'); await shot('year-phone');
  await page.goBack(); await settle(); await page.goBack(); await settle();

  // --- powers: the four steps, on the real picture; then the moment played again ---
  await page.click('#tabs [data-v="valley"]'); await settle(300);
  await page.evaluate(async () => { const A = window.valley; await A.moments.keepPoint(); A.W.stepBy(90000); });
  await page.click('#tabs [data-v="powers"]'); await settle();
  const p1 = await page.evaluate(() => ({ on: document.querySelector('#sheet').classList.contains('on'), tiles: document.querySelectorAll('#sheet .ptile').length, step: (document.querySelector('#sheet .steps') || {}).textContent || '' }));
  // (eleven since build 58: Hasten and A blessing)
  check('powers: step 1, the powers and how many are left', p1.on && p1.tiles === 11 && /Step 1 of 4/.test(p1.step), `${p1.tiles} powers`);
  await look('powers'); await shot('powers-1-phone');
  // the focus stays in the dialog
  const trapped = await page.evaluate(async () => { const s = document.querySelector('#sheet'); for (let i = 0; i < 14; i++) { const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }); (document.activeElement || s).dispatchEvent(e); } return s.contains(document.activeElement); });
  check('powers: the dialog keeps the focus', trapped, '');
  await page.click('#sheet .ptile[data-k="lightning"]'); await settle();
  const p2 = await page.evaluate(() => ({ step: (document.querySelector('#sheet .steps') || {}).textContent || '', text: document.querySelector('#sheet .pdetail').innerText.replace(/\s+/g, ' ') }));
  check('powers: step 2, what it does and what is left', /Step 2 of 4/.test(p2.step) && /Strikes the tallest thing/.test(p2.text) && /of 4 left/.test(p2.text), p2.text.slice(0, 110));
  await shot('powers-2-phone');
  await page.click('#sheet [data-act="aim"]'); await settle(700);
  const p3 = await page.evaluate(() => ({ aiming: document.body.classList.contains('aiming'), top: document.querySelector('#aimtop').innerText.replace(/\s+/g, ' '), dis: document.querySelector('#aimbottom [data-act="cast"]').disabled }));
  check('powers: step 3, where, on the real picture', p3.aiming && /Step 3 of 4/.test(p3.top) && p3.dis, p3.top);
  await page.touchscreen.tap(190, 420); await settle(300);
  const p3b = await page.evaluate(() => ({ where: document.querySelector('#aimbottom .where').innerText.replace(/\s+/g, ' '), dis: document.querySelector('#aimbottom [data-act="cast"]').disabled }));
  check('powers: a tap on the picture chooses the spot', !p3b.dis && /(At|Near) \w+|Out in the wild/.test(p3b.where), p3b.where);
  await look('aim'); await shot('powers-3-phone');
  const ev0 = await page.evaluate(() => window.valley.W.lastEv());
  await page.click('#aimbottom [data-act="cast"]');
  await page.waitForFunction(() => document.querySelector('#sheet.on .steps') && /Step 4/.test(document.querySelector('#sheet.on .steps').textContent), null, { timeout: 15000 });
  const p4 = await page.evaluate((ev0) => { const A = window.valley, e = A.sim.S.events.filter((x) => x.id > ev0); return { text: document.querySelector('#sheet .pdetail').innerText.replace(/\s+/g, ' '), lines: e.map((x) => A.sim.said(x)), undo: !!document.querySelector('#sheet [data-act="undoPower"]'), left: A.W.teller.answer({ q: 'belt' }).find((b) => b.k === 'lightning').left }; }, ev0);
  check('powers: step 4, what happened, in the record\'s own words, with Take it back', /Why this happened/i.test(p4.text) && p4.undo && p4.left === 3 && (!p4.lines.length || p4.lines.some((l) => p4.text.includes(l))), `${p4.text.slice(0, 120)} [${p4.lines.length} lines written]`);
  await look('result'); await shot('powers-4-phone');
  await page.click('#sheet [data-act="closeSheet"]'); await settle(300);
  // live on a little (the line's still is taken as it is drawn), then its story
  await page.evaluate(() => { const A = window.valley; A.W.setRate(1); }); await sleep(2500);
  await page.evaluate(() => { const A = window.valley; A.W.setRate(0); A.W.stepBy(60000); });
  const key = await page.evaluate((ev0) => { const A = window.valley, st = A.sim.story.stories({ from: A.sim.S.t - 1 }).stories.filter((s) => s.ids.some((id) => id > ev0)).sort((a, b) => b.w - a.w)[0]; return st ? st.key : null; }, ev0);
  if (!key) check('story: the power pressed wrote a story', false, 'no line was written by the press');
  else {
    await page.click('#tabs [data-v="stories"]'); await settle(600);
    await page.evaluate((k) => { const c = [...document.querySelectorAll('#panel .story')].find((e) => e.dataset.key === k); c.querySelector('.cardbtn').click(); }, key); await settle(900);
    const s2 = await page.evaluate(() => ({ still: !!document.querySelector('#sd-pic .still'), replay: !!document.querySelector('#sd-pic [data-act="replay"]'), text: document.querySelector('#panel .story h2').textContent, stills: window.valley.moments.stills.length, points: window.valley.moments.points.length }));
    check('story: the pressed moment can be played again from the point kept before it', s2.replay, `"${s2.text.slice(0, 70)}"; ${s2.points} points and ${s2.stills} stills kept`);
    await shot('story-kept-phone');
    const hash0 = await page.evaluate(() => window.valley.sim.hash());
    await page.click('#sd-pic [data-act="replay"]');
    await page.waitForFunction(() => window.valley.W.replaying && !document.querySelector('#replaybar').hidden, null, { timeout: 60000 });
    await sleep(1500);
    const rp = await page.evaluate(() => ({ bar: document.querySelector('#replaybar').innerText.replace(/\s+/g, ' '), show: document.body.dataset.show, tab: document.body.dataset.tab }));
    check('replay: the moment plays on the picture, with a way back to now', rp.show === 'stage' && /Replay/i.test(rp.bar) && /Back to now/.test(rp.bar), rp.bar.slice(0, 90));
    await shot('replay-phone');
    await page.waitForFunction(() => window.valley.moments.stills.length > 0, null, { timeout: 60000 }).catch(() => {});
    await page.click('#replaybar [data-act="stopReplay"]');
    await page.waitForFunction(() => !window.valley.W.replaying && !window.valley.moments.playing, null, { timeout: 20000 });
    await settle(400);
    const after = await page.evaluate(() => ({ hash: window.valley.sim.hash(), stills: window.valley.moments.stills.length }));
    check('replay: the valley is as it was (the same hash), and a real still of the moment was kept', after.hash === hash0 && after.stills > 0, `${after.stills} stills`);
    await page.click('#tabs [data-v="stories"]'); await settle(900);
    await page.evaluate((k) => { const c = [...document.querySelectorAll('#panel .story')].find((e) => e.dataset.key === k); c.querySelector('.cardbtn').click(); }, key);
    await page.waitForFunction(() => document.querySelector('#sd-pic .still'), null, { timeout: 10000 }).catch(() => {}); await sleep(5000);
    const s3 = await page.evaluate(() => { const s = document.querySelector('#sd-pic .still'); return { still: !!s, img: s ? /^url\("?blob:/.test(s.style.backgroundImage) : false }; });
    check('story: its snapshot is the real still', s3.still && s3.img, '');
    await look('story with still'); await shot('story-still-phone');
  }

  // --- tales ---
  await page.click('#tabs [data-v="tales"]'); await settle();
  const tl = await page.evaluate(() => ({ legends: document.querySelectorAll('#panel [data-act="legend"]').length, ways: document.querySelectorAll('#panel [data-act="custom"]').length, real: window.valley.sim.S.tales.filter((t) => !t.lost).length }));
  check('tales: legends and village ways from the lore', tl.legends > 0 && tl.legends === Math.min(80, tl.real) && tl.ways > 0, `${tl.legends} legends, ${tl.ways} ways`);
  await look('tales'); await shot('tales-phone');
  await page.click('#panel [data-act="legend"]'); await settle();
  const lg = await page.evaluate(() => document.querySelector('#panel').innerText.replace(/\s+/g, ' '));
  check('tales: a legend says what truly happened and how it is told now', /What truly happened|As it came here/.test(lg) && /How most tell it now|Who tells it/.test(lg), lg.slice(0, 120));
  await look('legend'); await shot('legend-phone');
  await page.goBack(); await settle();
  await page.click('#panel [data-act="custom"]'); await settle();
  check('tales: a village way says how it began, and why', /Who keeps it/.test(await page.evaluate(() => document.querySelector('#panel').innerText)), '');
  await look('custom'); await shot('custom-phone');

  // --- time let pass is lived in the worker, not in the page's frames ---
  await page.click('#tabs [data-v="valley"]'); await settle(300);
  await page.evaluate(() => {
    const A = window.valley, W = A.W, fork = A.sim.fork(), from = A.sim.ms(), t0 = performance.now();
    const seen = { frames: 0, worst: 0, catching: false, bar: '' }; let last = t0, on = true;
    const raf = () => { const n = performance.now(); seen.worst = Math.max(seen.worst, n - last); last = n; seen.frames++; seen.catching ||= W.catching; if (W.catching && !seen.bar) seen.bar = document.querySelector('#replaybar').hidden ? '' : document.querySelector('#replaybar').innerText.replace(/\s+/g, ' '); if (on) requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
    window.__day = new Promise((done) => { const off = W.on('skip', (e) => { if (e.on) return; off(); on = false; const ms = A.sim.ms(), hash = A.sim.hash(), took = performance.now() - t0; while (fork.ms() < ms) fork.stepMs(Math.min(60000, ms - fork.ms())); done({ ...seen, took, lived: ms - from, same: fork.hash() === hash, stopped: !!e.stopped }); }); });
    W.pass(24, { secs: 0, label: 'A day' }); A.drawTime();
  });
  const day = await page.evaluate(() => window.__day);
  check('ahead: a day let pass is lived in the worker while the page goes on drawing', day.catching && /Skipping ahead/i.test(day.bar) && /Stop here/.test(day.bar) && day.frames >= 5 && day.worst < 1500 && day.lived === 86400000, `${(day.took / 1000).toFixed(1)} s; ${day.frames} frames meanwhile, the longest wait ${Math.round(day.worst)} ms; "${day.bar.slice(0, 60)}"`);
  check('ahead: it comes out the very world the page would have lived (the same hash as a copy lived here)', day.same && !day.stopped, '');
  await shot('skip-phone');
  const yr = await page.evaluate(async () => {
    const A = window.valley, W = A.W, from = A.sim.ms();
    W.pass(24 * 365, { label: 'A year' }); A.drawTime();
    for (let i = 0; i < 100 && !(W.catching && W.skipAt() > from + 3600000); i++) await new Promise((r) => setTimeout(r, 100));
    const mid = { catching: W.catching, at: W.skipAt() - from, bar: document.querySelector('#replaybar').innerText.replace(/\s+/g, ' ') };
    document.querySelector('#replaybar [data-act="stopSkip"]').click(); await new Promise((r) => setTimeout(r, 400));
    return { ...mid, skip: !!W.state.skip, still: W.catching, lived: A.sim.ms() - from, hidden: document.querySelector('#replaybar').hidden };
  });
  check('ahead: a year let pass runs there too, says how far it has got, and "Stop here" stops it', yr.catching && yr.at > 3600000 && /%/.test(yr.bar) && !yr.skip && !yr.still && yr.hidden && yr.lived >= 0 && yr.lived < 365 * 86400000, `${(yr.at / 86400000).toFixed(1)} days in when stopped; the valley stands ${(yr.lived / 86400000).toFixed(2)} days on; "${yr.bar.slice(0, 50)}"`);

  // --- away: three days, and the followed person dies in them ---
  await page.evaluate(() => { const A = window.valley; window.__away = { worker: false }; A.W.on('skip', (e) => { if (e.on && e.k.away) setTimeout(() => { window.__away.worker = A.W.catching; }, 200); }); });
  await page.evaluate((id) => { const A = window.valley, S = A.sim.S, p = S.people.find((q) => q.id === id); p.born -= (150 - p.age) * A.read.YEAR; p.age = 150; A.W.state.away = true; A.W.setRate(1); A.W.awayFor(3 * 86400000); }, who.id);
  const t0 = Date.now();
  await page.waitForFunction(() => !document.querySelector('#away').hidden, null, { timeout: 420000, polling: 250 });
  const ban = await page.evaluate((id) => ({ text: document.querySelector('#away').innerText.replace(/\s+/g, ' '), dead: !!window.valley.sim.S.dead[id], recap: document.querySelector('#recap').classList.contains('on') }), who.id);
  check('away: a banner is offered (and nothing opens by itself); the followed person died meanwhile', ban.dead && !ban.recap && /While you were away/.test(ban.text) && /about who you follow/.test(ban.text), `${ban.text} [lived in ${((Date.now() - t0) / 1000).toFixed(0)} s]`);
  check('away: the time away was lived in the worker', await page.evaluate(() => window.__away.worker), '');
  await page.evaluate(() => window.valley.W.setRate(0)); await settle(300);
  await look('away banner'); await shot('away-banner-phone');
  await page.click('#away'); await settle(700);
  const mem = await page.evaluate(() => ({ on: document.querySelector('#recap').classList.contains('on'), mem: document.querySelector('#recap').classList.contains('mem'), text: document.querySelector('#recap .txt').innerText.replace(/\s+/g, ' '), next: document.querySelectorAll('#recap .txt [data-act="follow"]').length, tree: !!document.querySelector('#recap [data-to="tree"]'), inside: document.querySelector('#recap').contains(document.activeElement), shot: (document.querySelector('#rc-shot') || {}).innerText || '' }));
  check('away: the memorial card comes first, with how and why, and somebody to follow next', mem.on && mem.mem && mem.text.includes(`${who.name} has died.`) && /How, and why/i.test(mem.text) && (mem.next >= 1 || mem.tree) && /You follow/.test(mem.text), mem.text.slice(0, 200));
  check('away: the card shows the moment\'s picture, or says honestly that none was kept', /No picture|moment was kept/.test(mem.shot) || await page.evaluate(() => !!document.querySelector('#rc-shot .still')), mem.shot.replace(/\s+/g, ' ').slice(0, 90));
  await look('memorial'); await shot('away-memorial-phone');
  if (mem.next) { await page.click('#recap .txt [data-act="follow"]'); await settle(200); check('away: "follow someone next" follows them', await page.evaluate(() => document.querySelector('#recap .txt [data-act="follow"]').getAttribute('aria-pressed') === 'true' && window.valley.follows.list.length >= 2), ''); }
  let slides = 0, sawStory = false;
  for (; slides < 20; slides++) { const end = await page.evaluate(() => !!document.querySelector('#recap .end')); if (end) break; await page.click('#recap .txt [data-act="recapNext"]'); await settle(250); if (!sawStory && await page.evaluate(() => !!document.querySelector('#recap .frame.story'))) { sawStory = true; await shot('away-story-phone'); } await look('catch-up'); }
  const end = await page.evaluate(() => document.querySelector('#recap .txt').innerText.replace(/\s+/g, ' '));
  check('away: it ends "You\'re all caught up"', /You're all caught up/.test(end), `${slides} cards; ${end.slice(0, 110)}`);
  await shot('away-end-phone');
  await page.click('#recap .rhead [data-act="recapClose"]'); await settle();
  check('away: closed, the banner is gone and the picture is back', await page.evaluate(() => !document.querySelector('#recap').classList.contains('on') && document.querySelector('#away').hidden && document.body.dataset.show === 'stage'), '');
  // the dead person's page: a memorial, and the tree still opens
  await page.evaluate((id) => window.valley.acts.person({ dataset: { id } }), who.id); await settle();
  const dp = await page.evaluate(() => document.querySelector('#panel').innerText.replace(/\s+/g, ' '));
  check('person: the page of the dead is a memorial (when, of what, why)', /In memory/i.test(dp) && /Died /.test(dp), dp.slice(0, 160));
  await look('memorial page'); await shot('person-dead-phone');

  // --- you: text size, movement, battery, theme, account ---
  await page.click('#tabs [data-v="valley"]'); await settle(300);
  await page.click('#youbtn'); await settle();
  const you0 = await page.evaluate(() => ({ t: document.querySelector('#panel').innerText.replace(/\s+/g, ' '), fs: parseFloat(getComputedStyle(document.body).fontSize) }));
  check('you: text size, Less movement, Save battery, theme, the account optional, privacy', /Text size/.test(you0.t) && /Less movement/.test(you0.t) && /Save battery/.test(you0.t) && /Colours/.test(you0.t) && /No account is needed/.test(you0.t) && /Privacy/.test(you0.t) && you0.fs >= 16, `body text ${you0.fs}px`);
  await look('you'); await shot('you-phone');
  const sizes = [];
  for (const k of ['l', 'xl']) { await page.click(`#panel [data-act="text"][data-v="${k}"]`); await settle(200); sizes.push(await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize))); await look(`text ${k}`); }
  check('you: Large and Largest make the text larger, and nothing scrolls sideways', sizes[0] > you0.fs && sizes[1] > sizes[0], `${you0.fs} -> ${sizes.join(' -> ')} px`);
  await shot('you-largest-phone');
  await page.click('#tabs [data-v="people"]'); await settle(); await look('people, largest text'); await shot('people-largest-phone');
  await page.click('#tabs [data-v="stories"]'); await settle(); await look('stories, largest text');
  await page.click('#tabs [data-v="valley"]'); await settle(); await look('valley, largest text'); await shot('valley-largest-phone');
  await page.click('#youbtn'); await settle();
  await page.click('#panel [data-act="text"][data-v="n"]'); await settle(150);
  const contrast = () => page.evaluate(() => {
    const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number), f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const probe = (v) => { const e = document.createElement('i'); e.style.color = `var(${v})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };
    const bg = probe('--bg'), sf = probe('--surface'), s2 = probe('--surface2');
    return { ink: ratio(probe('--ink'), bg), ink2: Math.min(ratio(probe('--ink2'), bg), ratio(probe('--ink2'), sf), ratio(probe('--ink2'), s2)), ember: Math.min(ratio(probe('--ember'), bg), ratio(probe('--ember'), sf)), theme: document.documentElement.dataset.theme, bg };
  });
  await page.click('#panel [data-act="theme"][data-v="light"]'); await settle(200); const cl = await contrast();
  await page.click('#panel [data-act="theme"][data-v="dark"]'); await settle(200); const cd = await contrast();
  check('you: the theme changes, and ink on paper is 4.5:1 or more in both', cl.theme === 'light' && cd.theme === 'dark' && cl.bg !== cd.bg && [cl, cd].every((c) => c.ink >= 4.5 && c.ink2 >= 4.5 && c.ember >= 4.5), `light ${cl.ink.toFixed(1)}/${cl.ink2.toFixed(1)}/${cl.ember.toFixed(1)}, dark ${cd.ink.toFixed(1)}/${cd.ink2.toFixed(1)}/${cd.ember.toFixed(1)} (ink/soft ink/ember)`);
  await shot('you-dark-phone');
  await page.click('#tabs [data-v="stories"]'); await settle(); await shot('stories-dark-phone');
  await page.click('#tabs [data-v="valley"]'); await settle(300); await page.click('#youbtn'); await settle();
  await page.click('#panel [data-act="pref"][data-k="still"]'); await settle(200);
  await page.click('#panel [data-act="pref"][data-k="battery"]'); await settle(400);
  const pr = await page.evaluate(() => ({ still: document.documentElement.classList.contains('still'), sw: [...document.querySelectorAll('#panel [data-act="pref"]')].map((b) => b.getAttribute('aria-checked')).join(','), step: window.valley.W.look.state.step ?? window.valley.W.look.state.rung, kept: localStorage.getItem('emberwick-valley-prefs') }));
  check('you: Less movement and Save battery switch on, and are remembered', pr.still && /^true,true/.test(pr.sw) && /"still":true/.test(pr.kept) && /"battery":true/.test(pr.kept), `switches ${pr.sw}; picture step ${pr.step}`);
  await page.click('#panel [data-act="pref"][data-k="battery"]'); await page.click('#panel [data-act="pref"][data-k="still"]'); await page.click('#panel [data-act="theme"][data-v="auto"]'); await settle(200);

  // --- name tags: switched on in Settings ---
  await page.click('#panel [data-act="pref"][data-k="tags"]'); await settle(300);
  const tagPref = await page.evaluate(() => ({ sw: document.querySelector('#panel [data-act="pref"][data-k="tags"]').getAttribute('aria-checked'), kept: /"tags":true/.test(localStorage.getItem('emberwick-valley-prefs')) }));
  await page.click('#tabs [data-v="valley"]'); await settle(300);
  // (somebody out of doors, in the middle of the picture: the valley is lived on an hour at a time until somebody is)
  await page.evaluate(() => { const A = window.valley, out = () => A.sim.S.people.find((q) => !q.gone && !q.in && !q.asleep && q.age >= 6); A.W.setRate(0); for (let i = 0; i < 24 && !out(); i++) A.W.stepBy(3600000); const p = out(); if (p) { const at = A.sim.pos(p); A.W.focusOn(at[0], at[1]); } });
  await page.waitForFunction(() => document.querySelectorAll('#tags .tag').length > 0, null, { timeout: 30000, polling: 200 }).catch(() => {}); await settle(600);
  const tg = await page.evaluate(() => {
    const A = window.valley, S = A.sim.S, st = document.querySelector('#stage').getBoundingClientRect(), shown = new Map();
    A.W.eachShown((id, x, z) => shown.set(id, A.W.screenOf(x, 0, z).slice()));
    const tags = [...document.querySelectorAll('#tags .tag')].map((t) => { const p = S.people.find((q) => q.id === +t.dataset.id), r = t.querySelector('span').getBoundingClientRect(), s = shown.get(+t.dataset.id) || [-999, -999]; return { id: +t.dataset.id, name: t.textContent, real: p ? p.name : '', full: p ? `${p.name} ${p.family}` : '', dx: Math.abs(r.left + r.width / 2 - s[0]), dy: r.top - s[1], inside: r.left >= st.left - 40 && r.right <= st.right + 40 && r.top >= st.top && r.bottom <= st.bottom, h: t.getBoundingClientRect().height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; });
    return { hidden: document.querySelector('#tags').hidden, tags };
  });
  check('tags: switched on in Settings (and remembered), each name lies under its own person', tagPref.sw === 'true' && tagPref.kept && !tg.hidden && tg.tags.length > 0 && tg.tags.every((t) => t.name === t.real && t.dx < 8 && t.dy > -2 && t.dy < 24 && t.inside && t.h >= 44), `${tg.tags.length} tags: ${tg.tags.slice(0, 4).map((t) => `${t.name} (${t.dx.toFixed(0)}, ${t.dy.toFixed(0)} px)`).join(', ')}`);
  await look('tags'); await shot('tags-phone');
  if (tg.tags.length) {
    await page.touchscreen.tap(tg.tags[0].cx, tg.tags[0].cy); await settle(600);
    const pk = await page.evaluate(() => ({ on: document.querySelector('#sheet').classList.contains('on'), title: document.querySelector('#sh-title').textContent }));
    check('tags: a tap on a name opens that person', pk.on && pk.title === tg.tags[0].full, `"${pk.title}"`);
    await page.keyboard.press('Escape'); await settle();
  }
  await page.click('#youbtn'); await settle();
  await page.click('#panel [data-act="pref"][data-k="tags"]'); await settle(300);
  await page.click('#tabs [data-v="valley"]'); await settle(500);
  check('tags: switched off, they are gone', await page.evaluate(() => document.querySelector('#tags').hidden && document.querySelectorAll('#tags .tag').length === 0), '');

  // --- the years closed: a year two years gone is kept as it read, its lines let go (sealed here at once, as at a new year) ---
  await page.click('#tabs [data-v="stories"]'); await settle();
  await page.click('#panel [data-act="annals"]'); await settle(600);
  const before1 = await page.evaluate(() => { const A = window.valley.sim; A.story.annals(); const a = A.story.annal(1); A.C.seal({ now: true }); return { name: a.name, says: a.says, n: a.top.length, sealed: A.S.annals.length }; });
  await settle(1200);
  await page.click('#panel [data-act="year"][data-y="1"]'); await settle(600);
  const y1 = await page.evaluate(() => ({ h: document.querySelector('#panel h1').textContent, says: (document.querySelector('#panel .quote') || {}).textContent || '', kept: document.querySelectorAll('#panel .story.kept').length, note: [...document.querySelectorAll('#panel .note')].map((n) => n.textContent).join(' ') }));
  check('years: a closed year reads as it did, its stories kept', before1.sealed > 0 && y1.h.toLowerCase() === before1.name.toLowerCase() && y1.says === before1.says && y1.kept === before1.n && /is closed/.test(y1.note), `${before1.sealed} years closed; "${y1.h}", ${y1.kept} stories kept`);
  await look('closed year'); await shot('year-closed-phone');
  await page.goBack(); await settle();

  const out = [...hosts].filter((h) => h !== 'localhost' && h !== '127.0.0.1');
  check('phone: nothing is asked of any host but this machine (sharing only writes a link)', out.length === 0, out.join(', ') || [...hosts].join(', '));
  check('phone: nothing scrolls sideways at 375 px, anywhere', sideways.length === 0, sideways.slice(0, 4).join(' ; ') || 'every page, sheet and card looked at');
  check('phone: every button and link is 44 px or more', smalls.length === 0, smalls.slice(0, 4).join(' ; ') || 'every page, sheet and card looked at');
  check('phone: no page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
  await ctx.close();
}

async function desk(browser) {
  const { ctx, page, errors, side, shot, settle } = await open(browser, 'dk');
  const lay = await page.evaluate(() => { const r = (s) => { const e = document.querySelector(s), b = e.getBoundingClientRect(); return { x: Math.round(b.left), w: Math.round(b.width), shown: getComputedStyle(e).display !== 'none' }; }; return { tabs: r('#tabs'), stage: r('#stage'), panel: r('#panel'), h1: (document.querySelector('#panel h1') || {}).textContent }; });
  check('desk: the rail, the picture and a page side by side', lay.tabs.x === 0 && lay.tabs.w < 120 && lay.stage.shown && lay.panel.shown && lay.stage.x >= lay.tabs.w && lay.panel.x >= lay.stage.x + lay.stage.w - 1 && lay.h1 === 'Stories', `rail ${lay.tabs.w}, picture ${lay.stage.w}, page ${lay.panel.w} (${lay.h1})`);
  const dc = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), c = r('#picture'); return { left: c.left, right: c.right, top: c.top, rail: r('#tabs').right, panel: r('#panel').left, bar: r('#bar').bottom, w: document.querySelector('#picture').width, h: document.querySelector('#picture').height }; });
  check('desk: the picture is drawn only beside the rail, under the bar, up to the page', dc.left >= dc.rail - 8 && dc.right <= dc.panel + 8 && dc.top >= dc.bar - 8, `${dc.w}x${dc.h} canvas from ${Math.round(dc.left)} to ${Math.round(dc.right)} px; the rail ends at ${Math.round(dc.rail)}, the page begins at ${Math.round(dc.panel)}`);
  await shot('valley-desk');
  await page.click('#mapbtn'); await settle(700); await shot('map-desk');
  check('desk: the map opens', await page.evaluate(() => document.querySelector('#sheet').classList.contains('on') && document.querySelectorAll('#mapmarks .mk.v').length >= 2), '');
  await page.keyboard.press('Escape'); await settle();
  const bad = [];
  for (const t of ['people', 'tales', 'stories']) { await page.click(`#tabs [data-v="${t}"]`); await settle(); const s = await side(); if (s.length) bad.push(`${t}: ${s.join(',')}`); if (!(await page.evaluate(() => getComputedStyle(document.querySelector('#stage')).display !== 'none'))) bad.push(`${t}: the picture is hidden`); await shot(`${t}-desk`); }
  check('desk: every place keeps the picture in view, nothing scrolls sideways', bad.length === 0, bad.join(' ; ') || 'people, tales, stories');
  await page.click('#tabs [data-v="people"]'); await settle();
  await page.click('#pl-rows .rowlink'); await settle();
  check('desk: a person\'s page opens beside the picture', await page.evaluate(() => /Right now/i.test(document.querySelector('#panel').innerText) && getComputedStyle(document.querySelector('#stage')).display !== 'none'), '');
  await shot('person-desk');
  await page.click('#panel [data-act="tree"]'); await settle(700);
  check('desk: the family tree opens', await page.evaluate(() => !document.querySelector('#tree').hidden && document.querySelectorAll('#tnodes .tn').length >= 1), '');
  await shot('tree-desk');
  await page.keyboard.press('Escape'); await settle();
  await page.click('#tabs [data-v="powers"]'); await settle(); await shot('powers-desk');
  await page.keyboard.press('Escape'); await settle();
  check('desk: no page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
  await ctx.close();
}

// the shared valley, with no server to reach: the page says so and offers My valley
async function sharedDown(browser) {
  const ctx = await browser.newContext(SIZES.ph), page = await ctx.newPage(), errors = []; await ctx.addInitScript(SEEN);
  page.on('pageerror', (e) => errors.push(`${e.message}${((e.stack || '').split('\n')[1] || '').replace(/^\s+at/, ' at').replace(/http:\/\/localhost:\d+/, '')}`));
  let loads = 0; page.on('load', () => { loads++; });
  await page.goto(`http://localhost:${server.address().port}/valley.html?server=ws://localhost:9&look=6`);
  await page.waitForFunction(() => /My valley/.test(document.querySelector('#loadacts').textContent) || (window.valley && window.valley.W && !document.body.classList.contains('loading')), null, { timeout: 60000 }).catch(() => {});
  const st = await page.evaluate(() => ({ sw: [...document.querySelectorAll('.seg [data-act="valley"]')].map((b) => b.getAttribute('aria-pressed')).join(','), msg: document.querySelector('#loadmsg').textContent, offer: document.querySelector('#loadacts').textContent, loading: document.body.classList.contains('loading') }));
  check('shared: it opens first; with the server out of reach the page says so and offers My valley', st.sw === 'true,false' && (!st.loading || /My valley/.test(st.offer)), `"${st.msg}" [${st.offer}] switch ${st.sw}`);
  await page.screenshot({ path: path.join(OUT, 'VX-shared-unreachable-phone.png') });
  // My valley is opened from there in place: the page is not loaded again
  const ready = () => page.waitForFunction(() => window.valley && window.valley.W && window.valley.moments && !document.body.classList.contains('loading'), null, { timeout: 180000, polling: 100 });
  await page.waitForFunction(() => /My valley/.test(document.querySelector('#loadacts').textContent), null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => { window.__same = 1; });
  await page.click('#loadacts [data-act="valley"]'); await ready(); await sleep(1500);
  const m1 = await page.evaluate(() => { const A = window.valley; return { same: window.__same, shared: A.W.shared, sw: [...document.querySelectorAll('.seg [data-act="valley"]')].map((b) => b.getAttribute('aria-pressed')).join(','), seed: A.sim.S.seed, ms: A.sim.ms(), people: A.sim.S.people.length, pill: document.querySelector('#timepill').textContent.trim(), keeper: !!A.W.keeper, key: A.valleyKey }; });
  check('switch: with the shared valley out of reach, My valley opens in place (the page is not loaded again)', m1.same === 1 && loads === 1 && m1.shared === false && m1.sw === 'false,true' && m1.people > 0 && m1.keeper && /^m/.test(m1.key), `seed ${m1.seed}, ${m1.people} people, "${m1.pill}"`);
  await page.screenshot({ path: path.join(OUT, 'VX-switch-mine-phone.png') });
  // and the shared valley is asked for again in place: the veil, the switch moved at once, My valley still offered
  await page.click('#bar [data-act="valley"][data-v="shared"]');
  await page.waitForFunction(() => document.body.classList.contains('loading') && /My valley/.test(document.querySelector('#loadacts').textContent), null, { timeout: 60000, polling: 100 }).catch(() => {});
  const f1 = await page.evaluate(() => ({ loading: document.body.classList.contains('loading'), sw: [...document.querySelectorAll('.seg [data-act="valley"]')].map((b) => b.getAttribute('aria-pressed')).join(','), msg: document.querySelector('#loadmsg').textContent, offer: document.querySelector('#loadacts').textContent, veil: getComputedStyle(document.querySelector('#veil')).display }));
  check('switch: asking for the shared valley shows the veil and moves the switch at once; out of reach, it says so and offers My valley', f1.loading && f1.veil !== 'none' && f1.sw === 'true,false' && /My valley/.test(f1.offer) && f1.msg.length > 10, `"${f1.msg}"`);
  await page.screenshot({ path: path.join(OUT, 'VX-switch-finding-phone.png') });
  await page.click('#loadacts [data-act="valley"]'); await ready(); await sleep(800);
  const m2 = await page.evaluate(() => { const A = window.valley; return { same: window.__same, shared: A.W.shared, sw: [...document.querySelectorAll('.seg [data-act="valley"]')].map((b) => b.getAttribute('aria-pressed')).join(','), seed: A.sim.S.seed, ms: A.sim.ms(), pref: JSON.parse(localStorage.getItem('emberwick-valley-prefs')).valley, arrive: document.querySelector('#picture').classList.contains('arrive') }; });
  check('switch: back to My valley, it is the same valley where it was left, and nothing was loaded again', m2.same === 1 && loads === 1 && m2.shared === false && m2.sw === 'false,true' && m2.seed === m1.seed && m2.ms >= m1.ms && m2.pref === 'mine' && m2.arrive, `${m1.ms} -> ${m2.ms} ms`);
  check('shared: no page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
  await ctx.close();
}

// My valley, kept: a new valley is made on the first visit, kept in this browser, and is there again on the next; the
// old page opens the same one (the same slot, the same note)
async function mine(browser) {
  const ctx = await browser.newContext(SIZES.ph), page = await ctx.newPage(), errors = []; await ctx.addInitScript(SEEN);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const base = `http://localhost:${server.address().port}`, ready = () => page.waitForFunction(() => window.valley && window.valley.W && window.valley.moments && !document.body.classList.contains('loading'), null, { timeout: 180000, polling: 100 });
  await page.goto(`${base}/valley.html?valley=mine&look=6`); await ready(); await sleep(2500);
  const a = await page.evaluate(async () => { const A = window.valley, p = A.sim.S.people[0]; A.follows.toggle('person', p.id); await A.W.keep(); return { seed: A.sim.S.seed, ms: A.sim.ms(), kept: A.W.kept, who: p.id, keeper: !!A.W.keeper, sw: [...document.querySelectorAll('.seg [data-act="valley"]')].map((b) => b.getAttribute('aria-pressed')).join(',') }; });
  check('mine: My valley on the phone is a new valley of its own, with a keeper', a.keeper && !a.kept && a.sw === 'false,true' && a.ms > 0, `seed ${a.seed}`);
  await page.reload(); await ready(); await sleep(1000);
  const b = await page.evaluate((who) => { const A = window.valley; return { seed: A.sim.S.seed, ms: A.sim.ms(), kept: !!A.W.kept, fol: A.follows.has('person', who), said: document.querySelector('#said').textContent, people: A.sim.S.people.map((p) => p.name).join(',') }; }, a.who);
  check('mine: opened again, it is the same valley, later, and who was followed is still followed', b.kept && b.seed === a.seed && b.ms >= a.ms && b.fol && /Welcome back/.test(b.said), `${a.ms} -> ${b.ms} ms; "${b.said.slice(0, 60)}"`);
  await page.screenshot({ path: path.join(OUT, 'VX-mine-kept-phone.png') });
  await page.evaluate(() => window.valley.W.keep());
  await page.goto(`${base}/saga.html?look=6`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  const c = await page.evaluate(() => { const S = (window.saga.testDoor || window.saga).sim.S; return { seed: S.seed, ms: S.ms, people: S.people.map((p) => p.name).join(',') }; });
  check('mine: the old page opens the same valley, where this page left it', c.seed === a.seed && c.ms >= b.ms && c.people === b.people, `${b.ms} -> ${c.ms} ms`);
  // back on this page: the valley the old page last had is opened (not held as a newer page's); then links to a person
  // and to a story of it open them
  await page.goto(`${base}/valley.html?valley=mine&look=6`); await ready(); await sleep(800);
  const d = await page.evaluate(async () => {
    const A = window.valley; A.W.setRate(0);
    for (let i = 0; i < 12 && !A.sim.story.stories('all').stories.length; i++) A.W.stepBy(6 * 3600000);
    const st = A.sim.story.stories('all').stories[0], p = A.sim.S.people[0]; A.W.touched(); await A.W.keep();
    return { held: A.W.heldWhy, kept: !!A.W.kept, seed: A.sim.S.seed, key: st ? st.key : '', text: st ? st.text : '', who: p.id, name: p.name };
  });
  check('mine: back from the old page, the same valley opens here again (it is not held as a newer page\'s)', d.kept && !d.held && d.seed === a.seed, d.held || `seed ${d.seed}`);
  await page.goto(`${base}/valley.html?valley=mine&look=6&person=${d.who}`); await ready(); await sleep(800);
  check('share: a link to a person opens that person', await page.evaluate((n) => document.body.dataset.show === 'panel' && (document.querySelector('#panel h1') || {}).textContent === n, d.name), d.name);
  if (d.key) {
    await page.goto(`${base}/valley.html?valley=mine&look=6&story=${encodeURIComponent(d.key)}`); await ready(); await sleep(800);
    const ls = await page.evaluate(() => (document.querySelector('#panel .story h2') || {}).textContent || '');
    check('share: a link to a story opens that story', ls === d.text && d.text.length > 5, `"${ls.slice(0, 80)}"`);
    await page.screenshot({ path: path.join(OUT, 'VX-link-story-phone.png') });
  } else check('share: a link to a story opens that story', false, 'the new valley wrote no story in three days');
  await page.goto(`${base}/valley.html?valley=mine&look=6&story=nothing:0`); await ready(); await sleep(600);
  check('share: a link to a story that is not on record says so', /not on record/.test(await page.evaluate(() => document.querySelector('#toasts').textContent)), '');
  check('mine: no page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
  await ctx.close();
}

// the shared valley, live, from a local server (wrangler dev, as test/page/SV.cjs runs it): skipped where the server's
// wrangler is not installed
async function live(browser) {
  let lib = null; try { if (fs.existsSync(path.join(root, 'server/node_modules/wrangler'))) lib = await import(path.join(root, 'server/test/lib.mjs')); } catch { /* none */ }
  if (!lib) { console.log('SKIP  live: the server\'s wrangler is not installed (server/node_modules)'); return; }
  const srv = await lib.start({ vars: { LEAD_DAYS: '150', TICK_MS: '2000', ACCOUNT_PEPPER: require('crypto').randomBytes(32).toString('hex') } });
  try {
    const ctx = await browser.newContext(SIZES.ph), page = await ctx.newPage(), errors = [], hosts = new Set(); await ctx.addInitScript(SEEN);
    let loads = 0; page.on('load', () => { loads++; });
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', (r) => hosts.add(new URL(r.url()).hostname)); page.on('websocket', (ws) => hosts.add(new URL(ws.url()).hostname));
    const url = `http://localhost:${server.address().port}/valley.html?server=${encodeURIComponent(`ws://127.0.0.1:${srv.port}`)}`;
    const ready = () => page.waitForFunction(() => window.valley && window.valley.W && window.valley.follows && window.valley.moments && !document.body.classList.contains('loading') && window.valley.W.sharedNow.st === 'live', null, { timeout: 420000, polling: 250 });
    await page.goto(url);
    const grow = await page.waitForFunction(() => /My valley/.test(document.querySelector('#loadacts').textContent) && document.querySelector('#loadmsg').textContent, null, { timeout: 60000, polling: 100 }).then((h) => h.jsonValue()).catch(() => null);
    check('live: while the server readies the valley the page says so, and offers My valley', !!grow, grow || 'the valley was ready at once');
    await page.screenshot({ path: path.join(OUT, 'VX-shared-growing-phone.png') });
    await ready(); await sleep(5000);
    const st = await page.evaluate(() => { const A = window.valley; return { sw: [...document.querySelectorAll('.seg [data-act="valley"]')].map((b) => b.getAttribute('aria-pressed')).join(','), live: document.querySelector('#livepill').hidden ? '' : document.querySelector('#livepill').innerText.replace(/\s+/g, ' '), people: A.sim.S.people.length, now: document.querySelector('#now').hidden ? '' : document.querySelector('#now').innerText.replace(/\s+/g, ' '), rate: A.W.state.rate }; });
    check('live: the shared valley opens first, Live, with how many are watching', st.sw === 'true,false' && /Live/.test(st.live) && /\d+ watching/.test(st.live) && st.people > 0, `${st.live}; ${st.people} people; "${st.now.slice(0, 70)}"`);
    await page.screenshot({ path: path.join(OUT, 'VX-shared-live-phone.png') });
    await page.click('#timepill'); await sleep(500);
    const tm = await page.evaluate(() => ({ speeds: document.querySelectorAll('#sheet .speed button').length, text: document.querySelector('#sh-body').innerText.replace(/\s+/g, ' ') }));
    check('live: its time control explains real time, and has no speeds', tm.speeds === 0 && /Eastern Time/.test(tm.text) && /watching/.test(tm.text), tm.text.slice(0, 140));
    await page.screenshot({ path: path.join(OUT, 'VX-shared-time-phone.png') });
    await page.keyboard.press('Escape'); await sleep(400);
    await page.waitForFunction(() => !document.querySelector('#inflbtn').hidden && /\d/.test(document.querySelector('#inflbtn').textContent), null, { timeout: 30000 }).catch(() => {});
    const ic = await page.evaluate(() => ({ text: document.querySelector('#inflbtn').textContent.trim(), right: document.querySelector('#inflbtn').getBoundingClientRect().right, you: document.querySelector('#youbtn').getBoundingClientRect().right, w: innerWidth, sw: document.documentElement.scrollWidth }));
    check('live: the top bar shows the Influence counter (3 free for visiting today), and fits a phone', /3/.test(ic.text) && ic.right <= ic.you && ic.sw <= ic.w, `"${ic.text}" ${ic.sw}/${ic.w}`);
    await page.click('#tabs [data-v="powers"]'); await sleep(800);
    const pw = await page.evaluate(() => ({ text: document.querySelector('#sh-body').innerText.replace(/\s+/g, ' '), tiles: document.querySelectorAll('#sheet button.ptile').length, costs: document.querySelectorAll('#sheet button.ptile .cost').length, purse: !!document.querySelector('#sheet .ipurse') }));
    check('live: the powers show what each costs in Influence, and how much you have', pw.tiles === 11 && pw.costs === 11 && pw.purse && /3 Influence/.test(pw.text), pw.text.slice(0, 110));
    await page.screenshot({ path: path.join(OUT, 'VX-shared-powers-phone.png') });
    await page.keyboard.press('Escape'); await sleep(400);
    // follow somebody: kept in this browser; then the optional account takes it along
    await page.click('#tabs [data-v="people"]'); await sleep(500);
    const id = await page.evaluate(() => +document.querySelector('#pl-rows .rowlink').dataset.id);
    await page.click('#pl-rows .rowlink'); await sleep(500);
    await page.click('#panel .fbtn[data-kind="person"]'); await sleep(400);
    const f1 = await page.evaluate((id) => ({ has: window.valley.follows.has('person', id), local: localStorage.getItem('emberwick-follows') || '', toast: (document.querySelector('#toasts .toast') || {}).innerText || '' }), id);
    check('live: a follow is kept in this browser, and the account is offered once (never needed)', f1.has && f1.local.includes(`"${id}"`) && /Keep on other devices/.test(f1.toast), f1.toast.replace(/\s+/g, ' '));
    await page.click('#tabs [data-v="valley"]'); await sleep(300); await page.click('#youbtn'); await sleep(500);
    const y0 = await page.evaluate(() => document.querySelector('#yv-acct').innerText.replace(/\s+/g, ' '));
    await page.click('#yv-acct [data-v="start"]');
    const code = await page.waitForFunction(() => { const c = document.querySelector('#ac-code'); return c && c.textContent; }, null, { timeout: 30000 }).then((h) => h.jsonValue()).catch(() => null);
    check('live: an account is optional and nameless: made at a press, it shows a name and a code, once', /don't need an account/.test(y0) && !!code && code.length >= 8, code ? `a code of ${code.length} characters` : await page.evaluate(() => document.querySelector('#yv-acct').innerText));
    await page.screenshot({ path: path.join(OUT, 'VX-account-code-phone.png') });
    await page.click('#yv-acct [data-v="done"]'); await sleep(600);
    const me = await page.evaluate((id) => ({ me: window.valley.follows.account.me, has: window.valley.follows.has('person', id), local: localStorage.getItem('emberwick-follows') }), id);
    check('live: signed in, the follow is the account\'s (and no longer only this browser\'s)', !!me.me && me.has && (me.local === 'null' || me.local === null), me.me ? me.me.name : '');
    await page.reload(); await ready(); await sleep(1500);
    check('live: opened again, the account\'s follow is there', await page.evaluate((id) => window.valley.follows.has('person', id) && !!window.valley.follows.account.me, id), '');
    // the two valleys change places in place: to My valley, back to the shared one, and to My valley again
    const idle = () => page.waitForFunction(() => !document.body.classList.contains('loading') && !window.valley.W.switching, null, { timeout: 180000, polling: 100 });
    const state = () => page.evaluate(() => { const A = window.valley; return { same: window.__same, shared: A.W.shared, sw: [...document.querySelectorAll('.seg [data-act="valley"]')].map((b) => b.getAttribute('aria-pressed')).join(','), seed: A.sim.S.seed, ms: A.sim.ms(), people: A.sim.S.people.length, key: A.valleyKey, live: document.querySelector('#livepill').hidden ? '' : document.querySelector('#livepill').innerText.replace(/\s+/g, ' '), url: location.search, st: A.W.sharedNow.st }; });
    const loads0 = loads; await page.evaluate(() => { window.__same = 1; });
    const s0 = await state();
    await page.click('#bar [data-act="valley"][data-v="mine"]'); await sleep(300); await idle(); await sleep(1200);
    const s1 = await state();
    await page.click('#timepill'); await sleep(500);
    const sp = await page.evaluate(() => document.querySelectorAll('#sheet .speed button').length);
    await page.keyboard.press('Escape'); await sleep(400);
    check('switch: from the live shared valley to My valley in place: its own people, its speeds, its own follows', s1.same === 1 && loads === loads0 && !s1.shared && s1.sw === 'false,true' && /^m/.test(s1.key) && s1.live === '' && sp === 5 && /valley=mine/.test(s1.url) && s1.seed !== s0.seed, `seed ${s1.seed}, ${s1.people} people; the page was loaded ${loads - loads0} more times`);
    await page.screenshot({ path: path.join(OUT, 'VX-switch-live-mine-phone.png') });
    await page.click('#bar [data-act="valley"][data-v="shared"]'); await sleep(300);
    await page.waitForFunction(() => !document.body.classList.contains('loading') && window.valley.W.shared && window.valley.W.sharedNow.st === 'live', null, { timeout: 420000, polling: 250 }); await sleep(3000);
    const s2 = await state();
    check('switch: and back to the shared valley in place: Live again, the account\'s follow still there', s2.same === 1 && loads === loads0 && s2.shared && s2.sw === 'true,false' && /Live/.test(s2.live) && /^s/.test(s2.key) && s2.seed === s0.seed && s2.ms >= s0.ms && await page.evaluate((id) => window.valley.follows.has('person', id), id), `${s2.live}; ${s2.people} people`);
    await page.screenshot({ path: path.join(OUT, 'VX-switch-live-shared-phone.png') });
    await page.click('#bar [data-act="valley"][data-v="mine"]'); await sleep(300); await idle(); await sleep(800);
    const s3 = await state();
    check('switch: My valley again is the valley left, no earlier than it was', s3.same === 1 && loads === loads0 && !s3.shared && s3.seed === s1.seed && s3.ms >= s1.ms, `${s1.ms} -> ${s3.ms} ms`);
    await page.click('#bar [data-act="valley"][data-v="shared"]'); await sleep(300);
    await page.waitForFunction(() => !document.body.classList.contains('loading') && window.valley.W.shared && window.valley.W.sharedNow.st === 'live', null, { timeout: 420000, polling: 250 }); await sleep(1000);
    const out = [...hosts].filter((h) => h !== 'localhost' && h !== '127.0.0.1');
    check('live: nothing is asked of any host but this machine', out.length === 0, out.join(', ') || [...hosts].join(', '));
    check('live: no page errors (and the page\'s CSP refuses nothing)', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
    await ctx.close();
  } finally { await srv.stop(); }
}

// the first visit: three cards at most, Skip on each but the last, shown once
async function intro(browser) {
  const ctx = await browser.newContext(SIZES.ph), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const base = `http://localhost:${server.address().port}/valley.html?seed=7&look=6&rate=0`, ready = () => page.waitForFunction(() => window.valley && window.valley.W && window.valley.moments && !document.body.classList.contains('loading'), null, { timeout: 180000, polling: 100 });
  const card = () => page.evaluate(() => { const el = document.querySelector('#intro'); return { on: !el.hidden, modal: el.getAttribute('aria-modal'), h: (el.querySelector('h2') || {}).textContent || '', text: (el.querySelector('p') || {}).textContent || '', dots: el.querySelectorAll('.idots i').length, at: [...el.querySelectorAll('.idots i')].findIndex((i) => i.classList.contains('on')), btns: [...el.querySelectorAll('button')].map((b) => b.textContent.trim()), small: [...el.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 44).length, inside: el.contains(document.activeElement), wide: document.documentElement.scrollWidth > innerWidth }; });
  await page.goto(base); await ready(); await sleep(600);
  const c1 = await card();
  check('intro: on the first visit a card comes over the valley: a dialog, with Skip', c1.on && c1.modal === 'true' && c1.inside && c1.h.length > 5 && c1.text.length > 30 && c1.dots === 3 && c1.at === 0 && c1.btns.join(',') === 'Skip,Next' && !c1.small && !c1.wide, `"${c1.h}": ${c1.text.slice(0, 70)}`);
  await page.screenshot({ path: path.join(OUT, 'VX-intro-1-phone.png') });
  await page.click('#intro [data-act="introNext"]'); await sleep(450); const c2 = await card();
  await page.screenshot({ path: path.join(OUT, 'VX-intro-2-phone.png') });
  await page.click('#intro [data-act="introNext"]'); await sleep(450); const c3 = await card();
  await page.screenshot({ path: path.join(OUT, 'VX-intro-3-phone.png') });
  check('intro: three cards at most, the last one starts', c2.on && c2.at === 1 && c2.h !== c1.h && c3.on && c3.at === 2 && c3.btns.join(',') === 'Start watching' && !c2.small && !c3.small, `"${c2.h}", "${c3.h}" [${c3.btns.join(', ')}]`);
  await page.click('#intro [data-act="introNext"]'); await sleep(450);
  check('intro: closed, the valley is there', await page.evaluate(() => document.querySelector('#intro').hidden && document.body.dataset.show === 'stage'), '');
  await page.reload(); await ready(); await sleep(600);
  check('intro: it is shown once', !(await card()).on, '');
  await page.goto(`${base}&intro=1`); await ready(); await sleep(600);
  const again = (await card()).on; await page.click('#intro [data-act="introSkip"]'); await sleep(400);
  const skipped = !(await card()).on;
  await page.goto(`${base}&intro=1`); await ready(); await sleep(600);
  await page.keyboard.press('Escape'); await sleep(400);
  check('intro: Skip ends it at the first card, and so does Escape', again && skipped && !(await card()).on, '');
  check('intro: no page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
  await ctx.close();
}

// What a frame costs: the same ten-year world, the same phone, the same picture step, the same spot, live at 1x, on
// saga.html and on valley.html in one browser, taking turns. Each animation frame is timed to the end of its drawing
// (a pixel read back makes the graphics finish). What is compared is the quickest tenth of each side's frames, as
// test/page/R0.cjs compares them (a mean moves by a third on a shared machine).
const TIMER = () => {
  window.__fc = { t: [], on: false, gl: null };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) => raf((now) => { const c = window.__fc, t0 = performance.now(); fn(now); if (c.on) { if (!c.gl) { const cv = document.querySelector('#picture') || document.querySelector('canvas#stage') || document.querySelector('canvas'); c.gl = cv.getContext('webgl2') || cv.getContext('webgl'); c.px = new Uint8Array(4); } c.gl.readPixels(0, 0, 1, 1, c.gl.RGBA, c.gl.UNSIGNED_BYTE, c.px); c.t.push(performance.now() - t0); } });
};
async function cost(browser) {
  const base = `http://localhost:${server.address().port}`, vp = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const stat = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length, k = Math.max(1, Math.floor(n / 10)); return { n, mid: s[n >> 1], best: s.slice(0, k).reduce((x, y) => x + y, 0) / k }; };
  for (const look of [6, 3]) {
    const mk = async (kind) => {
      const ctx = await browser.newContext(vp); await ctx.addInitScript(TIMER); await ctx.addInitScript(SEEN); const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${base}/${kind}.html?seed=7&look=${look}&rate=0`);
      if (kind === 'valley') {
        await page.waitForFunction(() => window.valley && window.valley.W && window.valley.moments && !document.body.classList.contains('loading'), null, { timeout: 180000, polling: 100 });
        await page.evaluate(async () => { const A = window.valley, b = new URL(document.querySelector('link[rel=stylesheet]').href).search, { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/vx/y10')).text(); A.W.setRate(0); A.W.bind(createSim({ state: text })); const v = A.sim.S.villages[0]; A.W.focusOn(v.x, v.z); A.W.setRate(1); });
      } else {
        await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
        await page.evaluate(async () => { const sg = window.saga, b = new URL(document.querySelector('link[rel=stylesheet]').href).search, { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/vx/y10')).text(); sg.panel.fold(); sg.setRate(0); sg.bind(createSim({ state: text })); const S = (sg.testDoor || sg).sim.S, v = S.villages[0]; sg.focusOn(v.x, v.z); sg.setRate(1); });
      }
      await sleep(3000);
      return { ctx, page, kind, errors };
    };
    const pages = [await mk('saga'), await mk('valley')], size = {}, seen = [];
    let best = null;
    for (let tries = 0; tries < 3; tries++) {
      const times = { saga: [], valley: [] };
      for (let round = 0; round < 3; round++) for (const p of pages) {
        await p.page.bringToFront();
        await p.page.evaluate(() => { window.__fc.t = []; window.__fc.on = true; });
        await sleep(5000);
        const r = await p.page.evaluate(() => { const c = window.__fc; c.on = false; const cv = document.querySelector('#picture') || document.querySelector('canvas#stage') || document.querySelector('canvas'); return { t: c.t.slice(3), w: cv.width, h: cv.height }; });
        times[p.kind].push(...r.t); size[p.kind] = [r.w, r.h];
      }
      const a = stat(times.valley), b = stat(times.saga), v = { ratio: a.best / b.best, a, b }; seen.push(v.ratio);
      if (!best || v.ratio < best.ratio) best = v;
      if (v.ratio <= 1.05) break;
    }
    const pv = size.valley[0] * size.valley[1], ps = size.saga[0] * size.saga[1];
    check(`cost, picture step ${look}: valley.html's picture is no larger than saga.html's`, pv <= ps && pv > 0.8 * ps, `${size.valley.join('x')} texels against ${size.saga.join('x')} (${(100 * pv / ps).toFixed(1)}%)`);
    check(`cost, picture step ${look}: a frame of valley.html costs no more than saga.html's (within 5%)`, best.ratio <= 1.05 && best.a.n > 20 && best.b.n > 20, `the quickest tenth ${best.a.best.toFixed(1)} ms against ${best.b.best.toFixed(1)} (${best.ratio.toFixed(3)}); the middle frame ${best.a.mid.toFixed(1)} against ${best.b.mid.toFixed(1)} (${(best.a.mid / best.b.mid).toFixed(3)}); ${best.a.n} and ${best.b.n} frames${seen.length > 1 ? `; timed ${seen.length} times: ${seen.map((x) => x.toFixed(3)).join(', ')}` : ''}`);
    const errs = pages.flatMap((p) => p.errors); if (errs.length) check(`cost, picture step ${look}: no page errors`, false, errs.slice(0, 3).join(' | '));
    for (const p of pages) await p.ctx.close();
  }
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch(GL), only = (process.env.ONLY || 'phone,desk,mine,shared,live,intro,cost').split(',');
  try {
    if (only.includes('phone')) await phone(browser);
    if (only.includes('desk')) await desk(browser);
    if (only.includes('mine')) await mine(browser);
    if (only.includes('shared')) await sharedDown(browser);
    if (only.includes('live')) await live(browser);
    if (only.includes('intro')) await intro(browser);
    if (only.includes('cost')) await cost(browser);
  } catch (e) { check('the run finished', false, String(e && e.stack || e).slice(0, 600)); }
  await browser.close(); server.close();
  const failed = results.filter((r) => !r.pass);
  console.log(`\nVX: ${results.length - failed.length} of ${results.length} passed${failed.length ? `; FAILED: ${failed.map((f) => f.name).join(' | ')}` : ''}`);
  process.exit(failed.length ? 1 : 0);
})();
