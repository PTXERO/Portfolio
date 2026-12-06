// Carrying the dead of the spotted fever: lifting the body credits the bearer exactly touch x body (0.009 x 20 = 0.18), with
// the body as its source.
export default {
  name: 'sick-body',
  about: "sickness, the body route: a stranger who came with the spotted fever dies of it by the Emberwick fire; whoever takes the burial job is credited, at the lift, exactly touch x body = 0.18 of the fever's dose, with src ['b', the dead one's id, 'body'] (a bearer with nothing raising or lowering their susceptibility: fed, rested, warm, not grieving).",
  base: 's1_w912',
  setup(api) {
    const v = api.village(), [hx, hz] = api.hearth(v), a = api.sick(v, 'pox', { now: 1 });
    api.expect('a stranger came with the spotted fever', !!a && a.sick?.k === 'pox', a ? JSON.stringify(a.sick) : 'sent on');
    const sid = a.sick.s, log = api.sickLog();
    api.place(a, [hx + 9, hz + 4], { secs: 600 }); api.die(a, 'of the spotted fever');
    const body = api.S.bodies.find((b) => b.id === a.id);
    api.expect('the body carries the fever for five days', !!body?.ill && body.ill.s === sid, JSON.stringify(body));
    // (a bearer with no reason to catch it more or less easily: nobody's kin, fed, rested, warm)
    const bearer = api.find('adult', { village: v.id, awake: true, f: (q) => !q.th.some((t) => t[0] === 'grief') && !q.sick && !q.inc })[0];
    api.needs(bearer, { food: 1, thirst: 1, rest: 1, warm: 1 }); bearer.hungry = 0; delete bearer.chilled;
    api.place(bearer, [hx + 7, hz + 3], { secs: 60 });
    api.expect(`${bearer.name} takes the burial job`, api.job(bearer, `bury ${a.name}`), api.brief(bearer));
    Object.assign(api.my, { v, a, sid, bearer, log, susc0: api.C.susc(bearer, 'pox', api.S.ills.find((s) => s.id === sid)) });
  },
  minutes: 20,
  check(api) {
    const { a, sid, bearer, log, susc0 } = api.my, mine = log.filter((r) => r.k === 'credit' && r.q === bearer.id && r.s === sid);
    const first = mine[0];
    return [
      ['the bearer lifted the body', mine.length > 0, `${mine.length} credits; ${api.brief(bearer)}`],
      ["the bearer's susceptibility is plain 1", susc0 === 1, String(susc0)],
      ['the lift credits exactly 0.18', !!first && first.dose === 0.18, first ? String(first.dose) : ''],
      ["its source is the body: ['b', id, 'body']", !!first && first.src[0] === 'b' && first.src[1] === a.id && first.how === 'body', first ? JSON.stringify(first.src) : ''],
      ['nobody else was credited from the body', log.filter((r) => r.k === 'credit' && r.how === 'body' && r.q !== bearer.id).length === 0, ''],
    ];
  },
};
