#!/usr/bin/env node
// Emberwick Saga: the digest of one fixed week of the year-10 world, as plain text, for the reader's test (build 29).
// It prints what a returning watcher would be told of that week (sim.story.digest: the headlines by worth, each with
// its days, its place, its why and who the people in it were then; then the smaller things, each with its days and its
// place), and under each headline what one tap opens (the lines the story stands for). Beside it, in a separate file, the answers to five questions about the same week taken straight from
// the raw lines, with no story code in between: who died and of what, which village is in trouble and why, the biggest
// event, who is quarrelling, what is being built. A reader answers from the first file; the second is the key.
//
// usage (from pixel-lit-kit):
//   node tools/story-digest.mjs                              prints the digest
//   node tools/story-digest.mjs --out=<digest.txt> --truth=<truth.txt>     writes both files
//   options: --day=2317 (the week's first day, counted from the world's first: Year 7, Summer 37) --days=7 --max=5
//            --fixture=saga-b24-y10.json.gz --dir=<sim folder>
// The week is fixed so that every question has an answer in the record: a death, a hungry village, raids, quarrels and
// two buildings.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { pathToFileURL, fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..');
const arg = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1']; }));
const DAY = 24, day0 = +(arg.day ?? 2317), days = +(arg.days ?? 7), max = +(arg.max ?? 5);
const { createSim } = await import(pathToFileURL(path.join(path.resolve(arg.dir || path.join(ROOT, 'demo/saga')), 'sim.js')).href);
const sim = createSim({ state: zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'test/fixtures', arg.fixture || 'saga-b24-y10.json.gz'))).toString('utf8') });
const S = sim.S, st = sim.story, from = day0 * DAY, to = (day0 + days) * DAY, date = (t) => sim.calendar(t).label;
const village = (id) => S.villages.find((v) => v.id === id)?.name ?? '';
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

// ---- the digest, as the page would say it ------------------------------------------------------------------------------
// Every story has its days, its place and (where the record gives one) its why with the day of that cause; a headline
// names who the people in its sentence were then; what one tap opens is listed under it, a sentence written several
// times once, with its days.
const dayNo = (t) => Math.floor(t / DAY), times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const whenOf = (h) => (dayNo(h.t0) === dayNo(h.t1) ? date(h.t1) : `${date(h.t0)} to ${date(h.t1)}`);
const whereOf = (h) => st.where(h).text || 'no village is named';
function whyOf(h) {
  if (h.whyAt) return `Why: see number ${h.whyAt}.`;
  const w = h.why; if (!w) return '';
  if (w.said !== undefined || h.kind === 'outbreak') return `Why: ${w.text} (The village does not know this.)${w.said ? ` ${w.said}${w.says === 'none' ? '' : w.right ? ' They are right.' : ' They are wrong.'}` : ''}`;
  return `${h.kind === 'quarrel' ? (w.back > 0 ? 'This goes back to' : 'Before it') : 'Why'}: ${w.text} (${date(w.t)}${w.old ? '; an old matter' : ''})`;
}
// the lines a story stands for, its own and those of the stories told under it, oldest first
function linesOf(h) { const L = st.lines(h); if (!h.under || h.bundle) return L; const has = new Set(L.map((e) => e.id)); for (const c of h.under) for (const e of linesOf(c)) if (!has.has(e.id)) { has.add(e.id); L.push(e); } return L.sort((x, y) => x.id - y.id); }
function writtenOf(G) {
  const days = []; for (const e of G) { const d = date(e.t), last = days[days.length - 1]; if (last && last[0] === d) last[1]++; else days.push([d, 1]); }
  return days.length === 1 ? `written ${times(G.length)}, all on ${days[0][0]}` : `written ${times(G.length)}: ${days.map(([d, k]) => (k > 1 ? `${d} (${times(k)})` : d)).join(', ')}`;
}
function opens(h, out) {
  if (h.bundle) { out.push(`   One tap opens them one by one (${h.under.length}):`); for (const c of h.under.slice(0, 12)) out.push(`     - ${c.text} (${whenOf(c)}; ${whereOf(c)})`); if (h.under.length > 12) out.push(`     - and ${h.under.length - 12} more like these`); return; }
  const L = linesOf(h), by = new Map(); for (const e of L) { const g = by.get(e.text); if (g) g.push(e); else by.set(e.text, [e]); }
  const G = [...by.values()];
  out.push(`   One tap opens ${L.length === 1 ? 'its one line' : `its ${L.length} lines`}:`);
  for (const g of G.slice(0, 12)) out.push(g.length > 1 ? `     - ${g[0].text} (${writtenOf(g)})` : `     - ${date(g[0].t)}: ${g[0].text}`);
  if (G.length > 12) out.push(`     - and ${G.slice(12).reduce((n, g) => n + g.length, 0)} more lines`);
}
function digestText() {
  const dg = st.digest({ from, to }, { max, words: 'that week' }), out = [];
  out.push(`What happened in the valley in ${NUM[days] || days} days, from ${date(from)} to ${date(to - 1)}.`);
  out.push(`${dg.lines} lines were written in that time. ${dg.faint ? `${dg.lines - dg.faintLines} of them` : 'They'} make ${dg.stories} stories; these are the ${NUM[dg.heads.length] || dg.heads.length} that matter most.`, '');
  dg.heads.forEach((h, i) => {
    out.push(`${i + 1}. ${h.text}`);
    out.push(`   When: ${whenOf(h)}${h.open ? ', and still going on' : ''}`);
    out.push(`   Where: ${whereOf(h)}`);
    const why = whyOf(h); if (why) out.push(`   ${why}`);
    // who the people the sentence names were then (as the page says it at a first mention)
    const lead = st.lines(h).find((e) => e.id === h.lead) || st.lines(h).pop(), who = [];
    for (const r of h.refs) { if (r[0] !== 'p' || who.length >= 6) continue; const g = st.gloss(+r.slice(1), lead.t, lead); if (g && g.words && h.text.includes(g.name.split(' ')[0])) who.push(`${g.name.split(' ')[0]}, ${g.words}`); }
    if (who.length) out.push(`   Who: ${who.join('; ')}.`);
    opens(h, out);
    out.push('');
  });
  if (dg.rest) {
    out.push(`and ${NUM[dg.rest] || dg.rest} smaller ${dg.rest === 1 ? 'thing' : 'things'} (${dg.restLines} ${dg.restLines === 1 ? 'line' : 'lines'}). One tap on that opens them:`);
    for (const h of dg.more) { const why = whyOf(h); out.push(`     - ${h.text} (${whenOf(h)}; ${whereOf(h)})${why ? ` ${why}` : ''}`); }
  }
  if (dg.faint) out.push('', `${dg.faintLines} of the ${dg.lines} lines are small talk the Chronicle keeps folded away (${dg.faint} ${dg.faint === 1 ? 'story' : 'stories'}).`);
  return out.join('\n') + '\n';
}

