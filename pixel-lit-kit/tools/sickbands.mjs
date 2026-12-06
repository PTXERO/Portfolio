#!/usr/bin/env node
// Emberwick Saga: the sickness bands bench (node, headless). A quick measure of where sickness stands against the
// design's bands (sickness.md section 10), with the spread across copies of the world, in a few minutes on four cores.
// It is for tuning; the long gate (32 held-out seeds x a year) stays with the verifier.
//
// usage (from pixel-lit-kit):
//   node tools/sickbands.mjs [--part=cough,flux,cfr] [--jobs=4] [--copies=12] [--seeds=8] [--seed0=4001] [--days=365]
//                            [--worlds=a.save.gz,b.save] [--young=4] [--dir=demo/saga] [--json=out.json] [--no-exn]
//
// cough  The forced outbreak. Each starting world (by default the two lived worlds kept with the tests: seed 1 and
//        seed 13 on day 912, two villages each) is copied --copies times with its random state moved (S.rng, as the CPU
//        harness moves it) and, unless --no-exn, every villager's thresholds hashed afresh (exn + k: the same people,
//        another draw of who is the more easily taken). In each copy a stranger carrying a new cough comes to every
//        peopled village (C.sickForce, a day from the first cough), and the world lives up to 45 days, or until nobody
//        carries that cough any more. Attack rate per village = villagers who took it / villagers there when the stranger
//        came (the stranger not counted), over every copy, and over the copies where it took hold (two or more villagers
//        fell ill: a stranger's cough often goes no further than the stranger, who lives alone in a tent of their own, so
//        the median over every copy is mostly the share of strangers who passed it on). Also: which route each case
//        took, and how many died. (Only S.rng moved, the copies of one world stay close: the same people are the easily
//        taken in each, which is why every threshold is hashed afresh by default.)
//        Young worlds too (--young=N, default 4; 0 for none): fresh worlds of seeds --seed0 on, lived 100, 160, 220, 280 ...
//        days (first-year villages of 13 to 20, as most of the gate's year is), each made once and copied as above.
//        Each set is also counted as the gate counts it: an outbreak opens with the stranger, so one of two or more cases
//        is one where the stranger gave it to anyone, and its attack rate is (villagers + the stranger) / (pop0 + 1).
// flux   Fresh worlds of --seeds seeds from --seed0 (not the gate's 3001-3032) each live --days days (a year): flux
//        outbreaks with two or more cases per village-year, their attack rate, cough outbreaks per village-year, chills
//        per person-winter, and the share of deaths from sickness (few deaths in so short a run: read it loosely).
// cfr    The flux's case fatality by policy (the natural split, tended or not, is biased: those who die fast are never
//        tended). In each starting world's copies four villagers per village are given the flux at once (a real case,
//        its cause the village's own water), and the world lives until every one of them is well or dead (45 days at
//        most; any still sick then are counted as open, not as recovered) under one policy: never (nobody's tending
//        eases the illness), always (eased every day as a healer of middling skill would), natural (as the world goes).
//        Also the share of sick hours lying abed with thirst below 0.2 (when the risk of death is half as much again).
//
// Each job is a child process (--jobs at once); the parent gathers and prints medians, quartiles and ranges.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import os from 'os';
import { spawn } from 'child_process';
import { pathToFileURL, fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1']; }));
const DIR = path.resolve(A.dir || path.join(HERE, '../demo/saga'));
const WORLDS = A.worlds ? A.worlds.split(',') : [path.join(HERE, '../test/scenes/fixtures/s1_w912.save.gz'), path.join(HERE, '../test/saga/fixtures/s13_b19.save.gz')];
const readSave = (f) => (f.endsWith('.gz') ? zlib.gunzipSync(fs.readFileSync(f)).toString('utf8') : fs.readFileSync(f, 'utf8'));
const DEATH = (c) => (!c ? 'none' : /fever|cough|flux|chill|spotted|wound-rot/.test(c) ? 'sickness' : /hunger/.test(c) ? 'hunger' : /thirst/.test(c) ? 'thirst' : /cold|froze/.test(c) ? 'cold' : /old age|sleep/.test(c) ? 'age' : /wol/.test(c) ? 'wolves' : /water|ice|drown/.test(c) ? 'water' : /birth|child/.test(c) ? 'childbirth' : 'other');

// ---- one job, in a child process -----------------------------------------------------------------------------------------
async function child(job) {
  const M = await import(pathToFileURL(path.join(DIR, 'sim.js')).href), MS = M.MS;
  const w = job.world ? M.createSim({ state: readSave(job.world) }) : M.createSim({ seed: job.seed }), S = w.S, C = w.C;
  const perturb = (k) => { if (!k) return; S.rng = (S.rng ^ Math.imul(k, 0x9E3779B1)) | 0; if (job.exn) for (const p of S.people) p.exn = (p.exn || 0) + k; };
  const out = { job };
  if (job.kind === 'young') {
    for (let d = 0; d < job.days; d++) w.stepMs(24 * MS);
    fs.writeFileSync(job.out, zlib.gzipSync(w.save()));
    out.pops = S.villages.filter((v) => v.pop > 0).map((v) => v.pop);
  } else if (job.kind === 'cough') {
    perturb(job.k);
    const forced = [];
    for (const v of S.villages.filter((u) => u.pop > 0)) {
      // (a world saved with its stranger already on the way, as the CPU harness's forced saves are, keeps that one)
      const was = S.people.find((p) => !p.gone && p.village === v.id && p.inc && p.inc.src[0] === 'x');
      const ids = new Set(S.people.filter((p) => !p.gone && p.village === v.id && p !== was).map((p) => p.id)), e = was ? 0 : C.sickForce(v, 'cough'), ev = e && C.eventById(e), a = was || (ev && C.living(ev.who[0]));
      if (!a || !a.inc) continue;
      forced.push({ v: v.id, name: v.name, pop0: ids.size, ids, s: a.inc.s, a: a.id, took: new Set(), hows: {}, died: 0, out: 0, gens: {} });
    }
    const byS = new Map(forced.map((f) => [f.s, f]));
    C.sickRecs.push((k, o) => {
      if (k !== 'take') return; const f = byS.get(o.s.id); if (!f) return;
      if (f.ids.has(o.q.id)) { f.took.add(o.q.id); f.hows[o.how] = (f.hows[o.how] || 0) + 1; } else if (o.q.id !== f.a) f.out++;
    });
    const sd = C.sickDeath; C.sickDeath = (p, e, cause) => { const c = p.sick, f = c && byS.get(c.s || c.cs); if (f && f.ids.has(p.id) && /cough|lung/.test(cause)) f.died++; return sd(p, e, cause); };
    const carrying = () => S.people.some((q) => !q.gone && ((q.inc && byS.has(q.inc.s)) || (q.sick && (byS.has(q.sick.s) || byS.has(q.sick.cs)))));
    let d = 0; for (; d < 45; d++) { w.stepMs(24 * MS); if (!carrying()) { d++; break; } }
    out.days = d;
    out.villages = forced.map((f) => ({ name: f.name, pop0: f.pop0, cases: f.took.size, ar: f.took.size / f.pop0, hows: f.hows, died: f.died, out: f.out }));
  } else if (job.kind === 'year') {
    const cases = new Map(), hows = {}; let vdays = 0, winterPD = 0, chills = 0;
    C.sickRecs.push((k, o) => { if (k === 'take') { const key = `${o.s.k} ${o.how}${o.src[0] === 'w' ? ':' + o.src[3] : ''}`; hows[key] = (hows[key] || 0) + 1; } if (k !== 'onset') return; const c = o.c; if (c.k === 'chill') chills++; if (c.k === 'flux') cases.set(o.p.id + ':' + c.t0, { tended: false, died: false, done: false }); });
    const sh = C.sickHeal; C.sickHeal = (q, s) => { const c = q.sick; if (c && c.k === 'flux') { const r = cases.get(q.id + ':' + c.t0); if (r) r.tended = true; } return sh(q, s); };
    const sd = C.sickDeath; C.sickDeath = (p, e, cause) => { const c = p.sick; if (c && c.k === 'flux') { const r = cases.get(p.id + ':' + c.t0); if (r) { r.done = true; r.died = cause === 'of the flux'; r.other = !r.died; } } return sd(p, e, cause); };
    const dead0 = new Set(Object.keys(S.dead));
    for (let d = 0; d < job.days; d++) {
      w.stepMs(24 * MS);
      vdays += S.villages.filter((v) => v.pop > 0).length;
      const cal = M.DAY ? Math.floor((S.t % M.YEAR) / M.DAY) : 0; if (cal >= 273.75) winterPD += S.people.filter((p) => !p.gone).length;
      for (const [key, r] of cases) if (!r.done) { const [id, t0] = key.split(':'); const p = S.people.find((q) => q.id === +id); if (!p || p.gone || !p.sick || p.sick.k !== 'flux' || String(p.sick.t0) !== t0) r.done = true; }
    }
    const obs = S.outbreaks.map((o) => ({ k: o.k, n: o.n, dead: o.dead, pop0: o.pop0, t1: o.t1 }));
    const deaths = {}; for (const id of Object.keys(S.dead)) { if (dead0.has(id)) continue; const c = DEATH(S.dead[id].cause); deaths[c] = (deaths[c] || 0) + 1; }
    const fc = [...cases.values()].filter((r) => r.done);
    out.vyears = vdays / 365; out.obs = obs; out.hows = hows; out.deaths = deaths; out.winterPY = winterPD / 91.25; out.chills = chills;
    out.flux = { cases: fc.length, died: fc.filter((r) => r.died).length, tended: fc.filter((r) => r.tended).length, tendedDied: fc.filter((r) => r.tended && r.died).length };
  } else if (job.kind === 'cfr') {
    perturb(job.k);
    let s = S.ills.find((x) => x.k === 'flux'); if (!s) { s = { id: S.next++, k: 'flux', name: 'the flux', t: S.t, from: 'valley', n: 0, last: S.t }; S.ills.push(s); }
    let seed = (job.k * 2654435761) >>> 0; const rn = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const mine = new Map();
    for (const v of S.villages.filter((u) => u.pop > 0)) {
      const folk = S.people.filter((p) => !p.gone && p.village === v.id && !p.sick && !p.inc && p.age >= 1.2), homes = new Set();
      for (let n = 0; n < 4 && folk.length; ) { const p = folk.splice(Math.floor(rn() * folk.length), 1)[0]; if (homes.has(p.home)) continue; homes.add(p.home); C.onset(p, { s: s.id, src: ['w', Math.round(v.x), Math.round(v.z), 'village', v.id], how: 'water' }); mine.set(p.id, { died: false, done: false, t0: p.sick.t0 }); n++; }
    }
    const sh = C.sickHeal; if (job.policy === 'never') C.sickHeal = () => {};
    const sd = C.sickDeath; C.sickDeath = (p, e, cause) => { const r = mine.get(p.id); if (r && !r.done && p.sick && p.sick.k === 'flux') { r.done = true; r.died = cause === 'of the flux'; r.other = !r.died; } return sd(p, e, cause); };
    let hours = 0, dry = 0, h = 0;
    for (let open = mine.size; h < 45 * 24 && open > 0; h++) {
      if (job.policy === 'always') for (const p of S.people) if (!p.gone && p.sick && p.sick.k === 'flux') sh(p, 0.12);
      w.stepMs(MS); open = 0;
      for (const [id, r] of mine) {
        if (r.done) continue; const p = S.people.find((q) => q.id === id);
        if (!p || p.gone || !p.sick || p.sick.k !== 'flux' || p.sick.t0 !== r.t0) { r.done = true; continue; }
        open++; if (p.asleep) { hours++; if (p.need.thirst < 0.2) dry++; }
      }
    }
    const rs = [...mine.values()].filter((r) => r.done && !r.other);
    out.cases = rs.length; out.died = rs.filter((r) => r.died).length; out.abedHours = hours; out.dryHours = dry; out.open = [...mine.values()].filter((r) => !r.done).length; out.days = h / 24;
  }
  process.stdout.write(JSON.stringify(out) + '\n');
}

// ---- the parent: jobs in parallel, then the tables -------------------------------------------------------------------
function runJobs(jobs, n) {
  return new Promise((resolve) => {
    const res = []; let next = 0, live = 0, done = 0;
    const go = () => {
      while (live < n && next < jobs.length) {
        const j = jobs[next++]; live++;
        const c = spawn(process.execPath, [fileURLToPath(import.meta.url), `--child=${JSON.stringify(j)}`, `--dir=${DIR}`], { stdio: ['ignore', 'pipe', 'inherit'] });
        let buf = ''; c.stdout.on('data', (d) => { buf += d; });
        c.on('close', (code) => { live--; done++; try { res.push(JSON.parse(buf.trim().split('\n').pop())); } catch { res.push({ job: j, error: code }); } process.stderr.write(`\r  ${done}/${jobs.length} jobs`); if (done === jobs.length) { process.stderr.write('\n'); resolve(res); } else go(); });
      }
    };
    go();
  });
}
const q = (xs, f) => { if (!xs.length) return NaN; const s = [...xs].sort((a, b) => a - b), i = (s.length - 1) * f, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const pct = (x) => (Number.isFinite(x) ? `${(100 * x).toFixed(0)}%` : '-');
const spread = (xs) => `median ${pct(q(xs, 0.5))}, quartiles ${pct(q(xs, 0.25))}-${pct(q(xs, 0.75))}, range ${pct(q(xs, 0))}-${pct(q(xs, 1))} (${xs.length})`;
const band = (x, lo, hi) => (!Number.isFinite(x) ? '' : x < lo ? '  BELOW' : x > hi ? '  ABOVE' : '  in band');

async function main() {
  if (A.child) return child(JSON.parse(A.child));
  const parts = (A.part || 'cough,flux,cfr').split(','), jobsN = +(A.jobs || Math.min(4, os.cpus().length)), copies = +(A.copies || 12), seeds = +(A.seeds || 8), seed0 = +(A.seed0 || 4001), days = +(A.days || 365), exn = !A['no-exn'];
  const jobs = [], young = parts.includes('cough') ? +(A.young ?? 4) : 0, tmp = young > 0 ? fs.mkdtempSync(path.join(os.tmpdir(), 'sickbands-')) : null;
  // (the young worlds first, each made once: the cough's copies of them start from these saves)
  const ys = []; for (let i = 0; i < young; i++) ys.push({ kind: 'young', seed: seed0 + i, days: 100 + 60 * i, out: path.join(tmp, `young-s${seed0 + i}-d${100 + 60 * i}.save.gz`) });
  const t00 = Date.now(), made = ys.length ? await runJobs(ys, jobsN) : [];
  const YOUNG = made.filter((r) => r.pops).map((r) => r.job.out);
  if (parts.includes('flux')) for (let i = 0; i < seeds; i++) jobs.push({ kind: 'year', seed: seed0 + i, days });      // (the longest first)
  if (parts.includes('cough')) for (const world of [...WORLDS, ...YOUNG]) for (let k = A.k0 ? 0 : 1; k <= copies; k++) jobs.push({ kind: 'cough', world, k, exn, young: YOUNG.includes(world) });
  if (parts.includes('cfr')) for (const policy of ['never', 'always', 'natural']) for (const world of WORLDS) for (let k = 1; k <= Math.max(3, copies >> 1); k++) jobs.push({ kind: 'cfr', world, k, exn, policy });
  const t0 = t00; process.stderr.write(`sickbands: ${jobs.length} jobs, ${jobsN} at a time, sim ${path.relative(process.cwd(), DIR) || DIR}\n`);
  const res = await runJobs(jobs, jobsN), report = { parts, secs: 0 };
  const bad = res.filter((r) => r.error !== undefined); if (bad.length) console.log(`${bad.length} jobs failed: ${bad.map((r) => JSON.stringify(r.job)).join(' ')}`);
  if (parts.includes('cough')) {
    // (as the gate counts it: an outbreak of two or more cases is one where the stranger gave it to anyone; its attack rate
    // is all its cases, the stranger's among them, over the village with the stranger in it)
    const gate = (xs, label) => { const g = xs.filter((v) => v.cases >= 1).map((v) => (v.cases + 1) / (v.pop0 + 1)); console.log(`  as the gate counts it, ${label}: outbreaks of 2+ cases ${g.length} of ${xs.length}, attack rate ${spread(g)}${band(q(g, 0.5), 0.2, 0.6)}`); return { n: g.length, of: xs.length, median: q(g, 0.5), q25: q(g, 0.25), q75: q(g, 0.75), ar: g }; };
    const all = res.filter((r) => r.job.kind === 'cough' && r.villages).flatMap((r) => r.villages.map((v) => ({ ...v, world: path.basename(r.job.world), days: r.days, young: !!r.job.young })));
    const vs = all.filter((v) => !v.young), yv = all.filter((v) => v.young);
    const ars = vs.map((v) => v.ar), hows = {}; for (const v of vs) for (const k in v.hows) hows[k] = (hows[k] || 0) + v.hows[k];
    const cases = vs.reduce((a, v) => a + v.cases, 0), died = vs.reduce((a, v) => a + v.died, 0);
    console.log(`\ncough, forced outbreak (45 days or until it is gone; band: attack rate 20-60%, CFR 0-4%)`);
    const held = vs.filter((v) => v.cases >= 2), ah = held.map((v) => v.ar);
    console.log(`  attack rate per village, every copy: ${spread(ars)}; mean ${pct(ars.reduce((a, b) => a + b, 0) / Math.max(1, ars.length))}`);
    console.log(`  took hold (two or more villagers fell ill): ${held.length} of ${vs.length} (${pct(held.length / Math.max(1, vs.length))}); the stranger gave it to nobody in ${vs.filter((v) => v.cases === 0).length}`);
    console.log(`  attack rate where it took hold: ${spread(ah)}${band(q(ah, 0.5), 0.2, 0.6)}; above 60% in ${ah.filter((x) => x > 0.6).length}`);
    for (const key of [...new Set(vs.map((v) => `${v.world} ${v.name}`))]) { const xs = vs.filter((v) => `${v.world} ${v.name}` === key); console.log(`    ${key} (${xs[0].pop0} people): ${spread(xs.map((v) => v.ar))}`); }
    console.log(`  cases ${cases}, died ${died} (CFR ${pct(died / Math.max(1, cases))}); by route: ${Object.entries(hows).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n} (${pct(n / Math.max(1, cases))})`).join(', ')}`);
    console.log(`  days lived: median ${q(vs.map((v) => v.days), 0.5)}, cases outside the village ${vs.reduce((a, v) => a + v.out, 0)}`);
    const gl = gate(vs, 'lived worlds');
    report.cough = { ar: ars, median: q(ars, 0.5), q25: q(ars, 0.25), q75: q(ars, 0.75), held: { n: held.length, of: vs.length, median: q(ah, 0.5), q25: q(ah, 0.25), q75: q(ah, 0.75), over60: ah.filter((x) => x > 0.6).length }, cases, died, hows, villages: vs, gate: gl };
    if (yv.length) {
      const ya = yv.map((v) => v.ar), yh = yv.filter((v) => v.cases >= 2).map((v) => v.ar), yc = yv.reduce((a, v) => a + v.cases, 0), yhw = {}; for (const v of yv) for (const k in v.hows) yhw[k] = (yhw[k] || 0) + v.hows[k];
      console.log(`\ncough in young worlds (fresh seeds ${seed0}-${seed0 + young - 1}, lived ${ys.map((j) => j.days).join(', ')} days; villages of ${[...new Set(yv.map((v) => v.pop0))].sort((a, b) => a - b).join(', ')})`);
      console.log(`  attack rate per village, every copy: ${spread(ya)}; the stranger gave it to nobody in ${yv.filter((v) => v.cases === 0).length} of ${yv.length}`);
      console.log(`  took hold (two or more villagers fell ill): ${yh.length}; attack rate there ${spread(yh)}${band(q(yh, 0.5), 0.2, 0.6)}; above 60% in ${yh.filter((x) => x > 0.6).length}`);
      console.log(`  cases ${yc}, died ${yv.reduce((a, v) => a + v.died, 0)}; by route: ${Object.entries(yhw).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n} (${pct(n / Math.max(1, yc))})`).join(', ')}`);
      report.cough.young = { ar: ya, held: { n: yh.length, of: yv.length, median: q(yh, 0.5) }, cases: yc, hows: yhw, villages: yv, gate: gate(yv, 'young worlds') };
      report.cough.gateAll = gate(all, 'both');
    }
  }
  if (parts.includes('flux')) {
    const ys = res.filter((r) => r.job.kind === 'year' && r.obs), vy = ys.reduce((a, r) => a + r.vyears, 0);
    const fl = ys.flatMap((r) => r.obs.filter((o) => o.k === 'flux' && o.n >= 2)), co = ys.flatMap((r) => r.obs.filter((o) => o.k === 'cough'));
    const per = ys.map((r) => r.obs.filter((o) => o.k === 'flux' && o.n >= 2).length / r.vyears), fx = ys.reduce((a, r) => ({ cases: a.cases + r.flux.cases, died: a.died + r.flux.died, tended: a.tended + r.flux.tended, td: a.td + r.flux.tendedDied }), { cases: 0, died: 0, tended: 0, td: 0 });
    const deaths = {}; for (const r of ys) for (const k in r.deaths) deaths[k] = (deaths[k] || 0) + r.deaths[k]; const nd = Object.values(deaths).reduce((a, b) => a + b, 0);
    const chillRate = ys.reduce((a, r) => a + r.chills, 0) / Math.max(1, ys.reduce((a, r) => a + r.winterPY, 0));
    console.log(`\nflux and the rest, fresh seeds ${seed0}-${seed0 + seeds - 1} x ${days} days (${vy.toFixed(1)} village-years)`);
    console.log(`  flux outbreaks with 2+ cases: ${fl.length}, ${(fl.length / vy).toFixed(2)} per village-year (by seed: ${per.map((x) => x.toFixed(1)).join(' ')})${band(fl.length / vy, 0.2, 1)} [band 0.2-1]`);
    console.log(`  flux attack rate (2+ outbreaks): ${spread(fl.map((o) => o.n / Math.max(1, o.pop0)))}${band(q(fl.map((o) => o.n / Math.max(1, o.pop0)), 0.5), 0.1, 0.4)} [band 10-40%]`);
    const hw = {}; for (const r of ys) for (const k in r.hows) hw[k] = (hw[k] || 0) + r.hows[k];
    console.log(`  takes by kind and route (water: what fouled it): ${Object.entries(hw).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
    console.log(`  flux cases ${fx.cases}, died ${fx.died} (${pct(fx.died / Math.max(1, fx.cases))}); tended ${fx.tended} (died ${fx.td}), never tended ${fx.cases - fx.tended} (died ${fx.died - fx.td}) [natural split, biased]`);
    const co2 = co.filter((o) => o.n >= 2).map((o) => o.n / Math.max(1, o.pop0));
    console.log(`  cough outbreaks: ${co.length}, ${(co.length / vy).toFixed(2)} per village-year${band(co.length / vy, 0.3, 1)} [band 0.3-1]; attack rate ${spread(co.map((o) => o.n / Math.max(1, o.pop0)))}; of the ${co2.length} with 2+ cases ${spread(co2)}`);
    console.log(`  chills: ${(100 * chillRate).toFixed(1)}% of people per winter [band 3-20%]`);
    console.log(`  deaths ${nd}: ${Object.entries(deaths).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}; sickness ${pct((deaths.sickness || 0) / Math.max(1, nd))} [band 20-35%, long run]`);
    report.flux = { hows: hw, vyears: vy, n2: fl.length, perVY: fl.length / vy, perSeed: per, ar: fl.map((o) => o.n / Math.max(1, o.pop0)), natural: fx, cough: { n: co.length, perVY: co.length / vy }, chillRate, deaths };
  }
  if (parts.includes('cfr')) {
    console.log(`\nflux case fatality by policy (four villagers a village given the flux, lived until each is well or dead, 45 days at most; band: 5-15% untended, 2-6% tended)`);
    report.cfr = {};
    for (const policy of ['never', 'always', 'natural']) {
      const rs = res.filter((r) => r.job.kind === 'cfr' && r.job.policy === policy && r.cases !== undefined), n = rs.reduce((a, r) => a + r.cases, 0), d = rs.reduce((a, r) => a + r.died, 0), h = rs.reduce((a, r) => a + r.abedHours, 0), dh = rs.reduce((a, r) => a + r.dryHours, 0), op = rs.reduce((a, r) => a + (r.open || 0), 0), dl = rs.map((r) => r.days || 0);
      const se = Math.sqrt(Math.max(1e-9, (d / Math.max(1, n)) * (1 - d / Math.max(1, n)) / Math.max(1, n)));
      console.log(`  ${policy.padEnd(8)} ${d}/${n} died, CFR ${pct(d / Math.max(1, n))} (+-${pct(se)})${policy === 'never' ? band(d / n, 0.05, 0.15) : policy === 'always' ? band(d / n, 0.02, 0.06) : ''}; abed hours with thirst < 0.2: ${pct(dh / Math.max(1, h))} of ${h}; still sick at the end ${op} (days lived ${q(dl, 0.5).toFixed(1)}, at most ${Math.max(...dl).toFixed(1)})`);
      report.cfr[policy] = { cases: n, died: d, cfr: d / Math.max(1, n), dry: dh / Math.max(1, h), open: op };
    }
  }
  report.secs = Math.round((Date.now() - t0) / 1000);
  console.log(`\n${report.secs} s`);
  if (A.json) fs.writeFileSync(A.json, JSON.stringify(report, null, 1));
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });      // (the young worlds' saves: made for this run only)
}
main();
