// Emberwick Saga, the teller (beside the simulation since build 37; page/books.js and page/cards.js show it): lives and places (build 31). Four cards that answer who somebody was, from what the record
// holds (demo/saga/story.js: sim.story.life, family, familyName), each opened from a card and so on the stack: Back
// returns to where it was opened from, and it has an address like any card.
//   a life          (#card-life<id>) opened from a person's card, the living and the dead alike, by 'Her life' or 'His
//                   life' under the name: first
//                   what mattered, oldest first, a sentence each with its day and its village; then the everyday as
//                   counted rows ("Fought 20 times with 8 people ..."), each one tap from the lines it counts ('Show all
//                   20 lines'). 'Why?' gives the cause on record in the record's words, with how long before it was; a
//                   sickness's true cause is marked as what the village does not know, and what they say of it stands
//                   apart. 'Go there' takes the picture to the place. The person's own card stays the quick look.
//   a family        (#card-kin<id>) 'Her family' or 'His family': three generations each way as rows, the oldest at the top and each
//                   generation set in a step further (a drawn tree of boxes does not fit a phone: two names fill its
//                   width). Everybody is a row to pick; the dead are greyed and say when they died; a parent the record
//                   does not have is said in words, not left as an empty place.
//   a family's name (#card-name<id>, the name that person bears) everybody who bore it, in order of birth, and how each
//                   came by it; where the living are.
//   a grave         (#card-g<id>, a tap on a grave in the picture) who lies there, their age, when and of what, who laid
//                   them in the ground, the cause on record, their kin, and their life one tap away.
// One form of date for one list: on a life the day itself, whole ("Year 4, Autumn 26"), since a life runs over years.
// A reader: it asks sim.story only while one of these cards is open, keeps none of the world's state and writes nothing.
import { UI, sim, village, keepView } from './base.js?b=64';
import { esc, cap, many, faceSvg, glyphSvg, SICK } from './cards.js?b=64';
import { timeHtml, headHtml, told, written, rowWhy, LINES } from './book_chronicle.js?b=64';

const recOf = (id) => UI.resolve(`p${id}`)?.rec || null;
const fullName = (p) => `${p.name}${p.family ? ` ${p.family}` : ''}`;
const owns = (name) => `${name}'s`;
const listOf = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const HER = (sex) => (sex === 'f' ? 'her' : sex === 'm' ? 'him' : 'them');
const HERS = (sex) => (sex === 'f' ? 'her' : sex === 'm' ? 'his' : 'their');
// one of a thing is 'a' of it, beside the counts in figures ("a wife and 3 children", never "a wife and 1 child")
const some = (n, one, more = one + 's') => (n === 1 ? `${/^[aeiou]/.test(one) ? 'an' : 'a'} ${one}` : `${n} ${more}`);
const aged = (age) => (age < 1 ? 'not yet a year old' : `aged ${Math.floor(age)}`);
const yearsOld = (age) => (age < 1 ? 'not yet a year old' : `${Math.floor(age)} year${Math.floor(age) === 1 ? '' : 's'} old`);
const chipLink = (ref, text) => `<a class="ln" href="#card-${esc(ref)}" data-ref="${esc(ref)}">${esc(text)}</a>`;

