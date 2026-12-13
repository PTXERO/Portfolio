// The shared valley's anonymous accounts, in the page, on a phone and a desktop against a local server (wrangler dev).
//
//   optional   the clock menu's "Your account" says an account is optional; nothing is asked of the server before a press
//   start      "Start an account": a generated name and the recovery code, shown once, with the prompt to save it;
//              the browser keeps the session token and the name, never the code
//   again      the page opened again is still signed in, and the code is not shown again
//   device     the code typed on the desktop signs in to the same account
//   follows    without an account, a follow stays in the browser (no request); with one, it reaches the server and the
//              other device sees it
//   download   "Download my data" saves a file holding the account and what it follows
//   carry      a browser's own follows go to the account in one ask when it signs in
//   everywhere "Sign out everywhere" lets go of every device's session; the code signs in again
//   delete     "Delete my account" (pressed twice, with the recovery code: a wrong one is refused) signs out here, and
//              the other device's session no longer works
//   csp        saga.html's Content-Security-Policy (as published, with this machine's server let in) is never violated
//   sent       every account request is a POST of a small known body to the server, with no cookie; no other host
// Run: node test/page/AC.cjs   (screenshots test/page/out/AC-*.png, SHOTS=<dir> copies them)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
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
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true };
const DESK = { viewport: { width: 1280, height: 800 } };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
let failed = 0; const T0 = Date.now();
const check = (pass, name, detail = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`); if (!pass) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CODE = /^[bdfghjklmnprstvz][aeiou][bdfghjklmnprstvz][aeiou][bdfghjklmnprstvz](-[bdfghjklmnprstvz][aeiou][bdfghjklmnprstvz][aeiou][bdfghjklmnprstvz]){3}-\d{4}$/;

(async () => {
  const lib = await import(path.join(root, 'server/test/lib.mjs'));
  await new Promise((r) => site.listen(0, '127.0.0.1', r));
  const port = site.address().port, SITE = `http://localhost:${port}`;
  const srv = await lib.start({ vars: { LEAD_DAYS: '20', TICK_MS: '2000', ACCOUNT_PEPPER: crypto.randomBytes(32).toString('hex') } });
  const wsBase = `ws://127.0.0.1:${srv.port}`;
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(GL), shots = [], hosts = new Set(), asks = [], errors = [];
  const shot = async (page, name) => { const f = path.join(OUT, `AC-${name}.png`); await page.screenshot({ path: f }); shots.push(f); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, path.basename(f))); } };
  const watch = (page, who) => {
    page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') errors.push(`${who}: ${m.text()}`); });
    page.on('request', (r) => { const u = new URL(r.url()); hosts.add(u.host); if (u.pathname.startsWith('/a/')) asks.push({ who, op: u.pathname.slice(3), method: r.method(), body: r.postData(), headers: r.headers() }); });
  };
  const shared = `${SITE}/saga.html?valley=shared&server=${encodeURIComponent(wsBase)}`;
  const ready = (page) => page.waitForFunction(() => window.saga && window.saga.furniture && window.saga.shared && window.saga.shared.account && window.saga.shared.link && window.saga.shared.link.head && window.saga.shared.link.head.snap, null, { timeout: 300000, polling: 250 }).catch((e) => { console.log("ERRORS", errors.join(" | ")); throw e; });
  const openAccount = async (page) => {
    await page.evaluate(() => { const p = document.querySelector('.clockpane'); if (!p || p.offsetParent === null) document.querySelector('.sclock').click(); }); await sleep(500);
    await page.evaluate(() => { const b = document.querySelector('.svacct'); const d = b && b.closest('details'); if (d && !d.open) d.open = true; b && b.scrollIntoView({ block: 'center' }); }); await sleep(300);
  };
  const box = (page) => page.evaluate(() => { const b = document.querySelector('.svacct'); return b ? { text: b.textContent, shown: b.getClientRects().length > 0, code: b.querySelector('.accode')?.textContent || null } : null; });
  const press = (page, what) => page.evaluate((w) => document.querySelector(`.svacct [data-acct="${w}"]`).click(), what);
  const stored = (page) => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  try {
    await srv.owner('pace', { pace: 12 }).catch(() => null);
    // optional
    const phoneCtx = await browser.newContext(PHONE), phone = await phoneCtx.newPage(); watch(phone, 'phone');
    await phone.goto(shared); await ready(phone); await openAccount(phone);
    const b0 = await box(phone);
    check(!!b0 && b0.shown && /optional/.test(b0.text) && /no email, no password and no real name/.test(b0.text) && asks.length === 0, 'optional: "Your account" says an account is optional; nothing asked of the server yet', b0 && b0.text.slice(0, 120));
    // start
    await press(phone, 'start');
    const code = await phone.waitForFunction(() => document.querySelector('.svacct .accode')?.textContent, null, { timeout: 20000 }).then((h) => h.jsonValue()).catch(() => null);
    const b1 = await box(phone);
    check(CODE.test(code || '') && /shown only this once/.test(b1.text) && /You are [A-Z][a-z-]+ [A-Z][a-z]+/.test(b1.text), 'start: a generated name and the recovery code, shown once with the prompt to save it', b1.text.slice(0, 160));
    await shot(phone, 'account-phone');
    const st = await stored(phone), acct = JSON.parse(st['emberwick-account'] || 'null');
    check(acct && /^[A-Za-z0-9_-]{43}$/.test(acct.token) && !Object.values(st).some((v) => v.includes(code)), 'start: the browser keeps the session token and the name, never the code', Object.keys(st).join(', '));
    const wide = await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    check(wide, 'start: nothing scrolls sideways on the phone');
    await phone.evaluate(() => [...document.querySelectorAll('.svacct button')].find((b) => /saved it/.test(b.textContent)).click());
    // again
    await phone.reload(); await ready(phone); await openAccount(phone); await sleep(800);
    const b2 = await box(phone), name = (b1.text.match(/You are ([A-Z][a-z-]+ [A-Z][a-z]+)/) || [])[1];
    check(b2.text.includes(`You are ${name}`) && !b2.code && !b2.text.includes(code), 'again: opened again, still signed in, and the code is not shown again', name);
    // device
    const deskCtx = await browser.newContext(DESK), desk = await deskCtx.newPage(); watch(desk, 'desk');
    await desk.goto(shared); await ready(desk); await openAccount(desk);
    await desk.fill('.svacct input', code.toUpperCase().replace(/-/g, ' '));
    await desk.evaluate(() => document.querySelector('.svacct [data-acct="signin"]').click());
    const deskName = await desk.waitForFunction(() => (document.querySelector('.svacct').textContent.match(/You are ([A-Z][a-z-]+ [A-Z][a-z]+)/) || [])[1], null, { timeout: 20000 }).then((h) => h.jsonValue()).catch(() => null);
    check(deskName === name, 'device: the code typed on the desktop signs in to the same account', `${deskName}`);
    await shot(desk, 'account-desk');
    // follows
    const loneCtx = await browser.newContext(PHONE), lone = await loneCtx.newPage(); watch(lone, 'lone');
    await lone.goto(shared); await ready(lone);
    const before = asks.filter((a) => a.who === 'lone').length;
    const local = await lone.evaluate(() => window.saga.shared.account.follow('village', 'v1', true));
    const lst = await stored(lone);
    check(local.length === 1 && JSON.parse(lst['emberwick-follows']).length === 1 && asks.filter((a) => a.who === 'lone').length === before, 'follows: without an account, a follow stays in this browser (no request)');
    await desk.evaluate(() => window.saga.shared.account.follow('person', 'p104', true));
    const seen = await phone.evaluate(() => window.saga.shared.account.follows());
    check(seen.length === 1 && seen[0].kind === 'person' && seen[0].ref === 'p104', 'follows: with an account, a follow reaches the server, and the other device sees it', JSON.stringify(seen));
    // download
    const [dl] = await Promise.all([phone.waitForEvent('download', { timeout: 20000 }), press(phone, 'download')]);
    const data = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    check(dl.suggestedFilename() === 'emberwick-account.json' && data.account.name === name && data.follows.length === 1 && data.sessions.length >= 2 && !JSON.stringify(data).includes(code), 'download: a file holding the account, its follows and sessions (and not the code)', JSON.stringify(data).slice(0, 160));
    // carry: the lone browser's own follow goes to the account in one ask when it signs in there
    await openAccount(lone);
    await lone.fill('.svacct input', code);
    const nAsk = asks.length;
    await lone.evaluate(() => document.querySelector('.svacct [data-acct="signin"]').click());
    await lone.waitForFunction(() => /You are/.test(document.querySelector('.svacct').textContent), null, { timeout: 20000 }).catch(() => null);
    await sleep(800);
    const carried = await phone.evaluate(() => window.saga.shared.account.follows());
    const lsAfter = await stored(lone), carryAsks = asks.slice(nAsk).filter((a) => a.who === 'lone' && /^follows?$/.test(a.op));
    check(carried.length === 2 && carried.some((f) => f.kind === 'village' && f.ref === 'v1') && !lsAfter['emberwick-follows'] && carryAsks.length === 1 && carryAsks[0].op === 'follows', 'carry: the browser\'s own follows go to the account in one ask when it signs in', `${carried.length} followed; ${carryAsks.map((a) => a.op).join(',')}`);
    // everywhere
    await openAccount(desk);
    await press(desk, 'signoutall');
    await desk.waitForFunction(() => /every browser/.test(document.querySelector('.svacct').textContent), null, { timeout: 20000 }).catch(() => null);
    const outPhone = await phone.evaluate(async () => { await window.saga.shared.account.follows(); return window.saga.shared.account.me; });
    const outLone = await lone.evaluate(async () => { await window.saga.shared.account.follows(); return window.saga.shared.account.me; });
    const deskMe = await desk.evaluate(() => window.saga.shared.account.me);
    check(outPhone === null && outLone === null && deskMe === null, '"Sign out everywhere": every device\'s session is let go', JSON.stringify([outPhone, outLone, deskMe]));
    for (const pg of [phone, desk]) {
      await openAccount(pg); await pg.fill('.svacct input', code);
      await pg.evaluate(() => document.querySelector('.svacct [data-acct="signin"]').click());
      await pg.waitForFunction(() => /You are/.test(document.querySelector('.svacct').textContent), null, { timeout: 20000 }).catch(() => null);
    }
    check(!!(await phone.evaluate(() => window.saga.shared.account.me)) && !!(await desk.evaluate(() => window.saga.shared.account.me)), 'everywhere: and the recovery code signs in again');
    // delete
    await openAccount(phone);
    await press(phone, 'delete'); await sleep(300);
    const warn = await box(phone);
    const other = code.replace(/\d{4}$/, (d) => String((+d + 1) % 10000).padStart(4, '0'));
    await phone.fill('.svacct [data-acct="delete-code"]', other);
    await press(phone, 'delete');
    await phone.waitForFunction(() => /not this account/.test(document.querySelector('.svacct').textContent), null, { timeout: 20000 }).catch(() => null);
    const wrongCode = await box(phone), stillThere = await desk.evaluate(async () => { await window.saga.shared.account.follows(); return !!window.saga.shared.account.me; });
    check(/not this account/.test(wrongCode.text) && stillThere, 'delete: with a wrong recovery code it is refused, and nothing is deleted', wrongCode.text.slice(0, 120));
    await phone.fill('.svacct [data-acct="delete-code"]', code);
    await press(phone, 'delete');
    await phone.waitForFunction(() => /Deleted/.test(document.querySelector('.svacct').textContent), null, { timeout: 20000 }).catch(() => null);
    const b3 = await box(phone), st3 = await stored(phone);
    const deskAfter = await desk.evaluate(async () => { await window.saga.shared.account.follows(); return window.saga.shared.account.me; });
    check(/cannot be undone/.test(warn.text) && /recovery code/.test(warn.text) && /Deleted/.test(b3.text) && /optional/.test(b3.text) && !st3['emberwick-account'] && deskAfter === null, 'delete: pressed twice, with the recovery code, the account is gone; signed out here, and the other device\'s session no longer works', b3.text.slice(0, 100));
    await shot(phone, 'deleted-phone');
    // sent
    const KNOWN = { start: [], signin: ['code'], me: [], follow: ['kind', 'on', 'ref'], follows: ['items'], export: [], delete: ['code', 'confirm'], signout: [], signoutall: [] };
    const odd = asks.filter((a) => a.method !== 'POST' || !(a.op in KNOWN) || a.headers.cookie || (a.body || '').length > 200 || Object.keys(JSON.parse(a.body || '{}')).sort().join() !== KNOWN[a.op].join());
    check(asks.length >= 6 && odd.length === 0, 'sent: every account request a POST of a small known body, no cookie', `${asks.length} requests; odd ${JSON.stringify(odd.slice(0, 2))}`);
    const others = [...hosts].filter((h) => !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h));
    check(others.length === 0, 'sent: no request to any other host', others.join(', '));
    const csp = errors.filter((e) => /Content Security Policy/i.test(e));
    check(csp.length === 0, 'csp: nothing the pages did was refused by their Content-Security-Policy', csp.slice(0, 2).join(' | '));
    const errs = errors.filter((e) => !/401|403|Failed to load resource/.test(e));
    check(errs.length === 0, 'no page error', errs.slice(0, 3).join(' | '));
  } finally { await browser.close(); await srv.stop(); site.close(); }
  console.log(`AC: ${failed ? `${failed} FAILED` : 'all passed'} in ${Math.round((Date.now() - T0) / 1000)} s; screenshots ${shots.map((f) => path.basename(f)).join(', ')}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
