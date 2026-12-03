// Emberwick Saga: the story layer. Every event records what caused it; the
// notable ones become tales that drift as they are retold; tales harden into
// customs, epithets and place names; and a storyteller keeps the pressure up.
import { rnd, pick, chance, best, dist, clamp, SEASONS } from './world.js?b=12';
import { DAY, YEAR, calendarOf } from './clock.js?b=12';
const TENSION = { death: 0.28, attack: 0.22, fire: 0.3, famine: 0.3, fever: 0.12, theft: 0.1, brawl: 0.1, feud: 0.2, birth: -0.04, wedding: -0.1, feast: -0.1, harvest: -0.1, gift: -0.15 };
const FLOURISH = {
  glory: ['and the wolves have feared that name since', 'with nothing but a burning branch', 'while the whole village slept', 'and did not boast of it after', 'though the snow was waist-deep'],
  sorrow: ['and the fire burned low for nine nights', 'and the river ran quiet that day', 'and no bird sang till spring', 'which the elders had warned of'],
  wonder: ['guided by a white stag', 'and the stars stood still to watch', 'as an old song had promised', 'and the ground was warm for a year after'],
};
const EPITHET = { wolfkill: 'Wolfsbane', founding: 'the Founder', rescue: 'Firewalker', gift: 'the Generous', healing: 'Kindhand', starfall: 'Starfinder', wronged: 'the Wronged', carving: 'the Carver' };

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
    if (e.w >= 3 && o.tale) newTale(e, o.tale);
    if (e.w >= 3 && o.place && e.x != null && !placeAt(e.x, e.z, 5) && !S.villages.some((v) => dist(v.x, v.z, e.x, e.z) < 9)) namePlace(e.x, e.z, o.place, e.id);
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

  // --- tales ----------------------------------------------------------------------
  // truth is fixed forever; each village keeps its own version, which drifts.
  const TALE = {
    wolfkill: (h, n, where) => `${h} slew ${n === 1 ? 'a wolf' : `${n} wolves`}${where}`,
    founding: (h, n, where, x) => `${h} led ${n} souls into the wild and lit the first fire of ${x}`,
    fire: (h, n, where) => `the great fire${where} burned ${n} trees to ash`,
    death: (h, n, where, x) => `${h} ${x}${where}`,
    gift: (h, n, where, x) => `${h} carried ${n} loads of food to starving ${x}`,
    starfall: (h, n, where) => `a star fell${where} and ${h} was first to touch it`,
    wronged: (h, n, where, x) => `${h} was blamed for a theft that ${x} had done`,
    rescue: (h, n, where, x) => `${h} walked into the flames${where} and carried out ${x}`,
    healing: (h, n, where, x) => `${h} sat ${n} nights with ${x} and would not let the fever win`,
    feud: (h, n, where, x) => `the people of ${h} and ${x} came to blows${where}`,
    winter: (h, n, where, x) => `the hungry winter took ${n} from ${x}`,
    carving: (h, n, where, x) => `${h} cut the story of ${x} into the standing stone`,
    stranger: (h, n, where, x) => `${h} came out of the wild with nothing and was given a place at the fire of ${x}`,
  };
  function newTale(e, o) {
    const hero = o.hero ?? e.who[0] ?? null, hp = hero ? C.anyone(hero) : null, place = e.x != null ? placeAt(e.x, e.z, 2) : null;
    const tale = { id: S.next++, ev: e.id, kind: o.kind, tone: o.tone || 'glory', t: S.t, truth: { hero, name: o.name ?? (hp ? hp.name : ''), n: o.n ?? 1, x: o.x ?? '', where: place ? place.name : '' }, by: {} };
    S.tales.push(tale);
    for (const v of S.villages) if (o.all || v.id === e.v || (o.also || []).includes(v.id)) tale.by[v.id] = { ...tale.truth, extra: [], told: 0, log: [] };
    return tale;
  }
  const taleText = (tale, ver = tale.truth) => { const where = ver.where ? ` at ${ver.where}` : ''; const s = TALE[tale.kind](ver.name, ver.n, where, ver.x); return s.charAt(0).toUpperCase() + s.slice(1) + (ver.extra?.length ? ', ' + ver.extra.join(', ') : '') + '.'; };
  // An evening telling: pick a tale, maybe embroider it, and pass it on.
  function tell(teller, v, listeners) {
    const known = S.tales.filter((t) => t.by[v.id]); if (!known.length) return null;
    let total = 0; const weights = known.map((t) => { const ver = t.by[v.id], hero = t.truth.hero && C.anyone(t.truth.hero); const w = 1 + ver.told * 0.15 + (hero && hero.family === teller.family ? 1.5 : 0) + (S.t - t.t < YEAR ? 1.5 : 0); total += w; return w; });
    let r = rnd(S) * total, tale = known[0]; for (let i = 0; i < known.length; i++) { r -= weights[i]; if (r <= 0) { tale = known[i]; break; } }
    const ver = tale.by[v.id]; ver.told++;
    if (!ver.fixed && chance(S, clamp(0.16 + 0.25 * teller.g.zest - 0.02 * teller.skill.lore, 0.04, 0.5))) {
      const roll = rnd(S), before = taleText(tale, ver);
      if (roll < 0.4 && ver.n > 0 && TALE[tale.kind].toString().includes('${n')) ver.n = Math.ceil(ver.n * 1.4) + 1;
      else if (roll < 0.6 && tale.truth.hero && tale.truth.hero !== teller.id && S.t - tale.t > YEAR && !C.living(tale.truth.hero)) {
        const kin = C.anyone(teller.father) || C.anyone(teller.mother); if (kin && kin.name !== ver.name) ver.name = kin.name; else ver.extra.push(pick(S, FLOURISH[tale.tone]));
      } else if (ver.extra.length < 3) { const f = pick(S, FLOURISH[tale.tone]); if (!ver.extra.includes(f)) ver.extra.push(f); }
      const after = taleText(tale, ver);
      if (after !== before) { ver.log.push([S.t, teller.name, after]); if (ver.log.length > 8) ver.log.shift(); }
    }
    for (const p of listeners) { p.need.joy = clamp(p.need.joy + 0.12); if (ver.told >= 8 && tale.truth.hero && !C.living(tale.truth.hero)) C.gripe?.(p, 'glory', 1); C.think(p, 'tale', 0.05, 30); p.skill.lore = Math.min(10, p.skill.lore + 0.03); }
    teller.skill.lore = Math.min(10, teller.skill.lore + 0.08);
    const hero = tale.truth.hero && C.living(tale.truth.hero);
    if (hero) { C.think(hero, 'honoured', 0.1, 60); hero.renown += 0.2; }
    if (hero && !hero.epithet && ver.told >= 4 && EPITHET[tale.kind]) {
      hero.epithet = EPITHET[tale.kind]; hero.renown += 2;
      emit('epithet', `After so many tellings, people have taken to calling ${hero.name} "${hero.epithet}".`, { who: [hero.id], v: v.id, because: [tale.ev], w: 2 });
    }
    customsFrom(tale, ver, v);
    return tale;
  }
  // A stone carving fixes one village's version for good: writing stops the drift.
  function carve(p, v) {
    const tale = best(S.tales.filter((t) => t.by[v.id] && !t.by[v.id].fixed), (t) => t.by[v.id].told); if (!tale) return null;
    tale.by[v.id].fixed = true; return tale;
  }

  // --- customs: what a village does because of what it remembers --------------------
  function customsFrom(tale, ver, v) {
    const has = (k) => v.customs.some((c) => c.k === k);
    if (ver.told === 6 && tale.tone !== 'sorrow' && v.customs.filter((c) => c.k === 'festival').length < 2) {
      const cal = calendar(tale.t), name = tale.kind === 'wolfkill' ? `${ver.name}'s Night` : tale.kind === 'founding' ? 'First Fire' : tale.kind === 'starfall' ? 'Star Night' : tale.kind === 'gift' ? 'the Giving' : `${ver.name}'s Day`;
      if (!v.customs.some((c) => c.name === name)) {
        v.customs.push({ k: 'festival', name, doy: cal.doy, tale: tale.id, since: S.t, text: `${name} is kept every ${SEASONS[cal.season]}, on day ${cal.dos}.` });
        emit('custom', `${v.name} will keep ${name} each year, for the tale they tell: "${taleText(tale, ver)}"`, { v: v.id, because: [tale.ev], w: 3 });
      }
    }
    if (ver.told === 3 && tale.tone === 'sorrow' && tale.kind === 'death') {
      const e = S.events.find((x) => x.id === tale.ev), what = e?.d?.taboo;
      if (what && e.x != null && !v.customs.some((c) => c.k === 'taboo' && dist(c.x, c.z, e.x, e.z) < 6)) {
        const place = placeAt(e.x, e.z, 2), where = place ? place.name : 'that place', verb = { chop: 'fells a tree', fish: 'casts a line', hunt: 'hunts', mine: 'breaks stone' }[what];
        v.customs.push({ k: 'taboo', what, x: e.x, z: e.z, r: 7, since: S.t, text: `No one ${verb} at ${where}.` });
        emit('custom', `Since ${ver.name} died there, no one from ${v.name} ${verb} at ${where}.`, { v: v.id, x: e.x, z: e.z, because: [tale.ev], w: 3 });
      }
    }
    if (tale.kind === 'wolfkill' && ver.told === 2 && !has('watch')) { v.customs.push({ k: 'watch', since: S.t, text: 'A watch is kept every night.' }); emit('custom', `${v.name} now keeps a watch every night.`, { v: v.id, because: [tale.ev], w: 2 }); }
  }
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
    for (const q of folk) if (q.id !== about.id) C.like(q, about, -0.18);
    C.think(about, 'accused', -0.22, 8 * DAY, ev);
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
        emit('truth', `The truth came out in ${v.name}: it was ${thief ? thief.name : 'another'} who stole, not ${blamed.name}${gone ? ', who was already gone' : ''}.`, { who: [r.about, r.truth], v: r.v, because: [r.say, r.ev], w: 3, tale: { kind: 'wronged', tone: 'sorrow', hero: r.about, x: thief ? thief.name : 'another' } });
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
      ['wolves', calm ? (cal.season === 3 ? 3 : 1) * Math.min(1, v.pop / 8) : 0], ['fever', calm ? 0.35 + v.pop / 40 : 0], ['blight', calm && fields && !v.cond.blight ? 0.7 : 0],
      ['storm', calm && cal.season < 3 ? 1.3 : 0], ['frost', calm && cal.season >= 2 ? 1.6 : 0], ['star', 0.2],
    ];
    let total = 0; for (const o of options) total += o[1];
    let r = rnd(S) * total; for (const [k, w] of options) { r -= w; if (r <= 0) { if (C.inc[k](v)) S.lastInc = S.t; return; } }
  }

  return { emit, why, prune, calendar, nm, village, placeAt, namePlace, newTale, taleText, tell, carve, taboo, believes, festivalToday, omen, rumour, rumoursDaily, storyteller };
}
