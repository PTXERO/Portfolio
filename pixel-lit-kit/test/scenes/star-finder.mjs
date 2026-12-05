// A star falls at night: found by somebody who saw it come down or was woken by the crash, and named once they reach it.
export default {
  name: 'star-finder',
  about: 'witness-awake (no live looks in the full run): a falling star is gone to by one awake out of doors who saw it (30 m) or one woken by the crash (60 m), never by one awake but too far to have seen it, and the chronicle names them "first to reach it" only once they are there.',
  base: 7,
  setup(api) {
    api.clock(23);
    const v = api.village(), [hx, hz] = api.hearth(v), folk = api.find('adult'), sx = hx + 34, sz = hz + 2;
    // one awake 20 m from where it will fall, one awake but 50 m off on the far side; the rest asleep by the fire (40 m)
    const [near, far, ...rest] = folk;
    api.place(near, [sx - 20, sz + 1], { secs: 3600, act: 'idle' }); api.place(far, [sx - 50, sz - 3], { secs: 3600, act: 'idle' });
    for (const q of rest) if (!q.asleep) api.place(q, 'asleep');
    const before = new Map(api.people().map((q) => [q.id, { awake: !q.asleep && !q.in, d: api.dist(q, [sx + 0.5, sz + 0.5]) }]));
    api.star(sx, sz);
    const finder = api.people().find((q) => q.task && q.task.k === 'star');
    Object.assign(api.my, { near, far, finder, before, sx, sz });
  },
  minutes: 3,
  check(api) {
    const { far, finder, before, sx, sz } = api.my, b = finder && before.get(finder.id);
    // (the sim says "first to reach the star": the checker's witness-awake looks for "first to reach it", so that half of the
    // rule is read here, by this scene)
    const found = api.events('starfall').find((e) => /first to reach (?:it|the star)/.test(e.text));
    return [
      ['somebody goes to it', !!finder, ''],
      ['the one who goes saw it (awake, within 30 m) or was woken (within 60 m)', !!b && (b.awake ? b.d <= 30 : b.d <= 60), b ? `${finder.name}: ${b.awake ? 'awake' : 'asleep'}, ${b.d.toFixed(1)} m` : ''],
      ['not the one awake but too far to see it', finder !== far, ''],
      ['the chronicle names the finder first to reach it, once there', !!found && found.who[0] === finder?.id && api.dist(finder, [sx + 0.5, sz + 0.5]) < 3, found ? found.text : 'no entry'],
      ['witness-awake was read', api.rule('witness-awake').looks > 0, JSON.stringify(api.rule('witness-awake'))],
    ];
  },
};