// --- dates: the day itself, whole; a cause by how long before its effect it was --------------------------------------------
function dayOf(t0, t1 = t0) {
  const a = sim.story.ago(t0).full, b = sim.story.ago(t1).full; if (a === b) return { rel: a, full: a };
  const ya = a.split(', ')[0], yb = b.split(', ')[0];
  return { rel: ya === yb ? `${a} to ${b.slice(yb.length + 2)}` : `${a} to ${b}`, full: `${a} to ${b}` };
}
function before(t, eff) {
  const d = sim.calendar(eff).day - sim.calendar(t).day, full = sim.story.ago(t).full;
  return { rel: d === 0 ? 'the same day' : d === 1 ? 'the day before' : d > 1 && d <= 99 ? `${d} days before` : full, full };
}
// The cause on record, in the record's words (a link to the line that says them, where there is one). A sickness's true
// cause is what the page knows and the village does not: it is marked so, and what the village says stands apart from it,
// with whether they are right.
function whyHtml(w, eff) {
  const line = w.id != null ? UI.resolve(`e${w.id}`)?.rec : null, hidden = w.said !== undefined || (SICK.has(w.kind) && (!line || line.text !== w.text)), vv = village(line?.v ?? w.v);
  let out = `<li class="ev cause${hidden ? ' sick' : ''}" style="--d:1">${timeHtml(before(w.t, eff))}<span>${line ? chipLink(`e${w.id}`, w.text) : esc(w.text)}</span>${hidden ? `<small>(${vv ? `${esc(vv.name)} does` : 'They do'} not know this.)</small>` : ''}</li>`;
  if (w.said) out += `<li class="ev say" style="--d:1"><span>${esc(w.said)}</span>${w.says === 'none' ? '' : `<small>${w.right ? 'They are right.' : 'They are wrong.'}</small>`}</li>`;
  return `<ol class="chron">${out}</ol>`;
}

