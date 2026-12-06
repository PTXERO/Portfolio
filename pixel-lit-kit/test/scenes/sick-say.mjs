// What the village says is its own guess, and the Chronicle's "right, by accident" is said only of a guess about the very
// source: a stranger carrying the cough unseen comes to Emberwick, and before the first cough another comes after them
// (a second stranger, well, or in a copy a trader); the village blames the last to come, and that is kept as wrong.
export default {
  name: 'sick-say',
  about: "sickness, the village's guess (sick-say): a stranger carrying the cough unseen comes to Emberwick, then a well stranger (in a copy: a trader) before the first cough; when the cough opens the outbreak the village's 'They say X brought it over the hills.' (or 'the trader') names the last to come, and is kept as wrong, never 'right, by accident', since the cough came with the first; the Chronicle's 'because' says so too.",
  base: 's1_w912',
  setup(api) {
    const { C } = api, v = api.village(), a = api.sick(v, 'cough');
    api.expect('a stranger came carrying the cough unseen', !!a && !!a.inc && a.inc.src[0] === 'x', a ? JSON.stringify(a.inc) : 'sent on');
    const e2 = api.incident(() => C.arrive(v, ...C.edge(v), 1)), ev2 = C.eventById(e2), b = ev2 && ev2.type === 'stranger' ? C.living(ev2.who[0]) : null;
    api.expect('a second stranger came, carrying nothing', !!b && !b.inc && !b.sick, b ? b.name : 'none');
    Object.assign(api.my, { v, a, b, sid: a.inc.s });
  },
  minutes: 0,
  check(api) {
    const { S, C } = api, { v, a, b, sid } = api.my;
    const open = (w, vid) => { const end = w.S.t + 4 * 24; let ob = null; while (w.S.t < end && !(ob = w.S.outbreaks.find((o) => o.v === vid && o.s === sid))) w.unwatched(60); return ob; };
    // (a copy, taken now, in which a trader stops there too, after the second stranger: the last to come)
    const c = api.copy();
    let et = 0; const k = c.luck((x) => { x.my.et = x.C.inc.trader(x.village(v.id)); }, (x) => x.C.eventById(x.my.et)?.type === 'trader', 40); if (k >= 0) et = c.my.et;
    const cob = et ? open(c, v.id) : null;
    const ob = open(api, v.id), e = ob && C.eventById(ob.ev), bc = e && C.sickBecause(e);
    return [
      ['the cough came with the first stranger', !!ob && ob.src[0] === 'x' && C.eventById(ob.src[1])?.who.includes(a.id), ob ? JSON.stringify(ob.src) : 'no outbreak'],
      ['the village blames the last to come', !!ob?.say && ob.say.k === 'stranger' && ob.say.ref === b.id && ob.say.text === `They say ${b.name} brought it over the hills.`, JSON.stringify(ob?.say)],
      ['and it is kept as wrong', !!ob?.say && ob.say.right === false, JSON.stringify(ob?.say)],
      ["the Chronicle's 'because' says the guess is wrong", !!bc?.say && bc.say.right === false && bc.lines[0].text.includes(a.name), JSON.stringify(bc)],
      ['a trader stopping there after them, blamed, is wrong too', !!cob?.say && cob.say.k === 'stranger' && cob.say.ref === 0 && cob.say.right === false, et ? JSON.stringify(cob?.say) : 'no trader came in 40 tries'],
      ['sick-say read it, and found nothing false', api.rule('sick-say').looks >= 1 && api.rule('sick-say').bad === 0, JSON.stringify(api.rule('sick-say'))],
    ];
  },
};
