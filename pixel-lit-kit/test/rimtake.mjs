// Build 67: the take-up of build 65.1's settlements past the rim (town.js rimTakeUp, sim.js createSim). A world kept by
// build 65.1 with settlements past the rim (test/fixtures/saga-b651-rim.json.gz: seed 5 of the second land, from the live
// valley's stand-in, lived on by build 65.1 until four settlements stood past the rim and word had come back from three)
// is opened, and each is checked against what the record already said of it:
//   held      the land lived on holds each settlement and LIVE metres about it; no record past the rim is left
//   standing  a settlement of the name, at the place, for each whose fire was lit, with as many living there as the last
//             word told ('N people live there now'), or as came to it when no word has come yet
//   back      each who went over the rim and was living at the last word is living again, themselves (the same id, name,
//             born, kin), of that settlement
//   died      each the last word named among the dead there is dead, at that settlement, in a year before the word came
//   born      as many born there as the reckoning to the last word left living, each with a mother of the settlement
//   lives     the world lives on thirty days from it, every settlement standing, and opening it twice comes out the same
// Each check is also tried on a world spoiled for it (one of the living there taken away; a named dead brought back;
// the land too small), which must fail it.
// Usage: node test/rimtake.mjs [save] (default the fixture)
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath, pathToFileURL } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(HERE, '..', 'demo', 'saga');
const { createSim } = await import(pathToFileURL(path.join(DIR, 'sim.js')).href);
const { rimLife } = await import(pathToFileURL(path.join(DIR, 'rim.js')).href);
const { LIVE } = await import(pathToFileURL(path.join(DIR, 'grow.js')).href);
const file = process.argv[2] || path.join(HERE, 'fixtures', 'saga-b651-rim.json.gz');
const text = file.endsWith('.gz') ? zlib.gunzipSync(fs.readFileSync(file)).toString('utf8') : fs.readFileSync(file, 'utf8');
const YEAR = 8760, results = [];
const check = (name, pass, detail = '') => { results.push({ name, pass: !!pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

const before = createSim({ state: text, rimAsIs: true }).S;
const rims = (before.rim || []).filter((R) => R.lit || R.folk.length);
// what the record said: each settlement's last word ('rimnews'), and the names it gave of the dead there
const told = new Map();
for (const R of rims) {
  const L0 = R.lit && R.known ? rimLife(before.seed, R.id, R.folk, R.known.years) : null;
  told.set(R.id, { n: R.known ? R.known.n : R.folk.length, years: R.known ? R.known.years : 0, alive: L0 ? L0.live.filter((q) => q[0]).map((q) => q[0]) : R.folk.map((f) => f[0]), dead: L0 ? L0.died.filter((d) => d[0]).map((d) => d[0]) : [], born: L0 ? L0.live.filter((q) => !q[0]).length : 0 });
}

function checks(S, w) {
  const out = {}, box = S.land.box || [0, 0, S.N, S.N], inBox = (x, z) => x >= box[0] && z >= box[1] && x < box[0] + box[2] && z < box[1] + box[3];
  out.held = !S.rim && rims.every((R) => inBox(R.x - LIVE, R.z - LIVE) && inBox(R.x + LIVE, R.z + LIVE)) ? null : 'the land does not hold them all, or records are left';
  const bad = { standing: [], back: [], died: [], born: [] };
  for (const R of rims) {
    const k = told.get(R.id), v = S.villages.find((u) => u.name === R.name && u.x === R.x && u.z === R.z);
    if (!v) { bad.standing.push(`${R.name}: none`); continue; }
    const folk = S.people.filter((q) => !q.gone && (q.village === v.id || q.settling === v.id));
    if (R.lit && folk.length !== k.n) bad.standing.push(`${R.name}: ${folk.length} living, word told ${k.n}`);
    for (const id of k.alive) { const q = S.people.find((x) => x.id === id && !x.gone), d = before.dead[id]; if (!q || !d || q.name !== d.name || q.born !== d.born || q.mother !== (d.mother || 0) || (q.village !== v.id && q.settling !== v.id)) bad.back.push(`${R.name}: #${id}`); }
    for (const id of k.dead) { const d = S.dead[id]; if (!d || S.people.some((x) => x.id === id && !x.gone) || d.at !== v.id || !(d.died <= (R.known ? R.known.t : S.t))) bad.died.push(`${R.name}: #${id}`); }
    const born = folk.filter((q) => !before.dead[q.id] && !before.people.some((x) => x.id === q.id));
    if (born.length !== k.born || born.some((q) => !folk.some((m) => m.id === q.mother) && q.mother)) bad.born.push(`${R.name}: ${born.length} born there living, reckoned ${k.born}`);
  }
  for (const k in bad) out[k] = bad[k].length ? bad[k].join('; ') : null;
  return out;
}

const sim = createSim({ state: text }), S = sim.S, did = sim.rimTaken;
console.log(`taken up: ${JSON.stringify(did)}`);
check('there were settlements past the rim to take up (the fixture)', rims.length >= 2 && rims.some((R) => R.known), `${rims.length}, ${rims.filter((R) => R.known).length} with word come back`);
const res = checks(S);
for (const k of ['held', 'standing', 'back', 'died', 'born']) check(k, res[k] === null, res[k] || '');
// spoiled worlds: each must fail its check
const spoil = (f) => { const w = createSim({ state: text }); f(w.S); return checks(w.S); };
const R0 = rims.find((R) => R.known && told.get(R.id).alive.length) || rims[0], k0 = told.get(R0.id);
const s1 = spoil((W) => { const q = W.people.find((x) => x.id === k0.alive[0]); q.gone = true; });
check('standing and back fail with one of the living there taken away', s1.standing !== null && s1.back !== null);
const Rd = rims.find((R) => told.get(R.id).dead.length);
if (Rd) { const s2 = spoil((W) => { delete W.dead[told.get(Rd.id).dead[0]]; }); check('died fails with one of the named dead not dead there', s2.died !== null); }
else check('died: a spoiled world (no named dead in the fixture to spoil)', true, 'skipped');
const s3 = spoil((W) => { W.land.box = [0, 0, W.N, W.N]; });
check('held fails with the land the valley alone', s3.held !== null);
const Rb = rims.find((R) => told.get(R.id).born);
if (Rb) { const s4 = spoil((W) => { const v = W.villages.find((u) => u.name === Rb.name), q = W.people.find((x) => !x.gone && x.village === v.id && !before.dead[x.id] && !before.people.some((y) => y.id === x.id)); q.gone = true; }); check('born fails with one born there taken away', s4.born !== null); }
// lives on
const again = createSim({ state: text });
check('opening it twice comes out the same', again.hash() === sim.hash(), `${again.hash()} ${sim.hash()}`);
sim.step(30 * 86400);                                                           // (thirty days of the world)
const after = S.villages.filter((v) => v.pop > 0).map((v) => `${v.name}:${v.pop}`);
check('it lives on thirty days, every settlement taken up standing', rims.filter((R) => R.lit).every((R) => S.villages.some((v) => v.name === R.name && v.pop > 0)), after.join(' '));
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
