// A war, from the raids that begin it to the offer of peace that ends it (build 33).
export default {
  name: 'war-peace',
  about: 'war-begun, war-raid, war-why, war-ended: hungry Emberwick, at odds with well-fed Foxholt, sends two of its people to take food from Foxholt\'s store in one night: the second raid begins a war, written once and true to both raids; Foxholt keeps watch over its store at war; a month and more with no raid or blow, Emberwick fed again, one of them carries food to the other\'s store as an offer of peace, and it ends the war (the story the page tells of it: test/saga/ST3.cjs).',
  base: 's1_w912',
  at: 21.75,
  setup(api) {
    const [em, fox] = [api.village(1367), api.village(2341)], S = api.S, C = api.C;
    em.rel[fox.id] = -0.7; fox.rel[em.id] = -0.7;
    api.store(fox, { food: 600 }); api.famine(em);
    // two of Emberwick, awake and well, sent for Foxholt's food one after the other; Foxholt's people asleep at home
    const [a, b] = api.find('adult', { village: em, f: (q) => !q.sick && !q.wounds?.length });
    for (const q of api.find('any', { village: fox })) if (C.home(q)) api.place(q, 'asleep');
    const label = `take food from ${fox.name}`, asked = [api.job(a, label)];
    const st = { asked, wars0: (S.wars || []).length, watch: null, days: -1 };
    api.each(() => { if (st.asked.length === 1 && api.events('raid').length === 1) st.asked.push(api.job(b, label)); });
    // three hours on: Emberwick fed again; then lived on a day at a time with a look every three minutes (the checker's
    // hooks read each raid, blow, morning round and offer as it happens), Foxholt's watch read at its first night, until the
    // war ends or fifty days have gone
    api.at(180, () => {
      api.store(em, { food: 6000 });
      api.lived(20 * 60);                                              // (to the next evening: who keeps watch at Foxholt)
      C.postJobs(fox); st.watch = fox.jobs.find((j) => j.label === 'keep watch over the store') || null;
      const w = () => (S.wars || [])[st.wars0];
      for (let d = 0; d < 50 && w() && !w().t1; d++) { api.lived(24 * 60); }
      st.days = w() && w().t1 ? (w().t1 - w().t) / 24 : -1;
    });
    Object.assign(api.my, { em, fox, a, b, st });
  },
  minutes: 181,
  check(api) {
    const { em, fox, a, st } = api.my, S = api.S, C = api.C, w = (S.wars || [])[st.wars0], raids = api.events('raid'), wl = api.events('war'), ends = api.events('peace').filter((e) => e.d && e.d.war);
    return [
      [`${a.name} of ${em.name} went for ${fox.name}'s food`, st.asked[0] === true, String(st.asked)],
      ['two raids that night, and the second began a war, written once', raids.length >= 2 && wl.length === 1 && !!w && w.a === em.id && w.b === fox.id && w.ev === wl[0].id, `${raids.length} raids; ${wl.map((e) => e.text).join(' | ')}`],
      ['every raid between them from the war on is part of it', raids.every((e) => e.d && e.d.war === (w && w.id)), raids.map((e) => `${e.id}:${e.d && e.d.war}`).join(' ')],
      [`${fox.name} keeps watch over its store at war`, !!st.watch && /we are at war with Emberwick/.test(st.watch.why), st.watch ? st.watch.why : 'no watch posted'],
      ['a month and more after the last raid, one of them carried food to the other\'s store as an offer of peace, and it ended the war', !!w && w.end === 'peace' && ends.length === 1 && [em.id, fox.id].includes(C.anyone(ends[0].who[0])?.village) && C.anyone(ends[0].who[0]).village !== ends[0].v && st.days >= 30 && st.days < 50, `${w ? `${w.end} after ${st.days.toFixed(1)} days` : 'no war'}; ${ends.map((e) => e.text).join(' | ')}`],
      ['their regard for each other risen over nought', (em.rel[fox.id] ?? 0) > 0.05 && (fox.rel[em.id] ?? 0) > 0.05, `${(em.rel[fox.id] ?? 0).toFixed(2)} ${(fox.rel[em.id] ?? 0).toFixed(2)}`],
      ['war-begun and war-ended read it, and found nothing false', api.rule('war-begun').looks === 1 && api.rule('war-ended').looks === 1 && api.rule('war-begun').bad + api.rule('war-ended').bad === 0, JSON.stringify([api.rule('war-begun'), api.rule('war-ended')].map((r) => [r.looks, r.bad, r.subs]))],
      ['war-raid read each raid, and found nothing false', api.rule('war-raid').looks >= 2 && api.rule('war-raid').bad === 0, JSON.stringify(api.rule('war-raid'))],
      ['war-why read the watch or the offer, and found nothing false', api.rule('war-why').looks >= 1 && api.rule('war-why').bad === 0, JSON.stringify(api.rule('war-why'))],
    ];
  },
};
