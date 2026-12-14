// One shape per kind of object (demo/saga/shape.js), checked: after a fresh world has lived three weeks and a build-19
// world has been loaded and lived ten days, every person, plan, animal, village and building, and what each person keeps of another (rel[id], build 51), has exactly the fields
// of its kind in the one order, shares one hidden class with the rest of its kind, and none has fallen into V8's slow
// dictionary mode. A field added to one of these kinds without listing it in shape.js, or a `delete` on one of them,
// fails here instead of quietly costing speed.
//   node test/shape.cjs            (about fifteen seconds)
const path = require('path'), fs = require('fs'), zlib = require('zlib'), { spawnSync } = require('child_process'), { pathToFileURL } = require('url');
if (!process.execArgv.includes('--allow-natives-syntax')) {
  const r = spawnSync(process.execPath, ['--allow-natives-syntax', __filename, ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status === null ? 1 : r.status);
}
const DIR = process.env.SAGA_DIR || path.join(__dirname, '..', 'demo', 'saga');
const sameMap = new Function('a', 'b', 'return %HaveSameMap(a, b)'), fast = new Function('o', 'return %HasFastProperties(o)');
let failed = 0;
const check = (ok, label, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ' - ' + detail : ''}`); if (!ok) failed++; };

function families(S) {
  const P = S.people.filter((p) => !p.gone);
  return { person: P, plan: P.map((p) => p.task).filter(Boolean), regard: P.flatMap((p) => Object.values(p.rel)), animal: S.animals, village: S.villages, building: S.buildings };
}
function look(world, S) {
  for (const [kind, objs] of Object.entries(families(S))) {
    if (!objs.length) { check(true, `${world}: no ${kind} to look at`); continue; }
    const keys = new Map(); for (const o of objs) { const k = Object.keys(o).join(','); keys.set(k, (keys.get(k) || 0) + 1); }
    const slow = objs.filter((o) => !fast(o)).length, maps = []; for (const o of objs) if (!maps.some((m) => sameMap(m, o))) maps.push(o);
    let extra = '';
    if (keys.size > 1) { const [a, b] = [...keys.keys()].map((k) => k.split(',')); extra = `fields differ: ${b.filter((f) => !a.includes(f)).concat(a.filter((f) => !b.includes(f))).slice(0, 6).join(' ') || 'order'}`; }
    check(keys.size === 1 && maps.length === 1 && slow === 0, `${world}: ${objs.length} ${kind}${objs.length > 1 ? 's' : ''} in one shape`, keys.size === 1 && maps.length === 1 && slow === 0 ? '' : `${keys.size} field lists, ${maps.length} hidden classes, ${slow} slow. ${extra}`);
  }
}

(async () => {
  const { createSim, MS } = await import(pathToFileURL(path.join(DIR, 'sim.js')).href);
  const fresh = createSim({ seed: 7 }); for (let d = 0; d < 21; d++) fresh.stepMs(24 * MS);
  look('seed 7, three weeks', fresh.S);
  const fx = path.join(__dirname, 'saga', 'fixtures', 's13_b19.save.gz');
  const old = createSim({ state: zlib.gunzipSync(fs.readFileSync(fx)).toString('utf8') });
  look('build-19 save, loaded', old.S);
  for (let d = 0; d < 10; d++) old.stepMs(24 * MS);
  look('build-19 save, ten days on', old.S);
  const copy = createSim({ state: old.save() }); look('saved and loaded again', copy.S);
  console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
