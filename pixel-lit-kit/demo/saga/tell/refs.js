// Emberwick Saga, the teller (build 37): the world's own refs, and a tale's words as its carriers tell it. Moved here
// from the page's shell (page/refs.js, page/shell.js): these read the world, so they are made beside the simulation,
// wherever it runs, and the page asks them through the one route (demo/saga/tell.js, page/route.js).
//   toldShell(env) -> a shell (page/shell.js createShell) with worldRefs() and telling(): the one a teller holds, bound to
//                     the world it tells of
import { boxOf } from '../world.js?b=67';
import { BUILD } from '../build.js?b=67';
import { NAME } from '../town.js?b=67';
import { num as words } from '../legends.js?b=67';
import { createShell } from '../page/shell.js?b=67';
import { customKey, refOf } from '../page/refs.js?b=67';

// --- the world's own refs: what build 25's world holds, read through the bound sim -----------------------------------
// A list of records found by id: an index made once and kept while the list is the same list, at the same length, with
// the same last record (the sim filters into a new list, pushes, or prunes and pushes: each shows); every hit is checked
// against the list, so a record spliced out is never handed back, and a stale index is made again.
function finder(list) {
  let arr = null, len = -1, last = null, index = new Map();
  const build = (a) => { arr = a; len = a.length; last = len ? a[len - 1].id : null; index = new Map(); for (let i = 0; i < len; i++) index.set(a[i].id, i); };
  return (S, id) => {
    const a = list(S); if (!a) return null;
    if (a !== arr || a.length !== len || (len && a[len - 1].id !== last)) build(a);
    let i = index.get(id);
    if (i !== undefined && a[i].id !== id) { build(a); i = index.get(id); }
    return i === undefined ? null : a[i];
  };
}
const num = (id) => (/^\d+$/.test(id) ? +id : NaN);
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const word = (kind) => (NAME[kind] || kind).replace(/^(a|an|the) /, '');

// The prefixes registered for today's world (ui.md 2.3), and what each resolves to. Kinds later packages add (works,
// gatherings, water, bridges, roads and ways, stars, graveyards, plots, ideas, styles, years, faiths) register their own
// prefixes when their records exist.
export const WORLD_PREFIXES = ['p', 'b', 'g', 't', 'e', 'v', 'c', 'an', 'lp', 'tr', 'pl', 'ob', 'wx', 'gd'];

