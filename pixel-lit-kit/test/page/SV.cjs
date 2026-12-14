// SV: the shared valley (needs Playwright, and the server's own wrangler in server/node_modules). A local server
// (wrangler dev: workerd, as Cloudflare runs it) lives a fresh valley; the page, opened as the shared valley, is sent it
// and lives its copy in step. On a phone (390x844) and on a desktop at once:
//   growing   while the server lives the valley ahead, the page says so, with a way to My valley and the privacy note
//   open      the valley appears; the page's copy agrees with the server's tally at every hour it passes
//   same      the phone and the desktop show the same moment (within a tick), and the server's
//   refused   speeds, skips and the powers each say why they are for My valley; the belt says powers here cost Influence and are sent from the new page
//   clock     the clock pane: My valley and Shared valley side by side, the note, the privacy link
//   privacy   the privacy note opens, and asks nothing of any other site
//   drift     a copy made to drift (its dice nudged) is noticed at the next hour and the valley is taken again
//   away      the page closed while the valley lives on two game hours: opened again, the catch-up card tells what happened
//   sent      everything the page sent the server: hellos with a 22-character id, "send it again", keep-alives; nothing else
//   nothing   no request to any host but this machine; My valley opens no connection and never asks for page/shared.js
//   down      a server that cannot be reached: the page says so, with the way to My valley
//   csp       saga.html's Content-Security-Policy (as published, with this machine's server let in) refuses nothing that
//             either valley does (the runahead worker, styles, pictures, the server's ticket and socket)
// Run: node test/page/SV.cjs   (a few minutes; screenshots test/page/out/SV-*.png, SHOTS=<dir> copies them)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png' };
const site = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    // (saga.html's own Content-Security-Policy, with this machine's test server let into connect-src: what the page may
    // load and run is otherwise exactly as published, and a violation is a console error the test catches)
    if (url === '/saga.html') data = Buffer.from(data.toString('utf8').replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:* ws://127.0.0.1:*"));
    res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data);
  });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1280, height: 800 } };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
