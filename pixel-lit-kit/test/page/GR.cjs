// GR, the grass (build 28): no dark specks of soil in the Saga's meadows, and the kit's other pages as they were but for
// their few. Build 26 (and 27, which drew the grass as 26 did) drew bare soil (#3a2f2a) wherever no blade covered a
// pixel, so open grass was flecked with near-black specks; build 28 grows open grass thicker (demo/saga/page/groundview.js),
// and under thick grass a gap is the grass's own dark green shade (src/grass.js). Build 26's grass is drawn beside this
// tree's: this tree served with build 26's src/grass.js and groundview.js (9a4ca58, its stamp) in their place, their
// stamps made this tree's, so that the grass is all that differs. Each picture is drawn again as it stands and read back
// (see GRAB): a speck is a pixel with some of the soil's colour in it that looks like bare earth (within 12 levels of the
// colour a gap of bare soil has there, in the same light).
//   specks  the Saga at a phone's size (390x844, 2 pixels to the point), the furniture out of the layout, held still on an
//           open meadow (the spring world saga-b24-d40, Year 1 Spring 41, lived in node to 10:00; tile 22,73, where the
//           look was chosen), at Full (?look=0) and Short grass (?look=3, rows 4, lean 1): specks are under 1 in 1000 of
//           the ground's pixels (those the picture loses when the ground is hidden: over half of it, the rest trees).
//           Build 26's grass, measured the same way, is over 1 in 100 at each (1.7% and 4.2%; 1.7% and 3.8% on the
//           screenshots the look was chosen by): the measure sees them. Drawing the frame twice changes no pixel (else
//           the measure is void).
//   others  the kit's other pages that draw grass, all on createGround's soft 0, as test/validate.cjs draws them: the
//           Campfire (index.html: day, night and dusk), Emberwick (life.html) and the character workshop
//           (characters.html), each its first frame and a second on: what differs from build 26 is under 2% of the
//           picture (0.5% to 0.9%), and every pixel of it one where build 26's soil showed (a gap under thick grass, now
//           its shade); trodden clearings and paths keep their soil. Build 26's frames hash as validate.cjs's golden
//           frames did from build 18 to build 27 (B18 below: the side drawn here is build 26's picture), and this tree's
//           as validate.cjs's goldens do since build 28: so this is what holds those goldens to build 18's pictures but
//           for the gaps in the grass.
// Run: node test/page/GR.cjs        (about 22 s on four cores: four browsers side by side)
// Screenshots: test/page/out/GR-meadow-look{0,3}.png (this tree) and GR-meadow-look{0,3}-b26.png (not committed).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { execFileSync } = require('child_process'), { pathToFileURL } = require('url');

