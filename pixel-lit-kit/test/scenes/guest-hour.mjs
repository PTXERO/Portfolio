// Guests asked to a neighbour's festival set out on the hour that brings them to its fire as it begins.
export default {
  name: 'guest-hour',
  about: 'guest-hour (no live looks in the full run): guests asked to a festival set out no earlier than three hours before it, on the hour that brings them to the host fire as it begins, and get there between its start (a quarter of an hour early at most) and its end.',
  base: 's1_w912',
  setup(api) {
    api.clock(16.5);
    const [em, fox] = [api.village(1367), api.village(2341)], day = Math.floor(api.S.t / 24) * 24;
    const g = api.festival(fox, { at: day + 18 });                        // (asked at half past four, for six)
    Object.assign(api.my, { em, fox, g, asked: [...g.guests] });
  },
  minutes: 100,                                                           // (to ten past six)
  check(api) {
    const { em, fox, g, asked } = api.my, S = api.S, MS = api.MS, walk = `Walking to ${fox.name} for the festival.`;
    const guests = api.people((q) => q.village === em.id && api.said(q, walk)), r = api.rule('guest-hour'), at = (l) => api.clockText(S.t - (S.ms - l.ms) / MS);
    const set = guests.map((q) => ({ q, out: api.said(q, walk), near: api.lines(q).find((l) => l.ms > api.said(q, walk).ms && l.say !== walk) }));
    return [
      [`${em.name} was asked`, asked.includes(em.id), JSON.stringify(asked)],
      ['guests set out', guests.length >= 1, guests.map((q) => q.name).join(', ')],
      ['none before the hour that brings them as it begins (5 pm is too early: the walk is a minute)', set.every((x) => (x.out.ms - (api.S.ms - (api.S.t - g.at) * MS)) >= -15 * 60000), set.map((x) => `${x.q.name} ${at(x.out)}`).join(', ')],
      ['each got to the host fire and is keeping the festival there', set.every((x) => api.dist(x.q, api.hearth(fox)) < 8), set.map((x) => `${x.q.name}: ${api.dist(x.q, api.hearth(fox)).toFixed(1)} m, "${x.q.say}"`).join('; ')],
      ['guest-hour was read (setting out and arriving)', r.looks >= 2 * guests.length && r.bad === 0, JSON.stringify(r)],
    ];
  },
};
