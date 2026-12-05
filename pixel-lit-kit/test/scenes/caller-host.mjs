// A friend calls at a door by the fire: the host comes out, and the two of them, side by side, do not name each other.
export default {
  name: 'caller-host',
  about: 'a caller at a home whose door is in among the fire\'s seats (3.5 m from the hearth): the host comes out to them, and while the two are side by side neither line names the other (the caller "Sitting at X\'s door, near the fire.", the host saying nothing), until the host walks off.',
  base: 's1_w912',
  known: 'low 4: a caller and host by the fire do not name each other (the call at a door inside the ring round the fire)',
  setup(api) {
    api.clock(12.6); api.weather('clear', { temp: 18, hold: true });
    const v = api.village(1367), hut = api.S.buildings.find((b) => b.id === 1570), [host, caller] = ['Kelen', 'Veya'].map(api.person);
    api.build(host, { into: hut });                                       // (an empty hut by the fire: Kelen's household moves in)
    api.place(host, 'indoors', { secs: 1800 });
    api.needs(caller, { food: 0.9, thirst: 0.9, rest: 0.9, warm: 0.9, social: 0.95 }); api.place(caller, [v.x + 20, v.z - 12], { secs: 30 });
    const called = api.choose(caller, `call on ${host.name}`);
    const together = [];                                                  // (looks with the host out and the two within 3 m)
    api.each((a) => { if (!host.in && !host.io && !caller.in && a.dist(host, caller) < 3) together.push({ min: a.minute(), c: caller.say || '', h: host.say || '' }); });
    Object.assign(api.my, { v, hut, host, caller, called, together });
  },
  minutes: 2,
  check(api) {
    const { hut, host, caller, called, together } = api.my, hearth = api.hearth(api.my.v), d = api.door(hut);
    const unnamed = together.filter((x) => !x.c.includes(host.name) || !x.h.includes(caller.name));
    return [
      [`${host.name}'s door is in among the fire's seats`, Math.hypot(d[0] - hearth[0], d[1] - hearth[1]) < 3.6, `${Math.hypot(d[0] - hearth[0], d[1] - hearth[1]).toFixed(1)} m from the hearth`],
      [`${caller.name} called on ${host.name}, and ${host.name} came out`, called && !!api.thought(host, `${caller.name} came to call.`), api.mind(host).map((m) => m.text).join(' / ')],
      ['side by side, each names the other', together.length > 0 && !unnamed.length, unnamed.slice(0, 2).map((x) => `${x.min.toFixed(2)} min: ${caller.name} "${x.c}", ${host.name} "${x.h}"`).join('; '), 'known'],
    ];
  },
};