const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const REV26 = process.env.GR_REV || '9a4ca58', MEADOW = [22, 73], LOOKS = [0, 3];
// test/validate.cjs's golden frames from build 18 to build 27, and as it keeps them now
// (since build 62 Emberwick's first frame has build 62's shrine in it, on both sides: build 26's grass drawn with it hashes
// 2d699801, where it hashed 666e537c with the old shrine; its frame a second on is as it was)
const B18 = { index: { day: '651ff02b', night: 'faa21ea7', dusk: '786d9f52' }, life: { f0: '2d699801', f1: 'ac890b2b' }, characters: { f0: '2bc41ef2', f1: '54ea6473' } };
const GOLDEN = Function(`return (${fs.readFileSync(path.join(root, 'test/validate.cjs'), 'utf8').match(/const GOLDEN = (\{[\s\S]*?\n\});/)[1]})`)();
const results = [], check = (name, pass, detail = '') => { results.push(!!pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  (${detail})`); };
const T0 = Date.now(), secs = (t) => ((Date.now() - t) / 1000).toFixed(1), pct = (n, d) => `${(100 * n / d).toFixed(3)}%`;

// ---- build 26's grass, from git, its stamps made this tree's ----
const stamp = (fs.readFileSync(path.join(root, 'saga.html'), 'utf8').match(/demo\/saga\.js\?b=(\d+)/) || [])[1];
const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: root }).toString().trim(), sub = path.relative(top, root).split(path.sep).join('/');
const old = (f) => Buffer.from(execFileSync('git', ['show', `${REV26}:${sub ? `${sub}/` : ''}${f}`], { cwd: top }).toString('utf8').replace(/\?b=\d+/g, `?b=${stamp}`));
// (build 36's page asks groundview.js for softly(), which brings the ground up to date a little each frame after a moment
// from the worker; build 26's groundview has none, so it is given one that does nothing: the meadow is drawn at rest)
const shim = (buf, name, code) => (new RegExp(`export function ${name}\\b`).test(buf.toString('utf8')) ? buf : Buffer.concat([buf, Buffer.from(`\n${code}\n`)]));
// (build 67's page draws the ground near the camera in a window it moves over the land, and asks groundview.js where the
// window is (win), for one tile's look past it (tileLook) and for the pieces changed past it (outside); build 26's ground
// is the whole valley, so its window is the valley, nothing lies past it in the land, and nothing is ever asked of it)
const GV26 = [['softly', 'export function softly() {}'], ['win', 'export const win = () => [0, 0, 120];'], ['outside', 'export const outside = new Map();'], ['tileLook', 'export function tileLook() { return null; }']]
  .reduce((buf, [name, code]) => (new RegExp(`export (function|const) ${name}\\b`).test(buf.toString('utf8')) ? buf : Buffer.concat([buf, Buffer.from(`\n${code}\n`)])), old('demo/saga/page/groundview.js'));
const B26 = { 'src/grass.js': old('src/grass.js'), 'demo/saga/page/groundview.js': GV26 };

// ---- serving: this tree, or this tree with build 26's grass ----
let meadow = '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png' };
const serve = (over) => new Promise((ok) => {
  const s = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html');
    if (u === '/gr/meadow') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(meadow); }
    const send = (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(u)] || 'application/octet-stream' }); res.end(d); };
    if (over[u.slice(1)]) send(null, over[u.slice(1)]); else fs.readFile(path.join(root, u), send);
  });
  s.listen(0, () => ok({ s, url: `http://localhost:${s.address().port}` }));
});

// the Saga's clock held and its dice loaded (as test/page/R0.cjs, without telling three.js's draws apart); the other
// pages' Math.random seeded as test/validate.cjs seeds it
const FREEZE = () => {
  let a = 0x2545f491; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const D = 1767225600000, Real = Date; function Held(...v) { if (!new.target) return new Real(D).toString(); return v.length ? new Real(...v) : new Real(D); }
  Held.prototype = Real.prototype; Held.now = () => D; Held.UTC = Real.UTC; Held.parse = Real.parse; window.Date = Held;
  let at = 1000; performance.now = () => at; window.__grAt = (t) => { at = t; };
};
const SEEDED = () => { let s = 12345; Math.random = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296; };
const BARE = '#panel,.mast,#status,.saga .map,.saga .tools,.saga .strip,.saga .bar,.saga .board,.saga .coach,.saga .catchup,.saga .inview{display:none!important}';
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

