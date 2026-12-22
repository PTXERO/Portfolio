// Emberwick: who is who to whom, as one compact message (build 59). Read from the world as it stands and from what each
// person keeps of another (p.rel[id]: the regard, where bad blood began and what has moved it since, what made a
// friendship and what has warmed it since: sim.js like); nothing is written. The shared valley's server sends it
// (server/src/valley.js, GET /v/shared/ties), and the valley page makes the same message from its own world
// (demo/valley/ties.js), the shared valley's or one's own.
//
//   ties(sim, { person: id })   one person's ties: them, everyone they are tied to, and the ties among those
//   ties(sim, { village: id })  a whole village
//   ties(sim, {})               the whole valley
//
// The message: { v: 2, t: <the hour now>, scope: ['person', id] | ['village', id] | ['valley'],
//   villages: [[id, name]], fams: [family name], why: [reason names],
//   nodes: [[id, name, famIdx, villageIdx, age, female (0|1), skin (0-6), hair (0-6, 7 grey, 8 red), cloth (0-11)]],
//   edges: [[a, b, kind, rAB, rBA, why, since, more, trend, lastWhy, lastAt, lastMore, older]],
//   others: [[id, name]] (people a reason names who are not among the nodes), tales: [[id, title]] }
// kind 0 husband and wife, 1 parent (a is b's mother or father), 2 brother or sister, 3 friend (a's regard for b over
// 30, a directed tie: a mutual friendship is two), 4 grudge (a's regard for b under -30, held by a against b). Regards are
// -100..100. Hours are the world's (S.t); 0 is "not on record". Trailing zeros are left off an edge.
//   kin: since is the wedding's hour or the younger's birth.
//   grudge: why is how the bad blood began, since when, more the person, tale or place it names (place: 1 at the fire,
//     2 at their work, 3 at a telling); trend 0 holds, 1 cooling, 2 getting worse (as sim.story.grudges reads it);
//     lastWhy, lastAt, lastMore what last moved it.
//   friend: why is what made it a friendship, since when, more the person or place it names (place as above, 4 at play,
//     5 in passing; for 'nursed' 1 ill, 2 hurt); trend is how many times the latest of what warmed it since happened in a
//     row, lastWhy, lastAt, lastMore that latest; older the ones before it, [[why, at, more, n]], the oldest first.
// Nothing about a visitor is in it: villagers only.
export const WHY = ['none', 'words', 'blows', 'tale', 'boast', 'grudge', 'slight', 'blame', 'thief', 'side', 'badmouth', 'heard', 'caught',
  'peace', 'sorry', 'forgiven', 'tended', 'tend', 'work', 'wolf', 'time', 'talk', 'nursed', 'nurse', 'walk', 'wed', 'truth', 'house', 'old', 'moot', 'mooted', 'gift', 'gifted', 'pardon', 'pardoned'];
export const PLACE = ['', 'f', 'w', 't', 'p', 'x'];
export const KINDS = ['partner', 'parent', 'sibling', 'friend', 'grudge'];
const CODE = new Map(WHY.map((w, i) => [w, i]));
const SKIN_N = 7, HAIR_N = 7, CLOTH_N = 12, ELDER = 55, BAD = -0.3, FR = 0.3, QUIET = 240, RECENT = 720;
const famCol = (name) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h) % CLOTH_N; };
const r100 = (a) => Math.round((a ?? 0) * 100);
const hr = (t) => (t == null ? 0 : Math.round(t * 100) / 100);
const trim = (e) => { while (e.length > 5 && (e[e.length - 1] === 0 || e[e.length - 1] == null)) e.pop(); return e; };
const PLACED = new Set(['words', 'talk']), WHO = new Set(['side', 'badmouth', 'heard', 'caught', 'peace']), TALES = new Set(['tale', 'boast', 'grudge', 'slight']);

