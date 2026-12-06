// Emberwick Saga: the shared test harness (minimal; F0 made it, K5 extends it). From a test in test/saga:
//   const H = require('./harness.cjs');
//   const t = H.tests('F0');                 t.check(name, ok, detail)  t.done()  (prints ok/FAIL lines, exits 1 on a failure)
//   const M = await H.sim();                 the sim (SAGA_DIR or demo/saga) with its stats.js: { createSim, MS, stats, DIR }
//   H.fixture('saga-b24-y3.json.gz')         a fixture's text (test/fixtures, gunzipped)
//   await H.run(['tools/fixtures.mjs', ...]) a node script from pixel-lit-kit in a child process: { code, out, secs }
//   await H.pool(items, jobs, fn)            fn over items, jobs at a time
const path = require('path'), fs = require('fs'), zlib = require('zlib'), { spawn } = require('child_process'), { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '../..'), FIX = path.join(ROOT, 'test/fixtures');
const DIR = path.resolve(process.env.SAGA_DIR || path.join(ROOT, 'demo/saga'));
function tests(name) {
  const t0 = Date.now(); let fails = 0; const results = [];
  return {
    results,
    check(label, ok, detail = '') { results.push([label, !!ok]); console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ' · ' + detail : ''}`); if (!ok) fails++; },
    lap: (t) => `${((Date.now() - t) / 1000).toFixed(1)} s`,
    done() { console.log(`(${name}: ${((Date.now() - t0) / 1000).toFixed(1)} s)`); console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0); },
  };
}
async function sim(dir = DIR) {
  const m = await import(pathToFileURL(path.join(dir, 'sim.js')).href), stats = await import(pathToFileURL(path.join(dir, 'stats.js')).href);
  return { ...m, stats, DIR: dir };
}
const fixture = (name) => { const b = fs.readFileSync(path.join(FIX, name)); return (name.endsWith('.gz') ? zlib.gunzipSync(b) : b).toString('utf8'); };
// (children still running when the test ends, as when a check throws, are stopped with it)
const live = new Set(); process.on('exit', () => { for (const p of live) p.kill(); });
function run(argv, { env = {} } = {}) {
  const t0 = Date.now();
  return new Promise((ok) => { const p = spawn(process.execPath, argv, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }); live.add(p); let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d)); p.on('close', (code) => { live.delete(p); ok({ code, out, secs: (Date.now() - t0) / 1000 }); }); });
}
async function pool(items, jobs, fn) { const q = [...items]; await Promise.all(Array.from({ length: Math.max(1, jobs) }, async () => { while (q.length) await fn(q.shift()); })); }
module.exports = { ROOT, FIX, DIR, tests, sim, fixture, run, pool };
