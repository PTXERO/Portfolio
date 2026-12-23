// Emberwick (build 72): ruins. A world of the second land only.
//
// A hut nobody has lived in for two years loses its roof and stands as a ruin: b.kind 'ruin', b.was what it was, b.ruin
// [when, 'empty' or 'dead', since when it stood empty]. A ruin is nobody's home and holds nothing; it blocks the ground it
// stands on, and after six years nothing of it is left. A settlement whose last fire went out (v.goneT: when it was first
// seen empty) leaves its roofed buildings as ruins thirty days on, and those stand for thirty years. One of a living
// settlement who comes within twenty tiles of such walls has found them (v.rf: [the dead settlement, when, who]): a line
// says so, with where they lie and the year the last fire went out, and it is spoken of at the fire (fireside.js).
// Each day at four in the morning; nothing drawn at random. (tests listen: C.ruinRecs)
import { DAY, YEAR, calendarOf } from './clock.js?b=73';
import { num } from './legends.js?b=73';
import { dist, townName, GRASS } from './world.js?b=73';

export const EMPTY_YEARS = 2, RUIN_YEARS = 6, DEAD_DAYS = 30, DEAD_RUIN_YEARS = 30, FIND = 20;
const FALLS = new Set(['hut', 'store', 'granary', 'smokehouse', 'fold', 'hall', 'loft', 'barn', 'smithy', 'loom', 'tower', 'shrine', 'cellar']);
export const yearOf = (t) => calendarOf(t).year;

