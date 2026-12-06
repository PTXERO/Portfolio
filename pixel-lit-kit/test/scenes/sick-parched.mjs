// With nobody to bring it, one lying sick and parched gets up once for water, drinks, and lies down again: never woken by
// thirst only to lie down as thirsty, and never up and down all night.
export default {
  name: 'sick-parched',
  about: "sickness, parched with nobody to bring water (water-why, water-said): at 23:00 on the first night of seed 7 (no roofs; everyone else asleep round the hearth, rested enough to sleep the night through) one lies abed by the fire with the lung fever at its worst, thirst 0.13; as it falls under 0.12 they wake (rouse: sick, parched, nobody bringing water), choose 'get up to fetch water' (reason 'I am parched'), say 'Parched. Getting up to drink from the jar.', drink at the jar (thirst up 0.6), say 'Going back to lie down.' and lie down again, asleep, once in the night. In a copy lived 24 hours on, they never lie down parched (thirst under 0.12) and get up for water no more often than thirst could send them (a drink leaves 0.7; three hours at the least to fall under 0.12 again).",
  base: 7,
  at: 23,
  setup(api) {
    const { S, C } = api, v = api.village(), folk = api.find('adult', { village: v.id });
    const p = folk.find((q) => !q.sick && !q.inc);
    api.expect('one well grown villager to fall sick', !!p, p ? p.name : 'none');
    api.store(v, { water: 20 });
    for (const q of api.find('any', { village: v.id, not: [p] })) { api.needs(q, { rest: 0.2, thirst: 0.9, food: 0.9, warm: 0.9 }); if (!q.asleep) api.place(q, 'asleep'); }
    api.fever(p, 0.8, 'chest'); api.needs(p, { thirst: 0.9, food: 0.9, rest: 0.6 });
    const abedWhy = api.decide(p).map((r) => r.slice()); api.until(() => p.asleep, 5);
    api.needs(p, { thirst: 0.13 });
    const copy = api.copy({ look: 1 / 6 });
    const watchOf = (a, pp) => {
      const st = { ups: [], downs: [], drinks: 0, why: null };
      const dr = a.C.FX.drink; a.C.FX.drink = (x, ...r) => { const out = dr(x, ...r); if (x === pp && out !== false) st.drinks++; return out; };
      const sy = a.C.FX.say; a.C.FX.say = (x, text, ...r) => { if (x === pp) st.said = text; return sy(x, text, ...r); };      // (a line held only for the few steps back to bed)
      let was = pp.asleep;
      a.each(() => {
        if (was && !pp.asleep) st.ups.push({ min: Math.round(a.minute()), thirst: +pp.need.thirst.toFixed(3), why: (pp.why || [])[0]?.slice() || null });
        if (!was && pp.asleep) st.downs.push({ min: Math.round(a.minute()), thirst: +pp.need.thirst.toFixed(3), drinks: st.drinks });
        was = pp.asleep;
      });
      return st;
    };
    const st = watchOf(api, p);
    Object.assign(api.my, { v, p, st, abedWhy, copy, watchOf });
  },
  minutes: 60,
  check(api) {
    const { p, st, abedWhy, copy, watchOf } = api.my, up = st.ups[0], down = st.downs[0];
    const said = (re) => api.lines(p).find((l) => re.test(l.say));
    // (a copy, lived a day on: every lying down, and every getting up for water)
    const cp = copy.person(p.id), c = watchOf(copy, cp); copy.step(24 * 60);
    const fetches = (copy.my.__ups = c.ups.filter((u) => u.why && u.why[0] === 'get up to fetch water')).length;
    const parchedDown = c.downs.filter((d) => d.thirst < 0.12);
    return [
      [`${p.name} lay abed with the fever`, abedWhy[0]?.[0] === 'lie abed', JSON.stringify(abedWhy[0])],
      ['woke parched (thirst under 0.12) and chose to get up for water, saying so', !!up && up.thirst < 0.12 && up.why?.[0] === 'get up to fetch water' && /^I (?:am|was) parched$/.test(up.why[2]) && !!said(/^Parched\. Getting up to drink from the jar\.$/), JSON.stringify(st.ups)],
      ['drank at the jar, said they were going back, and lay down again once they had', st.drinks === 1 && /^Going back to (?:bed|lie down)\.$/.test(st.said || '') && !!down && down.drinks === 1 && down.thirst > 0.6, `${JSON.stringify(st.downs)} said ${st.said}`],
      ['once in the hour: up once, down once', st.ups.length === 1 && st.downs.length === 1, `${st.ups.length} up, ${st.downs.length} down`],
      ['lived a day on (a copy): never lay down parched', parchedDown.length === 0, JSON.stringify(parchedDown)],
      // (a drink leaves them at 0.7 or more; thirst falls 0.06 an hour asleep and at most 0.19 awake in the heat: under 0.12
      // again in no less than three hours)
      ['nor got up for water more often than thirst could send them (three hours or more apart)', fetches >= 1 && fetches <= 8 && c.ups.filter((u) => u.why && u.why[0] === 'get up to fetch water').every((u, i, a) => !i || u.min - a[i - 1].min >= 3 * 60), `${fetches} get-ups: ${JSON.stringify(c.ups.filter((u) => u.why?.[0] === 'get up to fetch water').map((u) => u.min))}; downs ${c.downs.length}`],
      ['water-why and water-said read the get-up and its lines, and found nothing false', api.rule('water-why').looks >= 1 && api.rule('water-why').bad === 0 && api.rule('water-said').looks >= 1 && api.rule('water-said').bad === 0, JSON.stringify([api.rule('water-why'), api.rule('water-said')])],
    ];
  },
};
