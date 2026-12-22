// Emberwick on the desktop: one window showing the valley page from files on this machine, joined to the shared
// valley's server as the site's page is.
//
// The pages are served to the window under one fixed name, emberwick://app, from a kit folder (lib/kit.cjs): the copy
// that came with the app, or a newer one fetched from the site (lib/update.cjs). The window's page is given nothing
// of this machine: no Node, no preload script, no bridge to this file; it runs in Chromium's sandbox as a web page
// does. It may open only the app's own pages; any other link is handed to the system's browser. Its requests may go
// only to the app's own files and the shared valley's server.
'use strict';
const { app, BrowserWindow, Menu, dialog, protocol, session, shell, screen } = require('electron');
const fs = require('fs');
const path = require('path');
const kitlib = require('./lib/kit.cjs');
const update = require('./lib/update.cjs');

const SCHEME = 'emberwick', HOST = 'app', ORIGIN = `${SCHEME}://${HOST}`;
const START = `${ORIGIN}/${kitlib.START_PAGE}`;
const SITE_PAGE = `${update.SITE}${kitlib.START_PAGE}`;
const SERVER_HOST = 'emberwick-valley.ptxero.workers.dev';              // (the page's own: demo/saga/page/shared.js SERVER)
const CHECK_EVERY = 20 * 60 * 1000;

// While developing only (never in a packed app): another kit folder to show, a server on this machine that the
// window may reach (the tests run one), and the site left unasked.
const DEV = !app.isPackaged;
const devKit = DEV && process.env.EMBERWICK_KIT_DIR ? path.resolve(process.env.EMBERWICK_KIT_DIR) : null;
const devServer = DEV && /^(127\.0\.0\.1|localhost):\d{1,5}$/.test(process.env.EMBERWICK_DEV_SERVER || '') ? process.env.EMBERWICK_DEV_SERVER : null;
const devSite = DEV && process.env.EMBERWICK_DEV_SITE ? path.resolve(process.env.EMBERWICK_DEV_SITE) : null;      // (a folder standing in for the site: test/app.cjs)
const noUpdate = DEV && (process.env.EMBERWICK_NO_UPDATE === '1' || !!devKit);

protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
// Every process of the app in Chromium's sandbox. (While developing only, a run started with --no-sandbox keeps that
// switch: a test machine where the sandbox cannot start, such as a container run as root. The window's own page asks
// for the sandbox in its settings either way.)
if (!(DEV && process.argv.includes('--no-sandbox'))) app.enableSandbox();

const state = { kit: null, bundled: null, next: null, win: null, kitsDir: null, checking: null, toldStale: 0, lastCheck: 0 };

