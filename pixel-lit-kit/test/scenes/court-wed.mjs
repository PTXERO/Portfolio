// A courtship that leads to a wedding (build 34): two who could court, fond of each other, come to like each other over
// their talks, walk out together (down to the water, or to sit by the fire), and are wed only after it.
export default {
  name: 'court-wed',
  about: 'court-note, court-begun, wed-courted, court-why: Roren and Gada of Emberwick, unwed and fond of each other (staged: six fond talks behind them), have their seventh and begin walking out together, written once with the places their talks were had; they walk out together twice or more on days they choose to, and are promised and wed only after it; the wedding hangs on the courtship, and the story folds the two into one',
  base: 's1_w912',
  at: 21.75,
  setup(api) {
    const S = api.S, C = api.C, r = api.person('Roren'), g = api.person('Gada');
    api.like(r, g, 0.5); api.like(g, r, 0.48);
    r.rel[g.id].c = 6; g.rel[r.id].c = 6;
    const st = { court0: (S.courts || []).length, days: -1 };
    // lived on a day at a time (the checker's look every three minutes) until the two are wed, or sixty days have gone
    api.at(1, () => {
      const wed = () => r.spouse === g.id;
      for (let d = 0; d < 60 && !wed(); d++) api.lived(24 * 60);
      st.days = wed() ? d0(S, st) : -1;
    });
    const d0 = (S, s) => { const c = (S.courts || [])[s.court0]; return c && c.t1 ? (c.t1 - c.t) / 24 : -1; };
    Object.assign(api.my, { r, g, st });
  },
  minutes: 2,
  check(api) {
    const { r, g, st } = api.my, S = api.S, c = (S.courts || [])[st.court0], begun = api.events('court'), weds = api.events('wedding'), ends = api.events('courtend');
    const both = (e) => e.who && e.who.includes(r.id) && e.who.includes(g.id);
    const wed = weds.find(both);
    return [
      ['their seventh fond talk began a courtship between them, written once', !!c && [c.a, c.b].sort().join() === [r.id, g.id].sort().join() && begun.filter(both).length === 1 && begun.find(both).id === c.ev, begun.map((e) => e.text).join(' | ')],
      ['the courtship line says where they came to like each other', !!c && /walking out together: they came to like each other (working side by side|sitting at the fire|over a tale told at the fire|talking together)/.test(begun.find(both)?.text || ''), begun.find(both)?.text || '-'],
      ['they walked out together twice or more before they were promised', !!c && c.walks >= 2, c ? `${c.walks} walks` : 'no courtship'],
      ['they were wed, and the wedding hangs on the courtship', !!wed && !!c && wed.d && wed.d.court === c.id && (wed.because || []).includes(c.ev) && c.end === 'wed' && r.spouse === g.id, wed ? `${wed.text} ${JSON.stringify(wed.d)} because ${wed.because}` : 'no wedding'],
      ['the courtship lasted a week or more before the wedding', st.days >= 7, `${st.days.toFixed?.(1)} days`],
      ['no ending line for it: it ended in the wedding', !ends.some(both), ends.map((e) => e.text).join(' | ') || 'none'],
      ['court-note read their talks, and found nothing false', api.rule('court-note').looks >= 1 && api.rule('court-note').bad === 0, JSON.stringify(api.rule('court-note'))],
      ['court-begun and wed-courted read it, and found nothing false', api.rule('court-begun').looks >= 1 && api.rule('wed-courted').looks >= 1 && api.rule('court-begun').bad + api.rule('wed-courted').bad === 0, JSON.stringify([api.rule('court-begun'), api.rule('wed-courted')].map((x) => [x.looks, x.bad, x.subs]))],
      ['court-why read each walk out, and found nothing false', api.rule('court-why').looks >= 2 && api.rule('court-why').bad === 0, JSON.stringify(api.rule('court-why'))],
    ];
  },
};
