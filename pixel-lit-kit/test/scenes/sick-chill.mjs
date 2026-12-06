// A chill opens the door to the cough: the same hour beside the same coughing stranger gives one still chilled twice the
// dose it gives them warm and well.
export default {
  name: 'sick-chill',
  about: 'sickness, chill and cough: two copies of one moment, a coughing stranger 1.2 m from a villager for an hour; in the copy where the villager is still chilled (p.chilled: a chill not five days gone) they are credited exactly twice the dose, and C.susc is twice.',
  base: 's1_w912',
  setup(api) {
    const v = api.village(), [hx, hz] = api.hearth(v), a = api.sick(v, 'cough', { now: 1 }), q = api.find('adult', { village: v.id, awake: true, f: (x) => !x.sick && !x.inc })[0];
    api.place(a, [hx + 10, hz + 6], { secs: 7200 }); api.place(q, [hx + 11.2, hz + 6], { secs: 7200 });
    api.needs(q, { food: 1, thirst: 1, rest: 1, warm: 1 }); delete q.chilled;
    Object.assign(api.my, { a, q, sid: a.sick.s });
  },
  minutes: 0,
  check(api) {
    const { a, q, sid } = api.my, run = (chilled) => {
      const c = api.copy(), cq = c.person(q.id), got = []; if (chilled) cq.chilled = c.S.t + 120;
      const s = c.S.ills.find((x) => x.id === sid), f = c.C.susc(cq, 'cough', s);
      c.C.sickRecs.push((k, o) => { if (k === 'credit' && o.q.id === q.id && o.s.id === sid) got.push(o.dose); });
      c.unwatched(61); return { f, got, d: got.reduce((x, y) => x + y, 0) };
    };
    const A = run(false), B = run(true);
    return [
      ['the warm one is credited in the hour', A.got.length > 0 && A.d > 0, JSON.stringify(A)],
      ['C.susc is twice when chilled', B.f === 2 * A.f, `${A.f} -> ${B.f}`],
      ['the chilled one is credited exactly twice the dose', B.got.length === A.got.length && Math.abs(B.d - 2 * A.d) <= 2e-6, `${A.d.toFixed(6)} -> ${B.d.toFixed(6)}`],
      ['from the stranger', a.sick?.s === sid, ''],
    ];
  },
};
