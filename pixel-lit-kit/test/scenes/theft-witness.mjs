// A theft from the store at first light: caught only by somebody awake and in sight of it.
export default {
  name: 'theft-witness',
  about: 'witness-awake (no live looks in the full run): a theft at the morning round names as its witness only somebody awake and out of doors within 30 m of the store, never one asleep beside it or awake far off.',
  base: 7,
  setup(api) {
    api.clock(4.6);
    const v = api.village(), folk = api.find('adult'), thief = folk.slice().sort((a, b) => a.g.honest - b.g.honest || a.id - b.id)[0];
    // two awake by the store, one awake 45 m off, the rest asleep by the fire (in sight of the store, but asleep)
    const [w1, w2, far, ...rest] = folk.filter((q) => q !== thief);
    api.place(w1, [v.sx + 4, v.sz + 3], { secs: 7200 }); api.place(w2, [v.sx - 5, v.sz + 6], { secs: 7200 }); api.place(far, [v.sx + 42, v.sz + 14], { secs: 7200 });
    for (const q of [thief, ...rest]) api.place(q, 'asleep');
    const e = api.theft(v, { thief, caught: true });
    Object.assign(api.my, { thief, w1, w2, far, e });
  },
  minutes: 1,
  check(api) {
    const { thief, w1, w2, e } = api.my, wid = e && e.who[1], wit = wid && api.C.living(wid);
    return [
      ['a theft at the morning round, with a witness', !!e && !!wit, e ? e.text : 'none'],
      ['the thief is the one tempted', !!e && e.who[0] === thief.id, e ? e.text : ''],
      ['the witness is one of the two awake by the store', !!wit && (wit === w1 || wit === w2), wit ? `${wit.name}, ${api.dist(wit, [api.village().sx, api.village().sz]).toFixed(1)} m from the store` : ''],
      ['witness-awake was read', api.rule('witness-awake').looks > 0, JSON.stringify(api.rule('witness-awake'))],
    ];
  },
};
