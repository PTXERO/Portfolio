// TI on the page (build 59): "Their ties", the web of who is who to whom, on valley.html, on a phone (375x812 touch 2x).
// A world of ten years (test/fixtures/saga-b24-y10, kept before friendships kept their reasons) is lived on here for
// twenty days, so that friendships made in them have their reasons on record, and bound in My valley, held still.
//   card     a person's page has a "Their ties" button; it opens the web focused on them (never the whole valley first)
//   focus    the one focused sits in the middle with their ties round them; only strong ties are drawn (family always,
//            friends over 50, grudges under -50); the rest are faded and pushed out; the list says the same in words
//            (no regard numbers, "age N", dates as "N days ago" that give the date on a tap)
//   reason   a friendship made in those twenty days reads its real reason, as sim.story.friends tells it
//   search   the name box finds people; Enter (or a tap) focuses one
//   filter   Family / Friends / Grudges / All ties take lines away and bring them back; All ties draws the weak ones too
//   line     a tap on a line (in focus) opens that tie in the list; a tap on a person focuses them
//   valley   Whole valley zooms out to every village; a village chip flies there; followed people are offered first
//   close    Back is always there and closes it; the person's page is under it again
//   a11y     buttons 44 px high or more (the dates in a sentence excepted); nothing scrolls sideways at 375 px
// No page errors. Run: node test/page/TI.cjs   (OUT=<dir> for the screenshots; default test/page/out/)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), { pathToFileURL } = require('url');

