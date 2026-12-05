// Emberwick Saga: the picture step, shown and chosen. A small button among the tools over the picture says which step of
// look.js the picture is drawn at; pressing it opens a short list: Auto, then each step with what it gives up. The
// watcher's choice is kept in this browser until they choose Auto again.
// For the UI redesign: everything here goes through look's API (rungs, state, set, on('change')), so a clock menu or a
// Comfort section can offer the same list and this button can simply be left out (chip.remove()).
const SHORT = ['Full', 'Steady', 'Light', 'Short', 'Closer', 'Closest', 'Slow'];

export function createChip(look, { tools, debug = false, now = () => performance.now() }) {
  const h = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
  const chip = h('button', { type: 'button', className: 'look' });
  chip.setAttribute('aria-haspopup', 'true'); chip.setAttribute('aria-expanded', 'false');
  const menu = h('div', { className: 'look-menu', hidden: true }); menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Picture');
  const head = h('p', { className: 'look-head', textContent: 'Picture' });
  const items = [['auto', 'Auto', 'Chosen for this machine as it goes: lighter when frames come too slowly, fuller when there is time to spare.'], ...look.rungs.map((r) => [r.id, r.name, r.what])].map(([id, name, what]) => {
    const b = h('button', { type: 'button' }, h('b', { textContent: name }), h('span', { textContent: what }));
    b.setAttribute('role', 'menuitemradio'); b.dataset.id = String(id);
    b.onclick = () => { look.set(id, now()); open(false); chip.focus(); };
    return b;
  });
  menu.append(head, ...items);
  function open(on) {
    menu.hidden = !on; chip.setAttribute('aria-expanded', String(on));
    if (!on) return;
    // over the button if there is room, else under it; never off the side of the window
    const r = chip.getBoundingClientRect(), w = Math.min(320, innerWidth - 16);
    menu.style.width = `${w}px`; menu.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`;
    const tall = menu.offsetHeight, up = r.top - tall - 8 >= 8;
    menu.style.top = `${Math.round(up ? r.top - tall - 8 : Math.min(innerHeight - tall - 8, r.bottom + 8))}px`;
    (items.find((b) => b.getAttribute('aria-checked') === 'true') || items[0]).focus();
  }
  chip.onclick = () => open(menu.hidden);
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { open(false); chip.focus(); }
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
  });
  document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && e.target !== chip) open(false); }, true);
  function show() {
    const s = look.state, name = look.rungs[s.rung].name;
    chip.textContent = debug ? `${SHORT[s.rung]}${s.auto ? '' : '*'} ${s.fps}fps ${s.bound}` : SHORT[s.rung];
    chip.classList.toggle('lit', s.rung > 0);
    chip.title = `Picture: ${name}${s.auto ? ' (Auto)' : ''}. ${look.rungs[s.rung].what}`;
    chip.setAttribute('aria-label', `Picture: ${name}${s.auto ? ', chosen automatically' : ''}. Change`);
    for (const b of items) b.setAttribute('aria-checked', String(b.dataset.id === 'auto' ? s.auto : !s.auto && +b.dataset.id === s.rung));
    fit();
  }
  // how wide the button is now, so that the status line beside it on a phone stops short of it whatever step it names
  function fit() { if (chip.isConnected) document.documentElement.style.setProperty('--chip-w', `${chip.offsetWidth}px`); }
  look.on('change', show); show();
  if (debug) setInterval(show, 1000);
  tools.append(chip); (tools.closest('.saga') || document.body).append(menu); fit();
  return { el: chip, menu, show, open, remove() { chip.remove(); menu.remove(); } };
}
