// Emberwick Saga: one shape for each kind of object the sim reads all the time: people, what they are doing, animals.
// The JavaScript engine gives an object a hidden class from the fields it has and the order they came in. A person's
// fields used to come in whatever order their life gave them (a save read back, a field added the first time it was
// wanted, one deleted when done with), so nearly every person had a class of their own, many fell back to a slow
// dictionary, and every function that reads people looked their fields up the slow way. Here every person is laid out
// once, in one order, with every field a person can ever have. A field they do not have is undefined, which reads
// exactly as a missing one does, and a save leaves it out just as it left out the missing one: nothing anybody does
// changes, only the order of the fields in a saved person.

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
    // family and village: promised, widowed, named for a tale, taken in, settling a new village
    betrothed: s.betrothed, widowed: s.widowed, named: s.named, guardian: s.guardian, settling: s.settling,
    // and the rest: blows struck, a thief found out, nights sat up with the sick, a healer's tale told, dead or gone
    blows: s.blows, thief: s.thief, sat: s.sat, healTale: s.healTale, gone: s.gone,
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
    // a bowl from the pot, and a gift's tries and waits
    bowl: s.bowl, tries: s.tries, waits: s.waits,
  };
}

// An animal: what every one has from the start, then its flock's village, the place it keeps to, its pack and whether
// it is raiding, its mother, when a young one is due, held for a hunter, shorn, led by somebody, and dead or gone.
function layAnimal(s) {
  return {
    id: s.id, type: s.type, x: s.x, z: s.z, heading: s.heading, act: s.act, leg: s.leg, wake: s.wake, wseq: s.wseq, hp: s.hp, born: s.born, sex: s.sex,
    v: s.v, hx: s.hx, hz: s.hz, pack: s.pack, raid: s.raid, mum: s.mum, due: s.due, res: s.res, shorn: s.shorn, held: s.held, gone: s.gone,
  };
}

const PERSON = new Set(Object.keys(lay({}))), TASK = new Set(Object.keys(layTask({}))), ANIMAL = new Set(Object.keys(layAnimal({})));
// (a field this build does not know, from a save kept by another, is kept as it was, after the rest)
const rest = (o, s, known) => { for (const k in s) if (!known.has(k)) o[k] = s[k]; return o; };

// Each in the one shape, from a plain object with its fields: a new one's, or one read back from a save.
export const person = (s) => rest(lay(s), s, PERSON);
export const task = (s) => rest(layTask(s), s, TASK);
export const animal = (s) => rest(layAnimal(s), s, ANIMAL);

// A world read back from a save (or copied for a fork): everybody, what they are doing and every animal in the one
// shape, before anything else holds them.
export function shapeWorld(S) {
  const P = S.people; for (let i = 0; i < P.length; i++) { const p = P[i] = person(P[i]); if (p.task) p.task = task(p.task); }
  const A = S.animals; for (let i = 0; i < A.length; i++) A[i] = animal(A[i]);
}
