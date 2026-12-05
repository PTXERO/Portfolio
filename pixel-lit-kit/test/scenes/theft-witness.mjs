// A theft from the store at first light: caught only by somebody awake and in sight of it.
export default {
  name: 'theft-witness',
  about: 'witness-awake (no live looks in the full run): a theft at the morning round names as its witness only somebody awake and out of doors within 30 m of the store, never one asleep beside it (out of doors, or in a tent) or awake far off.',
  base: 7,
  setup(api) {
    api.clock(4.6);
    const v = api.village(), folk = api.find('adult'), thief = folk.slice().sort((a, b) => a.g.honest - b.g.honest || a.id - b.id)[0];
    // two awake by the store, one awake 45 m off, the boldest of the rest asleep out of doors 4 m from the store (in sight of
    // it, but asleep), and the others asleep in their tents
    const [w1, w2, far, ...rest] = folk.filter((q) => q !== thief), out = rest.slice().sort((a, b) => b.g.nerve - a.g.nerve || a.id - b.id)[0];
    api.place(w1, [v.sx + 4, v.sz + 3], { secs: 7200 }); api.place(w2, [v.sx - 5, v.sz + 6], { secs: 7200 }); api.place(far, [v.sx + 42, v.sz + 14], { secs: 7200 });
    for (const q of [thief, ...rest]) if (q !== out) api.place(q, 'asleep');
    api.place(out, 'asleep', { out: [v.sx + 3, v.sz - 3] });
    const e = api.theft(v, { thief, caught: true });
    Object.assign(api.my, { thief, w1, w2, far, out, e });
  },
  minutes: 1,
  check(api) {
    const { thief, w1, w2, out, e } = api.my, wid = e && e.who[1], wit = wid && api.C.living(wid);
    return [
      ['a theft at the morning round, with a witness', !!e && !!wit, e ? e.text : 'none'],
      [`${out.name} slept out of doors by the store through it`, out.asleep && !out.in && api.dist(out, [api.village().sx, api.village().sz]) < 6, api.brief(out)],
      ['the thief is the one tempted', !!e && e.who[0] === thief.id, e ? e.text : ''],
      ['the witness is one of the two awake by the store', !!wit && (wit === w1 || wit === w2), wit ? `${wit.name}, ${api.dist(wit, [api.village().sx, api.village().sz]).toFixed(1)} m from the store` : ''],
      ['witness-awake was read', api.rule('witness-awake').looks > 0, JSON.stringify(api.rule('witness-awake'))],
    ];
  },
};
