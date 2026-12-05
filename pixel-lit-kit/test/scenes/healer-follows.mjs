// A healer sent to a hurt person who then walks off: goes to where they are now, and tends them there.
export default {
  name: 'healer-follows',
  about: 'heal-reach: a healer goes to where the patient is when they get there, follows one who walked off after the healer set out, and the tending takes effect only beside them.',
  base: 7,
  walk: [5, 5],
  setup(api) {
    const v = api.village(), [hx, hz] = api.hearth(v), healer = api.one('healer'), q = api.find('adult', { not: [healer] })[0];
    api.place(q, [hx + 6, hz + 2], { secs: 1800 }); api.place(healer, [hx - 14, hz - 6]);
    api.wound(q, 0.6, 'in a fall'); api.C.postJobs(v);
    api.needs(healer, { food: 1, thirst: 1, rest: 1, warm: 1 });
    // (a fresh village has its fire to ring first: the healer's job is set going as choosing it would)
    api.expect('the healer sets out to tend the hurt one', api.choose(healer, `tend ${q.name}`) || api.job(healer, `tend ${q.name}`), `${api.brief(healer)}; ${api.why(healer).map((r) => r[0]).join(', ')}`);
    const was = api.pos(q);
    // (walks off a few strides after the healer has set out: to a spot this.walk m from where they were)
    const [dx, dz] = this.walk; api.at(0.1, () => api.send(q, [hx + 6 + dx, hz + 2 + dz], { secs: 1800, say: 'Going to sit by the trees.' }));
    // (where both are at the instant the tending takes effect: the sim's FX.heal, watched as the checker watches it)
    const st = { tended: null }, heal = api.C.FX.heal;
    api.C.FX.heal = (p, id, ...rest) => { const at = { gap: api.dist(p, q), q: api.pos(q) }, r = heal(p, id, ...rest); if (id === q.id && !st.tended && api.thought(q, `${healer.name} came and saw to me.`)) st.tended = at; return r; };
    Object.assign(api.my, { healer, q, was, st });
  },
  minutes: 30,
  check(api) {
    const { healer, q, was } = api.my, t = api.my.st.tended;
    return [
      ['the patient is tended', !!t, api.mind(q).map((e) => e.text).join(' / ')],
      ['tended where they went, not where they were', !!t && api.dist(t.q, was) > 5, t ? `${api.dist(t.q, was).toFixed(1)} m from where they were hurt` : ''],
      ['the healer was beside them when it took effect', !!t && t.gap < 2.5, t ? `${t.gap.toFixed(1)} m` : ''],
      ['heal-reach was read', api.rule('heal-reach').looks > 0, JSON.stringify(api.rule('heal-reach'))],
    ];
  },
};
