// Two make up their minds to tell the feast's tale at once: the one who gets to the fire second leaves it to the first.
export default {
  name: 'begun-tale',
  about: 'begun-tale (no live looks in the full run): two who both mean to tell the tale a festival is kept for decide at the same moment, one at the fire and one 25 m off; the second, getting there, thinks "X has begun a tale. Mine can wait." only while X is telling it at that fire.',
  base: 's1_w912',
  at: 19,
  setup(api) {
    api.weather('clear', { hold: true });
    const v = api.village(2341), tale = 2613, [a, b] = ['Mivin', 'Noda'].map(api.person);
    api.fire(v, true, 5);                                                  // (enough to outlast the festival: since build 27 a fire that would not is fed first, ahead of a tale)
    for (const q of ['Pibin', 'Jogar', 'Brador', 'Tylen'].map(api.person)) api.place(q, 'fire', { secs: 3600 });
    api.festival(v, { at: api.S.t - 0.05, tale, name: 'the Bear Night' });     // (begun three minutes ago)
    api.place(a, [v.x + 3.5, v.z + 2], { secs: 600 }); api.place(b, [v.x + 24, v.z + 10], { secs: 600 });
    for (const q of [a, b]) api.needs(q, { rest: 0.95, food: 0.9, thirst: 0.9 });
    api.decide(a); api.decide(b);
    const tellOf = (q) => q.task && q.task.k === 'tell' && q.task.steps.find((s) => s[1] === 'telling')?.[2];
    Object.assign(api.my, { v, tale, a, b, ta: tellOf(a), tb: tellOf(b), seen: [] });
    api.each(() => { const tg = v.telling; if (tg && tg.until > api.S.t) api.my.seen.push(tg.by); });
  },
  minutes: 3,
  check(api) {
    const { tale, a, b, ta, tb, seen } = api.my, r = api.rule('begun-tale'), wait = `${a.name} has begun a tale. Mine can wait.`, t = api.thought(b, wait);
    return [
      ['both made up their minds to tell the feast\'s tale', ta === tale && tb === tale, `${a.name}: ${ta}, ${b.name}: ${tb}`],
      [`${a.name}, nearer, began it`, seen.length > 0 && seen.every((id) => id === a.id), [...new Set(seen)].join(',')],
      [`${b.name}, getting there, left it to her`, !!t, api.mind(b).map((m) => m.text).join(' / ')],
      [`${b.name} did not tell it as well`, !seen.includes(b.id) && !api.thought(b, /^Telling /), ''],
      ['begun-tale was read', r.looks >= 1 && r.bad === 0, JSON.stringify(r)],
    ];
  },
};
