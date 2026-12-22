// The desktop app itself, started and looked at (needs Playwright, and a screen: on Linux `xvfb-run -a node test/app.cjs`).
//   node test/app.cjs live     the app as it is: the page from emberwick://app, My valley running, what the window is and
//                              is not allowed, and what the shared valley says when the LIVE server is asked
//   node test/app.cjs update   a newer kit on the site (a folder standing in for it): fetched at start, kept, offered while
//                              running, refused when it is not whole
//   node test/app.cjs local    the shared valley from a server on this machine (wrangler dev, as server/test does): the
//                              ticket and the socket are let in by the app's origin. The page's server address is fixed
//                              in its code, so a copy of the kit is made with this machine's server written in.
// APP_EXE=<the packed app's program> looks at a packed app instead (live only: a packed app takes no test settings).
// SHOTS=<dir> keeps the screenshots there. ELECTRON_ARGS="--no-sandbox" where Chromium's sandbox cannot run (root).
'use strict';
const { _electron } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const kit = require('../lib/kit.cjs');
const APP = path.join(__dirname, '..'), KIT = path.join(APP, '..');
const mode = process.argv[2] || 'live', SHOTS = process.env.SHOTS || path.join(os.tmpdir(), 'emberwick-desk-shots');
let passes = 0, failures = 0;
const check = (ok, what, detail = '') => { if (ok) passes++; else failures++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` · ${detail}` : ''}`); return ok; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

async function launch(env = {}, data = fs.mkdtempSync(path.join(os.tmpdir(), 'emberwick-desk-data-'))) {
  const app = await _electron.launch({ executablePath: process.env.APP_EXE || require('electron'), args: [...(process.env.ELECTRON_ARGS || '').split(' ').filter(Boolean), ...GL, `--user-data-dir=${data}`, ...(process.env.APP_EXE ? [] : [APP])], env: { ...process.env, ...env }, timeout: 60000 });
  // (a link handed to the system's browser is only noted here, not opened)
  await app.evaluate(({ shell, session, dialog }) => {
    global.__said = []; global.__answer = 0; dialog.showMessageBox = async (...a) => { const o = a[a.length - 1]; global.__said.push(o.message); return { response: global.__answer }; };
    global.__opened = []; shell.openExternal = async (u) => { global.__opened.push(u); };
    global.__origins = []; session.defaultSession.webRequest.onBeforeSendHeaders((d, done) => { const h = d.requestHeaders || {}; const o = h.Origin || h.origin; if (/^(https?|wss?):/.test(d.url)) global.__origins.push(`${new URL(d.url).protocol}//${new URL(d.url).host} ${o || '(none)'}`); done({ requestHeaders: d.requestHeaders }); });
  });
  const page = await app.firstWindow();
  const errors = [], lines = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message} ${String(e.stack || '').split('\n').slice(1, 4).join(' ').replace(/\s+/g, ' ')} [${page.url()}]`));
  page.on('console', (m) => { lines.push(`${m.type()}: ${m.text()}`); if (m.type() === 'error') errors.push(m.text()); });
  const bad = []; page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.request().method()} ${r.url()}`); });
  return { app, page, errors, lines, data, bad };
}
const ready = (page, ms = 180000) => page.waitForFunction(() => location.protocol === 'emberwick:' && window.valley && window.valley.W && window.valley.sim && !document.body.classList.contains('loading'), null, { timeout: ms, polling: 200 });
const shot = async (page, name) => { fs.mkdirSync(SHOTS, { recursive: true }); const f = path.join(SHOTS, `desk-${name}.png`); await page.screenshot({ path: f }); console.log(`     shot ${f}`); };

