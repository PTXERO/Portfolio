// UI-0, the shell's pure core (demo/saga/page/shell.js, refs.js, stack.js, links.js, settings.js), checked in node, and
// once in Chromium for what only a browser has (real history and popstate, a real DOM under a MutationObserver).
//   refs      every record of a lived world (year 3 and year 10) has a ref that resolves to it, refs are unique, and
//             after a save and a load (pack and unpack) each ref resolves to the same record, field for field; a family
//             or a prefix registered twice throws (both call forms); a ref that does not resolve is plain text in links
//             and the stack will not open it; reading every ref, every tale's telling and every card model leaves
//             sim.hash() as it was. A world lived on six hours, a list pruned and pushed in place, a record put in
//             another's place, somebody who has left, two customs of a kind begun in one hour: each resolves rightly.
//   links     linkify links only the record's own refs, the first mention, whole words; refs that do not resolve (or
//             may not be linked: a work nobody living knows) are skipped; render draws an <a href="#card-<ref>"> for a
//             live link and words for a dead one.
//   grammar   a section without sum throws (cards and books); a card without head, a duplicate card or an unknown slot
//             throws; an empty voice returns null (and a voice with words but nobody named throws); stripAct('Fish: The
//             pools...') gives 'The pools...', and no line the lived world's people say or think keeps a label in the
//             voice; a card's model comes in the grammar's order; decisions() shows a Why with no card of its own;
//             telling() counts the living carriers of the version told; markers are icons, never words.
//   picking   pick goes by order, then distance, then ref, lists the rest under also (at most three, never 85 or 90),
//             keeps to the touch box (22 px, 28 with 56 px targets, a candidate's own r), and takes <= 0.5 ms for 300
//             people in view (measured: the median of 400 picks, all 300 within the box, and the usual case).
//   stack     three link pushes and two Backs return to the first card and history grew by exactly 3; a fresh root, an
//             Also chip, a second book and a book from a card replace; the menu and a picture full size push and
//             closing them is Back; x is go(-d) to the bare picture; hash routes restore the stack (Forward, a loaded
//             address, a typed one); via is who you came from; the reducer never changes what it is given; it keeps 16.
//   clocks    setText and setAttr do not write unchanged values; UI.every('second') does not fire while a finger is down
//             or the page is hidden (and runs once when that ends); bumps and writes held then are made on release;
//             frame fns run only when something moved (under a dragging finger too, never hidden); nothing is
//             scheduled (no timer, no animation frame), and the shell's imports are static.
//   store     emberwick-ui reads and writes behind try/catch (a throwing localStorage, or one that cannot even be looked
//             at, leaves the defaults), keeps a default unfrozen, reads a bad stored value as the default, and never
//             appears in pack(S) or an export (the save text and sim.hash() are as they were).
//   browser   the same modules in Chromium, statically imported: three link pushes and two real Backs, x in one step,
//             a typed address, setText under a MutationObserver, the voice figure; no timer or animation frame.
// Run: node test/saga/UI-0.cjs              (about 3 s; --no-browser skips the Chromium part)
const path = require('path'), fs = require('fs'), http = require('http'), { pathToFileURL } = require('url'), { performance } = require('perf_hooks');
const H = require('./harness.cjs');
const PAGE = path.join(H.ROOT, 'demo/saga/page');
const FILES = ['shell.js', 'refs.js', 'stack.js', 'links.js', 'settings.js'];
const mod = (f) => import(pathToFileURL(path.join(PAGE, f)).href + '?b=36');

// ---- a small DOM for node: enough for the shell's writes, and a count of every change ------------------------------------
function fakeDoc() {
  const doc = { mutations: 0, hidden: false, listeners: {} };
  const kids = (n) => n.childNodes;
  const detach = (n) => { if (n.parentNode) { const a = kids(n.parentNode), i = a.indexOf(n); if (i >= 0) a.splice(i, 1); n.parentNode = null; } };
  const base = (type) => ({
    nodeType: type, childNodes: [], parentNode: null,
    append(...ns) { for (const n of ns) { if (n.nodeType === 11) { this.append(...n.childNodes.splice(0)); continue; } detach(n); n.parentNode = this; this.childNodes.push(n); doc.mutations++; } },
    replaceChildren(...ns) { for (const c of this.childNodes.splice(0)) c.parentNode = null; doc.mutations++; const m = doc.mutations; this.append(...ns); doc.mutations = m; },
    get textContent() { return this.nodeType === 3 ? this.data : this.childNodes.map((c) => c.textContent).join(''); },
    set textContent(s) { if (this.nodeType === 3) { this.data = String(s); doc.mutations++; return; } for (const c of this.childNodes.splice(0)) c.parentNode = null; if (s !== '') this.childNodes.push(Object.assign(text(String(s)), { parentNode: this })); doc.mutations++; },
  });
  const text = (s) => Object.assign(base(3), { data: s });
  doc.createTextNode = text;
  doc.createDocumentFragment = () => base(11);
  doc.createElement = (tag) => {
    const el = base(1), attrs = new Map();
    return Object.assign(el, {
      tagName: tag.toUpperCase(), attrs,
      setAttribute(k, v) { attrs.set(k, String(v)); doc.mutations++; }, getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      removeAttribute(k) { if (attrs.delete(k)) doc.mutations++; }, hasAttribute: (k) => attrs.has(k),
    });
  };
  doc.addEventListener = (type, fn) => { (doc.listeners[type] ||= []).push(fn); };
  doc.fire = (type) => { for (const f of doc.listeners[type] || []) f(); };
  return doc;
}
const walk = (n, f) => { f(n); for (const c of n.childNodes || []) walk(c, f); };
const find = (n, tag) => { let got = null; walk(n, (c) => { if (!got && c.tagName === tag) got = c; }); return got; };
const deepFreeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k of Object.keys(o)) deepFreeze(o[k]); } return o; };

