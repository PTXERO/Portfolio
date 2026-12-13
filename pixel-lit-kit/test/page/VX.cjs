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
//            explained with no speeds, powers "coming soon", a follow kept here and then by the optional account
// No page errors anywhere. Run: node test/page/VX.cjs   (OUT=<dir> for the screenshots; default test/page/out/)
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
  const ctx = await browser.newContext(SIZES[size]), page = await ctx.newPage(), errors = [];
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
  return { ctx, page, errors, side, small, shot, settle };
}

async function phone(browser) {
  const { ctx, page, errors, side, small, shot, settle } = await open(browser, 'ph');
  const sideways = [], smalls = [];
  const look = async (where) => { const s = await side(); if (s.length) sideways.push(`${where}: ${s.join(', ')}`); const m = await small(); if (m.length) smalls.push(`${where}: ${m.join(', ')}`); };

  // --- shell and valley ---
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#tabs .tab')].map((b) => b.textContent.trim()));
  check('shell: five places with words under the icons', tabs.join(',') === 'Valley,Stories,Powers,People,Tales', tabs.join(','));
  const sw = await page.evaluate(() => [...document.querySelectorAll('.seg [data-act="valley"]')].map((b) => `${b.textContent.trim()}:${b.getAttribute('aria-pressed')}`));
  check('shell: the valley switch, My valley chosen', sw.join(',') === 'Shared valley:false,My valley:true', sw.join(','));
  const drawn = await page.evaluate(() => { const c = document.querySelector('#picture'), r = c.getBoundingClientRect(); return { w: c.width, h: c.height, cw: r.width, now: document.querySelector('#now').textContent.trim(), nowHidden: document.querySelector('#now').hidden, pill: document.querySelector('#timepill').textContent.trim() }; });
  check('valley: the picture is drawn full screen', drawn.w > 100 && drawn.h > 100 && Math.abs(drawn.cw - 375) <= 8, `${drawn.w}x${drawn.h} canvas, ${drawn.cw} css px wide`);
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

  // --- people ---
  await page.click('#tabs [data-v="people"]'); await settle();
  const ppl = await page.evaluate(() => ({ villages: document.querySelectorAll('#panel .vcard').length, rows: document.querySelectorAll('#pl-rows .rowlink').length, living: window.valley.sim.S.people.filter((p) => !p.gone).length, h: [...document.querySelectorAll('#panel h2')].map((h) => h.firstChild.textContent.trim()) }));
  check('people: villages on top, everyone below', ppl.villages >= 2 && ppl.rows === ppl.living && ppl.h.join(',') === 'Following,Villages,Everyone', `${ppl.villages} villages, ${ppl.rows} rows of ${ppl.living}, ${ppl.h.join(',')}`);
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

  // --- stories ---
  await page.click('#tabs [data-v="stories"]'); await settle();
  const feed = await page.evaluate(() => ({ cards: document.querySelectorAll('#panel .story').length, whys: document.querySelectorAll('#panel .story .why').length, chips: [...document.querySelectorAll('#panel .chips .chip')].map((c) => c.textContent).slice(0, 3), first: (document.querySelector('#panel .story h2') || {}).textContent || '', truth: (() => { const S = window.valley.sim.S, all = window.valley.sim.story.stories({ from: Math.max(0, S.t - 30 * 24), to: S.t + 1 }).stories; return [...document.querySelectorAll('#panel .story')].every((c) => all.some((s) => s.key === c.dataset.key && s.text === c.querySelector('h2').textContent)); })() }));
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
  await page.goBack(); await settle();
  check('story: the browser\'s back is the feed again', await page.evaluate(() => document.querySelector('#panel h1').textContent === 'Stories'), '');

  // --- powers: the four steps, on the real picture; then the moment played again ---
  await page.click('#tabs [data-v="valley"]'); await settle(300);
  await page.evaluate(async () => { const A = window.valley; await A.moments.keepPoint(); A.W.stepBy(90000); });
  await page.click('#tabs [data-v="powers"]'); await settle();
  const p1 = await page.evaluate(() => ({ on: document.querySelector('#sheet').classList.contains('on'), tiles: document.querySelectorAll('#sheet .ptile').length, step: (document.querySelector('#sheet .steps') || {}).textContent || '' }));
  check('powers: step 1, the powers and how many are left', p1.on && p1.tiles === 9 && /Step 1 of 4/.test(p1.step), `${p1.tiles} powers`);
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

  // --- away: three days, and the followed person dies in them ---
  await page.click('#tabs [data-v="valley"]'); await settle(300);
  await page.evaluate((id) => { const A = window.valley, S = A.sim.S, p = S.people.find((q) => q.id === id); p.born -= (150 - p.age) * A.read.YEAR; p.age = 150; A.W.state.away = true; A.W.setRate(1); A.W.awayFor(3 * 86400000); }, who.id);
  const t0 = Date.now();
  await page.waitForFunction(() => !document.querySelector('#away').hidden, null, { timeout: 420000, polling: 250 });
  const ban = await page.evaluate((id) => ({ text: document.querySelector('#away').innerText.replace(/\s+/g, ' '), dead: !!window.valley.sim.S.dead[id], recap: document.querySelector('#recap').classList.contains('on') }), who.id);
  check('away: a banner is offered (and nothing opens by itself); the followed person died meanwhile', ban.dead && !ban.recap && /While you were away/.test(ban.text) && /about who you follow/.test(ban.text), `${ban.text} [lived in ${((Date.now() - t0) / 1000).toFixed(0)} s]`);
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

  check('phone: nothing scrolls sideways at 375 px, anywhere', sideways.length === 0, sideways.slice(0, 4).join(' ; ') || 'every page, sheet and card looked at');
  check('phone: every button and link is 44 px or more', smalls.length === 0, smalls.slice(0, 4).join(' ; ') || 'every page, sheet and card looked at');
  check('phone: no page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
  await ctx.close();
}

async function desk(browser) {
  const { ctx, page, errors, side, shot, settle } = await open(browser, 'dk');
  const lay = await page.evaluate(() => { const r = (s) => { const e = document.querySelector(s), b = e.getBoundingClientRect(); return { x: Math.round(b.left), w: Math.round(b.width), shown: getComputedStyle(e).display !== 'none' }; }; return { tabs: r('#tabs'), stage: r('#stage'), panel: r('#panel'), h1: (document.querySelector('#panel h1') || {}).textContent }; });
  check('desk: the rail, the picture and a page side by side', lay.tabs.x === 0 && lay.tabs.w < 120 && lay.stage.shown && lay.panel.shown && lay.stage.x >= lay.tabs.w && lay.panel.x >= lay.stage.x + lay.stage.w - 1 && lay.h1 === 'Stories', `rail ${lay.tabs.w}, picture ${lay.stage.w}, page ${lay.panel.w} (${lay.h1})`);
  await shot('valley-desk');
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

// the shared valley, with no server to reach: the page says so and offers My valley; powers say "coming soon"
async function sharedDown(browser) {
  const ctx = await browser.newContext(SIZES.ph), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/valley.html?server=ws://localhost:9`);
  await page.waitForFunction(() => /My valley/.test(document.querySelector('#loadacts').textContent) || (window.valley && window.valley.W && !document.body.classList.contains('loading')), null, { timeout: 60000 }).catch(() => {});
  const st = await page.evaluate(() => ({ sw: [...document.querySelectorAll('.seg [data-act="valley"]')].map((b) => b.getAttribute('aria-pressed')).join(','), msg: document.querySelector('#loadmsg').textContent, offer: document.querySelector('#loadacts').textContent, loading: document.body.classList.contains('loading') }));
  check('shared: it opens first; with the server out of reach the page says so and offers My valley', st.sw === 'true,false' && (!st.loading || /My valley/.test(st.offer)), `"${st.msg}" [${st.offer}] switch ${st.sw}`);
  await page.screenshot({ path: path.join(OUT, 'VX-shared-unreachable-phone.png') });
  check('shared: no page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
  await ctx.close();
}

// My valley, kept: a new valley is made on the first visit, kept in this browser, and is there again on the next; the
// old page opens the same one (the same slot, the same note)
async function mine(browser) {
  const ctx = await browser.newContext(SIZES.ph), page = await ctx.newPage(), errors = [];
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
    const ctx = await browser.newContext(SIZES.ph), page = await ctx.newPage(), errors = [], hosts = new Set();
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
    check('live: its time control explains real time, and has no speeds', tm.speeds === 0 && /can't be sped up/.test(tm.text) && /watching/.test(tm.text), tm.text.slice(0, 140));
    await page.screenshot({ path: path.join(OUT, 'VX-shared-time-phone.png') });
    await page.keyboard.press('Escape'); await sleep(400);
    await page.click('#tabs [data-v="powers"]'); await sleep(500);
    const pw = await page.evaluate(() => ({ text: document.querySelector('#sh-body').innerText.replace(/\s+/g, ' '), press: document.querySelectorAll('#sheet button.ptile').length }));
    check('live: powers say "coming soon", and none can be pressed', /Coming soon/i.test(pw.text) && pw.press === 0 && /My valley/.test(pw.text), pw.text.slice(0, 110));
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
    const out = [...hosts].filter((h) => h !== 'localhost' && h !== '127.0.0.1');
    check('live: nothing is asked of any host but this machine', out.length === 0, out.join(', ') || [...hosts].join(', '));
    check('live: no page errors (and the page\'s CSP refuses nothing)', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
    await ctx.close();
  } finally { await srv.stop(); }
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch(GL), only = (process.env.ONLY || 'phone,desk,mine,shared,live').split(',');
  try {
    if (only.includes('phone')) await phone(browser);
    if (only.includes('desk')) await desk(browser);
    if (only.includes('mine')) await mine(browser);
    if (only.includes('shared')) await sharedDown(browser);
    if (only.includes('live')) await live(browser);
  } catch (e) { check('the run finished', false, String(e && e.stack || e).slice(0, 600)); }
  await browser.close(); server.close();
  const failed = results.filter((r) => !r.pass);
  console.log(`\nVX: ${results.length - failed.length} of ${results.length} passed${failed.length ? `; FAILED: ${failed.map((f) => f.name).join(' | ')}` : ''}`);
  process.exit(failed.length ? 1 : 0);
})();
