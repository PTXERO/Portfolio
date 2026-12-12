// Emberwick Saga, the shell (UI-0): refs. One vocabulary for picks, links, Why chips, the card stack, the address bar and
// the viewer's remembered folds: a ref is <prefix><id>, and the id is the record's own id in the world (S.next, saved
// with it, so a ref outlives reloads, exports and imports); where a record has no id, a key made of saved fields. The
// card's kind comes from the record, not from the prefix (a 'b' is a fire, a house, a field or a building).
// Refs never appear in text a watcher reads: they live in href="#card-<ref>", data-ref and data-also.
// The world's own families are registered beside the simulation (demo/saga/tell/refs.js, build 37); the page's shell
// asks the route what a ref is (page/route.js). Reading a ref never writes the world.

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

// A custom's key, from its saved fields: its kind and the minute it began (two of one kind never begin in one minute in
// one village). The ref is c<village id>.<key>, e.g. c1831.saying10723543.
export const customKey = (c) => `${c.k}${Math.round(c.since * 60)}`;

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