// In a page: the ground (the mesh drawing the grass), and the picture drawn again as it stands (the scene's clock
// unchanged), read back: as it is; again (nothing may change); with the soil made magenta (a pixel that changes has some
// of the soil's colour in it). On the meadow (speck) also: with no grass and no terrain map, bare soil everywhere (the
// colour each pixel would have if it were a gap of bare earth, in the same light: build 26's gaps are that to the bit);
// and with the ground hidden (a pixel that changes is the ground's). A speck is a pixel with some soil in it whose colour
// is within SPECK of bare soil's there: one that looks like earth. (Where a path's, a rock's or a field's colour fades out
// at its edge under thick grass, a gap is mostly that colour and the understory's, with a share of soil: counted apart,
// as soil showing.) The other pages' pictures come back whole, with where soil showed, to be set side by side; and each
// picture's FNV-1a hash, as test/validate.cjs hashes its golden frames.
const SPECK = 12;
const GRAB = async ([SPECK, speck]) => {
  const st = window.__st, ground = st.scene.children.find((o) => o.material?.uniforms?.uMask), U = ground.material.uniforms, time = st.uniforms.uTime.value;
  const grab = () => { st.render(time); return st.readPixels(); };
  // (the picture as it is drawn last, so that it is left as it was)
  const soil = U.uSoil.value.clone(); U.uSoil.value.setRGB(1, 0, 1); const m = grab(); U.uSoil.value.copy(soil);
  let earth = null, bare = null;
  if (speck) {
    const THREE = await import('three'), none = new THREE.DataTexture(new Uint8Array(4), 1, 1), mask = U.uMask.value, tint = U.uHasTint.value; none.needsUpdate = true;
    U.uMask.value = none; U.uHasTint.value = 0; earth = grab(); U.uMask.value = mask; U.uHasTint.value = tint; none.dispose();
    ground.visible = false; bare = grab(); ground.visible = true;
  }
  const a = grab(), again = grab();
  const differ = (p, q) => { let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) n++; return n; };
  let soilPx = 0, speckPx = 0, groundPx = 0, h = 0x811c9dc5; const soilMap = new Uint8Array(a.length / 4);
  for (let i = 0, k = 0; i < a.length; i += 4, k++) {
    if (speck && (a[i] !== bare[i] || a[i + 1] !== bare[i + 1] || a[i + 2] !== bare[i + 2])) groundPx++;
    if (a[i] !== m[i] || a[i + 1] !== m[i + 1] || a[i + 2] !== m[i + 2]) {
      soilPx++; soilMap[k] = 1;
      if (speck && Math.max(Math.abs(a[i] - earth[i]), Math.abs(a[i + 1] - earth[i + 1]), Math.abs(a[i + 2] - earth[i + 2])) <= SPECK) speckPx++;
    }
  }
  for (let i = 0; i < a.length; i++) { h ^= a[i]; h = Math.imul(h, 16777619) >>> 0; }
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const out = { fnv: h.toString(16).padStart(8, '0'), w: st.width, h: st.height, noise: differ(a, again), soilPx, speckPx, groundPx, rows: U.uMaxH.value, cols: U.uCols.value };
  return speck ? out : { ...out, px: b64(a), soil: b64(soilMap) };
};

