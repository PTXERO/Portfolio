// Rain comes on while people sit out of doors: they think again, and go in out of it.
export default {
  name: 'rain-in',
  about: 'wet-said, wet-sit: rain coming on out of a clear sky while people sit out at the fire or at their doors has each of them think "It has come on to rain." and choose again; those who go home say "Going in out of the rain." and get in; nobody chooses to sit out in it.',
  base: 's1_w912',
  setup(api) {
    api.clock(19.0); api.weather('clear', { temp: 16 });
    const v = api.village(1367), fire = ['Briwen', 'Udric', 'Pika', 'Tana'].map(api.person), door = ['Roren', 'Veya', 'Kelen'].map(api.person);
    for (const q of [...fire, ...door]) api.needs(q, { food: 0.9, thirst: 0.9, rest: 0.9, warm: 0.9 });
    for (const q of fire) api.place(q, 'fire', { secs: 3600 });
    for (const q of door) api.place(q, 'door', { secs: 3600 });
    api.step(1);
    api.at(0.5, (a) => a.weather('rain', { hold: true }));
    Object.assign(api.my, { v, out: [...fire, ...door] });
  },
  minutes: 4,
  check(api) {
    const { out } = api.my, inn = /^(?:Nothing pressing\. )?Going in out of the rain\.$/, w = api.rule('wet-said'), s = api.rule('wet-sit');
    const went = out.filter((q) => api.said(q, inn) || api.thought(q, inn));
    return [
      ['each one sitting out thought "It has come on to rain."', out.every((q) => api.thought(q, 'It has come on to rain.')), out.filter((q) => !api.thought(q, 'It has come on to rain.')).map((q) => q.name).join(', ')],
      ['some went home "out of the rain"', went.length >= 1, went.map((q) => q.name).join(', ')],
      ['and they are in', went.every((q) => q.in || q.io), went.map((q) => api.brief(q)).join('; ')],
      ['nobody is sitting out in it', out.every((q) => !(q.task && /^(idle|social)$/.test(q.task.k) && !q.in && q.task.steps.some((x) => x[1] === 'company' && /^(fire|door|sun|water)$/.test(x[2])))), out.map((q) => api.brief(q)).join('; ')],
      ['wet-said was read; no wet-sit breach', w.looks >= went.length && w.bad === 0 && s.bad === 0, `wet-said ${JSON.stringify(w)} wet-sit ${JSON.stringify(s)}`],
    ];
  },
};