async function live() {
  const { app, page, errors, lines, data } = await launch({});      // (the site is asked for its list at start, as on any run)
  try {
    await page.waitForURL('emberwick://app/valley.html**', { timeout: 60000 });
    // the first visit opens My valley or the shared one as the page decides; My valley is asked for by its button
    await page.waitForSelector('[data-act="valley"][data-v="mine"]', { timeout: 60000 });
    await sleep(1500);
    await page.click('[data-act="valley"][data-v="mine"]').catch(() => {});
    await ready(page);
    const at = await page.evaluate(() => ({ origin: location.origin, href: location.href, secure: isSecureContext, title: document.title, node: typeof require + typeof process + typeof module, shared: window.valley.shared, people: window.valley.sim.S.people.length, ms: window.valley.sim.S.ms, build: new URL(document.querySelector('link[rel=stylesheet]').href).search }));
    check(at.origin === 'emberwick://app' && at.secure && at.node === 'undefinedundefinedundefined', 'the page is served from emberwick://app, a secure origin, with nothing of Node in it', JSON.stringify(at));
    const title = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
    check(title === 'Emberwick', 'the window is called Emberwick', title);
    await sleep(6000);
    const later = await page.evaluate(() => ({ ms: window.valley.sim.S.ms, shared: window.valley.shared, kept: Object.keys(localStorage).join(',') }));
    check(!later.shared && at.people > 0 && later.ms > at.ms, 'My valley runs: its people are there and its time goes on', `${at.people} people, ${at.ms} -> ${later.ms}; kept: ${later.kept}`);
    const worker = await page.evaluate(() => new Promise((done) => { try { const w = new Worker(new URL('./demo/saga/runahead.js' + new URL(document.querySelector('link[rel=stylesheet]').href).search, location.href), { type: 'module' }); w.onerror = (e) => done('error ' + e.message); w.onmessage = () => done('message'); setTimeout(() => { done('started'); w.terminate(); }, 3000); } catch (e) { done('threw ' + e.message); } }));
    check(worker === 'started' || worker === 'message', 'the page\'s worker (time lived ahead) starts from the app\'s own files', worker);
    await shot(page, 'mine');
    // (a first visit asks for the shared valley before My valley is chosen: until the server's change for the app's
    // origin is deployed, the live server refuses that ask, and the browser says so in the console; nothing else may)
    const refusal = (e) => /emberwick-valley\.ptxero\.workers\.dev\/v\/shared\/ticket.*blocked by CORS policy/.test(e) || e === 'Failed to load resource: net::ERR_FAILED' || /status of 403/.test(e);
    const other = errors.filter((e) => !refusal(e));
    check(other.length === 0, `no error in the console so far${errors.length ? ' but the live server\'s refusal of the app\'s origin' : ''}`, other.slice(0, 4).join(' | '));

    // what the scheme will not serve, and what the window may not reach
    const probes = await page.evaluate(async () => {
      const get = async (u) => { try { const r = await fetch(u, { cache: 'no-store' }); return r.status; } catch (e) { return 'refused'; } };
      const out = {};
      for (const u of ['./valley.html', './demo/valley/app.js', './server/src/proto.js', './server/wrangler.toml', './desktop/main.cjs', './desktop/package.json', './test/saga.cjs', './tools/stamp.cjs', './kit-files.json', './README.md', './demo/%2e%2e/server/src/proto.js', './demo/..%2f..%2fserver/src/proto.js', 'emberwick://other/valley.html', 'file:///etc/hostname', 'https://example.com/']) out[u] = await get(u);
      return out;
    });
    const okOnes = ['./valley.html', './demo/valley/app.js'];
    check(okOnes.every((u) => probes[u] === 200) && Object.entries(probes).every(([u, s]) => okOnes.includes(u) || s === 404 || s === 'refused'), 'only the kit\'s files are served: not the server, the tests, the tools, this app, or any path that climbs out', JSON.stringify(probes));
    const opened = await page.evaluate(() => { const w = window.open('https://example.com/x'); return w === null; });
    await page.evaluate(() => { const a = document.createElement('a'); a.href = 'https://example.org/y'; a.textContent = 'x'; document.body.appendChild(a); a.click(); a.remove(); });
    await page.evaluate(() => { try { location.href = 'file:///etc/hostname'; } catch { /* refused */ } });
    await sleep(800);
    const outside = await app.evaluate(() => global.__opened), wins = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
    check(opened && wins === 1 && page.url().startsWith('emberwick://app/valley.html') && outside.join() === 'https://example.com/x,https://example.org/y', 'no new window, no leaving the app: web links go to the system\'s browser, a file link nowhere', `${outside.join()} · ${wins} window · ${page.url()}`);
    const perms = await page.evaluate(async () => { const out = {}; for (const n of ['geolocation', 'notifications', 'camera', 'microphone']) { try { out[n] = (await navigator.permissions.query({ name: n })).state; } catch { out[n] = 'unknown'; } } try { await navigator.clipboard.writeText('emberwick'); out.copy = 'ok'; } catch (e) { out.copy = 'no: ' + e.message; } return out; });
    check(['geolocation', 'notifications', 'camera', 'microphone'].every((n) => perms[n] !== 'granted'), 'the page is given no place, notices, camera or microphone', JSON.stringify(perms));
    // an in-app page opens in the window; back at the valley after
    await page.evaluate(() => { location.href = './privacy.html'; });
    await page.waitForURL('emberwick://app/privacy.html', { timeout: 20000 }).catch(() => {});
    const priv = page.url(); await page.goBack().catch(() => {}); await page.goto('emberwick://app/valley.html').catch(() => {});
    check(priv === 'emberwick://app/privacy.html', 'the app\'s own pages open in the window (privacy.html)', priv);

    // the shared valley, asked of the live server
    errors.length = 0;
    await page.waitForSelector('[data-act="valley"][data-v="shared"]', { timeout: 60000 });
    await sleep(1500);
    await page.click('[data-act="valley"][data-v="shared"]');
    await sleep(20000);
    const sh = await page.evaluate(() => ({ shared: window.valley && window.valley.shared, loading: document.body.classList.contains('loading'), load: (document.querySelector('#loadmsg') || {}).textContent, net: (document.querySelector('#netcard') || {}).textContent, netHidden: (document.querySelector('#netcard') || {}).hidden, people: window.valley && window.valley.sim ? window.valley.sim.S.people.length : null, veil: (document.querySelector('#veil') || {}).textContent.trim().slice(0, 200) }));
    const origins = await app.evaluate(() => [...new Set(global.__origins)]);
    console.log(`     the shared valley, asked of the live server: ${JSON.stringify(sh)}`);
    console.log(`     asked with: ${origins.join(' | ')}`);
    console.log(`     console: ${errors.slice(0, 5).join(' | ') || '(nothing)'}`);
    const refusedNow = errors.some(refusal), openNow = sh.shared && !sh.loading && sh.netHidden !== false;
    check(errors.filter((e) => !refusal(e)).length === 0 && (openNow || (refusedNow && /can't be reached/.test(sh.load || ''))), openNow ? 'the live server lets the app in: the shared valley is open' : 'the live server refuses the app\'s origin (its change is not deployed yet): the page says the valley cannot be reached and offers My valley; nothing breaks');
    check(origins.length > 0 && origins.every((o) => /emberwick-valley\.ptxero\.workers\.dev emberwick:\/\/app$/.test(o)), 'the live server is asked with the origin emberwick://app, and nothing else is asked at all', origins.join(' | '));
    await shot(page, 'shared-live');
    // the site, asked by Electron's own fetch as the app asks it: its list (none, until a build is shipped with one), and
    // then every file of this build fetched and checked against the list in this folder
    const site = await app.evaluate(async ({ session }, { lib, listFile, kitsDir }) => {
      const req = process.mainModule.require, up = req(lib + '/update.cjs'), k = req(lib + '/kit.cjs'), out = {};
      const f = (u, i) => session.fromPartition('emberwick-update', { cache: false }).fetch(u, i);
      try { const l = await up.siteList(f); out.list = l ? `build ${l.build}, ${l.files.length} files` : 'none'; } catch (e) { out.list = 'threw ' + e.message; }
      try { const got = await up.fetchKit({ fetch: f, list: k.parseList(req('fs').readFileSync(listFile, 'utf8')), kitsDir, have: [] }); out.kit = `build ${got.build}, ${got.fetched} files fetched, whole: ${k.verifyKit(got)}`; } catch (e) { out.kit = 'threw ' + e.message; }
      try { await f('https://example.com/', { redirect: 'error' }); out.elsewhere = 'answered (only this test asked; the app\'s own code refuses)'; } catch (e) { out.elsewhere = 'failed'; }
      return out;
    }, { lib: path.join(APP, 'lib'), listFile: path.join(KIT, kit.LIST_NAME), kitsDir: fs.mkdtempSync(path.join(os.tmpdir(), 'emberwick-desk-kits-')) });
    // (when this folder is not the build the site has, the fetch must refuse instead: a file is not the one listed)
    const differs = /is not the file the list names/.test(site.kit);
    check(!/threw/.test(site.list) && (/whole: true/.test(site.kit) || differs), differs ? 'Electron\'s own fetch reaches the site: its list read; the site\'s files are not this folder\'s, and the fetch is refused for it' : 'Electron\'s own fetch reaches the site: its list read, and this build\'s files fetched from it whole', JSON.stringify(site));
    // the window's size is remembered
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setBounds({ x: 40, y: 30, width: 1000, height: 700 }); });
    await sleep(1200);
    const kept = JSON.parse(fs.readFileSync(path.join(data, 'window.json'), 'utf8'));
    check(kept.width === 1000 && kept.height === 700, 'the window\'s size is kept for the next start', JSON.stringify(kept));
    const menu = await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items[0].submenu.items.filter((i) => i.label).map((i) => `${i.label}${i.accelerator ? ` (${i.accelerator})` : ''}`));
    check(['Reload', 'Full screen', 'Open in browser', 'Quit'].every((l) => menu.some((m) => m.startsWith(l))), 'the menu', menu.join(', '));
  } finally { if (process.env.LINES) console.log(lines.join('\n')); await app.close().catch(() => {}); fs.rmSync(data, { recursive: true, force: true }); }
}

