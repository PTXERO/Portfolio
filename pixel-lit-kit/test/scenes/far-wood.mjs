// Past the rim (build 60): the trees within easy reach of the village are all cut, so two of its people pack food and
// walk out over the rim to look at the land; they look over the pieces as they go (the fog parts: each piece they see is
// remembered, and by whom), sleep rough by a fire when the light goes, and come home to tell of the wood they found at
// the fire. Once it is told, the pile is short and there is still no grown tree within reach, so the village sends a
// handcart out to that wood: a tree felled past the rim, loaded, and the logs brought home to the pile.
export default {
  name: 'far-wood',
  about: 'far-scout, far-told, farfell-why and far-said: a scouting trip out past the rim (packs, the pieces seen, a camp for the night, home and told), then a wood trip on a handcart to the wood it found, each line held to what happened.',
  base: 'g2seed7d150',
  at: 9,
  setup(api) {
    const S = api.w.S, C = api.w.C, v = api.village();
    // every grown tree in the valley is cut (the woodcutters have had them all): none stands within easy reach
    for (const t of S.trees) if (!t.stump) { t.stump = S.t; t.age = 0; t.rot = 1; }
    C.treeRev++;
    api.clock(9.95);      // (the hour's own round lived while staging: the valley's bridge line of that hour was made before the checker watched its fords)
    for (const q of api.people()) api.needs(q, { food: 1, thirst: 1, rest: 1, warm: 1 });
    v.farAt = -1e9; C.farDaily(v);
    const trip = (S.trips || []).find((t) => t.kind === 'far' && t.v === v.id);
    const log = [], my = Object.assign(api.my, { trip: trip ? trip.id : 0, v: v.id, log, wood0: 0, carts: 0, past: 0, slept: 0, posted: 0 });
    api.each(() => {
      const t = (S.trips || []).find((x) => x.id === my.trip);
      log.push({ t: S.t, st: t ? t.st : '', seen: t ? t.seen.length : 0, camps: t ? t.camps.length : 0, known: Object.keys(S.far?.pc || {}).length, wood: v.stock.wood });
      for (const q of api.people()) {
        if (q.far && (q.x < 0 || q.z < 0 || q.x > S.N || q.z > S.N)) my.past++;
        if (q.far && q.asleep) my.slept++;
        if (q.carry && (q.carry[0] === 'cart' || q.carry[0] === 'sledge')) my.carts = Math.max(my.carts, 1 + (q.carry[1] > 0 ? 1 : 0));
      }
      // once told: the pile is short, so wood is wanted (a cart goes out only for want of it)
      if (t && t.st === 'fdone' && !my.posted) { my.posted = S.t; v.stock.wood = Math.min(v.stock.wood, 6); my.wood0 = v.stock.wood; C.postJobs(v); }
    });
  },
  minutes: 6000,      // (build 62: a cart caught past the rim by the dark pitches a tent by its load and comes home the next morning)
  check(api) {
    const { trip, log, wood0, carts, past, slept, posted } = api.my, S = api.w.S, t = (S.trips || []).find((x) => x.id === trip);
    const out = log.find((l) => l.st === 'fout'), told = log.find((l) => l.st === 'fdone'), last = log[log.length - 1];
    const fe = S.events.filter((e) => e.type === 'farwood');
    return [
      ['a scouting trip was set going for want of wood within reach', !!t && t.why.some((r) => r[0] === 'wood'), t ? t.why.map((r) => r[1]).join('; ') : 'no trip'],
      ['the scouts walked out past the rim', !!out && past > 0, `${past} looks past the rim`],
      ['the fog parted: pieces past the rim were seen and are remembered', !!t && t.seen.length >= 6 && last.known >= t.seen.length, t ? `${t.seen.length} pieces seen, ${last.known} known` : ''],
      ['they made camp and slept rough out there', !!t && t.camps.length >= 1 && slept > 0, t ? `${t.camps.length} camps, ${slept} looks asleep past the rim` : ''],
      ['they came home and told of it at the fire', !!told, told ? `told at ${api.clockText(told.t)} (day ${Math.floor(told.t / 24)})` : `the trip is ${t ? t.st : 'gone'}`],
      ['a handcart went out to the wood they found, and its logs came home', !!posted && carts >= 2 && fe.length >= 1 && last.wood > wood0, `cart seen ${carts ? (carts > 1 ? 'loaded' : 'empty') : 'never'}; ${fe.map((e) => e.text).join(' / ')}; pile ${wood0} -> ${Math.floor(last.wood)}`],
      ['far-went read the setting out, and found nothing false', api.rule('far-went').looks >= 1 && api.rule('far-went').bad === 0, JSON.stringify(api.rule('far-went'))],
      ['far-told read the telling, and found nothing false', api.rule('far-told').looks >= 1 && api.rule('far-told').bad === 0, JSON.stringify(api.rule('far-told'))],
      ['farfell-why read the cart\'s reason, and found nothing false', api.rule('farfell-why').looks >= 1 && api.rule('farfell-why').bad === 0, JSON.stringify(api.rule('farfell-why'))],
      ['far-said read the lines out there, and found nothing false', api.rule('far-said').looks >= 3 && api.rule('far-said').bad === 0, JSON.stringify(api.rule('far-said'))],
    ];
  },
};