// --- the app's own pages ----------------------------------------------------------------------------------------------
const isApp = (url) => { try { const u = new URL(url); return u.protocol === `${SCHEME}:` && u.host === HOST; } catch { return false; } };
const plain = (status, text) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
async function serve(request) {
  let u; try { u = new URL(request.url); } catch { return plain(400, 'Not an address.'); }
  if (u.protocol !== `${SCHEME}:` || u.host !== HOST || u.username || u.password) return plain(404, 'Not here.');
  if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, 'Not this way.');
  const hit = await kitlib.readFor(state.kit, u.pathname);
  if (!hit) return plain(404, 'Not here.');
  return new Response(request.method === 'HEAD' ? null : hit.body, { status: 200, headers: { 'content-type': hit.type, 'content-length': String(hit.body.length), 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' } });
}

// --- what the window may ask for, open and be allowed -----------------------------------------------------------------
function mayRequest(url) {
  let u; try { u = new URL(url); } catch { return false; }
  if (u.protocol === `${SCHEME}:`) return u.host === HOST;
  if (u.protocol === 'data:') return true;
  if (u.protocol === 'blob:') return url.startsWith(`blob:${ORIGIN}/`);
  if (u.protocol === 'https:' || u.protocol === 'wss:') return u.host === SERVER_HOST;
  if (devServer && (u.protocol === 'http:' || u.protocol === 'ws:')) return u.host === devServer;
  if (DEV && (u.protocol === 'devtools:' || u.protocol === 'chrome-devtools:')) return true;
  return false;
}
function openOutside(url) {
  let u; try { u = new URL(url); } catch { return; }
  if (u.protocol === 'https:') shell.openExternal(u.href).catch(() => {});      // (web links only: never a file or a program)
}
function harden() {
  const ses = session.defaultSession;
  ses.webRequest.onBeforeRequest((details, done) => done({ cancel: !mayRequest(details.url) }));
  const ALLOWED = ['clipboard-sanitized-write', 'fullscreen'];
  ses.setPermissionRequestHandler((wc, permission, done, details) => done(ALLOWED.includes(permission) && isApp((details && details.requestingUrl) || (wc && wc.getURL()) || '')));
  ses.setPermissionCheckHandler((wc, permission, origin) => ALLOWED.includes(permission) && isApp(origin || ''));
  if (ses.setDevicePermissionHandler) ses.setDevicePermissionHandler(() => false);
  app.on('web-contents-created', (_e, wc) => {
    const guard = (e, url) => { if (!isApp(url)) { e.preventDefault(); openOutside(url); } };
    wc.on('will-navigate', guard);
    wc.on('will-redirect', guard);
    wc.on('will-attach-webview', (e) => e.preventDefault());
    wc.setWindowOpenHandler(({ url }) => { if (!isApp(url)) openOutside(url); return { action: 'deny' }; });
  });
}

// --- the window -------------------------------------------------------------------------------------------------------
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');
function savedBounds() {
  const none = { width: 1280, height: 820 };
  try {
    const b = JSON.parse(fs.readFileSync(boundsFile(), 'utf8'));
    if (![b.x, b.y, b.width, b.height].every(Number.isInteger) || b.width < 360 || b.height < 480 || b.width > 16000 || b.height > 16000) return none;
    // (only if it still lies on a screen that is there: a second screen may have gone since)
    const seen = screen.getAllDisplays().some((d) => { const a = d.workArea; return b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y < a.y + a.height - 80 && b.y >= a.y - 20; });
    return seen ? { x: b.x, y: b.y, width: b.width, height: b.height, maximized: b.maximized === true } : none;
  } catch { return none; }
}
function keepBounds(win) {
  let timer = null;
  const write = () => { if (win.isDestroyed()) return; const b = win.getNormalBounds(); try { fs.writeFileSync(boundsFile(), JSON.stringify({ x: b.x, y: b.y, width: b.width, height: b.height, maximized: win.isMaximized() })); } catch { /* not kept this time */ } };
  const soon = () => { clearTimeout(timer); timer = setTimeout(write, 600); };
  win.on('resize', soon); win.on('move', soon); win.on('maximize', soon); win.on('unmaximize', soon);
  win.on('close', () => { clearTimeout(timer); write(); });
}
const waitPage = (line) => 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><meta charset="utf-8"><title>Emberwick</title><style>html,body{height:100%;margin:0;background:#1b1310;color:#e9dcc9;font:16px system-ui,sans-serif}body{display:flex;align-items:center;justify-content:center}</style><p>${line}</p>`);
function createWindow() {
  const b = savedBounds();
  const win = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, minWidth: 360, minHeight: 480,
    title: 'Emberwick', backgroundColor: '#1b1310', icon: path.join(__dirname, 'icon.png'), show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false, sandbox: true, webSecurity: true, allowRunningInsecureContent: false, webviewTag: false, spellcheck: false, devTools: DEV, navigateOnDragDrop: false },
  });
  if (b.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('page-title-updated', (e) => e.preventDefault());              // (the window is always "Emberwick")
  win.on('enter-full-screen', () => win.setMenuBarVisibility(false));
  win.on('leave-full-screen', () => win.setMenuBarVisibility(true));
  win.on('focus', () => { if (Date.now() - state.lastCheck > CHECK_EVERY) look({ quiet: true }); });
  win.on('closed', () => { if (state.win === win) state.win = null; });
  keepBounds(win);
  state.win = win;
  return win;
}
const openApp = () => { if (state.win) state.win.loadURL(START); };
function reload() {
  if (!state.win) return;
  if (state.next) { state.kit = state.next; state.next = null; return openApp(); }      // (a newer kit was waiting: from its first page)
  if (isApp(state.win.webContents.getURL())) state.win.webContents.reloadIgnoringCache(); else openApp();
}
function menu() {
  const items = [
    { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: reload },
    { label: 'Full screen', accelerator: 'F11', click: () => { if (state.win) state.win.setFullScreen(!state.win.isFullScreen()); } },
    { type: 'separator' },
    { label: 'Open in browser', click: () => openOutside(SITE_PAGE) },
    { label: 'Check for a newer version', click: () => look({ quiet: false }) },
    ...(DEV ? [{ label: 'Developer tools', accelerator: 'CmdOrCtrl+Shift+I', click: () => { if (state.win) state.win.webContents.toggleDevTools(); } }] : []),
    { type: 'separator' },
    { label: 'Quit', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'Emberwick', submenu: items }]));
}

// --- keeping in step with the site ------------------------------------------------------------------------------------
// Electron's own fetch (the system's proxy and certificates), in a session of its own that keeps nothing.
let fetcher = null;
const netFetch = (url, init) => { fetcher ||= session.fromPartition('emberwick-update', { cache: false }); return fetcher.fetch(url, init); };
// (while developing only: the site's answers read from a folder, pages at their names without ".html" as the site has them)
const folderFetch = async (url) => {
  const rel = decodeURIComponent(new URL(url).pathname.slice(new URL(update.SITE).pathname.length)), at = path.join(devSite, ...rel.split('/'));
  for (const f of rel === '' || rel.endsWith('/') ? [path.join(at, 'index.html')] : /\.html$/.test(rel) ? [] : [at, `${at}.html`]) { try { if (fs.statSync(f).isFile()) return new Response(fs.readFileSync(f)); } catch { /* the next */ } }
  return new Response('', { status: 404 });
};
const siteFetch = devSite ? folderFetch : netFetch;
const within = (promise, ms) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error('too slow')), ms))]);
const say = (options) => (state.win ? dialog.showMessageBox(state.win, options) : dialog.showMessageBox(options));