// ---- the key: five answers from the raw lines, no story code ------------------------------------------------------------
function truthText() {
  const E = S.events.filter((e) => e.t >= from && e.t < to), byId = new Map(S.events.map((e) => [e.id, e])), out = [];
  const name = (id) => sim.person(id)?.name ?? 'someone', causes = (e) => e.because.map((b) => byId.get(b)).filter(Boolean);
  out.push(`The key: ${date(from)} to ${date(to - 1)}, from the raw lines of the record (${E.length} lines).`, '');
  out.push('1. Who died, and of what?');
  const deaths = E.filter((e) => e.type === 'death');
  for (const e of deaths) { const d = S.dead[e.who[0]]; out.push(`   ${name(e.who[0])} of ${village(e.v)} died ${d ? d.cause : '(cause not kept)'} on ${date(e.t)}. The line: "${e.text}"`); }
  if (!deaths.length) out.push('   Nobody died.');
  out.push('', '2. Which village is in trouble, and why?');
  const famine = E.filter((e) => e.type === 'famine'), raids = E.filter((e) => e.type === 'raid'), sick = E.filter((e) => e.type === 'sick' || e.type === 'ill');
  for (const e of famine) { const c = causes(e), over = E.find((r) => r.type === 'relief' && r.because.includes(e.id)); out.push(`   ${village(e.v)} went hungry on ${date(e.t)}${over ? ` (it passed on ${date(over.t)})` : ''}. Causes on record: ${c.length ? c.map((x) => `"${x.text}" (${date(x.t)})`).join('; ') : 'none'}.`); }
  const hit = {}; for (const e of raids) { const f = causes(e).find((x) => x.type === 'famine'), k = `${f ? village(f.v) : 'unknown'} from ${village(e.v)}`; hit[k] = (hit[k] || 0) + 1; }
  for (const k in hit) out.push(`   Food was taken by night ${hit[k]} times: by people of ${k}'s store. The raiders' village was itself hungry (each raid line's cause is its famine line).`);
  for (const e of sick) out.push(`   Sickness: "${e.text}"`);
  if (!famine.length && !raids.length && !sick.length) out.push('   No village was hungry, raided or sick.');
  out.push('', '3. What was the biggest event?');
  const top = Math.max(...E.map((e) => e.w)), byType = {}; for (const e of E) byType[e.type] = (byType[e.type] || 0) + 1;
  out.push(`   The record weighs lines from 1 to 5. The heaviest this week weigh ${top}: ${Object.entries(E.filter((e) => e.w === top).reduce((o, e) => { o[e.type] = (o[e.type] || 0) + 1; return o; }, {})).map(([k, n]) => `${n} ${k}`).join(', ')}.`);
  out.push(`   By number of lines: ${Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(', ')}.`);
  out.push('   A fair answer names the death, or the night raids on the store and the fighting they set off (the bulk of the week).');
  out.push('', '4. Who is quarrelling?');
  const pairs = {}; for (const e of E.filter((x) => x.type === 'brawl')) { const k = e.who.map(name).sort().join(' and '); pairs[k] = (pairs[k] || 0) + 1; }
  for (const [k, n] of Object.entries(pairs).sort((a, b) => b[1] - a[1])) out.push(`   ${k}: ${n} ${n === 1 ? 'fight' : 'fights'}.`);
  if (!Object.keys(pairs).length) out.push('   Nobody came to blows.');
  out.push('', '5. What is being built?');
  const builds = E.filter((e) => e.type === 'plan' || e.type === 'built');
  for (const e of builds) out.push(`   ${date(e.t)}, ${village(e.v)}: "${e.text}"`);
  if (!builds.length) out.push('   Nothing was marked out or finished.');
  return out.join('\n') + '\n';
}

const before = sim.hash(), digest = digestText(), truth = truthText();
if (sim.hash() !== before) { console.error('the world changed while it was read'); process.exit(1); }
if (arg.out) { fs.mkdirSync(path.dirname(path.resolve(arg.out)), { recursive: true }); fs.writeFileSync(arg.out, digest); } else process.stdout.write(digest);
if (arg.truth) { fs.mkdirSync(path.dirname(path.resolve(arg.truth)), { recursive: true }); fs.writeFileSync(arg.truth, truth); }
if (arg.out || arg.truth) console.log(`the week from ${date(from)}: ${arg.out ? `digest in ${arg.out}` : ''}${arg.out && arg.truth ? ', ' : ''}${arg.truth ? `key in ${arg.truth}` : ''}`);
