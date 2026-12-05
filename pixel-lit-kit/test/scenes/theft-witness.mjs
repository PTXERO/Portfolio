// A theft from the store at first light: caught only by somebody awake and in sight of it.
export default {
  name: 'theft-witness',
  about: 'witness-awake (no live looks in the full run): a theft at the morning round names as its witness only somebody awake and out of doors within 30 m of the store, never one asleep beside it (out of doors, or in a tent) or one awake but far off (kept far off, and checked to be, at the instant of the theft), though the boldest there is.',
  base: 7,
  at: 4.6,
  setup(api) {
    const v = api.village(), folk = api.find('adult'), thief = folk.slice().sort((a, b) => a.g.honest - b.g.honest || a.id - b.id)[0];
    // two awake by the store, one awake 45 m off, the boldest of the rest asleep out of doors 4 m from the store (in sight of
    // it, but asleep), and the others asleep in their tents
    const [w1, w2, far, ...rest] = folk.filter((q) => q !== thief), out = rest.slice().sort((a, b) => b.g.nerve - a.g.nerve || a.id - b.id)[0];
    api.place(w1, [v.sx + 4, v.sz + 3], { secs: 7200 }); api.place(w2, [v.sx - 5, v.sz + 6], { secs: 7200 }); api.place(far, [v.sx + 42, v.sz + 14], { secs: 7200 });
    // (the one far off wants for nothing, so stays where they are, and is the boldest there is: the sim takes the boldest
    // of those who saw it, with a die, so they would be the one named if being in sight of the store did not count)
    api.needs(far, { food: 1, thirst: 1, rest: 1, warm: 1, social: 1 }); far.g.nerve = 1;
    for (const q of [thief, ...rest]) if (q !== out) api.place(q, 'asleep');
    api.place(out, 'asleep', { out: [v.sx + 3, v.sz - 3] });
    // (each one as the morning round begins, the instant the theft is done and its witness picked: the sim's own round, watched)
    const at = new Map(), daily = api.C.daily, store = [v.sx, v.sz];
    api.C.daily = (...a) => { for (const q of [w1, w2, far, out]) at.set(q.id, { awake: !q.asleep && !q.in && !q.io, d: api.dist(q, store), clock: api.clockText() }); return daily(...a); };
    const e = api.theft(v, { thief, caught: true });
    api.C.daily = daily;
    Object.assign(api.my, { v, thief, w1, w2, far, out, e, at });
  },
  minutes: 1,
  check(api) {
    const { thief, w1, w2, far, out, e, at } = api.my, wid = e && e.who[1], wit = wid && api.C.living(wid), fa = at.get(far.id), w = api.rule('witness-awake');
    return [
      [`${far.name} was awake out of doors but beyond sight of the store (30 m) as it happened`, !!fa && fa.awake && fa.d > 30, fa ? `${fa.awake ? 'awake' : 'not awake'}, ${fa.d.toFixed(1)} m from the store at ${fa.clock}` : 'the morning round was not seen'],
      ['a theft at the morning round, with a witness', !!e && !!wit, e ? e.text : 'none'],
      [`${out.name} slept out of doors by the store through it`, out.asleep && !out.in && api.dist(out, [api.village().sx, api.village().sz]) < 6, api.brief(out)],
      ['the thief is the one tempted', !!e && e.who[0] === thief.id, e ? e.text : ''],
      ['the witness is one of the two awake by the store', !!wit && (wit === w1 || wit === w2), wit ? `${wit.name}, ${api.dist(wit, [api.village().sx, api.village().sz]).toFixed(1)} m from the store` : ''],
      [`not ${far.name}, awake but too far off`, !!wit && wit !== far, wit ? wit.name : ''],
      ['witness-awake read the theft, and found nothing false', w.looks > 0 && w.bad === 0, JSON.stringify(w)],
    ];
  },
};