// registerWorldRefs(refs, getSim): registers the families above on a registry made by createRefs (or a shell). getSim()
// gives the sim being shown (the page binds a new one on load or a new world); every read goes through it at the time
// of reading. Returns the refOf(family, rec) helper that makes a record's ref.
export function registerWorldRefs(refs, getSim) {
  const S = () => getSim()?.S || null;
  const findB = finder((s) => s.buildings), findG = finder((s) => s.graves), findT = finder((s) => s.tales), findE = finder((s) => s.events);
  const findV = finder((s) => s.villages), findA = finder((s) => s.animals), findI = finder((s) => s.items), findL = finder((s) => s.lamps);
  const findTr = finder((s) => s.trees), findN = finder((s) => s.nodes), findPl = finder((s) => s.places), findO = finder((s) => s.outbreaks);
  const at = (o) => (o && o.x != null && o.z != null ? [o.x, o.z] : null);
  const vname = (id) => { const s = S(), v = s && findV(s, id); return v ? v.name : null; };
  const full = (p) => `${p.name}${p.family ? ' ' + p.family : ''}`;
  const short = (p) => [full(p), p.name];
  // people: the living and the dead; somebody who has left the valley resolves to nothing
  const person = (id) => { const s = S(), n = num(id); if (!s || !(n > 0)) return null; if (s.dead[n]) return s.dead[n]; const p = getSim().person(n); return p && !p.gone && !s.dead[n] ? p : null; };
  refs.refKind('person', 'p', {
    get: person, kind: (p) => (S()?.dead[p.id] === p ? 'dead' : 'person'), name: full, short,
    at: (p) => { const s = S(); if (s.dead[p.id] === p) { const g = p.grave && findG(s, p.grave); return g ? [g.x + 0.5, g.z + 0.5] : null; } const q = getSim().pos(p); return [q[0], q[1]]; },
  });
  // buildings: the village's fire (its hearth), a home, a field, anything else built
  const bname = (b) => {
    const v = vname(b.v), owner = b.owner ? person(String(b.owner)) : null;
    if (b.kind === 'hearth') return v ? `the fire of ${v}` : 'a fire';
    if (BUILD[b.kind]?.home && owner) return `${owner.name}'s ${word(b.kind)}`;
    return `${NAME[b.kind] || 'a building'}${v ? ` in ${v}` : ''}`;
  };
  refs.refKind('building', 'b', {
    get: (id) => { const s = S(); return s ? findB(s, num(id)) : null; },
    kind: (b) => (b.kind === 'hearth' ? 'fire' : BUILD[b.kind]?.home ? 'house' : b.kind === 'field' ? 'field' : 'building'),
    name: bname, short: (b) => [bname(b)], at: (b) => [b.x + b.w / 2, b.z + b.d / 2],
    mark: (b) => ({ poly: [[b.x, b.z], [b.x + b.w, b.z], [b.x + b.w, b.z + b.d], [b.x, b.z + b.d]] }),
  });
  refs.refKind('grave', 'g', {
    get: (id) => { const s = S(); return s ? findG(s, num(id)) : null; },
    name: (g) => { const d = S()?.dead[g.who]; return d ? `${full(d)}'s grave` : 'a grave'; }, at: (g) => [g.x + 0.5, g.z + 0.5],
  });
  refs.refKind('tale', 't', {
    get: (id) => { const s = S(); return s ? findT(s, num(id)) : null; },
    name: (t) => getSim().title(t), short: (t) => [getSim().title(t)],
  });
  refs.refKind('event', 'e', {
    get: (id) => { const s = S(); return s ? findE(s, num(id)) : null; },
    kind: (e) => (e.by === 'you' ? 'act' : 'event'), name: (e) => e.text, short: () => [], at,
  });
  refs.refKind('village', 'v', {
    get: (id) => { const s = S(); return s ? findV(s, num(id)) : null; }, name: (v) => v.name, short: (v) => [v.name], at,
  });
  refs.refKind('custom', 'c', {
    get: (id) => { const s = S(), m = /^(\d+)\.([a-z]+\d+)$/.exec(id), v = s && m && findV(s, +m[1]); return v ? v.customs.find((c) => customKey(c) === m[2]) || null : null; },
    name: (c) => c.name || c.text, short: (c) => (c.name ? [c.name] : []), at: (c) => (c.x != null ? [c.x, c.z] : null),
  });
  // animals, and the carcasses they leave
  refs.refKind('animal', 'an', {
    get: (id) => { const s = S(), n = num(id); if (!s) return null; const a = findA(s, n); if (a) return a.gone ? null : a; const it = findI(s, n); return it && it.type === 'carcass' ? it : null; },
    name: (a) => (a.type === 'carcass' ? 'a carcass' : `a ${a.type}`), short: () => [], at: (a) => { if (a.type === 'carcass') return [a.x, a.z]; const q = getSim().pos(a); return [q[0], q[1]]; },
  });
  refs.refKind('lamp', 'lp', {
    get: (id) => { const s = S(); return s ? findL(s, num(id)) : null; }, name: (l) => (l.kind ? 'an iron lantern' : 'a torch on a post'), short: () => [], at,
  });
  // trees and bushes (one id space in the world, so a tree's ref is never a bush's)
  refs.refKind('tree', 'tr', {
    get: (id) => { const s = S(), n = num(id); if (!s) return null; const t = findTr(s, n); if (t) return t; const b = findN(s, n); return b && b.type === 'bush' ? b : null; },
    kind: (t) => (t.stump ? 'stump' : 'tree'), name: (t) => (t.type === 'bush' ? 'a bush' : t.stump ? 'a stump' : 'a tree'), short: () => [], at,
  });
  refs.refKind('place', 'pl', {
    get: (id) => { const s = S(); return s ? findPl(s, num(id)) : null; }, name: (p) => p.name, short: (p) => [p.name], at,
  });
  refs.refKind('outbreak', 'ob', {
    get: (id) => { const s = S(); return s && s.outbreaks ? findO(s, num(id)) : null; },
    name: (o) => { const v = vname(o.v), ill = S()?.ills?.find((i) => i.id === o.s); return `${cap(ill?.name || o.k)}${v ? ` in ${v}` : ''}`; }, short: () => [],
  });
  // the weather now (wx0; weather events, when they are records, take wx<event id>)
  refs.refKind('weather', 'wx', { get: (id) => (id === '0' ? S()?.weather || null : null), name: () => 'the weather', short: () => [] });
  // a ground tile, gd<x>.<z>: made of the tile's place, so it is the same tile in every save of this world
  refs.refKind('ground', 'gd', {
    get: (id) => { const s = S(), m = /^(-?\d+)\.(-?\d+)$/.exec(id); if (!s || !m) return null; const x = +m[1], z = +m[2], [X0, Z0, W, H] = boxOf(s); return x >= X0 && z >= Z0 && x < X0 + W && z < Z0 + H ? { x, z, i: (z - Z0) * W + x - X0 } : null; },      // (build 67: anywhere in the land's box, world.js boxOf)
    name: () => 'the ground here', short: () => [], at: (g) => [g.x + 0.5, g.z + 0.5],
  });
  return refOf;
}