export function ties(sim, scope = {}) {
  const S = sim.S, C = sim.C, T = S.t, kin = (a, b) => C.kin(a, b) || C.kin(b, a);      // (both ways: C.kin(a, b) misses a's child where a's own parents are not on record)
  const living = S.people.filter((p) => !p.gone), byId = new Map(living.map((p) => [p.id, p]));
  // who is in it
  let folk, sc;
  if (scope.person != null) {
    const me = byId.get(+scope.person); if (!me) return null;
    const set = new Set([me.id]);
    for (const q of living) if (q !== me && (tied(me, q) || tied(q, me))) set.add(q.id);
    folk = living.filter((p) => set.has(p.id)); sc = ['person', me.id];
  } else if (scope.village != null) { folk = living.filter((p) => p.village === +scope.village); sc = ['village', +scope.village]; }
  else { folk = living; sc = ['valley']; }
  function tied(p, q) {
    if (p.spouse === q.id || q.mother === p.id || q.father === p.id || p.mother === q.id || p.father === q.id || (kin(p, q))) return true;
    const r = p.rel[q.id]; return !!r && (r.a > FR || r.a < BAD);
  }
  const ids = new Set(folk.map((p) => p.id));
  const fams = [], famIx = new Map(), vills = [], villIx = new Map();
  const fi = (f) => { if (!famIx.has(f)) { famIx.set(f, fams.length); fams.push(f); } return famIx.get(f); };
  const vi = (id) => { if (!villIx.has(id)) { villIx.set(id, vills.length); vills.push([id, S.villages.find((v) => v.id === id)?.name || '?']); } return villIx.get(id); };
  const nodes = folk.map((p) => { const g = p.g || {};
    return [p.id, p.name, fi(p.family), vi(p.village), Math.floor(p.age), p.sex === 'f' ? 1 : 0, Math.min(SKIN_N - 1, Math.floor((g.skin ?? 0.5) * SKIN_N)),
      p.age > ELDER ? 7 : g.red > 0.88 ? 8 : Math.min(HAIR_N - 1, Math.floor((g.hair ?? 0.5) * HAIR_N)), famCol(p.family)]; });
  // reasons may name others, and tales
  const others = new Map(), tales = new Map();
  const named = (id) => { if (!id || ids.has(id) || others.has(id)) return; const q = sim.person ? sim.person(id) : byId.get(id); if (q) others.set(id, q.name); };
  const ref = (how, more) => {
    if (PLACED.has(how)) return Math.max(0, PLACE.indexOf(more || ''));
    if (TALES.has(how)) { const t = more && S.tales.find((x) => x.id === more); if (t) tales.set(t.id, C.title ? C.title(t) : (t.title || t.name || 'a tale')); return more || 0; }
    if (WHO.has(how)) { named(more); return more || 0; }
    if (how === 'nursed') return more || 0;
    return 0;
  };
  const code = (h) => CODE.get(h) ?? 0;
  // kin: husband and wife, parent and child, brother and sister (by the record of each)
  const edges = [];
  const wedT = new Map(); for (const e of S.events) if (e.type === 'wedding' && e.who && e.who.length >= 2) wedT.set(Math.min(e.who[0], e.who[1]) + ':' + Math.max(e.who[0], e.who[1]), e.t);
  for (let i = 0; i < folk.length; i++) for (let j = i + 1; j < folk.length; j++) {
    const p = folk[i], q = folk[j], ab = r100(p.rel[q.id]?.a), ba = r100(q.rel[p.id]?.a);
    if (p.spouse === q.id) edges.push(trim([p.id, q.id, 0, ab, ba, 0, hr(wedT.get(Math.min(p.id, q.id) + ':' + Math.max(p.id, q.id)))]));
    else if (q.mother === p.id || q.father === p.id) edges.push(trim([p.id, q.id, 1, ab, ba, 0, hr(q.born > 0 ? q.born : 0)]));
    else if (p.mother === q.id || p.father === q.id) edges.push(trim([q.id, p.id, 1, ba, ab, 0, hr(p.born > 0 ? p.born : 0)]));
    else if (kin(p, q)) edges.push(trim([p.id, q.id, 2, ab, ba, 0, hr(Math.max(p.born, q.born, 0))]));
  }
  // friends and grudges: each as one holds it
  for (const p of folk) for (const k in p.rel) {
    const q = byId.get(+k); if (!q || !ids.has(q.id)) continue;
    const r = p.rel[k], ba = r100(q.rel[p.id]?.a);
    if (r.a > FR && !(kin(p, q) || p.spouse === q.id)) {
      const b = r.goodWhy, L = r.fWhy || [], last = L[L.length - 1];
      const e = [p.id, q.id, 3, r100(r.a), ba, b ? code(b[1]) : 0, b ? hr(b[0]) : 0, b ? ref(b[1], b[3]) : 0, last ? last[3] : 0, last ? code(last[1]) : 0, last ? hr(last[0]) : 0, last ? ref(last[1], last[2]) : 0];
      if (L.length > 1) e.push(L.slice(0, -1).map((f) => [code(f[1]), hr(f[0]), ref(f[1], f[2]), f[3]]));
      edges.push(trim(e));
    } else if (r.a < BAD) {
      const b = r.badWhy, g = r.gWhy, last = g && g[g.length - 1];
      let trend = 0, lc = 0, lat = 0, lm = 0;
      if (last && last[1] !== 'time' && T - last[0] < RECENT) { trend = last[3] > 0 ? 1 : 2; lc = code(last[1]); lat = hr(last[0]); lm = ref(last[1], last[4]); }
      else if (T - (r.tr ?? -1e9) >= QUIET) { trend = 1; lc = code('time'); lat = hr(r.tr); }
      edges.push(trim([p.id, q.id, 4, r100(r.a), ba, b ? code(b[1]) : 0, b ? hr(b[0]) : 0, b ? ref(b[1], b[3]) : 0, trend, lc, lat, lm]));
    }
  }
  return { v: 2, t: hr(T), scope: sc, villages: vills, fams, why: WHY, nodes, edges, others: [...others], tales: [...tales] };
}

