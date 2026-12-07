#!/usr/bin/env node
// Emberwick Saga: a truth sheet for lives, families, villages and places (build 31), for whoever checks the pages.
// It prints what the raw record of the year-10 world says of five people (two dead, one child, one a village looks to,
// one who moved village), three villages, one family name and the places, with every count taken straight from the
// lines, the people's records, the dead, the villages, the head counts and the graves. No story code is asked anything
// (sim.story is never touched): the sheet is the key, and what a page says of the same people is checked against it.
//
// usage (from pixel-lit-kit):
//   node tools/lives-truth.mjs                       prints the sheet
//   node tools/lives-truth.mjs --out=<truth.txt>     writes it
//   options: --people=2171,4023,2412,1826,2045 --villages=1831,2491,4435 --family=Fernmere
//            --fixture=saga-b24-y10.json.gz --dir=<sim folder> --full=6 (a kind with more lines than this for one
//            person is counted, with its first and last line; the others are printed line by line)
// The people: Lowyn Marshbrook and Hebel Elderwick (dead), Lida Fernmere (a child), Briris Oakmoor (Sunby looks to
// her), Gwena Fernmere (went to live in Sunby at his wedding). The villages: Emberwick, Sunby, Millwick. (Names are
// not men's or women's in this world: he and she are the record's.)
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { pathToFileURL, fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..');
const arg = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1']; }));
const nums = (s, d) => (s ? s.split(',').map(Number) : d), FULL = +(arg.full ?? 6), DAY = 24;
const { createSim } = await import(pathToFileURL(path.join(path.resolve(arg.dir || path.join(ROOT, 'demo/saga')), 'sim.js')).href);
const sim = createSim({ state: zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'test/fixtures', arg.fixture || 'saga-b24-y10.json.gz'))).toString('utf8') });
const S = sim.S, E = S.events, byId = new Map(E.map((e) => [e.id, e]));
const folk = new Map(); for (const p of S.people) folk.set(p.id, p); for (const k in S.dead) folk.set(+k, S.dead[k]);
const out = [], say = (s = '') => out.push(s);
const date = (t) => (t >= 0 ? sim.calendar(t).label : 'before the first fire'), year = (t) => sim.calendar(t).year;
const V = (id) => S.villages.find((v) => v.id === id)?.name ?? (id ? `village ${id}` : 'no village');
const who = (id) => { const r = folk.get(id); return r ? `${r.name} ${r.family} (${id}${r.dead ? (r.left ? ', walked out' : ', dead') : ''})` : id ? `nobody on record (${id})` : 'not on record'; };
const first = (id) => folk.get(id)?.name ?? `(${id})`;
const tally = (list) => { const m = new Map(); for (const k of list) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); };
const tale = new Map(S.tales.filter((t) => t.ev).map((t) => [t.ev, t]));
const line = (e, pad = '    ') => `${pad}[${e.id}] ${date(e.t)} · ${e.type} · weight ${e.w}${e.v != null ? ` · ${V(e.v)}` : ''}${e.x != null ? ` · at ${e.x.toFixed(1)}, ${e.z.toFixed(1)}` : ''}\n${pad}    "${e.text}"${e.who.length ? `\n${pad}    names: ${e.who.map(first).join(', ')}` : ''}${e.because && e.because.length ? `\n${pad}    because: ${e.because.map((b) => (byId.has(b) ? `[${b}] ${date(byId.get(b).t)} "${byId.get(b).text}"` : `[${b}] (a line no longer kept)`)).join(' ; ')}` : ''}${tale.has(e.id) ? `\n${pad}    became the tale "${sim.title(tale.get(e.id))}"` : ''}`;

say(`TRUTH SHEET: lives, families, villages and places, straight from the record of ${arg.fixture || 'saga-b24-y10.json.gz'}`);
say(`It is ${date(S.t)}. The record holds ${E.length} lines, ${S.people.length} living people, ${Object.keys(S.dead).length} dead or gone, ${S.villages.length} villages, ${S.graves.length} graves.`);
say('Every count below is a count of lines or of records, made here; nothing comes through the story module.');
say('A line of weight 1 is dropped from the record after twenty days unless a weightier line gives it as its cause; weightier lines are kept for ever.');

