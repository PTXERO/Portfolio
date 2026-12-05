// A tent struck over somebody sitting in it: out of doors at once, and no line says they sit indoors.
export default {
  name: 'tent-struck',
  about: 'indoors-line (round-5 fix): when a household moves from its tent into a hut, the tent is struck; one sitting in it finds themselves out of doors ("The tent has been taken down.") and no line says they are indoors.',
  base: 7,
  setup(api) {
    const [h, other] = api.find('adult'), tent = api.build(h, { kind: 'tent' });
    api.place(h, 'indoors', { secs: 3600 });
    api.step(1);
    api.expect('they sit in the tent first', h.in === tent.id && /indoors/i.test(h.say || '') || h.in === tent.id, `${api.brief(h)}, in ${h.in}`);
    const hut = api.build(h);
    // (at the strike and at every look after: a line saying indoors while not inside a building still standing)
    const wrong = [], see = () => { if (/indoors/i.test(h.say || '') && !(h.in && api.S.buildings.some((b) => b.id === h.in))) wrong.push(`${api.minute().toFixed(2)} min: "${h.say}" (in ${h.in})`); };
    see(); api.each(see);
    Object.assign(api.my, { h, tent, hut, wrong });
  },
  minutes: 3,
  check(api) {
    const { h, tent } = api.my;
    return [
      ['the tent is gone', !api.S.buildings.includes(tent), ''],
      ['the one inside thought "The tent has been taken down."', !!api.thought(h, 'The tent has been taken down.', 0), api.mind(h, 0).map((e) => e.text).join(' / ')],
      ['no line after says they are indoors while out under the sky', !api.my.wrong.length, `${api.my.wrong.slice(0, 3).join('; ')} | ${api.lines(h).map((l) => l.say).join(' / ')}`],
      ['indoors-line was read', api.rule('indoors-line').looks > 0, JSON.stringify(api.rule('indoors-line'))],
    ];
  },
};
