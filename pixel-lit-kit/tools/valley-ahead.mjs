// The shared valley's next world, lived ahead offline as the server grows it (build 62): for each seed, a world of the
// second land (createSim gen 2, unwatched, as server/src/valley.js begin() makes it) lived ahead so many days, and what
// happened in it told: the settlements founded and how far apart they stand, the scouting trips, the tents pitched and
// struck, the living, and the dead by cause (wolves counted by what truly killed them: a death past the rim nobody saw is
// counted by the trip's own record of it, and a wound gone bad by the bite it came from).
//
// It fails (exit 1) if any two settlements standing at the same time are closer than the least distance the sim founds a
// daughter village at (C.APART), so a seed can be checked before the owner begins a new age with it:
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
        vill.set(v.id, { id: v.id, name: v.name, x: v.x, z: v.z, day: Math.floor(S.t / 24), parent: v.parent || 0, near: near == null ? null : Math.round(near) });
        for (const u of others) if (dist(u, v) < APART) close.push([u.name, v.name, Math.round(dist(u, v) * 10) / 10, Math.floor(S.t / 24)]);
      }
    }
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
    for (const id of Object.keys(S.dead)) if (!seenDead.has(id)) { seenDead.add(id); const k = causeOf(S.dead[id]); deaths[k] = (deaths[k] || 0) + 1; }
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
  const cpu = process.cpuUsage(t0);
  return {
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
  console.log(`  living: ${r.alive}; by year: ${r.years.map((y) => `y${y.year} ${y.alive} in ${y.villages}`).join(', ')}`);
  console.log(`  deaths by cause: ${Object.entries(r.deaths).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
  if (r.close.length) { bad++; console.log(`  FAIL: settlements closer than ${r.apart} m: ${r.close.map((c) => `${c[0]} and ${c[1]} ${c[2]} m (day ${c[3]})`).join('; ')}`); }
  else console.log(`  ok: no two settlements closer than ${r.apart} m`);
}
const J = arg('json', ''); if (J) fs.writeFileSync(J, JSON.stringify(out, null, 1));
console.log(bad ? `\n${bad} of ${out.length} worlds FAIL the spacing check` : `\nall ${out.length} worlds keep their settlements ${out[0]?.apart} m apart or more`);
process.exit(bad ? 1 : 0);
