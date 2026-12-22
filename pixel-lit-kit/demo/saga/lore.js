// Emberwick Saga: the story layer. Every event records what caused it; the notable ones become tales
// (legends.js); places get names; people explain the sky with whatever just happened; rumour blames
// the wrong person; and a storyteller keeps the pressure up.
import { rnd, rndOf, pick, chance, best, dist, clamp, SEASONS } from './world.js?b=72';
import { DAY, YEAR, calendarOf } from './clock.js?b=72';
const TENSION = { death: 0.28, attack: 0.22, fire: 0.3, famine: 0.3, fever: 0.12, sick: 0.12, theft: 0.1, brawl: 0.1, feud: 0.2, birth: -0.04, wedding: -0.1, feast: -0.1, harvest: -0.1, gift: -0.15 };

export function installLore(C) {
  const S = C.S;
  const nm = (p) => (p ? (p.epithet ? `${p.name} ${p.epithet}` : p.name) : 'someone');
  const calendar = (t = S.t) => { const c = calendarOf(t); c.label = `Year ${c.year}, ${SEASONS[c.season]} ${c.dos}`; return c; };
  const village = (id) => S.villages.find((v) => v.id === id);

  // --- events --------------------------------------------------------------------
  function emit(type, text, o = {}) {
    const because = []; for (const b of o.because || []) if (b && !because.includes(b)) because.push(b);
    const e = { id: S.next++, t: S.t, type, text, who: o.who || [], v: o.v ?? null, x: o.x ?? null, z: o.z ?? null, because, w: o.w ?? 1 };
    if (o.d) e.d = o.d;
    S.events.push(e); S.tension = clamp(S.tension + (TENSION[type] || 0));
    for (const id of e.who) { const p = C.living(id); if (p) { p.mem.push([S.t, text, e.id]); if (p.mem.length > 14) p.mem.shift(); } }
    if (e.w >= 3 && o.place && e.x != null && !placeAt(e.x, e.z, 5) && !S.villages.some((v) => dist(v.x, v.z, e.x, e.z) < 9)) namePlace(e.x, e.z, o.place, e.id);      // named first, so the tale can say where
    if (e.w >= 3 && o.tale) C.newTale(e, o.tale);
    return e.id;
  }
  // Walk back through the causes of an event: [[event, depth], ...].
  function why(id, depth = 6) {
    const out = [], seen = new Set();
    const walk = (i, d) => { if (seen.has(i) || d > depth) return; seen.add(i); const e = S.events.find((x) => x.id === i); if (!e) return; out.push([e, d]); for (const b of e.because) walk(b, d + 1); };
    walk(id, 0); return out;
  }
  // The record that lasts (build 48). On the first day of each year, every year more than C.KEEPY (one) whole years
  // gone is sealed: its record is kept in S.annals (sim.story.annal: its name, what it was, its counts and its stories in
  // words), and its lines leave the living world, so the record a world carries stays the same size however long it
  // lives. Nothing the villagers do reads a line older than a year (test/saga/AN.cjs lives a world with every line kept
  // and with the years sealed, and they live the same); the few things that once looked further back keep what they
  // need here, in S.past, taken from the lines as they are sealed:
  //   caught  the last one caught at a village's store ([hour, who, line]): blame (lore.js blameNow) reads it after the
  //           last rumour, however long ago that was
  //   thin    the hours of a village's short harvests (two years back: a leaving's reasons, town.js)
  //   tb      what a death tale's place is shunned for ([what, x, z]): a taboo can grow from it any year (legends.js)
  //   fought  how many fights a living pair had in the sealed years (the Chronicle's "their 15th fight": story.js)
  // S.annals and S.past are made by the first seal, so a world that has sealed nothing saves as it did before.
  // (o.now: seal now whatever the day: the tests' way to seal a kept world without living to its new year)
  function seal(o = {}) {
    if (!(C.KEEPY < Infinity)) return;
    const c = calendar(); if (c.doy !== 0 && !o.now) return;
    const upto = c.year - 1 - C.KEEPY, A = S.annals || [];
    let y = A.length ? A[A.length - 1].y + 1 : 1; if (y > upto) return;
    S.annals = A;
    for (; y <= upto; y++) A.push(C.story.annal(y, A));
    const end = upto * YEAR, P = S.past || (S.past = { caught: {}, thin: {}, tb: {}, fought: {}, life: {} });
    // (what mattered in a life, in the years now sealed: kept for the living, and for the dead until their death is sealed)
    const life = {};
    for (const p of S.people) {
      if (p.gone && !(S.dead[p.id] && S.dead[p.id].died >= end)) continue;
      const L = C.story.life(p.id), rows = L ? L.milestones.filter((m) => m.t < end).slice(-16).map((m) => [m.t, m.kind, m.text, m.why && m.why.text ? m.why.text : 0]) : [];
      if (rows.length) life[p.id] = rows;
    }
    P.life = life;
    let n = 0; while (n < S.events.length && S.events[n].t < end) n++;
    const gone = S.events.slice(0, n), death = new Map();
    for (const e of gone) {
      if (e.type === 'theft' && e.v != null && e.who.length > 1) P.caught[e.v] = [e.t, e.who[0], e.id];
      else if (e.type === 'harvest' && e.v != null && / not enough/.test(e.text)) (P.thin[e.v] || (P.thin[e.v] = [])).push(e.t);
      else if (e.type === 'death' && e.d && e.d.taboo) death.set(e.id, e);
      else if (e.type === 'brawl' && !(e.d && e.d.war) && e.who.length > 1) { const k = `${Math.min(e.who[0], e.who[1])}-${Math.max(e.who[0], e.who[1])}`; P.fought[k] = (P.fought[k] || 0) + 1; }
    }
    for (const t of S.tales) { const e = death.get(t.ev); if (e && e.x != null) P.tb[t.id] = [e.d.taboo, e.x, e.z]; }
    for (const k in P.thin) { P.thin[k] = P.thin[k].filter((t) => S.t - t < 2 * YEAR); if (!P.thin[k].length) delete P.thin[k]; }
    for (const k in P.fought) { const [a, b] = k.split('-').map(Number); if (!C.living(a) || !C.living(b)) delete P.fought[k]; }
    for (const k in P.tb) if (!S.tales.some((t) => t.id === +k && !t.lost)) delete P.tb[k];
    S.events = S.events.slice(n);
  }
  function prune() {                                         // forget the small stuff, keep what mattered
    seal();
    if (S.events.length < 5000) return;
    const keep = new Set(); for (const e of S.events) if (e.w >= 2) for (const b of e.because) keep.add(b);
    S.events = S.events.filter((e) => e.w >= 2 || keep.has(e.id) || S.t - e.t < 20 * DAY);
  }

  // --- places ---------------------------------------------------------------------
  function placeAt(x, z, r = 0) { return best(S.places.filter((p) => dist(p.x, p.z, x, z) < p.r + r), (p) => -dist(p.x, p.z, x, z)); }
  function namePlace(x, z, name, ev, r = 5) {
    if (S.places.some((p) => p.name === name)) name = `${name} ${pick(S, ['Rise', 'End', 'Reach', 'Side'])}`;
    const place = { id: S.next++, name, x, z, r, ev, t: S.t }; S.places.push(place);
    emit('place', `People have begun to call the spot ${name}.`, { x, z, because: [ev], w: 2 });
    return place;
  }

  // --- customs: what a village does because of what it remembers (they grow out of tellings: legends.js) ---
  const taboo = (v, what, x, z) => v.customs.some((c) => c.k === 'taboo' && c.what === what && dist(c.x, c.z, x, z) < c.r);
  const believes = (v, k) => v.customs.some((c) => c.k === 'belief' && c.b === k);
  const festivalToday = (v) => { const doy = calendar().doy; return v.customs.find((c) => c.k === 'festival' && c.doy === doy && S.t - c.since > DAY * 2); };

  // --- omens: people explain the sky with whatever just happened ---------------------
  const OMEN = [
    ['lightning', ['theft', 'brawl'], 'sky-thieves', 'the sky strikes at wrongdoers', 'Thieves are shunned twice as hard, and fear the thunder.'],
    ['lightning', ['death', 'burial'], 'storm-dead', 'storms come to carry off the dead', 'Doors are barred when it thunders.'],
    ['rain', ['feast', 'wedding', 'festival'], 'feast-rain', 'feasting brings the rain', 'In a drought, the settlement feasts.'],
    ['rain', ['death', 'burial'], 'sky-weeps', 'the sky weeps for the good', 'Rain at a burial is counted an honour.'],
    ['wolves', ['death', 'burial'], 'dead-wolves', 'the newly dead call the wolves', 'A watch-fire is kept by fresh graves.'],
    ['wolves', ['theft', 'brawl'], 'wolves-greed', 'wolves come for the greedy', 'Hoarding is frowned on.'],
    ['star', ['birth'], 'starborn', 'a child born under a falling star is marked for great things', 'Star-born children are watched closely.'],
    ['bounty', ['burial', 'death'], 'dead-feed', 'the dead feed the fields', 'The first sheaf is laid on a grave.'],
    ['bounty', ['wedding', 'birth'], 'love-soil', 'new love blesses the soil', 'Weddings are held before sowing.'],
    ['stranger', ['death', 'birth'], 'soul-return', 'those who leave come back wearing new faces', 'Strangers are fed before they are asked their names.'],
  ];
  // (build 41) A saying is only told where the village does as it says. "Doors are barred when it thunders." is done: a
  // village that holds it sends its people in whenever it storms (sim.js skyWatch). Three said what nobody did, and are
  // dropped: the belief is told without them. The world's record keeps them as first written (a world must stay as it
  // lived, and one nobody pressed in may hold the star-born belief); every teller tells the line, and the custom, through
  // said() and customSaid(), as build 39 tells the argued evening.
  const DROPPED = { 'wolves-greed': ' Hoarding is frowned on.', starborn: ' Star-born children are watched closely.', 'soul-return': ' Strangers are fed before they are asked their names.' };
  const unsay = (t) => { for (const k in DROPPED) if (t.endsWith(DROPPED[k])) return t.slice(0, -DROPPED[k].length); return t; };
  C.customSaid = (c) => (c && c.k === 'belief' && DROPPED[c.b] && typeof c.text === 'string' ? unsay(c.text) : c ? c.text : '');
  function omen(kind, x, z, ev) {
    const v = best(S.villages.filter((u) => u.pop > 0 && dist(u.x, u.z, x, z) < 45), (u) => -dist(u.x, u.z, x, z)); if (!v) return;
    const recent = S.events.filter((e) => e.v === v.id && e.id !== ev && S.t - e.t < 60 && e.w >= 2).reverse();
    const sage = best(C.adults(v), (p) => p.skill.lore + p.age * 0.05); if (!sage) return;
    for (const [k, types, b, creed, rule] of OMEN) {
      if (k !== kind || believes(v, b)) continue; const prior = recent.find((e) => types.includes(e.type)); if (!prior) continue;
      v.customs.push({ k: 'belief', b, since: S.t, text: `${creed.charAt(0).toUpperCase() + creed.slice(1)}. ${rule}` });
      if (b === 'starborn') { const child = C.living(prior.who[prior.who.length - 1]); if (child && !child.epithet) { child.epithet = 'Starborn'; child.renown += 2; } }
      emit('belief', `${nm(sage)} told ${v.name} what it meant: ${creed}. They believe it. ${rule}`, { who: [sage.id], v: v.id, because: [ev, prior.id], w: 3 });
      return;
    }
    if (chance(S, 0.5)) emit('omen', `${v.name} argued all evening over what the ${kind === 'star' ? 'falling star' : kind} meant, and agreed on nothing.`, { v: v.id, because: [ev], w: 1 });
  }
  // (build 39) The line above is the world's record of the omen, kept as it was first written, at the hour of the omen (a
  // world must stay as it lived). It is told for the hour it is: "argued all evening" only of an evening that has been
  // (18:00 to 22:00); an omen before that, once that evening is over, "that evening" ("the next evening" after 22:00); and
  // until then only that it set them arguing. Every teller tells an event's line through this (sim.said).
  const ARGUED = /^(.+) argued all evening over what the (.+) meant, and agreed on nothing\.$/;
  // (build 50) A taboo is written as the village tells its tale: "Since Rubin died there, no one from Foxholt fells a tree
  // at Cinder Field." A village's telling may give the death to someone better known (legends.js retell: 'fame'), and then
  // that line is not so. Told now, it says what the village tells and who did die there: "No one from Foxholt fells a tree
  // at Cinder Field. They tell that Rubin died there; it was Ywen." (the record keeps the line as first written).
  const SINCE = /^Since (.+) died there, no one from (.+?) ((?:fells a tree|casts a line|hunts|breaks stone) at .+)\.$/;
  function trulyDied(e) {
    const t = e.d && e.d.tale != null ? S.tales.find((x) => x.id === e.d.tale) : null;
    if (t && t.truth && t.truth.name) return t.truth.name;
    const d = e.because && e.because.length ? S.events.find((x) => x.id === e.because[0]) : null, id = d && d.type === 'death' ? d.who[0] : null;
    return id != null ? (S.dead[id] || S.people.find((p) => p.id === id) || {}).name || null : null;
  }
  function said(e, now = S.t) {
    if (e.type === 'belief') return unsay(e.text);
    if (e.type === 'custom') { const m = SINCE.exec(e.text), who = m && trulyDied(e); return m && who && who !== m[1] ? `No one from ${m[2]} ${m[3]}. They tell that ${m[1]} died there; it was ${who}.` : e.text; }
    const m = e.type === 'omen' && ARGUED.exec(e.text); if (!m) return e.text;
    const h = e.t % 24, end = e.t - h + (h >= 22 ? 24 : 0) + 22;
    if (now < end) return `The ${m[2]} set ${m[1]} arguing over what it meant.`;
    return h >= 18 && h < 22 ? e.text : `${h >= 22 ? 'The next evening' : 'That evening'} ${m[1]} argued over what the ${m[2]} meant, and agreed on nothing.`;
  }

  // --- rumours: what people believe about each other, which may be wrong ---------------
  // Who a village holds to blame for food going missing from its store stands until something new bears on it (build 33;
  // before, every theft was laid on whoever was least liked that morning, and the blame went back and forth). What bears
  // on it, the latest first: somebody caught at the store (a 'theft' line with a witness), the truth coming out (it clears
  // the one named and shows who stole), or the one named dead or gone from the village. With none of these since the last
  // naming, the same person is held to blame again, and nothing is drawn. Otherwise somebody is named anew, and the line
  // says why: the one caught or shown is named; with nobody to name that way, the least liked or newest, and never one
  // cleared in the last year. -> { why, p (the one to name, or null: draw), was (the naming before, or null), x (the one
  // the evidence is about) }
  function blameNow(v, folk) {
    let N = null, K = null, X = null;
    for (let i = S.rumours.length - 1; i >= 0; i--) { const r = S.rumours[i]; if (r.v !== v.id) continue; if (!N) N = r; if (r.out != null && (!K || r.out > K.out)) K = r; }
    if (N) for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (e.t < N.t) break; if (e.type === 'theft' && e.v === v.id && e.who.length > 1) { X = e; break; } }
    if (N && !X) { const k = S.past && S.past.caught[v.id]; if (k && k[0] >= N.t) X = { t: k[0], who: [k[1], 0], id: k[2] }; }      // (one caught in a year since sealed: build 48)
    const here = (id) => folk.find((p) => p.id === id) || null;
    if (!N) return { why: 'first', p: null, was: null };
    const tK = K ? K.out : -Infinity, tX = X ? X.t : -Infinity;
    if (X && tX >= tK) { const p = here(X.who[0]); return { why: p ? 'caught' : 'gone', p, was: N, x: X.who[0] }; }
    if (K && tK >= N.t) { const p = here(K.truth); return { why: p ? 'shown' : 'cleared', p, was: N, x: p ? K.truth : K.about }; }
    const p = here(N.about); return { why: p ? 'held' : 'gone', p, was: N, x: N.about };
  }
  const clearedOf = (v) => { const out = new Set(); for (const r of S.rumours) if (r.v === v.id && r.out && S.t - r.out < YEAR) out.add(r.about); return out; };
  function rumour(v, truth, ev, what) {
    const folk = C.adults(v), others = folk.filter((p) => p.id !== truth.id); if (others.length < 3) return null;
    const now = blameNow(v, folk), cleared = clearedOf(v);
    let about = now.p;
    if (!about) {
      // Blame lands on whoever is least liked or newest, not on whoever did it.
      const pool = others.filter((p) => !cleared.has(p.id)), suspect = best(pool.length ? pool : others, (p) => -folk.reduce((a, q) => a + (q.rel[p.id]?.a ?? 0), 0) / folk.length + (S.t - p.joined < YEAR ? 0.6 : 0) + (p.thief ? 0.5 : 0) + rnd(S) * 0.3);
      about = chance(S, 0.3) ? truth : suspect;
    }
    const r = { id: S.next++, v: v.id, about: about.id, truth: truth.id, ev, t: S.t, open: true, why: now.why, was: now.was ? now.was.id : 0 }; S.rumours.push(r);
    const slow = (C.says(v, 'blame') ? 0.5 : 1) * (now.why === 'held' ? 0.5 : 1);          // a village that says "be slow to blame" is; and blame held already only stays
    for (const q of folk) if (q.id !== about.id) C.like(q, about, -0.18 * slow, ['blame', 0, r.id]);
    C.think(about, 'accused', -0.22 * slow, 8 * DAY, ev);
    const tag = about.id === truth.id ? '.' : ' — wrongly.', x = now.x ? C.anyone(now.x) : null, xn = x ? x.name : 'another';
    const said = now.why === 'held' ? `${what} ${v.name} still holds ${about.name} to blame${tag}`
      : `${what} Word went round ${v.name} that ${about.name} was to blame${tag}${now.why === 'caught' ? ` ${xn} had been caught at the store before.`
        : now.why === 'shown' ? ` The truth had come out before that ${xn} stole.` : now.why === 'cleared' ? ` ${xn} had been cleared.`
          : now.why === 'gone' ? ` ${xn}, whom ${v.name} blamed before, ${x && x.dead && !x.left ? 'had died' : `was no longer in ${v.name}`}.` : ''}`;
    r.say = emit('rumour', said, { who: [about.id], v: v.id, because: [ev, now.was ? now.was.say : 0], w: 2, d: { false: about.id !== truth.id, why: now.why } });
    return r;
  }
  function rumoursDaily() {
    for (const r of S.rumours) {
      if (!r.open || r.about === r.truth) continue;
      const thief = C.living(r.truth), blamed = C.anyone(r.about), v = village(r.v);
      if (S.t - r.t > 20 * DAY && (!thief || chance(S, 0.04 + 0.1 * (thief?.g.honest ?? 0)))) {
        r.open = false; r.out = S.t;
        const gone = !C.living(r.about) || blamed.village !== r.v;
        // Wronged a second time, it is still the one tale about them, and it grows by one.
        const had = S.tales.some((t) => t.kind === 'wronged' && t.truth.hero === r.about && !t.lost);
        const e = emit('truth', `The truth came out in ${v.name}: it was ${thief ? thief.name : 'another'} who stole, not ${blamed.name}${gone ? ', who was already gone' : ''}.`, { who: [r.about, r.truth], v: r.v, because: [r.say, r.ev], w: 3, tale: had ? null : { kind: 'wronged', tone: 'sorrow', hero: r.about, x: thief ? thief.name : 'another' } });
        if (had) C.again('wronged', r.about, e);
        if (!gone) for (const q of C.adults(v)) { if (q.id !== r.about) C.like(q, blamed, 0.3, null, ['truth', e]); if (thief && q.id !== thief.id) C.like(q, thief, -0.3, ['thief', e]); }
        if (thief) { thief.thief = true; C.think(thief, 'shamed', -0.2, 6 * DAY); }
      }
    }
  }

  // --- the storyteller: paces trouble and relief --------------------------------------
  function storyteller() {
    S.tension *= 0.86;
    const cal = calendar(), pop = S.people.length; if (cal.day < 8 || !pop) return;
    if (S.t - S.lastInc < (9 + 26 * S.tension) * DAY) return;      // weeks apart: this is real time
    // (build 73, the second land: the storyteller draws from a stream of its own, so that nothing else that is added to the
    // world moves who comes out of the wild, or when)
    const dice = (S.gen || 1) >= 2 ? () => rndOf(S, 'tell') : () => rnd(S);
    const v = best(S.villages.filter((u) => u.pop > 0), (u) => u.pop * (0.5 + dice())); if (!v) return;
    const calm = S.tension < 0.55, fields = S.buildings.some((b) => b.kind === 'field' && b.v === v.id && b.stage === 'grow');
    const options = [
      ['stranger', v.cond.famine ? 0 : pop < 16 ? 2.5 : 1], ['trader', v.pop > 7 ? (v.cond.famine ? 3.5 : 1.4) : 0], ['bounty', (calm ? 0.6 : 3) * (v.cond.famine ? 2 : 1)],
      ['wolves', calm ? (cal.season === 3 ? 3 : 1) * Math.min(1, v.pop / 8) : 0], ['sickness', calm && !C.sickOpen(v) ? 0.2 + v.pop / 60 : 0], ['blight', calm && fields && !v.cond.blight ? 0.7 : 0],
      ['storm', calm && cal.season < 3 ? 1.3 : 0], ['frost', calm && cal.season >= 2 ? 1.6 : 0], ['star', 0.07],
    ];
    let total = 0; for (const o of options) total += o[1];
    let r = dice() * total; for (const [k, w] of options) { r -= w; if (r <= 0) { if (C.inc[k](v)) S.lastInc = S.t; return; } }
  }

  return { emit, why, prune, seal, calendar, nm, village, placeAt, namePlace, taboo, believes, festivalToday, omen, said, rumour, rumoursDaily, storyteller };
}
