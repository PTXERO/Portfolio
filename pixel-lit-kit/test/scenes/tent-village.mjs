// A tent pitched and struck in a village of the second land (build 62): a household finds itself without a roof, so a
// tent is marked out for it and pitched (pegs driven, the canvas pulled up), and the household sleeps in it. Once the
// household is back under a roof (its own hut, standing empty, which it takes again at the morning round, or put back by
// the scene), the tent stands empty: it is marked to be struck, with the reason, and somebody pulls the pegs and rolls up
// the canvas.
export default {
  name: 'tent-village',
  about: 'canvas-why and the tent of a village: pitched for a household with no roof, lived in, then struck by hand when nobody sleeps in it any more, with the reason given.',
  base: 'g2seed7d150',
  at: 9,
  setup(api) {
    const S = api.w.S, C = api.w.C, v = api.village();
    api.clock(9.95);      // (the hour's own round lived while staging: the valley's bridge line of that hour was made before the checker watched its fords)
    const p = api.people((q) => q.village === v.id && q.age >= 18 && C.home(q) && C.home(q).kind === 'hut' && !q.sick)[0];
    const hut = p && C.home(p), fam = p ? C.household(p) : [];
    const my = Object.assign(api.my, { p: p ? p.id : 0, hut: hut ? hut.id : 0, tent: 0, pitchAct: 0, strikeAct: 0, livedIn: 0, back: 0, marked: '', struck: 0, built: '' });
    if (!p) return;
    for (const q of fam) q.home = 0;
    const at = C.chooseSite(p, v, 'tent'), b = at && C.raise(v, 'tent', at.x, at.z, false, { owner: p.id, why: 'for a household with no roof' });
    if (!b) return;
    my.tent = b.id; C.postJobs(v);
    api.each(() => {
      const tb = S.buildings.find((x) => x.id === my.tent);
      for (const q of api.people()) { const st = q.task && q.task.steps[q.task.i]; if (st && st[0] === 'do' && st[2] === 'pitch' && tb && tb.prog < 1) my.pitchAct++; if (st && st[0] === 'do' && st[2] === 'strike' && q.task.k !== 'far') my.strikeAct++; }
      if (tb && tb.prog >= 1 && C.home(p) === tb) my.livedIn++;
      if (tb && tb.strike && !my.marked) my.marked = tb.sw;
      if (!tb && my.livedIn && !my.struck) my.struck = S.t;
      // after a night in it, the household goes back under its own roof
      if (tb && tb.prog >= 1 && !my.back && my.livedIn > 360 * 6) { my.back = S.t; for (const q of fam) q.home = my.hut; }
      if (!my.built) { const e = S.events.find((x) => x.type === 'built' && /pitched a tent/.test(x.text)); if (e) my.built = e.text; }
    });
  },
  minutes: 2880,
  check(api) {
    const m = api.my;
    return [
      ['a household was put out of doors and a tent marked out for it', !!m.p && !!m.tent, `${m.p} tent ${m.tent}`],
      ['the tent was pitched, pegs driven (the pitch act)', m.pitchAct > 0 && /pitched a tent/.test(m.built), `${m.pitchAct} looks pitching; ${m.built}`],
      ['the household slept in it', m.livedIn > 0, `${m.livedIn} looks living in it`],
      ['once empty, it was marked to be struck with the reason (nobody sleeps in it, or the household moved under a roof)', /^nobody sleeps in it any more$|'s household moved into /.test(m.marked), m.marked || 'not marked'],
      ['somebody struck it, pegs pulled and canvas rolled (the strike act)', !!m.struck && m.strikeAct > 0, `${m.strikeAct} looks striking; struck ${m.struck ? api.clockText(m.struck) : 'never'}`],
      ['canvas-why read the reason, and found nothing false', api.rule('canvas-why').looks >= 1 && api.rule('canvas-why').bad === 0, JSON.stringify(api.rule('canvas-why'))],
    ];
  },
};
