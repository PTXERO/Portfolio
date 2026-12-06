// An outbreak opens with its first case, is kept while anyone has it or carries it unseen, ends a week after the last first
// fever, and is named when it was big: each step a Chronicle entry with its true cause, and its count true.
export default {
  name: 'sick-outbreak',
  about: "sickness, outbreaks: a stranger carrying the cough (unseen for a day) comes to Emberwick; the first case opens an outbreak ('The cough has come to Emberwick: ...' with what they say), cases follow by real contact, and when nobody has it or carries it and a week has passed since the last first fever it ends ('The cough has left Emberwick. N fell ill ...'), named when big (n >= 8 and >= 40% of the village, or 3 dead). sick-cause, sick-chain and sick-say read it all.",
  base: 's1_w912',
  setup(api) {
    const v = api.village(), a = api.sick(v, 'cough');
    api.expect('a stranger came carrying the cough unseen', !!a && !!a.inc && a.inc.src[0] === 'x', a ? JSON.stringify(a.inc) : 'sent on');
    Object.assign(api.my, { v, a, pop0: v.pop });
  },
  minutes: 0,
  check(api) {
    const { S } = api, { v, a } = api.my, t0 = S.t;
    // (lived on unwatched, an hour a step, until the outbreak's end is written or 80 days: the checker reads every entry)
    let ob = null;
    while (S.t < t0 + 80 * 24) { api.unwatched(60); ob = S.outbreaks.find((o) => o.v === v.id && o.s === a.inc?.s) || S.outbreaks.find((o) => o.v === v.id && o.first === a.id) || ob; if (ob && ob.t1) break; }
    const open = ob && S.events.find((e) => e.id === ob.ev), end = ob && S.events.find((e) => e.id === ob.end);
    const big = !!ob && (ob.dead >= 3 || (ob.n >= 8 && ob.n >= 0.4 * ob.pop0)), m = end && end.text.match(/\. (\d+) fell ill(?: and (\d+) died|, and (all lived|none died of it))\.(?: They call it (.+)\.)?$/);
    const rows = ob?.cases || [];
    return [
      ['the first case opened an outbreak, its entry naming the cough and who has it', !!open && open.type === 'sick' && open.text.startsWith(`The cough has come to ${v.name}: ${a.name} has it. They say `), open ? open.text : JSON.stringify(ob)],
      ["its cause on record is the stranger's coming", !!open && open.d?.src?.[0] === 'x' && S.events.find((e) => e.id === open.d.src[1])?.type === 'stranger', open ? JSON.stringify(open.d.src) : ''],
      ['it spread by real contact (cases after the first, each with a person, body or water as source)', rows.length > 1 && rows.slice(1).every((r) => ['p', 'b', 'w', 'k'].includes(r[1]?.[0])), `${rows.length} cases: ${rows.map((r) => r[2]).join(', ')}`],
      ['it ended, a week or more after the last first fever, nobody left with it', !!ob?.t1 && ob.t1 - ob.last >= 7 * 24 && !S.people.some((p) => !p.gone && (p.sick?.s === ob.s || p.inc?.s === ob.s)), ob ? `t0 ${ob.t0.toFixed(0)} last ${ob.last.toFixed(0)} t1 ${ob.t1}` : 'no outbreak'],
      ['the end entry gives the true count', !!m && +m[1] === ob.n && (m[2] ? +m[2] === ob.dead : ob.dead === 0), end ? `${end.text} (n ${ob.n}, dead ${ob.dead}, other ${ob.other})` : ''],
      ['big, it is named, and only then', !!m && (big ? !!m[4] && m[4] === ob.name : !m[4]), `${big ? 'big' : 'not big'}: n ${ob?.n} of ${ob?.pop0}; name ${ob?.name || '-'}`],
      ['sick-cause, sick-chain and sick-say read it', api.rule('sick-cause').looks >= 2 && api.rule('sick-chain').looks >= 1 && api.rule('sick-say').looks >= 1, ['sick-cause', 'sick-chain', 'sick-say'].map((k) => `${k} ${api.rule(k).looks}/${api.rule(k).bad}`).join(', ')],
    ];
  },
};
