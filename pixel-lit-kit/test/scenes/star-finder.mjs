// A star falls at night: found by somebody who saw it come down, never by one awake but too far off to have seen it, and
// named once they reach it.
export default {
  name: 'star-finder',
  about: 'witness-awake (no live looks in the full run): a falling star is gone to by one awake out of doors who saw it (within 30 m), never by one awake but beyond sight, even one nearer and bolder (the sim weighs the nearest and boldest of those who saw it or were woken by the crash, 60 m), and the chronicle names them "first to reach the star" only once they are there.',
  base: 7,
  at: 23,
  setup(api) {
    const v = api.village(), [hx, hz] = api.hearth(v), folk = api.find('adult');
    // (where it comes down when sent 40 m east of the hearth, within the 45 m that make it "near" the village, so that its
    // folk go: the sim moves a star onto open ground, so it is let fall on a copy of the world first, and the people are
    // placed round the spot it picks)
    const f = api.w.fork(); f.god('star', hx + 40, hz + 2); const at = f.S.events.filter((e) => e.type === 'starfall').pop(), sx = at.x + 0.5, sz = at.z + 0.5;
    // one awake 28.5 m from where it will fall (in sight of it) and timid; one awake 31.6 m off (just beyond sight), the
    // boldest there is: by the sim's own measure of who goes (nearest, and boldest: 6 m for all the nerve there is) nearer
    // than anyone who could have seen it or been woken, so that only "awake and beyond sight" keeps them from it; the rest
    // asleep by the fire, 37 m and more off (the crash wakes them, but they are weighed below the one who saw it)
    const [near, far, ...rest] = folk;
    near.g.nerve = 0; far.g.nerve = 1;
    api.place(near, [sx - 28.5, sz], { secs: 3600, act: 'idle' }); api.place(far, [sx - 30, sz + 9.8], { secs: 3600, act: 'idle' });
    for (const q of rest) if (!q.asleep) api.place(q, 'asleep');
    const before = new Map(api.people().map((q) => [q.id, { awake: !q.asleep && !q.in && !q.io, at: api.pos(q), nerve: q.g.nerve, adult: folk.includes(q) }]));
    api.star(at.x, at.z);
    const finder = api.people().find((q) => q.task && q.task.k === 'star');
    Object.assign(api.my, { near, far, finder, before });
  },
  minutes: 3,
  check(api) {
    const { near, far, finder, before } = api.my, fell = api.events('starfall').find((e) => !e.who.length), spot = fell ? [fell.x + 0.5, fell.z + 0.5] : [0, 0];
    // (each one as the star fell: how far from where it came down, whether they could have seen it or been woken, and the
    // sim's weighing of who goes: -metres + 6 x nerve)
    const as = (q) => { const b = before.get(q.id), d = api.dist(b.at, spot); return { ...b, d, could: d <= 60 && (d <= 30 || !b.awake), score: -d + 6 * b.nerve }; };
    const n = as(near), f = as(far), others = [...before.keys()].map((id) => api.person(id)).filter((q) => q && before.get(q.id).adult && q !== far && as(q).could);
    const found = api.events('starfall').find((e) => e.who.length && /first to reach the star/.test(e.text)), w = api.rule('witness-awake');
    return [
      ['as it fell: one awake in sight of it (30 m), and one awake beyond sight but nearer and bolder than any who saw or heard it', n.awake && n.d <= 30 && f.awake && f.d > 30 && f.d <= 60 && others.every((q) => as(q).score < f.score),
        `${near.name} awake ${n.d.toFixed(1)} m (weighed ${n.score.toFixed(1)}), ${far.name} awake ${f.d.toFixed(1)} m (weighed ${f.score.toFixed(1)}); ${others.length} who saw or heard it, best weighed ${Math.max(...others.map((q) => as(q).score)).toFixed(1)}`],
      ['somebody goes to it', !!finder, ''],
      ['the one who goes saw it (awake, within 30 m) or was woken (within 60 m)', !!finder && as(finder).could, finder ? `${finder.name}: ${as(finder).awake ? 'awake' : 'asleep'}, ${as(finder).d.toFixed(1)} m` : ''],
      [`not ${far.name}, awake but beyond sight of it`, finder !== far, finder ? finder.name : ''],
      ['the chronicle names the finder first to reach the star, once there', !!found && found.who[0] === finder?.id && api.dist(finder, spot) < 3, found ? found.text : 'no entry'],
      ['witness-awake read the finder\'s entry, and found nothing false', w.looks > 0 && w.bad === 0, JSON.stringify(w)],
    ];
  },
};
