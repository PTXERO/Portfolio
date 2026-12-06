// HL, the house looks, on the page: a hut's windows lit only while somebody is awake inside after dark, snow on the roofs
// only after snow has fallen, no smoke, and nothing else drawn differently or written into the world. The worlds are made
// in node from the scene fixtures with this tree's sim, handed to the page as saves and bound there, the clock held.
//   lit     at the night bookmark (s1_w912 at 21:45, everybody abed), at the same night with every other household staged
//           awake (one grown-up of each sitting up in the dark), and at a rainy dusk (the rain held from noon to just
//           before sunset: people sit in out of it): every hut whose window shows has its window pixels at least twice
//           as bright as the wall about them where somebody of its household (7 or older) is awake inside, and less
//           than that where nobody is. (A window's pixels are where the hut's lit sheet and its own differ; its wall,
//           those 2 to 5 pixels off them that do not.)
//   snow    the work bookmark (s1_w912 at 12:36, summer) with snow falling on frozen ground (staged): every roofed
//           building in view (a hut, the store, the smithy, the loom, the well, the tower) shows its snow, brighter than
//           its own roof; the same world in summer: not one of them shows anything but its own sheet; and in a dry frost
//           (clear, the day's warmth -6: the ground white with rime, build 24's look) not one either, as no snow has
//           fallen on them. Then, in the snowy world, the snow stops and the frost holds: the roofs keep their snow; a
//           thaw (warmth 3): it goes, on the frame; frost again with no snow falling: the roofs stay bare. And every
//           stride demo/saga.js lives the world goes through its live() (so the page sees each fall of snow and each
//           thaw, however fast time is let pass), but ?skip's, which binds the world again after.
//   at once a lit window whose household all go to sleep is dark on the next frame drawn, not at the next sync (the
//           statics are synced every 14th frame): in the night world with households sat up, the people awake in a lit
//           hut put to bed, one frame drawn that is not a sync frame.
//   smoke   nothing smokes: no hut has a fire in the sim; the only flames drawn stand on a hearth with fuel or a fire.
//   camp    the camp at noon (seed 7, no houses yet) draws as build 24 draws it, at 1280x800 and at 390x844 (2 to the
//           point), on Full: the same to the pixel (79edf51, unpacked into R0_REF as test/page/R0.cjs does).
//   world   sim.hash() of each world in the page, after it has been drawn and dressed, is the hash node made it with.
// Run: node test/page/HL.cjs     (about a minute and a half, 93 s; screenshots of each world in test/page/out/HL-*.png, not committed)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { execSync } = require('child_process'), { pathToFileURL } = require('url');

