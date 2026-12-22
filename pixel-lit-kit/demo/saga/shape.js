// Emberwick Saga: one shape for each kind of object the sim reads all the time: people, what they are doing, animals,
// villages and buildings.
// The JavaScript engine gives an object a hidden class from the fields it has and the order they came in. A person's
// fields used to come in whatever order their life gave them (a save read back, a field added the first time it was
// wanted, one deleted when done with), so nearly every person had a class of their own, many fell back to a slow
// dictionary, and every function that reads people looked their fields up the slow way. Here every person is laid out
// once, in one order, with every field a person can ever have. A field they do not have is undefined. A plain read,
// a truth test, ?., ?? and == null see that exactly as a missing field, and a save leaves it out just as it left out
// the missing one: nothing anybody does changes, only the order of the fields in a saved person. But `in`,
// hasOwnProperty, Object.keys/entries/values, for-in, {...o}, Object.assign from one of these and structuredClone see
// every field as there: never use them on a person, plan, animal, village or building. Never delete a field on one
// either (set it to undefined), and list any new field here: test/shape.cjs fails if one of these kinds of object
// ends up with a field not listed, or in a second hidden class.

// Every field a person can have, in one order: first those every person is born with (see newPerson in sim.js), then
// those that come and go, undefined while they are not had.
function lay(s) {
  return {
    id: s.id, name: s.name, family: s.family, sex: s.sex, born: s.born, age: s.age, mother: s.mother, father: s.father, spouse: s.spouse, kids: s.kids,
    home: s.home, village: s.village, joined: s.joined, g: s.g, skill: s.skill, need: s.need, nt: s.nt, th: s.th, mood: s.mood, rel: s.rel, mem: s.mem,
    mind: s.mind, lore: s.lore, gripe: s.gripe, seen: s.seen, x: s.x, z: s.z, heading: s.heading, act: s.act, leg: s.leg, task: s.task, carry: s.carry,
    in: s.in, io: s.io, asleep: s.asleep, wake: s.wake, wseq: s.wseq, wounds: s.wounds, marks: s.marks, sick: s.sick, preg: s.preg, coat: s.coat,
    renown: s.renown, epithet: s.epithet, why: s.why, say: s.say, work: s.work, role: s.role, hungry: s.hungry, dry: s.dry, last: s.last, lk: s.lk, proj: s.proj,
    // the day's choices and lines: when they chose, a plan that failed, the last meal, a call on a friend, a tale heard,
    // the day they told one, their household, a low spirit, what a gripe began with
    whyT: s.whyT, failed: s.failed, meal: s.meal, call: s.call, fill: s.fill, toldDay: s.toldDay, hh: s.hh, low: s.low, gev: s.gev,
    // company: who they saw asleep under the same roof, the last time they mourned, news to pass on
    slept: s.slept, lastMourn: s.lastMourn, news: s.news,
    // the body: soaked, a chill building, chills had, chilled lately, doses taken, catches had, a sickness not yet showing,
    // immunities, the last case and its event, the day last tended
    soak: s.soak, soakHow: s.soakHow, chl: s.chl, chn: s.chn, chilled: s.chilled, ex: s.ex, exn: s.exn, inc: s.inc, imm: s.imm, lastCase: s.lastCase, lastIll: s.lastIll, tended: s.tended,
    // family and village: promised, widowed, named for a tale, taken in, settling a new village, walking out (build 34)
    betrothed: s.betrothed, widowed: s.widowed, named: s.named, namedFor: s.namedFor, guardian: s.guardian, settling: s.settling, court: s.court,
    // and the rest: blows struck, a thief found out, nights sat up with the sick, a healer's tale told, dead or gone
    blows: s.blows, thief: s.thief, sat: s.sat, healTale: s.healTale, gone: s.gone,
    // lying sick: when they last drank and which of their household saw it (ids), and who last brought them water and when ([id, t])
    drank: s.drank, drankBy: s.drankBy, brought: s.brought,
    // (build 40) a blade beaten out of sky-iron, by its name
    blade: s.blade,
    // (build 41) in out of a storm (what was seen, when, where, the roof), and leaving with a household the lightning drove away
    shel: s.shel, away: s.away,
    // (build 51) a word of sorry owed after a fight ([whom, hour, line]), and the hour they last spoke ill of somebody
    sorry: s.sorry, bm: s.bm,
    // (build 54) the ford they last waded (S.fords id), in a world of the second generation
    ford: s.ford,
  };
}
// What somebody is doing: the plan (its kind, steps, the step it is on, the path being walked, when the step under way
// began and ends), then what only some plans have, undefined in the rest.
function layTask(s) {
  return {
    k: s.k, steps: s.steps, i: s.i, path: s.path, pi: s.pi, t0: s.t0, t1: s.t1,
    // the job's key, the place held for as long as the plan lasts, the note made on sitting down, lying abed sick
    j: s.j, spot: s.spot, cn: s.cn, abed: s.abed,
    // a game: which, where, the carer by, whether at it yet, a little one's, on the green, when it was last drawn out or put in step
    game: s.game, at: s.at, by: s.by, here: s.here, little: s.little, green: s.green, extAt: s.extAt, alignAt: s.alignAt,
    // a call: on whom or by whom, whether host, who is coming over, the friend called on, met on the way, a talk under way
    with: s.with, host: s.host, coming: s.coming, friend: s.friend, met: s.met, talk: s.talk,
    // kept by another's plan (a pupil, a listener, a patient), keeping others, being seen to, at a lesson
    held: s.held, holds: s.holds, tender: s.tender, lesson: s.lesson,
    // (build 57) the fallen star whose lump they are digging out
    star: s.star,
    // a bowl from the pot, and a gift's tries and waits
    bowl: s.bowl, tries: s.tries, waits: s.waits,
    // water being brought to one who lies sick (their id)
    water: s.water,
    // (build 45) those this one keeps apart from, at the fire or at the work (their ids), and why
    apart: s.apart,
    // (build 58) hastened by a god's hand: its line, the seconds of work taken off, the share left
    hx: s.hx,
    // (build 72) the gesture a turn of talk is made with; what was said at the fire of late; counsel taken at the fire to mend a grudge
    gest: s.gest, ft: s.ft, mw: s.mw,
  };
}

