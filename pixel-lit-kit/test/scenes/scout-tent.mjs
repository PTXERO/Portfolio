// A scout's night in a tent (build 62): the trees within easy reach of the village are all cut, so two of its people pack
// food and walk out over the rim to scout. When the light goes past the rim they make camp: a fire, a tent pitched by it
// (a few pegs driven, the canvas pulled up) for the reason the night came on that day and that far out, food from the
// pack, and sleep in the tent; at first light the tent is struck and rolled, and they scout on.
export default {
  name: 'scout-tent',
  about: 'tent-why, tent-said and far-said: a night out on a scouting trip past the rim, the tent pitched with its reason, slept in, and struck at first light, each line held to what happened.',
  base: 'g2seed7d150',
  at: 9,
  setup(api) {
    const S = api.w.S, C = api.w.C, v = api.village();
    for (const t of S.trees) if (!t.stump) { t.stump = S.t; t.age = 0; t.rot = 1; }
    C.treeRev++;
    api.clock(9.95);
    for (const q of api.people()) api.needs(q, { food: 1, thirst: 1, rest: 1, warm: 1 });
    v.farAt = -1e9; C.farDaily(v);
    const trip = (S.trips || []).find((t) => t.kind === 'far' && t.v === v.id);
    const my = Object.assign(api.my, { trip: trip ? trip.id : 0, tents: {}, pitched: 0, asleep: 0, struck: 0, acts: {}, notes: [] });
    api.each(() => {
      const t = (S.trips || []).find((x) => x.id === my.trip), now = new Set();
      for (const tn of S.far?.tents || []) { if (tn.k !== 'scout') continue; now.add(tn.id); if (!my.tents[tn.id]) { my.tents[tn.id] = { why: tn.why, by: tn.by, t: S.t }; my.pitched++; } }
      for (const id of Object.keys(my.tents)) if (!now.has(+id) && !my.tents[id].gone) { my.tents[id].gone = S.t; my.struck++; }
      for (const q of api.people()) {
        if (!t || !t.by.includes(q.id)) continue;
        if (q.asleep && /^Asleep in a tent, out past the rim/.test(q.say || '')) my.asleep++;
        const st = q.task && q.task.steps[q.task.i]; if (st && st[0] === 'do' && (st[2] === 'pitch' || st[2] === 'strike')) my.acts[st[2]] = (my.acts[st[2]] || 0) + 1;
        for (const m of q.mind.slice(-3)) if (/^(?:Pitched|Struck) the tent|^Pitched a tent/.test(m[1]) && !my.notes.includes(`${q.name}: ${m[1]}`)) my.notes.push(`${q.name}: ${m[1]}`);
      }
    });
  },
  minutes: 1800,
  check(api) {
    const { trip, tents, pitched, asleep, struck, acts, notes } = api.my, S = api.w.S, t = (S.trips || []).find((x) => x.id === trip);
    const whys = Object.values(tents).map((x) => x.why);
    return [
      ['a scouting trip went out past the rim', !!t, t ? t.why.map((r) => r[1]).join('; ') : 'no trip'],
      ['each scout pitched a tent when the night came on, driving the pegs', pitched >= 1 && (acts.pitch || 0) > 0, `${pitched} tents; ${acts.pitch || 0} looks pitching`],
      ['each tent kept its reason: the night came on, which day out, how far past the rim', whys.length >= 1 && whys.every((w) => /^the night came on the \S+ day out from .+, (?:just|a short walk|a long walk) past the rim$/.test(w)), whys.join(' / ')],
      ['the pitcher wrote it down: "Pitched a tent: ..."', notes.some((n) => /: Pitched a tent: the night came on/.test(n)), notes.join(' / ')],
      ['they slept in the tents', asleep > 0, `${asleep} looks asleep in a tent`],
      ['the tents were struck at first light and rolled up', struck >= 1 && (acts.strike || 0) > 0 && notes.some((n) => /Struck the tent and rolled it up/.test(n)), `${struck} struck; ${acts.strike || 0} looks striking`],
      ['tent-why read the reasons, and found nothing false', api.rule('tent-why').looks >= 1 && api.rule('tent-why').bad === 0, JSON.stringify(api.rule('tent-why'))],
      ['tent-said read the lines, and found nothing false', api.rule('tent-said').looks >= 1 && api.rule('tent-said').bad === 0, JSON.stringify(api.rule('tent-said'))],
      ['far-said read the lines out there (asleep in a tent among them), and found nothing false', api.rule('far-said').looks >= 1 && api.rule('far-said').bad === 0, JSON.stringify(api.rule('far-said'))],
    ];
  },
};
