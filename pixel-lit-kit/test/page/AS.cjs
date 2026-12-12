// AS: cards on request (build 37). The cards, the books and the pages of a life (a life, a family, a village's history,
// the legends, the Chronicle's stories) are asked for by ref through one route (demo/saga/page/route.js) and answered by
// the simulation's teller (demo/saga/tell.js) wherever the simulation runs: in the page, or in the worker while it runs
// the world ahead. A server would answer the same questions (build 38).
//   node     on the world of ten years (test/fixtures/saga-b24-y10.json.gz): every card reached from the people and the
//            villages by their links (up to 600), each with every section open, every book's every page and the
//            pages of a life: (a) each answer is plain data, as a server would send it (strings, numbers, booleans, null,
//            lists and plain objects; no function, no element, no object of the world's own); (b) a teller bound to a
//            copy of the world made from its save (as the worker's is) gives the same answers, word for word; (c) asking
//            leaves the world as it was (sim.hash).
//   page     the page as a visitor's runs, the same world bound: a card opened the page's way is drawn at once (the time
//            to open one, median and worst of every kind); then a season let pass, run in the worker: while it runs, a
//            card opened is drawn at once from what the world shown says and then from the worker's answer, of the world
//            as it has got to (the time until that answer is drawn); a book's page the same; when the run ends the route
//            asks the page's teller again; no error.
// (That no page file looks inside the simulation, but the files named there, is test/reads.cjs.)
// Run: node test/page/AS.cjs          (about a minute)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), { pathToFileURL } = require('url');
const root = process.env.ROOT || path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const WORLD = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/fixtures/saga-b24-y10.json.gz'))).toString('utf8');
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/as/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const T0 = Date.now(), secs = (t) => ((Date.now() - t) / 1000).toFixed(1), results = [], numbers = {};
const check = (name, pass, detail = '') => { results.push(!!pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  (${detail}) [${secs(T0)} s]`); };
const b = `?b=${(fs.readFileSync(path.join(root, 'demo/saga.js'), 'utf8').match(/build: (\d+)/) || [0, 36])[1]}`;
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

(async () => {
  // ---- node: the teller's answers -------------------------------------------------------------------------------------
  const sagaDir = path.join(root, 'demo/saga'), imp = (f) => import(pathToFileURL(path.join(sagaDir, f)).href + b);
  const { createSim } = await imp('sim.js'), { createTeller } = await imp('tell.js');
  const A = createSim({ state: WORLD }), B = createSim({ state: A.save() }), h0 = A.hash(), T = createTeller();
  // the questions: every card reached from the people and the villages by its links and Also, each with all its sections
  // open; every book's every page; the strip, the clock, the map, the catch-up card
  T.bind(A);
  // (first a few of every kind the page can pick, the last lines on record, tales, places and the sky; then the villages and
  // the people)
  const few = (kind) => (T.answer({ q: 'list', kind }) || []).slice(0, 8);
  const seeds = [...['gathering', 'grave', 'animal', 'lamp', 'fire', 'building', 'tree'].flatMap(few), ...A.S.events.slice(-12).map((e) => `e${e.id}`), ...A.S.tales.slice(0, 8).map((t) => `t${t.id}`), ...A.S.places.slice(0, 4).map((pl) => `pl${pl.id}`), 'wx0'];
  const seen = new Set(), queue = [...seeds, ...A.S.villages.map((v) => `v${v.id}`), ...A.S.people.map((p) => `p${p.id}`)], reqs = [];
  while (queue.length && seen.size < 600) {
    const ref = queue.shift(); if (seen.has(ref)) continue; seen.add(ref);
    const a = T.answer({ q: 'card', ref, open: [] }); if (!a) continue;
    const open = a.m.sections.filter((s) => !s.row).map((s) => [s.key, null]);
    reqs.push({ q: 'card', ref, open, facts: true });
    for (const r of [...a.m.links, ...Object.keys(a.names)]) if (!seen.has(r)) queue.push(r);
  }
  for (const bk of T.answer({ q: 'books' })) for (const pg of T.answer({ q: 'book', id: bk.id, op: 'pages' })) reqs.push(bk.card ? { q: 'book', id: bk.id, op: 'card', page: pg.id } : { q: 'book', id: bk.id, op: 'draw', page: pg.id });
  reqs.push({ q: 'strip' }, { q: 'clock' }, { q: 'away', from: A.S.events[Math.max(0, A.S.events.length - 400)].id }, { q: 'map', op: 'names' }, { q: 'map', op: 'dots' }, { q: 'map', op: 'pins', all: true, gap: 4 }, { q: 'founding' });
  // (each asked with the viewer's own as they were at first, so that both tellers are asked the same: tell/base.js keepView)
  const V0 = T.answer({ q: 'views' }); for (const r of reqs) r.views = V0;
  const kinds = new Map(); for (const r of reqs) if (r.q === 'card') { const k = T.answer({ q: 'ref', ref: r.ref })?.kind; if (k) kinds.set(k, (kinds.get(k) || 0) + 1); }
  // (a) plain data, and none of the world's own objects
  const world = new Set(); (function walk(x, d) { if (!x || typeof x !== 'object' || world.has(x) || d > 12) return; world.add(x); if (ArrayBuffer.isView(x)) return; for (const k in x) walk(x[k], d + 1); }(A.S, 0));
  const bad = [];
  const plain = (x, where) => {
    if (x === null || ['string', 'number', 'boolean'].includes(typeof x)) return;
    if (typeof x !== 'object') { bad.push(`${where}: a ${typeof x}`); return; }
    if (world.has(x)) { bad.push(`${where}: an object of the world's own`); return; }
    if (ArrayBuffer.isView(x)) return;
    const proto = Object.getPrototypeOf(x); if (!Array.isArray(x) && proto !== Object.prototype && proto !== null) { bad.push(`${where}: a ${proto && proto.constructor && proto.constructor.name}`); return; }
    for (const k in x) plain(x[k], `${where}.${k}`);
  };
  const t1 = Date.now(), here = reqs.map((r) => { const a = T.answer(r); plain(a, `${r.q}:${r.ref || r.id || ''}`); return JSON.stringify(a); }), hereMs = Date.now() - t1;
  check(`(a) every answer is plain data, as a server would send it: ${reqs.length} questions (${reqs.filter((r) => r.q === 'card').length} cards of ${kinds.size} kinds, every section open; ${reqs.filter((r) => r.q === 'book').length} pages of the books; the strip, the clock, the map, the catch-up card)`, !bad.length && kinds.size >= 12, bad.slice(0, 4).join('; ') || [...kinds].map(([k, n]) => `${k} ${n}`).join(', '));
  // (b) a copy of the world, as the worker is handed it, says the same
  T.bind(B); const there = reqs.map((r) => JSON.stringify(T.answer(r))); T.bind(A);
  const differ = reqs.filter((r, i) => here[i] !== there[i]);
  check('(b) a teller bound to a copy of the world made from its save (as the worker\'s is) answers every one of them word for word the same', !differ.length, differ.slice(0, 3).map((r) => `${r.q} ${r.ref || r.id}`).join(', ') || `${reqs.length} the same`);
  check(`(c) asking leaves the world as it was (sim.hash ${h0})`, A.hash() === h0 && B.hash() === h0, `${A.hash()} ${B.hash()}`);
  numbers.node = { questions: reqs.length, cards: reqs.filter((r) => r.q === 'card').length, kinds: kinds.size, ms: hereMs };

  // ---- the page ---------------------------------------------------------------------------------------------------------
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch(GL);
  try {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 860 } }), page = await ctx.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://localhost:${server.address().port}/saga.html?look=5&rate=0`);
    await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
    await page.evaluate(async (b) => {
      const sg = window.saga; sg.panel.fold(); await document.fonts.ready;
      const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/as/world')).text();
      sg.setRate(0); sg.bind(createSim({ state: text }));
    }, b);
    await page.waitForTimeout(1000);
    // the page's way: each kind's cards opened, timed (as UI-1 times them: from the open to the card in the document)
    const mine = await page.evaluate(async (refs) => {
      const sg = window.saga, f = sg.furniture, out = { ms: [], byKind: {}, here0: sg.route.answered.here, away0: sg.route.answered.away };
      for (const ref of refs) {
        const t0 = performance.now(); f.open(ref, { fresh: true }); const ms = performance.now() - t0;
        const k = sg.UI.kindOf(ref); (out.byKind[k] ||= []).push(ms); out.ms.push(ms);
        if (!document.querySelector(`.card2[data-ref="${ref}"]`)) out.missing = ref;
        await new Promise((r) => setTimeout(r, 0));
      }
      out.here = sg.route.answered.here - out.here0; out.away = sg.route.answered.away - out.away0;
      return out;
    }, [...seen].filter((r, i) => i % 3 === 0).slice(0, 150));
    const worstKind = Object.entries(mine.byKind).map(([k, a]) => [k, Math.max(...a)]).sort((x, y) => y[1] - x[1])[0];
    numbers.pageWay = { cards: mine.ms.length, median: +med(mine.ms).toFixed(2), worst: +Math.max(...mine.ms).toFixed(2), worstKind };
    check(`the page's way: a card opened is drawn at once, asked of the teller in the page (${mine.ms.length} cards: median ${med(mine.ms).toFixed(1)} ms, worst ${Math.max(...mine.ms).toFixed(1)} ms, ${worstKind[0]}); every one in the document, none asked away`, !mine.missing && mine.away === 0 && mine.here > 0 && med(mine.ms) < 25, JSON.stringify({ missing: mine.missing, here: mine.here, away: mine.away }));
    // a season let pass, run in the worker: cards and a book's page while it runs
    const run = await page.evaluate(async (refs) => {
      const sg = window.saga, f = sg.furniture, R = sg.route, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      sg.UI.closeAll(); await wait(50);
      sg.pass(24 * 91);
      for (let i = 0; i < 400 && !R.isAway(); i++) await wait(10);
      const out = { away: R.isAway(), cards: [], shown0: (sg.testDoor || sg).sim.ms() };
      for (const ref of refs) {
        if (!R.isAway()) break;
        const a0 = R.answered.away, t0 = performance.now(); f.open(ref, { fresh: true }); const at = performance.now() - t0;
        const drawn = !!document.querySelector(`.card2[data-ref="${ref}"]`);
        let t1 = 0; for (let i = 0; i < 300; i++) { if (R.answered.away > a0) { t1 = performance.now() - t0; break; } await wait(2); }
        await wait(0);
        out.cards.push({ ref, at, drawn, answer: t1, text: (document.querySelector('.card2')?.textContent || '').length });
      }
      // what the worker says is of the world as it has got to: the strip's clock, asked of it, is not behind the picture's
      out.strip = await new Promise((r) => { if (!R.isAway()) return r(null); R.ask({ q: 'strip' }, (a) => r(a && a.ms)); });
      out.shown = (sg.testDoor || sg).sim.ms();
      // a book's page while it runs: drawn at once, and drawn again when the worker answers
      if (R.isAway()) { const a0 = R.answered.away, t0 = performance.now(); sg.UI.openBook('chronicle'); sg.panel.update(true); sg.furniture.second(); const at = performance.now() - t0; let t1 = 0; for (let i = 0; i < 300; i++) { if (R.answered.away > a0) { t1 = performance.now() - t0; break; } await wait(2); } out.book = { at, answer: t1, text: (document.querySelector('.bkbody')?.textContent || '').length }; }
      sg.pass(0); for (let i = 0; i < 500 && (sg.state.skip || sg.runs.busy()); i++) await wait(10);
      const h0 = R.answered.here; sg.UI.closeAll(); await wait(50); f.open(refs[0], { fresh: true });
      out.after = { away: R.isAway(), here: R.answered.here - h0, drawn: !!document.querySelector(`.card2[data-ref="${refs[0]}"]`) };
      return out;
    }, [...seen].filter((r, i) => i % 7 === 1).slice(0, 25));
    const ans = run.cards.filter((c) => c.answer > 0).map((c) => c.answer), at = run.cards.map((c) => c.at);
    numbers.workerRun = { cards: run.cards.length, openMedian: +med(at).toFixed(2), openWorst: +Math.max(0, ...at).toFixed(2), answerMedian: +med(ans).toFixed(1), answerWorst: +Math.max(0, ...ans).toFixed(1), book: run.book };
    check('a season let pass runs in the worker, and the route asks it while it runs', run.away, JSON.stringify({ away: run.away }));
    check(`while it runs, a card opened is drawn at once (${run.cards.length} cards: median ${med(at).toFixed(1)} ms, worst ${Math.max(0, ...at).toFixed(1)} ms) and drawn again from the worker's answer (median ${med(ans).toFixed(0)} ms, worst ${Math.max(0, ...ans).toFixed(0)} ms after the tap)`, run.cards.length >= 5 && run.cards.every((c) => c.drawn && c.text > 0) && ans.length === run.cards.length && med(at) < 25 && Math.max(...ans) < 1000, JSON.stringify(run.cards.slice(0, 3)));
    check(`the worker's answers are of the world as it has got to: its strip's clock (${run.strip}) is not behind the picture's (${run.shown0} when the cards were first asked)`, run.strip != null && run.strip >= run.shown0, `${run.strip} ${run.shown0} ${run.shown}`);
    check(`a book's page while it runs: drawn at once (${run.book && run.book.at.toFixed(1)} ms), and again from the worker's answer (${run.book && run.book.answer.toFixed(0)} ms)`, run.book && run.book.text > 0 && run.book.answer > 0 && run.book.at < 100, JSON.stringify(run.book));
    check('when the run ends, the route asks the page\'s teller again: a card opened is drawn at once from it', !run.after.away && run.after.here > 0 && run.after.drawn, JSON.stringify(run.after));
    check('no error in the page', !errors.length, errors.slice(0, 3).join(' | '));
  } finally { await browser.close(); server.close(); }
  console.log(`numbers: ${JSON.stringify(numbers)}`);
  const ok = results.filter(Boolean).length;
  console.log(`\n${ok}/${results.length} checks passed in ${secs(T0)} s`);
  process.exit(ok === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