// An animal: what every one has from the start, then its flock's village, the place it keeps to, its pack and whether
// it is raiding, its mother, when a young one is due, held for a hunter, shorn, led by somebody, and dead or gone.
function layAnimal(s) {
  return {
    id: s.id, type: s.type, x: s.x, z: s.z, heading: s.heading, act: s.act, leg: s.leg, wake: s.wake, wseq: s.wseq, hp: s.hp, born: s.born, sex: s.sex,
    v: s.v, hx: s.hx, hz: s.hz, pack: s.pack, raid: s.raid, mum: s.mum, due: s.due, res: s.res, shorn: s.shorn, held: s.held, gone: s.gone,
    // (build 40) a called wolf gone back over the edge of the land
    left: s.left,
  };
}

// A village: what it is founded with (see newVillage in town.js), then what it comes to have as it lives, undefined
// until then.
function layVillage(s) {
  return {
    id: s.id, name: s.name, x: s.x, z: s.z, sx: s.sx, sz: s.sz, founded: s.founded, parent: s.parent, stock: s.stock, fuel: s.fuel, pop: s.pop, head: s.head,
    jobs: s.jobs, customs: s.customs, cond: s.cond, has: s.has, rel: s.rel, gather: s.gather, alert: s.alert, px: s.px, pz: s.pz, graves: s.graves,
    harvested: s.harvested, color: s.color, attacks: s.attacks, firsts: s.firsts,
    // the jobs board, the flock, the goods yard's side
    jobsAt: s.jobsAt, plantDue: s.plantDue, herd: s.herd, yr: s.yr,
    // the lie of the land about it, worked out and kept: the green, its benches, the fire's lines, the shore, the wood's edges
    green: s.green, greenAt: s.greenAt, greenKey: s.greenKey, gx: s.gx, gz: s.gz, benches: s.benches, benchKey: s.benchKey, linesFor: s.linesFor,
    shore: s.shore, noShore: s.noShore, edges: s.edges, edgesAt: s.edgesAt, woods: s.woods, treesNear: s.treesNear, deadwood: s.deadwood,
    // food: the day's cooking and porridge, the fishing, beds sown, who was fed, what spoiled, a gift sent
    cooked: s.cooked, porridge: s.porridge, fishery: s.fishery, sownBeds: s.sownBeds, fed: s.fed, spoiled: s.spoiled, gave: s.gave,
    // tales: the children taught, a telling under way, the day's tellings, the last told, carved and set up in stone
    ftalk: s.ftalk, fturns: s.fturns, goneT: s.goneT, rf: s.rf, taught: s.taught, telling: s.telling, tellDay: s.tellDay, tellN: s.tellN, lastTold: s.lastTold, lastCarve: s.lastCarve, lastStone: s.lastStone,
    // roads and lamps
    pave: s.pave, ways: s.ways, waysN: s.waysN, waysAt: s.waysAt, laid: s.laid, lampAt: s.lampAt, lampDay: s.lampDay,
    // wolves; a fouled water jar, a fouled pot, bad meat and where it came from
    wolf: s.wolf, lastAttack: s.lastAttack, jarFoul: s.jarFoul, potFoul: s.potFoul, badMeat: s.badMeat, badSrc: s.badSrc,
    // beds to a hut, lambing, the last split, why it was founded, settled, the years of hunger
    perBed: s.perBed, lambed: s.lambed, lastSplit: s.lastSplit, why: s.why, settled: s.settled, hungerYears: s.hungerYears,
    // those lying sick and thirsty at the last hour (ids), for whoever should bring them water
    thirsty: s.thirsty,
    // (build 40) tools of sky-iron still keeping their edge, and the sky-iron's coming to its forge
    starTools: s.starTools, starEv: s.starEv,
    // (build 43) a trip out to look at new ground under way (its id), and, in a village founded on such ground, the trip it
    // came of and the line of the party's leaving
    trip: s.trip, came: s.came, went: s.went,
    // (build 51) the hour somebody last tried to make peace at its fire
    peaceT: s.peaceT,
    // (build 58) a blessing on it: its line, from and until (ms)
    bless: s.bless,
    // (build 63, the second land) its people's way with names (its syllables, drawn from its mother village's), and what
    // the village itself was named for
    tongue: s.tongue, named: s.named,
    // (build 64) its standing where it is more than a Camp, and what the take-up of standings found there (standing.js)
    lv: s.lv, lvBy: s.lvBy,
    // (build 65, the second land) its first common work: the one under way, the one that gave its standing, the last debate
    // at its fire, the days a holding back was said, and the day its work was last seen to (works.js)
    wk: s.wk, lvW: s.lvW, lvW2: s.lvW2, deb: s.deb, hold: s.hold, kept: s.kept,
    // (build 65.1, the second land) what its way of life founded it for (rim.js: { k, how, w, n, want, why, to, from }), and
    // the last time it sent some of that good back to the settlement it came from (works.js)
    spec: s.spec, specAt: s.specAt,
    // (build 71, the second land) its moot, a work lost and not yet raised again, its third work, its market (moot.js)
    moot: s.moot, lost: s.lost, lvW3: s.lvW3, mkt: s.mkt, prowl: s.prowl, craft: s.craft,
  };
}

