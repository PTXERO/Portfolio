// Cold to the bone and going to the fire: said while it is so; one on the way when the fire goes out says no more of it.
export default {
  name: 'cold-line',
  about: 'cold-line (thin: 1 look in the full run): "Cold to the bone. Going to the fire." is said only while still cold and the fire lit; one on the way when it goes out thinks "The fire has gone out." and says no more of it.',
  base: 7,
  setup(api) {
    const v = api.village(), [hx, hz] = api.hearth(v), [a, b] = api.find('adult');
    api.fire(v, true, 6); api.weather('clear', { temp: 2 });
    api.place(a, [hx + 26, hz + 8]); api.place(b, [hx - 22, hz - 10]);
    api.needs(a, { food: 1, thirst: 1, rest: 1, warm: 0.08 });
    api.expect('a cold one chooses to warm at the fire', api.choose(a, 'get warm by the fire'), api.why(a).map((r) => r[0]).join(', '));
    // the second sets out a minute later, and the fire is put out while they are on the way
    api.at(1, () => { api.needs(b, { food: 1, thirst: 1, rest: 1, warm: 0.08 }); api.expect('a second cold one chooses the fire', api.choose(b, 'get warm by the fire'), api.why(b).map((r) => r[0]).join(', ')); });
    api.at(1.15, () => api.fire(v, false));
    const whileOut = []; api.each(() => { if (v.fuel <= 0) for (const q of api.people()) if (q.say === 'Cold to the bone. Going to the fire.') whileOut.push(`${api.clockText()} ${q.name}`); });
    Object.assign(api.my, { v, a, b, whileOut });
  },
  minutes: 4,
  check(api) {
    const { a, b } = api.my, COLD = 'Cold to the bone. Going to the fire.';
    const bOut = api.thought(b, 'The fire has gone out.');
    return [
      ['the first says it on the way', !!api.said(a, COLD), api.lines(a).map((l) => l.say).join(' / ')],
      ['the first is warming at the fire once there', !!api.said(a, /^Warming my hands at the fire\./), api.lines(a).map((l) => l.say).join(' / ')],
      ['the second said it, then found the fire gone out', !!api.said(b, COLD) && !!bOut, api.mind(b).map((e) => e.text).join(' / ')],
      ['nobody says it while the fire is out', !api.my.whileOut.length, api.my.whileOut.slice(0, 4).join(', ')],
      ['cold-line was read on the way', api.rule('cold-line').looks >= 3, JSON.stringify(api.rule('cold-line'))],
    ];
  },
};