const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const REF = path.resolve(process.env.R0_REF || path.join(os.tmpdir(), 'r0-build24'));
const VP = { desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const ROOFED = ['hut', 'store', 'smithy', 'loom', 'well', 'tower'];
const results = [], check = (name, pass, detail = '') => { results.push(!!pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  (${detail})`); };
const T0 = Date.now(), secs = (t) => ((Date.now() - t) / 1000).toFixed(1);

if (!fs.existsSync(path.join(REF, 'saga.html'))) {
  const top = execSync('git rev-parse --show-toplevel', { cwd: root }).toString().trim(), sub = path.relative(top, root).split(path.sep).join('/');
  fs.mkdirSync(REF, { recursive: true }); execSync(`git archive --format=tar 79edf51:${sub} | tar -x -C "${REF}"`, { cwd: top, stdio: ['ignore', 'ignore', 'inherit'] });
}
const worlds = {}, TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const serve = (dir) => new Promise((ok) => {
  const s = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (u.startsWith('/hl/')) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(worlds[u.slice(4)] || ''); }
    fs.readFile(path.join(dir, u), (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(u)] || 'application/octet-stream' }); res.end(d); });
  });
  s.listen(0, () => ok({ s, url: `http://localhost:${s.address().port}` }));
});
// the clock held and the dice loaded, as test/page/R0.cjs holds them (three.js's ids on a stream of their own)
const FREEZE = () => {
  const dice = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let page = dice(0x2545f491), ids = dice(0x51ed270b); window.__seed = (k) => { page = dice(k); ids = dice(k ^ 0x74b0dc51); };
  Math.random = () => { const L = Error.stackTraceLimit; Error.stackTraceLimit = 3; const s = new Error().stack; Error.stackTraceLimit = L; return (s.split('\n')[2] || '').includes('three.module') ? ids() : page(); };
  const D = 1767225600000, Real = Date; function Held(...v) { if (!new.target) return new Real(D).toString(); return v.length ? new Real(...v) : new Real(D); }
  Held.prototype = Real.prototype; Held.now = () => D; Held.UTC = Real.UTC; Held.parse = Real.parse; window.Date = Held;
  let at = 1000; performance.now = () => at; window.__at = (t) => { at = t; };
};

(async () => {
  // ---- the worlds, in node ----
  const { createSim, MS, HELPS } = await import(pathToFileURL(path.join(root, 'demo/saga/sim.js')).href);
  const fixture = (f) => zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/scenes/fixtures', f))).toString('utf8');
  const night = fixture('s1_w912@21.75.save.gz'), day = fixture('s1_w912@12.6.save.gz');
  { const w = createSim({ seed: 7 }); w.stepMs(6 * MS); worlds.camp = w.save(); }
  worlds.night = night; worlds.summer = day;
  { // households sat up: of the huts with a grown-up of the house abed inside, nearest the middle of the village first,
    // every other one (a grown-up sitting up in the dark), the rest left abed
    const w = createSim({ state: night }), v = w.S.villages.slice().sort((a, b) => b.pop - a.pop)[0], far = (b) => Math.hypot(b.x - v.x, b.z - v.z - 2); let n = 0;
    for (const b of w.S.buildings.filter((q) => q.kind === 'hut' && q.prog >= 1).sort((p, q) => far(p) - far(q))) { const p = w.S.people.find((q) => !q.gone && q.in === b.id && q.home === b.id && q.asleep && q.age >= 16); if (p && n++ % 2 === 0) p.asleep = false; }
    worlds.up = w.save();
  }
  { const w = createSim({ state: day }); for (let i = 0; i < 24 * 60 && w.S.t % 24 < w.sun().down - 0.2; i++) { w.S.weather.kind = 'rain'; w.stepMs(MS / 60); } w.S.weather.kind = 'rain'; worlds.dusk = w.save(); }
  { const w = createSim({ state: day }); w.S.weather.kind = 'snow'; w.S.weather.base = -4; worlds.snow = w.save(); }
  { const w = createSim({ state: day }); w.S.weather.kind = 'clear'; w.S.weather.base = -6; worlds.frost = w.save(); }
  const facts = {};
  for (const [k, txt] of Object.entries(worlds)) {
    const s = createSim({ state: txt }), v = s.S.villages.slice().sort((a, b) => b.pop - a.pop)[0];
    const awake = new Set(s.S.people.filter((p) => !p.gone && p.in && p.in === p.home && !p.asleep && p.age >= HELPS).map((p) => p.in));
    facts[k] = { hash: s.hash(), focus: [v.x, v.z + 2], awake: [...awake], label: `${s.calendar().label}, ${(s.S.t % 24).toFixed(2)} h, ${s.S.weather.kind}` };
  }
  console.log(`(worlds made in ${secs(T0)} s: ${Object.entries(facts).map(([k, f]) => `${k} ${f.label}${f.awake.length ? `, ${f.awake.length} households awake inside` : ''}`).join('; ')})`);

  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const A = await serve(root), B = await serve(REF), errors = [];
  const open = async (b, vp) => {
    const ctx = await browser.newContext(VP[vp]); await ctx.addInitScript(FREEZE); const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${b.url}/saga.html?seed=7&manual=1&rate=0&look=0`); await page.waitForFunction(() => window.saga && window.saga.panel, null, { timeout: 180000 });
    await page.evaluate(async () => { await document.fonts.ready; window.saga.panel.fold(); window.saga.layout(true); });
    return { ctx, page };
  };
  // bind a world, look at it from `zoom` steps in, draw frames; then (dress) what the houses show, what they would with
  // every hut lit (all) and with every roofed building in its own sheet (own), each as a picture, and the huts' places
  const show = (page, name, { zoom = 1, dress = false } = {}) => page.evaluate(async ({ name, focus, zoom, dress, ROOFED }) => {
    const sg = window.saga, stamp = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${stamp}`), text = await (await fetch(`/hl/${name}`)).text();
    window.__seed?.(0x2545f491); sg.setRate(0); sg.bind(createSim({ state: text })); sg.state.sel = 0;
    sg.zoomTo(sg.view().min + zoom); sg.focusOn(focus[0], focus[1]); sg.layout(true);
    let T = Math.max(window.__T || 0, performance.now()) + 1000; const draw = (n) => { for (let i = 0; i < n; i++) { T += 100; window.__at?.(T); sg.frame(T); } window.__T = T; };
    draw(10); sg.panel.update(true);
    const out = { hash: sg.sim.hash?.(), flames: [], points: 0 };
    sg.stage.scene.traverse((o) => { if (o.isPoints) out.points++; });
    for (const [k, e] of sg.statics) {
      if (e.hearth) { const s = e.sprites[0]; if (s.object.visible) out.flames.push(['hearth', e.hearth.id, e.hearth.fuel]); }
      else if (k[0] === 'f' && e.sprites[0].object.visible) out.flames.push(['fire', k]);
    }
    if (!dress) return out;
    const st = await import(`./demo/saga/page/statics.js${stamp}`), hub = await import(`./demo/saga/page/hub.js${stamp}`), cv = document.getElementById('stage'), r = cv.getBoundingClientRect(), HALF = sg.sim.S.N / 2;
    const own = [];
    for (const [, e] of sg.statics) if (e.b && ROOFED.includes(e.b.kind) && e.b.prog >= 1 && e.sprites[0].object.visible) {
      const b = e.b, v = sg.stage.focus.clone().set(b.x + b.w / 2 - HALF, 0.6, b.z + b.d / 2 - HALF).project(sg.stage.camera);
      const at = [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
      if (document.elementFromPoint(at[0], at[1]) === cv) own.push({ e, b, at, look: e.look || '', sheet: e.sprites[0].sheet === e.own });      // (in sight: not off the picture, nor under the panel)
    }
    out.houses = own.map(({ b, at, look, sheet }) => ({ id: b.id, kind: b.kind, at, look, own: sheet }));
    window.__hl = { own, st, again: () => sg.stage.render(hub.time) };
    return out;
  }, { name, focus: facts[name].focus, zoom, dress, ROOFED });
  // every hut lit (or every roofed building back in its own sheet), and the same moment drawn again: the pixels a look changes
  const force = (page, how) => page.evaluate(({ how }) => {
    const { own, st, again } = window.__hl;
    if (how !== 'as') for (const { e, b } of own) {
      // (the door as it stood: shut, or open while somebody goes through)
      const sp = e.sprites[0], m = sp.sheet.model, open = m.openFrame >= 0 && Math.round(sp.uniforms.uTile.value.x) === m.openFrame;
      if (how === 'own') { sp.use(e.own, sp.pose0); sp.frame(open ? e.own.model.openFrame : e.own.model.frameOf(b.step, 0)); }
      else if (b.kind === 'hut') { sp.use(st.lookSheet(b, 'lit'), st.lookPose(e.own)); sp.frame(open ? 1 : 0); }
    }
    again();
  }, { how });
  const shot = (page) => page.screenshot({ animations: 'disabled', caret: 'hide' });
  // pixels: the screenshots' PNGs read here (8 bits a channel, RGB or RGBA, not interlaced: what the browser writes)
  const png = (buf) => {
    let o = 8, w = 0, h = 0, ch = 4; const idat = [];
    while (o < buf.length) { const n = buf.readUInt32BE(o), type = buf.toString('latin1', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + n); if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = d[9] === 6 ? 4 : 3; } else if (type === 'IDAT') idat.push(d); o += 12 + n; }
    const raw = zlib.inflateSync(Buffer.concat(idat)), row = w * ch, data = new Uint8Array(w * h * 4), cur = new Uint8Array(row), prev = new Uint8Array(row);
    for (let y = 0; y < h; y++) {
      const f = raw[y * (row + 1)], src = raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1));
      for (let i = 0; i < row; i++) { const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); cur[i] = (src[i] + (f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0)) & 255; }
      for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) data[(y * w + x) * 4 + k] = cur[x * ch + k];
      prev.set(cur);
    }
    return { w, h, data };
  };
  const decode = async (bufs) => bufs.map(png);
  const lum = (im, i) => 0.2126 * im.data[4 * i] + 0.7152 * im.data[4 * i + 1] + 0.0722 * im.data[4 * i + 2];
  const differs = (p, q, i) => Math.abs(p.data[4 * i] - q.data[4 * i]) + Math.abs(p.data[4 * i + 1] - q.data[4 * i + 1]) + Math.abs(p.data[4 * i + 2] - q.data[4 * i + 2]) > 12;
  // each building's pixels: those nearer its place than any other's, within `reach` (screen pixels are device pixels)
  const regions = (im, houses, reach, dpr) => {
    const own = new Int32Array(im.w * im.h).fill(-1);
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { let best = -1, bd = reach * reach; houses.forEach((h, k) => { const d = (x - h.at[0] * dpr) ** 2 + (y - h.at[1] * dpr) ** 2; if (d < bd) { bd = d; best = k; } }); own[y * im.w + x] = best; }
    return own;
  };
  fs.mkdirSync(OUT, { recursive: true });

  // ---- lit windows ----
  let t = Date.now();
  const { ctx, page } = await open(A, 'desktop'); const hashes = {}, flames = {};
  for (const name of ['night', 'up', 'dusk']) {
    const info = await show(page, name, { zoom: 0, dress: true }); hashes[name] = info.hash; flames[name] = info; const huts = info.houses.filter((h) => h.kind === 'hut');
    await force(page, 'as'); const S = await shot(page); await force(page, 'lit'); const L = await shot(page); await force(page, 'own'); const D = await shot(page);
    fs.writeFileSync(path.join(OUT, `HL-${name}.png`), S);
    const [s, l, d] = await decode([S, L, D]), own = regions(s, huts, 70, 1), awake = new Set(facts[name].awake), rows = [];
    huts.forEach((h, k) => {
      const win = [], ring = [];
      for (let i = 0; i < own.length; i++) if (own[i] === k && differs(l, d, i)) win.push(i);
      const inWin = new Set(win);
      for (const i of win) { const x = i % s.w, y = (i / s.w) | 0; for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) { const m = Math.max(Math.abs(dx), Math.abs(dy)); if (m < 2) continue; const j = (y + dy) * s.w + x + dx; if (j >= 0 && j < own.length && own[j] === k && !inWin.has(j) && !differs(l, d, j)) ring.push(j); } }
      if (!win.length || !ring.length) return rows.push({ id: h.id, seen: false });
      const w = win.reduce((a, i) => a + lum(s, i), 0) / win.length, walls = ring.map((i) => lum(s, i)).sort((a, b) => a - b), wall = Math.max(1, walls[walls.length >> 1]);
      rows.push({ id: h.id, seen: true, lit: awake.has(h.id), ratio: w / wall, n: win.length, look: h.look });
    });
    const seen = rows.filter((r) => r.seen), lit = seen.filter((r) => r.lit), dark = seen.filter((r) => !r.lit), bad = seen.filter((r) => (r.lit ? r.ratio < 2 : r.ratio >= 2));
    check(`${name} (${facts[name].label}${name === 'up' ? ', every other household sat up' : ''}): of ${seen.length} huts whose windows show, the ${lit.length} with somebody awake inside are lit (window at least twice its wall) and the ${dark.length} without are not`,
      seen.length >= 3 && (name === 'night' || lit.length >= 2) && !bad.length,
      `${seen.map((r) => `${r.id}${r.lit ? '*' : ''} ${r.ratio.toFixed(2)}`).join(', ')}${bad.length ? `; wrong: ${bad.map((r) => r.id).join(', ')}` : ''}${rows.length - seen.length ? `; ${rows.length - seen.length} not in sight` : ''}`);
  }
  console.log(`(lit in ${secs(t)} s)`);

  // ---- a lit window goes dark on the frame its household goes to sleep ----
  t = Date.now();
  {
    await show(page, 'up', { zoom: 0, dress: true });
    const r = await page.evaluate(async () => {
      const sg = window.saga, { own } = window.__hl, stamp = ([...document.scripts].map((x) => x.src || x.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
      const hub = await import(`./demo/saga/page/hub.js${stamp}`), st = await import(`./demo/saga/page/statics.js${stamp}`);
      const draw = () => { const T = (window.__T || 0) + 100; window.__T = T; window.__at?.(T); sg.frame(T); };
      const lit = own.filter(({ e }) => (e.look || '').startsWith('lit')); if (!lit.length) return { lit: 0 };
      const { e, b } = lit[0], S = sg.sim.S, abed = S.people.filter((p) => !p.gone && p.in === b.id && p.home === b.id && !p.asleep);
      for (let i = 0; i < 40 && hub.frames % 14 !== 2; i++) draw();                    // the next frame is not one the statics are synced on
      const before = e.look, wasResync = st.resync, frame = hub.frames + 1; for (const p of abed) p.asleep = true;
      draw(); return { lit: lit.length, id: b.id, people: abed.length, before, after: e.look || '', wasResync, frame, sync: frame % 14 === 1 };
    });
    check(`at once: a lit hut whose household (${r.people || 0}) all go to sleep is dark on the next frame drawn (frame ${r.frame}, not a sync frame)`, r.lit && r.people && r.before.startsWith('lit') && !r.after.startsWith('lit') && !r.wasResync && !r.sync,
      r.lit ? `hut ${r.id}: '${r.before}' then '${r.after}'${r.wasResync ? '; a resync was already due' : ''}` : 'no hut lit in view');
  }
  console.log(`(at once in ${secs(t)} s)`);

  // ---- snow on the roofs, none in summer, none in a dry frost ----
  t = Date.now();
  for (const name of ['snow', 'summer', 'frost']) {
    const info = await show(page, name, { zoom: 0, dress: true }); hashes[name] = info.hash; flames[name] = info;
    await force(page, 'as'); const S = await shot(page); await force(page, 'own'); const D = await shot(page); fs.writeFileSync(path.join(OUT, `HL-${name}.png`), S);
    const [s, d] = await decode([S, D]), own = regions(s, info.houses, 60, 1), rows = info.houses.map((h, k) => {
      let n = 0, a = 0, b = 0; for (let i = 0; i < own.length; i++) if (own[i] === k && differs(s, d, i)) { n++; a += lum(s, i); b += lum(d, i); }
      return { id: h.id, kind: h.kind, n, up: n ? a / b : 1, look: h.look };
    });
    if (name === 'snow') {
      const bad = rows.filter((r) => r.n < 20 || r.up < 1.3);
      check(`snow (${facts.snow.label}): all ${rows.length} roofed buildings in view carry snow, brighter than their own roofs`, rows.length >= 4 && !bad.length,
        `${rows.map((r) => `${r.kind} ${r.id}: ${r.n} px x${r.up.toFixed(2)}`).join(', ')}${bad.length ? `; wanting: ${bad.map((r) => r.id).join(', ')}` : ''}`);
      // the snow stops and the frost holds; a thaw; frost again with no snow
      const seq = await page.evaluate(async () => {
        const sg = window.saga, { own } = window.__hl, W = sg.sim.S.weather, stamp = ([...document.scripts].map((x) => x.src || x.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
        const wv = await import(`./demo/saga/page/weatherview.js${stamp}`);
        const draw = (n) => { for (let i = 0; i < n; i++) { const T = (window.__T || 0) + 100; window.__T = T; window.__at?.(T); sg.frame(T); } };
        const snowy = () => own.filter(({ e }) => (e.look || '').endsWith('snow')).length, out = { n: own.length };
        W.kind = 'clear'; draw(15); out.held = snowy(); out.ground1 = +wv.snow.toFixed(2);
        W.base = 3; draw(1); out.thaw1 = snowy(); draw(20); out.thaw = snowy(); out.ground2 = +wv.snow.toFixed(2);
        W.base = -6; draw(60); out.frost = snowy(); out.ground3 = +wv.snow.toFixed(2);       // (the rime comes back in about 40 frames at rate 0)
        return out;
      });
      check(`snow, after: the snow stops in a frost and the ${seq.n} roofs keep it; a thaw takes it off on the next frame; frost again with no snow falling leaves them bare`,
        seq.n >= 4 && seq.held === seq.n && seq.thaw1 === 0 && seq.thaw === 0 && seq.frost === 0 && seq.ground3 >= 0.45,
        `snowy roofs ${seq.held}/${seq.n} after the snow (ground ${seq.ground1}), ${seq.thaw1} on the frame of the thaw, ${seq.thaw} after it (ground ${seq.ground2}), ${seq.frost} in the frost again (ground ${seq.ground3}, white with rime)`);
    } else {
      const bad = rows.filter((r) => r.n || r.look), ground = name === 'frost' ? await page.evaluate(async () => { const stamp = ([...document.scripts].map((x) => x.src || x.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1]; return (await import(`./demo/saga/page/weatherview.js${stamp}`)).snow; }) : 1;
      check(`${name} (${facts[name].label}${name === 'frost' ? `, the ground white with rime at ${ground.toFixed(2)}` : ''}): none of the ${rows.length} roofed buildings in view shows anything but its own sheet`, rows.length >= 4 && !bad.length && ground >= 0.45, bad.length ? bad.map((r) => `${r.kind} ${r.id}: ${r.n} px, look '${r.look}'`).join('; ') : `${rows.filter((r) => r.kind === 'hut').length} huts, ${rows.length - rows.filter((r) => r.kind === 'hut').length} others`);
    }
  }
  console.log(`(snow in ${secs(t)} s)`);

  // ---- smoke ----
  const wrong = [];
  for (const [name, f] of Object.entries(flames)) for (const fl of f.flames) if (fl[0] === 'hearth' && !(fl[2] > 0)) wrong.push(`${name}: hearth ${fl[1]} with no fuel`);
  check('nothing smokes: no hut has a fire in the sim, and every flame drawn stands on a hearth with fuel or a fire on the ground', !wrong.length && Object.values(flames).every((f) => f.points === flames.night.points),
    wrong.join('; ') || `${Object.entries(flames).map(([k, f]) => `${k}: ${f.flames.length} flame${f.flames.length === 1 ? '' : 's'}`).join(', ')}; particles ${flames.night.points} (the rain's)`);
  await ctx.close();

  // ---- the camp, as build 24 draws it ----
  t = Date.now();
  for (const vp of ['desktop', 'phone']) {
    const [x, y] = await Promise.all([open(A, vp), open(B, vp)]);
    const [ix] = await Promise.all([show(x.page, 'camp', { dress: true }), show(y.page, 'camp')]); hashes.camp = ix.hash;
    const [sx, sy] = await Promise.all([shot(x.page), shot(y.page)]), [p, q] = await decode([sx, sy]);
    let n = 0; for (let i = 0; i < p.w * p.h; i++) if (p.data[4 * i] !== q.data[4 * i] || p.data[4 * i + 1] !== q.data[4 * i + 1] || p.data[4 * i + 2] !== q.data[4 * i + 2]) n++;
    if (vp === 'desktop') fs.writeFileSync(path.join(OUT, 'HL-camp.png'), sx);
    check(`camp (${facts.camp.label}), ${vp}: the picture is build 24's to the pixel`, n === 0 && p.w === q.w && !ix.houses.length, `${n} of ${p.w}x${p.h} pixels differ; ${ix.houses.length} roofed buildings in view`);
    await Promise.all([x.ctx.close(), y.ctx.close()]);
  }
  console.log(`(camp in ${secs(t)} s)`);

  // ---- every stride the page lives goes through live() ----
  {
    const src = fs.readFileSync(path.join(root, 'demo/saga.js'), 'utf8').split('\n'), raw = src.map((l, i) => [l, i + 1]).filter(([l]) => /sim\.stepMs\(/.test(l));
    const other = raw.filter(([l]) => !/^function live\(ms\) \{ sim\.stepMs\(ms\); watchSky\(\); \}/.test(l) && !/skipDays > 0/.test(l)), lives = src.filter((l) => /\blive\(/.test(l)).length;
    check('every stride demo/saga.js lives the world goes through live(), which watches the sky (but ?skip\'s, bound again after)', !other.length && lives >= 5, other.length ? other.map(([l, n]) => `line ${n}: ${l.trim().slice(0, 80)}`).join('; ') : `${lives} lines call live(); sim.stepMs only in live() and ?skip`);
  }

  // ---- the world ----
  const off = Object.keys(hashes).filter((k) => hashes[k] !== facts[k].hash);
  check(`sim.hash() of every world, drawn and dressed in the page, is the one node made it with (${Object.keys(hashes).join(', ')})`, !off.length, off.length ? `differ: ${off.join(', ')}` : Object.values(hashes).map((h) => String(h).slice(0, 10)).join(' '));
  check('no page errors', !errors.length, errors.slice(0, 3).join(' | ').slice(0, 300) || 'none');
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed in ${secs(T0)} s; screenshots in ${path.relative(root, OUT)}`);
  await browser.close(); A.s.close(); B.s.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
