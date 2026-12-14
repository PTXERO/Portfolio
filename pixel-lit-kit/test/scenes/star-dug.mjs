// A star falls near the village at night and is dug out in steps (build 57): the lump stays where it fell, in the world
// and on the ground the picture draws from, until the moment it is lifted; the ring is dug, then the lump worked loose,
// each taking its time; the one digging is called away half way (near midnight: they go to bed, and it waits for the
// morning) and the digging is taken up again from where it got to, not begun again; then it is lifted and carried to the fire.
export default {
  name: 'star-dug',
  about: 'star-dig: a fallen star\'s lump is freed in steps that take their time (dig, work loose, lift), stays where it fell until it is lifted, keeps how far the digging got when the digger is called away (o.dug), and is finished from there and carried to the forge.',
  base: 7,
  at: 23,
  setup(api) {
    const v = api.village(), [hx, hz] = api.hearth(v), folk = api.find('adult');
    // (where it comes down, let fall on a copy first: the sim moves a star onto open ground)
    const f = api.w.fork(); f.god('star', hx + 30, hz + 2); const at = f.S.events.filter((e) => e.type === 'starfall').pop(), sx = at.x + 0.5, sz = at.z + 0.5;
    const [finder, ...rest] = folk;
    finder.g.nerve = 1; api.place(finder, [sx - 12, sz], { secs: 3600, act: 'idle' }); api.needs(finder, { food: 1, thirst: 1, rest: 1, warm: 1 });
    for (const q of rest) if (!q.asleep) api.place(q, 'asleep');
    api.star(at.x, at.z);
    const S = api.w.S, node = S.nodes.find((o) => o.star && o.hand), log = [];
    const my = Object.assign(api.my, { node: node && node.id, spot: [sx, sz], fell: S.t, log, called: null, redug: 0 });
    api.each(() => {
      const n = S.nodes.find((o) => o.id === my.node), carrier = api.people().find((q) => q.carry && q.carry[0] === 'star');
      log.push({ t: S.t, here: !!n, dug: n ? n.dug || 0 : -1, carried: carrier ? carrier.id : 0, star: v.stock.star || 0 });
      // half way (the ring dug), the one at it is called away for a while: somebody must take it up from there
      if (n && n.dug === 1 && !my.called) { const q = api.person(n.by); if (q) { my.called = { id: q.id, t: S.t }; api.plan(q, 'idle', [['do', 300, 'idle']], 'Called away a moment.'); } }
      for (const q of api.people()) if (n && (n.dug || 0) >= 1 && q.say === 'Digging the earth back from round the lump of sky-iron.') my.redug++;
    });
  },
  minutes: 900,
  check(api) {
    const { node, log, fell, called, redug } = api.my, first = (f) => log.find(f), H = 1;
    const d1 = first((l) => l.dug >= 1), d2 = first((l) => l.dug >= 2), gone = first((l) => !l.here), carried = first((l) => l.carried), inn = first((l) => l.star >= 1);
    const lastHere = [...log].reverse().find((l) => l.here), r = api.rule('star-dig'), STAR = api.w.C.STAR;
    return [
      ['a lump fell, and the finder set out to dig it', !!node && log.length > 0 && log[0].here, `node ${node}`],
      ['the lump is in the world until it is lifted: never gone before it is loose, never gone and back', !!d2 && !!gone && gone.t >= d2.t && log.slice(log.indexOf(gone)).every((l) => !l.here), d2 && gone ? `loose at ${(d2.t - fell).toFixed(2)} h, lifted at ${(gone.t - fell).toFixed(2)} h` : 'not freed'],
      ['the ring took its time (the dig, at least)', !!d1 && d1.t - fell >= STAR.dig / 3600 * H, d1 ? `${((d1.t - fell) * 60).toFixed(0)} min after it fell (the work: ${STAR.dig / 60} min)` : 'never dug'],
      ['working it loose took its time, after the ring', !!d1 && !!d2 && d2.t - d1.t >= STAR.loose / 3600 * H, d1 && d2 ? `${((d2.t - d1.t) * 60).toFixed(0)} min (the work: ${STAR.loose / 60} min)` : ''],
      ['the one digging was called away half way, and the ring was not dug again', !!called && redug === 0, called ? `${api.person(called.id)?.name} called away; ${redug} looks of somebody digging the ring again` : 'nobody called away'],
      ['lifted only once loose, carried, then set down at the fire', !!gone && !!carried && carried.t <= gone.t + 0.01 && !!inn && inn.t >= gone.t, inn ? `in at ${(inn.t - fell).toFixed(2)} h` : 'never reached the fire'],
      ['the lump was on the ground the look before it was lifted', !!lastHere && lastHere.dug >= 2, lastHere ? `dug ${lastHere.dug}` : ''],
      ['star-dig read each stage and the lift, and found nothing false', r.looks >= 3 && r.bad === 0, JSON.stringify(r)],
    ];
  },
};