// A building: what every one is raised with (see raise in town.js), then a field's growing year, and the gripe it was
// built to answer.
function layBuilding(s) {
  return {
    id: s.id, kind: s.kind, v: s.v, x: s.x, z: s.z, w: s.w, d: s.d, prog: s.prog, step: s.step, work: s.work, got: s.got, owner: s.owner, why: s.why,
    ev: s.ev, t: s.t, var: s.var, hp: s.hp, by: s.by,
    stage: s.stage, sown: s.sown, grow: s.grow, health: s.health, weeds: s.weeds, reaped: s.reaped, sheaves: s.sheaves, next: s.next, blight: s.blight,
    ripe: s.ripe, offered: s.offered, gripe: s.gripe,
    // (build 54) a bridge: the ford it spans, where its builders stand on the two banks, how many tiles of water it spans
    ford: s.ford, ends: s.ends, span: s.span,
    // (build 58) a site: when it last had a load or an hour's work; and, given up, how and since when (work.js giveUp)
    last: s.last, gave: s.gave,
    // (build 57) a hut's roof: thatch or shingle, the record of why it was chosen, when it was last laid, and a roofing
    // again under way (roofs.js)
    roof: s.roof, rw: s.rw, rt: s.rt, re: s.re,
    // (build 72) a ruin: what it was, [when it fell, why, empty since]; a hut: since when nobody has lived in it (ruins.js)
    was: s.was, ruin: s.ruin, et: s.et,
    // (build 65) a common work: who put it, its debate, the households' shares, the kin gifts and the reserve (works.js)
    common: s.common,
  };
}

