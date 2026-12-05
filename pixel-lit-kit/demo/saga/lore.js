// Emberwick Saga: the story layer. Every event records what caused it; the notable ones become tales
// (legends.js); places get names; people explain the sky with whatever just happened; rumour blames
// the wrong person; and a storyteller keeps the pressure up.
import { rnd, pick, chance, best, dist, clamp, SEASONS } from './world.js?b=21';
import { DAY, YEAR, calendarOf } from './clock.js?b=21';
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
  function prune() {                                         // forget the small stuff, keep what mattered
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
    ['rain', ['feast', 'wedding', 'festival'], 'feast-rain', 'feasting brings the rain', 'In a drought, the village feasts.'],
    ['rain', ['death', 'burial'], 'sky-weeps', 'the sky weeps for the good', 'Rain at a burial is counted an honour.'],
    ['wolves', ['death', 'burial'], 'dead-wolves', 'the newly dead call the wolves', 'A watch-fire is kept by fresh graves.'],
    ['wolves', ['theft', 'brawl'], 'wolves-greed', 'wolves come for the greedy', 'Hoarding is frowned on.'],
    ['star', ['birth'], 'starborn', 'a child born under a falling star is marked for great things', 'Star-born children are watched closely.'],
    ['bounty', ['burial', 'death'], 'dead-feed', 'the dead feed the fields', 'The first sheaf is laid on a grave.'],
    ['bounty', ['wedding', 'birth'], 'love-soil', 'new love blesses the soil', 'Weddings are held before sowing.'],
    ['stranger', ['death', 'birth'], 'soul-return', 'those who leave come back wearing new faces', 'Strangers are fed before they are asked their names.'],
  ];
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

  // --- rumours: what people believe about each other, which may be wrong ---------------
  function rumour(v, truth, ev, what) {
    const folk = C.adults(v), others = folk.filter((p) => p.id !== truth.id); if (others.length < 3) return null;
    // Blame lands on whoever is least liked or newest, not on whoever did it.
    const suspect = best(others, (p) => -folk.reduce((a, q) => a + (q.rel[p.id]?.a ?? 0), 0) / folk.length + (S.t - p.joined < YEAR ? 0.6 : 0) + (p.thief ? 0.5 : 0) + rnd(S) * 0.3);
    const right = chance(S, 0.3), about = right ? truth : suspect;
    const r = { id: S.next++, v: v.id, about: about.id, truth: truth.id, ev, t: S.t, open: true }; S.rumours.push(r);
    const slow = C.says(v, 'blame') ? 0.5 : 1;                                // a village that says "be slow to blame" is
    for (const q of folk) if (q.id !== about.id) C.like(q, about, -0.18 * slow);
    C.think(about, 'accused', -0.22 * slow, 8 * DAY, ev);
    r.say = emit('rumour', `${what} Word went round ${v.name} that ${about.name} was to blame${about.id === truth.id ? '.' : ' — wrongly.'}`, { who: [about.id], v: v.id, because: [ev], w: 2, d: { false: about.id !== truth.id } });
    return r;
  }
  function rumoursDaily() {
    for (const r of S.rumours) {
      if (!r.open || r.about === r.truth) continue;
      const thief = C.living(r.truth), blamed = C.anyone(r.about), v = village(r.v);
      if (S.t - r.t > 20 * DAY && (!thief || chance(S, 0.04 + 0.1 * (thief?.g.honest ?? 0)))) {
        r.open = false;
        const gone = !C.living(r.about) || blamed.village !== r.v;
        // Wronged a second time, it is still the one tale about them, and it grows by one.
        const had = S.tales.some((t) => t.kind === 'wronged' && t.truth.hero === r.about && !t.lost);
        const e = emit('truth', `The truth came out in ${v.name}: it was ${thief ? thief.name : 'another'} who stole, not ${blamed.name}${gone ? ', who was already gone' : ''}.`, { who: [r.about, r.truth], v: r.v, because: [r.say, r.ev], w: 3, tale: had ? null : { kind: 'wronged', tone: 'sorrow', hero: r.about, x: thief ? thief.name : 'another' } });
        if (had) C.again('wronged', r.about, e);
        if (!gone) for (const q of C.adults(v)) { if (q.id !== r.about) C.like(q, blamed, 0.3); if (thief && q.id !== thief.id) C.like(q, thief, -0.3); }
        if (thief) { thief.thief = true; C.think(thief, 'shamed', -0.2, 6 * DAY); }
      }
    }
  }

  // --- the storyteller: paces trouble and relief --------------------------------------
  function storyteller() {
    S.tension *= 0.86;
    const cal = calendar(), pop = S.people.length; if (cal.day < 8 || !pop) return;
    if (S.t - S.lastInc < (9 + 26 * S.tension) * DAY) return;      // weeks apart: this is real time
    const v = best(S.villages.filter((u) => u.pop > 0), (u) => u.pop * (0.5 + rnd(S))); if (!v) return;
    const calm = S.tension < 0.55, fields = S.buildings.some((b) => b.kind === 'field' && b.v === v.id && b.stage === 'grow');
    const options = [
      ['stranger', v.cond.famine ? 0 : pop < 16 ? 2.5 : 1], ['trader', v.pop > 7 ? (v.cond.famine ? 3.5 : 1.4) : 0], ['bounty', (calm ? 0.6 : 3) * (v.cond.famine ? 2 : 1)],
      ['wolves', calm ? (cal.season === 3 ? 3 : 1) * Math.min(1, v.pop / 8) : 0], ['sickness', calm && !C.sickOpen(v) ? 0.2 + v.pop / 60 : 0], ['blight', calm && fields && !v.cond.blight ? 0.7 : 0],
      ['storm', calm && cal.season < 3 ? 1.3 : 0], ['frost', calm && cal.season >= 2 ? 1.6 : 0], ['star', 0.07],
    ];
    let total = 0; for (const o of options) total += o[1];
    let r = rnd(S) * total; for (const [k, w] of options) { r -= w; if (r <= 0) { if (C.inc[k](v)) S.lastInc = S.t; return; } }
  }

  return { emit, why, prune, calendar, nm, village, placeAt, namePlace, taboo, believes, festivalToday, omen, rumour, rumoursDaily, storyteller };
}