// fetchNew(list) -> the kit fetched and made the one to use from the next start (and now, if the caller switches to it)
async function fetchNew(list) { return update.fetchKit({ fetch: siteFetch, list, kitsDir: state.kitsDir, have: [state.kit, state.bundled] }); }
async function offer(kit) {
  state.next = kit;
  const r = await say({ type: 'info', title: 'Emberwick', message: 'A newer Emberwick is ready.', detail: 'Reload to use it. What is kept on this device stays as it is.', buttons: ['Reload now', 'Later'], defaultId: 0, cancelId: 1, noLink: true });
  if (r.response === 0) reload();
}
async function stale(list) {
  if (state.toldStale === list.build) return; state.toldStale = list.build;
  const r = await say({ type: 'warning', title: 'Emberwick', message: 'This copy of Emberwick is older than the shared valley.', detail: `It is build ${state.kit.build}; the shared valley is on build ${list.build}, and the newer files could not be fetched just now. My valley works as ever. The shared valley may not look right until this copy has caught up.`, buttons: ['Try again', 'Open in browser', 'Carry on'], defaultId: 0, cancelId: 2, noLink: true });
  if (r.response === 0) { state.toldStale = 0; look({ quiet: false }); } else if (r.response === 1) openOutside(SITE_PAGE);
}
// look({ quiet }): ask the site whether it has a newer kit; fetch it if so and offer to reload. One at a time.
function look({ quiet }) {
  if (noUpdate) { if (!quiet) say({ type: 'info', title: 'Emberwick', message: 'Checking is turned off for this run.', buttons: ['OK'] }); return Promise.resolve(); }
  if (state.checking) return state.checking;
  state.lastCheck = Date.now();
  state.checking = (async () => {
    let list = null;
    try { list = await update.siteList(siteFetch); } catch { if (!quiet) await say({ type: 'info', title: 'Emberwick', message: 'The site could not be reached.', detail: 'Emberwick goes on with the files it has.', buttons: ['OK'] }); return; }
    const inUse = state.next || state.kit;
    if (!update.wants(inUse, list)) { if (!quiet) await say({ type: 'info', title: 'Emberwick', message: 'No newer version was found.', detail: `This is build ${inUse.build}.`, buttons: ['OK'] }); return; }
    let kit = null;
    try { kit = await fetchNew(list); } catch { if (list.build > inUse.build) await stale(list); else if (!quiet) await say({ type: 'info', title: 'Emberwick', message: 'The newer files could not be fetched just now.', buttons: ['OK'] }); return; }
    await offer(kit);
  })().finally(() => { state.checking = null; });
  return state.checking;
}
// At start: the site is asked before the page is shown, so that a newer kit is the one that opens. A site that does
// not answer within a few seconds, or a fetch that takes long, does not hold the window up: the kit here opens, and
// the newer one is offered when it is ready.
async function first() {
  if (noUpdate) return openApp();
  state.lastCheck = Date.now();
  let list = null;
  try { list = await within(update.siteList(siteFetch, { ms: 5000 }), 5000); } catch { list = null; }
  if (!update.wants(state.kit, list)) return openApp();
  if (state.win) state.win.loadURL(waitPage('Getting the newest Emberwick…'));
  const job = fetchNew(list); state.checking = job.catch(() => {}).finally(() => { state.checking = null; });
  let late = false;
  try { state.kit = await within(job, 45000); return openApp(); } catch { late = true; }
  openApp();
  job.then((kit) => offer(kit), () => { if (list.build > state.kit.build) stale(list); });
  return late;
}

// --- start ------------------------------------------------------------------------------------------------------------
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { const w = state.win; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    const root = devKit || (app.isPackaged ? path.join(process.resourcesPath, 'kit') : path.join(__dirname, '..'));
    state.bundled = kitlib.openKit(root, { strict: app.isPackaged, from: 'bundled' });
    if (!state.bundled) { dialog.showErrorBox('Emberwick', 'The files of Emberwick that come with this app could not be found. Install it again.'); return app.quit(); }
    state.kitsDir = path.join(app.getPath('userData'), 'kits');
    try { fs.mkdirSync(state.kitsDir, { recursive: true }); } catch { /* then nothing newer is kept */ }
    state.kit = devKit ? state.bundled : update.pick(state.kitsDir, state.bundled);
    update.sweep(state.kitsDir, state.kit.from === 'fetched' ? [path.basename(state.kit.root)] : []);
    protocol.handle(SCHEME, serve);
    harden();
    menu();
    createWindow().loadURL(waitPage('Opening Emberwick…'));
    first();
    setInterval(() => look({ quiet: true }), CHECK_EVERY);
  });
}