async function local() {
  const lib = await import(require('url').pathToFileURL(path.join(KIT, 'server', 'test', 'lib.mjs')).href);
  const srv = await lib.start({ vars: { LEAD_DAYS: '30', TICK_MS: '2000' } });
  // a copy of the kit with this machine's server in place of the live one (its address, and the page's own rule of
  // where it may connect); everything else as it is
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'emberwick-desk-kit-'));
  for (const [rel] of kit.scanKit(KIT).files) {
    let buf = fs.readFileSync(path.join(KIT, rel));
    if (rel === 'demo/saga/page/shared.js') buf = Buffer.from(buf.toString('utf8').replace("export const SERVER = 'wss://emberwick-valley.ptxero.workers.dev';", `export const SERVER = 'ws://127.0.0.1:${srv.port}';`));
    if (rel === 'valley.html') buf = Buffer.from(buf.toString('utf8').replace("connect-src 'self'", `connect-src 'self' http://127.0.0.1:${srv.port} ws://127.0.0.1:${srv.port}`));
    fs.mkdirSync(path.dirname(path.join(copy, rel)), { recursive: true }); fs.writeFileSync(path.join(copy, rel), buf);
  }
  const { app, page, errors, lines, data, bad } = await launch({ EMBERWICK_KIT_DIR: copy, EMBERWICK_DEV_SERVER: `127.0.0.1:${srv.port}` });
  try {
    await lib.live(srv, 240000);
    await page.waitForURL('emberwick://app/valley.html**', { timeout: 60000 });
    await page.waitForSelector('[data-act="valley"][data-v="shared"]', { timeout: 60000 });
    await sleep(1500);
    await page.click('[data-act="valley"][data-v="shared"]').catch(() => {});
    await page.waitForFunction(() => window.valley && window.valley.shared && window.valley.sim && window.valley.W.sharedNow && window.valley.W.sharedNow.valley != null && !document.body.classList.contains('loading'), null, { timeout: 240000, polling: 250 });
    const a = await page.evaluate(() => ({ origin: location.origin, ms: window.valley.sim.S.ms, people: window.valley.sim.S.people.filter((p) => !p.gone).length, valley: window.valley.W.sharedNow.valley }));
    const st = await srv.status();
    await sleep(8000);
    const b = await page.evaluate(() => ({ ms: window.valley.sim.S.ms, net: (document.querySelector('#netcard') || {}).hidden }));
    const origins = await app.evaluate(() => [...new Set(global.__origins)]);
    check(a.origin === 'emberwick://app' && a.people > 0 && b.ms > a.ms, 'the shared valley opens in the app from a server on this machine, and its time goes on', `${JSON.stringify(a)} -> ${b.ms}; server: ${st.state}, ${st.watchers} watching`);
    check(st.watchers >= 1, 'the server counts the app as a watcher', String(st.watchers));
    check(origins.some((o) => o === `http://127.0.0.1:${srv.port} emberwick://app`) && origins.some((o) => o === `ws://127.0.0.1:${srv.port} emberwick://app`) && origins.every((o) => o.endsWith(' emberwick://app')), 'the ticket and the socket were asked with the origin emberwick://app', origins.join(' | '));
    // (the test server keeps no accounts, having no pepper secret: its 404 to the influence pool's ask is the one answer
    // the console may call an error here)
    const mine = bad.filter((u) => !/^404 POST http:\/\/127\.0\.0\.1:\d+\/[ai]\//.test(u));
    check(mine.length === 0 && errors.length <= bad.length, 'no error in the console (but the test server\'s "no accounts here")', `${errors.slice(0, 4).join(' | ')} · ${bad.join(' | ')}`);
    await shot(page, 'shared-local');
  } finally { if (process.env.LINES) console.log(lines.join('\n')); await app.close().catch(() => {}); await srv.stop(); fs.rmSync(copy, { recursive: true, force: true }); fs.rmSync(data, { recursive: true, force: true }); }
}