export function installRuins(C) {
  const { S, emit, village, note } = C;
  C.ruinRecs = []; C.ruinsOf = () => []; C.ruinSaid = () => null;
  if ((S.gen || 1) < 2) return;
  const r2 = (x) => Math.round(x * 100) / 100, cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const ruinsOf = (v) => S.buildings.filter((b) => b.v === v.id && b.kind === 'ruin');
  C.ruinsOf = ruinsOf;
  function fall(b, why, since) {
    b.was = b.kind; b.kind = 'ruin'; b.ruin = [r2(S.t), why, r2(since)]; b.step = 1; b.prog = 1; b.work = 0; b.re = undefined; b.et = undefined;
    for (const p of S.people) { if (p.home === b.id) p.home = 0; if (p.proj === b.id) p.proj = 0; }
    for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) C.dirty.add((b.z + dz - C.T.Z0) * C.T.W + b.x + dx - C.T.X0);
    C.buildRev++; C.treeRev++;
  }
  function daily() {
    for (const v of S.villages) {
      const live = C.members(v).length > 0;
      if (!live) {
        if (v.old) { for (const b of ruinsOf(v)) if (S.t - b.ruin[0] > DEAD_RUIN_YEARS * YEAR) C.razed(b); continue; }
        if (v.goneT == null) { if (S.buildings.some((b) => b.v === v.id && FALLS.has(b.kind) && b.prog >= 1)) v.goneT = r2(S.t); continue; }
        if (S.t - v.goneT < DEAD_DAYS * DAY) continue;
        const up = S.buildings.filter((b) => b.v === v.id && FALLS.has(b.kind) && b.prog >= 1 && !b.gave);
        if (up.length) {
          for (const b of up) fall(b, 'dead', v.goneT);
          const e = emit('ruin', `The roofs of ${v.name} have fallen in: nobody has lived there since Year ${yearOf(v.goneT)}. ${up.length === 1 ? 'One ruin stands' : `${cap1(num(up.length))} ruins stand`} where its fire was.`, { v: v.id, x: v.x, z: v.z, w: 2, d: { n: up.length, dead: 1, since: v.goneT } });
          for (const f of C.ruinRecs) f({ kind: 'dead', v, n: up.length, e });
        }
        for (const b of ruinsOf(v)) if (S.t - b.ruin[0] > DEAD_RUIN_YEARS * YEAR) C.razed(b);
        continue;
      }
      if (v.goneT != null) v.goneT = undefined;                              // (lived in again)
      for (const b of S.buildings) {
        if (b.v !== v.id) continue;
        if (b.kind === 'ruin') {
          if (b.ruin[1] === 'empty' && S.t - b.ruin[0] > RUIN_YEARS * YEAR) { const o = C.anyone(b.owner); emit('ruin', `Nothing is left of ${o ? `${o.name}'s` : 'the'} old ${b.was} at ${v.name} but a rise in the grass.`, { v: v.id, x: b.x + b.w / 2, z: b.z + b.d / 2, w: 0, d: { b: b.id, gone: 1 } }); C.razed(b); }
          continue;
        }
        if (b.kind !== 'hut' || b.prog < 1 || b.gave || b.re) continue;
        const used = S.people.some((p) => !p.gone && (p.home === b.id || p.proj === b.id));
        if (used) { if (b.et != null) b.et = undefined; continue; }
        if (b.et == null) { b.et = r2(S.t); continue; }
        if (S.t - b.et < EMPTY_YEARS * YEAR) continue;
        const o = C.anyone(b.owner), since = b.et; fall(b, 'empty', since);
        const e = emit('ruin', `${o ? `${o.name}'s` : 'A'} hut at ${v.name} has stood empty since Year ${yearOf(since)}: its roof has fallen in, and it is a ruin now.`, { who: o && !o.gone ? [o.id] : [], v: v.id, x: b.x + b.w / 2, z: b.z + b.d / 2, w: 1, d: { b: b.id, since } });
        for (const f of C.ruinRecs) f({ kind: 'empty', v, b, since, e });
      }
    }
  }
  // (build 73) old walls. The land was lived in before: some forty tiles from the first fire of a world, and from one in three
  // of the fires lit after it, stand the roofless walls of a settlement older than anyone's memory, put there the first
  // day this build sees that fire (S.oldW: the fires looked at). Where they stand, their name and their age come from the
  // world's seed and the fire's own number, never from the world's dice. They are found as any dead settlement's are.
  const h32 = (a, b) => { let h = Math.imul((S.seed | 0) ^ 0x51ed270b, 0x9e3779b1) ^ Math.imul((a | 0) + 0x632be5ab, 0x85ebca6b) ^ Math.imul((b | 0) + 0x1b873593, 0xcc9e2d51); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return h >>> 0; };
  function oldWalls() {
    const W = S.oldW || (S.oldW = {}), T = C.T, L = S.land;
    for (const u of S.villages) {
      if (u.old || W[u.id] || !C.members(u).length || S.t - u.founded < 60 * DAY) continue; W[u.id] = 1; const key = (((S.seed | 0) * 31) | 0) + u.id;
      const first = !S.villages.some((x) => !x.old && x.id < u.id);
      if (!first && h32(key, 1) % 3) continue;
      const clear = (x, z) => { for (let dz = -1; dz <= 6; dz++) for (let dx = -1; dx <= 7; dx++) { const a = x + dx, b = z + dz; if (!T.inside(a, b) || L.kind[T.idx(a, b)] !== GRASS || L.occ[T.idx(a, b)] !== 0) return false; } return true; };
      let at = null;
      for (let k = 0; k < 48 && !at; k++) {
        const ang = (h32(key, 2) % 360 + k * 37) * Math.PI / 180, r = 36 + (h32(key, 3 + k) % 14), x = Math.floor(u.x + Math.cos(ang) * r), z = Math.floor(u.z + Math.sin(ang) * r);
        if (clear(x, z) && S.villages.every((o) => o === u || dist(o.x, o.z, x, z) > 34)) at = [x, z];
      }
      if (!at) continue;
      const nm0 = { rng: h32(key, 99) | 0 }; let name = townName(nm0, false); for (let i = 0; i < 20 && S.villages.some((o) => o.name === name); i++) name = townName(nm0, false);
      const years = 30 + h32(key, 5) % 50, x = C.oldVillage(at[0] + 2, at[1] + 2, name, r2(-years * YEAR));
      C.oldRuin(x, at[0], at[1], 'hut'); C.oldRuin(x, at[0] + 4, at[1] + 1, 'hut'); if (h32(key, 6) % 2) C.oldRuin(x, at[0] + 1, at[1] + 4, 'store');
    }
  }
  C.oldAgo = (x) => Math.round((0 - x.goneT) / YEAR);
  // somebody of a living settlement comes on the walls of a dead one
  function finding() {
    const dead = S.villages.filter((x) => x.goneT != null && ruinsOf(x).length); if (!dead.length) return;
    for (const x of dead) {
      for (const p of S.people) {
        if (p.gone || p.in || p.asleep || p.age < 12 || p.village === x.id || dist(p.x, p.z, x.x, x.z) > FIND + 6) continue;
        const v = village(p.village); if (!v || (v.rf && v.rf[0] === x.id) || (v.rfd && v.rfd[x.id])) continue;
        const rs = ruinsOf(x), near = rs.find((b) => dist(p.x, p.z, b.x + b.w / 2, b.z + b.d / 2) <= FIND); if (!near) continue;
        const where = `${C.compass(x.x - v.x, x.z - v.z)} of ${v.name}`;
        v.rf = [x.id, r2(S.t), p.id, where, rs.length]; (v.rfd || (v.rfd = {}))[x.id] = 1;   // (build 73: v.rfd, each dead place found once by a settlement)
        const nb = x.old && x.nb && x.nb !== p.id ? C.anyone(x.nb) : null; if (x.old && !x.nb) x.nb = p.id;   // who named the place: the first to come on it
        // (build 73: walls older than this world's first fire have no year: they are said to be older than it, and the finder names the place)
        const e = emit('ruinfound', x.old ? `${p.name} of ${v.name} came on old walls ${where}: the ruins of a settlement older than any fire now burning. ${rs.length === 1 ? 'One roofless wall still stands' : `${cap1(num(rs.length))} roofless buildings still stand`} there, and nobody living knows who raised them. ${nb ? `It is the place ${nb.name} called ${x.name}` : `${p.name} called the place ${x.name}`}.`
          : `${p.name} of ${v.name} came on old walls ${where}: the ruins of ${x.name}, where the last fire went out in Year ${yearOf(x.goneT)}. ${rs.length === 1 ? 'One roofless wall still stands' : `${cap1(num(rs.length))} roofless buildings still stand`} there.`, { who: [p.id], v: v.id, x: p.x, z: p.z, w: 3, d: { dead: x.id, n: rs.length, where, ...(x.old ? { old: 1 } : {}) } });
        note(p, x.old ? `Came on old walls ${where}. Nobody knows who raised them. ${nb ? `It is the place ${nb.name} called ${x.name}` : `I have called the place ${x.name}`}.` : `Came on the old walls of ${x.name}. Nobody has lived there since Year ${yearOf(x.goneT)}.`);
        if (!p.in && !p.asleep && !(p.task && (p.task.k === 'flee' || p.task.k === 'fight'))) { p.say = x.old ? 'Old walls. Who lived here?' : `The walls of ${x.name}.`; C.flash.push({ p: p.id, icon: 'tale' }); }
        for (const f of C.ruinRecs) f({ kind: 'found', v, x, p, n: rs.length, e });
      }
    }
  }
  // what one of v may say of ruins found, at the fire (fireside.js): [key, words] or null
  C.ruinSaid = (p, v) => {
    const f = v.rf, x = f && village(f[0]); if (!x || x.goneT == null || !ruinsOf(x).length) return null;
    if (x.old) { const nb = x.nb || f[2]; return [x.id, f[2] === p.id && nb === p.id ? `I came on old walls ${f[3]}, and called the place ${x.name}. Nobody living knows who raised them.` : `There are old walls ${f[3]}, at the place ${nb === p.id ? 'I' : C.anyone(nb)?.name ?? 'one of us'} called ${x.name}. Nobody living knows who raised them.`]; }
    return [x.id, f[2] === p.id ? `I came on the old walls of ${x.name}, ${f[3]}. Its last fire went out in Year ${yearOf(x.goneT)}.` : `The old walls of ${x.name} stand ${f[3]}. Its last fire went out in Year ${yearOf(x.goneT)}.`];
  };
  const hour0 = C.mootHour;
  C.mootHour = () => { hour0(); if (Math.floor(S.t) % 24 === 4) { oldWalls(); daily(); } finding(); };
}
