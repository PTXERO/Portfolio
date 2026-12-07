// GS: the grass draws what it drew, to the pixel (build 30).
// Build 30 made the grass cheaper: a pixel now asks only the blades that could cover it (src/grass.js: the wind's way,
// how hard it blows, the row a blade stands in) where it used to ask all thirty-five. Nothing a watcher sees may change
// by that. This test serves this tree twice, each side in a browser of its own with the clock and the dice held as
// test/page/R0.cjs holds them: once as it is, and once with src/grass.js as build 29 had it (taken from git, GS_REV,
// 350ba71 by default, with this tree's stamp put on its imports). Both are driven the same way and the picture is read
// back from the canvas after each scene and compared byte for byte.
// (R0's pixels part cannot prove this: it lays this tree's grass over build 24 on both of its sides.)
// Scenes, each at every size and look asked for: the busy world at midday in its breeze with people walking, their
// feet on the grass; then the same frame drawn again with the grass's own knobs turned by hand, alike on both sides:
// the wind from calm to a gale twice the page's strongest, leaning either way; snow lying; no feet; one wide disc
// pressed flat in a gale; four discs, one pressed twice as hard; then what no page asks of the ground but the kit's
// ground must still draw as it did (a disc of no radius, of a radius or a strength below nought, a wind blowing
// backwards, a lean of nought, numbers that are not numbers: twelve scenes); then a field and meadow, the land south-west, ground
// burnt in a patch with a line trodden across it, and the night village by lamplight, calm and in a gale with snow.
// Run: node test/page/GS.cjs            a phone's size at Full and at Short grass (looks 0 and 3), about a minute
//      node test/page/GS.cjs all        a phone's and a laptop's size at all seven looks (about five minutes)
//      node test/page/GS.cjs sharp      proves the test can see: this tree's grass with the reach it allows a blade
//                                       cut to half must NOT draw the same (the run passes when pictures differ)
//   Options: --vp=phone,desktop  --looks=0,3  --quick=1 (fewer winds)  GS_REV=<commit>
// A build that changes the grass's look on purpose moves GS_REV to the last build that drew the old look no longer,
// and says so in the README.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const args = process.argv.slice(2), opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || `=${d}`).split('=')[1];
const KIT = path.resolve(__dirname, '../..'), REV = process.env.GS_REV || '350ba71', ALL = args.includes('all'), SHARP = args.includes('sharp');
const VP = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const VPS = opt('vp', ALL ? 'phone,desktop' : 'phone').split(','), LOOKS = opt('looks', ALL ? '0,1,2,3,4,5,6' : SHARP ? '0' : '0,3').split(',').map(Number), QUICK = opt('quick', '0') === '1';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png' };
const fixture = (f) => zlib.gunzipSync(fs.readFileSync(path.join(KIT, f))).toString('utf8');
const worlds = { work: fixture('test/scenes/fixtures/s1_w912@12.6.save.gz'), night: fixture('test/scenes/fixtures/s1_w912@21.75.save.gz') };
// (over: files served in the tree's place, by their path)
function serve(over) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url.startsWith('/r0/')) { const t = worlds[url.slice(4)]; res.writeHead(t == null ? 404 : 200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return res.end(t ?? ''); }
    const rel = url.replace(/\/$/, '/index.html'), file = path.join(KIT, rel);
    if (over[rel.slice(1)] != null) { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(over[rel.slice(1)]); }
    fs.readFile(file, (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(data); });
  });
  return new Promise((r) => server.listen(0, () => r({ server, url: `http://localhost:${server.address().port}` })));
}
const FREEZE = () => {
  const dice = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let page = dice(0x2545f491), ids = dice(0x51ed270b); window.__r0seed = (k) => { page = dice(k); ids = dice(k ^ 0x74b0dc51); };
  Math.random = () => { const L = Error.stackTraceLimit; Error.stackTraceLimit = 3; const s = new Error().stack; Error.stackTraceLimit = L; return (s.split('\n')[2] || '').includes('three.module') ? ids() : page(); };
  const D = 1767225600000, Real = Date;
  function Held(...v) { if (!new.target) return new Real(D).toString(); return v.length ? new Real(...v) : new Real(D); }
  Held.prototype = Real.prototype; Held.now = () => D; Held.UTC = Real.UTC; Held.parse = Real.parse; window.Date = Held;
  let at = 1000; performance.now = () => at; window.__r0at = (t) => { at = t; };
};
// In the page: every scene of one load, each scene's picture as a base64 string of its bytes (and a short digest).
async function scenes(page, quick) {
  return page.evaluate(async ({ quick }) => {
    const sg = window.saga, b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`);
    const out = [], st = sg.stage, U = st.uniforms;
    const grab = (name) => { const px = st.readPixels(); let h = 2166136261; for (let i = 0; i < px.length; i++) { h ^= px[i]; h = Math.imul(h, 16777619); } let bin = ''; for (let i = 0; i < px.length; i += 8192) bin += String.fromCharCode.apply(null, px.subarray(i, i + 8192)); out.push({ name, w: st.renderer.getContext().drawingBufferWidth, h: st.renderer.getContext().drawingBufferHeight, hash: (h >>> 0).toString(16), data: btoa(bin) }); };
    let T = 1000;
    const bind = async (name, tweak) => {
      const text = await (await fetch(`/r0/${name}`)).text(); window.__r0seed(0x2545f491);
      sg.setRate(0); const sim = createSim({ state: text }); if (tweak) tweak(sim); sg.bind(sim); sg.state.sel = 0; return sim;
    };
    const draw = (n) => { for (let i = 0; i < n; i++) { T += 100; window.__r0at(T); sg.frame(T); } };
    const gm = st.scene.children.find((o) => o.material && o.material.uniforms && o.material.uniforms.uMask), G = gm.material.uniforms;
    const big = (S) => S.villages.slice().sort((a, c) => c.pop - a.pop)[0];
    // 1. midday, the breeze, people walking (rate 1): the page's own frames
    let sim = await bind('work'), v = big(sim.S); sg.setRate(1); sg.focusOn(v.x, v.z + 2); sg.layout(true); draw(quick ? 6 : 12); grab('midday, people walking');
    const feet = G.uPress.value.filter((d) => d.w > 0).length;
    // 2. the same frame drawn again with the knobs turned by hand (stage.render only: the page's frame would put them back)
    const again = (name, set) => { const keep = { wind: U.uWind.value, side: U.uSide.value, snow: G.uSnow.value, press: G.uPress.value.map((d) => d.clone()) }; set(); st.render(U.uTime.value); grab(name); U.uWind.value = keep.wind; U.uSide.value = keep.side; G.uSnow.value = keep.snow; G.uPress.value.forEach((d, i) => d.copy(keep.press[i])); };
    const winds = quick ? [0, 0.3, 1.25, 3] : [0, 0.05, 0.17, 0.19, 0.3, 0.5, 0.56, 0.9, 1.25, 1.5, 2.6, 3, 6];
    for (const w of winds) for (const side of [1, -1]) again(`wind ${w}, leaning ${side > 0 ? 'right' : 'left'}`, () => { U.uWind.value = w; U.uSide.value = side; });
    again('snow lying, 0.62', () => { G.uSnow.value = 0.62; }); again('snow lying, 1', () => { G.uSnow.value = 1; });
    again('no feet on the grass', () => { G.uPress.value.forEach((d) => d.set(0, 0, 1, 0)); });
    again('a wide disc pressed flat in a gale', () => { G.uPress.value[0].set(st.focus.x, st.focus.z, 4, 1); U.uWind.value = 2.6; });
    again('four discs, one of strength 2, wind left', () => { G.uPress.value.forEach((d, i) => d.set(st.focus.x + i * 1.5 - 2, st.focus.z + i - 1.5, 0.8 + i * 0.4, i === 2 ? 2 : 0.6)); U.uSide.value = -1; U.uWind.value = 1.25; });
    // 2b. what no page of the kit asks of its ground, which the ground has to draw as it did all the same: a disc of
    // no radius, of a radius below nought (the shader's smoothstep then has its edges the wrong way round, and under
    // this renderer the whole field is pressed flat), of a strength below nought or that is not a number, at a place
    // that is not a number; a wind blowing backwards, a lean of nought and of a half, a wind that is not a number, a
    // wind without end
    const disc = (r, s) => G.uPress.value[0].set(st.focus.x + 0.5, st.focus.z + 0.5, r, s);
    again('odd: a disc of no radius', () => disc(0, 1));
    again('odd: a disc of radius -1', () => disc(-1, 1));
    again('odd: a disc of radius -0.5 and strength 0.6 in a gale, wind left', () => { disc(-0.5, 0.6); U.uWind.value = 2.6; U.uSide.value = -1; });
    again('odd: a disc of strength -1', () => disc(0.5, -1));
    again('odd: a disc whose strength is not a number', () => disc(0.5, NaN));
    again('odd: a disc at no place (not a number)', () => G.uPress.value[0].set(NaN, st.focus.z, 0.5, 1));
    again('odd: a disc of no strength at no place', () => G.uPress.value[0].set(NaN, NaN, 0.5, 0));
    again('odd: a wind of -1.25', () => { U.uWind.value = -1.25; });
    again('odd: a lean of nought', () => { U.uSide.value = 0; U.uWind.value = 1.25; });
    again('odd: a lean of a half, to the left', () => { U.uSide.value = -0.5; U.uWind.value = 2.6; });
    again('odd: a wind that is not a number', () => { U.uWind.value = NaN; });
    again('odd: a wind without end', () => { U.uWind.value = Infinity; });
    // 3. open land (the view moved; the world held still)
    sg.setRate(0);
    sg.focusOn(v.x + 14, v.z - 9); draw(3); grab('a field and meadow east of the village');
    sg.focusOn(v.x - 16, v.z + 12); draw(3); grab('the land south-west of the village');
    // 4. ground burnt in a patch, and a line trodden across it from untouched to the most trodden ground this world
    // has: the land's own numbers changed alike on both sides, and the ground painted from them
    sim = await bind('work', (m) => {
      const L = m.S.land, n = m.S.N, vx = Math.round(big(m.S).x) + 10, vz = Math.round(big(m.S).z) + 6, M = Math.round(Math.sqrt(L.trail.length)), R = M / n;
      for (let z = -6; z <= 6; z++) for (let x = -8; x <= 8; x++) if (Math.hypot(x, z) < 5) L.burnt[(vz + z) * n + vx + x] = Math.max(0, 255 - 40 * Math.hypot(x, z));
      let top = 0; for (let j = 0; j < L.trail.length; j++) if (L.trail[j] > top) top = L.trail[j];
      for (let t = 0, len = 14 * R; t < len; t++) { const j = ((vz - 7) * R + t) * M + (vx + 3) * R + (t >> 1); L.trail[j] = L.trail[j + 1] = top * t / len; }
    });
    v = big(sim.S); sg.focusOn(v.x + 10, v.z + 6); sg.layout(true); draw(4); grab('burnt and trodden ground');
    // 5. night by lamplight, with the roofs
    sim = await bind('night'); v = big(sim.S); sg.setRate(1); sg.focusOn(v.x, v.z + 2); sg.layout(true); draw(quick ? 5 : 10); grab('night, lamps lit');
    again('night, gale from the left, snow', () => { U.uWind.value = 2.6; U.uSide.value = -1; G.uSnow.value = 0.62; });
    return { out, feet, look: sg.look.state.rung, maxH: G.uMaxH.value, cols: G.uCols.value, };
  }, { quick });
}
(async () => {
  const now = fs.readFileSync(path.join(KIT, 'src/grass.js'), 'utf8'), stamp = (now.match(/\?b=\d+/) || [''])[0];
  let other, what;
  if (SHARP) {
    // (the reach a blade is allowed, cut to half: blades that do cover a pixel are no longer asked)
    const cut = now.replace('*1.05+.02;', '*0.5;');
    if (cut === now) { console.log("FAIL  src/grass.js no longer has the line this cuts ('*1.05+.02;'): point 'sharp' at the bound as it is written now"); process.exit(1); }
    other = cut; what = "this tree's grass with a blade's reach cut to half";
  } else {
    try { other = execFileSync('git', ['show', `${REV}:./src/grass.js`], { cwd: KIT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { console.log(`FAIL  the grass as it was at ${REV} could not be read from git (${String(e.stderr || e.message).trim().split('\n')[0]})`); process.exit(1); }
    other = other.replace(/\?b=\d+/g, stamp); what = `src/grass.js as it was at ${REV}`;
    if (other === now) console.log(`(src/grass.js is as it was at ${REV}: the two sides are one)`);
  }
  const trees = [{ name: 'this tree', ...(await serve({})) }, { name: what, ...(await serve({ 'src/grass.js': other })) }];
  const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
  const lanes = await Promise.all(trees.map(() => chromium.launch(GL)));
  let bad = 0, total = 0, differ = 0, pixels = 0; const t0 = Date.now();
  for (const vp of VPS) for (const lk of LOOKS) {
    const res = await Promise.all(trees.map(async (t, i) => {
      const ctx = await lanes[i].newContext(VP[vp]); await ctx.addInitScript(FREEZE);
      const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(`${t.url}/saga.html?seed=7&manual=1&rate=0&look=${lk}`);
      await page.waitForFunction(() => window.saga && window.saga.panel, null, { timeout: 60000, polling: 100 }).catch((e) => { console.log(`FAIL  ${t.name}: the page did not start: ${errors.join(' | ').slice(0, 600)}`); throw e; });
      await page.evaluate(async () => { await document.fonts.ready; window.saga.panel.fold(); window.saga.layout(true); });
      const r = await scenes(page, QUICK); await ctx.close(); return { ...r, errors };
    }));
    const [a, b] = res, rows = [];
    for (let i = 0; i < a.out.length; i++) {
      const x = a.out[i], y = b.out[i]; total++;
      if (x.data === y.data && x.w === y.w && x.h === y.h) continue;
      const A = Buffer.from(x.data, 'base64'), B = Buffer.from(y.data, 'base64'); let n = 0; for (let j = 0; j < A.length; j += 4) if (A[j] !== B[j] || A[j + 1] !== B[j + 1] || A[j + 2] !== B[j + 2]) n++;
      rows.push(`${x.name}: ${n} of ${x.w * x.h} pixels differ`); differ++; pixels += n;
    }
    const digest = crypto.createHash('sha1').update(a.out.map((x) => x.hash).join(',')).digest('hex').slice(0, 10), kinds = new Set(a.out.map((x) => x.hash)).size, errs = [...a.errors, ...b.errors];
    const ok = SHARP ? rows.length > 0 && !errs.length : !rows.length && !errs.length; if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${vp}, look ${lk} (blades asked ${a.maxH} rows up and ${a.cols} columns aside at most; ${a.out[0].w}x${a.out[0].h} texels; ${a.feet} feet's discs): ${a.out.length} scenes, ${kinds} different pictures among them, ${rows.length ? `${rows.length} not the same` : 'each the same to the pixel on both sides'} (digest ${digest})${rows.length ? `: ${rows.slice(0, SHARP ? 4 : 12).join('; ')}${rows.length > (SHARP ? 4 : 12) ? '; ...' : ''}` : ''}${errs.length ? `  PAGE ERRORS ${errs.slice(0, 2).join(' | ').slice(0, 300)}` : ''}`);
  }
  console.log(SHARP ? `\n${what}: ${differ} of ${total} pictures differ, ${pixels} pixels in all (the test can see a blade left out); ${bad ? 'FAILED' : 'passed'} in ${((Date.now() - t0) / 1000).toFixed(0)} s`
    : `\n${total} pictures compared with ${what}: ${differ} differ; ${bad ? `${bad} sizes and looks FAILED` : 'all the same'} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await Promise.all(lanes.map((l) => l.close())); for (const t of trees) t.server.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
