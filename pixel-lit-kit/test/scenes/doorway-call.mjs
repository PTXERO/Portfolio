// One indoors makes up their mind to call on a friend at the friend's home, with the friend standing just outside their door.
export default {
  name: 'doorway-call',
  about: 'call-in-sight: one sitting indoors who thinks of calling on a friend sets out for the friend\'s home even when the friend is standing at ease 2.5 m outside their own door, in plain sight the moment they step out (the choice is weighed as from indoors, where nobody is seen; once out, half a minute later, they see the friend and go over: "Going over to X.").',
  base: 's1_w912',
  at: 12.6,
  known: 'medium 1: a call on a friend in plain sight from the doorway (weighed indoors, where nobody is seen, and set going without a look as they step out)',
  setup(api) {
    api.weather('clear', { temp: 18, hold: true });
    const v = api.village(1367), [p, f] = ['Veya', 'Kelen'].map(api.person), hm = api.home(p), d = api.door(hm);
    api.needs(p, { food: 0.9, thirst: 0.9, rest: 0.9, warm: 0.9, social: 0.95 });
    api.place(f, [d[0] + 1.5, d[1] + 2], { secs: 1800, act: 'idle' });
    api.place(p, 'indoors', { secs: 30 });
    const out = { inSight: api.dist(f, d), called: api.choose(p, `call on ${f.name}`) };
    Object.assign(api.my, { p, f, out, why: api.why(p)[0] });
  },
  minutes: 2,
  check(api) {
    const { p, f, out, why } = api.my;
    return [
      [`${f.name} stood at ease ${out.inSight.toFixed(1)} m outside ${p.name}'s door`, out.inSight < 3, ''],
      [`${p.name} did not set out to call on ${f.name} at ${f.name}'s home (but went over to them, or did something else)`, !out.called, why ? `${why[0]} · ${why[2]}` : '', 'known'],
      ['call-in-sight read the choice (made in setup, so read here), and found nothing false', api.rule('call-in-sight').looks > 0 && api.rule('call-in-sight').bad === 0, JSON.stringify(api.rule('call-in-sight'))],
    ];
  },
};
