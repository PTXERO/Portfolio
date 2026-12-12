#!/usr/bin/env node
// The hundred-press trial (build 39): each power pressed a hundred times on the ten-year world
// (test/fixtures/saga-b24-y10.json.gz), and the world lived on to 55 hours after the first press, beside the same world
// with nobody pressing. Before build 39 every press was an act: a hundred lightning presses were a hundred bolts, and in
// a test 331 of them killed all 36 people of a village in 55 hours. Since, a press joins the others behind the god's own
// wait and the valley's allowance (demo/saga/wild.js, the hand), so the hundredth press is not the first.
// The presses: one every six minutes of the world's time for ten hours, each aimed at somebody out of doors in the most
// peopled village (the worst place to point), or at its hearth when nobody is out. The honesty checker (test/honest.mjs
// watch) is hooked to the pressed world, as to a lived run, and any HARD break while it lives fails the trial.
// Checked: lightning and the falling star leave every village that had people with people, and no more than two deaths
// over the unpressed world; every power acts no more often than its allowance lets it (the allowance at the first press,
// and what it fills again by the end); a gathering is argued over once, not once an act; the allowance and the measure,
// and an act waiting its turn, are kept in a save (a world saved and loaded mid-wait lives on as the one that was not).
// Wolves, strangers and bounty are measured and recorded (build 40 is to settle what a flood of them does): only their
// cap is held to.
// Run from the pixel-lit-kit folder:
//   node test/hand.mjs [--dir=<sim folder>] [--powers=lightning,star,...] [--hours=55] [--json=out.json] [--no-honest]
//   --dir   another sim (an older build's demo/saga): its numbers are printed, and nothing is checked but that it ran
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import { pathToFileURL, fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1']; }));
const DIR = path.resolve(arg.dir || path.join(HERE, '../demo/saga')), OWN = !arg.dir;
if (arg.dir) process.env.SAGA_DIR = DIR;
const { createSim, MS } = await import(pathToFileURL(path.join(DIR, 'sim.js')).href);
const honest = OWN && !arg['no-honest'] ? await import(pathToFileURL(path.join(HERE, 'honest.mjs')).href) : null;
const POWERS = (arg.powers || 'lightning,star,bounty,wolves,stranger,rain').split(','), HOURS = +(arg.hours || 55);
const text = zlib.gunzipSync(fs.readFileSync(path.join(HERE, 'fixtures/saga-b24-y10.json.gz'))).toString('utf8');
const fails = [], out = { dir: DIR, hours: HOURS, powers: {} };
const check = (label, ok, detail = '') => { if (!ok) fails.push(`${label}${detail ? `: ${detail}` : ''}`); console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}${detail ? ` (${detail})` : ''}`); };
const deadOf = (S) => Object.values(S.dead).filter((d) => !d.left).length;
const popOf = (S) => Object.fromEntries(S.villages.map((v) => [v.name, S.people.filter((p) => p.village === v.id && !p.gone).length]));

// a hundred presses, one every 6 minutes for ten hours; then on to HOURS after the first
function trial(kind, press) {
  const w = createSim({ state: text }), S = w.S, t0 = S.ms, dead0 = deadOf(S), pop0 = popOf(S), ev0 = S.next, gods0 = S.gods;
  const v = S.villages.filter((u) => u.pop > 0).sort((a, b) => b.pop - a.pop)[0];
  const chk = press && honest ? honest.watch(w, { seed: S.seed }) : null;
  let i = 0, lookAt = S.ms; const allow0 = w.hand ? w.hand()[kind]?.a ?? null : null;
  const aim = () => { const out = S.people.filter((p) => p.village === v.id && !p.gone && !p.in); if (!out.length) return [v.x + 2.5, v.z + 1.5]; const p = out[i % out.length], a = w.pos(p, [0, 0, -1]); return [a[0], a[1]]; };
  while (S.ms < t0 + HOURS * MS) {
    if (press && i < 100 && S.ms >= t0 + i * 6 * 60000) { const [x, z] = aim(); w.god(kind, x, z); i++; continue; }
    const next = Math.min(t0 + HOURS * MS, press && i < 100 ? t0 + i * 6 * 60000 : Infinity, chk ? lookAt + 3 * 60000 : Infinity);
    w.stepMs(next - S.ms);
    if (chk && S.ms >= lookAt + 3 * 60000) { lookAt = S.ms; chk.look(); }
  }
  const evs = S.events.filter((e) => e.id >= ev0), omens = evs.filter((e) => e.type === 'omen');
  const r = { presses: i, acts: S.gods - gods0, deaths: deadOf(S) - dead0, pop0, pop1: popOf(S), omens: omens.length, argued: omens.filter((e) => / argued all evening /.test(e.text)).length,
    fires: evs.filter((e) => e.type === 'fire').length, wolves: S.animals.filter((a) => a.type === 'wolf' && !a.gone).length, packs: S.packs.length, strangers: evs.filter((e) => e.type === 'stranger' || e.type === 'refused').length,
    storms: evs.filter((e) => e.type === 'storm').length, stormsWorld: evs.filter((e) => e.type === 'storm' && !/^A storm gathered over /.test(e.text)).length, allow0, hand: w.hand ? w.hand()[kind] : null };
  if (chk) { const hard = honest.hardBreaks(chk.run); r.hard = hard.map((b) => `${b.rule} x${b.n}`); r.hardEx = hard.slice(0, 3).map((b) => b.ex?.[0] ? `${b.ex[0].when} ${b.ex[0].who}: "${b.ex[0].line}" -- ${b.ex[0].truth}` : b.rule); r.errors = chk.run.errors.slice(0, 2); const R = chk.run.rules; r.read = { tallest: R['god-tallest'].events, gathered: R['storm-gathered'].events, argued: R['argued-evening'].events }; }
  return r;
}

const t00 = Date.now();
for (const kind of POWERS) {
  const s0 = Date.now(), none = trial(kind, false), hit = trial(kind, true);
  out.powers[kind] = { none, pressed: hit, secs: (Date.now() - s0) / 1000 };
  console.log(`${kind}: ${hit.presses} presses -> ${hit.acts} acts; deaths ${hit.deaths} (unpressed ${none.deaths}); ${JSON.stringify(hit.pop1)} from ${JSON.stringify(hit.pop0)}; omen lines ${hit.omens}, argued ${hit.argued}, fires ${hit.fires}, storms ${hit.storms} (unpressed ${none.storms}), wolves ${hit.wolves} in ${hit.packs} packs (unpressed ${none.wolves}), strangers ${hit.strangers}${hit.hand ? `; allowance left ${hit.hand.a.toFixed(2)} of ${hit.hand.max}, measure ${hit.hand.m.toFixed(2)}` : ''} [${((Date.now() - s0) / 1000).toFixed(1)} s]`);
  if (!OWN) continue;
  const [max] = [hit.hand.max], cap = Math.floor(max + max * HOURS / 24);           // what the allowance holds at the first press, and what it fills again
  check(`${kind}: no more acts than the allowance lets (${max} a day: ${cap} in ${HOURS} h)`, hit.acts <= cap && hit.acts >= 1, `${hit.acts} acts of ${hit.presses} presses`);
  check(`${kind}: one argument at the most for each gathering, not one an act`, hit.argued <= 2, `${hit.argued}`);
  if (kind === 'lightning' || kind === 'star') {
    const lost = Object.keys(hit.pop0).filter((n) => hit.pop0[n] > 0 && !hit.pop1[n]);
    check(`${kind}: every village that had people has people`, !lost.length, lost.join(', '));
    check(`${kind}: deaths bounded (no more than 2 over the unpressed world's)`, hit.deaths <= none.deaths + 2, `${hit.deaths} against ${none.deaths}`);
  }
  if (kind === 'lightning' && hit.read) check('lightning: the honesty checker read every bolt the hand let fall (god-tallest), and every storm gathered (storm-gathered)', hit.read.tallest === hit.acts && hit.read.gathered === hit.storms - (hit.stormsWorld || 0), JSON.stringify(hit.read));
  if (hit.hard) check(`${kind}: no HARD break of the honesty rules while pressed`, !hit.hard.length && !hit.errors.length, [...hit.hard, ...hit.hardEx, ...hit.errors].join(' | '));
}

