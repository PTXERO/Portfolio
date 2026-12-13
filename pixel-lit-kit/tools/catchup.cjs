// Emberwick Saga: how long the ten-year valley takes to catch up on a phone (build 45). Playwright, as test/page/NF.cjs
// opens it: 390 x 844, touch, the world of ten years (test/fixtures/saga-b24-y10.json.gz, 125 people) lived on in node to
// 20:00 and bound at a standstill, then set going at rate 1 and the clock pushed on as a phone's is while it sleeps. The
// CPU is slowed 4x through the DevTools protocol, as R0 slows it for its first frame on a phone (the page and, attached
// on their own, its workers). It times, from the moment the page is back until the catch-up card is shown and nothing is
// still being lived, a return after each span (--away=2,24,48 hours), and says how much world time that was.
// Chromium takes the call for a worker but does not measurably slow it (on this machine 24 h owed took 2.4 s at 1x and
// 2.5 s at "4x"; the tool prints how many workers took the call), so the worker's time is about the machine's own;
// --q=&ahead=0 lives the time owed in the page itself, a minute at a time between frames, all of it slowed.
// Run: node tools/catchup.cjs [--away=2,24] [--rate=4] [--reps=1] [--q=&ahead=0] [--json=out.json] [ROOT=<other pixel-lit-kit>]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), { pathToFileURL } = require('url');
const A = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1']; }));
const root = process.env.ROOT || path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
let WORLD = '';
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/nf/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const CLOCK = () => { const real = Date.now.bind(Date); let off = 0; Date.now = () => real() + off; window.__away = (ms) => { off += ms; }; };
const AWAY = (A.away || '2,24').split(',').map(Number), RATE = +(A.rate || 4), REPS = +(A.reps || 1);

(async () => {
  const { createSim, MS } = await import(pathToFileURL(path.join(root, 'demo/saga/sim.js')).href);
  const w = createSim({ state: zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/fixtures/saga-b24-y10.json.gz'))).toString('utf8') });
  const eve = Math.ceil((w.S.ms - 20 * MS) / (24 * MS)) * 24 * MS + 20 * MS; while (w.S.ms < eve) w.stepMs(Math.min(60000, eve - w.S.ms));
  WORLD = w.save();
  await new Promise((r) => server.listen(0, r));
  const origin = `http://localhost:${server.address().port}`, browser = await chromium.launch(GL), out = [];
  for (const h of AWAY) for (let rep = 0; rep < REPS; rep++) {
    const ctx = await browser.newContext(PHONE); await ctx.addInitScript(CLOCK);
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    // (the workers too: each is its own target, slowed as it is attached)
    await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
    let workers = 0, slowed = 0, why = ''; cdp.on('Target.attachedToTarget', async (e) => { if (e.targetInfo.type !== 'worker') return; workers++; try { await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE }, e.sessionId); slowed++; } catch (err) { why = err.message.split('\n')[0]; } });
    await page.goto(`${origin}/saga.html?look=5&rate=0${A.q || ''}`);
    await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 240000, polling: 100 });
    await page.evaluate(async () => {
      const sg = window.saga; sg.panel.fold(); await document.fonts.ready;
      const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
      const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/nf/world')).text();
      sg.setRate(0); sg.bind(createSim({ state: text }));
    });
    await page.waitForTimeout(1500);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    const r = await page.evaluate(async (ms) => {
      const sg = window.saga; sg.setRate(1); await new Promise((r) => setTimeout(r, 300));
      let card = null; const cu = sg.furniture.catchUp; sg.furniture.catchUp = (o) => { card = cu(o); window.__card = card; return card; };
      const m0 = (sg.testDoor || sg).sim.ms(); window.__card = null; window.__away(ms); const t0 = performance.now();
      while (performance.now() - t0 < 1800000) { if (window.__card && !sg.state.skip && !sg.runs.busy()) break; await new Promise((r) => setTimeout(r, 25)); }
      return { took: performance.now() - t0, lived: (sg.testDoor || sg).sim.ms() - m0, card: window.__card };
    }, h * MS);
    out.push({ hours: h, rep, took: r.took, lived: r.lived / MS, card: r.card, workers, slowed, q: A.q || '' });
    console.log(`back after ${h} h away${A.q ? ` (${A.q})` : ''}, the page's CPU ${RATE}x slower: caught up in ${(r.took / 1000).toFixed(1)} s (${(r.lived / MS).toFixed(2)} h of the world lived; ${workers} worker(s), ${slowed} of them slowed${why ? `: ${why}` : ''}) "${r.card}"`);
    await ctx.close();
  }
  if (A.json) fs.writeFileSync(A.json, JSON.stringify(out, null, 1));
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
