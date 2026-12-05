// The pot: two hungry people who both saw a bowl of stew left in it; the nearer takes it, the other finds it empty.
export default {
  name: 'pot',
  about: 'bowl-pot: "Taking a bowl from the pot." is said only by one who takes a bowl that is there; one who comes to the pot after it is emptied says "The pot is empty." and goes on to the store.',
  base: 7,
  setup(api) {
    const v = api.village(), [hx, hz] = api.hearth(v), [a, b] = api.find('adult');
    api.pot(v, 1); api.store(v, { food: 400 });
    api.place(a, [hx + 2.5, hz + 0.5]); api.place(b, [hx + 14, hz + 3]);
    for (const p of [a, b]) { api.needs(p, { food: 0.15, thirst: 1, rest: 1, warm: 1 }); api.C.look(p, v, true); }
    api.expect('the nearer one chooses to eat', api.choose(a, 'eat'), api.why(a).map((r) => r[0]).join(', '));
    api.expect('the farther one chooses to eat', api.choose(b, 'eat'), api.why(b).map((r) => r[0]).join(', '));
    Object.assign(api.my, { a, b, v });
  },
  minutes: 4,
  check(api) {
    const { a, b, v } = api.my, bowl = 'Taking a bowl from the pot.';
    const aTook = api.said(a, bowl), bTook = api.said(b, bowl), bEmpty = api.thought(b, 'The pot is empty.');
    return [
      ['the nearer one takes the bowl and says so', !!aTook, api.lines(a).map((l) => l.say).join(' / ')],
      ['the farther one never says it takes a bowl from the empty pot', !bTook, api.lines(b).map((l) => l.say).join(' / ')],
      ['the farther one finds the pot empty and says so', !!bEmpty, api.mind(b).map((e) => e.text).join(' / ')],
      ['the pot is empty at the end', v.stock.stew < 1, `stew ${v.stock.stew}`],
      ['bowl-pot was read', api.rule('bowl-pot').looks > 0, JSON.stringify(api.rule('bowl-pot'))],
    ];
  },
};