// kept in a save: three presses in a breath (one acts, two wait their turn), saved and loaded, and lived on two minutes
if (OWN) {
  const a = createSim({ state: text }), v = a.S.villages.filter((u) => u.pop > 0).sort((p, q) => q.pop - p.pop)[0];
  const g0 = a.S.gods; for (let k = 0; k < 3; k++) a.god('lightning', v.x + 3 + k, v.z + 3);
  const h = a.hand().lightning, b = createSim({ state: a.save() });
  check('kept: the allowance, the measure and the acts waiting their turn are in the save', JSON.stringify(b.hand().lightning) === JSON.stringify(h) && h.q === 2 && h.n === 3, JSON.stringify(h));
  a.stepMs(120000); b.stepMs(120000);
  check('kept: a world saved and loaded mid-wait lives on as the one that was not (the waiting bolts fall in both)', a.hash() === b.hash() && a.hand().lightning.q === 0 && a.S.gods === g0 + 3, `${a.hash()} ${b.hash()} gods ${a.S.gods}`);
  const c = createSim({ state: text }); c.stepMs(3600000); const d = createSim({ state: text }); d.stepMs(3600000);
  check('a world nobody pressed in has no hand, and is the same world', !c.S.hand && c.hash() === d.hash());
}
out.secs = (Date.now() - t00) / 1000; out.fails = fails;
if (arg.json) fs.writeFileSync(arg.json, JSON.stringify(out, null, 1));
console.log(`${fails.length ? `FAIL: ${fails.length}` : 'pass'} (${out.secs.toFixed(0)} s)`);
process.exit(fails.length ? 1 : 0);