// --- a life ------------------------------------------------------------------------------------------------------------------
// what the viewer has opened on a life (its whys, its unfolded rows), kept for the eight lives looked at most lately
const views = new Map();
function viewOf(id) {
  let v = views.get(id); if (v) return v;
  if (views.size >= 8) views.delete(views.keys().next().value);
  views.set(id, v = { open: new Set(), unfold: new Map() }); return v;
}
const toggle = (set, k) => { if (set.has(k)) set.delete(k); else set.add(k); };
const foldBtn = (n, shown, attr) => `<button type="button" class="fold" data-act="fold" ${attr} aria-expanded="${shown > 0}">${shown ? 'Fold away' : n === 2 ? 'Show both lines' : `Show all ${n} lines`}</button>`;
// One thing that mattered: its day and its village, its sentence across the row, then its buttons. It stands for n lines
// of the record: one, and the row opens that line's card; several, and 'Show all N lines' unfolds them as they were
// written; none (it is read off the record: who came with the first party), and the row opens the line that bears it out.
function milestoneRow(m, i, vw) {
  const k = `m:${m.key}`, wopen = !!m.why && vw.open.has(k), shown = m.n > 1 ? vw.unfold.get(k) || 0 : 0, lead = m.n ? (m.lead ?? m.ids[m.ids.length - 1]) : (m.also || [])[0], v = m.v != null ? village(m.v) : null, btn = [];
  if (m.n > 1) btn.push(foldBtn(m.n, shown, `data-m="${i}"`));
  if (m.why) btn.push(`<button type="button" class="why2" data-why="m${i}" aria-expanded="${wopen}">Why?</button>`);
  if (m.at) btn.push(`<button type="button" class="there" data-go="${m.at.x},${m.at.z}">Go there</button>`);
  const tap = m.n > 1 ? 'data-act="fold"' : lead != null && UI.linkable(`e${lead}`) ? `data-ref="e${lead}"` : '';
  let out = `<li class="ev w3 cl st" data-m="${i}" data-n="${m.n}" ${tap}>${headHtml(dayOf(m.t, m.t1), v ? { v: v.id, text: v.name } : null, null)}<span class="cl-t">${told(m.text, m.refs, m.t, null, null)}</span>`
    + `${m.tale && UI.linkable(`t${m.tale.id}`) ? `<span class="became"><i class="flame" aria-hidden="true"></i>became ${chipLink(`t${m.tale.id}`, m.tale.title)}</span>` : ''}${btn.length ? `<div class="cl-b">${btn.join('')}</div>` : ''}</li>`;
  if (wopen) out += `<li class="cl-why">${whyHtml(m.why, m.t)}</li>`;
  if (shown) out += `<li class="cl-lines">${written(sim.story.lines(m), shown, null, { view: vw, more: `data-m="${i}"` })}</li>`;
  return out;
}
// One counted row of the everyday: from its first day to its last, its sentence with its count, and one tap to the lines
// it counts (a row of one line opens that line's card).
function routineRow(r, i, vw) {
  const k = `r:${r.key}`, shown = r.n > 1 ? vw.unfold.get(k) || 0 : 0;
  const tap = r.n > 1 ? 'data-act="fold"' : UI.linkable(`e${r.ids[0]}`) ? `data-ref="e${r.ids[0]}"` : '';
  let out = `<li class="ev w2 cl st" data-r="${i}" data-n="${r.n}" ${tap}>${headHtml(dayOf(r.t0, r.t1), null, null)}<span class="cl-t">${told(r.text, r.refs, r.t1, null, null)}</span>${r.n > 1 ? `<div class="cl-b">${foldBtn(r.n, shown, `data-r="${i}"`)}</div>` : ''}</li>`;
  if (shown) out += `<li class="cl-lines">${written(sim.story.lines(r), shown, null, { view: vw, more: `data-r="${i}"` })}</li>`;
  return out;
}
// a tap on a life's own controls: a row's 'Why?' ('m' and its number), a line's own (its id), a row folded or unfolded
function lifeAct(c, name, el) {
  const L = sim.story.life(c.rec.id), vw = viewOf(c.rec.id); if (!L) return false;
  if (name === 'why') { const x = String(el.dataset.why); if (x[0] !== 'm') return rowWhy(vw, x); const m = L.milestones[+x.slice(1)]; if (!m) return false; toggle(vw.open, `m:${m.key}`); return true; }
  const row = el.closest('[data-m],[data-r]'); if (!row) return false;
  const x = row.dataset.m != null ? L.milestones[+row.dataset.m] : L.routine[+row.dataset.r]; if (!x) return false;
  const k = `${row.dataset.m != null ? 'm' : 'r'}:${x.key}`;
  if (name === 'fold') { if (vw.unfold.has(k)) vw.unfold.delete(k); else vw.unfold.set(k, LINES); return true; }
  if (name === 'lines') { vw.unfold.set(k, (vw.unfold.get(k) || 0) + LINES); return true; }
  return false;
}
function lifeSub(L) {
  const v = village(L.village), born = L.bornDate ? `born ${L.bornDate}` : 'born before the first fire';
  if (L.left) return [`Left the valley ${L.diedDate} · ${born}`];
  if (L.dead) return [`Died ${L.diedDate}, ${aged(L.age)} · ${born}`];
  return [cap(yearsOld(L.age)), v ? [' · of ', UI.L(`v${v.id}`, v.name)] : '', ` · ${born}`];
}
// how much the page holds, said once before it: the lines that name them. What follows is not announced here: each
// heading below says what it holds ("What mattered: 4 things, the oldest first").
function lifeHolds(L) {
  const since = L.since ? ` from Year ${L.since} on; the years before are closed, and what mattered in them is kept below in words` : '';      // (build 47)
  return L.lines ? `The Chronicle holds ${many(L.lines, 'line')} that name${L.lines === 1 ? 's' : ''} ${L.name}${since}.` : `No line of the Chronicle names ${L.name}${since}.`;
}
function registerLife() {
  const lifeOf = (c) => sim.story.life(c.rec.id);
  UI.card('life', {
    head: (c) => { const L = lifeOf(c), p = c.rec; return L ? { name: `${L.name} ${L.family}`.trim(), epithet: L.epithet || '', sub: lifeSub(L), pic: L.dead || L.left ? glyphSvg('dead') : faceSvg(p) } : { name: fullName(p), pic: glyphSvg('dead') }; },
    now: (c) => { const L = lifeOf(c); return L ? lifeHolds(L) : `Nothing of ${owns(c.rec.name)} life is on record.`; },
    links: (c) => { const L = lifeOf(c), id = c.rec.id; return [`kin${id}`, L && L.death && L.death.grave ? `g${L.death.grave.id}` : null].filter(Boolean); },
    open: ['mattered', 'everyday'],
  });
  const stamp = (c) => sim.story.stamp();
  UI.section('life', 'mattered', 10, {
    label: 'What mattered', when: (c) => !!lifeOf(c), stamp, act: lifeAct,
    sum: (c) => `${many(lifeOf(c).milestones.length, 'thing')}, the oldest first`,
    body: (c) => { const L = lifeOf(c), vw = viewOf(L.id); return `<ol class="chron">${L.milestones.map((m, i) => milestoneRow(m, i, vw)).join('')}</ol>`; },
  });
  UI.section('life', 'everyday', 20, {
    label: 'Day to day', when: (c) => { const L = lifeOf(c); return !!L && L.routine.length > 0; }, stamp, act: lifeAct,
    sum: (c) => { const R = lifeOf(c).routine, n = R.reduce((k, r) => k + r.n, 0); return `the everyday, added up: ${many(n, 'line')} in ${many(R.length, 'row')}`; },
    body: (c) => { const L = lifeOf(c), vw = viewOf(L.id); return `<ol class="chron">${L.routine.map((r, i) => routineRow(r, i, vw)).join('')}</ol>`; },
  });
  UI.section('life', 'tales', 30, {
    label: (c) => `Told of ${HER(c.rec.sex)}`, row: true, when: (c) => { const L = lifeOf(c); return !!L && L.tales.some((t) => UI.linkable(`t${t.id}`)); },
    sum: (c) => { const T = lifeOf(c).tales.filter((t) => UI.linkable(`t${t.id}`)), her = HER(c.rec.sex); return [T.length === 1 ? `There is a tale of ${her}: ` : `There are tales of ${her}: `, ...T.flatMap((t, i) => [i ? ', ' : '', UI.L(`t${t.id}`, t.title), t.lost ? ' (lost)' : '']), '.']; },
  });
}

