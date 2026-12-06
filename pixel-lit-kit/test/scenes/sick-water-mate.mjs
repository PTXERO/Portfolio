// Whom the water falls to: a housemate, even one far off across the village and neither kin nor friend, before a friend
// standing at the sick one's door; and the friend only when nobody of the house is free (here: the housemate asleep).
export default {
  name: 'sick-water-mate',
  about: "sickness, who brings the water (water-why): an Emberwick villager lies abed at home with the lung fever at 19:00, thirsty (0.3); their housemate is out 25 m off across the village, a friend (liking 0.6, of another house) stands at their door; at the hour both think again: the housemate chooses 'bring water' (naming them and when they last drank), the friend is offered nothing of the kind, and the housemate walks home, fetches it and gives it. In a copy with the housemate asleep, the friend at the door is the one, and says why: 'X lay sick with the lung fever, and everyone at home was asleep'.",
  base: 's1_w912',
  at: 19,
  setup(api) {
    const { S, C } = api, v = api.village();
    // (a housemate who is neither kin nor spouse, where there is one, so that it is being of the house that puts them
    // first, and not being kin: their liking set to nothing below, they would not be asked as kin or friend)
    let p = null, h = null;
    for (const pass of [0, 1]) for (const q of api.find('adult', { village: v.id, home: true, f: (x) => !x.sick && !x.inc })) {
      if (p) break;
      const mates = api.household(q).filter((c) => c !== q && c.age >= api.ADULT && !c.sick && !c.inc && c.village === v.id && (pass || (!C.kin(c, q) && c.spouse !== q.id)));
      if (mates.length) { p = q; h = mates[0]; }
    }
    const house = new Set(api.household(p).map((c) => c.id));
    const f = api.find('adult', { village: v.id, f: (x) => !house.has(x.id) && x.home && x.home !== p.home && !x.sick && !x.inc && !C.kin(x, p) && x.spouse !== p.id })[0];
    api.expect('a sick one, a housemate and a friend of another house', !!p && !!h && !!f, `${p?.name}, ${h?.name}, ${f?.name}`);
    for (const c of api.household(p)) if (c !== p && c !== h) api.place(c, [v.x + 6, v.z - 4], { secs: 7200 });
    api.store(v, { water: 12 });
    // (nobody else of kin or liking free to be the one: only these two are in question)
    for (const c of api.find('grown', { village: v.id, not: [p, h, f] })) if (C.kin(c, p) || c.spouse === p.id || (c.rel[p.id]?.a ?? 0) >= 0.3) api.like(c, p, 0);
    api.like(f, p, 0.6); if (!C.kin(h, p) && h.spouse !== p.id) api.like(h, p, 0);
    const copy = api.copy();
    const stage = (a, sleeps = false) => {
      const pp = a.person(p.id), hh = a.person(h.id), ff = a.person(f.id), home = a.home(pp), d = a.door(home);
      a.place(pp, 'indoors'); a.fever(pp, 0.7, 'chest'); a.decide(pp); a.until(() => pp.asleep, 5);
      a.needs(pp, { thirst: 0.3 }); pp.drank = a.S.t - 6; pp.drankBy = [hh.id];      // (their last drink, at one in the afternoon, the housemate there to see it)
      // (the housemate far off across the village, standing a while; the friend at the sick one's door)
      let far = null; for (let r = 25; r < 40 && !far; r += 2) for (let k = 0; k < 16 && !far; k++) { const x = Math.floor(d[0] + r * Math.cos(k * Math.PI / 8)), z = Math.floor(d[1] + r * Math.sin(k * Math.PI / 8)); if (x > 1 && z > 1 && x < a.S.N - 2 && z < a.S.N - 2 && a.open(x, z)) far = [x + 0.5, z + 0.5]; }
      for (const q of [hh, ff]) a.needs(q, { food: 0.9, thirst: 0.9, rest: sleeps && q === hh ? 0.1 : 0.9, social: 0.9, warm: 0.9 });
      if (sleeps) a.place(hh, 'asleep'); else a.place(hh, far, { secs: 7200 });
      a.place(ff, [d[0] + 0.8, d[1] + 0.6], { secs: 7200 });
      const st = { at: null, h: null, f: null, gave: null, far: a.dist(hh, pp) };
      const gw = a.C.FX.giveWater; a.C.FX.giveWater = (x, id, ...r) => { if (id === pp.id && !st.gave) st.gave = x.name; return gw(x, id, ...r); };
      a.each(() => {
        const vv = a.village(v.id);
        if (!st.h && vv.thirsty && vv.thirsty.includes(pp.id)) { st.at = a.minute(); st.f = a.decide(ff).map((r) => r.slice()); st.h = hh.asleep ? null : a.decide(hh).map((r) => r.slice()); if (hh.asleep) st.h = []; }
      });
      return { pp, hh, ff, st };
    };
    const main = stage(api);
    Object.assign(api.my, { v, p, h, f, main, copy, stage });
  },
  minutes: 80,
  check(api) {
    const { p, h, f, main, copy, stage } = api.my, { st } = main, hw = (st.h || []).find((r) => r[0] === 'bring water'), fw = (st.f || []).find((r) => r[0] === 'bring water');
    // (the copy: the housemate asleep at home through it, rested little enough to sleep on; then the friend is the one)
    const cs = stage(copy, true);
    copy.step(80);
    const cf = (cs.st.f || [])[0] || [];
    return [
      [`${h.name}, ${Math.round(st.far)} m off, chooses 'bring water' at the hour`, (st.h || [])[0]?.[0] === 'bring water' && hw[2] === `${p.name} lay sick with the lung fever and had had nothing to drink since this afternoon`, `at ${st.at} min: ${JSON.stringify((st.h || []).slice(0, 2))}`],
      [`${f.name}, at the door, is not offered it`, !fw, JSON.stringify((st.f || []).slice(0, 3))],
      [`${h.name} brought it`, st.gave === h.name, `given by ${st.gave}`],
      [`with ${h.name} asleep (a copy), ${f.name} at the door is the one, and says why`, cf[0] === 'bring water' && cf[2] === `${p.name} lay sick with the lung fever, and everyone at home was asleep` && cs.st.gave === f.name, `${JSON.stringify(cf)}; given by ${cs.st.gave}`],
      ['water-why read the choice and found nothing false', api.rule('water-why').looks >= 1 && api.rule('water-why').bad === 0, JSON.stringify(api.rule('water-why'))],
    ];
  },
};
