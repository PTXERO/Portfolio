// A courtship that fades (build 34): two begin walking out together, then one cools toward the other, and the
// courtship ends, written once with its reason; no wedding follows.
export default {
  name: 'court-fade',
  about: 'court-begun, court-ended: Roren and Gada of Emberwick, fond of each other (staged: six fond talks behind them), begin walking out together; three days on Gada\'s regard for her is staged to fall away (as a quarrel or a slight would leave it), and at the day\'s end the courtship is ended, written once, saying who cooled toward whom; they are not promised or wed, and the story tells the courtship to its end',
  base: 's1_w912',
  at: 21.75,
  setup(api) {
    const S = api.S, C = api.C, r = api.person('Roren'), g = api.person('Gada');
    api.like(r, g, 0.5); api.like(g, r, 0.48);
    r.rel[g.id].c = 6; g.rel[r.id].c = 6;
    const st = { court0: (S.courts || []).length, cooled: -1 };
    api.at(1, () => {
      const c = () => (S.courts || [])[st.court0];
      for (let d = 0; d < 20 && !c(); d++) api.lived(24 * 60);
      if (!c()) return;
      api.lived(3 * 24 * 60);
      if (c().end) return;
      api.like(g, r, 0.1); st.cooled = S.t;
      for (let d = 0; d < 3 && !c().end; d++) api.lived(24 * 60);
    });
    Object.assign(api.my, { r, g, st });
  },
  minutes: 2,
  check(api) {
    const { r, g, st } = api.my, S = api.S, c = (S.courts || [])[st.court0], ends = api.events('courtend');
    const both = (e) => e.who && e.who.includes(r.id) && e.who.includes(g.id), end = ends.filter(both);
    return [
      ['they began walking out together', !!c && api.events('court').some((e) => e.id === c.ev), c ? `begun ${c.t}` : 'no courtship'],
      ['his regard was let fall three days on', st.cooled > 0, String(st.cooled)],
      ['the courtship ended, written once, saying he cooled toward her', !!c && c.end === 'cooled' && end.length === 1 && end[0].id === c.endEv && [`${r.name} and ${g.name}`, `${g.name} and ${r.name}`].some((n) => end[0].text === `${n} are no longer walking out together: ${g.name} has cooled toward ${r.name}.`) && (end[0].because || []).includes(c.ev), end.map((e) => e.text).join(' | ') || 'no ending'],
      ['neither courts any longer; not promised, not wed', !r.court && !g.court && !r.betrothed && !g.betrothed && r.spouse !== g.id, `${r.court} ${g.court} ${r.betrothed} ${g.betrothed}`],
      ['court-begun and court-ended read it, and found nothing false', api.rule('court-begun').looks >= 1 && api.rule('court-ended').looks >= 1 && api.rule('court-begun').bad + api.rule('court-ended').bad === 0, JSON.stringify([api.rule('court-begun'), api.rule('court-ended')].map((x) => [x.looks, x.bad, x.subs]))],
    ];
  },
};
