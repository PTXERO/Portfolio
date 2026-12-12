// Emberwick Saga, the shell (UI-0): refs. One vocabulary for picks, links, Why chips, the card stack, the address bar and
// the viewer's remembered folds: a ref is <prefix><id>, and the id is the record's own id in the world (S.next, saved
// with it, so a ref outlives reloads, exports and imports); where a record has no id, a key made of saved fields. The
// card's kind comes from the record, not from the prefix (a 'b' is a fire, a house, a field or a building).
// Refs never appear in text a watcher reads: they live in href="#card-<ref>", data-ref and data-also.
// Reading a ref reads the world and never writes it.
import { BUILD } from '../build.js?b=36';
import { NAME } from '../town.js?b=36';

// createRefs() -> the registry the shell holds:
//   refKind(kind, prefix, spec)   registers a family of refs ('person', 'p', ...); spec is get(id) or {get, kind?, name?,
//                                 short?, at?, mark?, linkable?}. get(id) gives the record or null (null: a link renders
//                                 as plain text, and the stack refuses it); kind(rec) the card kind (default: the family);
//                                 name(rec) the link text; short(rec) the names a sentence may already use for it, longest
//                                 first (linkify); at(rec) where it is, [x, z] in tiles on this page's ground, or null;
//                                 mark(rec) its highlight ({ring}, {poly}, {line}, {circle}); linkable(rec) false keeps a
//                                 resolvable record out of links (a work nobody living knows). A family or a prefix
//                                 registered twice throws. (ui.md 2.2's two-argument form, refKind(prefix, spec), is the
//                                 same call with the family named after its prefix.)
//   parse(ref)                    {prefix, id} or null (the prefix is the letters before the first digit)
//   resolve(ref)                  {ref, prefix, id, rec, kind, family, spec} or null
//   nameOf, shortOf, posOf, markOf, linkable, kindOf, spec(prefix), prefixes()
export function createRefs() {
  const BY_PREFIX = new Map(), FAMILIES = new Set();
  function refKind(kind, prefix, spec) {
    if (spec === undefined && (typeof prefix === 'object' || typeof prefix === 'function')) { spec = prefix; prefix = kind; }
    if (typeof spec === 'function') spec = { get: spec };
    if (!/^[a-z]+$/.test(prefix || '')) throw new Error(`ref prefix '${prefix}' must be lower-case letters`);
    if (!spec || typeof spec.get !== 'function') throw new Error(`ref kind ${kind} (${prefix}) needs get(id)`);
    if (BY_PREFIX.has(prefix)) throw new Error(`duplicate ref prefix '${prefix}'`);
    if (FAMILIES.has(kind)) throw new Error(`duplicate ref kind '${kind}'`);
    const entry = { ...spec, family: kind, prefix };
    BY_PREFIX.set(prefix, entry); FAMILIES.add(kind);
    return entry;
  }
  // (the prefix is every letter before the first digit, so 't12' is a tale and 'tr12' a tree: prefixes never clash)
  const parse = (ref) => { const m = /^([a-z]+)(\d.*)$/.exec(typeof ref === 'string' ? ref : ''); return m && BY_PREFIX.has(m[1]) ? { prefix: m[1], id: m[2] } : null; };
  function resolve(ref) {
    const p = parse(ref); if (!p) return null;
    const spec = BY_PREFIX.get(p.prefix), rec = spec.get(p.id);
    if (rec == null) return null;
    return { ref, prefix: p.prefix, id: p.id, rec, kind: spec.kind ? spec.kind(rec) : spec.family, family: spec.family, spec };
  }
  const nameOf = (ref) => { const r = resolve(ref); return r ? (r.spec.name ? r.spec.name(r.rec) : ref) : null; };
  const shortOf = (ref) => { const r = resolve(ref); if (!r) return []; const s = r.spec.short ? r.spec.short(r.rec) : [nameOf(ref)]; return (s || []).filter(Boolean); };
  const posOf = (ref) => { const r = resolve(ref); return r && r.spec.at ? r.spec.at(r.rec) || null : null; };
  const markOf = (ref) => { const r = resolve(ref); return r && r.spec.mark ? r.spec.mark(r.rec) || null : null; };
  const linkable = (ref) => { const r = resolve(ref); return !!r && (!r.spec.linkable || !!r.spec.linkable(r.rec)); };
  const kindOf = (ref) => resolve(ref)?.kind ?? null;
  return { refKind, parse, resolve, nameOf, shortOf, posOf, markOf, linkable, kindOf, spec: (prefix) => BY_PREFIX.get(prefix) || null, prefixes: () => [...BY_PREFIX.keys()] };
}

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
// A custom's key, from its saved fields: its kind and the minute it began (two of one kind never begin in one minute in
// one village). The ref is c<village id>.<key>, e.g. c1831.saying10723543.
export const customKey = (c) => `${c.k}${Math.round(c.since * 60)}`;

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
    get: (id) => { const s = S(), m = /^(\d+)\.(\d+)$/.exec(id); if (!s || !m) return null; const x = +m[1], z = +m[2]; return x < s.N && z < s.N ? { x, z, i: z * s.N + x } : null; },
    name: () => 'the ground here', short: () => [], at: (g) => [g.x + 0.5, g.z + 0.5],
  });
  return refOf;
}

// refOf(family, rec, vid?) -> the record's ref (vid: the village a custom is kept in). The inverse of resolve, for the
// world's own families.
export function refOf(family, rec, vid) {
  switch (family) {
    case 'person': return `p${rec.id}`;
    case 'building': return `b${rec.id}`;
    case 'grave': return `g${rec.id}`;
    case 'tale': return `t${rec.id}`;
    case 'event': return `e${rec.id}`;
    case 'village': return `v${rec.id}`;
    case 'custom': return `c${vid}.${customKey(rec)}`;
    case 'animal': return `an${rec.id}`;
    case 'lamp': return `lp${rec.id}`;
    case 'tree': return `tr${rec.id}`;
    case 'place': return `pl${rec.id}`;
    case 'outbreak': return `ob${rec.id}`;
    case 'weather': return 'wx0';
    case 'ground': return `gd${rec.x}.${rec.z}`;
    default: throw new Error(`no ref for a ${family}`);
  }
}
