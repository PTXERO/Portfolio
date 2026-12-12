// NF: no freeze (build 36). Letting time pass and catching up after time away are lived in a worker
// (demo/saga/runahead.js, made by demo/saga/page/ahead.js), so the page goes on drawing while the world runs ahead.
// At a phone's size (390 x 844, one pixel to the point so that this machine's software graphics draw a frame in a
// sixtieth of a second), the page running as a visitor's does (not frames by hand), at Full, on the world of ten years
// (test/fixtures/saga-b24-y10.json.gz) lived on in node to 20:00 and bound at a standstill:
//   dawn     "To dawn" (some ten hours, over the 05:00 turn that brings the whole day's work): from the press until the
//            new moment is shown no two frames are more than 100 ms apart, while the camera is dragged (it moves) and a
//            tap on the clock opens it with a frame drawn within 100 ms; it ends at dawn with its line said. The page's
//            own way (?ahead=0) is timed the same, for the record; both end on the same world, hash for hash.
//   away     back after two hours away (a catch-up lived quietly, then its card) and after two days (the away skip, its
//            strip, then its card): the same, the clock pushed on as a phone's is while it sleeps; each world is the one
//            node lives from where the page was, over the same span, a minute at a time.
//   fallback the worker's file blocked (404), or a worker that fails at its first run: "To dawn" is lived by the page
//            itself, nothing said, and ends on the same world.
//   kept     nobody presses Save: a run let go by the page being hidden (visibilitychange) is put away at the moment
//            shown, and the worker goes on while it is hidden; the page closed in the middle of a run (pagehide) opens
//            again at that moment or later; an owed run hidden is put away with what it still owes; once a run ends the
//            valley is put away within two seconds; a valley a build 35 page kept opens here.
// Run: node test/page/NF.cjs          (about three minutes; SHOTS=<dir> copies the screenshot NF-dawn-phone.png)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), { pathToFileURL } = require('url');
const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
let WORLD = '';
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/nf/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const T0 = Date.now(), secs = (t) => ((Date.now() - t) / 1000).toFixed(1), results = [];
const check = (name, pass, detail = '') => { results.push(!!pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  (${detail}) [${secs(T0)} s]`); };
const BUILD = +(fs.readFileSync(path.join(root, 'demo/saga.js'), 'utf8').match(/build: (\d+)/) || [0, 0])[1];      // (the build the page writes on what it keeps)
const GAP = 100, ONLY = (process.env.ONLY || 'dawn,away,fallback,kept').split(','), part = (p) => ONLY.includes(p);
// (the clock as a phone's: pushed on by window.__away(ms), as if the page had slept that long)
const CLOCK = () => { const real = Date.now.bind(Date); let off = 0; Date.now = () => real() + off; window.__away = (ms) => { off += ms; }; };

(async () => {
  // ---- the world, at 20:00 ----
  const { createSim, MS } = await import(pathToFileURL(path.join(root, 'demo/saga/sim.js')).href);
  const w = createSim({ state: zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/fixtures/saga-b24-y10.json.gz'))).toString('utf8') });
  const eve = Math.ceil((w.S.ms - 20 * MS) / (24 * MS)) * 24 * MS + 20 * MS; while (w.S.ms < eve) w.stepMs(Math.min(60000, eve - w.S.ms));
  WORLD = w.save();
  console.log(`(the world: ${w.calendar().label}, ${((w.S.ms / MS) % 24).toFixed(2)} h, ${w.S.people.length} people; ${secs(T0)} s)`);

  await new Promise((r) => server.listen(0, r));
  const origin = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch(GL);
  fs.mkdirSync(OUT, { recursive: true });
  // a page as a visitor's runs, the world bound at a standstill; route: what the worker's file is answered with
  async function open(q = '', route = null, o = {}) {
    const ctx = o.ctx || await browser.newContext(PHONE); if (!o.ctx) await ctx.addInitScript(CLOCK);
    if (route) await ctx.route('**/demo/saga/runahead.js*', route);
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${origin}/saga.html?look=5&rate=0${q}`);
    await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
    if (o.bind !== false) await page.evaluate(async () => {
      const sg = window.saga; sg.panel.fold(); await document.fonts.ready;
      const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
      const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/nf/world')).text();
      sg.setRate(0); sg.bind(createSim({ state: text })); window.__createSim = createSim;
    });
    await page.evaluate(() => {
      window.sg = window.saga;
      // frames: the time of each one the screen is given (requestAnimationFrame), from now on
      // (and whether the run was still under way when it was given: window.__running)
      window.__frames = []; window.__running = () => false; const f = (t) => { window.__frames.push([t, window.__running()]); requestAnimationFrame(f); }; requestAnimationFrame(f);
      // the run's frames: from `a` while it ran, and the first after it ended (the gap before it holds the last moment's arrival); then the gap after that one (the new moment drawn)
      window.__gaps = (a) => { const fs = window.__frames.filter(([t]) => t >= a), end = fs.findIndex(([, r]) => !r), ts = fs.slice(0, end < 0 ? fs.length : end + 1).map(([t]) => t), g = ts.slice(1).map((t, i) => t - ts[i]); return { n: ts.length, worst: Math.max(0, ...g), over: g.filter((x) => x > 100).length, top: g.sort((x, y) => y - x).slice(0, 4).map(Math.round), after: end >= 0 && fs[end + 1] ? fs[end + 1][0] - fs[end][0] : 0 }; };
    });
    await page.waitForTimeout(o.settle ?? 1500);
    return { ctx, page, errors };
  }
  // run `go` and wait until `done` holds; the frames from the start until it held, and the three after (the new moment drawn)
  const timed = (page, go, done, extra = null) => page.evaluate(async ({ go, done, extra }) => {
    const sg = window.saga; window.__running = () => !(0, eval)(done); const t0 = performance.now(); (0, eval)(go);
    const ex = extra ? (0, eval)(extra) : null; let t1 = 0;
    while (performance.now() - t0 < 180000) { if ((0, eval)(done)) { t1 = performance.now(); break; } await new Promise((r) => setTimeout(r, 10)); }
    await new Promise((r) => setTimeout(r, 400));
    const g = window.__gaps(t0); window.__running = () => false;
    return { took: Math.round(t1 - t0), ...g, ms: (sg.testDoor || sg).sim.ms(), hash: (sg.testDoor || sg).sim.hash(), status: document.getElementById('status').textContent, ex: ex ? await ex : null, worker: performance.getEntriesByType('resource').some((r) => /runahead\.js/.test(r.name)), usable: sg.runs.usable() };
  }, { go, done, extra });

  // ---- dawn: To dawn, in the worker -------------------------------------------------------------------------------------
  const TODAWN = "const c = (sg.testDoor || sg).sim.sun(); window.__until = (sg.testDoor || sg).sim.ms() + Math.round(((((c.up - c.h + 24) % 24) || 24)) * 3600000); sg.pass(((c.up - c.h + 24) % 24) || 24)";
  const SKIPDONE = '!window.saga.state.skip';
  const a = await open();
  // the camera dragged and the clock tapped while it runs: when the tap came, and when the next frame was drawn
  const poke = `(async () => {
    const sg = window.saga, f0 = { x: sg.stage.focus.x, z: sg.stage.focus.z };
    await new Promise((r) => setTimeout(r, 500)); window.__drag = true;
    while (window.__drag) await new Promise((r) => setTimeout(r, 20));
    const moved = Math.hypot(sg.stage.focus.x - f0.x, sg.stage.focus.z - f0.z), during = !!sg.state.skip;
    window.__tap = true; while (window.__tap) await new Promise((r) => setTimeout(r, 20));
    return { moved, during, tap: window.__tapped, open: !document.querySelector('.clockpane, [data-pane=clock]')?.hidden };
  })()`;
  const driver = (async () => {
    const pg = a.page; await pg.waitForFunction(() => window.__drag, null, { polling: 20, timeout: 60000 });
    await pg.mouse.move(195, 500); await pg.mouse.down(); for (let i = 1; i <= 8; i++) await pg.mouse.move(195 + i * 12, 500 - i * 6); await pg.mouse.up();
    await pg.evaluate(() => { window.__drag = false; });
    await pg.waitForFunction(() => window.__tap, null, { polling: 20, timeout: 60000 });
    const clock = await pg.evaluate(() => { const b = [...document.querySelectorAll('.strip button')][0]; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, skip: !!window.saga.state.skip }; });
    await pg.evaluate(() => { addEventListener('click', (e) => { const t = performance.now(); requestAnimationFrame((f) => { window.__tapped = { frameAfter: Math.round(f - t), skip: !!window.saga.state.skip }; }); }, { capture: true, once: true }); });
    await pg.mouse.click(clock.x, clock.y); await pg.waitForTimeout(150);
    await pg.evaluate(() => { window.__tap = false; });
  })();
  const dawn = await timed(a.page, TODAWN, SKIPDONE, poke); await driver;
  const until = await a.page.evaluate(() => window.__until);
  await a.page.evaluate(() => window.saga.UI.closeAll?.());
  check(`To dawn in the worker: from the press until dawn is shown (${(dawn.took / 1000).toFixed(1)} s), ${dawn.n} frames, none more than ${GAP} ms apart (the longest ${Math.round(dawn.worst)} ms; the frame drawing the new moment after it: ${Math.round(dawn.after)} ms)`,
    dawn.worker && dawn.usable && dawn.worst <= GAP && dawn.n >= dawn.took / 50, JSON.stringify({ top: dawn.top, n: dawn.n }));
  check(`meanwhile the camera moves (dragged ${dawn.ex.moved.toFixed(2)} m while the skip ran) and a tap on the clock is answered, the next frame ${dawn.ex.tap && dawn.ex.tap.frameAfter} ms after it`,
    dawn.ex.moved > 0.5 && dawn.ex.during && dawn.ex.tap && dawn.ex.tap.skip && dawn.ex.tap.frameAfter <= GAP, JSON.stringify(dawn.ex));
  check(`it ends at dawn, at the moment asked for, with its line said ("${dawn.status}")`, dawn.ms === until && /went by\. It is 0[4-8]:\d\d on /.test(dawn.status), `${dawn.ms} vs ${until}`);
  const shot = async (page, name) => { const f = path.join(OUT, `NF-${name}-phone.png`); await page.screenshot({ path: f }); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, `NF-${name}-phone.png`)); } };
  // (a screenshot in the middle of a second one: the strip says how far it has got while the picture is drawn)
  await a.page.evaluate(() => window.saga.pass(14));
  await a.page.waitForTimeout(1500); await shot(a.page, 'dawn'); await a.page.evaluate(() => window.saga.pass(0));
  await a.ctx.close();

  // ---- the page's own way, for the record; the same world ---------------------------------------------------------------
  const b = await open('&ahead=0');
  const pdawn = await timed(b.page, TODAWN, SKIPDONE);
  await b.ctx.close();
  check(`the page's own way (?ahead=0) ends on the same world, hash for hash (${pdawn.hash}); its frames meanwhile, for the record: ${pdawn.n} in ${(pdawn.took / 1000).toFixed(1)} s, the longest gap ${Math.round(pdawn.worst)} ms, ${pdawn.over} over ${GAP}`,
    pdawn.hash === dawn.hash && pdawn.ms === dawn.ms && !pdawn.worker, `worker ${dawn.hash} at ${dawn.ms}, page ${pdawn.hash} at ${pdawn.ms}`);

  // ---- away: two hours, and two days ---------------------------------------------------------------------------------
  const awayRun = async (q, ms) => {
    const c = await open(q);
    const r = await c.page.evaluate(async (ms) => {
      const sg = window.saga; sg.setRate(1); await new Promise((r) => setTimeout(r, 300));
      let card = null; const cu = sg.furniture.catchUp; sg.furniture.catchUp = (o) => { card = cu(o); window.__card = card; return card; };
      const from = { save: (sg.testDoor || sg).sim.save(), ms: (sg.testDoor || sg).sim.ms() }; window.__away(ms); window.__card = null;
      return from;
    }, ms);
        const t = await timed(c.page, '0', '!!window.__card && !window.saga.state.skip && !window.saga.runs.busy()');
    if (process.env.TRACE) console.log(await c.page.evaluate(() => (window.__t || []).map((x) => x.join(':')).join(' ')), JSON.stringify(t.top), await c.page.evaluate(() => JSON.stringify(window.__frames.slice(-200).map(([t, r]) => Math.round(t) + (r ? '' : '.')))));
    const end = await c.page.evaluate(() => { const sg = window.saga; return { ms: (sg.testDoor || sg).sim.ms(), hash: (sg.testDoor || sg).sim.hash(), card: window.__card }; });
    // (lived again here, in this browser's own engine: node's last digit of an angle can differ from a browser's)
    const again = await c.page.evaluate(({ save, ms }) => { const s = window.__createSim({ state: save }); while (ms > 0) { const n = Math.min(ms, 60000); s.stepMs(n); ms -= n; } return s.hash(); }, { save: r.save, ms: end.ms - r.ms });
    await c.ctx.close();
    return { ...t, from: r, end, node: again };
  };
  if (part('away')) for (const [label, ms] of [['two hours', 2 * MS], ['two days', 48 * MS]]) {
    const wr = await awayRun('', ms), pr = await awayRun('&ahead=0', ms);
    check(`back after ${label} away, in the worker: until the catch-up card ("${wr.end.card}", ${(wr.took / 1000).toFixed(1)} s) ${wr.n} frames, none more than ${GAP} ms apart (the longest ${Math.round(wr.worst)} ms; the frame after: ${Math.round(wr.after)} ms)`,
      wr.worker && wr.worst <= GAP && /^While you were away, /.test(wr.end.card || ''), JSON.stringify({ top: wr.top, n: wr.n }));
    check(`after ${label} the world is the one lived from where the page was over the same span (${((wr.end.ms - wr.from.ms) / MS).toFixed(2)} h), a minute at a time: in the worker ${wr.end.hash}, the page's own way ${pr.end.hash} (its frames for the record: the longest gap ${Math.round(pr.worst)} ms, ${pr.over} over ${GAP}, in ${(pr.took / 1000).toFixed(1)} s)`,
      wr.end.hash === wr.node && pr.end.hash === pr.node && !pr.worker, `lived again ${wr.node} / ${pr.node}`);
  }

  // ---- fallback: the worker's file blocked, or a worker that fails --------------------------------------------------------
  if (part('fallback')) for (const [label, route] of [['the worker\'s file blocked (404)', (r) => r.fulfill({ status: 404, body: '' })],
    ['a worker that fails at its first run', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: "postMessage({ k: 'ready' }); onmessage = () => { throw new Error('NF: this worker fails'); };" })]]) {
    const f = await open('', route);
    const fd = await timed(f.page, TODAWN, SKIPDONE);
    const box = await f.page.evaluate(() => !!document.querySelector('[role=alert]'));
    await f.ctx.close();
    check(`${label}: To dawn is lived by the page itself, nothing said (no box, no error), and ends on the same world (${fd.hash})`, !fd.usable && fd.hash === dawn.hash && fd.ms === dawn.ms && !box && !f.errors.length && /went by\./.test(fd.status), `${fd.hash} at ${fd.ms}${f.errors.length ? '; ' + f.errors.slice(0, 2).join(' | ') : ''}`);
  }

  // ---- kept: nobody presses Save ---------------------------------------------------------------------------------------
  const READ = () => { window.__readKept = () => new Promise((ok) => { const o = indexedDB.open('emberwick'); o.onsuccess = () => { const g = o.result.transaction('kept').objectStore('kept').get('saga'); g.onsuccess = () => { const r = g.result; o.result.close(); ok(r ? { ms: r.state.ms, at: r.at, b: r.b } : null); }; }; o.onerror = () => ok(null); }); };
  const readKept = (page) => page.evaluate(() => new Promise((ok) => { const o = indexedDB.open('emberwick'); o.onsuccess = () => { const g = o.result.transaction('kept').objectStore('kept').get('saga'); g.onsuccess = () => { const r = g.result; o.result.close(); ok(r ? { ms: r.state.ms, at: r.at, b: r.b } : null); }; }; o.onerror = () => ok(null); }));
  const hide = (page) => page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); const at = (window.saga.testDoor || window.saga).sim.ms(); document.dispatchEvent(new Event('visibilitychange')); return at; });
  if (part('kept')) {
    const k = await open();
    await k.page.evaluate(() => window.saga.pass(24 * 91));                        // a season: long enough to be in the middle of
    await k.page.waitForTimeout(3000);
    const from = await k.page.evaluate(() => window.saga.state.skip.from);
    const atHide = await hide(k.page); await k.page.waitForTimeout(800);
    const rec = await readKept(k.page), shown = await k.page.evaluate(() => (window.saga.testDoor || window.saga).sim.ms());
    await k.page.waitForTimeout(4000);
    const later = await k.page.evaluate(() => (window.saga.testDoor || window.saga).sim.ms());
    check(`hidden in the middle of a season let pass: the valley is put away at the moment shown when it was hidden, or a later one shown since (a moment comes every two seconds while hidden: ${((rec?.ms - from) / MS).toFixed(1)} h on, hidden at ${((atHide - from) / MS).toFixed(1)} h), and the worker goes on while it is hidden (${((later - atHide) / MS).toFixed(1)} h more in four seconds)`,
      rec && rec.ms >= atHide && rec.ms <= shown && rec.ms > from && later > atHide && rec.b === BUILD, JSON.stringify(rec));
    // closed in the middle (pagehide), then opened again: there, at that moment or later
    await k.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await k.page.waitForTimeout(1500);
    const atClose = await k.page.evaluate(() => (window.saga.testDoor || window.saga).sim.ms());
    await k.page.goto('about:blank');                                              // (left: pagehide)
    await k.page.close();
    const k2 = await open('', null, { ctx: k.ctx, bind: false, settle: 500 });
    const back = await k2.page.evaluate(() => window.saga.found);
    check(`closed in the middle of it (pagehide): the page opens again on the valley as it was shown then or later (${back && ((back.ms - from) / MS).toFixed(1)} h on; ${((atClose - from) / MS).toFixed(1)} h when it was closed)`, back && back.ms >= atClose && back.ms > from, JSON.stringify(back));
    await k.ctx.close();
  }
  if (part('kept')) {
    // an owed run hidden: put away with what it still owes; a run ended: put away within two seconds
    const h = await open(); await h.page.evaluate(READ);
    const st = await h.page.evaluate(async () => {
      const sg = window.saga; sg.setRate(1); await sg.keep(); await new Promise((r) => setTimeout(r, 300)); window.__away(3 * 3600000 - 60000);
      while (!sg.runs.busy()) await new Promise((r) => setTimeout(r, 5));
      const owing = sg.runs.owing(); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); const at = (sg.testDoor || sg).sim.ms(), busy = sg.runs.busy(); document.dispatchEvent(new Event('visibilitychange'));
      // (read at once: the run soon ends, and what is put away then owes nothing)
      for (let i = 0; i < 100; i++) { const r = await window.__readKept(); if (r && r.ms === at) return { busy, owing, at, rec: r, now: Date.now() }; await new Promise((r) => setTimeout(r, 5)); }
      return { busy, owing, at, rec: await window.__readKept(), now: Date.now() };
    });
    const { at, rec, now } = st;
    check(`hidden while catching up (${(st.owing / MS).toFixed(2)} h still owed in the worker): put away at the moment shown, dated back by what it still owes (${((now - rec.at) / MS).toFixed(2)} h)`, st.busy && rec && rec.ms === at && now - rec.at >= st.owing - 1000, JSON.stringify({ st, rec }));
    await h.ctx.close();
    const e = await open();
    const end = await e.page.evaluate(async () => { const sg = window.saga; sg.pass(5); while (sg.state.skip) await new Promise((r) => setTimeout(r, 20)); const ms = (sg.testDoor || sg).sim.ms(); await new Promise((r) => setTimeout(r, 2000)); return ms; });
    const rec2 = await readKept(e.page);
    check(`five hours let pass and ended: put away within two seconds, nobody pressing Save (${rec2 && ((rec2.ms - end) / MS).toFixed(2)} h from the end)`, rec2 && rec2.ms === end, JSON.stringify(rec2));
    await e.ctx.close();
  }
  if (part('kept')) {
    // a valley a build 35 page kept opens in this build
    const o = await open();
    const h35 = await o.page.evaluate(async () => { const sg = window.saga, S = (sg.testDoor || sg).sim.S; await sg.keeper.write({ v: 1, b: 35, t: Math.round(S.ms / 3600000), of: null, at: Date.now(), rate: 0, was: 1, away: true, held: null, snowLay: false, view: {} }, S, () => (sg.testDoor || sg).sim.save()); sg.keeper.hold({ why: 'test' }); return (sg.testDoor || sg).sim.hash(); });      // (and nothing more written by this page: it is build 35's)
    await o.page.close();
    const o2 = await open('', null, { ctx: o.ctx, bind: false, settle: 500 });
    const opened = await o2.page.evaluate(() => ({ found: !!window.saga.found, hash: (window.saga.testDoor || window.saga).sim.hash(), copied: window.saga.keeper.copies.map((m) => m.why) }));
    check(`a valley a build 35 page kept opens in build 36, as it was (${opened.hash}), a copy of it kept first (${opened.copied.join(', ')})`, opened.found && opened.hash === h35 && opened.copied.includes('update'), JSON.stringify(opened));
    await o.ctx.close();
  }

  await browser.close(); server.close();
  const failed = results.filter((x) => !x).length;
  console.log(`\n(NF: ${secs(T0)} s)\n${failed ? `${failed} failed` : 'all passed'}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
