// The trader at the cart leaves a tale with somebody awake there, or with nobody.
export default {
  name: 'trader-tale',
  about: 'witness-awake (no live looks in the full run): the trader leaves a tale only with somebody awake and out of doors within 15 m of the cart, never with one asleep beside it or awake but further off.',
  base: 7,
  setup(api) {
    api.clock(21.5);
    const v = api.village(), folk = api.find('adult');
    api.store(v, { grain: 2400, wood: 60 });
    const [cx, cz] = api.C.yardAt(v, 1.5, 1.2);
    const [awake, far, sleeper, ...rest] = folk;
    api.place(awake, [cx + 6, cz + 2], { secs: 3600 }); api.place(far, [cx - 24, cz - 6], { secs: 3600 });
    api.place(sleeper, 'asleep'); for (const q of rest) api.place(q, 'asleep');
    const before = new Map(api.people().map((q) => [q.id, { awake: !q.asleep && !q.in && !q.io, d: api.dist(q, [cx, cz]) }]));
    const e = api.trader(v, { tale: true });
    Object.assign(api.my, { awake, far, sleeper, before, e });
  },
  minutes: 2,
  check(api) {
    const { before, e } = api.my, ear = e && e.who.length ? api.C.living(e.who[0]) : null, b = ear && before.get(ear.id);
    return [
      ['the trader came', !!e, e ? e.text : ''],
      ['a tale was left with somebody', !!ear, e ? e.text : ''],
      ['with one awake within 15 m of the cart', !!b && b.awake && b.d < 15, b ? `${ear.name}: ${b.awake ? 'awake' : 'asleep'}, ${b.d.toFixed(1)} m` : ''],
      ['the one told thought so', !!ear && !!api.thought(ear, /^The trader told me /), ear ? api.mind(ear).map((x) => x.text).join(' / ') : ''],
      ['witness-awake was read', api.rule('witness-awake').looks > 0, JSON.stringify(api.rule('witness-awake'))],
    ];
  },
};
