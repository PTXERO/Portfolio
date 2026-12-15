// The shared valley's next world, lived ahead offline as the server grows it (build 62): for each seed, a world of the
// second land (createSim gen 2, unwatched, as server/src/valley.js begin() makes it) lived ahead so many days, and what
// happened in it told: the settlements founded and how far apart they stand, the scouting trips, the tents pitched and
// struck, the living, and the dead by cause (wolves counted by what truly killed them: a death past the rim nobody saw is
// counted by the trip's own record of it, and a wound gone bad by the bite it came from).
//
// It fails (exit 1) if any two settlements standing at the same time are closer than the least distance the sim founds a
// daughter village at (C.APART), so a seed can be checked before the owner begins a new age with it (build 63: and its
// names: no full name given twice but for a child named for a dead relative, and no two villages of one name):
//
//   node tools/valley-ahead.mjs [--seeds=7,11,42] [--days=1825] [--jobs=3] [--json=out.json]
//
// then, at ship (server/DEPLOY.md): POST /owner/newage {"confirm": <valley number>, "seed": <a seed checked here>, "leadDays": 1825}
import { pathToFileURL, fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { spawn } from 'child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url)), KIT = path.resolve(HERE, '..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const DAYS = +arg('days', 1825);

async function one(seed) {
  const { createSim, MS } = await import(pathToFileURL(path.join(KIT, 'demo/saga/sim.js')).href);
  const w = createSim({ seed, gen: 2 }), S = w.S, C = w.C; w.listen && w.listen(false);
  const APART = C.APART || 0, t0 = process.cpuUsage();
  // (build 63) the honesty checker's own readings of a village's name and of a name come again (test/honest.mjs), at the
  // moment each village first stands and each person first comes
  const H = await import(pathToFileURL(path.join(KIT, 'test/honest.mjs')).href), nameBad = [], seenP = new Set(S.people.map((p) => p.id)), fullP = new Map();
  for (const p of S.people) fullP.set(`${p.name} ${p.family}`, [...(fullP.get(`${p.name} ${p.family}`) || []), p]);
  const anyP = (id) => (id ? S.people.find((q) => q.id === id) || S.dead[id] || null : null);
  const hungerBy = {}, rations = []; let lastR = S.events.length ? S.events[S.events.length - 1].id : 0, refusedN = 0, takenN = 0;
  const vill = new Map(), close = [], trips = new Map(), field = new Map(), camp = new Map(), deaths = {}, seenDead = new Set();
  let pitched = 0, struck = 0, vPitched = 0, vStruck = 0;
  const villTents = new Map(), bites = new Map(), wolfEv = new Set(); let lastEv = -1;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const causeOf = (d) => {
    const c = d.cause || '';
    if (/wol/.test(c)) return 'wolves';
    if (/past the rim/.test(c)) {      // (the trip's own record of how they were lost, whether or not anybody saw it)
      const l = (S.trips || []).flatMap((t) => t.lost || []).find((x) => x[0] === d.id);
      return l ? (l[1] === 'wolves' ? 'wolves' : l[1] === 'cold' ? 'cold' : l[1] === 'fall' ? 'a fall' : 'past the rim') : 'past the rim';
    }
    if (/wound-rot/.test(c)) return bites.get(d.id) ? 'wolves (a bite gone bad)' : 'a wound gone bad';
    if (/^of (?:fever|cough|flux|chill|spotted|the )/.test(c) && !/cold/.test(c)) return `sickness (${c.slice(3)})`;
    return c === 'in the water' ? 'drowned' : c === 'through the ice' ? 'drowned through the ice' : c === 'in the cradle' ? 'in the cradle' : c.replace(/^(?:of|in|under|by) (?:the |a )?/, '') || 'unknown';
  };
  const look = () => {
    for (const v of S.villages) {
      if (v.pop > 0 && !vill.has(v.id)) {
        const others = [...vill.values()].filter((u) => { const x = S.villages.find((q) => q.id === u.id); return x && x.pop > 0; });
        const near = others.length ? Math.min(...others.map((u) => dist(u, v))) : null;
        for (const r of [H.chkTownUnique(S), v.named ? H.chkTownNamed(S, v) : null]) if (r) nameBad.push(`${v.name}: ${r[1]}`);
        const mum = v.parent ? S.villages.find((u) => u.id === v.parent) : null;
        vill.set(v.id, { id: v.id, name: v.name, x: v.x, z: v.z, day: Math.floor(S.t / 24), parent: v.parent || 0, near: near == null ? null : Math.round(near), mum: mum ? mum.name : '', fromMum: mum ? Math.round(dist(mum, v)) : null });
        for (const u of others) if (dist(u, v) < APART) close.push([u.name, v.name, Math.round(dist(u, v) * 10) / 10, Math.floor(S.t / 24)]);
      }
    }
    for (const p of S.people) { if (seenP.has(p.id)) continue; seenP.add(p.id); const k = `${p.name} ${p.family}`, prior = fullP.get(k) || []; for (const r of [H.chkShared(S, p, prior), H.chkNamedFor(S, p, anyP)]) if (r) nameBad.push(`${k}: ${r[1]}`); fullP.set(k, [...prior, p]); }
    for (const t of S.trips || []) if (!trips.has(t.id)) trips.set(t.id, { kind: t.kind, day: Math.floor(S.t / 24) });
    const now = new Set((S.far?.tents || []).map((x) => x.id));
    for (const x of S.far?.tents || []) if (!field.has(x.id)) { field.set(x.id, x.k); pitched++; }
    for (const id of [...field.keys()]) if (!now.has(id)) { field.delete(id); struck++; }
    const vt = new Set();
    for (const b of S.buildings) if (b.kind === 'tent' && b.prog >= 1) { vt.add(b.id); if (!villTents.has(b.id)) { villTents.set(b.id, 1); vPitched++; } }
    for (const id of [...villTents.keys()]) if (!vt.has(id)) { villTents.delete(id); vStruck++; }
    for (let i = S.events.length - 1; i >= 0 && S.events[i].id > lastEv; i--) { const e = S.events[i]; if (e.type === 'attack' || /wol/i.test(e.text)) wolfEv.add(e.id); }
    if (S.events.length) lastEv = Math.max(lastEv, S.events[S.events.length - 1].id);
    for (const p of S.people) if (!p.gone && p.wounds && p.wounds.some((x) => wolfEv.has(x.ev))) bites.set(p.id, 1);
    for (const id of Object.keys(S.dead)) if (!seenDead.has(id)) { seenDead.add(id); const k = causeOf(S.dead[id]); deaths[k] = (deaths[k] || 0) + 1; if (k === 'hunger') { const y = 1 + Math.floor(S.dead[id].died / (365 * 24)); hungerBy[y] = (hungerBy[y] || 0) + 1; } }
    for (let i = S.events.length - 1; i >= 0 && S.events[i].id > lastR; i--) { const e = S.events[i]; if (e.type === 'ration') rations.push(Math.floor(e.t / 24)); if (e.type === 'refused' && /came out of the wild/.test(e.text)) refusedN++; if (e.type === 'stranger') takenN++; }
    if (S.events.length) lastR = Math.max(lastR, S.events[S.events.length - 1].id);
  };
  look();
  const end = S.ms + DAYS * 24 * MS, years = [];
  while (S.ms < end) {
    w.stepMs(Math.min(MS, end - S.ms)); look();
    if (Math.round(S.t) % (360 * 24) === 0) years.push({ year: Math.round(S.t / (360 * 24)), alive: S.people.filter((p) => !p.gone).length, villages: S.villages.filter((v) => v.pop > 0).length });
  }
  const live = S.villages.filter((v) => v.pop > 0);
  const nn = live.map((v) => { const o = live.filter((u) => u !== v); return [v.name, o.length ? Math.round(Math.min(...o.map((u) => dist(u, v)))) : null]; });
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const d = dist(live[i], live[j]); if (d < APART && !close.some((c) => c.includes(live[i].name) && c.includes(live[j].name))) close.push([live[i].name, live[j].name, Math.round(d * 10) / 10, Math.floor(S.t / 24)]); }
  // a settlement's footprint: how far from its fire its houses and fields reach (the farthest corner; and the radius that
  // holds nine in ten of its buildings)
  const foot = live.map((v) => { const ds = S.buildings.filter((b) => b.v === v.id && b.kind !== 'hearth' && !b.gave).map((b) => Math.hypot(b.x + b.w / 2 - v.x, b.z + b.d / 2 - v.z) + Math.max(b.w, b.d) / 2).sort((x, y) => x - y); return [v.name, ds.length ? Math.round(ds[ds.length - 1]) : 0, ds.length ? Math.round(ds[Math.floor(ds.length * 0.9)] || ds[ds.length - 1]) : 0, Math.round((S.t - (v.founded || 0)) / 24 / 365 * 10) / 10]; });
  const kinds = {}; for (const t of trips.values()) { const k = t.kind === 'far' ? 'far' : 'ground'; kinds[k] = (kinds[k] || 0) + 1; }
  // (build 63) names: every person the world has had, living, dead and gone; full names given twice (and whether each
  // repeat was a child named for a dead relative); first names borne in more than one family; family names; what is
  // left of each standing village's syllables; and each village's name with what it was named for
  const all = new Map(); for (const p of S.people) all.set(p.id, p); for (const k in S.dead) if (!all.has(+k)) all.set(+k, S.dead[k]);
  const full = new Map(), firstFams = new Map(), fams = new Set();
  for (const r of all.values()) { const k = `${r.name} ${r.family}`; full.set(k, [...(full.get(k) || []), r]); if (!firstFams.has(r.name)) firstFams.set(r.name, new Set()); firstFams.get(r.name).add(r.family); fams.add(r.family); }
  let again = 0, kinAgain = 0; for (const l0 of full.values()) if (l0.length > 1) { const l = l0.slice().sort((a, b) => a.born - b.born || a.id - b.id); again += l.length - 1; kinAgain += l.slice(1).filter((r) => r.namedFor && l.some((q) => q.id === r.namedFor.id)).length; }
  const usedFirst = new Set([...all.values()].map((r) => r.name)), namedFor = [...all.values()].filter((r) => r.namedFor).length;
  const pools = S.villages.filter((v) => v.tongue).map((v) => { const T = v.tongue, made = T.gA.length * T.gB.length; let used = 0; for (const a of T.gA) for (const b of T.gB) if (usedFirst.has(a.charAt(0).toUpperCase() + a.slice(1) + b)) used++; return [v.name, made, made - used, T.hA.length * T.hB.length, T.shift || 'the first party\'s']; });
  const names = { bad: nameBad.slice(0, 10), badN: nameBad.length, people: all.size, unique: full.size, repeats: again, repeatsNamedFor: kinAgain, namedFor, firstNames: firstFams.size, firstAcross: [...firstFams.values()].filter((f) => f.size > 1).length, families: fams.size, pools,
    villages: S.villages.map((v) => [v.name, v.named ? v.named.line : '', v.parent ? (S.villages.find((u) => u.id === v.parent) || {}).name || '' : '']), villageNamesUnique: new Set(S.villages.map((v) => v.name.toLowerCase())).size === S.villages.length,
    sample: [...all.values()].filter((r) => r.namedFor).slice(0, 3).map((r) => `${r.name} ${r.family}, named for ${r.sex === 'f' ? 'her' : 'his'} ${r.namedFor.kin}`) };
  const cpu = process.cpuUsage(t0);
  const daughters = [...vill.values()].filter((v) => v.parent);
  return { names, firstDaughter: daughters.length ? { name: daughters[0].name, year: +(daughters[0].day / 365).toFixed(1), mum: daughters[0].mum, fromMum: daughters[0].fromMum } : null, hungerBy, rations, strangers: { taken: takenN, refused: refusedN },
    seed, days: DAYS, apart: APART,
    founded: [...vill.values()].filter((v) => v.parent), first: [...vill.values()].filter((v) => !v.parent).map((v) => v.name),
    standing: live.map((v) => [v.name, Math.round(v.x), Math.round(v.z), v.pop]), nn, close, foot, N: S.N,
    trips: kinds, tents: { field: { pitched, struck }, village: { pitched: vPitched, struck: vStruck }, standing: { field: (S.far?.tents || []).length, village: villTents.size } },
    alive: S.people.filter((p) => !p.gone).length, deaths, years, cpuMsPerDay: Math.round((cpu.user + cpu.system) / 1000 / DAYS),
  };
}