// ---- what the shell might schedule: counted from the first import to the end of the node part --------------------------
const scheduled = { n: 0, what: [] };
for (const name of ['setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'requestAnimationFrame', 'requestIdleCallback']) {
  const was = globalThis[name];
  globalThis[name] = function (...a) { scheduled.n++; scheduled.what.push(name); return was ? was.apply(this, a) : 0; };
  globalThis[name].__was = was;
}
const unwrap = () => { for (const name of ['setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'requestAnimationFrame', 'requestIdleCallback']) { if (globalThis[name].__was) globalThis[name] = globalThis[name].__was; else delete globalThis[name]; } };

(async () => {
  const T = H.tests('UI-0'), { check } = T, t0 = Date.now();
  const M = await H.sim(), { createSim } = M;
  const [shell, refsM, stackM, linksM, settingsM] = await Promise.all(FILES.map(mod));
  const { createShell, SLOTS, stripAct, whyOf } = shell, { refOf, customKey } = refsM;
  // (a shell bound to a world, with its refs and a tale's telling, is the teller's since build 37: demo/saga/tell/refs.js)
  const { toldShell } = await import(pathToFileURL(path.join(H.ROOT, 'demo/saga/tell/refs.js')).href + '?b=36');
  const numbers = {};

  // ---- refs ----------------------------------------------------------------------------------------------------------
  let lap = Date.now();
  const families = (S) => [
    ['person', S.people.filter((p) => !p.gone)], ['person', Object.values(S.dead)], ['building', S.buildings], ['grave', S.graves], ['tale', S.tales], ['event', S.events],
    ['village', S.villages], ['animal', S.animals.filter((a) => !a.gone)], ['animal', S.items.filter((i) => i.type === 'carcass')], ['lamp', S.lamps],
    ['tree', S.trees], ['tree', S.nodes.filter((n) => n.type === 'bush')], ['place', S.places], ['outbreak', S.outbreaks || []], ['weather', [S.weather]],
    ['ground', [{ x: 0, z: 0 }, { x: 61, z: 59 }, { x: S.N - 1, z: S.N - 1 }]],
  ];
  const customs = (S) => S.villages.flatMap((v) => v.customs.map((c) => [refOf('custom', c, v.id), c]));
  let refsTotal = 0;
  for (const fx of ['saga-b24-y3.json.gz', 'saga-b24-y10.json.gz']) {
    const w = createSim({ state: H.fixture(fx) }), UI = toldShell({ doc: null, win: null }); UI.worldRefs(); UI.bind(w);
    const h0 = w.hash(), all = [];
    for (const [fam, list] of families(w.S)) for (const rec of list) all.push([refOf(fam, rec), rec, fam]);
    for (const [ref, rec] of customs(w.S)) all.push([ref, rec, 'custom']);
    const unique = new Set(all.map((a) => a[0])).size === all.length;
    const bad = all.filter(([ref, rec, fam]) => { const r = UI.resolve(ref); return !r || (fam === 'ground' ? r.rec.x !== rec.x || r.rec.z !== rec.z : r.rec !== rec) || r.family !== fam; });
    check(`refs (${fx}): ${all.length} records of ${new Set(all.map((a) => a[2])).size} families each have one ref that resolves to them`, unique && !bad.length, bad.slice(0, 3).map((b) => b[0]).join(' '));
    const kinds = new Set(all.map(([ref]) => UI.kindOf(ref)));
    check(`refs (${fx}): the card kind comes from the record (a 'b' is a fire, a house, a field or a building; a 'p' living or dead)`, ['fire', 'house', 'field', 'building', 'person', 'dead', 'grave', 'tale', 'event', 'village', 'custom', 'animal', 'lamp', 'tree', 'place', 'weather', 'ground'].every((k) => kinds.has(k)), [...kinds].join(' '));
    // pack and unpack: the save text, read back, holds every record under the same ref
    const back = createSim({ state: w.save() }), UB = toldShell({ doc: null, win: null }); UB.worldRefs(); UB.bind(back);
    const lost = all.filter(([ref, rec, fam]) => { const r = UB.resolve(ref); return !r || (fam === 'ground' ? r.rec.x !== rec.x || r.rec.z !== rec.z : JSON.stringify(r.rec) !== JSON.stringify(rec)) || r.kind !== UI.kindOf(ref); });
    check(`refs (${fx}): after pack and unpack every one of the ${all.length} refs resolves to the same record, field for field, and the same kind`, !lost.length, lost.slice(0, 3).map((b) => b[0]).join(' '));
    // reading leaves no trace: every ref read every way, every tale's telling, and a card model for each
    for (const k of ['person', 'dead', 'fire', 'house', 'field', 'building', 'grave', 'tale', 'event', 'village', 'custom', 'animal', 'lamp', 'tree', 'stump', 'place', 'outbreak', 'weather', 'ground', 'act']) {
      UI.card(k, { head: (c) => ({ name: UI.nameOf(c.ref) || k }), now: (c) => [UI.nameOf(c.ref)], links: (c) => [c.rec.home ? `b${c.rec.home}` : null, c.rec.v ? `v${c.rec.v}` : null].filter(Boolean), voice: (c) => (c.rec.say ? { who: [UI.L(c.ref), ' thinks'], text: c.rec.say } : null), why: (c) => c.rec.why });
      UI.section(k, 'story', 90, { label: 'Their life so far', sum: (c) => [`${w.S.events.filter((e) => e.who && e.who.includes(c.rec.id)).length} on record`] });
    }
    let models = 0, tellings = 0;
    for (const [ref] of all) { UI.nameOf(ref); UI.shortOf(ref); UI.posOf(ref); UI.markOf(ref); UI.linkable(ref); if (UI.model(ref, { via: null })) models++; }
    for (const t of w.S.tales) if (UI.telling(t.id)) tellings++;
    for (const p of w.S.people.slice(0, 20)) for (const t of w.S.tales) UI.telling(t.id, `p${p.id}`);
    check(`refs (${fx}): reading all ${all.length} refs, ${models} card models and ${tellings} tellings leaves the world as it was (sim.hash ${h0})`, w.hash() === h0 && models === all.length, w.hash());
    refsTotal += all.length;
  }
  {
    const R = refsM.createRefs();
    R.refKind('person', 'p', () => null);
    const throws = (f) => { try { f(); return false; } catch { return true; } };
    check('refs: a duplicate prefix throws, a duplicate kind throws (and in ui.md\'s two-argument form)', throws(() => R.refKind('people', 'p', () => null)) && throws(() => R.refKind('person', 'q', () => null)) && throws(() => R.refKind('p', { get: () => null })) && !throws(() => R.refKind('x', { get: () => null })) && throws(() => R.refKind('x', { get: () => null })));
    check('refs: a prefix is lower-case letters before the first digit (\'t12\' and \'tr12\' are two families); garbage parses to nothing', R.parse('p12')?.id === '12' && R.parse('P12') === null && R.parse('p') === null && R.parse('zz12') === null && R.parse(12) === null);
  }
  {
    // a world lived on: what is there resolves to itself, what has gone to nothing (the index follows the lists)
    const live = createSim({ state: H.fixture('saga-b24-y3.json.gz') }), U = toldShell({ doc: null, win: null }); U.worldRefs(); U.bind(live);
    const before = families(live.S).flatMap(([fam, list]) => list.map((rec) => refOf(fam, rec)));
    for (const ref of before) U.resolve(ref);
    const tl = Date.now(); live.stepMs(6 * 3600 * 1000);
    const now = families(live.S).flatMap(([fam, list]) => list.map((rec) => [refOf(fam, rec), rec, fam])), nowRefs = new Set(now.map((a) => a[0]));
    const wrong = now.filter(([ref, rec, fam]) => fam !== 'ground' && U.resolve(ref)?.rec !== rec), stale = before.filter((ref) => !nowRefs.has(ref) && !ref.startsWith('gd') && U.resolve(ref));
    // and a list pruned at the front and pushed at the back in place, to the same length (a throwaway world)
    const ev = live.S.events, gone = ev[0], fake = { id: live.S.next + 99, t: live.S.t, type: 'test', text: 'x', who: [], because: [] };
    U.resolve(`e${ev[5].id}`); ev.splice(0, 1); ev.push(fake);
    const pruned = U.resolve(`e${fake.id}`)?.rec === fake && U.resolve(`e${gone.id}`) === null && U.resolve(`e${ev[5].id}`)?.rec === ev[5];
    // a record put in another's place (the same list, length and last record): the old id is gone, the new one found
    const old3 = ev[3], fake2 = { ...fake, id: live.S.next + 100 }; U.resolve(`e${old3.id}`); ev[3] = fake2;
    const swapped = U.resolve(`e${old3.id}`) === null && U.resolve(`e${fake2.id}`)?.rec === fake2;
    // somebody who has left the valley (gone, not dead) resolves to nothing; two customs of one kind begun in one hour are two refs
    const leaver = live.S.people.find((p) => !p.gone && !live.S.dead[p.id]); leaver.gone = true;
    const left = U.resolve(`p${leaver.id}`) === null;
    // one who has just died (in the dead, not yet swept from the living) no longer tells a tale or is counted
    const told = live.S.tales.map((t) => [t, U.telling(t.id)]).find(([, g]) => g && g.n > 1), [tt, tg] = told;
    const dying = live.S.people.find((p) => !p.gone && p.lore[tt.id] && p.lore[tt.id][0] === tg.ver && `p${p.id}` !== tg.teller);
    live.S.dead[dying.id] = dying; dying.gone = true;
    const after = U.telling(tt.id), deadOut = after && after.n === tg.n - 1 && U.resolve(`p${dying.id}`)?.kind === 'dead';
    const v = live.S.villages[0], c1 = { k: 'saying', m: 'a', since: 500.2, text: 'a' }, c2 = { k: 'saying', m: 'b', since: 500.45, text: 'b' }; v.customs.push(c1, c2);
    const r1 = refOf('custom', c1, v.id), r2 = refOf('custom', c2, v.id), twoCustoms = r1 !== r2 && U.resolve(r1)?.rec === c1 && U.resolve(r2)?.rec === c2;
    const churn = pruned && swapped && left && twoCustoms && deadOut;
    check(`refs: six hours lived on (${T.lap(tl)}), the ${now.length} records there each resolve to themselves and the ${before.filter((r) => !nowRefs.has(r)).length} gone resolve to nothing; a list pruned and pushed in place to the same length, and a record put in another's place, are followed; somebody who has left resolves to nothing, one just dead is dead and tells no tale; two customs of a kind begun in one hour are two refs`, !wrong.length && !stale.length && churn, `${wrong.slice(0, 3).map((a) => a[0])} ${stale.slice(0, 3)} ${pruned} ${swapped} ${left} ${deadOut} ${twoCustoms}`);
  }
  numbers.refs = refsTotal;
  console.log(`  (refs: ${T.lap(lap)})`);

  // ---- links ---------------------------------------------------------------------------------------------------------
  lap = Date.now();
  const w = createSim({ state: H.fixture('saga-b24-y3.json.gz') }), S = w.S, h0 = w.hash();
  const doc = fakeDoc(), UI = toldShell({ doc, win: null }); UI.worldRefs(); UI.bind(w);
  const living = S.people.filter((p) => !p.gone), [pa, pb, pc] = living, dead = Object.values(S.dead)[0], vil = S.villages[0];
  {
    const text = `${pa.name} walked with ${pb.name} to ${vil.name}, and ${pa.name} came back.`;
    const got = UI.linkify(text, [`p${pa.id}`, `v${vil.id}`, 'p99999999']);
    const links = got.filter((p) => typeof p === 'object');
    check('links: linkify links each of the record\'s own refs at its first mention only; a person not among them stays words; a ref that does not resolve is skipped', links.length === 2 && links[0].ref === `p${pa.id}` && links[1].ref === `v${vil.id}` && UI.plain(got) === text, JSON.stringify(got));
    const whole = UI.linkify(`The ${pa.name}s came by, then ${pa.name}.`, [`p${pa.id}`]), at = whole.findIndex((p) => typeof p === 'object');
    check('links: only whole words (a name inside a longer word is not that person)', at >= 0 && whole[at - 1].endsWith('then '), JSON.stringify(whole));
    const frag = UI.txt(['Ask ', UI.L(`p${pa.id}`), ' or ', UI.L('p99999999', 'Nobody'), '.']), a = find(frag, 'A');
    let anchors = 0; walk(frag, (n) => { if (n.tagName === 'A') anchors++; });
    check('links: a live link is <a class="ln" href="#card-<ref>" data-ref>, its words the record\'s name; one that does not resolve is plain words', anchors === 1 && a.getAttribute('href') === `#card-p${pa.id}` && a.getAttribute('data-ref') === `p${pa.id}` && a.textContent === `${pa.name} ${pa.family}` && frag.textContent === `Ask ${pa.name} ${pa.family} or Nobody.`);
    const LR = toldShell({ doc, win: null }); LR.worldRefs(); LR.bind(w);
    LR.refKind('work', 'w', { get: (id) => (id === '1' || id === '2' ? { id: +id, name: id === '1' ? 'the Wolf Stone' : 'the Ember Pot', known: id === '1' } : null), name: (r) => r.name, short: (r) => [r.name], linkable: (r) => r.known });
    const lw = LR.linkify('By the Wolf Stone and the Ember Pot.', ['w1', 'w2']), lf = LR.txt([LR.L('w2'), ' and ', LR.L('w1')]);
    let lwa = 0; walk(lf, (n) => { if (n.tagName === 'A') lwa++; });
    check('links: a record that resolves but may not be linked (a work nobody living knows) is words, in linkify and when drawn', lw.filter((p) => typeof p === 'object').map((p) => p.ref).join(' ') === 'w1' && lwa === 1 && find(lf, 'A').getAttribute('href') === '#card-w1' && lf.textContent === 'the Ember Pot and the Wolf Stone');
    check('links: the stack will not open a ref that does not resolve', UI.open('p99999999') === false && UI.state.stack.length === 0 && UI.history.length === 1);
  }
  console.log(`  (links: ${T.lap(lap)})`);

  // ---- grammar -------------------------------------------------------------------------------------------------------
  lap = Date.now();
  {
    const throws = (f) => { try { f(); return false; } catch { return true; } };
    check('grammar: a section without sum throws (a card section and a book section)', throws(() => UI.section('person', 'tales', 30, { label: 'Tales', body: () => null })) && throws(() => UI.bookSection('lore', 'tales', 10, { label: 'Tales' })) && throws(() => UI.section('person', 'x', 1, null)));
    UI.card('person', { head: (c) => ({ name: UI.nameOf(c.ref), sub: [UI.L(`v${c.rec.village}`)] }), voice: (c) => ({ who: [UI.L(c.ref, c.rec.name), ' thinks'], text: c.rec.say }), now: () => ['Here.'], gauge: () => ({ gauge: 1 }), why: (c) => c.rec.why, links: (c) => [`b${c.rec.home}`, `v${c.rec.village}`, 'p99999999', c.ref], actions: () => [{ label: 'Follow', fn: () => {} }] });
    check('grammar: a duplicate card throws; so does a card without head, and a key that is not a slot', throws(() => UI.card('person', { head: () => ({ name: 'x' }) })) && throws(() => UI.card('x1', { now: () => [] })) && throws(() => UI.card('x2', { head: () => ({ name: 'x' }), layout: () => null })) && throws(() => UI.card('x3', { head: () => ({ name: 'x' }), now: 'Here' })));
    const v0 = UI.voiceNode({ who: 'Maeya thinks', text: '' }), v1 = UI.voiceNode({ who: 'Maeya thinks', text: '   ' }), v2 = UI.voiceNode({ who: 'Maeya thinks', text: 'Fish: ' }), v3 = UI.voiceNode({ who: 'Maeya thinks', text: null }), v4 = UI.voiceNode(null);
    check('grammar: an empty voice returns null (no words, spaces, only an act label, null, no voice)', v0 === null && v1 === null && v2 === null && v3 === null && v4 === null);
    check('grammar: words with nobody named as the speaker throw (a voice always names who)', throws(() => UI.voiceNode({ who: '', text: 'The pools are nearly fished out.' })) && throws(() => UI.voice({ who: [' '], text: 'x' })));
    const fig = UI.voiceNode({ who: [UI.L(`p${pa.id}`, pa.name), ' thinks'], text: 'Fish: The pools are nearly fished out.' });
    check('grammar: a voice is a figure with a figcaption naming the speaker and the words quoted, the act label taken off', fig.tagName === 'FIGURE' && fig.getAttribute('class') === 'voice' && find(fig, 'FIGCAPTION').textContent === `${pa.name} thinks` && find(fig, 'BLOCKQUOTE').textContent === '“The pools are nearly fished out.”' && !!find(find(fig, 'FIGCAPTION'), 'A'));
    check('grammar: stripAct(\'Fish: The pools...\') gives \'The pools...\'', stripAct('Fish: The pools...') === 'The pools...');
    check('grammar: stripAct takes off a several-word label as the sim writes them, and leaves a line with none (a tale told, a line with a colon later)', stripAct('Feed the fire: the fire is burning low.') === 'The fire is burning low.' && stripAct('“They say that Damer led eleven souls.”') === '“They say that Damer led eleven souls.”' && stripAct('Nothing pressing. Sitting down: for a while.') === 'Nothing pressing. Sitting down: for a while.' && stripAct('Fish: x', new Set(['Rest'])) === 'Fish: x' && stripAct('Rest: tired', ['Rest']) === 'Tired' && stripAct('I told them: the wolves are back.') === 'I told them: the wolves are back.');
    // every line a villager says or thinks in the lived world, through the voice: none starts with an act label after,
    // and only those that had one changed
    let lines = 0, changed = 0, leftLabel = 0;
    for (const p of [...S.people, ...Object.values(S.dead)]) for (const line of [p.say, ...(p.mind || []).map((x) => x[1])]) {
      if (typeof line !== 'string' || !line.trim()) continue; lines++;
      const v = UI.voice({ who: p.name, text: line }); if (v.text !== line.trim()) changed++; if (/^[A-Z][a-z]+: /.test(v.text)) leftLabel++;
    }
    check(`grammar: of the ${lines} lines the year-3 world's people say and think, none starts with an act label in the voice; ${changed} had one taken off`, lines > 500 && leftLabel === 0 && changed < lines / 20);
    // a model, in the grammar's order
    UI.section('person', 'tales', 30, { label: 'Tales they carry', sum: (c) => [`carries ${Object.keys(c.rec.lore).length}`], body: () => doc.createElement('ol') });
    UI.section('person', 'family', 45, { label: 'Family', sum: () => ['a family'], when: (c) => !!c.rec.spouse });
    UI.section('*', 'story', 90, { label: 'Their life so far', sum: () => ['1 thing on record'] });
    UI.section('person', 'body', 48, { label: 'Body', sum: () => ['getting by'] });
    const wed = living.find((p) => p.spouse && p.say && p.home), single = living.find((p) => !p.spouse);
    const m = UI.model(`p${wed.id}`, { also: [`p${pb.id}`, `p${pb.id}`, 'p99999999', `p${wed.id}`, `p${pc.id}`] });
    const keys = Object.keys(m).filter((k) => SLOTS.includes(k));
    check('grammar: a card\'s model comes in the one order: head, go, also, voice, now, gauge, why, sections, links, actions', JSON.stringify(keys) === JSON.stringify(SLOTS), keys.join(' '));
    check('grammar: sections by order (the kind\'s own and those for every kind), a section that does not apply hidden; bodies not built until opened', m.sections.map((s) => s.key).join(' ') === 'tales family body story' && UI.model(`p${single.id}`).sections.map((s) => s.key).join(' ') === 'tales body story' && UI.body(`p${wed.id}`, 'tales').tagName === 'OL', m.sections.map((s) => s.key).join(' '));
    const want = [pb, pc].filter((p) => p !== wed).map((p) => `p${p.id}`).join(' ');
    check('grammar: links and Also chips are only refs that resolve, once each (and never the card itself); a thing on the picture gets \'Show on the picture\' first', m.links.join(' ') === `b${wed.home} v${wed.village}` && m.also.join(' ') === want && m.actions[0].label === 'Show on the picture' && m.actions[1].label === 'Follow' && m.actions.length === 2, `${m.links.join(' ')} / ${m.also.join(' ')}`);
    UI.card('village', { head: (c) => ({ name: c.rec.name }) });
    check('grammar: the voice slot holds the record\'s own words (p.say, act label off), and a kind with no voice has none', m.voice && m.voice.text === stripAct(wed.say) && UI.plain(m.voice.who) === `${wed.name} thinks` && UI.model(`v${vil.id}`).voice === null);
    UI.fold('person', 'body', true);
    check('grammar: open folds are remembered per kind (in the viewer\'s store)', UI.model(`p${wed.id}`).sections.find((s) => s.key === 'body').open === true && UI.get('open').person.includes('body'));
    // decisions: a record kind with no card of its own shows its Why
    UI.card('thing', { head: (c) => ({ name: UI.nameOf(c.ref) }) });
    UI.decisions('house', 'why', 'Why it stands here');
    const hut = S.buildings.find((b) => b.kind === 'hut' && b.why), mh = UI.model(`b${hut.id}`), dsec = mh.sections.find((s) => s.key.startsWith('why-'));
    check('grammar: decisions() gives a record holding a Why a section with no card of its own (the generic card), its summary the reason', mh.kind === 'house' && dsec && UI.plain(dsec.sum) === hut.why, dsec && UI.plain(dsec.sum));
    const wr = whyOf(wed.why);
    check('grammar: build 18\'s rows [what, score, because] read as the choice and what else was weighed', wr && UI.plain(wr.lead).startsWith(wed.why[0][0]) && wr.alts.length === wed.why.length - 1 && whyOf([]) === null && whyOf('') === null);
    // telling: the living carriers of the version told, counted
    let fair = 0, checked = 0;
    for (const t of S.tales) {
      const got = UI.telling(t.id), carriers = S.people.filter((p) => !p.gone && !S.dead[p.id] && p.lore[t.id]);
      if (!carriers.length) { if (got === null) fair++; checked++; continue; }
      const same = carriers.filter((p) => p.lore[t.id][0] === got.ver).length, teller = S.people.find((p) => `p${p.id}` === got.teller);
      const most = Math.max(...[...new Set(carriers.map((p) => p.lore[t.id][0]))].map((v) => carriers.filter((p) => p.lore[t.id][0] === v).length));
      if (got.n === same && same === most && teller.lore[t.id][0] === got.ver && got.text === w.taleText(t, got.ver) && UI.plain(got.who).startsWith(`as ${teller.name} tells it`)) fair++;
      checked++;
    }
    const t1 = S.tales.find((t) => { const vs = new Set(S.people.filter((p) => !p.gone && p.lore[t.id]).map((p) => p.lore[t.id][0])); return vs.size > 1; });
    let viaOk = true, viaWhy = '';
    if (t1) { const minor = S.people.find((p) => !p.gone && p.lore[t1.id] && p.lore[t1.id][0] !== UI.telling(t1.id).ver); const g = UI.telling(t1.id, `p${minor.id}`); viaOk = g.teller === `p${minor.id}` && g.ver === minor.lore[t1.id][0] && g.n === S.people.filter((p) => !p.gone && p.lore[t1.id] && p.lore[t1.id][0] === g.ver).length; viaWhy = UI.plain(g.who); }
    const nonCarrier = living.find((p) => !p.lore[S.tales[0].id]);
    check(`grammar: telling() is the tale as most living carriers tell it, counting only those who hold that version (${fair} of ${checked} tales)`, fair === checked && checked > 5);
    check('grammar: with via, the version the person you came from tells (\'as X tells it, and n others\'); one who does not carry it is not the teller', viaOk && (!nonCarrier || UI.telling(S.tales[0].id, `p${nonCarrier.id}`)?.teller !== `p${nonCarrier.id}`), viaWhy || '(no tale told two ways)');
    const memo = UI.memo(['Nobody in the valley knows that.']);
    check('grammar: memo() is a note (role="note") with the dusk book glyph', memo.getAttribute('role') === 'note' && memo.textContent === 'Nobody in the valley knows that.' && memo.childNodes[0].getAttribute('class') === 'pm' && memo.childNodes[0].getAttribute('aria-hidden') === 'true');
    check('grammar: an edge marker is an icon, never words (a glyph of one or two characters, no label)', throws(() => UI.marker('wolves', { glyph: 'wolves, north', find: () => [] })) && throws(() => UI.marker('wolves', { glyph: 'W', label: 'wolves', find: () => [] })) && !throws(() => UI.marker('wolves', { glyph: '🐺', danger: true, find: () => [] })) && throws(() => UI.marker('wolves', { glyph: 'W', find: () => [] })));
    UI.book(20, 'people', 'People', () => null); UI.book(10, 'village', { label: 'Village', help: 'How are we doing?' });
    UI.bookSection('village', 'stores', 10, { label: 'Stores', sum: () => ['food for two days'], also: 'village' });
    UI.clockItem(10, 'speed', 'rate', { label: 'Speed' });
    check('grammar: books in order (both call forms), ids are plain names; a book section mirrored onto the village card; clock items only in the five segments', UI.books().map((b) => b.id).join(' ') === 'village people' && throws(() => UI.book(30, 'lore-x', 'Lore')) && throws(() => UI.book(30, 'people', 'People')) && UI.sectionsOf('village').some((s) => s.key === 'stores') && throws(() => UI.clockItem(20, 'powers', 'rain', { label: 'Rain' })) && throws(() => UI.clockItem(20, 'speed', 'rate', { label: 'Speed' })));
    check('grammar: tools, digest sources and captions register (a duplicate tool throws; a caption is kept, drawn by UI-2)', !throws(() => UI.tool(10, 'rain', { label: 'Rain', place: () => ({}) })) && throws(() => UI.tool(10, 'rain', { label: 'Rain' })) && !throws(() => UI.digestSource(10, () => [])) && UI.caption(['a howl to the north']).parts[0] === 'a howl to the north' && UI.captions().length === 1);
  }
  console.log(`  (grammar: ${T.lap(lap)})`);

  // ---- picking -------------------------------------------------------------------------------------------------------
  lap = Date.now();
  {
    const P = createShell({ doc: null, win: null });
    const pts = { person: [], building: [], village: [], ground: [] };
    const near = (list) => (px, py) => list.map(([ref, x, y, r]) => ({ ref, d: Math.hypot(x - px, y - py), r })).filter((c) => c.d < 60);
    P.picker(45, 'building', near(pts.building)); P.picker(10, 'person', near(pts.person)); P.picker(90, 'ground', near(pts.ground)); P.picker(85, 'village', near(pts.village));
    pts.person.push(['p30', 5, 0], ['p20', 5, 0], ['p10', 8, 0], ['p40', 30, 0], ['p50', 0, 21], ['p60', 0, 40, 44]);
    pts.building.push(['b1', 1, 0]); pts.village.push(['v1', 0, 0]); pts.ground.push(['gd1.1', 0, 0]);
    const r = P.pickAt(0, 0, 1);
    check('picking: the lowest order wins over a nearer thing of a higher order; equal orders go to the nearer, then the lower ref', r.ref === 'p20' && r.order === 10 && r.kind === 'person', JSON.stringify(r));
    check('picking: the rest are listed under also, ranked (at most three, never the village fallback or the ground)', r.also.join(' ') === 'p30 p10 p50' && r.all.join(' ') === 'p20 p30 p10 p50 p60 b1 v1 gd1.1', `${r.also} / ${r.all}`);
    const z3 = P.pickAt(0, 0, 3);
    check('picking: only what is within the touch box (22 px at the scale; a candidate\'s own r): zoomed in 3x, the people 5 px off are 15 px and stay, the one 8 px off is 24 px and goes', !r.all.includes('p40') && r.all.includes('p60') && z3.all.join(' ') === 'p20 p30 b1 v1 gd1.1' && z3.ref === 'p20' && z3.also.join(' ') === 'p30 b1', JSON.stringify(z3));
    const far = P.pickAt(100, 100, 1);
    check('picking: nothing in the box is no pick', far === null);
    P.setting('big', { default: 44, values: [44, 56] }); P.set('big', 56);
    check('picking: with 56 px targets the box is 28 px', P.pickAt(0, 0, 1).all.includes('p40') === false && P.pickAt(-6, 0, 1).all.includes('p40') === false && P.pickAt(3, 0, 1).all.includes('p40') && P.touchR() === 28);
    const ties = createShell({ doc: null, win: null }); ties.picker(10, 'person', () => [{ ref: 'p9', d: 2 }, { ref: 'p10', d: 2 }, { ref: 'p11', d: 1 }]); ties.picker(12, 'gathering', () => [{ ref: 'ga1.1', d: 0 }]);
    check('picking: a tie in order and distance goes to the lower ref', ties.pickAt(0, 0).all.join(' ') === 'p11 p10 p9 ga1.1');
    check('picking: a duplicate picker kind throws; the lists of what is in view come in picker order', (() => { try { ties.picker(20, 'person', () => []); return false; } catch { return true; } })() && (ties.pickerList('gathering', () => ['ga1.1']), ties.pickerList('person', () => ['p9', 'p10']), ties.pickerList().join(' ') === 'p9 p10 ga1.1'));
    // the budget: 300 people in view
    const B = createShell({ doc: null, win: null }), crowd = [], spread = [];
    for (let i = 0; i < 300; i++) { crowd.push([10 + (i % 20) * 0.05, 10 + Math.floor(i / 20) * 0.05]); spread.push([(i * 37) % 400, (i * 91) % 300]); }
    let use = crowd;
    const at = [0, 0];
    B.picker(10, 'person', (px, py) => { const out = []; for (let i = 0; i < use.length; i++) { const d = Math.hypot(use[i][0] - px, use[i][1] - py); if (d < 40) out.push({ ref: `p${1000 + i}`, d }); } return out; });
    B.picker(45, 'building', (px, py) => [{ ref: 'b1', d: Math.hypot(px - 12, py - 12) }]); B.picker(85, 'village', () => [{ ref: 'v1', d: 0 }]);
    const time = (x, y, n = 400) => { for (let i = 0; i < 100; i++) B.pickAt(x, y, 1); const ts = []; for (let i = 0; i < n; i++) { const a = performance.now(); B.pickAt(x, y, 1); ts.push(performance.now() - a); } ts.sort((p, q) => p - q); return { med: ts[n >> 1], p95: ts[Math.floor(n * 0.95)] }; };
    const worst = time(10.5, 10.4); use = spread; const usual = time(200, 150);
    numbers.pickWorst = worst; numbers.pickUsual = usual;
    check(`picking: <= 0.5 ms for 300 people in view: all 300 in the box ${worst.med.toFixed(3)} ms (p95 ${worst.p95.toFixed(3)}), the usual case ${usual.med.toFixed(3)} ms (p95 ${usual.p95.toFixed(3)})`, worst.med <= 0.5 && usual.med <= 0.5 && B.pickAt(10.5, 10.4).also.length === 3);
  }
  console.log(`  (picking: ${T.lap(lap)})`);

  // ---- stack ---------------------------------------------------------------------------------------------------------
  lap = Date.now();
  {
    const hist = stackM.createMemoryHistory('/saga.html'), U = toldShell({ doc: null, win: null, history: hist }); U.worldRefs(); U.bind(w);
    const P1 = `p${pa.id}`, B1 = `b${pa.home}`, G1 = `g${S.graves[0].id}`, P2 = `p${pb.id}`, P3 = `p${pc.id}`;
    U.load('');
    const len0 = hist.length;
    U.open(P1); U.open(B1, { fly: true }); U.open(G1);
    const grew = hist.length - len0, deep = [...U.state.stack], d3 = U.state.d;
    const viaTop = U.via();
    U.back(); U.back();
    check('stack: via is the last person below the top (who you came from)', viaTop === P1 && U.via() === null);
    check('stack: three link pushes and two Backs: back to the first card, history grown by exactly 3', grew === 3 && deep.join(' ') === `${P1} ${B1} ${G1}` && d3 === 3 && U.top() === P1 && U.state.stack.length === 1 && U.state.d === 1 && hist.url === `#card-${P1}`, `${grew} ${deep} ${U.state.stack}`);
    hist.forward(); hist.forward();
    check('stack: Forward brings the snapshots back (the stack restored from history)', U.state.stack.join(' ') === `${P1} ${B1} ${G1}` && U.state.d === 3 && U.state.sheet === 'open' && hist.url === `#card-${G1}`);
    const lenA = hist.length; U.open(P2, { fresh: true });
    check('stack: a fresh card from the picture with a card open replaces (no new entry); the stack is that card alone', hist.length === lenA && U.state.stack.join(' ') === P2 && U.state.d === 3 && U.state.sheet === 'peek');
    U.open(P3, { sibling: true });
    check('stack: an Also chip replaces the top (a sibling, at peek)', hist.length === lenA && U.state.stack.join(' ') === P3);
    U.open(P3); const again = hist.length === lenA && U.state.stack.length === 1;
    check('stack: opening the top card again changes nothing', again);
    U.openBook('lore'); const bookA = hist.length === lenA && U.state.book.id === 'lore' && U.state.stack.length === 0 && hist.url === '#book-lore';
    U.openBook('people', 'dead');
    check('stack: a book from a card replaces; another book replaces (a book is a root); a page is in its address', bookA && hist.length === lenA && hist.url === '#book-people-dead' && U.state.bd === U.state.d);
    U.open(P1); const overBook = hist.length === lenA + 1 && U.state.book.id === 'people';
    U.closeCards();
    check('stack: a card over a book pushes; closing the cards goes back to the book', overBook && U.state.stack.length === 0 && U.state.book.id === 'people' && hist.url === '#book-people-dead');
    U.open(P1); const before = hist.length; U.toggleMenu('worlds');
    const menu = hist.length === before + 1 && hist.url === '#clock' && U.state.menu === 'worlds', iMenu = hist.index;
    U.toggleMenu();
    check('stack: the menu over a card pushes (#clock); closing it is Back, to the card', menu && U.state.menu === false && U.top() === P1 && hist.url === `#card-${P1}` && hist.index === iMenu - 1);
    const i0 = hist.index, l0 = hist.length; U.sheet('full'); const sheetOk = hist.index === i0 && hist.length === l0 && U.state.sheet === 'full' && hist.state.ui.sheet === 'full';
    check('stack: the sheet\'s state is no new entry (replaced)', sheetOk);
    const lb0 = hist.length, i1 = hist.index; U.lightbox(); const lbOk = hist.index === i1 + 1 && hist.url === `#card-${P1}-full` && U.state.full; U.back();
    check('stack: a picture full size is a layer of its own (#card-<ref>-full, pushed); Back closes it to the card', lbOk && !U.state.full && U.top() === P1 && hist.url === `#card-${P1}`, `${lb0} ${hist.url}`);
    const c0 = hist.index, cd0 = U.state.d; U.commit(true); const pushed = hist.index === c0 + 1 && U.state.d === cd0 + 1 && hist.state.ui.d === cd0 + 1; U.back();
    check('stack: commit(true) writes the state as one entry more (d + 1); Back returns', pushed && U.state.d === cd0 && hist.index === c0);
    const d = U.state.d; U.closeAll();
    check(`stack: x is go(-d) (d was ${d}): one step to the bare picture`, d >= 2 && U.state.stack.length === 0 && !U.state.book && !U.state.menu && U.state.d === 0 && hist.index === len0 - 1 && hist.url === '', `${hist.index} ${hist.url}`);
    // addresses: a loaded one opens over the picture, one step up; a typed one opens over what is there
    const h2 = stackM.createMemoryHistory(`#card-${B1}`), U2 = toldShell({ doc: null, win: null, history: h2 }); U2.worldRefs(); U2.bind(w);
    U2.load(`#card-${B1}`);
    const loaded = U2.state.stack.join(' ') === B1 && U2.state.d === 1 && h2.length === 2 && h2.entries[0].state.ui.stack.length === 0;
    h2.type(`#card-${G1}`);
    const typed = U2.state.stack.join(' ') === `${B1} ${G1}` && U2.state.d === 2 && h2.state.ui.stack.length === 2;
    U2.back(); const backTyped = U2.state.stack.join(' ') === B1; U2.back();
    check('stack: hash routes restore the stack: a loaded #card-<ref> opens over the bare picture (Back closes it); a typed one opens over the card there, and Back steps out of it', loaded && typed && backTyped && U2.state.stack.length === 0 && U2.state.d === 0, `${loaded} ${typed} ${backTyped}`);
    const U3 = toldShell({ doc: null, win: null, history: stackM.createMemoryHistory() }); U3.worldRefs(); U3.bind(w);
    U3.load('#book-lore-compare'); const lb = U3.state.book && U3.state.book.id === 'lore' && U3.state.book.page === 'compare';
    const U4 = toldShell({ doc: null, win: null, history: stackM.createMemoryHistory() }); U4.worldRefs(); U4.bind(w); U4.load('#card-p99999999');
    const U5 = toldShell({ doc: null, win: null, history: stackM.createMemoryHistory() }); U5.worldRefs(); U5.bind(w); U5.load('#clock');
    check('stack: #book-<id>-<page> and #clock load; an address that names nothing on record is the bare picture', lb && U4.state.stack.length === 0 && U4.state.d === 0 && U5.state.menu && U5.state.d === 1);
    const { reduce, BARE, parseHash, hashOf, MAX } = stackM;
    check('stack: hash routes are plain names, and each reads back as the state it was made from', parseHash('#card-c1831.saying10723543').card === 'c1831.saying10723543' && parseHash('#card-p12-full').full && parseHash('#book-lore-compare').book.page === 'compare' && parseHash('#clock').menu && parseHash('#card-') === null && hashOf(BARE) === '' && hashOf(reduce(BARE, { type: 'open', ref: 'p1' }).state) === '#card-p1');
    // the reducer never changes what it is given (deep-frozen inputs), and keeps 16
    let s = deepFreeze(JSON.parse(JSON.stringify(BARE))), pure = true;
    try {
      const acts = [{ type: 'open', ref: 'p1' }, { type: 'open', ref: 'b2' }, { type: 'full' }, { type: 'open', ref: 'p3', fresh: true }, { type: 'open', ref: 'p4', sibling: true }, { type: 'menu' }, { type: 'book', id: 'lore' }, { type: 'open', ref: 'g5' }, { type: 'sheet', sheet: 'full' }, { type: 'closeCards' }, { type: 'back' }, { type: 'close' }, { type: 'pop', snap: { stack: ['p1', 'p2'], d: 2 } }, { type: 'pop', snap: null, hash: '#card-p9' }, { type: 'load', hash: '#clock' }];
      for (const a of acts) { const r = reduce(s, a); if (!r || !Array.isArray(r.hist)) pure = false; s = deepFreeze(JSON.parse(JSON.stringify(r.state))); }
    } catch (e) { pure = false; console.log('   ', e.message); }
    let st = BARE; for (let i = 0; i < 20; i++) st = reduce(st, { type: 'open', ref: `p${i + 1}` }).state;
    check('stack: the reducer never changes the state it is given (every action on deep-frozen input) and the stack keeps the last 16', pure && st.stack.length === MAX && MAX === 16 && st.stack[0] === 'p5' && st.d === 20);
    const fr = reduce(BARE, { type: 'open', ref: 'p1' });
    check('stack: the first layer over the bare picture pushes (d = 1), as do the menu and a book there', fr.hist[0].op === 'push' && fr.state.d === 1 && reduce(BARE, { type: 'menu' }).hist[0].op === 'push' && reduce(BARE, { type: 'book', id: 'lore' }).state.bd === 1);
  }
  console.log(`  (stack: ${T.lap(lap)})`);

  // ---- clocks --------------------------------------------------------------------------------------------------------
  lap = Date.now();
  {
    const cd = fakeDoc(), C = toldShell({ doc: cd, win: null }); C.worldRefs(); C.bind(w);
    const el = cd.createElement('p'), m0 = cd.mutations;
    const a = C.setText(el, 'Fishing by the river'), b = C.setText(el, 'Fishing by the river'), c = C.setText(el, ['Fishing ', 'by the river']);
    check('clocks: setText writes once, then not again for the same words (however they are split)', a && !b && !c && cd.mutations - m0 === 1 && C.writes === 1, `${cd.mutations - m0}`);
    const live = ['With ', C.L(`p${pa.id}`, pa.name)];
    const l1 = C.setText(el, live), l2 = C.setText(el, live), l3 = C.setText(el, ['With ', pa.name]);
    check('clocks: a link is a change of its own (the same words as a link, and then as words, are two writes)', l1 && !l2 && l3 && find(el, 'A') === null);
    const m1 = cd.mutations, x1 = C.setAttr(el, 'aria-pressed', true), x2 = C.setAttr(el, 'aria-pressed', ''), x3 = C.setAttr(el, 'data-n', 3), x4 = C.setAttr(el, 'data-n', '3'), x5 = C.setAttr(el, 'data-n', null), x6 = C.setAttr(el, 'data-n', false);
    check('clocks: setAttr does not write an unchanged value (true and \'\' are one; 3 and \'3\'; removing what is gone)', x1 && !x2 && x3 && !x4 && x5 && !x6 && cd.mutations - m1 === 3);
    let secs = 0, frames = 0, events = [];
    C.every('second', () => { secs++; C.setText(el, `second ${secs}`); }); C.every('frame', () => frames++); C.every('event', (dep) => events.push(dep));
    C.tick(1000); C.tick(1500); C.tick(1999, true);
    const first = secs === 1 && frames === 1;
    C.tick(2000); const second = secs === 2;
    C.touching = true; C.tick(3100, true); C.tick(4200); C.bump('people'); C.bump('people'); C.bump('chronicle');
    const w0 = C.writes; C.setText(el, 'held under a finger'); const heldWrite = C.writes === w0 && el.textContent === 'second 2';
    const underFinger = secs === 2 && frames === 2 && events.length === 0;
    C.touching = false;
    check('clocks: UI.every(\'second\') runs once a second of frames, and not while a finger is down; frame fns only when something moved (and under a dragging finger: transforms follow it)', first && second && underFinger, `${secs} ${frames}`);
    check('clocks: what fell due under the finger runs once on release (one second, each dep once, the held write)', secs === 3 && events.join(' ') === 'people chronicle' && el.textContent === 'second 3' && heldWrite, `${secs} ${events} ${el.textContent}`);
    cd.hidden = true; C.tick(6000, true); C.tick(7000); const hid = secs === 3 && frames === 2; C.bump('lore'); C.setAttr(el, 'data-k', 'hidden'); const noAttr = el.getAttribute('data-k') === null;
    cd.hidden = false; cd.fire('visibilitychange');
    check('clocks: nothing runs or is written while the page is hidden; on showing again, the second, the bump and the write, once', hid && noAttr && secs === 4 && events.join(' ') === 'people chronicle lore' && el.getAttribute('data-k') === 'hidden');
    C.hidden = true; C.tick(9000); const forced = secs === 4; C.hidden = null; C.tick(9000); C.tick(9500);
    check('clocks: UI.hidden can be set by the page (and given back to the document)', forced && secs === 5);
    const v0 = C.ver.people; C.bump('people');
    check('clocks: bump counts each dep\'s version', C.ver.people === v0 + 1 && events[events.length - 1] === 'people');
    const src = FILES.map((f) => fs.readFileSync(path.join(PAGE, f), 'utf8').replace(/^\s*\/\/.*$/gm, '')).join('\n');
    check('clocks: the shell schedules nothing of its own: no timer, interval or animation frame in its five files, and none was called in all of this', !/\b(setTimeout|setInterval|requestAnimationFrame|requestIdleCallback|setImmediate|queueMicrotask)\s*\(/.test(src) && scheduled.n === 0, scheduled.what.join(' '));
    check('clocks: imports are static (no import() in the shell\'s files)', !/\bimport\s*\(/.test(src));
  }
  console.log(`  (clocks: ${T.lap(lap)})`);

  // ---- store ---------------------------------------------------------------------------------------------------------
  lap = Date.now();
  {
    const mem = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
    const st = mem(), A = createShell({ doc: null, win: null, storage: st }); A.bind(w);
    let small = false; A.setting('text', { default: () => (small ? 4 / 3 : 1), values: [1, 4 / 3, 5 / 3, 2] }); A.setting('markers', { default: 'brief', values: ['brief', 'none'] }); A.setting('seen', { default: 0, world: true });
    const d1 = A.get('text'); small = true; const d2 = A.get('text');
    A.set('markers', 'none'); A.set('seen', 4242);
    check('store: a default is asked each time until the viewer changes it (Larger text on a 3x phone is not frozen in)', d1 === 1 && d2 === 4 / 3 && !st.m.get('emberwick-ui').includes('"text"'));
    check('store: one key, emberwick-ui, holds the viewer\'s settings, and per-world ones under the world', [...st.m.keys()].join(' ') === 'emberwick-ui' && JSON.parse(st.m.get('emberwick-ui')).s.markers === 'none' && JSON.parse(st.m.get('emberwick-ui')).w[String(S.seed)].seen === 4242 && A.stored === 'stored');
    const B = createShell({ doc: null, win: null, storage: st }); B.setting('markers', { default: 'brief', values: ['brief', 'none'] }); B.setting('seen', { default: 0, world: true }); B.bind(w);
    const other = createSim({ seed: 9 }); const sameWorld = B.get('seen') === 4242; B.bind(other);
    check('store: another visit reads them back; another world has its own', B.get('markers') === 'none' && sameWorld && B.get('seen') === 0);
    st.m.set('emberwick-ui', JSON.stringify({ v: 1, s: { markers: 'loud' } }));
    const C2 = createShell({ doc: null, win: null, storage: st }); C2.setting('markers', { default: 'brief', values: ['brief', 'none'] });
    check('store: a stored value that is not one of the setting\'s values reads as the default; setting one throws', C2.get('markers') === 'brief' && (() => { try { C2.set('markers', 'loud'); return false; } catch { return true; } })());
    const bad = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceeded'); } };
    const D = createShell({ doc: null, win: null, storage: bad }); D.setting('markers', { default: 'brief', values: ['brief', 'none'] });
    const dDef = D.get('markers'); let dThrew = false, kept; try { kept = D.set('markers', 'none'); } catch { dThrew = true; }
    check('store: a localStorage that throws leaves the defaults; a change is kept for this visit, and nothing throws', dDef === 'brief' && !dThrew && kept === false && D.get('markers') === 'none' && D.stored === 'visit');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError: the frame is sandboxed'); } });
    let eThrew = false, E; try { E = createShell({ doc: null, win: null }); E.setting('markers', { default: 'brief' }); E.get('markers'); E.set('markers', 'none'); } catch { eThrew = true; }
    delete globalThis.localStorage;
    check('store: where even looking at localStorage throws, the defaults, and no throw', !eThrew && E.get('markers') === 'none' && E.stored === 'visit');
    // never in the world
    const save0 = w.save(), hw = w.hash();
    const F = toldShell({ doc: null, win: null, storage: st }); F.worldRefs(); F.bind(w); F.setting('motion', { default: 'full', values: ['full', 'reduced'] }); F.setting('mark', { default: 0, world: true });
    F.set('motion', 'reduced'); F.set('mark', 'zz-ui-mark-7731'); F.fold('person', 'tales', true); F.applySettings();
    const save1 = w.save();
    check('store: emberwick-ui never appears in pack(S) or an export: the save text (what Download writes) is byte for byte as it was, and sim.hash() too', save1 === save0 && w.hash() === hw && !save1.includes('emberwick-ui') && !save1.includes('zz-ui-mark-7731') && st.m.get('emberwick-ui').includes('zz-ui-mark-7731'));
    const setSrc = fs.readFileSync(path.join(PAGE, 'settings.js'), 'utf8');
    check('store: settings.js holds no world (no import, no S) and reads and writes only inside try/catch', !/^import /m.test(setSrc) && !/\bS\./.test(setSrc.replace(/^\s*\/\/.*$/gm, '')) && (setSrc.match(/getItem|setItem/g) || []).length === 2 && /try \{\s*const text = store \? store\.getItem/.test(setSrc) && /try \{ store\.setItem/.test(setSrc));
  }
  console.log(`  (store: ${T.lap(lap)})`);
  check('world: after everything above, the year-3 world is as it was loaded (sim.hash)', w.hash() === h0, `${w.hash()} ${h0}`);
  unwrap();

  // ---- browser -------------------------------------------------------------------------------------------------------
  if (!process.argv.includes('--no-browser')) {
    lap = Date.now();
    const y3 = H.fixture('saga-b24-y3.json.gz');
    const PAGE_HTML = `<!doctype html><meta charset="utf-8"><title>UI-0</title><body><p id="t"></p>
<script>window.calls = []; for (const n of ['setTimeout', 'setInterval', 'requestAnimationFrame', 'requestIdleCallback', 'queueMicrotask']) { const was = window[n]; window[n] = function (...a) { if (window.counting) calls.push(n); return was.apply(this, a); }; }</script>
<script type="module">
import { toldShell } from './demo/saga/tell/refs.js?b=36';
import { createSim } from './demo/saga/sim.js?b=36';
window.go = async () => {
  const text = await (await fetch('./fixture/y3.json')).text();
  const sim = createSim({ state: text }), h0 = sim.hash(), out = {};
  window.counting = true;
  const UI = toldShell({}); UI.worldRefs(); UI.bind(sim);
  const popped = () => new Promise((ok) => addEventListener('popstate', () => ok(), { once: true }));
  const S = sim.S, p = S.people.find((q) => !q.gone && q.home), P = 'p' + p.id, B = 'b' + p.home, G = 'g' + S.graves[0].id;
  UI.load(); const len0 = history.length;
  UI.open(P); UI.open(B); UI.open(G);
  out.grew = history.length - len0; out.hash3 = location.hash;
  let w = popped(); UI.back(); await w; w = popped(); UI.back(); await w;
  out.afterBack = UI.state.stack.join(' '); out.hash1 = location.hash; out.P = P;
  UI.open(B); UI.open(G); w = popped(); UI.closeAll(); await w;
  out.closed = UI.state.stack.length === 0 && UI.state.d === 0 && location.hash === '';
  w = popped(); location.hash = '#card-' + B; await w; out.typed = UI.state.stack.join(' ') === B && UI.state.d === 1;
  const el = document.getElementById('t'); let muts = 0; const mo = new MutationObserver((l) => { muts += l.length; }); mo.observe(el, { subtree: true, childList: true, characterData: true, attributes: true });
  for (let i = 0; i < 5; i++) UI.setText(el, ['Living with ', UI.L(P)]);
  for (let i = 0; i < 5; i++) UI.setAttr(el, 'data-n', 7);
  out.muts = muts + mo.takeRecords().length; mo.disconnect();
  out.link = el.querySelector('a')?.getAttribute('href'); out.text = el.textContent;
  const fig = UI.voiceNode({ who: [UI.L(P, p.name), ' thinks'], text: 'Feed the fire: the fire is burning low.' });
  out.voice = fig.outerHTML; out.empty = UI.voiceNode({ who: 'x', text: '' }) === null;
  out.calls = window.calls.filter(Boolean); window.counting = false; out.same = sim.hash() === h0;
  return out;
};
window.ready = true;
</script>`;
    const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
    const server = http.createServer((req, res) => {
      const url = decodeURIComponent(req.url.split('?')[0]);
      if (url === '/ui0.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(PAGE_HTML); }
      if (url === '/fixture/y3.json') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(y3); }
      fs.readFile(path.join(H.ROOT, url), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
    });
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    const { chromium } = require('playwright'), browser = await chromium.launch();
    try {
      const page = await browser.newPage(), errors = [];
      page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(`http://127.0.0.1:${server.address().port}/ui0.html`);
      await page.waitForFunction(() => window.ready === true, null, { timeout: 15000 });
      const r = await page.evaluate(() => window.go());
      check('browser: the five modules load in Chromium with static imports, and no error', errors.length === 0, errors.join(' | '));
      check('browser: three link pushes grow real history by 3; two real Backs (popstate) return to the first card', r.grew === 3 && r.afterBack === r.P && r.hash1 === `#card-${r.P}`, JSON.stringify({ grew: r.grew, afterBack: r.afterBack, hash: r.hash1 }));
      check('browser: x goes back to the bare picture in one step (the address loses its hash); a typed #card-<ref> opens it', r.closed && r.typed);
      check('browser: five identical setText and setAttr calls make one write each under a MutationObserver; the link is <a href="#card-<ref>">', r.muts === 2 && r.link === `#card-${r.P}`, `${r.muts} mutation records`);
      check('browser: the voice is a figure with a figcaption and the words without their act label; an empty one is null', /^<figure class="voice" data-slot="voice"><figcaption><a class="ln" href="#card-p\d+" data-ref="p\d+">[^<]+<\/a> thinks<\/figcaption><blockquote>“The fire is burning low\.”<\/blockquote><\/figure>$/.test(r.voice) && r.empty, r.voice);
      check('browser: no timer or animation frame was asked for, and the world is as it was (sim.hash)', r.calls.length === 0 && r.same, r.calls.join(' '));
    } finally { await browser.close(); server.close(); }
    console.log(`  (browser: ${T.lap(lap)})`);
  }
  console.log(`numbers: refs ${numbers.refs}; pick 300 in the box ${numbers.pickWorst.med.toFixed(3)} ms median, ${numbers.pickWorst.p95.toFixed(3)} p95; usual ${numbers.pickUsual.med.toFixed(3)} / ${numbers.pickUsual.p95.toFixed(3)} ms`);
  T.done();
})().catch((e) => { console.error(e); process.exit(1); });
