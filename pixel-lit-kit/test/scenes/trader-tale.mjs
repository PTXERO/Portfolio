// The trader at the cart leaves a tale with somebody awake there, or with nobody.
export default {
  name: 'trader-tale',
  about: 'witness-awake (no live looks in the full run): the trader leaves a tale only with somebody awake and out of doors within 15 m of the cart, never with one asleep beside it (out of doors, or in a tent) or awake but further off.',
  base: 7,
  at: 21.5,
  setup(api) {
    const v = api.village(), folk = api.find('adult');
    api.store(v, { grain: 2400, wood: 60 });
    const [cx, cz] = api.C.yardAt(v, 1.5, 1.2);
    // one awake 6 m from the cart, one awake 24 m off; of the rest, the one the trader would sooner tell (lore, zest) asleep
    // out of doors 3 m from the cart, and the others asleep in their tents
    const [awake, far, ...others] = folk, sleeper = others.slice().sort((a, b) => b.skill.lore + 3 * b.g.zest - a.skill.lore - 3 * a.g.zest || a.id - b.id)[0];
    api.place(awake, [cx + 6, cz + 2], { secs: 3600 }); api.place(far, [cx - 24, cz - 6], { secs: 3600 });
    for (const q of others) if (q !== sleeper) api.place(q, 'asleep');
    api.place(sleeper, 'asleep', { out: [cx + 2, cz - 2] });
    const before = new Map(api.people().map((q) => [q.id, { awake: !q.asleep && !q.in && !q.io, d: api.dist(q, [cx, cz]) }]));
    const e = api.trader(v, { tale: true });
    Object.assign(api.my, { awake, far, sleeper, before, e });
  },
  minutes: 2,
  check(api) {
    const { before, e } = api.my, ear = e && e.who.length ? api.C.living(e.who[0]) : null, b = ear && before.get(ear.id);
    return [
      ['the trader came', !!e, e ? e.text : ''],
      [`${api.my.sleeper.name} slept out of doors by the cart through it`, !!before.get(api.my.sleeper.id) && !before.get(api.my.sleeper.id).awake && api.my.sleeper.asleep && !api.my.sleeper.in && before.get(api.my.sleeper.id).d < 5, api.brief(api.my.sleeper)],
      ['a tale was left with somebody', !!ear, e ? e.text : ''],
      ['with one awake within 15 m of the cart', !!b && b.awake && b.d < 15, b ? `${ear.name}: ${b.awake ? 'awake' : 'asleep'}, ${b.d.toFixed(1)} m` : ''],
      ['the one told thought so', !!ear && !!api.thought(ear, /^The trader told me /), ear ? api.mind(ear).map((x) => x.text).join(' / ') : ''],
      ['witness-awake read the trader\'s entry (made in setup, so read here), and found nothing false', api.rule('witness-awake').looks > 0 && api.rule('witness-awake').bad === 0, JSON.stringify(api.rule('witness-awake'))],
    ];
  },
};