// ---- the Saga's meadow ----
// (each step in a page of its own, opened with its ?look=: a step chosen in a page already drawn keeps some of what the
// first step drew, so that build 26's Short grass measures 3.6% there and 3.8% as opened)
async function meadowRun(lane, b, tag) {
  const out = {}, errors = [];
  for (const lk of LOOKS) { const r = await meadowLook(lane, b, tag, lk); out[lk] = r.out; errors.push(...r.errors); out.where = r.where; }
  return { out, errors, where: out.where };
}
async function meadowLook(lane, b, tag, lk) {
  const ctx = await lane.newContext(PHONE); await ctx.addInitScript(FREEZE);
  await ctx.addInitScript((css) => { addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = css; document.head.append(st); }); }, BARE);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${b.url}/saga.html?seed=7&manual=1&rate=0&look=${lk}`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  await page.evaluate(async (focus) => {
    const sg = window.saga, v = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    await document.fonts.ready; sg.panel?.fold?.(); sg.layout(true);
    const { createSim } = await import(`./demo/saga/sim.js${v}`), text = await (await fetch('/gr/meadow')).text();
    sg.setRate(0); sg.bind(createSim({ state: text })); sg.state.sel = 0; sg.focusOn(focus[0], focus[1]); sg.layout(true);
    window.__st = sg.stage; window.__T = 5000;
    window.__frames = (n) => { for (let i = 0; i < n; i++) { window.__T += 100; window.__grAt(window.__T); sg.frame(window.__T); } };
  }, MEADOW);
  // (a few frames drawn: nobody stands on the meadow, and once the world is bound no sheet in view is left to bake, as
  // the page's own queues say from the first frame on; the wind builds over them as on any page bound at rest)
  await page.evaluate(() => window.__frames(8));
  const out = await page.evaluate(GRAB, [SPECK, true]);
  await page.screenshot({ path: path.join(OUT, `GR-meadow-look${lk}${tag}.png`), animations: 'disabled', caret: 'hide' });
  const where = await page.evaluate(() => { const S = (window.saga.testDoor || window.saga).sim.S; return `${(window.saga.testDoor || window.saga).sim.calendar().label}, ${(S.t % 24).toFixed(2)} h, ${S.weather.kind}`; });
  await ctx.close();
  return { out, errors, where };
}

// ---- the kit's other pages ----
// (the frames test/validate.cjs hashes: the campfire at noon, at night and at dusk; Emberwick's and the character
// workshop's first frame and a second on; each with where validate.cjs keeps its hash)
const PAGES = {
  campfire: ['index.html?manual=1&mode=day', () => window.demo, [
    ['campfire day', 'index.day', () => { const d = window.demo; window.__st = d.stage; d.clock.hour = 12.5; d.frame(3); }],
    ['campfire night', 'index.night', () => { const d = window.demo; d.clock.hour = 23; d.frame(3); }],
    ['campfire dusk', 'index.dusk', () => { const d = window.demo; d.clock.hour = 17.3; d.frame(7.25); }],
  ]],
  emberwick: ['life.html?manual=1', () => window.life, [
    ['Emberwick first frame', 'life.f0', () => { const w = window.life; window.__st = w.stage; w.view.people.forEach((p, i) => { p.t = i * 0.37; }); w.frame(0); }],
    ['Emberwick a second on', 'life.f1', () => { const w = window.life; for (let i = 1; i <= 20; i++) w.frame(i * 0.05); }],
  ]],
  workshop: ['characters.html?manual=1&hour=13', () => window.workshop, [
    ['character workshop first frame', 'characters.f0', () => { const w = window.workshop; window.__st = w.stage; w.frame(0); }],
    ['character workshop a second on', 'characters.f1', () => { const w = window.workshop; for (let i = 1; i <= 20; i++) w.frame(i * 0.05); }],
  ]],
};
async function othersRun(lane, b, which) {
  const shots = {}, errors = [];
  const go = async (url, ready, draw) => {
    const page = await lane.newPage({ viewport: { width: 1440, height: 860 } });
    page.on('pageerror', (e) => errors.push(`${url}: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') errors.push(`${url}: ${m.text()}`); });
    await page.addInitScript(SEEDED); await page.goto(`${b.url}/${url}`); await page.waitForFunction(ready, null, { timeout: 120000, polling: 100 });
    for (const [name, key, step] of draw) { await page.evaluate(step); shots[name] = { key, ...await page.evaluate(GRAB, [SPECK, false]) }; }
    await page.close();
  };
  for (const k of which) await go(...PAGES[k]);
  return { shots, errors };
}