export function toldShell(env = {}) {
  const UI = createShell(env), R = UI;
  UI.worldRefs = () => registerWorldRefs(UI, () => UI.sim);                    // the world's own families; returns refOf
  // telling(taleId, via) -> {who, text} or null: a tale's words as the person you came from tells it ('as Maeya tells it,
  // and ten others'), or with no via (or one who does not carry it) as most of its living carriers tell it. Only the
  // living who hold that very version are counted.
  // about (a person's id): on that person's own card or grave, the caption also says when the name in the telling is no
  // longer theirs (a tale changes in the telling: the deed given to somebody better known, or to the teller's forebear),
  // in the page's own words outside the quoted ones: what the villagers say and what is true are kept apart.
  UI.telling = (taleId, via = null, about = null) => {
    const sim = UI.sim, S = sim && sim.S; if (!S) return null;
    const tale = R.resolve(`t${taleId}`)?.rec; if (!tale) return null;
    const carriers = S.people.filter((p) => !p.gone && !S.dead[p.id] && p.lore && p.lore[tale.id]);
    if (!carriers.length) return null;
    const vp = via ? R.resolve(via) : null;
    let teller = vp && vp.kind === 'person' && carriers.includes(vp.rec) ? vp.rec : null, ver;
    if (teller) ver = teller.lore[tale.id][0];
    else {
      const n = new Map(); for (const p of carriers) n.set(p.lore[tale.id][0], (n.get(p.lore[tale.id][0]) || 0) + 1);
      ver = [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      for (const p of carriers) if (p.lore[tale.id][0] === ver && (!teller || p.lore[tale.id][5] > teller.lore[tale.id][5] || (p.lore[tale.id][5] === teller.lore[tale.id][5] && p.id < teller.id))) teller = p;
    }
    const others = carriers.filter((p) => p !== teller && p.lore[tale.id][0] === ver).length;
    const text = sim.taleText(tale, ver);
    if (!text) return null;
    const f = ver && tale.vers[ver] ? tale.vers[ver].f : tale.truth, other = about != null && tale.truth.hero === about && f.name !== tale.truth.name ? f.name : '';
    return { who: ['as ', UI.L(`p${teller.id}`, teller.name), ' tells it', others ? `, and ${words(others)} other${others === 1 ? '' : 's'}` : '', other ? `. As it is told now the name has become ${other}: it was ${tale.truth.name}.` : ''], text, ver, teller: `p${teller.id}`, n: others + 1, other };
  };
  return UI;
}
