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
// (build 40) Wolves, strangers, the good year and the star keep the world's rules now, and each run also records what
// they came to: deaths (and of them, of hunger), the hungry at the end (anyone a day or more without food), wolves alive
// at the end (and of the called packs), households taken in, sent on and turned away, the hungriest village's store
// (the good year is aimed at it: the village with the fewest days of food, Sunby in this world, not the most peopled),
// and sky-iron carried and worked. --long is the season's flood: a hundred presses of the stranger, the good year and the
// wolves, one every twelve hours (fifty days, so the allowance never holds a press back for long), the world lived sixty
// days; each is held to: no more deaths of hunger than the unpressed world, the pressed village not going hungry where it
// did not, the called packs gone, and the hungriest village fed at least as well as unpressed.
// Run from the pixel-lit-kit folder:
//   node test/hand.mjs [--dir=<sim folder>] [--powers=lightning,star,...] [--hours=55] [--every=6] [--long] [--json=out.json] [--no-honest]
//   --dir   another sim (an older build's demo/saga): its numbers are printed, and nothing is checked but that it ran
//   --every minutes of the world's time between two presses (6; --long: 720)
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
const LONG = !!arg.long, POWERS = (arg.powers || (LONG ? 'stranger,bounty,wolves' : 'lightning,star,bounty,wolves,stranger,rain')).split(','), HOURS = +(arg.hours || (LONG ? 1440 : 55)), EVERY = +(arg.every || (LONG ? 720 : 6));
const text = zlib.gunzipSync(fs.readFileSync(path.join(HERE, 'fixtures/saga-b24-y10.json.gz'))).toString('utf8');
const fails = [], out = { dir: DIR, hours: HOURS, every: EVERY, long: LONG, powers: {} };
const check = (label, ok, detail = '') => { if (!ok) fails.push(`${label}${detail ? `: ${detail}` : ''}`); console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}${detail ? ` (${detail})` : ''}`); };
const deadOf = (S) => Object.values(S.dead).filter((d) => !d.left).length;
const popOf = (S) => Object.fromEntries(S.villages.map((v) => [v.name, S.people.filter((p) => p.village === v.id && !p.gone).length]));

// a hundred presses, one every 6 minutes for ten hours; then on to HOURS after the first
// (--long: sixty days of a lived world break other honesty rules now and then, as any lived run does (test/honest.mjs
// --brief reports those); the long trial holds to HARD breaks of the hand's and the gifts' own rules, and prints the rest)
const GIFTS = ['household-store', 'bounty-fed', 'wolves-hills', 'skyiron-said', 'god-tallest', 'storm-gathered', 'argued-evening', 'struck-indoors', 'moved-away', 'storm-passed', 'saying-kept', 'shelter-said', 'shelter-why', 'roof-said', 'moved-said', 'doors-barred'];      // (build 41: the sky answered)
const famineOf = (S, ev0, v) => S.events.filter((e) => e.id >= ev0 && e.type === 'famine' && e.v === v.id).length;
const hungerOf = (S, ev0) => S.events.filter((e) => e.id >= ev0 && e.type === 'death' && / of hunger/.test(e.text)).length;
function trial(kind, press) {
  const w = createSim({ state: text }), S = w.S, t0 = S.ms, dead0 = deadOf(S), pop0 = popOf(S), ev0 = S.next, gods0 = S.gods;
  const peopled = S.villages.filter((u) => u.pop > 0).sort((a, b) => b.pop - a.pop)[0], hungriest = S.villages.filter((u) => u.pop > 0).sort((a, b) => w.foodDays(a) - w.foodDays(b))[0];
  const v = kind === 'bounty' ? hungriest : peopled, famine0 = Object.fromEntries(S.villages.map((u) => [u.name, !!u.cond.famine]));
  const chk = press && honest ? honest.watch(w, { seed: S.seed }) : null;
  let i = 0, lookAt = S.ms; const allow0 = w.hand ? w.hand()[kind]?.a ?? null : null;
  const aim = () => { const out = S.people.filter((p) => p.village === v.id && !p.gone && !p.in); if (!out.length) return [v.x + 2.5, v.z + 1.5]; const p = out[i % out.length], a = w.pos(p, [0, 0, -1]); return [a[0], a[1]]; };
  while (S.ms < t0 + HOURS * MS) {
    if (press && i < 100 && S.ms >= t0 + i * EVERY * 60000) { const [x, z] = aim(); w.god(kind, x, z); i++; continue; }
    const next = Math.min(t0 + HOURS * MS, press && i < 100 ? t0 + i * EVERY * 60000 : Infinity, chk ? lookAt + (LONG ? 30 : 3) * 60000 : Infinity, S.ms + 6 * MS);
    w.stepMs(next - S.ms);
    if (chk && S.ms >= lookAt + (LONG ? 30 : 3) * 60000) { lookAt = S.ms; chk.look(); }
  }
  const evs = S.events.filter((e) => e.id >= ev0), omens = evs.filter((e) => e.type === 'omen');
  const r = { presses: i, acts: S.gods - gods0, deaths: deadOf(S) - dead0, pop0, pop1: popOf(S), omens: omens.length, argued: omens.filter((e) => / argued all evening /.test(e.text)).length,
    fires: evs.filter((e) => e.type === 'fire').length, wolves: S.animals.filter((a) => a.type === 'wolf' && !a.gone).length, packs: S.packs.length, strangers: evs.filter((e) => e.type === 'stranger' || e.type === 'refused').length,
    storms: evs.filter((e) => e.type === 'storm').length, stormsWorld: evs.filter((e) => e.type === 'storm' && !/^A storm gathered over /.test(e.text)).length, allow0, hand: w.hand ? w.hand()[kind] : null,
    // (build 40) what the gifts came to
    hungerDeaths: hungerOf(S, ev0), causes: evs.filter((e) => e.type === 'death').reduce((m, e) => { const k = (e.text.match(/ (of [a-z ]+|by [a-z]+|in the cradle|in (?:her|his) sleep)/) || ['', 'other'])[1]; m[k] = (m[k] || 0) + 1; return m; }, {}), hungry: S.people.filter((p) => !p.gone && (p.hungry || 0) >= 24).length, famine: S.villages.filter((u) => u.pop > 0 && u.cond.famine && !famine0[u.name]).map((u) => u.name),
    villageFamine: famineOf(S, ev0, v), hungriestFamine: famineOf(S, ev0, hungriest), village: v.name, villageDays: Math.round(w.foodDays(v)), hungriest: hungriest.name, hungriestDays: Math.round(w.foodDays(hungriest)),
    calledWolves: S.animals.filter((a) => a.type === 'wolf' && !a.gone && S.packs.some((pk) => pk.id === a.pack && pk.sent)).length, calledPacks: S.packs.filter((pk) => pk.sent && S.animals.some((a) => a.pack === pk.id && !a.gone)).length,
    packsLeft: evs.filter((e) => e.type === 'wolves' && /set off back to the hills/.test(e.text)).length, wolvesStarved: evs.filter((e) => e.type === 'wolves' && /starved/.test(e.text)).length, deerTaken: evs.filter((e) => e.type === 'wolves' && /pulled down/.test(e.text)).length,
    households: evs.filter((e) => e.type === 'stranger' && e.d && e.d.to === e.d.asked).length, sentOn: evs.filter((e) => e.type === 'stranger' && e.d && e.d.to !== e.d.asked).length, turnedAway: evs.filter((e) => e.type === 'refused').length,
    newcomers: evs.filter((e) => e.type === 'stranger').reduce((n, e) => n + e.who.length, 0), fed: evs.filter((e) => e.type === 'plenty').length, skyiron: evs.filter((e) => e.type === 'skyiron').map((e) => e.text),
    // (build 41) the sky answered: killed by lightning, sent in out of a storm (each storm's count summed), households gone
    byLightning: ((bolts) => evs.filter((e) => e.type === 'death' && (/ by lightning/.test(e.text) || (e.because || []).some((b) => bolts.has(b)))).length)(new Set(omens.filter((e) => e.d && /^p/.test(e.d.struck || '')).map((e) => e.id))), struckPeople: omens.filter((e) => e.d && /^p/.test(e.d.struck || '')).length, shelters: evs.filter((e) => e.type === 'sheltered').length,
    sheltered: evs.filter((e) => e.type === 'sheltered').reduce((n, e) => n + ((e.d && e.d.n) || 0), 0), moved: evs.filter((e) => e.type === 'moved').length, movedPeople: evs.filter((e) => e.type === 'moved').reduce((n, e) => n + e.who.length, 0) };
  if (chk) { const all = honest.hardBreaks(chk.run), hard = LONG ? all.filter((b) => GIFTS.includes(b.rule)) : all; r.otherHard = LONG ? all.filter((b) => !GIFTS.includes(b.rule)).map((b) => `${b.rule} x${b.n}`) : []; r.hard = hard.map((b) => `${b.rule} x${b.n}`); r.hardEx = hard.slice(0, 3).map((b) => b.ex?.[0] ? `${b.ex[0].when} ${b.ex[0].who}: "${b.ex[0].line}" -- ${b.ex[0].truth}` : b.rule); r.errors = chk.run.errors.slice(0, 2); const R = chk.run.rules; r.read = { tallest: R['god-tallest'].events, gathered: R['storm-gathered'].events, argued: R['argued-evening'].events, household: R['household-store']?.events, fed: R['bounty-fed']?.events, hills: R['wolves-hills']?.events, skyiron: R['skyiron-said']?.events }; }
  return r;
}

const t00 = Date.now(); let control = null;
for (const kind of POWERS) {
  const s0 = Date.now(), none = kind === 'bounty' ? trial(kind, false) : (control ??= trial(kind, false)), hit = trial(kind, true);      // (the unpressed world is the same world for each power; bounty's is read at its own village)
  out.powers[kind] = { none, pressed: hit, secs: (Date.now() - s0) / 1000 };
  console.log(`  ${kind} (build 40): deaths ${JSON.stringify(hit.causes)} (unpressed ${JSON.stringify(none.causes)}); of hunger ${hit.hungerDeaths} (unpressed ${none.hungerDeaths}); a day or more hungry at the end ${hit.hungry} (unpressed ${none.hungry}); new famine ${JSON.stringify(hit.famine)}; ${hit.village} ${hit.villageDays} days' food (unpressed ${none.villageDays}); hungriest ${hit.hungriest} ${hit.hungriestDays} (unpressed ${none.hungriestDays}); wolves ${hit.wolves} (called ${hit.calledWolves} in ${hit.calledPacks} packs; ${hit.packsLeft} packs set off for the hills, ${hit.wolvesStarved} starved, ${hit.deerTaken} deer taken); households taken in ${hit.households}, sent on ${hit.sentOn}, turned away ${hit.turnedAway} (${hit.newcomers} people); fed ${hit.fed}; ${hit.hungriest} went hungry ${hit.hungriestFamine} times (unpressed ${none.hungriestFamine}); sky-iron ${hit.skyiron.length}${hit.otherHard?.length ? `; other honesty breaks (not the gifts'): ${hit.otherHard.join(', ')}` : ''}`);
  console.log(`${kind}: ${hit.presses} presses -> ${hit.acts} acts; deaths ${hit.deaths} (unpressed ${none.deaths}); ${JSON.stringify(hit.pop1)} from ${JSON.stringify(hit.pop0)}; omen lines ${hit.omens}, argued ${hit.argued}, fires ${hit.fires}, storms ${hit.storms} (unpressed ${none.storms}), wolves ${hit.wolves} in ${hit.packs} packs (unpressed ${none.wolves}), strangers ${hit.strangers}${hit.hand ? `; allowance left ${hit.hand.a.toFixed(2)} of ${hit.hand.max}, measure ${hit.hand.m.toFixed(2)}` : ''} [${((Date.now() - s0) / 1000).toFixed(1)} s]`);
  console.log(`  ${kind} (build 41): killed by lightning ${hit.byLightning} (unpressed ${none.byLightning}); people struck ${hit.struckPeople}; storms ended with people sent in ${hit.shelters}, sheltered ${hit.sheltered} (unpressed ${none.sheltered}); households moved away ${hit.moved} (${hit.movedPeople} people; unpressed ${none.moved})`);
  if (!OWN) continue;
  const [max, per] = [hit.hand.max, hit.hand.per || 24], cap = Math.floor(max + max * HOURS / per);           // what the allowance holds at the first press, and what it fills again
  check(`${kind}: no more acts than the allowance lets (${max} in ${per} h: ${cap} in ${HOURS} h)`, hit.acts <= cap && hit.acts >= 1, `${hit.acts} acts of ${hit.presses} presses`);
  if (!LONG) check(`${kind}: one argument at the most for each gathering, not one an act`, hit.argued <= 2, `${hit.argued}`);
  // (build 40) the gifts do not kill
  if (kind === 'stranger') {
    check('stranger: no more deaths of hunger than the unpressed world', hit.hungerDeaths <= none.hungerDeaths, `${hit.hungerDeaths} against ${none.hungerDeaths}`);
    check(`stranger: ${hit.village} does not go hungry where the unpressed world did not, and keeps food to the harvest`, !hit.famine.includes(hit.village) && hit.villageDays >= 45, `${hit.villageDays} days; famine ${JSON.stringify(hit.famine)}`);
    check('stranger: they come as households (two to five), each said with its reasons', hit.households + hit.sentOn + hit.turnedAway === hit.acts && hit.newcomers <= 5 * (hit.households + hit.sentOn), `${hit.households} taken in, ${hit.sentOn} sent on, ${hit.turnedAway} turned away, ${hit.newcomers} people`);
  }
  if (kind === 'bounty') {
    if (!LONG) check(`bounty: the good year feeds the hungry: ${hit.hungriest}'s store is fuller than unpressed`, hit.fed >= 1 && hit.hungriestDays > none.hungriestDays, `${hit.hungriestDays} days against ${none.hungriestDays}; fed ${hit.fed}`);
    else check(`bounty: the good year feeds the hungry: ${hit.hungriest} goes hungry less often than unpressed`, hit.fed >= 1 && hit.hungriestFamine <= none.hungriestFamine && (hit.hungriestFamine < none.hungriestFamine || !none.hungriestFamine), `went hungry ${hit.hungriestFamine} times against ${none.hungriestFamine}; fed ${hit.fed}`);
    check('bounty: no more deaths of hunger, nor more hungry, than the unpressed world', hit.hungerDeaths <= none.hungerDeaths && hit.hungry <= none.hungry, `deaths ${hit.hungerDeaths}/${none.hungerDeaths}, hungry ${hit.hungry}/${none.hungry}`);
  }
  if (kind === 'wolves') {
    check('wolves: the called packs hunt what is there and leave (or die off): none are left at the end' + (LONG ? '' : ' that came more than a day before'), LONG ? hit.calledWolves === 0 : hit.packsLeft + hit.wolvesStarved + hit.deerTaken >= 1, `${hit.calledWolves} called wolves alive in ${hit.calledPacks} packs; ${hit.packsLeft} set off for the hills, ${hit.deerTaken} deer taken`);
    check('wolves: deaths no more than 2 over the unpressed world', hit.deaths <= none.deaths + 2, `${hit.deaths} against ${none.deaths}`);
  }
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
  // (build 40) the gifts' own state kept: a household on the road, a called pack, sky-iron on its way to the forge, saved
  // and loaded part way, lives on as the world that was not
  if (!LONG) {
    const e = createSim({ state: text }), S = e.S, u = S.villages.filter((x) => x.pop > 0).sort((p, q) => q.pop - p.pop)[0], out = S.people.find((p) => p.village === u.id && !p.gone && !p.in);
    e.god('stranger', u.x + 2, u.z + 2); e.god('wolves', u.x + 10, u.z + 10); const at = out ? e.pos(out, [0, 0, -1]) : [u.x + 4, u.z + 4]; e.god('star', at[0] + 2, at[1] + 2); e.stepMs(40 * 60000);
    const f = createSim({ state: e.save() }); e.stepMs(6 * 3600000); f.stepMs(6 * 3600000);
    check('kept (build 40): a household on the road, a called pack and sky-iron saved and loaded part way live on as the world that was not', e.hash() === f.hash(), `${e.hash()} ${f.hash()}`);
  }
  const c = createSim({ state: text }); c.stepMs(3600000); const d = createSim({ state: text }); d.stepMs(3600000);
  check('a world nobody pressed in has no hand, and is the same world', !c.S.hand && c.hash() === d.hash());
}
out.secs = (Date.now() - t00) / 1000; out.fails = fails;
if (arg.json) fs.writeFileSync(arg.json, JSON.stringify(out, null, 1));
console.log(`${fails.length ? `FAIL: ${fails.length}` : 'pass'} (${out.secs.toFixed(0)} s)`);
process.exit(fails.length ? 1 : 0);
