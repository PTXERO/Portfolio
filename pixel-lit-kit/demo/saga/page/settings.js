// Emberwick Saga, the shell (UI-0): the viewer's settings. One key, 'emberwick-ui', in this browser's localStorage (or the
// storage the caller hands in), read and written inside try/catch: a private window, blocked site data or a storage
// that throws leaves the defaults, and a change made then is kept for this visit only. Never in the world: nothing here
// sees S, so nothing here can reach a save (pack(S)), an export or the keeper. Kept with the world instead, as build 18
// keeps them, and not here: speed, paused, Your clock's mode, back points, the shelf.
//   { v: 1, s: {id: value}, w: {<world>: {id: value}} }   s: per viewer; w: per viewer and world (settings with world: true)
// A setting's default may be a function (Larger text on a 3x phone, Reduced motion where the system asks for it): it is
// asked each time until the viewer changes the setting, and only a change is stored, so a default is never frozen.
export const KEY = 'emberwick-ui';

// The storage to use: the one handed in, else this window's localStorage if reading it is allowed (in a sandboxed frame
// even looking at window.localStorage throws), else none.
function storageOf(given) {
  if (given !== undefined) return given;
  try { return typeof globalThis.localStorage === 'object' ? globalThis.localStorage : null; } catch { return null; }
}

// createSettings({storage, key}) -> { setting(id, spec), get(id), set(id, v), reset(id), settings(), world(key), applyAll(), how }
//   setting(id, {default, label, values, world, apply})   registers one (twice throws); values: the allowed values (a value
//                       stored by another build that is not among them reads as the default); world: kept per world;
//                       apply(v): what a change does (called by set and applyAll)
//   get(id)             the value now (stored, else the default)
//   set(id, v)          stores it (a value not among `values` throws) and applies it; returns whether it reached storage
//   world(key)          the world whose per-world settings get and set read (the page passes the world's seed)
//   how                 'stored' (the storage takes writes), 'visit' (only for this visit) or 'unread' (not yet read)
export function createSettings({ storage, key = KEY } = {}) {
  const SPECS = new Map();
  let data = null, how = 'unread', worldKey = '';
  const store = storageOf(storage);
  function load() {
    if (data) return data;
    data = { v: 1, s: {}, w: {} };
    try {
      const text = store ? store.getItem(key) : null, o = text ? JSON.parse(text) : null;
      if (o && typeof o === 'object') { if (o.s && typeof o.s === 'object') data.s = o.s; if (o.w && typeof o.w === 'object') data.w = o.w; }
      how = store ? 'stored' : 'visit';
    } catch { how = 'visit'; }
    return data;
  }
  const bag = (spec, make) => { const d = load(); if (!spec.world) return d.s; if (!d.w[worldKey] && make) d.w[worldKey] = {}; return d.w[worldKey] || {}; };
  const dflt = (spec) => (typeof spec.default === 'function' ? spec.default() : spec.default);
  function setting(id, spec = {}) {
    if (SPECS.has(id)) throw new Error(`duplicate setting '${id}'`);
    if (spec.values && !spec.values.includes(dflt(spec))) throw new Error(`setting '${id}': its default is not one of its values`);
    SPECS.set(id, { ...spec, id }); return SPECS.get(id);
  }
  function get(id) {
    const spec = SPECS.get(id); if (!spec) throw new Error(`no setting '${id}'`);
    const b = bag(spec, false);
    if (Object.prototype.hasOwnProperty.call(b, id)) { const v = b[id]; if (!spec.values || spec.values.includes(v)) return v; }
    return dflt(spec);
  }
  function write() {
    if (!store) return false;
    try { store.setItem(key, JSON.stringify({ v: 1, s: data.s, w: data.w })); how = 'stored'; return true; } catch { how = 'visit'; return false; }
  }
  function set(id, v) {
    const spec = SPECS.get(id); if (!spec) throw new Error(`no setting '${id}'`);
    if (spec.values && !spec.values.includes(v)) throw new Error(`setting '${id}' cannot be ${JSON.stringify(v)}`);
    bag(spec, true)[id] = v;
    const kept = write();
    if (spec.apply) spec.apply(v);
    return kept;
  }
  function reset(id) { const spec = SPECS.get(id); if (!spec) return false; delete bag(spec, true)[id]; const kept = write(); if (spec.apply) spec.apply(get(id)); return kept; }
  return {
    setting, get, set, reset,
    settings: () => [...SPECS.values()],
    world(k) { worldKey = String(k ?? ''); },
    applyAll() { for (const spec of SPECS.values()) if (spec.apply) spec.apply(get(spec.id)); },
    get how() { return how; },
  };
}