// What one person keeps of another (person.rel[id]): regard (a), fond talks while courting and of what kind (c, cw),
// where bad blood began (badWhy), its last turns (gWhy), the last fresh trouble (tr), how many slights (sl) and when
// somebody last tried to make peace between them (pz) (build 51); what made a friendship of it (goodWhy) and what has
// warmed it since (fWhy) (build 59).
const layRel = (s) => ({ a: s.a, c: s.c, cw: s.cw, badWhy: s.badWhy, gWhy: s.gWhy, tr: s.tr, sl: s.sl, pz: s.pz, gz: s.gz, goodWhy: s.goodWhy, fWhy: s.fWhy });

const PERSON = new Set(Object.keys(lay({}))), REL = new Set(Object.keys(layRel({}))), TASK = new Set(Object.keys(layTask({}))), ANIMAL = new Set(Object.keys(layAnimal({})));
const VILLAGE = new Set(Object.keys(layVillage({}))), BUILDING = new Set(Object.keys(layBuilding({})));
// (a field this build does not know, from a save kept by another, is kept as it was, after the rest)
const rest = (o, s, known) => { for (const k in s) if (!known.has(k)) o[k] = s[k]; return o; };

// Each in the one shape, from a plain object with its fields: a new one's, or one read back from a save.
export const shapePerson = (s) => rest(lay(s), s, PERSON);
export const shapeTask = (s) => rest(layTask(s), s, TASK);
export const shapeAnimal = (s) => rest(layAnimal(s), s, ANIMAL);
export const shapeVillage = (s) => rest(layVillage(s), s, VILLAGE);
export const shapeBuilding = (s) => rest(layBuilding(s), s, BUILDING);
export const shapeRel = (s) => rest(layRel(s), s, REL);

// A world read back from a save (or copied for a fork): everybody and what they are doing, every animal, village and
// building in the one shape, before anything else holds them.
export function shapeWorld(S) {
  const P = S.people; for (let i = 0; i < P.length; i++) { const p = P[i] = shapePerson(P[i]); if (p.task) p.task = shapeTask(p.task); const R = p.rel; if (R) for (const k in R) R[k] = shapeRel(R[k]); }
  const A = S.animals; for (let i = 0; i < A.length; i++) A[i] = shapeAnimal(A[i]);
  const V = S.villages; for (let i = 0; i < V.length; i++) V[i] = shapeVillage(V[i]);
  const B = S.buildings; for (let i = 0; i < B.length; i++) B[i] = shapeBuilding(B[i]);
}