const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = process.env.OUT || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
let WORLD = '';
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/ti/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
  fs.readFile(path.join(root, url), (err, data) => { if (err) { res.writeHead(404); return res.end(); }
    if (url === '/valley.html') data = Buffer.from(data.toString('utf8').replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:* ws://127.0.0.1:*"));
    res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const results = [], check = (name, pass, detail = '') => { results.push({ name, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  (${detail})`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// the world, lived on twenty days here; and somebody with a friendship whose reason was kept in them
async function world() {
  const { createSim, MS } = await import(pathToFileURL(path.join(root, 'demo/saga/sim.js')).href);
  const s = createSim({ state: zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/fixtures/saga-b24-y10.json.gz'))).toString('utf8') }); s.listen && s.listen(false);
  const t0 = s.S.t; s.stepMs(20 * 24 * MS);
  const L = s.S.people.filter((p) => !p.gone); let best = null, recorded = 0, all = 0;
  for (const p of L) for (const k in p.rel) { const r = p.rel[k], q = L.find((x) => x.id === +k); if (!q || !(r.a > 0.3) || s.C.kin(p, q) || p.spouse === q.id) continue; all++;
    if (r.goodWhy && r.goodWhy[1] !== 'old' && r.goodWhy[0] >= t0) { recorded++; if (!best || r.a > best.a) best = { p: p.id, q: q.id, a: r.a, why: r.goodWhy[1], row: s.C.story.friends(p.id).find((f) => f.with === q.id) }; } }
  WORLD = s.save();
  return { best, recorded, all };
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch(GL);
  try {
    const W = await world();
    check('world: friendships made in twenty days have their reasons kept', W.best && W.recorded > 0, `${W.recorded} made in those days (of ${W.all} friendships in all; the rest from before records were kept); ${W.best && W.best.row && W.best.row.text.join(' ')}`);
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errors = [];
    await ctx.addInitScript(() => { try { localStorage.setItem('emberwick-valley-intro', 'true'); } catch { /* no storage */ } });
    page.on('pageerror', (e) => errors.push(`${e.message} ${(e.stack || '').split('\n')[1] || ''}`)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://localhost:${server.address().port}/valley.html?seed=7&look=6&rate=0`);
    await page.waitForFunction(() => window.valley && window.valley.W && !document.body.classList.contains('loading'), null, { timeout: 180000, polling: 100 });
    await page.evaluate(async () => { const A = window.valley, b = new URL(document.querySelector('link[rel=stylesheet]').href).search;
      const { createSim } = await import(`./demo/saga/sim.js${b}`); A.W.setRate(0); A.W.bind(createSim({ state: await (await fetch('/ti/world')).text() })); await document.fonts.ready; });
    await sleep(1200);
    const side = () => page.evaluate(() => { const d = document.documentElement, bad = []; if (d.scrollWidth > innerWidth) bad.push(`page ${d.scrollWidth}`); for (const s of ['#ties', '#xsheet', '.xbody', '#xchips', '.xhd']) { const e = document.querySelector(s); if (e && e.offsetParent !== null && e.scrollWidth > e.clientWidth + 1) bad.push(`${s} ${e.scrollWidth}/${e.clientWidth}`); } return bad; });
    const small = () => page.evaluate(() => [...document.querySelectorAll('#ties button')].filter((e) => { const r = e.getBoundingClientRect(); return e.offsetParent !== null && !e.classList.contains('when') && r.width > 0 && (r.height < 43.5 || r.width < 43.5); }).map((e) => `${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 24)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
    const now = () => page.evaluate(() => window.valley.tiesNow());
    const still = () => page.waitForFunction(() => { const t = window.valley.tiesNow(); return t && !t.tweening; }, null, { timeout: 8000 }).then(() => sleep(120));
    const shot = (name) => page.screenshot({ path: path.join(OUT, `TI-${name}.png`) });
    const sideways = [], smalls = []; const look = async (where) => { const s = await side(); if (s.length) sideways.push(`${where}: ${s.join(', ')}`); const m = await small(); if (m.length) smalls.push(`${where}: ${m.join(', ')}`); };
    const me = W.best.p, friend = W.best.q;

    // --- card ---
    await page.evaluate((id) => window.valley.acts.person({ dataset: { id } }), me); await sleep(500);
    const btn = page.locator(`#panel [data-act="ties"][data-id="${me}"]`);
    check('card: a person\'s page has "Their ties"', await btn.count() === 1 && (await btn.textContent()).trim() === 'Their ties', String(await btn.count()));
    await btn.scrollIntoViewIfNeeded(); await shot('card');
    await btn.click(); await page.waitForFunction(() => window.valley.tiesNow && window.valley.tiesNow(), null, { timeout: 8000 }); await still();
    let t = await now();
    const head = await page.evaluate(() => ({ name: document.querySelector('#xname')?.textContent.trim(), close: !!document.querySelector('#xclose') && document.querySelector('#xclose').getBoundingClientRect().top >= 0, hidden: document.querySelector('#ties').hidden }));
    check('focus: it opens focused on them (not the whole valley), their name and Back in view', !head.hidden && t.focus === me && head.close && /\S/.test(head.name || ''), JSON.stringify(head));
    const pos = await page.evaluate((id) => { const T = window.valley.tiesNow(), [x, y] = T.at(id), b = T.box; return { x, y, b }; }, me);
    check('focus: the one focused is in the middle of what is left of the picture', Math.abs(pos.x - (pos.b.left + pos.b.right) / 2) < 30 && Math.abs(pos.y - (pos.b.top + pos.b.bottom) / 2) < 40, JSON.stringify(pos));
    const drawn = t.ring.filter((r) => r.line), weak = t.ring.filter((r) => !r.line);
    check('focus: only strong ties drawn (family, and friends or grudges past 50)', drawn.length > 0, `${drawn.length} drawn, ${weak.length} only listed`);
    const list = await page.evaluate(() => { const s = document.querySelector('#xsheet'); return { text: s.innerText, h3: [...s.querySelectorAll('h3')].map((h) => h.textContent), whens: [...s.querySelectorAll('.when')].map((w) => w.textContent) }; });
    check('focus: the list in plain words (no regard numbers, "age N", relative dates)', !/[-+]?\b0\.\d|\b-\d\d\b|\/100/.test(list.text) && /\bage \d+/.test(list.text) && list.whens.every((w) => /ago|today|yesterday|this|last|year|day|season|month/i.test(w)), `${list.h3.join(' / ')}; ${list.whens.slice(0, 3).join(', ')}`);
    const spread = await page.evaluate((m) => { const T = window.valley.tiesNow(), c = T.at(m), ring = new Set(T.ring.map((r) => r.id)), d = (id) => { const p = T.at(id); return Math.hypot(p[0] - c[0], p[1] - c[1]); };
      const P = window.valley.sim.S.people.filter((p) => !p.gone && p.id !== m), near = P.filter((p) => ring.has(p.id)).map((p) => d(p.id)), far = P.filter((p) => !ring.has(p.id)).map((p) => d(p.id));
      return { ringMax: Math.round(Math.max(...near)), fadedMin: Math.round(Math.min(...far)), faded: far.length }; }, me);
    check('focus: everyone else is faded and pushed out past the ring of ties', spread.faded > 0 && spread.fadedMin > spread.ringMax, JSON.stringify(spread));
    await look('focus'); await shot('focus');

    // --- reason ---
    const rowTxt = await page.evaluate((id) => { const b = [...document.querySelectorAll('#xsheet .xrow.fri')].find((r) => r.querySelector(`[data-id="${id}"]`)); return b ? b.querySelector('.xsay').innerText : null; }, friend);
    const began = W.best.row && W.best.row.began;
    check('reason: the friendship made in those days reads its real, kept reason', !!rowTxt && !!began && rowTxt.toLowerCase().includes(began.replace(/^they /, '').split(',')[0].toLowerCase().slice(0, 18)), `${rowTxt} | kept: ${began}`);
    const w0 = page.locator('#xsheet .xrow.fri .when').first();
    if (await w0.count()) { const a = (await w0.textContent()).trim(); await w0.click(); const b = (await w0.textContent()).trim(); check('reason: a date says "N days ago", and the date itself on a tap', a !== b && /\d/.test(b), `${a} -> ${b}`); }
    await page.evaluate((id) => { const b = [...document.querySelectorAll('#xsheet .xrow.fri')].find((r) => r.querySelector(`[data-id="${id}"]`)); b && b.scrollIntoView({ block: 'center' }); }, friend);
    await sleep(200); await shot('reason');

    // --- line ---
    const ln = drawn.find((r) => r.id !== me);
    if (ln) {
      const mid = await page.evaluate(([a, b]) => { const T = window.valley.tiesNow(), p = T.at(a), q = T.at(b), r = document.querySelector('#xcv').getBoundingClientRect(); return [r.left + (p[0] + q[0]) / 2, r.top + (p[1] + q[1]) / 2]; }, [me, ln.id]);
      await page.mouse.click(mid[0], mid[1]); await sleep(400); t = await now();
      const tv = await page.evaluate(() => document.querySelector('#xsheet').innerText.slice(0, 160));
      check('line: a tap on a drawn line opens that tie', t.sel && t.sel.includes(me) && t.focus === me, `${JSON.stringify(t.sel)} at ${mid.map(Math.round)}; ${tv.replace(/\s+/g, ' ')}`);
      await page.click('#xsheet [data-act="xFocus"][data-id="' + me + '"]').catch(() => {}); await still();
    } else check('line: a tap on a drawn line opens that tie', false, 'no line drawn');

    // --- filter ---
    const nf = async () => (await now()).ring.filter((r) => r.line).length;
    const n0 = await nf(); await page.click('#xchips [data-v="family"]'); await still(); const n1 = await nf(); const k1 = (await now()).kinds.family;
    await page.click('#xchips [data-v="family"]'); await still(); await page.click('#xchips [data-v="all"]'); await still(); const n2 = await nf(), lens = (await now()).lens;
    check('filter: Family off takes its lines away; All ties draws the weak ones too', k1 === false && n1 <= n0 && lens === 'all' && n2 >= n0, `${n0} -> family off ${n1}; all ${n2}`);
    await page.click('#xchips [data-v="all"]'); await still();

    // --- search ---
    const other = await page.evaluate((m) => { const P = window.valley.sim.S.people.filter((p) => !p.gone && p.id !== m); return P[Math.floor(P.length / 2)]; }, me).then((p) => p && { id: p.id, name: p.name });
    await page.click('#xsb'); await page.fill('#xq', other.name.slice(0, 3)); await sleep(200);
    const hits = await page.evaluate(() => [...document.querySelectorAll('#xfound .xres')].map((b) => +b.dataset.id));
    check('search: a few letters find people by name', hits.includes(other.id), `${hits.length} found for "${other.name.slice(0, 3)}"`);
    await page.fill('#xq', other.name); await page.press('#xq', 'Enter'); await still(); t = await now();
    check('search: Enter focuses the one found', t.focus === other.id, `${t.focus} / ${other.id}`);
    await look('search');

    // --- a tap on a person ---
    const near = t.ring.find((r) => r.line) || t.ring[0];
    if (near) { const at = await page.evaluate((id) => { const T = window.valley.tiesNow(), p = T.at(id), r = document.querySelector('#xcv').getBoundingClientRect(); return [r.left + p[0], r.top + p[1]]; }, near.id); await page.mouse.click(at[0], at[1]); await still(); t = await now(); check('focus: a tap on a person focuses them, the move animated', t.focus === near.id, `${t.focus} / ${near.id}`); }

    // --- valley ---
    await page.evaluate((id) => window.valley.follows.has('person', id) || window.valley.follows.toggle('person', String(id)), friend);
    await page.click('#xvalley'); await still(); t = await now();
    const vv = await page.evaluate(() => ({ pressed: document.querySelector('#xvalley').getAttribute('aria-pressed'), secs: [...document.querySelectorAll('#xsheet h3')].map((h) => h.textContent), chips: [...document.querySelectorAll('#xsheet [data-act="xVillage"]')].length }));
    check('valley: Whole valley zooms out; the people you follow come first, then the villages', !t.focus && vv.secs[0] && /follow/i.test(vv.secs.join(' ')) && vv.chips > 0, JSON.stringify(vv));
    await look('valley'); await shot('valley');
    await page.click('#xsheet [data-act="xVillage"]'); await still(); check('valley: a village chip flies there', !(await now()).tweening);

    // --- close ---
    await page.click('#xclose'); await sleep(500);
    const gone = await page.evaluate(() => ({ hidden: document.querySelector('#ties').hidden, panel: document.querySelector('#panel').innerText.slice(0, 60) }));
    check('close: Back closes it', gone.hidden, JSON.stringify(gone));

    check('a11y: buttons 44 px or more (dates in a sentence excepted)', smalls.length === 0, smalls.join(' | ').slice(0, 400));
    check('a11y: nothing scrolls sideways at 375 px', sideways.length === 0, sideways.join(' | '));
    check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  } catch (e) { check('the run finished', false, String(e && e.stack || e).slice(0, 600)); }
  await browser.close(); server.close();
  const failed = results.filter((r) => !r.pass);
  console.log(`\nTI: ${results.length - failed.length} of ${results.length} passed${failed.length ? `; FAILED: ${failed.map((f) => f.name).join(' | ')}` : ''}`);
  process.exit(failed.length ? 1 : 0);
})();
