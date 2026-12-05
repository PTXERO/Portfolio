// Rain comes on while children play out of doors: the grown-ups sitting out go in; the children play on in the wet.
export default {
  name: 'rain-play',
  about: 'rain coming on while children are at play out of doors: those sitting out go in out of the rain (see rain-in), and the children should stop and go in too; they play on in it.',
  base: 's1_w912',
  known: 'low 3: children at play out of doors keep playing when it comes on to rain (C.rainCame turns only those sitting out at their ease)',
  setup(api) {
    api.clock(10); api.weather('clear', { temp: 18 });
    const v = api.village(1367), kids = ['Sodric', 'Mila', 'Lidor'].map(api.person), [bri, pika] = ['Briwen', 'Pika'].map(api.person);
    for (const q of [bri, pika]) { api.needs(q, { food: 0.9, thirst: 0.9, rest: 0.9, warm: 0.9 }); api.place(q, 'fire', { secs: 1800 }); }
    api.place(kids[0], [api.pos(bri)[0] + 1.5, api.pos(bri)[1] + 1.5], { secs: 20 }); api.place(kids[1], [api.pos(pika)[0] + 1.5, api.pos(pika)[1] + 1.5], { secs: 20 });
    for (const q of kids) api.needs(q, { food: 0.9, thirst: 0.9, rest: 0.9, warm: 0.9, joy: 0.3 });
    const played = [api.choose(kids[0], 'play'), api.choose(kids[2], 'play')];
    api.step(2);                                                          // (at play)
    const playing = kids.filter((q) => q.task?.k === 'play' && !q.in);
    api.at(0.1, (a) => a.weather('rain', { hold: true }));
    const wet = new Map();                                                // (minutes each child was seen at play out of doors in the rain)
    api.each((a) => { if (a.S.weather.kind === 'clear') return; for (const q of kids) if (q.task?.k === 'play' && !q.in && !q.io) wet.set(q.name, (wet.get(q.name) || 0) + 1 / 6); });
    Object.assign(api.my, { kids, bri, pika, played, playing, wet });
  },
  minutes: 6,
  check(api) {
    const { kids, bri, pika, playing, wet } = api.my, after = [...wet].filter(([, m]) => m > 3);
    return [
      ['the children were at play out of doors as it came on to rain', playing.length >= 2, playing.map((q) => q.name).join(', ')],
      ['the mothers sitting out went in', [bri, pika].every((q) => q.in || q.io || api.thought(q, 'It has come on to rain.')), [bri, pika].map((q) => api.brief(q)).join('; ')],
      ['no child was still at play out of doors three minutes into the rain', !after.length, after.map(([n, m]) => `${n}: ${m.toFixed(1)} min`).join(', ') + ' | ' + kids.map((q) => api.brief(q)).join('; '), 'known'],
    ];
  },
};