if (process.argv.includes('--child')) { const r = await one(+arg('seed', 7)); process.stdout.write(JSON.stringify(r)); process.exit(0); }

const seeds = arg('seeds', '7,11,42').split(',').map(Number), jobs = +arg('jobs', 3), out = [];
const run = (seed) => new Promise((res, rej) => { const c = spawn(process.execPath, [fileURLToPath(import.meta.url), '--child', `--seed=${seed}`, `--days=${DAYS}`], { stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; c.stdout.on('data', (d) => { s += d; }); c.on('close', (code) => (code ? rej(new Error(`seed ${seed}: exit ${code}`)) : res(JSON.parse(s)))); });
for (let i = 0; i < seeds.length; i += jobs) out.push(...(await Promise.all(seeds.slice(i, i + jobs).map(run))));
let bad = 0;
for (const r of out) {
  console.log(`\nseed ${r.seed}: ${r.days} days (${(r.days / 365).toFixed(1)} years), ${r.cpuMsPerDay} ms a day`);
  console.log(`  settlements founded: ${r.founded.length}${r.founded.length ? ` (${r.founded.map((v) => `${v.name} day ${v.day}, ${v.near ?? '-'} m from the nearest`).join('; ')})` : ''}; standing: ${r.standing.map((v) => `${v[0]} (${v[3]})`).join(', ')}`);
  console.log(`  footprint (farthest building or field from the fire / nine in ten within), m: ${r.foot.map((x) => `${x[0]} ${x[1]}/${x[2]} (${x[3]} y old)`).join(', ')}; the valley is ${r.N} m across`);
  console.log(`  nearest neighbour, m: ${r.nn.map((x) => `${x[0]} ${x[1] ?? '-'}`).join(', ')}`);
  console.log(`  scout trips: ${Object.entries(r.trips).map(([k, n]) => `${n} ${k === 'far' ? 'past the rim' : 'to new ground in the valley'}`).join(', ') || 'none'}`);
  console.log(`  tents: past the rim ${r.tents.field.pitched} pitched, ${r.tents.field.struck} struck or fallen (${r.tents.standing.field} standing); in villages ${r.tents.village.pitched} pitched, ${r.tents.village.struck} struck (${r.tents.standing.village} standing)`);
  console.log(`  first daughter settlement: ${r.firstDaughter ? `${r.firstDaughter.name}, year ${r.firstDaughter.year}, ${r.firstDaughter.fromMum} m from ${r.firstDaughter.mum}` : 'none in these years'}`);
  console.log(`  hunger deaths by year: ${Object.entries(r.hungerBy || {}).map(([y, n]) => `y${y} ${n}`).join(', ') || 'none'}; lean rations begun ${(r.rations || []).length} times${(r.rations || []).length ? ` (days ${r.rations.slice(0, 8).join(', ')})` : ''}; strangers taken in ${r.strangers?.taken ?? '-'}, sent on ${r.strangers?.refused ?? '-'}`);
  console.log(`  living: ${r.alive}; by year: ${r.years.map((y) => `y${y.year} ${y.alive} in ${y.villages}`).join(', ')}`);
  console.log(`  deaths by cause: ${Object.entries(r.deaths).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
  if (r.names) {
    const n = r.names;
    console.log(`  names: ${n.people} people on record, ${n.unique} full names (${n.repeats} given again, ${n.repeatsNamedFor} of them a child named for a dead relative); ${n.namedFor} named for a relative; ${n.firstNames} first names, ${n.firstAcross} of them in more than one family; ${n.families} family names`);
    console.log(`  first names left to each village's syllables (of those its syllables make; family names they make; its sound change): ${n.pools.map((x) => `${x[0]} ${x[2]} of ${x[1]}, ${x[3]}, ${x[4]}`).join('; ')}`);
    console.log(`  villages and their names: ${n.villages.map((x) => `${x[0]}${x[2] ? ` (from ${x[2]})` : ''}: ${x[1] || '(no reason kept)'}`).join(' | ')}`);
    if (n.sample.length) console.log(`  named for kin, e.g.: ${n.sample.join('; ')}`);
    if (n.badN) { bad++; console.log(`  FAIL: ${n.badN} names the honesty checker finds untrue: ${n.bad.join('; ')}`); }
    if (!n.villageNamesUnique) { bad++; console.log('  FAIL: two villages share a name'); }
    if (n.repeats > n.repeatsNamedFor) { bad++; console.log(`  FAIL: ${n.repeats - n.repeatsNamedFor} full names given again with no relative named for`); }
  }
  if (r.close.length) { bad++; console.log(`  FAIL: settlements closer than ${r.apart} m: ${r.close.map((c) => `${c[0]} and ${c[1]} ${c[2]} m (day ${c[3]})`).join('; ')}`); }
  else console.log(`  ok: no two settlements closer than ${r.apart} m`);
}
const J = arg('json', ''); if (J) fs.writeFileSync(J, JSON.stringify(out, null, 1));
console.log(bad ? `\n${bad} of ${out.length} worlds FAIL the spacing check` : `\nall ${out.length} worlds keep their settlements ${out[0]?.apart} m apart or more`);
process.exit(bad ? 1 : 0);
