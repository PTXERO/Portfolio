// Emberwick Saga, the shared valley: an anonymous account, if you want one (loaded only on the shared valley).
//
// No email, no password, no real name. "Start an account" asks the server for one: it makes a name ("Grey Heron") and a
// recovery code, shown here once, which is the only way back to the account on another device. This browser keeps the
// session token the server gave (in its own storage, sent in a header, never a cookie) and the name; the server keeps
// only keyed hashes of the code and the token. Without an account you watch just the same, and what you follow stays in
// this browser. With one: "Download my data" (everything the server keeps for it, as a file), "Sign out everywhere"
// (every browser signed in to it), and "Delete my account" (which asks for the recovery code as well).
//
// Everything here is written with textContent: nothing the server says becomes markup.

const KEY = 'emberwick-account', FOLLOWS = 'emberwick-follows';
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const save = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window: kept for this visit only */ } };
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) { if (k === 'on') e.onclick = v; else e.setAttribute(k, v); }
  for (const c of kids) if (c != null) e.append(typeof c === 'string' ? document.createTextNode(c) : c);
  return e;
};

// createAccount(box, base) -> { me, follow(kind, ref, on), follows() }. `base`: the server's https address.
const RESTING_WORDS = (until) => `The valley's record book is full for today; it keeps living and writes again at ${new Date(until > 0 ? until : Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;      // (hotfix 55: why 'resting', the day's writes spent)
export function createAccount(box, base) {
  let me = load(KEY, null);                                   // { id, name, token, expires } while signed in here
  if (me && !(me.expires > Date.now())) { me = null; save(KEY, null); }
  let shownCode = null, busy = false, line = '', deleting = false;

  async function ask(op, body = {}) {
    if (!me && !['start', 'signin'].includes(op)) return { ok: false, why: 'Not signed in.' };
    const headers = { 'content-type': 'application/json' };
    if (me && me.token) headers.authorization = `Bearer ${me.token}`;
    let r, j = null;
    try { r = await fetch(`${base}/a/${op}`, { method: 'POST', headers, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); j = await r.json(); } catch { return { ok: false, why: 'The server cannot be reached just now.' }; }
    if (j && j.why === 'resting') j = { ...j, why: RESTING_WORDS(j.until) };
    if (j && j.session && j.session.token && me) { me.token = j.session.token; me.expires = j.session.expires; save(KEY, me); }      // (replaced as it is used)
    if (r.status === 401 && me) { me = null; save(KEY, null); if (!busy) draw(); }      // (signed out elsewhere: the box offers sign-in again)
    return j && typeof j === 'object' ? j : { ok: false, why: 'The server said something unexpected.' };
  }
  const act = (fn) => async () => { if (busy) return; busy = true; line = ''; draw(); try { await fn(); } finally { busy = false; draw(); } };

  // what is followed: in this browser without an account; on the server with one (the browser's are taken along)
  // (one ask for all of them)
  async function carry() {
    const mine = load(FOLLOWS, []).filter((f) => f && typeof f.kind === 'string' && typeof f.ref === 'string').slice(0, 200);
    if (mine.length) { const j = await ask('follows', { items: mine.map((f) => [f.kind, f.ref]) }); if (!j.ok) return; }
    save(FOLLOWS, null);
  }
  async function follow(kind, ref, on) {
    if (me) { const j = await ask('follow', { kind, ref, on }); return j.ok ? j.follows : null; }
    let mine = load(FOLLOWS, []).filter((f) => !(f.kind === kind && f.ref === ref));
    if (on) mine = [...mine, { kind, ref }].slice(-200);
    save(FOLLOWS, mine); return mine;
  }
  async function follows() { if (!me) return load(FOLLOWS, []); const j = await ask('me'); return j.ok ? j.follows : []; }

  const start = act(async () => {
    const j = await ask('start');
    if (!j.ok) { line = j.why || 'No account was made.'; return; }
    me = { id: j.account.id, name: j.account.name, token: j.session.token, expires: j.session.expires }; save(KEY, me);
    shownCode = j.code; await carry();
  });
  const signin = (input) => act(async () => {
    const j = await ask('signin', { code: input.value });
    if (!j.ok) { line = j.why || 'That code does not open an account.'; return; }
    me = { id: j.account.id, name: j.account.name, token: j.session.token, expires: j.session.expires }; save(KEY, me);
    input.value = ''; await carry();
  });
  const download = act(async () => {
    const j = await ask('export');
    if (!j.ok) { line = j.why || 'Nothing came.'; return; }
    const url = URL.createObjectURL(new Blob([JSON.stringify(j.data, null, 2)], { type: 'application/json' }));
    const a = el('a', { href: url, download: 'emberwick-account.json' }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    line = 'Downloaded: emberwick-account.json holds everything the server keeps for this account.';
  });
  const signout = act(async () => { await ask('signout'); me = null; save(KEY, null); line = 'Signed out on this browser. Your recovery code still opens the account.'; });
  const signoutAll = act(async () => {
    const j = await ask('signoutall');
    if (!j.ok) { line = j.why || 'Nothing happened.'; return; }
    me = null; save(KEY, null); line = 'Signed out on every browser. Your recovery code still opens the account.';
  });
  // Deleting asks for the recovery code too (a session alone, if it were stolen, cannot delete the account).
  const erase = (input) => act(async () => {
    if (!deleting) { deleting = true; line = 'Deleting erases the account, what it follows and what it did. It cannot be undone. Type the recovery code and press again to delete.'; return; }
    if (!input || !input.value.trim()) { line = 'Deleting needs the account\'s recovery code.'; return; }
    const j = await ask('delete', { confirm: 'delete', code: input.value });
    if (!j.ok) { line = j.why || 'It was not deleted.'; return; }
    deleting = false;
    me = null; save(KEY, null); shownCode = null;
    line = 'Deleted. The server keeps nothing of the account now; Chronicle lines it called say "someone".';
  });

  function draw() {
    box.replaceChildren();
    if (me) {
      box.append(el('p', null, 'You are ', el('b', null, me.name), ' (a name the game made; nobody typed it).'));
      if (shownCode) {
        box.append(el('p', { class: 'accode-say' }, 'Your recovery code. Save it now: it is shown only this once, and it is the only way back to this account on another browser. The server keeps only a scrambled (keyed hash) form of it.'),
          el('p', { class: 'accode' }, shownCode),
          el('div', { class: 'row' }, el('button', { type: 'button', on: () => { try { navigator.clipboard.writeText(shownCode); line = 'Copied.'; } catch { line = 'Copy it by hand.'; } draw(); } }, 'Copy'), el('button', { type: 'button', on: () => { shownCode = null; line = ''; draw(); } }, 'I have saved it')));
      }
      const code = deleting ? el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '80', 'aria-label': 'Recovery code, to delete', placeholder: 'the recovery code', 'data-acct': 'delete-code' }) : null;
      box.append(el('p', { class: 'muted' }, 'Powers on the shared valley cost Influence (sent from the new page, valley.html). With an account, your pool of Influence is the same on every device you sign in on.'),
        el('div', { class: 'row' }, el('button', { type: 'button', on: download, 'data-acct': 'download' }, 'Download my data'), el('button', { type: 'button', on: signout, 'data-acct': 'signout' }, 'Sign out')),
        el('div', { class: 'row' }, el('button', { type: 'button', on: signoutAll, 'data-acct': 'signoutall' }, 'Sign out everywhere')),
        el('div', { class: 'row' }, code, el('button', { type: 'button', on: () => erase(code)(), 'data-acct': 'delete' }, deleting ? 'Delete for good' : 'Delete my account')));
    } else {
      const input = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '80', 'aria-label': 'Recovery code', placeholder: 'four words and four digits' });
      box.append(el('p', { class: 'muted' }, 'An account is optional: without one you watch just the same, and what you follow stays in this browser. It has no email, no password and no real name. The server makes it a name and a recovery code, and keeps only a scrambled form of the code.'),
        el('div', { class: 'row' }, el('button', { type: 'button', on: start, 'data-acct': 'start' }, 'Start an account')),
        el('div', { class: 'row' }, input, el('button', { type: 'button', on: () => signin(input)(), 'data-acct': 'signin' }, 'Sign in with a code')));
    }
    if (line) box.append(el('p', { class: 'acline', role: 'status' }, line));
    box.append(el('p', null, el('a', { href: './privacy.html' }, 'What an account keeps')));
  }
  draw();
  if (me) ask('me').then(() => draw());                        // (a session that ran out is let go here; a long-lived one renewed)
  return { get me() { return me ? { id: me.id, name: me.name } : null; }, follow, follows, draw };
}
