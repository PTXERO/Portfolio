// The true chain in words, where it names the dead or a cook a second time: "she" or "he" as they were, and their name
// again where "he" or "she" could as well be the one who fell ill (both men, or both women).
export default {
  name: 'sick-chain-words',
  about: "sickness, the chain's words (sick-chain): a stranger who came with the spotted fever dies in a fall by the Emberwick fire; one villager of the other sex and one of the same sex fall ill from the body ('... carried the body of X, who had the spotted fever when she (he) died.' / '... when X died.'); a villager with the flux cooks the pot, and one of the other sex and one of the same sex fall ill from it ('... ate from the pot that K cooked while she (he) had the flux.' / '... while K had the flux.'); each line reads so, and sick-chain finds nothing false.",
  base: 's1_w912',
  setup(api) {
    const { S, C } = api, v = api.village(), [hx, hz] = api.hearth(v);
    const a = api.sick(v, 'pox', { now: 1 });
    api.expect('a stranger came with the spotted fever', !!a && a.sick?.k === 'pox', a ? JSON.stringify(a.sick) : 'sent on');
    const sid = a.sick.s;
    api.place(a, [hx + 9, hz + 4], { secs: 600 }); api.die(a, 'in a fall');
    const well = (q) => !q.sick && !q.inc;
    const folk = api.find('adult', { village: v.id, f: well });
    const other = folk.find((q) => q.sex !== a.sex), same = folk.find((q) => q.sex === a.sex);
    api.expect('two villagers, one of each sex beside the dead', !!other && !!same, `${other?.name}, ${same?.name}`);
    const lines = {};
    for (const [k, q] of [['body-other', other], ['body-same', same]]) { C.onset(q, { s: sid, src: ['b', a.id, 'body'], how: 'body' }); lines[k] = { q, why: C.sickWhy(q, q.sick) }; }
    // (the pot: a cook with the flux, and two who ate from it)
    const fs = C.fluxStrain(), rest = folk.filter((q) => q !== other && q !== same), cook = rest[0];
    C.onset(cook, { s: fs.id, src: ['w', Math.round(v.x), Math.round(v.z), 'village', v.id], how: 'water' }); v.potFoul = [cook.id, Math.round(S.t)];
    const po = rest.find((q) => q !== cook && q.sex !== cook.sex), ps = rest.find((q) => q !== cook && q.sex === cook.sex);
    api.expect('a cook, and one of each sex to eat from the pot', !!cook && !!po && !!ps, `${cook?.name}, ${po?.name}, ${ps?.name}`);
    for (const [k, q] of [['pot-other', po], ['pot-same', ps]]) { C.onset(q, { s: fs.id, src: ['f', cook.id, 'pot'], how: 'pot' }); lines[k] = { q, why: C.sickWhy(q, q.sick) }; }
    Object.assign(api.my, { a, cook, lines });
  },
  minutes: 1,
  check(api) {
    const { a, cook, lines } = api.my, she = (x) => (x.sex === 'f' ? 'she' : 'he'), L = (k) => lines[k]?.why || '';
    const want = {
      'body-other': `${lines['body-other'].q.name} carried the body of ${a.name}, who had the spotted fever when ${she(a)} died.`,
      'body-same': `${lines['body-same'].q.name} carried the body of ${a.name}, who had the spotted fever when ${a.name} died.`,
      'pot-other': `${lines['pot-other'].q.name} ate from the pot that ${cook.name} cooked while ${she(cook)} had the flux.`,
      'pot-same': `${lines['pot-same'].q.name} ate from the pot that ${cook.name} cooked while ${cook.name} had the flux.`,
    };
    return [
      ...Object.keys(want).map((k) => [`${k}: "${want[k]}"`, L(k) === want[k], L(k)]),
      ['sick-chain read the four lines and found nothing false', api.rule('sick-chain').looks >= 4 && api.rule('sick-chain').bad === 0, JSON.stringify(api.rule('sick-chain'))],
    ];
  },
};