// --- a family: three generations each way, as rows ----------------------------------------------------------------------------
const fateOf = (n) => (n.dead ? `died in Year ${n.year}, ${aged(n.age)}` : n.left ? `left the valley in Year ${n.year}` : `${yearsOld(n.age)} · ${n.place}`);
// one person of a family: a row to pick (their face, greyed for the dead; their name; who they are to the person and what
// became of them). g: how far in the row is set, a step for each generation down.
function kinRow(n, o = {}) {
  const rec = recOf(n.id), rel = o.rel ?? n.rel;
  return `<li class="who${n.dead ? ' dead' : ''}${n.left ? ' left' : ''}${o.self ? ' self' : ''}"${rec ? ` data-ref="p${n.id}"` : ''} style="--g:${o.g || 0}"><span class="fc">${rec ? faceSvg(rec) : glyphSvg('dead')}</span><span class="nm"><b>${esc(fullName(n))}</b><small>${esc([rel, fateOf(n)].filter(Boolean).join(' · '))}</small></span></li>`;
}
const rowsOf = (rows) => `<ul class="rows kin">${rows.join('')}</ul>`;
// what a family holds, group by group (each count is the rows of that group)
function kinCounts(F) {
  const gc = F.children.reduce((k, c) => k + c.children.length, 0), par = (F.mother ? 1 : 0) + (F.father ? 1 : 0), sp = F.spouses;
  return [
    F.grandparents.length ? some(F.grandparents.length, 'grandparent') : '', par ? some(par, 'parent') : '',
    sp.length ? (sp.length === 1 ? `a ${sp[0].rel}` : some(sp.length, 'spouse')) : '', F.siblings.length === 1 && /sister|brother/.test(F.siblings[0].rel) ? `a ${F.siblings[0].rel}` : F.siblings.length ? some(F.siblings.length, 'brother or sister', 'brothers and sisters') : '',
    F.children.length ? some(F.children.length, 'child', 'children') : '', gc ? some(gc, 'grandchild', 'grandchildren') : '', F.guardian ? 'a guardian' : '', F.wards.length ? some(F.wards.length, 'ward') : '',
  ].filter(Boolean);
}
const gensOf = (F) => [F.grandparents.length > 0, !!(F.mother || F.father), true, F.children.length > 0, F.children.some((c) => c.children.length > 0)].filter(Boolean).length;
function treeHtml(F) {
  const me = F.person, out = [], h4 = (t) => `<h4 class="hh">${esc(t)}</h4>`, partners = new Set(F.children.map((c) => c.other).filter(Boolean));
  if (F.grandparents.length) out.push(h4('Grandparents') + rowsOf(F.grandparents.map((n) => kinRow(n, { g: 0, rel: `${n.rel}, on the ${n.through}'s side` }))));
  const par = [F.mother, F.father].filter(Boolean), missing = !F.mother && !F.father ? 'Not on record.' : !F.mother ? 'The mother is not on record.' : !F.father ? 'The father is not on record.' : '';
  out.push(h4('Parents') + (par.length ? rowsOf(par.map((n) => kinRow(n, { g: 1 }))) : '') + (missing ? `<p class="muted kin-none" style="--g:1">${missing}</p>` : ''));
  out.push(h4(me.name) + rowsOf([kinRow(me, { g: 2, self: true, rel: '' }), ...F.spouses.map((n) => kinRow(n, { g: 2, rel: `${n.rel}${!n.now && !n.dead && !n.left ? ' no longer' : ''}` }))]));
  if (F.siblings.length) out.push(h4('Brothers and sisters') + rowsOf(F.siblings.map((n) => kinRow(n, { g: 2 }))));
  if (F.children.length) {
    const withOf = (c) => { const o = partners.size > 1 && c.other ? recOf(c.other) : null; return o ? `${c.rel}, with ${o.name}` : c.rel; };
    out.push(h4(F.children.some((c) => c.children.length) ? 'Children, and their children' : 'Children') + rowsOf(F.children.flatMap((c) => [kinRow(c, { g: 3, rel: withOf(c) }), ...c.children.map((g) => kinRow(g, { g: 4 }))])));
  }
  if (F.guardian) out.push(h4('Raised by') + rowsOf([kinRow(F.guardian, { g: 1 })]));
  if (F.wards.length) out.push(h4(`In ${HERS(me.sex)} care`) + rowsOf(F.wards.map((n) => kinRow(n, { g: 3 }))));
  return out.join('');
}
function registerFamily() {
  const famOf = (c) => sim.story.family(c.rec.id);
  UI.card('kin', {
    head: (c) => { const p = c.rec; return { name: `${owns(fullName(p))} family`, sub: p.family ? ['bears ', UI.L(`name${p.id}`, `the name ${p.family}`)] : '', pic: UI.kindOf(`p${p.id}`) === 'dead' ? glyphSvg('dead') : faceSvg(p) }; },
    now: (c) => { const F = famOf(c), p = c.rec; if (!F || !F.people) return `No kin of ${owns(p.name)} are on record.`; const g = gensOf(F); return `On record: ${listOf(kinCounts(F))}. ${g === 1 ? 'One generation' : `${cap(['', 'one', 'two', 'three', 'four', 'five'][g])} generations`}, the oldest at the top.`; },
    links: (c) => [`life${c.rec.id}`, c.rec.family ? `name${c.rec.id}` : null].filter(Boolean),
    open: ['tree'],
  });
  UI.section('kin', 'tree', 10, {
    label: 'The family', when: (c) => { const F = famOf(c); return !!F && F.people > 0; }, stamp: () => sim.story.stamp(),
    sum: () => 'pick a name to read of that person',
    body: (c) => treeHtml(famOf(c)),
  });

  // a family's name: everybody who bore it, in order of birth, and how each came by it
  const nameOf = (c) => sim.story.familyName(c.rec.family);
  UI.card('famname', {
    head: (c) => { const N = nameOf(c), left = N ? N.n - N.living - N.dead : 0; return { name: `The name ${c.rec.family}`, sub: N ? `${many(N.n, 'person', 'people')} on record: ${N.living} living, ${N.dead} dead${left ? `, ${left} left the valley` : ''}` : '', pic: glyphSvg('kin') }; },
    now: (c) => { const N = nameOf(c); if (!N) return 'Nobody of that name is on record.'; return N.villages.length ? ['The living: ', ...N.villages.flatMap((x, i) => [i ? ', ' : '', `${x.n} in `, UI.L(`v${x.v}`, x.name)]), '.'] : 'Nobody living bears it.'; },
    links: (c) => { const N = nameOf(c); return N ? N.villages.map((x) => `v${x.v}`) : []; },
    open: ['people'],
  });
  UI.section('famname', 'people', 10, {
    label: 'Who bore it', when: (c) => !!nameOf(c), stamp: () => sim.story.stamp(),
    sum: () => 'in order of birth, and how each came by the name',
    body: (c) => rowsOf(nameOf(c).people.map((n) => kinRow(n, { rel: n.how }))),
  });
}