// ---- people ------------------------------------------------------------------------------------------------------------------
for (const id of nums(arg.people, [2171, 4023, 2412, 1826, 2045])) {
  const r = folk.get(id); if (!r) { say(`\n== PERSON ${id}: nobody on record ==`); continue; }
  const mine = E.filter((e) => e.who.includes(id));
  say(`\n${'='.repeat(110)}\n== PERSON: ${r.name} ${r.family} (id ${id}) ==`);
  say('  the record of the person:');
  say(`    sex ${r.sex === 'f' ? 'woman' : r.sex === 'm' ? 'man' : r.sex}; born ${r.born >= 0 ? date(r.born) : `before the first fire (${Math.floor(-r.born / (365 * DAY))} years old when it was lit)`}${r.epithet ? `; byname "${r.epithet}"` : ''}${r.named ? `; named after: ${JSON.stringify(r.named)}` : ''}`);
  if (r.dead) say(r.left ? `    walked out ${date(r.died)}, aged ${Math.floor(r.age)}; village then ${V(r.village)}` : `    DEAD: died ${date(r.died)} "${r.cause}", aged ${Math.floor(r.age)}; village at death ${V(r.village)}; role at death ${r.role || 'not kept'}`);
  else say(`    alive, aged ${Math.floor(r.age)}; lives in ${V(r.village)}; role ${r.role || '?'}; joined that village ${r.joined != null ? date(r.joined) : '(no joining on record)'}${r.sick ? `; ill now (line ${r.sick.ev})` : ''}`);
  const g = S.graves.find((x) => x.who === id);
  if (r.dead && !r.left) say(g ? `    grave: yes, at ${g.x.toFixed(1)}, ${g.z.toFixed(1)} in the ground of ${V(g.v)}` : '    grave: none on record');
  say(`    mother: ${who(r.mother)}; father: ${who(r.father)}`);
  say(`    spouse on the record${r.dead ? ' at death' : ' now'}: ${r.spouse ? who(r.spouse) : 'none'}${!r.dead && r.guardian ? `; in the care of ${who(r.guardian)}` : ''}`);
  const late = [...folk.values()].filter((q) => q.dead && q.spouse === id);
  if (late.length) say(`    the dead whose spouse at death this was: ${late.map((q) => who(q.id)).join(', ')}`);
  const kids = [...folk.values()].filter((c) => c.mother === id || c.father === id).sort((a, b) => a.born - b.born);
  say(`    children by the children's own records (mother or father is this person): ${kids.length}${kids.length ? ': ' + kids.map((c) => `${c.name} ${c.family} (${c.id}, born ${date(c.born)}${c.dead ? `, died ${date(c.died)}` : `, in ${V(c.village)}`}; other parent ${first(c.mother === id ? c.father : c.mother)})`).join('; ') : ''}`);
  say(`    children in this person's own list: ${(r.kids || []).length}${(r.kids || []).length ? ': ' + r.kids.map(first).join(', ') : ''}`);
  const sibs = [...folk.values()].filter((q) => q.id !== id && ((r.mother && q.mother === r.mother) || (r.father && q.father === r.father)));
  say(`    brothers and sisters (share a mother or a father on record): ${sibs.length}${sibs.length ? ': ' + sibs.map((q) => `${q.name} ${q.family}${q.mother === r.mother && q.father === r.father ? '' : ' (half)'}${q.dead ? ` (died ${date(q.died)})` : ''}`).join(', ') : ''}`);
  const gp = [r.mother, r.father].flatMap((p) => (folk.has(p) ? [[p, folk.get(p).mother], [p, folk.get(p).father]] : [])).filter(([, x]) => folk.has(x));
  say(`    grandparents on record: ${gp.length ? gp.map(([p, x]) => `${who(x)} through ${first(p)}`).join(', ') : 'none'}`);
  const heads = S.villages.filter((v) => v.head === id); if (heads.length) say(`    looked to today by: ${heads.map((v) => v.name).join(', ')}`);
  const hero = S.tales.filter((t) => t.truth && t.truth.hero === id); if (hero.length) say(`    tales with this person as the one who did the deed: ${hero.map((t) => `"${sim.title(t)}"`).join(', ')}`);
  say(`  lines that name this person: ${mine.length}`);
  for (const [k, n] of tally(mine.map((e) => e.type))) {
    const L = mine.filter((e) => e.type === k), lead = L.filter((e) => e.who[0] === id).length, others = tally(L.flatMap((e) => e.who.filter((x) => x !== id)).map(first)), vs = tally(L.map((e) => V(e.v)));
    say(`    ${k}: ${n} line${n === 1 ? '' : 's'} (named first in ${lead}, later in ${n - lead}); first ${date(L[0].t)}, last ${date(L[n - 1].t)}; in ${vs.map(([v, c]) => `${v} ${c}`).join(', ')}`);
    if (others.length) say(`        others named, with the number of these lines each is in (${others.length} people): ${others.slice(0, 8).map(([p, c]) => `${p} ${c}`).join(', ')}${others.length > 8 ? ', ...' : ''}`);
    if (k === 'rumour') say(`        of these, marked false in the record: ${L.filter((e) => e.d && e.d.false).length}`);
    if (k === 'dispute') say(`        of these, ending "let it stand corrected": ${L.filter((e) => / let it stand corrected\.$/.test(e.text)).length}`);
    if (k === 'tale') say(`        of these, told at the fire where nobody had heard it: ${L.filter((e) => e.who.length === 1).length}; reached another village through two people: ${L.filter((e) => e.who.length === 2).length}`);
    if (L.some((e) => tale.has(e.id))) say(`        of these, lines that became a tale: ${L.filter((e) => tale.has(e.id)).length}`);
  }
  say(`  the lines, oldest first (a kind with more than ${FULL} lines here gives its first and last only):`);
  const many = new Map(tally(mine.map((e) => e.type)).filter(([, n]) => n > FULL));
  for (const e of mine) { const L = many.has(e.type) ? mine.filter((x) => x.type === e.type) : null; if (L && e !== L[0] && e !== L[L.length - 1] && !tale.has(e.id)) continue; say(line(e) + (L ? `\n        (${e === L[0] ? 'the first' : e === L[L.length - 1] ? 'the last' : 'one'} of ${L.length} ${e.type} lines)` : '')); }
  const ill = mine.filter((e) => (e.type === 'ill' || e.type === 'sick') && e.d);
  if (ill.length) {
    say('  sickness, by the outbreak records:');
    for (const e of ill) {
      const ob = S.outbreaks.find((o) => o.id === e.d.ob), row = ob && ob.cases ? ob.cases.find((c) => c[0] === id && c[8] === e.id) : null;
      say(`    line [${e.id}] ${date(e.t)}: sickness "${e.d.k}"; ${e.who[0] === id ? 'this person fell ill' : `names this person later (${first(e.who[0])} fell ill)`}; ${ob ? `outbreak ${ob.id}: first case ${first(ob.first)}, ${ob.n} cases, ${ob.t1 ? `ended ${date(ob.t1)}` : 'not ended'}${ob.say ? `; what the village says: "${ob.say.text}" (${ob.say.right ? 'which is so' : 'which is not so'})` : ''}; this case in its list: ${row ? ['still ill', 'recovered', 'died of it', 'died otherwise'][row[5]] : ob.cases ? 'not listed' : 'the list is no longer kept'}` : 'no outbreak on record'}`);
    }
  }
}

