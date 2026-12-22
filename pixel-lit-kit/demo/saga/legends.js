// Emberwick Saga: legends. A tale is not something a village has. It is something each person carries in
// their own head, the way they heard it. It moves from one person to the next by being told, and every
// telling is one person choosing which tale, to whom and why, and now and then changing it for a reason
// of their own. Those who were there can set a teller right. When the last of them is dead, nobody can.
//   tale.truth      what happened: who, how many, whom, where
//   tale.vers[i]    one way of telling it: who first told it so, when, why, and out of which other way (.from)
//   person.lore[id] = [which way they tell it, when they last heard or told it, times heard, from whom, how many
//                      mouths it had come through (0: they were there), times they have told it themselves,
//                      when they were last set right in front of everyone]
//   person.fill, village.fed   how many tales a person, or a fire, has had lately. There are only so many
//                      evenings, so tales compete for them, and the plain ones are let lie
import { rnd, pick, chance, between, best, dist, clamp, SEASONS, givenName } from './world.js?b=71';
import { DAY, YEAR, ADULT, ELDER, WALKS } from './clock.js?b=71';

const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
// (in words up to a hundred, as people say them: "twenty-one others", never "21 others" beside "twenty others")
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export const num = (n) => WORD[n] ?? (Number.isInteger(n) && n > 20 && n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? `-${WORD[n % 10]}` : '') : n === 100 ? 'a hundred' : String(n));
const LADDER = [1, 2, 3, 5, 7, 9, 12, 20, 40, 100];                  // the numbers stories like
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ORD = ['', '', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
const died = (f) => (/fever|cough|flux|chill|spotted|wound-rot/.test(f.x) ? 'sick' : /hunger/.test(f.x) ? 'store' : /cold/.test(f.x) ? 'fire' : /wolf/.test(f.x) ? 'watch' : /lightning/.test(f.x) ? 'sky' : /birth/.test(f.x) ? 'children' : /old age|sleep/.test(f.x) ? 'years' : 'alone');

// Every kind of tale: what it is called, what is said to have happened, whether it has a number that can grow (n),
// the lesson people draw from it, the feast it can become and the name its hero can earn. whole: the whole
// village lived through it. old: it is older than anyone living and came in over the hills (its starting number).
const KIND = {
  wolfkill: { title: (f) => `${f.name} and the ${f.n === 1 ? 'Wolf' : 'Wolves'}`, deed: (f, at) => `${f.name} stood against the pack${at} and killed ${f.n === 1 ? 'a wolf' : `${num(f.n)} wolves`}`, n: 1, moral: 'watch', fest: (f) => `${f.name}'s Night`, epithet: 'Wolfsbane' },
  founding: { title: (f) => `The First Fire of ${f.x}`, deed: (f) => `${f.name} led ${num(f.n)} souls over the hills and lit the first fire of ${f.x}`, n: 1, moral: 'together', fest: () => 'First Fire', epithet: 'the Founder', whole: 1 },
  fire: { title: () => 'The Great Fire', deed: (f, at) => `the great fire${at} burned ${num(f.n)} trees to ash`, n: 1, moral: 'embers' },
  death: { title: (f) => `The Death of ${f.name}`, deed: (f, at) => `${f.name} ${f.x}${at}`, moral: died },
  gift: { title: (f) => `${f.name}'s Gift`, deed: (f) => `${f.name} carried ${f.n === 1 ? 'a load' : `${num(f.n)} loads`} of food to starving ${f.x}`, n: 1, moral: 'neighbour', fest: () => 'the Giving', epithet: 'the Generous' },
  starfall: { title: (f) => `${f.name}'s Star`, deed: (f, at) => `a star fell${at} and ${f.name} was the first to lay a hand on it`, moral: 'sky', fest: () => 'Star Night', epithet: 'Starfinder' },
  wronged: { title: (f) => `The Wronging of ${f.name}`, deed: (f) => (f.n > 1 ? `${f.name} was blamed ${f.n === 2 ? 'twice' : `${num(f.n)} times`} over for thefts that others had done` : `${f.name} was blamed for a theft that ${f.x} had done`), moral: 'blame', epithet: 'the Wronged', whole: 1 },
  rescue: { title: (f) => `${f.name} in the Flames`, deed: (f, at) => `${f.name} walked into the flames${at} and carried out ${f.x}`, moral: 'embers', epithet: 'Firewalker' },
  pest: { title: (f) => cap(f.x), deed: (f) => `${f.x} came to ${f.y} and took ${num(f.n)}`, n: 1, moral: 'sick', whole: 1 },
  healing: { title: (f) => `${f.name}'s Vigil`, deed: (f) => `${f.name} sat ${num(f.n)} nights with ${f.x} and would not let the fever win`, n: 1, moral: 'sick', epithet: 'Kindhand' },
  feud: { title: (f) => `The Quarrel of ${f.name} and ${f.x}`, deed: (f, at) => `the people of ${f.name} and ${f.x} came to blows${at}`, moral: 'words', whole: 1 },
  winter: { title: (f) => `The Hungry Winter of ${f.x}`, deed: (f) => `the hungry winter took ${num(f.n)} from ${f.x}`, n: 1, moral: 'store', whole: 1 },
  carving: { title: (f) => `${f.name} and the Stone`, deed: (f) => `${f.name} cut the story of ${f.x} into the standing stone`, moral: 'years', epithet: 'the Carver' },
  stranger: { title: (f) => `How ${f.name} Came to ${f.x}`, deed: (f) => `${f.name} came out of the wild with nothing and was given a place at the fire of ${f.x}`, moral: 'stranger', fest: () => 'Open Door', whole: 1 },
  firstborn: { title: (f) => `The First-Born of ${f.x}`, deed: (f) => `${f.name} was the first child born by the fire of ${f.x}`, moral: 'children', whole: 1 },
  wedding: { title: (f) => `The Wedding of ${f.name} and ${f.x}`, deed: (f) => `${f.name} and ${f.x} were the first to be wed by the fire of ${f.y}`, moral: 'wed', whole: 1 },
  // (build 65, the second land: the first common work raised, and the settlement a Hamlet by it: works.js)
  raising: { title: (f) => `The Raising of the ${f.y} at ${f.x}`, deed: (f) => `${f.name}${f.n > 1 ? ` and ${num(f.n - 1)} other${f.n > 2 ? 's' : ''}` : ''} raised the ${f.y.toLowerCase()} of ${f.x}, and ${f.x} became a ${f.y === 'Hall' || f.y === 'Net Loft' || f.y === 'Shearing Barn' ? 'village' : 'hamlet'}`, n: 1, moral: 'together', fest: () => 'Raising Day', whole: 1 },
  harvest: { title: (f) => `The First Harvest of ${f.x}`, deed: (f) => `the first corn of ${f.x} was cut, ${f.y}`, moral: 'bread', fest: () => 'Harvest Home', whole: 1 },
  emberpot: { title: () => 'The Ember in the Pot', deed: (f) => `when the old village drowned, ${f.name} carried the fire over the hills in a clay pot and did not let it die for ${num(f.n)} nights`, n: 1, moral: 'fire', old: 9, tone: 'wonder' },
  stag: { title: () => 'The White Stag', deed: (f) => `${f.name} followed a white stag for ${num(f.n)} days, and where it lay down the corn was growing wild`, n: 1, moral: 'follow', old: 3, tone: 'wonder' },
  longwinter: { title: () => 'The Long Winter', deed: (f) => `a winter came that was ${num(f.n)} moons long, and ${f.name} kept a whole village alive on bark and patience`, n: 1, moral: 'store', old: 5, tone: 'sorrow' },
  wolfshare: { title: () => 'The Wolf\'s Share', deed: (f) => `${f.name} left half a kill for a starving wolf, and for ${num(f.n)} years no wolf came near that house`, n: 1, moral: 'share', old: 7, tone: 'wonder' },
  riverbride: { title: () => 'The River Bride', deed: (f) => `${f.name} walked singing into the river so that it would spare the rest, and the fish have run thick ever since`, moral: 'river', old: 1, tone: 'sorrow' },
  brothers: { title: () => 'The Two Brothers', deed: (f) => `the brothers ${f.name} and ${f.x} quarrelled over one field for ${num(f.n)} years, and both went hungry beside it`, n: 1, moral: 'words', old: 3, tone: 'sorrow' },
  bearwinter: { title: () => 'The Bear\'s Winter', deed: (f) => `${f.name} slept a whole winter through in a bear's den, and woke knowing where every root and berry grew`, moral: 'wild', old: 1, tone: 'wonder' },
  saltroad: { title: () => 'The Salt Road', deed: (f) => `${f.name} walked ${num(f.n)} days to the sea and came home with salt enough for a whole village`, n: 1, moral: 'far', old: 7, tone: 'glory' },
  firstseed: { title: () => 'The First Seed', deed: (f) => `${f.name} took a handful of seed from the birds and would not eat it through ${f.n === 1 ? 'a hungry spring' : `${num(f.n)} hungry springs`}, and every field there is came out of that hand`, n: 1, moral: 'seed', old: 1, tone: 'wonder' },
  starblade: { title: (f) => `${f.x}, the Star Blade`, deed: (f) => `${f.name} beat a blade out of a fallen star at the fire of ${f.y}, and named it ${f.x}`, moral: 'sky', epithet: 'Starsmith' },       // (build 40: a smith's work on sky-iron a god sent)
  starknife: { title: () => 'The Star Knife', deed: (f) => `${f.name} beat a knife out of a fallen star, and it never once needed whetting`, moral: 'sky', old: 1, tone: 'wonder' },
};
const OLD = Object.keys(KIND).filter((k) => KIND[k].old);
export const MORAL = {
  watch: 'Sleep lightly, and keep a watch.', together: 'A fire shared is a village.', embers: 'Never turn your back on an ember.', alone: 'Nobody should go out alone.',
  neighbour: 'Feed your neighbour and you feed yourself.', sky: 'Mind what falls from the sky.', blame: 'Be slow to blame.', sick: 'Nobody should be left to be sick alone.',
  words: 'Hard words outlive the ones who said them.', store: 'Fill the store before the frost.', stranger: 'Feed the stranger first and ask the name after.',
  children: 'A village is counted in its children.', wed: 'Every fire wants a wedding.', bread: 'Sow more than you need.', fire: 'Never let the fire go out.',
  follow: 'Follow what you do not understand.', share: 'Leave the wolf its share.', river: 'The river gives nothing for nothing.', years: 'A long life is its own tale.',
  wild: 'The wild feeds whoever learns it.', far: 'What you lack is somewhere, if you will walk for it.', seed: 'Never eat the seed corn.',
};
// What tellers add: [the words, is it a wonder (the kind a doubter leaves out), the only kinds of tale it suits].
const MOTIF = {
  branch: ['with nothing but a burning branch', 0, 'wolfkill rescue'], slept: ['while the whole village slept', 0, 'wolfkill healing rescue'], noboast: ['and did not boast of it after', 0, 'wolfkill gift healing rescue saltroad'], snow: ['though the snow lay waist deep', 0, 'wolfkill gift healing founding rescue saltroad'], feared: ['and the wolves have feared that name since', 1, 'wolfkill'],
  nine: ['and the fire burned low for nine nights', 1, 'death winter feud wronged riverbride longwinter brothers harvest'], quiet: ['and the river ran quiet that day', 1, 'death feud wronged riverbride fire'], nobird: ['and no bird sang till spring', 1], warned: ['as the old ones had warned'],
  stagled: ['guided by a white stag', 1, 'founding stranger emberpot saltroad'], stars: ['and the stars stood still to watch', 1], song: ['as an old song had promised', 1], warm: ['and the ground was warm for a year after', 1, 'starfall founding starknife emberpot stag firstseed'],
  luck: ['by luck more than courage'], others: ['though others did the most of it'], thanked: ['and was thanked for it more than enough'], alone: ['with no one to help'],
};
const suits = (m, kind) => !MOTIF[m][2] || MOTIF[m][2].split(' ').includes(kind);
// What may be added to a tale of this kind and colour. A tale of glory that nothing plainer suits gathers wonders instead.
const additions = (kind, tone, have, wonder) => { const fit = (list) => list.filter((m) => suits(m, kind) && !have.includes(m)), own = wonder ? [] : fit(TONE[tone]); return own.length ? own : fit(TONE.wonder); };
const TONE = { glory: ['branch', 'slept', 'noboast', 'snow', 'feared'], sorrow: ['nine', 'quiet', 'nobird', 'warned'], wonder: ['stagled', 'stars', 'song', 'warm'] }, SLIGHT = ['luck', 'others', 'thanked'];
const BEFORE = { 'and the wolves have feared that name since': 'feared', 'with nothing but a burning branch': 'branch', 'while the whole village slept': 'slept', 'and did not boast of it after': 'noboast', 'though the snow was waist-deep': 'snow', 'and the fire burned low for nine nights': 'nine', 'and the river ran quiet that day': 'quiet', 'and no bird sang till spring': 'nobird', 'which the elders had warned of': 'warned', 'guided by a white stag': 'stagled', 'and the stars stood still to watch': 'stars', 'as an old song had promised': 'song', 'and the ground was warm for a year after': 'warm' };
// Why a teller changed it, as the page says it.
export const MOTIVE = { forgot: 'misremembering', bigger: 'to make it worth the hearing', flourish: 'to make it finer', pride: 'out of family pride', grudge: 'out of a grudge', moral: 'so that it would teach something', children: 'for the children', doubt: 'not believing it', boast: 'to look the better for it', fame: 'because a famous name draws deeds to it', brief: 'passing it on in a few words', abroad: 'as it is told elsewhere', old: '' };
export const STAGE = { news: 'fresh news', tale: 'in living memory', legend: 'legend', myth: 'myth', stone: 'only in stone', lost: 'lost' };
const LEISURE = new Set(['social', 'idle', 'warm', 'play', 'feast', 'listen']), SETTLED = new Set([...LEISURE, 'eat', 'tell']);

export function installLegends(C) {
  const S = C.S, FX = C.FX, { emit, calendar, village, placeAt } = C;
  if (S.loreRev == null) S.loreRev = 0;
  const index = new Map();
  const taleOf = (id) => { let t = index.get(id); if (!t || t.id !== id) { index.clear(); for (const x of S.tales) index.set(x.id, x); t = index.get(id); } return t || null; };
  const F = (tale, i) => (i && tale.vers[i] ? tale.vers[i].f : tale.truth);
  const base = (tale) => KIND[tale.kind].title(tale.truth);
  // What a tale is called. When the same kind of thing has happened before under the same name, this one is the second of them.
  const title = (tale) => {
    const b = base(tale), n = tale.nth || 1; if (n < 2) return b;
    if (tale.kind === 'death') return `${b} the Younger`;
    const ord = ORD[n] || `${n}th`, i = b.indexOf("'s ");
    return b.startsWith('The ') ? `The ${ord} ${b.slice(4)}` : i > 0 ? `${b.slice(0, i + 3)}${ord} ${b.slice(i + 3)}` : `${b}, the ${ord}`;
  };
  const lessonOf = (tale, f) => { const m = KIND[tale.kind].moral; return typeof m === 'function' ? m(f) : m; };
  const motif = (m) => (m.startsWith('kin:') ? `as the ${m.slice(4)}s always have` : MOTIF[m] ? MOTIF[m][0] : m);
  // One way of telling it, in words. Once nobody is left who saw it, it is told as hearsay.
  function taleText(tale, ver = 0, plain = false) {
    const f = F(tale, ver); let s = KIND[tale.kind].deed(f, f.where ? ` at ${f.where}` : ''); for (const m of f.m) s += ', ' + motif(m);
    const open = plain ? '' : tale.far ? 'Long ago, they say, ' : tale.stage === 'legend' ? 'They say that ' : tale.stage === 'myth' ? 'It is told that ' : '';
    return (open ? open + s : cap(s)) + '.' + (f.moral ? ' ' + MORAL[f.moral] : '');
  }
  const copyF = (f) => ({ name: f.name, hero: f.hero, n: f.n, x: f.x, y: f.y, where: f.where, m: f.m.slice(), moral: f.moral });
  const facts = (a, b) => a.name === b.name && a.hero === b.hero && a.n === b.n && a.x === b.x && a.y === b.y;
  const sameF = (a, b) => facts(a, b) && a.where === b.where && a.moral === b.moral && a.m.join('|') === b.m.join('|');
  // A new way of telling it, unless somebody already tells it exactly so.
  function derive(tale, from, by, why, note, g) {
    for (let i = 0; i < tale.vers.length; i++) if (sameF(F(tale, i), g)) return i;
    tale.vers.push({ i: tale.vers.length, from, by, t: S.t, why, note, f: g }); return tale.vers.length - 1;
  }
  const blank = (o) => ({ ev: 0, tone: 'glory', t: S.t, v: null, stage: 'news', vers: [{ i: 0, from: -1, by: 0, t: S.t, why: '', note: '' }], stone: {}, told: {}, at: {}, seen: [], ...o });
  const known = (p) => { for (const k in p.lore) return true; return false; };
  // Someone takes a tale into their head. Nothing is pushed out to make room: a tale goes only by going unheard for years (legendsDaily).
  const learn = (q, id, entry) => { q.lore[id] = entry; };
  // How full of tales somebody is: every tale sat through adds one, and it drains by half every day and a half.
  const fill = (q) => (q.fill ? q.fill[0] * Math.pow(0.5, (S.t - q.fill[1]) / 48) : 0);
  // The same for a whole fire: how many tales it has had lately. However many tellers a village has, there are only so many evenings.
  const fed = (v) => (v.fed ? v.fed[0] * Math.pow(0.5, (S.t - v.fed[1]) / 48) : 0);

  // --- a tale begins: those who were there carry it away as it was ---------------------------
  function newTale(e, o) {
    const hero = o.hero ?? e.who[0] ?? null, hp = hero ? C.anyone(hero) : null, place = e.x != null ? placeAt(e.x, e.z, 2) : null;
    const tale = blank({ id: S.next++, ev: e.id, kind: o.kind, tone: o.tone || 'glory', v: e.v, truth: { name: o.name ?? (hp ? hp.name : ''), hero, n: o.n ?? 1, x: o.x ?? '', y: o.y ?? '', where: place ? place.name : '', m: [], moral: '' } });
    const b = base(tale), n = S.tales.reduce((c, x) => c + (base(x) === b ? 1 : 0), 0); if (n) tale.nth = n + 1;
    S.tales.push(tale); witness(tale, e, o); S.loreRev++; return tale;
  }
  function witness(tale, e, o) {
    const ids = new Set(tale.seen), add = (p) => { if (p && !p.gone && p.age >= 4) ids.add(p.id); };
    for (const id of e.who) add(C.living(id));
    if (e.x != null) for (const q of S.people) if (!q.gone && !q.in && !q.asleep && dist(C.locate(q).x, q.z, e.x, e.z) < (o.all ? 80 : 14)) add(q);
    for (const id of [...(KIND[tale.kind].whole && e.v != null ? [e.v] : []), ...(o.also || [])]) { const v = village(id); if (v) for (const q of C.members(v)) add(q); }
    for (const id of ids) { const q = C.living(id); if (!q) continue; const L = q.lore[tale.id]; if (L) { L[4] = 0; L[1] = S.t; } else q.lore[tale.id] = [0, S.t, 1, 0, 0, 0]; }
    tale.seen = [...ids];
    // Those who only heard: a village sent word at once, and where hardly anyone saw it, whoever the village looks to and the nearest kin.
    const src = tale.seen[0] || 0, told = (q) => { if (q && !q.gone && q.age >= 7 && !q.lore[tale.id]) learn(q, tale.id, [0, S.t, 1, src, 1, 0]); };
    for (const id of o.heard || []) { const v = village(id); if (v) for (const q of C.members(v)) told(q); }
    if (tale.seen.length < 2 && e.v != null) { const v = village(e.v), hp = tale.truth.hero ? C.anyone(tale.truth.hero) : null; if (v) told(C.living(v.head)); if (hp) for (const id of [hp.spouse, hp.mother, hp.father, ...(hp.kids || [])]) told(C.living(id)); }
    // Word of a death goes round the whole village by nightfall. So does anything else that would otherwise be known to nobody.
    const v = e.v != null ? village(e.v) : null;
    if (v && (tale.kind === 'death' || !S.people.some((q) => !q.gone && q.lore[tale.id]))) for (const q of C.members(v)) told(q);
  }
  // The same thing done again by the same hand: the tale grows by one, in every mouth.
  C.again = (kind, hero, e, within = 0) => {
    const t = S.tales.find((x) => x.kind === kind && x.truth.hero === hero && !x.lost && (!within || S.t - x.t < within)); if (!t) return null;
    t.truth.n++; for (let i = 1; i < t.vers.length; i++) t.vers[i].f.n++;
    const ev = S.events.find((x) => x.id === e); if (ev) witness(t, ev, {});
    S.loreRev++; return t;
  };
  // Others who do the same deed in the same cause do not each get a tale of their own. They were there when it was done, and can say so.
  C.joined = (kind, vid, x, p, within) => {
    const t = S.tales.find((q) => q.kind === kind && q.v === vid && q.truth.x === x && !q.lost && S.t - q.t < within); if (!t) return null;
    if (!t.seen.includes(p.id)) t.seen.push(p.id);
    const L = p.lore[t.id]; if (L) { L[0] = 0; L[1] = S.t; L[3] = 0; L[4] = 0; } else learn(p, t.id, [0, S.t, 1, 0, 0, 0]);
    S.loreRev++; return t;
  };
  // Tales older than anyone living, carried in from somewhere else. Nobody can say what really happened.
  function oldTale(kind) {
    const K = KIND[kind], taken = new Set(S.people.map((p) => p.name)); for (const t of S.tales) { taken.add(t.truth.name); taken.add(t.truth.x); }
    const name = givenName(S, taken); taken.add(name);
    const tale = blank({ id: S.next++, kind, tone: K.tone, t: S.t - between(S, 60, 240) * YEAR, far: true, stage: 'myth', came: S.t, truth: { name, hero: null, n: K.old, x: kind === 'brothers' ? givenName(S, taken) : '', y: '', where: '', m: [], moral: '' } });
    S.tales.push(tale); S.loreRev++; return tale;
  }
  const another = (tale, by, why, note) => {       // the same old tale as it is told somewhere else
    const K = KIND[tale.kind], g = copyF(tale.truth), pool = additions(tale.kind, K.tone, [], false);
    if (K.n) g.n = LADDER.find((x) => x > g.n) ?? g.n; else g.m.push(pick(S, pool));
    return derive(tale, 0, by, why, note || (K.n ? `had it as ${num(g.n)}, not ${num(tale.truth.n)}` : `had it with “${motif(g.m[0])}”`), g);
  };
  // The first comers bring two such tales with them, and they do not all tell them alike.
  C.oldTales = (folk) => {
    const kinds = OLD.slice();
    for (let i = 0; i < 2; i++) {
      const tale = oldTale(kinds.splice(Math.floor(rnd(S) * kinds.length), 1)[0]), alt = another(tale, 0, 'old', '');
      for (const p of folk) { if (p.age < 7 || (p.age < 14 && chance(S, 0.5))) continue; p.lore[tale.id] = [chance(S, 0.3) ? alt : 0, S.t - between(S, 20, 400) * DAY, 2 + Math.floor(rnd(S) * 5), 0, 3 + Math.floor(rnd(S) * 3), 0]; }
    }
  };
  // A stranger brings a tale nobody here has heard, or an old one told another way.
  C.farTale = (p, now = false) => {
    const fresh = OLD.filter((k) => !S.tales.some((t) => t.kind === k)), entry = (ver) => (now ? [ver, S.t, 1, 0, 4, 0] : [ver, S.t - 30 * DAY, 4, 0, 4, 1]);
    if (fresh.length && chance(S, 0.7)) { const tale = oldTale(pick(S, fresh)); learn(p, tale.id, entry(0)); return tale; }
    const have = S.tales.filter((t) => t.far && !t.lost && !p.lore[t.id]); if (!have.length) return null;
    const tale = pick(S, have); learn(p, tale.id, entry(another(tale, p.id, 'abroad', ''))); S.loreRev++; return tale;
  };

  // --- who knows what --------------------------------------------------------------------
  // How a village has a tale: how many of them know it, the commonest way of telling it there (or the stone's), and the other ways.
  function held(tale, v) {
    const counts = new Map(); let n = 0, of = 0;
    for (const p of S.people) { if (p.gone || p.village !== v.id || p.age < 4) continue; of++; const L = p.lore[tale.id]; if (!L) continue; n++; counts.set(L[0], (counts.get(L[0]) || 0) + 1); }
    const ways = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]), stone = tale.stone[v.id];
    return { n, of, ver: stone != null ? stone : ways.length ? ways[0][0] : null, ways, stone: stone ?? null };
  }
  // The whole of what a village remembers, in order, as its best teller would tell it.
  function saga(v) {
    let teller = null, bs = 0;
    for (const p of S.people) { if (p.gone || p.village !== v.id || p.age < 10) continue; let n = 0; for (const k in p.lore) n++; const s = n ? n + 0.5 * p.skill.lore + (p.age > ELDER ? 2 : 0) : 0; if (s > bs) { bs = s; teller = p; } }
    if (!teller) return null;
    const parts = []; for (const k in teller.lore) { const t = taleOf(+k); if (t && !t.lost) parts.push({ tale: t, ver: teller.lore[k][0], text: taleText(t, teller.lore[k][0]), first: teller.lore[k][4] === 0 }); }
    parts.sort((a, b) => a.tale.t - b.tale.t || a.tale.id - b.tale.id);
    return { teller, parts };
  }
  const says = (v, m) => v.customs.some((c) => c.k === 'saying' && c.m === m);
  const glory = (v) => S.tales.some((t) => (t.told[v.id] || 0) >= 8 && t.truth.hero && !t.lost && !C.living(t.truth.hero));

  // --- hearing: taking in what was said, and deciding whose telling to believe ---------------------
  function hear(q, p, tale, ver) {
    const id = tale.id, L = q.lore[id], Lp = p.lore[id], gen = (Lp ? Lp[4] : 2) + 1;
    if (!L) {
      learn(q, id, [ver, S.t, 1, p.id, gen, 0]);
      if (p.village !== q.village) { const v = village(q.village); if (v && !S.people.some((x) => x !== q && !x.gone && x.village === v.id && x.lore[id])) emit('tale', `${title(tale)} has reached ${v.name}: ${q.name} had it from ${p.name}.`, { who: [q.id, p.id], v: v.id, because: [tale.ev], w: 2, d: { tale: tale.id } }); }
      return 1;
    }
    L[1] = S.t; L[2]++; if (L[4] === 0) return 0; if (gen < L[4]) L[4] = gen;
    if (L[0] === ver) return 0;
    const stone = tale.stone[q.village]; if (stone != null) { if (ver === stone) L[0] = stone; return 0; }
    // People keep to how they first had it, the more so the oftener they have heard it. Children take whatever they hear, and anybody yields more easily to a teller they like, an elder, or one who had it from nearer the source.
    const trust = 0.2 + 0.4 * (q.rel[p.id]?.a ?? 0) + (p.age > ELDER || p.skill.lore > 5 ? 0.15 : 0) + (q.age < ADULT ? 0.3 : 0) - 0.07 * Math.min(8, L[2]) + (Lp && Lp[4] < L[4] ? 0.25 : 0);
    const from = L[3] ? C.anyone(L[3]) : null;
    if (!chance(S, clamp(trust, 0.05, 0.9))) { if (q.age >= ADULT) C.note(q, `${p.name} tells ${title(tale)} another way. I will keep to how I had it${from ? ` from ${from.name}` : ''}.`); return 0; }
    L[0] = ver; L[3] = p.id; if (q.age >= ADULT) C.note(q, `${p.name} tells ${title(tale)} another way. I think ${p.name} has it right.`); return 2;
  }

  // --- telling: who would tell, which tale, and why ------------------------------------------------
  // A number from 0 to 1 that comes out the same whenever it is asked about the same things: one person's mood for telling on one evening.
  const h01 = (a, b, c = 0) => { let x = (Math.imul(a | 0, 0x9E3779B1) ^ Math.imul(b | 0, 0x85EBCA77) ^ Math.imul(c | 0, 0xC2B2AE3D) ^ S.seed) | 0; x ^= x >>> 15; x = Math.imul(x, 0x2C1B3C6D); x ^= x >>> 12; x = Math.imul(x, 0x297A2D39); x ^= x >>> 15; return (x >>> 0) / 4294967296; };
  // How worn a tale is for someone: they heard it (or saw it happen) in the last few days, or have heard it over and over this month.
  const tired = (L) => Math.max(clamp(L[2] / 6) * clamp(1 - (S.t - L[1]) / (20 * DAY)), clamp(1 - (S.t - L[1]) / (4 * DAY)));
  const bent = (p) => 0.12 + 0.05 * p.skill.lore + (p.age > ELDER ? 0.25 : p.age < ADULT ? -0.1 : 0) + 0.2 * p.g.zest + 0.1 * p.g.warm;
  // How much somebody wants to hear this tale from this teller tonight. Under 0.2 they have no ear for it.
  // (fq: how full of tales they are, when already worked out for this evening: see evening)
  const keen = (q, p, v, tale, fq = fill(q)) => {
    const L = q.lore[tale.id], hero = tale.truth.hero, hk = hero && hero !== q.id ? C.anyone(hero) : null;
    return 0.45 + 0.3 * (q.rel[p.id]?.a ?? 0) + (L ? -0.55 * tired(L) : 0.35) - 0.35 * fq + (q.age < ADULT ? 0.2 : 0) + (v.gather ? 0.2 : 0) + (hero === q.id ? 0.4 : hk && C.kin(q, hk) ? 0.25 : 0);
  };
  // Whose tale is it? Old tales belong to everybody. What happened at this fire is ours, and so is what happened at the fire our founders left, before they left it.
  // What happened at somebody else's fire is theirs: a great deed or a wonder is worth telling anywhere, the rest is news once and then let lie.
  const TRAVELS = new Set(['wolfkill', 'rescue', 'healing', 'gift', 'starfall', 'fire']);
  function ours(tale, v) {
    if (tale.far || tale.v === v.id || (tale.kind === 'gift' && tale.truth.x === v.name)) return true;
    for (let u = v, n = 0; u && u.parent != null && n < 30; u = village(u.parent), n++) if (tale.v === u.parent && tale.t < u.founded) return true;
    return false;
  }
  // Those within hearing of the fire who have settled there: sitting, eating, warming themselves, playing. Not whoever is walking through with a load.
  // (build 69, the second land) Under the settlement's own great roof: its hall, net loft or shearing barn, where one who
  // sits there is among the others who sit there (they went in out of the rain, the snow or the cold: works.js C.indoors).
  // A tale told there is told to those under the roof with the teller, and heard by them.
  const under = (p, v) => { if ((S.gen || 1) < 2 || !p.in || !v) return null; const b = C.roofOf(v); return b && b.id === p.in ? b : null; };
  const inWith = (p, f) => { const out = []; for (const q of S.people) if (q !== p && !q.gone && q.in === p.in && !q.io && f(q)) out.push(q); return out; };
  const aroundT = (p, r, f) => (p.in && under(p, village(p.village)) ? inWith(p, f) : C.around(p, r, f));
  const placeOf = (p, v) => { const b = under(p, v); if (!b) return v.fuel > 0 ? 'by the fire' : 'at the hearth'; const ind = C.indoors(v); return `in the ${C.WORKS[b.kind].word}${ind ? `, ${ind.out}` : ''}`; };
  function audience(v, but) { if (but && under(but, v)) return inWith(but, (q) => !q.asleep && !q.leg && q.age >= 4 && !!q.task && SETTLED.has(q.task.k)); const out = [], hx = v.x + 0.5, hz = v.z + 0.5; for (const q of S.people) { if (q === but || q.gone || q.in || q.io || q.asleep || q.leg || q.age < 4 || !q.task || !SETTLED.has(q.task.k)) continue; if (Math.abs(q.x - hx) < 6.5 && Math.abs(q.z - hz) < 6.5) out.push(q); } return out; }
  // Which of the tales this person carries suits these listeners tonight, and the strongest reason for it.
  // (What is the same for every tale on one evening, worked out once.)
  function evening(p, v, folk) {
    const cal = calendar(); let most = 0; for (const k in p.lore) if (p.lore[k][5] > most) most = p.lore[k][5];      // how often they have told the tale they tell most
    // (and for each listener what does not change from tale to tale: how full of tales they are, how they like the teller)
    return { cal, doy: cal.doy, mourning: S.graves.some((g) => g.v === v.id && S.t - g.t < 7 * DAY), most, young: folk.some((q) => q.age < ADULT), fills: folk.map(fill), rels: folk.map((q) => q.rel[p.id]?.a ?? 0) };
  }
  function choose(p, v, folk, feast) {
    const X = evening(p, v, folk); let got = null, bw = 0;
    for (const k in p.lore) {
      const tale = taleOf(+k); if (!tale || tale.lost) continue;
      const o = reasonFor(p, v, tale, folk, feast, X); if (o.skip) continue;
      if (o.w > bw) { bw = o.w; got = o; }
    }
    return got && got.w >= 0.75 ? got : null;                                   // nothing they carry is worth the telling tonight
  }
  // How much one tale is worth telling to these listeners tonight, and the strongest reason for it ({ tale, w, why, own,
  // top }; skip: not to be told here at all). Nothing here is drawn at random, so the same question asked again when the
  // telling begins, of whoever is there then, gives the reason as it stands then.
  function reasonFor(p, v, tale, folk, feast, X) {
    const { cal, doy, mourning, most, young } = X;
    {
      const L = p.lore[tale.id], f = F(tale, L[0]), age = S.t - tale.t;
      // What the tale has going for it as a story: what tellers have put into it, a lesson, a wonder, a great number. A plain one is told less, and in time not at all.
      const charm = 0.15 * f.m.length + (f.moral ? 0.2 : 0) + (tale.tone === 'wonder' ? 0.15 : 0) + (KIND[tale.kind].n && f.n >= 12 ? 0.15 : 0);
      // With no better reason than that it is worth telling, the reason is in the tale itself.
      let why = f.moral && young ? 'there is something in it for the children' : tale.kind === 'death' ? `${f.name} should be remembered` : tale.tone === 'wonder' ? 'a wonder bears telling again' : tale.far ? 'the old tales should be kept' : 'it is a good one';
      let w = 0.8 + charm, top = 0, due = false; const say = (x, text) => { w += x; if (x > top) { top = x; why = text; } };
      const h = f.hero ? C.anyone(f.hero) : null, own = !!h && h.id === p.id;
      const home = ours(tale, v) || L[4] === 0 || (!!h && !h.dead && h.village === v.id), reach = home ? 1 : TRAVELS.has(tale.kind) ? 0.7 : 0.35;
      if (!home && !TRAVELS.has(tale.kind) && age > 30 * DAY && tale.told[v.id]) return { tale, w: 0, why, own, top, skip: true };      // somebody else's news, and it has had its telling here
      let fresh = 0, kids = 0, one = null, weary = 0, away = 0, willing = 0;
      // (keen, below, for each listener, with what is the same for every tale worked out once an evening (X), and how worn
      // the tale is for them worked out once: the same sums in the same order. Once enough are willing, or too few are left
      // to make enough, nobody more need be asked)
      const n = folk.length, ask = Math.max(2, Math.ceil(n / 3)), id = tale.id, th = tale.truth.hero, hk = th ? C.anyone(th) : null, gat = v.gather ? 0.2 : 0, fills = X.fills, rels = X.rels;
      for (let i = 0; i < n; i++) {
        const q = folk[i], Lq = q.lore[id]; let tq = 0;
        if (!Lq) { fresh++; one = q; if (q.age < ADULT) kids++; } else { tq = tired(Lq); weary += tq; if (Lq[4] !== 0) away++; }
        if (willing < ask) { if (0.45 + 0.3 * rels[i] + (Lq ? -0.55 * tq : 0.35) - 0.35 * fills[i] + (q.age < ADULT ? 0.2 : 0) + gat + (th === q.id ? 0.4 : hk && C.kin(q, hk) ? 0.25 : 0) >= 0.2) willing++; else if (willing + n - 1 - i < ask) break; }
      }
      if (willing < ask) return { tale, w: 0, why, own, top, skip: true };           // a teller can see when nobody wants it
      const others = (fresh + away) / folk.length;                               // how many of those here did not see it for themselves
      if (fresh) say(1.8 * fresh / folk.length + (kids ? 0.5 : 0), fresh === 1 ? `${one.name} has not heard it` : kids === fresh ? 'the children have not heard it' : fresh === folk.length ? 'nobody here has heard it' : `${num(fresh)} of those here have not heard it`);
      if (!tale.far && age < 6 * DAY) say((2.2 - age / (3 * DAY)) * (0.25 + 0.75 * others), 'it has only just happened');
      if (!tale.far && home && age > 300 * DAY && Math.abs(((doy - calendar(tale.t).doy + 547) % 365) - 182) <= 1) { const y = Math.round(age / YEAR); due = true; say(2.5, `it was ${y === 1 ? 'a year' : `${num(y)} years`} ago to the day`); }
      const feasting = feast && feast.tale === tale.id && !feast.told; if (feasting) say(4, `it is ${feast.name}, and this is the tale of it`);
      if (own) say(0.3 + 0.4 * p.g.zest, 'it is my own story');
      else if (h && folk.includes(h)) { const rf = under(p, v); say(0.4, `${h.name} is there ${rf ? `in the ${C.WORKS[rf.kind].word}` : 'at the fire'}`); }      // (among those at the fire, wherever the teller is when weighing it)
      else if (h && C.kin(p, h)) say(0.5, `${h.name} ${h.dead ? 'was' : 'is'} my own kin`);
      if (L[4] === 0 && !own && others) say(0.2 + 0.5 * others, 'I was there');
      if (v.alert > S.t && (tale.kind === 'wolfkill' || tale.kind === 'wolfshare')) say(1.2, 'the wolves are about again');
      if (v.cond.famine && (tale.kind === 'winter' || tale.kind === 'gift' || tale.kind === 'longwinter')) say(1.1, 'we are hungry now, as they were then');
      if (mourning && tale.tone === 'sorrow') say(0.6, 'we have just buried one of our own');
      // A tale told at this fire wants a rest before it is told here again, and the more often it has been told the longer the rest.
      const last = tale.at[v.id], since = last == null ? Infinity : S.t - last, need = (12 + 2.5 * Math.min(20, tale.told[v.id] || 0)) * DAY;
      if (last == null) say(0.7 * (0.3 + 0.7 * others), 'it has never been told at this fire'); else if (since > need) say(Math.min(0.8, 0.3 + (since - need) / (40 * DAY)), 'it has not been told here in a long while');
      if (L[5] >= 3) { if (L[5] >= most) say(Math.min(0.4, 0.05 * L[5]), 'it is the one I tell best'); else w += Math.min(0.4, 0.05 * L[5]); }      // a teller goes back to what they have told before
      w *= reach;                                                                // somebody else's village, somebody else's tale
      w -= 2.4 * weary / folk.length;                                            // they have heard it, or lived it, too lately
      let rest = clamp(since / need) ** 2; rest += (1 - rest) * fresh / folk.length;      // but not if it is new to those listening
      w *= feasting && since > 20 ? 1 : due && since > 3 * DAY ? Math.max(rest, 0.7) : rest;
      w += 0.3 * h01(p.id, cal.day, tale.id) - 0.15;                            // and some evenings one tale simply comes to mind before another
      return { tale, w, why, own, top };
    }
  }
  // Offered to anyone deciding what to do of an evening: stand up and tell one.
  C.tellOption = (p, v, c, late, add) => {
    if (late || p.age < 10 || c.h < Math.min(18, c.down)) return;
    const tg = v.telling, g = v.gather, feast = g && S.t >= g.at && S.t < g.until ? g : null, day = Math.floor(S.t / DAY);
    if (tg && (tg.until > S.t || S.t - tg.until < 0.12)) return;                 // someone has the floor, or has only just sat down
    const roofed = under(p, v);                                                 // (build 69: under the great roof a tale is told whatever the weather; and while it keeps the settlement in, none is begun out at the fire)
    if (!roofed && (S.gen || 1) >= 2 && !feast && C.indoors(v)) return;
    if (S.weather.kind !== 'clear' && !feast && !roofed) return;                // (out of doors by the fire: not in the wet, when nobody sits out to listen; a feast is out in it already)
    if ((v.tellDay === day && v.tellN >= (feast ? 3 : 2)) || p.toldDay === day || !known(p)) return;
    if (!roofed && (Math.abs(p.x - v.x) > 30 || Math.abs(p.z - v.z) > 30)) return;
    const folk = audience(v, p); if (folk.length < 2) return;
    const o = choose(p, v, folk, feast); if (!o) return;
    const mine = bent(p), elder = best(folk.filter((q) => q.age >= 10 && q.village === v.id && q.toldDay !== day && q.lore[o.tale.id]), bent);
    const worth = clamp((o.w - 1) / 2.5), urge = h01(p.id, day, 7919);          // how much more than an old tale told again, and how much of a mind to tell they are in tonight
    let s = 0.18 + 0.55 * worth + mine * (0.25 + 0.5 * urge) - 0.22 * Math.max(fill(p), fed(v));
    // Children who have had no tale for a while ask a grown-up they like for one, and it is hard to say no.
    // (They ask as the teller makes up their mind, and say so then: "Asked Udric for a tale.")
    const small = p.age >= ADULT ? folk.filter((q) => q.age < 13 && fill(q) < 0.5 && (q.rel[p.id]?.a ?? 0) > 0.1) : []; let asked = null;
    if (small.length >= 2 || (small.length && small.some((q) => C.kin(p, q)))) { s += 0.1 + 0.03 * Math.min(4, small.length); if (o.top < 0.6) { o.why = small.length > 1 ? 'the children asked for one' : `${small[0].name} asked for one`; asked = small.length > 1 ? small : small.slice(0, 1); } }
    if (feast && feast.tale === o.tale.id && !feast.told) s = 1.75;             // the tale the feast is kept for
    else if (elder && !o.own && bent(elder) > mine + 0.12 && h01(elder.id, day, 7919) > 0.45) s *= 0.5;      // someone who tells it better looks about to: it is left to them
    add(s, `tell ${title(o.tale)}`, () => {
      const dur = Math.round(between(S, 240, 420) + 70 * F(o.tale, p.lore[o.tale.id][0]).m.length + (feast ? 120 : 0));
      if (under(p, v)) C.plan(p, 'tell', [['fx', 'telling', o.tale.id, dur, o.why], ['do', dur, 'tell'], ['fx', 'told', o.tale.id]], `Going to tell ${title(o.tale)} ${placeOf(p, v)}: ${o.why}.`, true);
      else C.plan(p, 'tell', [['go', ...C.seat(p, v, 1.3)], ['fx', 'telling', o.tale.id, dur, o.why], ['do', dur, 'tell'], ['fx', 'told', o.tale.id]], `Going to tell ${title(o.tale)} ${v.fuel > 0 ? 'by the fire' : 'at the hearth'}: ${o.why}.`);
      if (asked && p.task && p.task.k === 'tell' && !p.failed) for (const q of asked) C.note(q, `Asked ${C.callName(q, p)} for a tale.`);
    }, o.why);
  };
  // How this teller tells it tonight. Mostly as they had it. Sometimes not, and then for a reason: [which way, what changed].
  function retell(p, v, tale, folk) {
    const L = p.lore[tale.id], stone = tale.stone[v.id], K = KIND[tale.kind];
    if (stone != null) { if (L[0] !== stone) { L[0] = stone; C.note(p, 'I will tell it the way the stone has it.'); } return [stone, null]; }
    const cur = L[0], f = F(tale, cur), kids = folk.reduce((n, q) => n + (q.age < ADULT ? 1 : 0), 0), was = L[4] === 0, gap = (S.t - L[1]) / YEAR;
    const hero = f.hero ? C.anyone(f.hero) : null, mine = !!hero && hero.id === p.id, alive = !!hero && !hero.dead, feel = alive ? (p.rel[hero.id]?.a ?? 0) : 0;
    const there = folk.reduce((n, q) => n + (q.lore[tale.id] && q.lore[tale.id][4] === 0 ? 1 : 0), 0);      // how many of those listening saw it for themselves
    let odds = was ? (mine ? 0.5 * p.g.zest * (1 - p.g.honest) * (0.15 + 0.85 * (1 - there / folk.length)) : 0.05) : 0.08 + 0.2 * p.g.zest - 0.012 * p.skill.lore + Math.min(0.25, 0.15 * gap) + (p.age < ADULT ? 0.15 : 0) + (tale.stage === 'legend' || tale.stage === 'myth' ? 0.06 : 0);
    if (!was && folk.some((q) => q.lore[tale.id] && q.lore[tale.id][4] === 0)) odds *= 0.4;      // with somebody listening who was there, tellers are careful
    if (v.gather) odds *= 0.5;
    if (L[6]) odds *= S.t - L[6] < 90 * DAY ? 0.05 : 0.25;                       // set right in front of everyone: they tell it carefully for a season, and warily ever after
    if (tale.vers.length >= 40 || !chance(S, clamp(odds, 0, 0.6))) return [cur, null];
    // Somebody who was there does not change what happened (unless it is their own deed, and they are making more of it). They may hang a lesson on it.
    const opts = [], add = (w, why, fn) => { if (w > 0 && (!was || why === 'boast' || why === 'moral' || why === 'children')) opts.push([w, why, fn]); };
    const up = K.n ? LADDER.find((x) => x > f.n) : 0, dn = K.n ? LADDER.filter((x) => x < f.n).pop() : 0, young = kids * 2 >= folk.length, lesson = lessonOf(tale, f);
    add(0.3 + 1.5 * Math.min(1, gap) + (p.age > 70 ? 0.4 : 0) + (p.age < ADULT ? 0.5 : 0), 'forgot', (g) => {
      if (g.m.length) { const m = g.m.splice(Math.floor(rnd(S) * g.m.length), 1)[0]; return [`left out “${motif(m)}”`, 'There was more to it once. I could not call it to mind.']; }
      if (g.where) { const at = g.where; g.where = ''; return [`left out that it was at ${at}`, 'I could not remember where it happened, so I left that out.']; }
      if (g.moral) { g.moral = ''; return ['left out the lesson', 'There was a lesson at the end of it. I have forgotten what.']; }
      return null;
    });
    add(up ? 0.5 + 1.2 * p.g.zest + (kids ? 0.4 : 0) : 0, mine ? 'boast' : 'bigger', (g) => { g.n = up; return [`made it ${num(up)}, not ${num(f.n)}`, mine ? `I said ${num(up)}. Who is to say it was not?` : `I made it ${num(up)}. A tale should be worth the hearing.`]; });
    add(mine && !f.m.includes('alone') && f.m.length < 3 ? 1.2 * (1 - p.g.honest) : 0, 'boast', (g) => { g.m.push('alone'); return [`added “${motif('alone')}”`, 'I may have made my own part a little larger.']; });
    add(f.m.length < 3 ? 0.5 + 0.8 * p.g.zest : 0, 'flourish', (g) => {
      const pool = additions(tale.kind, tale.tone, g.m, tale.tone === 'glory' && chance(S, 0.3));
      if (!pool.length) return null; const m = pick(S, pool); g.m.push(m); return [`added “${motif(m)}”`, 'I put a little more into it tonight. It went down well.'];
    });
    const kinH = !!hero && !mine && C.kin(p, hero), forebear = [p.father, p.mother].map((id) => S.dead[id]).find((x) => x && !x.left);
    add(kinH && tale.tone !== 'sorrow' && f.m.length < 3 && !f.m.some((m) => m.startsWith('kin:')) ? 1.3 : 0, 'pride', (g) => { g.m.push('kin:' + hero.family); return [`added that it runs in the ${hero.family} blood`, `${hero.name} was one of ours. I said so.`]; });
    add((tale.far || (hero && hero.dead)) && !kinH && !mine && forebear && forebear.name !== f.name && tale.tone !== 'sorrow' && S.t - tale.t > YEAR ? 0.7 * (1.2 - p.g.honest) : 0, 'pride', (g) => {
      const kin = forebear.sex === 'f' ? 'mother' : 'father'; g.name = forebear.name; g.hero = forebear.id; return [`gave the deed to ${forebear.name}, the teller's own ${kin}`, `It might as well have been my ${kin}. Who is left to say otherwise?`];
    });
    const feud = tale.v != null && tale.v !== v.id && (v.rel[tale.v] ?? 0) < -0.35;
    add(alive && !mine && feel < -0.25 ? 1.2 - feel : feud ? 1 : 0, 'grudge', (g) => {
      const say = alive ? `I will not make ${hero.name} out to be more than ${hero.name} is.` : 'I will not flatter those people.';
      if (dn) { g.n = dn; return [`made it only ${num(dn)}`, say]; }
      const pool = SLIGHT.filter((m) => !g.m.includes(m)); if (!pool.length || tale.tone === 'sorrow' || g.m.length >= 3) return null; const m = pick(S, pool); g.m.push(m); return [`added “${motif(m)}”`, say];
    });
    add(!f.moral && lesson && (p.age > ELDER || p.skill.lore > 4 || young) ? 0.7 + (kids ? 0.6 : 0) : 0, young ? 'children' : 'moral', (g) => { g.moral = lesson; return [`gave it a lesson: “${MORAL[lesson]}”`, young ? 'The children should take something away from it. I gave it a lesson.' : 'A tale should leave something behind. I gave it a lesson.']; });
    const wonders = f.m.filter((m) => MOTIF[m] && MOTIF[m][1]);
    add(p.g.wit > 0.6 && p.g.zest < 0.55 && (wonders.length || (dn && f.n >= 12)) ? 1.3 : 0, 'doubt', (g) => {
      if (wonders.length) { g.m = g.m.filter((m) => m !== wonders[0]); return [`left out “${motif(wonders[0])}”`, 'I left out the part I never believed.']; }
      g.n = dn; return [`made it ${num(dn)}: ${num(f.n)} was past believing`, `${cap(num(f.n))} is past believing. I said ${num(dn)}.`];
    });
    const famed = !mine && S.t - tale.t > YEAR / 2 ? best(S.tales.filter((x) => x !== tale && x.kind === tale.kind && p.lore[x.id] && x.truth.hero && x.truth.hero !== f.hero), (x) => C.anyone(x.truth.hero)?.renown ?? 0) : null, star = famed ? C.anyone(famed.truth.hero) : null;
    add(star && star.renown > (hero ? hero.renown : 0) + 1 ? 0.8 : 0, 'fame', (g) => { g.name = star.name; g.hero = star.id; return [`gave the deed to ${star.name}, who is better known`, `Surely that was ${star.name}. It sounds like ${star.name}.`]; });
    if (!opts.length) return [cur, null];
    let total = 0; for (const o of opts) total += o[0];
    let r = rnd(S) * total, got = opts[0]; for (const o of opts) { r -= o[0]; if (r <= 0) { got = o; break; } }
    const g = copyF(f), res = got[2](g); if (!res) return [cur, null];
    const ver = derive(tale, cur, p.id, got[1], res[0], g); if (ver === cur) return [cur, null];
    L[0] = ver; C.note(p, res[1]);
    return [ver, { why: got[1], note: res[0] }];
  }
  // A listener makes up their mind whether to give the tale their ears, and settles to it if their hands are free.
  function attend(q, p, v, tale, dur) {
    const L = q.lore[tale.id], name = title(tale), hero = tale.truth.hero, pn = C.callName(q, p);      // (as the listener names the teller: a child's "Mother")
    if (keen(q, p, v, tale) < 0.2) { v.telling.out.push(q.id); C.note(q, L && L[2] >= 4 ? `${pn} is telling ${name} again. I have heard it ${num(L[2])} times.` : L && S.t - L[1] < 4 * DAY ? `${pn} is telling ${name}. It is too fresh in my mind to want it again.` : `${pn} is telling ${name}. I have no ear for it tonight.`); return; }
    const say = !L ? `${pn} is telling ${name}. I have not heard it before.` : hero === q.id ? `${pn} is telling ${name}. It is about me.` : `Listening to ${pn} tell ${name}.`;
    // (one sitting further off than the circle, at their door across the green, comes in closer to hear it)
    if (q.in && q.in === p.in) { if (q.age >= WALKS && q.task && LEISURE.has(q.task.k)) { C.plan(q, 'listen', [['do', dur + 20 + (q.id % 5) * 6, 'sit']], say, true); if (q.task && q.task.k === 'listen') C.hold(p, q); return true; } C.note(q, say); return; }
    if (q.age >= WALKS && q.task && LEISURE.has(q.task.k)) { const steps = Math.hypot(q.x - p.x, q.z - p.z) <= 6.5 ? [['face', p.x, p.z], ['do', dur + 20 + (q.id % 5) * 6, 'sit']] : [['go', ...C.seat(q, v, 2.6 + (q.id % 3) * 0.5)], ['face', p.x, p.z], ['fx', 'company', 'tale', p.id], ['do', dur + 20 + (q.id % 5) * 6, 'sit']]; C.plan(q, 'listen', steps, say); if (q.task && q.task.k === 'listen') C.hold(p, q); return true; }
    C.note(q, say);
  }
  FX.telling = (p, id, dur, why) => {
    const v = village(p.village), tale = taleOf(id), day = Math.floor(S.t / DAY); if (!v || !tale || tale.lost || !p.lore[id]) return false;
    if (v.telling && v.telling.until > S.t && v.telling.by !== p.id) { C.note(p, `${C.living(v.telling.by)?.name ?? 'Someone'} has begun a tale. Mine can wait.`); return false; }
    const roofed = under(p, v);
    const folk = audience(v, p); if (folk.length < 2) { C.note(p, roofed ? `There is nobody left in the ${C.WORKS[roofed.kind].word} to tell it to.` : 'There is nobody left at the fire to tell it to.'); return false; }
    C.settle(p);
    // Why it is told, as it stands now, among those here now (the reason taken when the teller made up their mind may no
    // longer hold: the one it was for may have gone). An ask stands: it was made.
    const feast = v.gather && S.t >= v.gather.at && S.t < v.gather.until ? v.gather : null;
    if (!/ asked for one$/.test(why)) why = reasonFor(p, v, tale, folk, feast, evening(p, v, folk)).why;
    const [ver, change] = retell(p, v, tale, folk), name = title(tale);
    v.telling = { by: p.id, tale: id, ver, t: S.t, until: S.t + dur / 3600, why, note: change ? change.note : '', how: change ? change.why : '', out: [] };
    if (roofed) { const ind = C.indoors(v); v.telling.in = roofed.id; if (ind) v.telling.wx = ind.why; }
    if (v.tellDay === day) v.tellN++; else { v.tellDay = day; v.tellN = 1; }
    p.toldDay = day; if (v.gather && v.gather.tale === id) v.gather.told = 1;
    let cx = 0, cz = 0; for (const q of folk) { cx += q.x; cz += q.z; } p.heading = Math.atan2(cx / folk.length - p.x, cz / folk.length - p.z);
    p.say = `“${taleText(tale, ver)}”`; C.flash.push({ p: p.id, icon: 'tale' });
    let n = 0; for (const q of folk) if (attend(q, p, v, tale, dur)) n++;
    if (v.telling.out.length >= folk.length) { v.telling.until = S.t; p.say = ''; C.note(p, `I began ${name}, but nobody had an ear for it tonight. It will keep.`); S.loreRev++; return false; }
    // children at play within call come running to hear it
    if (!roofed) for (const q of C.around(p, 15, (x) => x.village === v.id && x.age >= 4 && x.age < ADULT && !x.asleep && !x.io && x.task && x.task.k === 'play' && !folk.includes(x))) { C.plan(q, 'listen', [['go', ...C.seat(q, v, 2.3 + (q.id % 3) * 0.5), 'run'], ['face', p.x, p.z], ['fx', 'company', 'tale', p.id], ['do', dur, 'sit']], `${C.callName(q, p)} is telling a tale! Running to hear it.`); if (q.task && q.task.k === 'listen') C.hold(p, q); n++; }
    // (and who else is within earshot as it begins, at something of their own, eating, fishing, standing about: one who is
    // still there at the same thing when it ends has heard it all, though they did not sit down to it; see FX.told)
    v.telling.near = aroundT(p, 7, (q) => !q.asleep && !q.leg && q.age >= 4 && !!q.task && !(q.task.k === 'listen' && q.task.held === p.id) && !v.telling.out.includes(q.id)).map((q) => [q.id, q.task.k]);
    const at = roofed ? `in the ${C.WORKS[roofed.kind].word}` : 'at the fire';
    C.note(p, n ? `Telling ${name} to ${num(n)} ${at}.` : `Telling ${name} ${at}.`);       // (to those who settled to listen, once they had)
    S.loreRev++;
  };
  // What two tellings disagree about, in a few words: [what was said, what the other holds to].
  const differ = (a, b) => (a.n !== b.n ? [`made it ${num(a.n)}`, `it was ${num(b.n)}`] : a.name !== b.name && b.name ? [`gave the deed to ${a.name}`, `it was ${b.name}`] : a.x !== b.x && b.x ? [`said ${a.x}`, `it was ${b.x}`] : null);
  FX.told = (p, id) => {
    const v = village(p.village), tale = taleOf(id), tg = v && v.telling; if (!tale || !tg || tg.by !== p.id || tg.tale !== id) return;
    const ver = tg.ver, name = title(tale), L = p.lore[id], f = F(tale, ver), stone = tale.stone[v.id], right = stone ?? 0, fresh = !tale.told[v.id] && held(tale, v).n <= 1;
    // (who heard it: those who settled to listen and are sitting there still, within 7 m; not whoever happened to be about)
    const ears = aroundT(p, 7, (q) => !q.asleep && !q.leg && q.age >= 4 && q.task && q.task.k === 'listen' && q.task.held === p.id); C.release(p, null, false);
    // (and those within earshot from its beginning to its end, at the same thing all along: they heard it too)
    const near = tg.near || [], over = near.length ? aroundT(p, 7, (q) => !q.asleep && !q.leg && q.age >= 4 && !!q.task && !ears.includes(q) && near.some((x) => x[0] === q.id && x[1] === q.task.k)) : [], heard = over.length ? ears.concat(over) : ears;
    const hallB = tg.in && p.in === tg.in ? C.building(tg.in) : null, spot = hallB ? `in the ${C.WORKS[hallB.kind].word}` : 'by the fire';      // (build 69: under the great roof, where it was told)
    C.settle(p); tg.until = Math.min(tg.until, S.t); tg.n = heard.length; tg.near = null; v.fed = [fed(v) + 1, S.t];
    // Someone who was there, or who knows what the stone says, may not let it pass.
    let obj = null;
    if (ver !== right && (stone != null || !facts(tale.truth, f))) {
      const could = ears.filter((q) => q.age >= 10 && q.lore[id] && (stone != null ? q.lore[id][0] === stone || q.skill.lore > 3 : q.lore[id][4] === 0)).sort((a, b) => b.g.nerve - a.g.nerve || a.id - b.id);
      for (const q of could) if (chance(S, clamp(0.25 + 0.6 * q.g.nerve + (tale.truth.hero === q.id ? 0.25 : 0), 0, 0.95))) { obj = q; break; }
    }
    let sided = 0;
    for (const q of heard) {
      C.settle(q); q.need.joy = clamp(q.need.joy + 0.12); q.need.social = clamp(q.need.social + 0.15); C.think(q, 'tale', 0.05, 30); q.skill.lore = Math.min(10, q.skill.lore + 0.004); q.fill = [fill(q) + 1, S.t];
      if ((tale.told[v.id] || 0) >= 8 && tale.truth.hero && !C.living(tale.truth.hero)) C.gripe(q, 'glory', 0.5);
      if (q === obj) continue;
      if (obj && chance(S, 0.8)) { sided++; hear(q, obj, tale, right); } else hear(q, p, tale, ver);
    }
    if (obj) {
      const d = differ(f, F(tale, right)), yields = p.g.honest > 0.35 || sided * 2 >= heard.length, how = ver ? tale.vers[ver].why : '';
      const de = emit('dispute', `${p.name} told ${name} ${spot}${d ? ` and ${d[0]}` : ''}. ${obj.name}, who ${stone != null ? 'knows what is cut in the stone' : 'was there'}, said ${d ? d[1] : 'that was not how it went'}. ${yields ? `${p.name} let it stand corrected.` : `${p.name} would not take it back.`}`, { who: [p.id, obj.id], v: v.id, because: [tale.ev], w: 2, d: { tale: tale.id } });
      C.note(obj, `That is not how it was, and I said so in front of everyone.`); C.note(p, yields ? `${obj.name} set me right in front of everyone.` : `${obj.name} says I have it wrong. I know what I know.`);
      if (ver) tale.vers[ver].no = [S.t, obj.id]; obj.lore[id][1] = S.t;
      L[6] = S.t; if (yields) { L[0] = right; C.think(p, 'corrected', -0.05, 2 * DAY); } else { C.like(p, obj, -0.1, ['tale', de, tale.id]); C.like(obj, p, -0.1, ['tale', de, tale.id]); }
      if ((how === 'boast' || how === 'grudge') && tale.vers[ver].by === p.id) { for (const q of ears) C.like(q, p, -0.04, [how, de, tale.id]); if (how === 'boast') { p.renown = Math.max(0, p.renown - 0.3); C.think(p, 'shamed', -0.08, 3 * DAY); } }
    }
    // the one it is about, the one who told it, and what the village now makes of it (build 51: each slight by the same
    // teller cuts deeper than the last, half as deep again, up to twice as deep; r.sl counts them)
    const hero = tale.truth.hero ? C.living(tale.truth.hero) : null, slight = ver && tale.vers[ver].why === 'grudge';
    if (hero && hero !== p) { hero.renown += 0.2; if (slight && ears.includes(hero)) { const n = hero.rel[p.id]?.sl || 0; C.think(hero, 'slighted', -0.08, 2 * DAY); C.like(hero, p, -0.15 * (1 + 0.5 * Math.min(2, n)), ['slight', 0, tale.id]).sl = n + 1; C.note(hero, `${p.name} made little of me in front of everyone${n ? ', and not for the first time' : ''}.`); } else if (hero.village === v.id) C.think(hero, 'honoured', 0.1, 60); }
    L[1] = S.t; L[5]++; p.fill = [fill(p) + 1, S.t]; p.skill.lore = Math.min(10, p.skill.lore + 0.05); p.work.lore = (p.work.lore || 0) + 0.75; p.need.social = clamp(p.need.social + 0.3); p.need.joy = clamp(p.need.joy + 0.1);
    p.say = `Told ${name} ${hallB ? spot : v.fuel > 0 ? 'by the fire' : 'at the hearth'}.`; C.note(p, ears.length ? `Told ${name}. ${ears.length === 1 ? 'One was' : `${cap(num(ears.length))} were`} listening.` : `Told ${name}. Nobody stayed to the end.`);
    // (the tale is over: those who sat through it heard it, and their line says so; matched on the whole line, as a title can carry a name)
    for (const q of ears) {
      const pn = C.callName(q, p), at = `Listening to ${pn} tell ${name}.`, by = `${pn} is telling ${name}. `, ran = `${pn} is telling a tale! Running to hear it.`;
      if (q.say === at || q.say === ran || (q.say && q.say.startsWith(by))) q.say = `Heard ${pn} tell ${name}.`;
    }
    tale.told[v.id] = (tale.told[v.id] || 0) + 1; tale.at[v.id] = S.t;
    v.lastTold = { by: p.id, tale: id, ver, t: S.t, n: heard.length, sat: ears.length, why: tg.why, note: tg.note, how: tg.how, obj: obj ? obj.id : 0 }; if (hallB) { v.lastTold.in = hallB.id; if (tg.wx) v.lastTold.wx = tg.wx; }
    if (fresh && (tale.far || tale.v !== v.id)) emit('tale', `${p.name} told ${name} ${spot} in ${v.name}. Nobody there had heard it before.`, { who: [p.id], v: v.id, because: [tale.ev], w: 2, d: { tale: tale.id } });
    customs(tale, v); S.loreRev++;
  };

  // --- what a village does because of what it remembers --------------------------------------------
  function customs(tale, v) {
    const n = tale.told[v.id] || 0, K = KIND[tale.kind], age = S.t - tale.t, ver = held(tale, v).ver ?? 0, f = F(tale, ver), has = (k) => v.customs.some((c) => c.k === k);
    const hero = tale.truth.hero ? C.living(tale.truth.hero) : null;
    if (hero && !hero.epithet && K.epithet && n >= 10 && age > 20 * DAY && !S.people.some((q) => q.village === hero.village && q.epithet === K.epithet)) {
      hero.epithet = K.epithet; hero.renown += 2;
      emit('epithet', `After so many tellings, people have taken to calling ${hero.name} "${hero.epithet}".`, { who: [hero.id], v: v.id, because: [tale.ev], w: 2, d: { tale: tale.id } });
    }
    const cal0 = calendar(tale.t), anniv = age > 300 * DAY && Math.abs(((calendar().doy - cal0.doy + 547) % 365) - 182) <= 1;
    if (!tale.far && K.fest && tale.tone !== 'sorrow' && ((anniv && n >= 4) || n >= 40) && !v.customs.some((c) => c.k === 'festival' && c.tale === tale.id) && v.customs.filter((c) => c.k === 'festival').length < 3) {
      const cal = cal0, name = K.fest(f);
      if (!v.customs.some((c) => c.name === name)) {
        v.customs.push({ k: 'festival', name, doy: cal.doy, tale: tale.id, since: S.t, text: `${name} is kept every ${SEASONS[cal.season]}, on day ${cal.dos}.` });
        emit('custom', `${v.name} will keep ${name} each year, for the tale they tell: “${taleText(tale, ver)}”`, { v: v.id, because: [tale.ev], w: 3, d: { tale: tale.id } });
      }
    }
    if (tale.kind === 'death' && n >= 4) {
      const tb = S.past && S.past.tb[tale.id], e = S.events.find((x) => x.id === tale.ev) || (tb ? { x: tb[1], z: tb[2], d: { taboo: tb[0] } } : null), what = e?.d?.taboo;      // (its line sealed: what it said, kept: build 47)
      if (what && e.x != null && dist(v.x, v.z, e.x, e.z) < 45 && !v.customs.some((c) => c.k === 'taboo' && dist(c.x, c.z, e.x, e.z) < 6)) {      // only where this village goes
        const place = placeAt(e.x, e.z, 2), where = place ? place.name : 'that place', verb = { chop: 'fells a tree', fish: 'casts a line', hunt: 'hunts', mine: 'breaks stone' }[what];
        v.customs.push({ k: 'taboo', what, x: e.x, z: e.z, r: 7, since: S.t, text: `No one ${verb} at ${where}.` });
        emit('custom', `Since ${f.name} died there, no one from ${v.name} ${verb} at ${where}.`, { v: v.id, x: e.x, z: e.z, because: [tale.ev], w: 3, d: { tale: tale.id } });
      }
    }
    // (build 72: where a moot is held, a watch is a way the moot agrees by its voices, moot.js, not one that comes of itself)
    const mooted = S.gen >= 2 && !!C.raised2Of && !!C.raised2Of(v);
    if (tale.kind === 'wolfkill' && n >= 2 && !has('watch') && !mooted) { v.customs.push({ k: 'watch', since: S.t, text: 'A watch is kept every night.' }); emit('custom', `${v.name} now keeps a watch every night.`, { v: v.id, because: [tale.ev], w: 2, d: { tale: tale.id } }); }
    // A lesson most of the grown people tell with the tale becomes something the village simply says.
    if (f.moral && n >= 12 && S.t - (tale.came ?? tale.t) > 150 * DAY && !says(v, f.moral) && v.customs.filter((c) => c.k === 'saying').length < 5) {
      let have = 0, of = 0; for (const q of S.people) if (!q.gone && q.village === v.id && q.age >= ADULT) { of++; const L = q.lore[tale.id]; if (L && F(tale, L[0]).moral === f.moral) have++; }
      if (have >= 4 && have * 3 >= of * 2) {
        v.customs.push({ k: 'saying', m: f.moral, tale: tale.id, since: S.t, text: `They say: “${MORAL[f.moral]}”` });
        emit('custom', `It has become a saying in ${v.name}: “${MORAL[f.moral]}” They have it from ${title(tale)}.`, { v: v.id, because: [tale.ev], w: 2, d: { tale: tale.id } });
        if (f.moral === 'watch' && !has('watch') && !mooted) v.customs.push({ k: 'watch', since: S.t, text: 'A watch is kept every night.' });
      }
    }
  }
  // A carving fixes how a village tells a tale: the carver's own way of it, for good.
  function carve(p, v) {
    let tale = null, bs = -1; for (const k in p.lore) { const t = taleOf(+k); if (!t || t.lost || t.stone[v.id] != null) continue; const s = (t.told[v.id] || 0) + (t.v === v.id ? 3 : 0); if (s > bs) { bs = s; tale = t; } }
    if (!tale) return null; tale.stone[v.id] = p.lore[tale.id][0]; S.loreRev++; return tale;
  }

  // --- the other ways a tale travels ---------------------------------------------------------------
  // In talk: the bare bones of it, passed on in a few words to someone who has not heard.
  C.gossip = (p, q) => {
    for (const [a, b] of [[p, q], [q, p]]) {
      if (b.age < 4) continue; let tale = null, bw = 0;
      for (const k in a.lore) {
        if (b.lore[k]) continue; const t = taleOf(+k); if (!t || t.lost) continue; const news = !t.far && S.t - t.t < 30 * DAY;
        if (a.village !== b.village && !news && !t.far && !TRAVELS.has(t.kind) && a.lore[k][4] !== 0) continue;      // old doings of one village are not passed on in another
        const w = (news ? 3 : 0.5) + (a.lore[k][4] === 0 ? 1 : 0) + (a.village !== b.village ? 1 : 0); if (w > bw) { bw = w; tale = t; }
      }
      if (!tale || !chance(S, bw >= 3 ? 0.6 : 0.12)) continue;
      const L = a.lore[tale.id], g = copyF(F(tale, L[0])); g.m = []; g.moral = '';
      hear(b, a, tale, derive(tale, L[0], a.id, 'brief', 'passed on only the bones of it', g)); L[1] = S.t;
      C.note(b, `${a.name} told me about ${title(tale)}.`); C.note(a, `Told ${b.name} about ${title(tale)}.`); S.loreRev++; return;
    }
  };
  // A trader swaps a tale with whoever is at the other fire.
  C.exchange = (p, u) => {
    const q = best(C.around(p, 14, (x) => x.village === u.id && x.age >= ADULT && !x.asleep), (x) => bent(x)); if (!q) return;
    for (const [a, b] of [[p, q], [q, p]]) {
      // A visitor brings news of their own fire, and the tales that are worth carrying: old ones, great deeds, wonders. Not who was born first where.
      let tale = null, bs = 0; for (const k in a.lore) { if (b.lore[k]) continue; const t = taleOf(+k); if (!t || t.lost) continue; const news = !t.far && S.t - t.t < 60 * DAY; if (!news && !t.far && !TRAVELS.has(t.kind)) continue; const s = 1 + (t.v === a.village ? 2 : 0) + 0.2 * a.lore[k][5] + (news ? 1 : 0); if (s > bs) { bs = s; tale = t; } }
      if (!tale) continue; hear(b, a, tale, a.lore[tale.id][0]); a.lore[tale.id][1] = S.t;
      C.note(b, `${a.name} of ${village(a.village).name} told me ${title(tale)}.`); C.note(a, `Told ${b.name} of ${village(b.village).name} ${title(tale)}.`);
    }
    S.loreRev++;
  };
  // A lesson: the teacher gives the children a tale, with something to take away from it.
  C.teachTale = (p, kids) => {
    const v = village(p.village);
    for (const t of S.tales) if (t.stone[v.id] != null && !t.lost && !p.lore[t.id]) { learn(p, t.id, [t.stone[v.id], S.t, 1, 0, 9, 0]); C.note(p, `Read ${title(t)} off the standing stone.`); if (t.stage === 'stone') t.stage = 'myth'; break; }      // what is cut in stone can be read off it again
    // What the children have not heard comes first. A tale they all know comes round again only when none of them has had it for a fortnight, the one the teacher has left longest first, and one with a lesson in it a little sooner. Most days the lesson is about something else.
    let tale = null, bs = 0;
    for (const k in p.lore) {
      const t = taleOf(+k); if (!t || t.lost) continue; const Lk = p.lore[k]; let fresh = 0, rest = Infinity;
      for (const q of kids) { const Lq = q.lore[k]; if (!Lq) fresh++; else rest = Math.min(rest, S.t - Lq[1]); }
      if (!fresh && rest < 15 * DAY) continue;
      const s = 0.2 + fresh + (F(t, Lk[0]).moral ? 0.3 : 0) + 0.3 * rnd(S) + 0.7 * clamp((S.t - Lk[1]) / (20 * DAY)); if (s > bs) { bs = s; tale = t; }
    }
    if (!tale || !kids.length) return null;
    const L = p.lore[tale.id], f = F(tale, L[0]), lesson = lessonOf(tale, f);
    if (!f.moral && lesson && tale.stone[v.id] == null && chance(S, 0.5)) { const g = copyF(f); g.moral = lesson; L[0] = derive(tale, L[0], p.id, 'children', `gave it a lesson: “${MORAL[lesson]}”`, g); }
    for (const q of kids) { hear(q, p, tale, L[0]); C.note(q, `${C.callName(q, p)} taught us ${title(tale)}.`); }
    L[1] = S.t; L[5]++; C.note(p, `Taught the children ${title(tale)}.`); S.loreRev++; return tale;
  };
  // Parents may name a child for somebody a tale they carry has made great, if the name is free.
  C.namesake = (m, f) => {
    const taken = new Set(S.people.map((p) => p.name)); let got = null, bs = 0.5;
    for (const q of [m, f]) if (q && !q.gone) for (const k in q.lore) {
      const t = taleOf(+k); if (!t || t.lost || t.kind === 'brothers') continue; const L = q.lore[k], g = F(t, L[0]), h = g.hero ? C.anyone(g.hero) : null;
      if (!(t.far || (h && h.dead && !h.left)) || !g.name || taken.has(g.name)) continue;
      const s = 0.1 * (t.told[q.village] || 0) + 0.1 * L[2] + (h && C.kin(q, h) ? 1 : 0); if (s > bs) { bs = s; got = { name: g.name, tale: t.id, title: title(t) }; }
    }
    return got && chance(S, 0.4) ? got : null;
  };
  // Someone has died. What only they knew goes with them, and a tale nobody living saw becomes a legend.
  C.loreDies = (p, e) => {
    for (const k in p.lore) {
      const t = taleOf(+k); if (!t || t.lost) continue; const name = title(t);
      let others = 0, near = 9; for (const q of S.people) if (!q.gone && q !== p && q.lore[k]) { others++; if (q.lore[k][4] < near) near = q.lore[k][4]; }
      if (!others) {
        if (Object.keys(t.stone).length) { t.stage = 'stone'; emit('lost', `${p.name} was the last who told ${name}. Only the stone remembers it now.`, { who: [p.id], v: p.village, because: [e, t.ev], w: 2, d: { tale: t.id } }); }
        else { t.lost = S.t; t.stage = 'lost'; t.last = p.id; emit('lost', `${p.name} was the last who knew ${name}. The tale died with ${p.sex === 'f' ? 'her' : 'him'}.`, { who: [p.id], v: p.village, because: [e, t.ev], w: 3, d: { tale: t.id } }); }
        S.loreRev++;
      } else if (p.lore[k][4] === 0 && t.stage === 'tale' && !t.seen.some((id) => id !== p.id && C.living(id))) {
        t.stage = near <= 1 ? 'legend' : 'myth'; S.loreRev++;
        emit('legend', `${p.name} was the last alive who saw it. ${name} is a legend now, and only as true as its tellers.`, { who: [p.id], v: p.village, because: [e, t.ev], w: 2, d: { tale: t.id } });
      }
    }
  };
  // Once a day: what has gone unheard for years slips away, and each tale is as near or far from its beginning as its nearest teller.
  C.legendsDaily = () => {
    const day = Math.floor(S.t / DAY), n = new Map();
    for (const p of S.people) {
      if (p.gone) continue;
      for (const k in p.lore) {
        const L = p.lore[k];
        if (L[4] !== 0 && day % 7 === p.id % 7 && S.t - L[1] > (1.5 + 0.4 * L[2] + 0.5 * L[5] + 0.3 * p.skill.lore) * YEAR) { const t = taleOf(+k); delete p.lore[k]; if (t) C.note(p, `I can no longer call to mind how ${title(t)} goes.`); continue; }
        const c = n.get(+k); if (c) { c[0]++; if (L[4] < c[1]) c[1] = L[4]; } else n.set(+k, [1, L[4]]);
      }
    }
    for (const t of S.tales) {
      if (t.lost) continue; const c = n.get(t.id), name = () => title(t);         // (its name is worked out only for a line that says it)
      if (!c) {
        if (Object.keys(t.stone).length) { if (t.stage !== 'stone') { t.stage = 'stone'; S.loreRev++; emit('lost', `Nobody tells ${name()} any more. Only the stone remembers it.`, { v: t.v, because: [t.ev], w: 2, d: { tale: t.id } }); } }
        else { t.lost = S.t; t.stage = 'lost'; S.loreRev++; emit('lost', `Nobody is left who can tell ${name()}. The tale is lost.`, { v: t.v, because: [t.ev], w: 3, d: { tale: t.id } }); }
        continue;
      }
      const now = t.far ? 'myth' : S.t - t.t < 7 * DAY ? 'news' : t.seen.some((id) => C.living(id)) ? 'tale' : c[1] <= 1 ? 'legend' : 'myth', was = t.stage;
      if (now === was) continue; t.stage = now; S.loreRev++;
      if (now === 'legend' && was !== 'myth') emit('legend', t.seen.length ? `Nobody is left alive who saw it. ${name()} is a legend now, and only as true as its tellers.` : `Nobody saw it happen. What is told of ${name()} is guesswork, and will stay so.`, { v: t.v, because: [t.ev], w: 2, d: { tale: t.id } });
      else if (now === 'myth' && was === 'legend') emit('legend', `Nobody living heard ${name()} from anyone who was there. It has passed into myth.`, { v: t.v, because: [t.ev], w: 2, d: { tale: t.id } });
    }
  };
  // A world saved before tales lived in people: give each village's old version to the people of that village.
  C.migrateLegends = () => {
    for (const p of S.people) if (!p.lore) p.lore = {};
    for (const t of S.tales) {
      if (t.vers) continue;
      const e = S.events.find((x) => x.id === t.ev), by = t.by || {}; delete t.by;
      Object.assign(t.truth, { y: '', m: [], moral: '' }); Object.assign(t, { v: e ? e.v : null, stage: 'tale', vers: [{ i: 0, from: -1, by: 0, t: t.t, why: '', note: '' }], stone: {}, told: {}, at: {}, seen: [] });
      if (!KIND[t.kind]) t.kind = 'carving';
      for (const vid in by) {
        const b = by[vid], ver = derive(t, 0, 0, 'old', 'as the village had come to tell it', { name: b.name, hero: b.hero, n: b.n, x: b.x, y: '', where: b.where, m: (b.extra || []).map((x) => BEFORE[x]).filter(Boolean), moral: '' });
        t.told[vid] = b.told || 0; if (b.fixed) t.stone[vid] = ver;
        for (const p of S.people) if (!p.gone && p.village === +vid && p.age >= 7) p.lore[t.id] = [ver, S.t, clamp(b.told || 1, 1, 6), 0, 1, 0];
      }
      for (const id of e ? e.who : []) { const p = C.living(id); if (p && p.age >= 4) { p.lore[t.id] = [0, S.t, 1, 0, 0, 0]; t.seen.push(id); } }
    }
    S.version = 3;
  };

  Object.assign(C, { newTale, taleText, title, held, saga, says, glory, carve, taleOf, storyOf: F });
}