(async () => {
  // the meadow, lived in node with this tree's sim (a minute a step, as the page lives it) from 06:00 to 10:00
  const t = Date.now(), { createSim } = await import(pathToFileURL(path.join(root, 'demo/saga/sim.js')).href);
  const w = createSim({ state: zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/fixtures/saga-b24-d40.json.gz'))).toString('utf8') });
  const to = (Math.floor(w.S.ms / 3600000 / 24) * 24 + 10) * 3600000 + (w.S.t % 24 > 10 ? 24 * 3600000 : 0);
  while (w.S.ms < to) w.stepMs(Math.min(60000, to - w.S.ms));
  meadow = w.save();
  console.log(`(the meadow: ${w.calendar().label}, ${(w.S.t % 24).toFixed(2)} h, ${w.S.weather.kind}, tile ${MEADOW}, made in ${secs(t)} s; build 26's grass from ${REV26})`);
  fs.mkdirSync(OUT, { recursive: true });

  // four browsers side by side (two pages drawing at once in one browser each go about five times slower under
  // SwiftShader), this tree's grass in two and build 26's in two, each pair about as long: the meadow at both steps and
  // then the workshop (about 20 s), the campfire and Emberwick (about 22 s)
  const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
  const lanes = await Promise.all([0, 1, 2, 3].map(() => chromium.launch(GL)));
  const A = await serve({}), B = await serve(B26);
  const run = async (lane, b, tag, meadowToo, pages) => {
    const m = meadowToo ? await meadowRun(lane, b, tag) : { out: {}, errors: [] }, o = await othersRun(lane, b, pages);
    return { out: m.out, where: m.where, shots: o.shots, errors: [...m.errors, ...o.errors] };
  };
  const L = await Promise.all([run(lanes[0], A, '', true, ['workshop']), run(lanes[1], B, '-b26', true, ['workshop']), run(lanes[2], A, '', false, ['campfire', 'emberwick']), run(lanes[3], B, '-b26', false, ['campfire', 'emberwick'])]);
  const [ma, mb] = L, oa = { shots: { ...L[2].shots, ...L[0].shots } }, ob = { shots: { ...L[3].shots, ...L[1].shots } };
  for (const lk of LOOKS) {
    const a = ma.out[lk], b = mb.out[lk];
    check(`the Saga's meadow at a phone's size, ?look=${lk} (grass rows ${a.rows}, lean ${a.cols}): ${a.speckPx} specks of soil in ${a.groundPx} ground pixels (of ${a.w * a.h}), ${pct(a.speckPx, a.groundPx)}: under 0.1%`,
      a.groundPx > 0.5 * a.w * a.h && a.speckPx < 0.001 * a.groundPx && !a.noise, `soil shows at all in ${a.soilPx} (${pct(a.soilPx, a.groundPx)}); ${a.noise} differ when the frame is drawn twice; build 26's grass ${pct(b.speckPx, b.groundPx)} specks`);
    check(`build 26's grass on the same meadow, ?look=${lk}, measured the same way: ${pct(b.speckPx, b.groundPx)} specks: over 1% (the measure sees them)`,
      b.speckPx > 0.01 * b.groundPx && !b.noise && b.rows === a.rows, `${b.speckPx} of ${b.groundPx}; soil shows at all in ${b.soilPx}; ${b.noise} differ when drawn twice`);
  }
  const kept = (G, key) => key.split('.').reduce((o, k) => o?.[k], G);
  for (const name of Object.keys(oa.shots)) {
    const a = oa.shots[name], b = ob.shots[name], pa = Buffer.from(a.px, 'base64'), pb = Buffer.from(b.px, 'base64'), soil = Buffer.from(b.soil, 'base64');
    let n = 0, out = 0; for (let i = 0, k = 0; i < pa.length; i += 4, k++) if (pa[i] !== pb[i] || pa[i + 1] !== pb[i + 1] || pa[i + 2] !== pb[i + 2]) { n++; if (!soil[k]) out++; }
    const all = a.w * a.h, was = kept(B18, a.key), now = kept(GOLDEN, a.key);
    check(`${name}: ${n} of ${all} pixels (${pct(n, all)}) differ from build 26, under 2%, every one where build 26's soil showed; build 26's frame hashes as validate.cjs's golden did to build 27, this tree's as it does now`,
      a.w === b.w && a.h === b.h && n < 0.02 * all && !out && !a.noise && !b.noise && b.fnv === was && a.fnv === now,
      `${out} elsewhere; build 26's soil showed in ${b.soilPx} pixels, this tree's in ${a.soilPx} (clearings and paths); ${a.noise + b.noise} differ when drawn twice; build 26's ${b.fnv} (golden to build 27 ${was}), this tree's ${a.fnv} (validate.cjs ${a.key} ${now})`);
  }
  console.log(`(the pages in ${secs(T0)} s: the meadow ${ma.where})`);
  const errors = L.flatMap((l) => l.errors);
  check('no page errors', !errors.length, errors.slice(0, 3).join(' | ').slice(0, 300) || 'none');
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed in ${secs(T0)} s; screenshots in ${path.relative(root, OUT)}`);
  await Promise.all(lanes.map((l) => l.close())); A.s.close(); B.s.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