// ---- villages ----------------------------------------------------------------------------------------------------------------
for (const id of nums(arg.villages, [1831, 2491, 4435])) {
  const v = S.villages.find((x) => x.id === id); if (!v) { say(`\n== VILLAGE ${id}: none on record ==`); continue; }
  const mine = E.filter((e) => e.v === id), col = 2 + S.villages.indexOf(v), rows = S.hist.filter((h) => h[col] != null).map((h) => [h[0], h[col]]);
  say(`\n${'='.repeat(110)}\n== VILLAGE: ${v.name} (id ${id}) ==`);
  say(`  the record of the village: founded ${date(v.founded)}; ${v.parent ? `out of ${V(v.parent)}` : 'the first village'}; looks to ${who(v.head)} today; ${v.pop} people today; fire at ${v.x.toFixed(1)}, ${v.z.toFixed(1)}`);
  const f = E.find((e) => e.type === 'founding' && e.v === id), ex = f && v.parent ? E.find((e) => e.type === 'exodus' && e.v === v.parent && Math.abs(e.t - f.t) < 3 * DAY) : null;
  say('  the founding line:'); say(f ? line(f) : '    none');
  if (ex) { say('  the leaving line (from its parent):'); say(line(ex)); }
  say('  lines saying whom it looks to (kinds founding and head), oldest first:');
  for (const e of mine.filter((x) => x.type === 'founding' || x.type === 'head')) say(`    [${e.id}] ${date(e.t)}: ${who(e.who[0])}`);
  say(`  villages founded out of it: ${S.villages.filter((u) => u.parent === id).map((u) => `${u.name} (${date(u.founded)})`).join(', ') || 'none'}`);
  say(`  lines of this village: ${mine.length}`);
  say(`    by kind: ${tally(mine.map((e) => e.type)).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  say('  by year (lines of the village; births, deaths, strangers taken in and weddings are counts of lines of those kinds; head counts are the world\'s own: it counts once a day, keeps the newest 750 and thins the older ones, so an early year keeps a handful):');
  for (let y = 1; y <= year(S.t); y++) {
    const L = mine.filter((e) => year(e.t) === y), hc = rows.filter((h) => Math.floor(h[0] / 365) + 1 === y), n = (k) => L.filter((e) => e.type === k).length;
    if (!L.length && !hc.length) continue;
    say(`    Year ${y}: ${L.length} lines; births ${n('birth')}, deaths ${n('death')}, strangers taken in ${n('stranger')}, weddings ${n('wedding')}; head counts: ${hc.length ? `${hc.length} kept, first ${hc[0][1]} (${date(hc[0][0] * DAY)}), last ${hc[hc.length - 1][1]} (${date(hc[hc.length - 1][0] * DAY)}), lowest ${Math.min(...hc.map((h) => h[1]))}, highest ${Math.max(...hc.map((h) => h[1]))}` : 'none kept'}`);
  }
  const dead = Object.values(S.dead).filter((d) => d.village === id).sort((a, b) => a.died - b.died);
  say(`  the dead whose village this was: ${dead.filter((d) => !d.left).length}`);
  for (const d of dead.filter((x) => !x.left)) { const g = S.graves.find((x) => x.who === d.id), b = E.find((e) => e.type === 'burial' && e.who[1] === d.id); say(`    ${d.name} ${d.family} (${d.id}): died ${date(d.died)} "${d.cause}", aged ${Math.floor(d.age)}; ${g ? `grave in ${V(g.v)}` : 'no grave on record'}${b ? `; laid in the ground by ${first(b.who[0])}` : ''}`); }
  if (dead.some((d) => d.left)) say(`  walked out: ${dead.filter((d) => d.left).map((d) => `${d.name} ${d.family} (${date(d.died)})`).join(', ')}`);
  say(`  graves in its ground: ${S.graves.filter((x) => x.v === id).length}`);
  say('  its weightiest lines (weight 4 and 5), oldest first:');
  for (const e of mine.filter((x) => x.w >= 4)) say(`    [${e.id}] ${date(e.t)} · ${e.type} · weight ${e.w}: "${e.text}"`);
}

// ---- a family name -----------------------------------------------------------------------------------------------------------
{
  const fam = arg.family || 'Fernmere', L = [...folk.values()].filter((r) => r.family === fam).sort((a, b) => a.born - b.born || a.id - b.id);
  say(`\n${'='.repeat(110)}\n== FAMILY NAME: ${fam} ==`);
  say(`  everyone on record with the name: ${L.length} (${L.filter((r) => !r.dead).length} living, ${L.filter((r) => r.dead && !r.left).length} dead)`);
  for (const r of L) {
    const m = folk.get(r.mother), fa = folk.get(r.father), weds = E.filter((e) => e.type === 'wedding' && e.who.includes(r.id)), came = E.find((e) => e.type === 'stranger' && e.who.includes(r.id));
    say(`    ${r.name} ${r.family} (${r.id}): ${r.sex === 'f' ? 'woman' : 'man'}; born ${r.born >= 0 ? date(r.born) : 'before the first fire'}; ${r.dead ? `died ${date(r.died)} "${r.cause}", aged ${Math.floor(r.age)}` : `alive, aged ${Math.floor(r.age)}, in ${V(r.village)}`}`);
    say(`        mother ${m ? `${m.name} ${m.family}` : 'not on record'}; father ${fa ? `${fa.name} ${fa.family}` : 'not on record'}; spouse on record ${r.spouse ? who(r.spouse) : 'none'}`);
    say(`        how the name is theirs: ${m || fa ? `born to it (${[m && m.family === fam ? 'the mother has it' : '', fa && fa.family === fam ? 'the father has it' : '', fa && fa.epithet === fam ? "it is the father's byname" : '', m && m.epithet === fam ? "it is the mother's byname" : ''].filter(Boolean).join(', ') || 'neither parent has it'})` : came ? `came with it, a stranger (line ${came.id}, ${date(came.t)})` : 'came with it, of the first party (no line of arrival; born before the first fire)'}`);
    for (const w of weds) say(`        wedding line [${w.id}] ${date(w.t)}: "${w.text}"`);
  }
}

// ---- places ------------------------------------------------------------------------------------------------------------------
say(`\n${'='.repeat(110)}\n== PLACES ==`);
say(`  the land is ${S.N} by ${S.N}; a line's spot is its x and z, where it has one`);
say(`  named places: ${S.places.length}`);
for (const p of S.places) say(`    ${p.name} (${p.id}): at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}, radius ${p.r}; named ${date(p.t)}`);
say('  lines of weight 2 or more, by year: with a spot / without one');
for (let y = 1; y <= year(S.t); y++) { const L = E.filter((e) => e.w >= 2 && year(e.t) === y); say(`    Year ${y}: ${L.filter((e) => e.x != null).length} / ${L.filter((e) => e.x == null).length}`); }
const off = E.filter((e) => e.x != null && !(e.x >= 0 && e.x <= S.N && e.z >= 0 && e.z <= S.N)).length;
say(`  lines with a spot off the land: ${off}`);

const text = out.join('\n') + '\n';
if (arg.out) { fs.mkdirSync(path.dirname(path.resolve(arg.out)), { recursive: true }); fs.writeFileSync(arg.out, text); console.log(`wrote ${arg.out} (${out.length} lines, ${(text.length / 1024).toFixed(0)} KB)`); } else process.stdout.write(text);