// A newer kit on the site (a folder standing in for it: the app asks nothing of the network in this mode): fetched at
// start and opened; kept for the next start; a still newer one found while running is offered and opened on "Reload
// now"; one that cannot be fetched whole is said to be so, and the kit in use stays.
function stamped(build) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `emberwick-desk-site${build}-`));
  for (const [rel] of kit.scanKit(KIT).files) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.copyFileSync(path.join(KIT, rel), path.join(dir, rel)); }
  restamp(dir, build); return dir;
}
function restamp(dir, build) {
  fs.mkdirSync(path.join(dir, 'tools'), { recursive: true }); fs.copyFileSync(path.join(KIT, 'tools', 'stamp.cjs'), path.join(dir, 'tools', 'stamp.cjs'));
  require('child_process').execFileSync(process.execPath, [path.join(dir, 'tools', 'stamp.cjs'), String(build)], { stdio: 'ignore' });
  fs.rmSync(path.join(dir, 'tools'), { recursive: true });
  fs.writeFileSync(path.join(dir, kit.LIST_NAME), kit.listText(kit.scanKit(dir)));
}
const buildShown = (page) => page.evaluate(() => new URL(document.querySelector('link[rel=stylesheet]').href).search);
async function updating() {
  const base = kit.buildOf(fs.readFileSync(path.join(KIT, 'valley.html'), 'utf8')), site = stamped(base + 1);
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'emberwick-desk-data-'));
  let run = await launch({ EMBERWICK_DEV_SITE: site }, data);
  try {
    await run.page.waitForURL('emberwick://app/valley.html**', { timeout: 60000 }); await run.page.waitForSelector('[data-act="valley"][data-v="mine"]', { timeout: 60000 });
    const kits = fs.readdirSync(path.join(data, 'kits')).sort().join(' ');
    check((await buildShown(run.page)) === `?b=${base + 1}` && new RegExp(`^b${base + 1}-[0-9a-f]{12} current\\.json$`).test(kits), `a newer build on the site (${base + 1}) is fetched at start and is the one that opens`, `${await buildShown(run.page)} · ${kits}`);
    await run.app.close();
    run = await launch({ EMBERWICK_NO_UPDATE: '1' }, data);
    await run.page.waitForURL('emberwick://app/valley.html**', { timeout: 60000 }); await run.page.waitForSelector('[data-act="valley"][data-v="mine"]', { timeout: 60000 });
    check((await buildShown(run.page)) === `?b=${base + 1}`, 'with the site not asked (as offline), the kit fetched before opens again', await buildShown(run.page));
    await run.app.close();
    run = await launch({ EMBERWICK_DEV_SITE: site }, data);
    await run.page.waitForURL('emberwick://app/valley.html**', { timeout: 60000 }); await run.page.waitForSelector('[data-act="valley"][data-v="mine"]', { timeout: 60000 });
    const ask = () => run.app.evaluate(({ Menu }) => { Menu.getApplicationMenu().items[0].submenu.items.find((i) => i.label === 'Check for a newer version').click(); });
    const said = () => run.app.evaluate(() => global.__said.splice(0));
    await ask(); await sleep(2500);
    check((await said()).join() === 'No newer version was found.' && (await buildShown(run.page)) === `?b=${base + 1}`, 'asked while running, with nothing newer: said so');
    restamp(site, base + 2);
    await ask(); await sleep(4000);
    await run.page.waitForSelector('[data-act="valley"][data-v="mine"]', { timeout: 60000 });
    check((await said()).join() === 'A newer Emberwick is ready.' && (await buildShown(run.page)) === `?b=${base + 2}`, `a still newer build (${base + 2}) found while running is offered, and opens on "Reload now"`, await buildShown(run.page));
    restamp(site, base + 3); fs.appendFileSync(path.join(site, 'demo', 'valley', 'app.js'), '\n// changed after the list was made\n');
    await run.app.evaluate(() => { global.__answer = 2; });
    await ask(); await sleep(6000);
    const kits2 = fs.readdirSync(path.join(data, 'kits')).filter((n) => n.startsWith(`b${base + 3}`) || n.startsWith('tmp-')).join(' ');
    check((await said()).join() === 'This copy of Emberwick is older than the shared valley.' && (await buildShown(run.page)) === `?b=${base + 2}` && kits2 === '', `a newer build (${base + 3}) whose files are not the list's is not used: the app says it is behind, and stays on the kit it has`, `${await buildShown(run.page)} · ${kits2}`);
    await run.page.waitForFunction(() => window.valley && window.valley.W && !document.body.classList.contains('loading'), null, { timeout: 120000 }).catch(() => {});
    const other = run.errors.filter((e) => !/blocked by CORS policy|net::ERR_FAILED/.test(e));      // (the live server's refusal, until its change is deployed)
    check(other.length === 0, 'no error in the console', other.slice(0, 3).join(' | '));
  } finally { await run.app.close().catch(() => {}); fs.rmSync(site, { recursive: true, force: true }); fs.rmSync(data, { recursive: true, force: true }); }
}

(mode === 'local' ? local() : mode === 'update' ? updating() : live()).catch((e) => { failures++; console.error(e); }).finally(() => { console.log(`desktop app (${mode}): ${passes} passed, ${failures} failed`); process.exit(failures ? 1 : 0); });