// --- a grave ------------------------------------------------------------------------------------------------------------------
function registerGrave() {
  const lifeOf = (c) => sim.story.life(c.rec.who), famOf = (c) => sim.story.family(c.rec.who);
  // the nearest kin, for the grave's own list: parents, those they were wed to, brothers and sisters, children
  const near = (F) => (F ? [F.mother, F.father, ...F.spouses, ...F.siblings, ...F.children].filter(Boolean) : []);
  UI.card('grave', {
    head: (c) => { const v = village(c.rec.v); return { name: cap(UI.nameOf(c.ref) || 'a grave'), sub: v ? ['in ', UI.L(`v${v.id}`, v.name)] : '', pic: glyphSvg('grave') }; },
    voice: (c) => { const L = lifeOf(c), t = L && L.tales.find((x) => !x.lost); return t ? UI.telling(t.id, c.via, L.id) : null; },      // (and whether the name in the telling is still theirs)
    now: (c) => {
      const L = lifeOf(c), D = L && L.death, v = village(c.rec.v);
      if (!L || !D) return `A grave${v ? ` in ${v.name}` : ''}. The record does not say who lies here.`;
      return [UI.L(`p${L.id}`, `${L.name} ${L.family}`.trim()), ` lies here: died ${D.cause}, ${D.date}, ${aged(D.age)}.`];
    },
    links: (c) => { const L = lifeOf(c); return L ? [`life${L.id}`, `kin${L.id}`] : []; },
    open: ['kin'],
  });
  const deathOf = (c) => { const L = lifeOf(c); return L && L.death ? L.death : null; };
  UI.section('grave', 'laid', 10, {
    label: 'Laid in the ground', row: true, when: (c) => !!deathOf(c),
    sum: (c) => { const L = lifeOf(c), D = L.death, by = D.by != null ? recOf(D.by) : null; return by ? [UI.L(`p${by.id}`, by.name), ` laid ${HER(L.sex)} in the ground.`, D.first ? ` The first grave of ${village(D.v)?.name || 'the village'}.` : ''] : ['The record does not say who laid ', HER(L.sex), ' in the ground.', D.first ? ` The first grave of ${village(D.v)?.name || 'the village'}.` : '']; },
  });
  UI.section('grave', 'cause', 20, {
    label: 'Why', when: (c) => { const D = deathOf(c); return !!D && !!D.why; },
    sum: () => 'the cause on record',
    body: (c) => { const D = deathOf(c); return whyHtml(D.why, D.t); },
  });
  UI.section('grave', 'kin', 30, {
    label: (c) => { const L = lifeOf(c); return `${cap(HERS(L ? L.sex : ''))} kin`; }, when: (c) => !!lifeOf(c), stamp: () => sim.story.stamp(),
    sum: (c) => { const k = near(famOf(c)).length; return k ? `${many(k, 'person', 'people')} on record, the nearest` : 'none on record'; },
    body: (c) => { const k = near(famOf(c)); return k.length ? rowsOf(k.map((n) => kinRow(n))) : `<p class="muted">No kin of ${esc(owns(lifeOf(c).name))} are on record.</p>`; },
  });
}

export function install() {
  keepView('lives', () => [...views].map(([id, v]) => [id, { open: [...v.open], unfold: [...v.unfold] }]), (o) => { views.clear(); for (const [id, v] of o) views.set(id, { open: new Set(v.open), unfold: new Map(v.unfold) }); });      // (as lists: words a server could send)
  // a life, a family and a family's name are pages about a person: each resolves as that person does, and asks the
  // record nothing until its card is open
  UI.refKind('life', 'life', { get: recOf, name: (p) => `${owns(p.name)} life`, short: () => [] });
  UI.refKind('kin', 'kin', { get: recOf, name: (p) => `${owns(p.name)} family`, short: () => [] });
  UI.refKind('famname', 'name', { get: (id) => { const p = recOf(id); return p && p.family ? p : null; }, name: (p) => `the name ${p.family}`, short: () => [] });
  registerLife(); registerFamily(); registerGrave();
}
