// One burning with a fever lies abed: their choice says so and names the illness, they go home to bed, and the line they
// lie there with names it and the day.
export default {
  name: 'sick-abed',
  about: "sickness, lying abed: an Emberwick villager out by the fire at 19:00 comes down with the lung fever at its worst (api.fever: severity 0.8); thinking again, 'lie abed' heads their choices with a reason naming the illness, they say they are going home to lie abed, and once in bed their line is 'Lying abed: burning with the lung fever, day 1.' (abed-why reads each).",
  base: 's1_w912',
  at: 19,
  setup(api) {
    const v = api.village(), p = api.find('adult', { village: v.id, awake: true, f: (q) => !q.in && !q.sick && !!api.home(q) })[0];
    api.needs(p, { rest: 0.9, food: 0.9, thirst: 0.9, warm: 0.9 });
    api.fever(p, 0.8, 'chest');
    const why = api.decide(p).map((r) => r.slice()), first = api.line(p);
    Object.assign(api.my, { p, why, first });
  },
  minutes: 45,
  check(api) {
    const { p, why, first } = api.my, top = why[0] || [], abed = api.lines(p).find((l) => /^Lying abed: /.test(l.say));
    return [
      ["'lie abed' heads the choices", top[0] === 'lie abed', why.slice(0, 3).map((r) => `${r[0]} ${r[1]} (${r[2]})`).join('; ')],
      ['its reason names the illness', /the lung fever/.test(top[2] || ''), top[2]],
      ['they set out home saying why', /^Sick with the lung fever\. Going home to lie abed\.$/.test(first) || /^Lying abed: /.test(first), first],
      ['in bed, the line names the illness and the day', !!abed && abed.say === 'Lying abed: burning with the lung fever, day 1.', abed ? abed.say : api.brief(p)],
      ['abed-why read the choice and the line', api.rule('abed-why').looks >= 2 && api.rule('abed-why').bad === 0, JSON.stringify(api.rule('abed-why'))],
    ];
  },
};
