// Emberwick Saga, the shell (UI-0): text with links. A text is a list of parts: strings (and numbers) and link parts
// L(ref, text). Only a record's own refs become links (linkify links the first mention of each ref's short name in a
// sentence the record already wrote; there is no matching of names across the whole world, so two Nekas never collide),
// and only while they resolve: a ref that no longer resolves (a lost work, a pruned event) is plain text. A link is
// <a class="ln" href="#card-<ref>" data-ref="<ref>">: the ref is never in the words.
// R is the shell's ref registry (refs.js createRefs): resolve, nameOf, shortOf, linkable.

// L(ref, text) -> a link part; with no text, the record's name as it is now (or nothing, if it does not resolve)
export const L = (ref, text, R = null) => ({ ref, text: text ?? (R && R.nameOf(ref)) ?? '' });
export const isLink = (p) => !!p && typeof p === 'object' && typeof p.ref === 'string' && !p.nodeType;

// parts(x) -> a flat list of parts (strings and link parts; null, undefined and false dropped, numbers made strings)
export function parts(x) {
  const out = [];
  const add = (p) => { if (p == null || p === false) return; if (Array.isArray(p)) { for (const q of p) add(q); return; } if (typeof p === 'number') out.push(String(p)); else out.push(p); };
  add(x); return out;
}

// A letter, for the edges of a name (so 'Neka' is not found inside 'Nekas').
const LETTER = /\p{L}/u;
const whole = (s, i, n) => !(i > 0 && LETTER.test(s[i - 1])) && !(i + n < s.length && LETTER.test(s[i + n]));
// linkify(text, refs, R) -> parts: the first mention of each ref's names (shortOf, longest first) becomes a link to it.
// Refs that do not resolve, or may not be linked, are skipped; text already linked is not searched again.
export function linkify(text, refs, R) {
  let out = [String(text ?? '')];
  for (const ref of refs || []) {
    if (!R.linkable(ref)) continue;
    const names = R.shortOf(ref).slice().sort((a, b) => b.length - a.length);
    let done = false;
    for (const nm of names) {
      if (!nm) continue;
      const next = [];
      for (const p of out) {
        if (done || typeof p !== 'string') { next.push(p); continue; }
        let i = p.indexOf(nm);
        while (i >= 0 && !whole(p, i, nm.length)) i = p.indexOf(nm, i + 1);
        if (i < 0) { next.push(p); continue; }
        done = true;
        if (i > 0) next.push(p.slice(0, i));
        next.push({ ref, text: nm });
        if (i + nm.length < p.length) next.push(p.slice(i + nm.length));
      }
      out = next;
      if (done) break;
    }
  }
  return out;
}

// plain(x, R) -> the words alone, as a reader sees them
export function plain(x) { let s = ''; for (const p of parts(x)) s += isLink(p) ? p.text : typeof p === 'string' ? p : ''; return s; }

// key(x, R) -> a string that changes exactly when what render(x) draws changes (the words, which refs are live links,
// and to what); setText diffs on it. Nodes have no key: setText does not take them.
export function key(x, R) {
  let s = '';
  for (const p of parts(x)) {
    if (typeof p === 'string') s += p;
    else if (isLink(p)) s += R.linkable(p.ref) ? `\u0000${p.ref}\u0001${p.text}\u0002` : p.text;
    else throw new Error('a text takes strings and links, not nodes');
  }
  return s;
}
// live(x, R): whether any part draws as a link
export const live = (x, R) => parts(x).some((p) => isLink(p) && R.linkable(p.ref));

// h(doc, tag, attrs, ...kids): an element; attrs set as attributes (class, data-*, role, href ...), false or null left out
export function h(doc, tag, attrs, ...kids) {
  const el = doc.createElement(tag);
  if (attrs) for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; el.setAttribute(k, v === true ? '' : String(v)); }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : doc.createTextNode(String(c)));
  return el;
}
// render(x, doc, R) -> a fragment: text nodes, and an <a> for each live link (nodes in x are put in as they are)
export function render(x, doc, R) {
  const f = doc.createDocumentFragment();
  for (const p of parts(x)) {
    if (p && p.nodeType) f.append(p);
    else if (isLink(p)) f.append(R.linkable(p.ref) ? h(doc, 'a', { class: 'ln', href: `#card-${p.ref}`, 'data-ref': p.ref }, p.text) : doc.createTextNode(p.text));
    else f.append(doc.createTextNode(String(p)));
  }
  return f;
}