let failed = 0; const T0 = Date.now();
const check = (pass, name, detail = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`); if (!pass) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const lib = await import(path.join(root, 'server/test/lib.mjs'));
  await new Promise((r) => site.listen(0, '127.0.0.1', r));
  const port = site.address().port, SITE = `http://localhost:${port}`;
  const srv = await lib.start({ vars: { LEAD_DAYS: '150', TICK_MS: '2000' } });
  const wsBase = `ws://127.0.0.1:${srv.port}`;
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(GL), shots = [], hosts = new Set(), sent = [], errors = [];
  const shot = async (page, name) => { const f = path.join(OUT, `SV-${name}.png`); await page.screenshot({ path: f }); shots.push(f); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, path.basename(f))); } };
  const watch = (page, who) => {
    page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') errors.push(`${who}: ${m.text()}`); });
    page.on('request', (r) => hosts.add(new URL(r.url()).host));
    page.on('websocket', (ws) => { hosts.add(new URL(ws.url()).host); ws.on('framesent', (f) => sent.push(f.payload)); });
  };
  const shared = `${SITE}/saga.html?valley=shared&server=${encodeURIComponent(wsBase)}`;
  const ready = (page) => page.waitForFunction(() => window.saga && window.saga.furniture && window.saga.shared && window.saga.shared.link && window.saga.shared.link.head && window.saga.shared.link.head.snap, null, { timeout: 300000, polling: 250 });
  const now = (page) => page.evaluate(() => { const sg = window.saga, l = sg.shared.link; return { ms: sg.testDoor.sim.S.ms, agreed: l.agreed(), drift: l.drift(), rebinds: sg.shared.rebinds(), valley: l.head.valley }; });
  try {
    // growing
    const phoneCtx = await browser.newContext(PHONE), phone = await phoneCtx.newPage(); watch(phone, 'phone');
    await phone.goto(shared);
    const note = await phone.waitForFunction(() => { const n = document.querySelector('.svnote'); return n && !n.hidden && /lived ahead/.test(n.textContent) && n.textContent; }, null, { timeout: 60000, polling: 100 }).then((h) => h.jsonValue()).catch(() => null);
    check(!!note, 'growing: the page says the shared valley is being lived ahead', note || '');
    const links = await phone.evaluate(() => [...document.querySelectorAll('.svnote a')].map((a) => a.getAttribute('href')));
    check(links.includes('./saga.html') && links.includes('./privacy.html'), 'growing: with a way to My valley and to the privacy note');
    await shot(phone, 'growing-phone');
    // open
    await ready(phone);
    check(await phone.evaluate(() => document.querySelector('.svnote').hidden), 'open: the valley appears and the note goes');
    await lib.until(async () => (await now(phone)).ms > 0, 5000);
    const deskCtx = await browser.newContext(DESK), desk = await deskCtx.newPage(); watch(desk, 'desk');
    await desk.goto(shared); await ready(desk);
    await sleep(4000);
    // same
    const [a, b, st] = await Promise.all([now(phone), now(desk), srv.status()]);
    check(Math.abs(a.ms - b.ms) <= 3 * 2000 * 12 && Math.abs(a.ms - st.ms) <= 3 * 2000 * 12, 'same: phone, desktop and server at the same moment (within a tick or two)', `phone ${a.ms}, desktop ${b.ms}, server ${st.ms}`);
    await shot(phone, 'open-phone');
    // the copies against the server's tallies, an hour every 30 s
    await srv.owner('pace', { pace: 120 });
    const agreed = await lib.until(async () => { const [x, y] = [await now(phone), await now(desk)]; return x.agreed >= 2 && y.agreed >= 2 && [x, y]; }, 150000, 1000);
    check(!!agreed && agreed[0].drift === 0 && agreed[1].drift === 0 && agreed[0].rebinds === 0, 'open: each page\'s copy agrees with the server\'s tally at every hour (no drift, no valley sent again)', agreed ? `phone ${agreed[0].agreed}, desktop ${agreed[1].agreed} hours agreed` : 'timed out');
    await srv.owner('pace', { pace: 12 });
    // refused
    const said = await phone.evaluate(() => { const st = document.getElementById('status'); const out = {}; window.saga.setRate(50); out.speed = st.textContent; window.saga.pass(24); out.skip = st.textContent; window.saga.syncClock(); out.clock = st.textContent; return out; });
    check(/one pace for everyone/.test(said.speed) && /cannot be let pass/.test(said.skip) && /one clock/.test(said.clock), 'refused: speeds, skips and your clock say why they are for My valley');
    const rate = await phone.evaluate(() => window.saga.state.rate); check(rate === 12, 'refused: the pace stays twelve times', String(rate));
    await phone.evaluate(() => { const r = document.querySelector('button.powers') || [...document.querySelectorAll('button')].find((b) => /Powers/.test(b.title || b.textContent)); r && r.click(); });
    await sleep(500);
    const belt = await phone.evaluate(() => { const bt = document.querySelector('.belt'); return { shown: !bt.hidden, why: bt.querySelector('.bt-why').textContent, off: [...bt.querySelectorAll('[data-power]')].every((b) => b.disabled), n: bt.querySelectorAll('[data-power]').length }; });
    check(belt.shown && belt.off && /cost Influence/.test(belt.why) && /valley\.html/.test(belt.why), 'refused: the belt shows the powers, none can be pressed here, and says they cost Influence on the new page', `${belt.n} powers; ${belt.why}`);
    await shot(phone, 'powers-phone');
    await phone.evaluate(() => { const r = document.querySelector('button.powers') || [...document.querySelectorAll('button')].find((b) => /Powers/.test(b.title || b.textContent)); r && r.click(); });
    // clock
    await phone.evaluate(() => document.querySelector('.sclock').click()); await sleep(600);
    const clock = await phone.evaluate(() => { const p = document.querySelector('.clockpane'); const v = [...p.querySelectorAll('.valleys a')].map((a) => [a.textContent, a.getAttribute('aria-current')]); return { v, text: p.textContent, priv: !!p.querySelector('a[href="./privacy.html"]'), speeds: !!p.querySelector('.stops') && !p.querySelector('.stops').closest('[hidden]') && p.querySelector('.stops').offsetParent !== null }; });
    check(clock.v.length === 2 && clock.v[0][0] === 'My valley' && clock.v[1][0] === 'Shared valley' && clock.v[1][1] === 'page', 'clock: My valley and Shared valley side by side, Shared chosen');
    check(clock.priv && /same moment for everyone/.test(clock.text) && !clock.speeds, 'clock: the shared valley explained, the privacy link, no speeds');
    await shot(phone, 'clock-phone');
    const wide = await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    check(wide, 'clock: nothing scrolls sideways on the phone');
    await phone.evaluate(() => document.querySelector('.sclock').click());
    // drift: the copy nudged; at the next hour its tally differs and the valley is taken again (the server answers a
    // "send it again" once a minute after the hello, so the nudge waits for that)
    await sleep(Math.max(0, 62000 - (Date.now() - T0)));
    await srv.owner('pace', { pace: 120 });
    await phone.evaluate(() => { window.saga.testDoor.sim.S.rng += 1; });
    const healed = await lib.until(async () => { const x = await now(phone); return x.rebinds >= 1 && x.agreed >= 1 && x; }, 150000, 1000);
    check(!!healed, 'drift: a copy that drifted is noticed at the hour and the valley is sent again', healed ? `${healed.rebinds} sent again` : '');
    const after = healed && await lib.until(async () => { const x = await now(phone); return x.agreed > healed.agreed && x.drift === 0 && x; }, 90000, 1000);
    check(!!after, 'drift: and afterwards it agrees again');
    // away: the phone's page closed; the valley lives on two hours of its own; opened again, the catch-up card
    const seen = await phone.evaluate(() => JSON.parse(localStorage.getItem('emberwick-shared-seen')));
    await phone.goto('about:blank');
    await sleep(65000);
    await srv.owner('pace', { pace: 12 });
    await phone.goto(shared); await ready(phone); await sleep(1500);
    const card = await phone.evaluate(() => { const c = document.querySelector('.catchup'); const r = c && c.getBoundingClientRect(); return c && !c.hidden && r.width > 0 && r.height > 0 && getComputedStyle(c).visibility !== 'hidden' ? c.textContent : null; });
    check(!!seen && !!card, 'away: back after the valley lived on, the catch-up card tells what happened', card ? card.slice(0, 140) : JSON.stringify(seen));
    await shot(phone, 'away-phone');
    // privacy
    const priv = await phoneCtx.newPage(); watch(priv, 'privacy');
    await priv.goto(`${SITE}/privacy.html`);
    const pt = await priv.evaluate(() => ({ h: document.querySelector('h1').textContent, t: document.body.textContent, wide: document.documentElement.scrollWidth <= innerWidth }));
    check(/keeps/.test(pt.h) && /No address/.test(pt.t) && /No cookies/.test(pt.t) && /Cloudflare/.test(pt.t) && pt.wide, 'privacy: the note says what is kept and what is not, and that the host sees connections', pt.h);
    await shot(priv, 'privacy-phone');
    // My valley: no connection, no shared.js
    const mine = await phoneCtx.newPage(); watch(mine, 'mine'); const mineReq = []; mine.on('request', (r) => mineReq.push(r.url())); let mineWs = 0; mine.on('websocket', () => mineWs++);
    await mine.goto(`${SITE}/saga.html`); await mine.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000 });
    await sleep(2000);
    check(mineWs === 0 && !mineReq.some((u) => /shared\.js|tally\.js/.test(u)) && await mine.evaluate(() => window.saga.shared === null), 'nothing: My valley opens no connection and never asks for the shared valley\'s files');
    // down
    const down = await phoneCtx.newPage(); watch(down, 'down');
    await down.goto(`${SITE}/saga.html?valley=shared&server=${encodeURIComponent('ws://127.0.0.1:9')}`);
    const dn = await down.waitForFunction(() => { const n = document.querySelector('.svnote'); return n && !n.hidden && /cannot be reached/.test(n.textContent) && n.textContent; }, null, { timeout: 60000 }).then((h) => h.jsonValue()).catch(() => null);
    check(!!dn, 'down: a server that cannot be reached is said, with the way to My valley', dn || '');
    await shot(down, 'down-phone');
    // sent
    const bad = sent.filter((s) => { if (s === 'ping') return false; let m; try { m = JSON.parse(s); } catch { return true; } const k = Object.keys(m).sort().join(','); return !((m.t === 'hi' && k === 'id,t' && /^[A-Za-z0-9_-]{22}$/.test(m.id)) || (m.t === 'snap' && k === 't')); });
    check(sent.length > 0 && bad.length === 0, 'sent: the page sent only hellos (an anonymous id), "send it again" and keep-alives', `${sent.length} frames; odd: ${bad.slice(0, 3).join(' | ')}`);
    const ids = new Set(sent.filter((s) => s.startsWith('{"t":"hi"')).map((s) => JSON.parse(s).id));
    check(ids.size <= 2, 'sent: one anonymous id per browser profile', `${ids.size} ids (phone and desktop)`);
    const others = [...hosts].filter((h) => !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h));
    check(others.length === 0, 'nothing: no request to any host but this machine (no fonts, scripts or analytics from elsewhere)', others.join(', '));
    const csp = errors.filter((e) => /Content Security Policy/i.test(e) && !/127\.0\.0\.1:9\b/.test(e));
    check(csp.length === 0, 'csp: saga.html\'s Content-Security-Policy (as published, with this machine\'s server let in) refused nothing the page does, on either valley', csp.slice(0, 2).join(' | '));
    const errs = errors.filter((e) => !/127\.0\.0\.1:9|ERR_CONNECTION_REFUSED|ERR_UNSAFE_PORT|WebSocket connection/.test(e));
    check(errs.length === 0, 'no page error', errs.slice(0, 3).join(' | '));
  } finally { await browser.close(); await srv.stop(); site.close(); }
  console.log(`SV: ${failed ? `${failed} FAILED` : 'all passed'} in ${Math.round((Date.now() - T0) / 1000)} s; screenshots ${shots.map((f) => path.basename(f)).join(', ')}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
