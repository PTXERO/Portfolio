// Two little ones at play by their mothers at the fire: "Playing with X" only while X is beside them, playing too.
export default {
  name: 'child-play',
  about: 'play-partner, play-mutual, play-said: two little ones whose mothers sit side by side at the fire play together by them; at every look a child saying "Playing with X" has X within 5 m (or is on the way to them) and X is playing too, naming them back.',
  base: 's1_w912',
  setup(api) {
    api.clock(10); api.weather('clear', { temp: 18, hold: true });
    const v = api.village(1367), [sod, mila, bri, pika] = ['Sodric', 'Mila', 'Briwen', 'Pika'].map(api.person);
    for (const q of [bri, pika]) { api.needs(q, { food: 0.9, thirst: 0.9, rest: 0.9, warm: 0.9 }); api.place(q, 'fire', { secs: 1800 }); }
    api.place(sod, [api.pos(bri)[0] + 1.5, api.pos(bri)[1] + 1.5], { secs: 20 }); api.place(mila, [api.pos(pika)[0] + 1.5, api.pos(pika)[1] + 1.5], { secs: 20 });
    for (const q of [sod, mila]) api.needs(q, { food: 0.9, thirst: 0.9, rest: 0.9, warm: 0.9, joy: 0.3 });
    const played = api.choose(sod, 'play');
    // at each look: who each names, and how far off each named one is (and whether they are playing, naming them back)
    const seen = [], RE = /^Playing with (.+?)(?: by .+| on the green)?\.$/;
    api.each((a) => {
      for (const q of [sod, mila]) {
        const m = (q.say || '').match(RE); if (!m) continue;
        for (const n of m[1].split(/, | and /)) { const o = a.person(n); const back = o && (o.say || '').match(RE); seen.push({ min: a.minute(), who: q.name, with: n, d: o ? a.dist(q, o) : 99, walking: !!q.leg || !!(o && o.leg), playing: !!o && o.task?.k === 'play', back: !!back && back[1].split(/, | and /).includes(q.name) }); }
      }
    });
    Object.assign(api.my, { v, sod, mila, played, seen });
  },
  minutes: 12,
  check(api) {
    const { sod, mila, played, seen } = api.my, far = seen.filter((s) => s.d >= 5 && !s.walking), notPlaying = seen.filter((s) => !s.playing), lone = seen.filter((s) => !s.back);
    const r = ['play-partner', 'play-mutual', 'play-said'].map((k) => [k, api.rule(k)]);
    return [
      [`${sod.name} went to play`, played, api.lines(sod).map((l) => l.say).slice(0, 3).join(' / ')],
      [`${sod.name} and ${mila.name} played together ("Playing with ...")`, seen.some((s) => s.who === sod.name && s.with === mila.name) && seen.some((s) => s.who === mila.name && s.with === sod.name), `${seen.length} looks naming a playmate`],
      ['every one named was within 5 m (or one of them on the way)', !far.length, far.slice(0, 3).map((s) => `${s.min.toFixed(1)} min: ${s.who} -> ${s.with} ${s.d.toFixed(1)} m`).join('; ')],
      ['and playing too', !notPlaying.length, notPlaying.slice(0, 3).map((s) => `${s.min.toFixed(1)}: ${s.who} -> ${s.with}`).join('; ')],
      ['and naming them back', !lone.length, lone.slice(0, 3).map((s) => `${s.min.toFixed(1)}: ${s.who} -> ${s.with}`).join('; ')],
      ['the play rules were read', r.every(([k, x]) => x.bad === 0) && r[0][1].looks > 0, r.map(([k, x]) => `${k} ${x.looks}/${x.bad}`).join(', ')],
    ];
  },
};
