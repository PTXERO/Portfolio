// Emberwick, the new page: who and what the viewer follows, and the optional account.
// A follow is {kind, ref}: a person (their number), a family (its name), a village (its number), a legend (its number).
// My valley's follows stay in this browser. The shared valley's stay in this browser too, until the viewer signs in to
// an account: then they are the account's, kept by the server (the browser's are taken along, once), so that they are
// there on another device. An account is optional and nameless: the server makes a name and a recovery code, shown once.
// The protocol is the one demo/saga/page/account.js speaks (POST /a/<op>, the session token in a header, never a
// cookie; server/src/accounts.js), and the same keys in this browser, so either page finds the other's session.
const KEY = 'emberwick-account', SHARED = 'emberwick-follows', MINE = 'emberwick-follows-mine';
const KINDS = ['person', 'family', 'village', 'legend'];
const RESTING_WORDS = (until) => `The valley's record book is full for today; it keeps living and writes again at ${new Date(until > 0 ? until : Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;      // (hotfix 55: why 'resting', the day's writes spent)

export async function createFollows({ shared, query, store, valleyKey }) {
  const key = shared ? SHARED : MINE, hears = [];
  const clean = (l) => (Array.isArray(l) ? l.filter((f) => f && KINDS.includes(f.kind) && typeof f.ref === 'string').map((f) => ({ kind: f.kind, ref: f.ref })) : []);
  let list = clean(shared ? store.get(key, []) : (store.get(key, {})[valleyKey] || []));
  let me = shared ? store.get(KEY, null) : null; if (me && !(me.expires > Date.now())) { me = null; store.set(KEY, null); }
  let base = '';
  if (shared) { const m = await import(`../saga/page/shared.js${new URL(import.meta.url).search}`); base = m.httpOf(m.serverUrl(query)); }
  const told = () => { for (const f of hears) f(list); };
  const keepLocal = () => { if (shared) store.set(key, me ? null : list); else { const all = store.get(key, {}); store.set(key, { [valleyKey]: list.slice(-200), ...Object.fromEntries(Object.entries(all).filter(([k]) => k !== valleyKey).slice(-3)) }); } };

  async function ask(op, body = {}) {
    if (!base) return { ok: false, why: 'Accounts belong to the shared valley.' };
    if (!me && !['start', 'signin'].includes(op)) return { ok: false, why: 'Not signed in.' };
    const headers = { 'content-type': 'application/json' }; if (me && me.token) headers.authorization = `Bearer ${me.token}`;
    let r, j = null;
    try { r = await fetch(`${base}/a/${op}`, { method: 'POST', headers, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); j = await r.json(); } catch { return { ok: false, why: 'The server cannot be reached just now.' }; }
    if (j && j.why === 'resting') j = { ...j, why: RESTING_WORDS(j.until) };
    if (j && j.session && j.session.token && me) { me.token = j.session.token; me.expires = j.session.expires; store.set(KEY, me); }
    if (r.status === 401 && me) { me = null; store.set(KEY, null); told(); }
    return j && typeof j === 'object' ? j : { ok: false, why: 'The server said something unexpected.' };
  }
  const fromServer = (rows) => clean((rows || []).map((f) => ({ kind: f.kind, ref: String(f.ref) })));
  // signed in: the browser's follows go to the account once, and the account's are what is followed
  async function carry() {
    if (list.length) await ask('follows', { items: list.slice(0, 200).map((f) => [f.kind, f.ref]) });
    const j = await ask('me'); if (j.ok) { list = fromServer(j.follows); store.set(SHARED, null); told(); }
  }
  if (me) ask('me').then((j) => { if (j.ok) { list = fromServer(j.follows); told(); } });

  const has = (kind, ref) => list.some((f) => f.kind === kind && f.ref === String(ref));
  function toggle(kind, ref) {
    ref = String(ref); const on = !has(kind, ref);
    list = list.filter((f) => !(f.kind === kind && f.ref === ref)); if (on) list = [...list, { kind, ref }].slice(-200);
    keepLocal(); told();
    if (me) ask('follow', { kind, ref, on }).then((j) => { if (j.ok) { list = fromServer(j.follows); told(); } });
    return on;
  }
  const account = {
    get me() { return me ? { id: me.id, name: me.name } : null; }, get can() { return !!base; },
    async start() { const j = await ask('start'); if (!j.ok) return { ok: false, why: j.why || 'No account was made.' }; me = { id: j.account.id, name: j.account.name, token: j.session.token, expires: j.session.expires }; store.set(KEY, me); await carry(); return { ok: true, code: j.code, name: me.name }; },
    async signin(code) { const j = await ask('signin', { code }); if (!j.ok) return { ok: false, why: j.why || 'That code does not open an account.' }; me = { id: j.account.id, name: j.account.name, token: j.session.token, expires: j.session.expires }; store.set(KEY, me); await carry(); return { ok: true, name: me.name }; },
    async signout(all = false) { const j = await ask(all ? 'signoutall' : 'signout'); if (all && !j.ok) return { ok: false, why: j.why || 'Nothing happened.' }; me = null; store.set(KEY, null); told(); return { ok: true }; },
    async download() { const j = await ask('export'); return j.ok ? { ok: true, data: j.data } : { ok: false, why: j.why || 'Nothing came.' }; },
    async erase(code) { const j = await ask('delete', { confirm: 'delete', code }); if (!j.ok) return { ok: false, why: j.why || 'It was not deleted.' }; me = null; store.set(KEY, null); told(); return { ok: true }; },
  };
  return { get list() { return list; }, has, toggle, on: (fn) => hears.push(fn), account, get asked() { return !!store.get('emberwick-valley-asked', false); }, setAsked() { store.set('emberwick-valley-asked', true); } };
}