// ---- the words (one source: sim.story.friends and the valley page both say them) ---------------------------------------
// What made or warmed a friendship, as a clause, P0 the one whose regard it is, Q0 the other; n times in a row; nameOf
// names a person by id (null if none is on record). Place as kept: 'f' at the fire, 'w' at their work, 't' at a telling,
// 'p' at play, 'x' in passing ('' elsewhere).
const FAT = { f: ' at the fire', w: ' at their work', t: ' at a telling', x: ' in passing', '': '' };
export function warmWords(how, more, P0, Q0, n = 1, nameOf = () => null) {
  const many = n > 1, times = many ? (n === 2 ? ' twice' : ` ${n} times`) : '';
  switch (how) {
    case 'talk': return more === 'p' ? `they played together${times}` : more === 'w' ? `they got on at their work${times}` : more === 'x' ? (many ? `they had ${n} friendly words in passing` : 'they had a friendly word in passing')
      : many ? `they had ${n} good talks${FAT[more] ?? ''}` : `they had a good talk${FAT[more] ?? ''}`;
    case 'nursed': return `${Q0} saw to ${P0} when ${P0} was ${more === 1 ? 'ill' : more === 2 ? 'hurt' : 'ill or hurt'}${times}`;
    case 'nurse': return `${P0} saw to ${Q0} when ${Q0} was ill or hurt${times}`;
    case 'wolf': return `they stood together against the wolves${times}`;
    case 'peace': return `${nameOf(more) || 'someone'} made peace between them at the fire`;
    case 'sorry': return `${Q0} said sorry for their fight, and ${P0} took it`;
    case 'forgiven': return `${P0} said sorry for their fight, and ${Q0} took it`;
    case 'gift': return `${Q0} brought ${P0} a gift of berries to mend a grudge, and ${P0} took them`;
    case 'gifted': return `${P0} brought ${Q0} a gift of berries to mend a grudge, and ${Q0} took them`;
    case 'pardon': return `${Q0} said sorry for how a grudge began, and ${P0} took it`;
    case 'pardoned': return `${P0} said sorry for how a grudge began, and ${Q0} took it`;
    case 'walk': return `they walked out together${times}`;
    case 'wed': return 'they were wed';
    case 'truth': return `the truth came out that ${Q0} had not stolen from the store`;
    case 'house': return 'they came to the valley as one household';
    default: return null;
  }
}
