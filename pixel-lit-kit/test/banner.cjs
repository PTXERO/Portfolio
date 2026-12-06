// The village banner stays one piece of cloth in every frame of its wave, seen from every side.
// Loads the saga in headless Chromium, bakes the banner the way the page does, reads the baked colours back from the
// graphics card, and counts the separate pieces of cloth in each tile of the sheet. Run: node test/banner.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const root = process.env.ROOT || path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(0, async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/saga.html?seed=1&manual=1&rate=1`);
  await page.waitForFunction(() => window.saga && window.saga.panel, null, { timeout: 120000 });
  const tiles = await page.evaluate(async () => {
    // the same stamp the page loaded its modules with, so the test bakes with the page's own module instances
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const P = await import(`./demo/saga/page/props.js${b}`), { bakeSprite } = await import(`./src/index.js${b}`), out = [];
    for (const color of ['#c9453d', '#4b80c2']) {
      const m = P.makeBanner(color), s = bakeSprite(window.saga.stage, m.object, { cell: 64, directions: 8, frames: m.frames, pose: m.pose, anchor: 1 / 16 });
      const w = s.cell * s.frames, h = s.cell * s.directions, buf = new Uint8Array(w * h * 4);
      window.saga.stage.renderer.readRenderTargetPixels(s.target, 0, 0, w, h, buf, undefined, 0);
      // cloth: the village's colour or the pale stripe (not the dark pole, the stones, or the gilt knob on top)
      const [cr, cg, cb] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
      const cloth = (i) => buf[i + 3] > 0 && ((Math.abs(buf[i] - cr) < 40 && Math.abs(buf[i + 1] - cg) < 40 && Math.abs(buf[i + 2] - cb) < 40) || (buf[i] > 200 && buf[i + 1] > 190 && buf[i + 2] > 140));
      for (let d = 0; d < s.directions; d++) for (let f = 0; f < s.frames; f++) {
        const seen = new Uint8Array(s.cell * s.cell); let pieces = 0, px = 0;
        const at = (x, y) => ((d * s.cell + y) * w + f * s.cell + x) * 4;
        for (let y = 0; y < s.cell; y++) for (let x = 0; x < s.cell; x++) {
          if (seen[y * s.cell + x] || !cloth(at(x, y))) continue;
          pieces++; const stack = [[x, y]]; seen[y * s.cell + x] = 1;
          while (stack.length) {
            const [a, b] = stack.pop(); px++;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              const u = a + dx, v = b + dy;
              if (u < 0 || v < 0 || u >= s.cell || v >= s.cell || seen[v * s.cell + u] || !cloth(at(u, v))) continue;
              seen[v * s.cell + u] = 1; stack.push([u, v]);
            }
          }
        }
        out.push({ color, d, f, pieces, px });
      }
      s.dispose();
    }
    return out;
  });
  const results = [];
  const split = tiles.filter((t) => t.pieces !== 1);
  results.push({ name: 'the banner is one piece of cloth in every frame and from every side', pass: tiles.length === 64 && !split.length, detail: split.length ? split.slice(0, 6).map((t) => `${t.color} side ${t.d} frame ${t.f}: ${t.pieces} pieces`).join('; ') : `${tiles.length} tiles, each one piece (${Math.min(...tiles.map((t) => t.px))} to ${Math.max(...tiles.map((t) => t.px))} px of cloth; least when seen edge on)` });
  if (errors.length) results.push({ name: 'no page errors', pass: false, detail: errors.join(' | ').slice(0, 300) });
  let failed = 0;
  for (const r of results) { if (!r.pass) failed++; console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}  (${r.detail})`); }
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
});
