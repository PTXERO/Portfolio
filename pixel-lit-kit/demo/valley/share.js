// Emberwick, the new page: sharing. A person or a story can be shared as a link to this page, copied to the clipboard
// (navigator.clipboard; where that is not allowed, the old copy command on the selected link; where neither works, the
// link stays selected to be copied by hand). Nothing is sent anywhere: the page only writes the link.
// A link names the valley (the shared one by its number, so that a link to an earlier shared valley says so; My valley
// lives in this browser only, and the sheet says that its link opens here) and the person's number or the story's key.
// arrive(A) opens what the address names, once the valley is there.
import { $, html, IC, setHtml } from './dom.js?b=73';

function linkFor(A, what) {
  // (in the desktop app the page's own address means nothing to anyone else: a link is to the same page on the site)
  const u = new URL(/^https?:$/.test(location.protocol) ? location.href : 'https://ptxero.neocities.org/pixel-lit-kit/valley.html'); u.hash = ''; u.search = '';
  u.searchParams.set('valley', A.shared ? 'shared' : 'mine');
  if (A.shared && A.W.sharedNow.valley != null) u.searchParams.set('n', String(A.W.sharedNow.valley));
  if (A.query.get('server')) u.searchParams.set('server', A.query.get('server'));
  u.searchParams.set(what.kind, String(what.ref));
  return u.href;
}
async function copy(text, input) {
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return 'copied'; } } catch { /* not allowed here: the older way */ }
  try { input.focus(); input.select(); input.setSelectionRange(0, text.length); if (document.execCommand && document.execCommand('copy')) return 'copied'; } catch { /* nor that */ }
  try { input.focus(); input.select(); } catch { /* gone */ }
  return 'byhand';
}
// open(A, { kind: 'person' | 'story', ref, title, line }): title names it, line is the record's own sentence (or empty)
export function open(A, what) {
  const link = linkFor(A, what);
  A.openSheet({ title: what.kind === 'person' ? `Share ${what.title}` : 'Share this story', kind: 'share',
    body: html`${what.line ? html`<p class="lead">${what.line}</p>` : ''}
      <label class="sr" for="sharelink">The link</label><input class="sharelink" id="sharelink" readonly value="${link}">
      <div class="copied" id="sharesaid" role="status" hidden></div>
      <div class="btnrow"><button class="btn primary" data-act="shareCopy">${IC.copy}Copy link</button></div>
      <p class="note">${A.shared ? 'Anyone who opens this link sees the same shared valley, at whatever moment it has reached by then.' : 'My valley is kept in this browser only, so this link opens it here, on this device. It does not send your valley to anyone.'}</p>` });
}
export function install(A) {
  A.acts.share = (el) => {
    const d = el.dataset;
    if (d.kind === 'person') { const p = A.read.anyone(A.sim, +d.ref); if (p) open(A, { kind: 'person', ref: p.id, title: p.name, line: '' }); }
    else { const c = A.storyByKey(d.ref); if (c) open(A, { kind: 'story', ref: c.key, title: '', line: c.text }); }
  };
  A.acts.shareCopy = async () => {
    const input = $('#sharelink'); if (!input) return;
    const how = await copy(input.value, input), said = $('#sharesaid');
    said.hidden = false; said.classList.remove('copied'); void said.offsetWidth; said.classList.add('copied');
    setHtml(said, how === 'copied' ? html`${IC.check}<span>Link copied.</span>` : html`<span>Copying is not allowed here. The link is selected: copy it by hand.</span>`);
    if (how === 'copied') A.toast('Link copied.');
  };
}
// what the address asks to be opened: ?person=<number> or ?story=<key> (and n=<the shared valley's number>)
export function arrive(A) {
  const q = A.query, person = q.get('person'), story = q.get('story'); if (!person && !story) return;
  if (A.shared && q.get('n') != null && A.W.sharedNow.valley != null && String(A.W.sharedNow.valley) !== q.get('n')) return A.toast('That link is from an earlier shared valley. This is the one running now.');
  if (person) { if (A.read.anyone(A.sim, +person)) A.acts.person({ dataset: { id: person } }); else A.toast('Nobody of that link is on record in this valley.'); return; }
  const c = A.storyByKey(story);
  if (c) A.openStory(c); else A.toast('That story is not on record in this valley.');
}
