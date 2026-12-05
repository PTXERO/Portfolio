import { createStage, bakeSprite, createSprite, createGround, paintMask, createDayCycle,
  createCharacter, completeSpec, randomSpec, createHitboxes, SLOTS, CLIPS, PRESETS } from '../src/index.js?b=21';

// Character workshop: one editable character in front, the ready-made
// variations lined up behind. Every change rebuilds the model from its spec,
// re-bakes its sheet and swaps the sprite.

const canvas = document.getElementById('stage'), panel = document.getElementById('controls');
const query = new URLSearchParams(location.search), manual = query.get('manual') === '1';

// Size the low-res buffer from the space the page gives it, so the upscale is
// always a whole number.
const room = canvas.parentElement.clientWidth || 360, scale = room >= 720 ? 3 : 2;
const width = Math.floor(room / scale / 2) * 2, height = Math.round(Math.min(width * 0.8, 236) / 2) * 2;
canvas.style.width = `${width * scale}px`; canvas.style.height = `${height * scale}px`;
const stage = createStage({ canvas, width, height, texel: 1 / 32 });

const depth = stage.back.clone().setY(0).normalize().negate();       // away from the camera, along the ground
const spot = (x, z) => stage.right.clone().multiplyScalar(x).addScaledVector(depth, z).setY(0);
const toCamera = Math.atan2(stage.back.x, stage.back.z);              // heading that faces the viewer
const HERO = spot(0, -1.35);
stage.focus.copy(spot(0, 0.35)).setY(1.0);

const mask = paintMask(40, 256, (ctx, at, s) => {
  ctx.fillStyle = 'rgb(215,30,0)'; ctx.fillRect(0, 0, 256, 256);
  const [x, y] = at(HERO.x, HERO.z), r = 1.8 * s, g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r);
  g.addColorStop(0, 'rgba(95,0,0,1)'); g.addColorStop(1, 'rgba(95,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
});
const ground = createGround(stage, { size: 40, mask, blades: ['#1d3a36', '#2c5942', '#4c7d44', '#8aab4e'], flowers: ['#f3e7c4', '#eaa23a', '#d9583a', '#b9a2e2', '#7fc5d8'], soil: '#3b302a' });
stage.scene.add(ground.object);
const cycle = createDayCycle(stage);
const boxes = createHitboxes(stage);

const state = {
  spec: completeSpec(PRESETS.Royal), preset: 'Royal', clip: query.get('clip') ?? 'walk',
  hour: +(query.get('hour') ?? 17.2), turn: !manual, lineup: true, heading: toCamera - 0.5,
  boxes: query.get('boxes') !== '0', target: null, contacts: [],
};
const SECONDS = { idle: 1.8, walk: 0.85, run: 0.55, wave: 1.2, cheer: 0.95, talk: 1.4, work: 1.0, sit: 2.4, sleep: 3.2 };

// --- the variations, baked once, standing behind ---------------------------
const lineup = Object.entries(PRESETS).map(([name, spec], i) => {
  const model = createCharacter(spec), shadow = createCharacter(spec);
  const row = i % 2, col = Math.floor(i / 2), x = (col - 1.5) * 1.45 + (row ? 0.72 : 0), z = 1.0 + row * 1.25;
  model.object.rotation.y = toCamera + (x > 0 ? -0.35 : 0.35);
  const sheet = bakeSprite(stage, model.object, { cell: 96, directions: 1, frames: 8, pose: model.pose('idle') });
  const sprite = createSprite(stage, sheet, { caster: shadow.object, casterPose: shadow.pose('idle') });
  sprite.position.copy(spot(x, z)); sprite.row(0); stage.scene.add(sprite.object);
  model.dispose();
  boxes.attach(sprite, shadow, { fixed: true, data: name });       // the lineup stands its ground
  return { name, sprite, shadow, offset: i * 1.3 };
});

// --- the editable character -------------------------------------------------
let hero = null;
function build() {
  const at = hero ? hero.sprite.position.clone() : HERO;
  if (hero) { boxes.remove(hero.sprite); hero.sprite.dispose(); hero.sheet.dispose(); hero.shadow.dispose(); }
  const model = createCharacter(state.spec), shadow = createCharacter(state.spec);
  const sheet = bakeSprite(stage, model.object, { cell: 96, directions: 16, frames: 8, pose: model.pose(state.clip) });
  const sprite = createSprite(stage, sheet, { caster: shadow.object, casterPose: shadow.pose(state.clip), ownLight: shadow.lights.length ? 0 : -1 });
  sprite.position.copy(at); stage.scene.add(sprite.object);
  model.dispose();
  boxes.attach(sprite, shadow, { data: 'You' });
  hero = { sprite, sheet, shadow };
}
let pending = 0;
const rebuild = () => { clearTimeout(pending); pending = setTimeout(build, 90); };

// Every lamp, flame and wand is a real light, up to the kit's six.
const world = stage.focus.clone();
function lights(dark) {
  let n = 0;
  const add = (sprite, shadow) => {
    if (!sprite.object.visible || !shadow.lights.length) return;
    sprite.sync(); shadow.object.updateMatrixWorld(true);
    for (const l of shadow.lights) {
      if (n >= 6) return;
      l.anchor.getWorldPosition(world);
      const k = 0.3 + 0.7 * dark;
      stage.setLight(n++, [world.x, world.y, world.z], l.color.map((v) => v * k), l.range);
    }
  };
  add(hero.sprite, hero.shadow);
  for (const m of lineup) add(m.sprite, m.shadow);
  for (; n < 6; n++) stage.setLight(n, [0, -50, 0], [0, 0, 0], 1);
}

let last = null;
function frame(time) {
  const dt = last === null ? 0 : Math.min(0.1, Math.max(0, time - last)); last = time;
  if (state.turn && !drag) state.heading += dt * 0.6;
  const sky = cycle.set(state.hour);
  // Tap-to-walk: head for the target; the hitboxes decide how far we get.
  const at = hero.sprite.position;
  if (state.target) {
    const dx = state.target.x - at.x, dz = state.target.z - at.z, far = Math.hypot(dx, dz), step = (state.clip === 'run' ? 3.2 : 1.6) * dt;
    if (far < 0.05) state.target = null;
    else { state.heading = Math.atan2(dx, dz); at.x += dx / far * Math.min(step, far); at.z += dz / far * Math.min(step, far); }
  }
  hero.sprite.face(state.heading).frame(time / SECONDS[state.clip] * 8);
  for (const m of lineup) { m.sprite.object.visible = state.lineup; m.sprite.frame((time + m.offset) / SECONDS.idle * 8); }
  boxes.update();
  if (boxes.resolve()) boxes.update();          // pushed out of someone: re-place the joint boxes
  state.contacts = boxes.contacts();
  boxes.draw(state.boxes);
  report();
  ground.press[0].set(at.x, at.z, 0.5, 1);
  lights(1 - sky.daylight);
  stage.render(time);
}

// --- controls ---------------------------------------------------------------
const h = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids) e.append(k);
  return e;
};
const section = (title, ...kids) => h('section', { className: 'group' }, h('h2', { textContent: title }), ...kids);
const inputs = { slots: {}, build: {} };

function setSpec(spec, preset = null) {
  state.spec = completeSpec(JSON.parse(JSON.stringify(spec))); state.preset = preset;
  reflect(); rebuild();
}
function reflect() {
  for (const s of SLOTS) {
    const i = inputs.slots[s.id], v = state.spec.slots[s.id];
    i.select.value = v.v; if (i.color) { i.color.value = v.c; i.color.disabled = v.v === 'none'; }
    i.row.classList.toggle('off', v.v === 'none');
  }
  inputs.skin.value = state.spec.skin;
  for (const k of Object.keys(inputs.build)) inputs.build[k].value = state.spec.build[k];
  for (const b of presetBar.querySelectorAll('button[data-preset]')) b.setAttribute('aria-pressed', b.dataset.preset === state.preset);
  for (const b of clipBar.children) b.setAttribute('aria-pressed', b.dataset.clip === state.clip);
  specBox.value = JSON.stringify(state.spec);
}
const edit = (change) => { change(); state.preset = null; reflect(); rebuild(); };

const presetBar = h('div', { className: 'chips' },
  ...Object.keys(PRESETS).map((name) => { const b = h('button', { type: 'button', textContent: name }); b.dataset.preset = name; b.onclick = () => setSpec(PRESETS[name], name); return b; }));
const clipBar = h('div', { className: 'segmented', role: 'group', ariaLabel: 'Animation' },
  ...CLIPS.map((clip) => { const b = h('button', { type: 'button', textContent: clip[0].toUpperCase() + clip.slice(1) }); b.dataset.clip = clip; b.onclick = () => { state.clip = clip; reflect(); rebuild(); }; return b; }));

const hourLabel = h('output', { className: 'value' });
const showHour = () => { hourLabel.textContent = `${String(Math.floor(state.hour)).padStart(2, '0')}:${String(Math.floor(state.hour % 1 * 60)).padStart(2, '0')}`; };
const hour = h('input', { type: 'range', min: 0, max: 23.99, step: 0.01, value: state.hour, ariaLabel: 'Hour of day' });
hour.oninput = () => { state.hour = +hour.value; showHour(); };
let turnBox = null;
const toggle = (label, key) => { const box = h('input', { type: 'checkbox', checked: state[key] }); box.onchange = () => { state[key] = box.checked; }; if (key === 'turn') turnBox = box; return h('label', { className: 'check' }, box, label); };

const slotRow = (s) => {
  const select = h('select', { ariaLabel: s.label }, ...s.options.map((o) => h('option', { value: o, textContent: o === 'none' ? 'None' : o[0].toUpperCase() + o.slice(1) })));
  select.onchange = () => edit(() => { state.spec.slots[s.id].v = select.value; });
  let color = null;
  if (s.color !== false) { color = h('input', { type: 'color', ariaLabel: `${s.label} colour` }); color.oninput = () => edit(() => { state.spec.slots[s.id].c = color.value; }); }
  const remove = h('button', { type: 'button', className: 'remove', textContent: '×', ariaLabel: `Remove ${s.label.toLowerCase()}`, title: 'Remove' });
  remove.onclick = () => edit(() => { state.spec.slots[s.id].v = 'none'; });
  const row = h('div', { className: 'row' }, h('span', { className: 'name', textContent: s.label }), select, color ?? h('span', { className: 'swatch-gap' }), remove);
  inputs.slots[s.id] = { select, color, row };
  return row;
};
const slider = (key, label, min, max) => {
  const input = h('input', { type: 'range', min, max, step: 0.01, ariaLabel: label });
  input.oninput = () => edit(() => { state.spec.build[key] = +input.value; });
  inputs.build[key] = input;
  return h('div', { className: 'row' }, h('span', { className: 'name', textContent: label }), input);
};
inputs.skin = h('input', { type: 'color', ariaLabel: 'Skin colour' });
inputs.skin.oninput = () => edit(() => { state.spec.skin = inputs.skin.value; });

const specBox = h('textarea', { readOnly: true, rows: 4, ariaLabel: 'Character spec as JSON', spellcheck: false });
const copy = h('button', { type: 'button', textContent: 'Copy spec' });
copy.onclick = async () => {
  try { await navigator.clipboard.writeText(specBox.value); copy.textContent = 'Copied'; }
  catch { specBox.select(); copy.textContent = 'Select and copy below'; }
  setTimeout(() => { copy.textContent = 'Copy spec'; }, 1600);
};
const random = h('button', { type: 'button', className: 'primary', textContent: 'Randomize' }); random.onclick = () => setSpec(randomSpec());
const strip = h('button', { type: 'button', textContent: 'Remove everything' });
strip.onclick = () => edit(() => { for (const s of SLOTS) state.spec.slots[s.id].v = 'none'; });
const dress = h('button', { type: 'button', textContent: 'Body only' });
dress.onclick = () => edit(() => { for (const s of SLOTS) state.spec.slots[s.id].v = s.group === 'Body' ? s.options[1] : s.id === 'eyes' ? 'dots' : 'none'; });

// What is touching what, in words.
const readout = h('p', { className: 'note readout', textContent: 'Nothing is touching.' }); readout.setAttribute('aria-live', 'polite');
let said = '';
function report() {
  const who = (box) => box.data === 'You' ? 'you' : `the ${box.data}`, whose = (box) => box.data === 'You' ? 'your' : `the ${box.data}'s`;
  const lines = [...new Set(state.contacts.map((c) => c.type === 'solid' ? `${who(c.a)} and ${who(c.b)} block each other`
    : `${whose(c.a)} ${c.a.name.replace(/^.*: /, '')} ${c.type === 'block' ? 'is stopped by' : 'touches'} ${whose(c.b)} ${c.b.name}`))]
    .slice(0, 4).map((t) => t[0].toUpperCase() + t.slice(1)).join('. ');
  const text = lines || 'Nothing is touching.';
  if (text !== said) readout.textContent = said = text;
}
const legend = h('p', { className: 'note legend' });
for (const [kind, color, label] of [['body', '#3ddc6a', 'body (blocks movement)'], ['hurt', '#f2c230', 'can be struck'], ['hit', '#f0473c', 'strikes'], ['block', '#4d9bf0', 'shield'], ['item', '#c57af0', 'carried'], ['touch', '#ffffff', 'touching']])
  legend.append(h('span', { className: 'key' }, Object.assign(h('i'), { style: `background:${color}` }), label));

const byGroup = (group) => SLOTS.filter((s) => s.group === group).map(slotRow);
panel.append(
  section('Variations', presetBar, h('div', { className: 'actions' }, random, dress, strip)),
  section('Animation', clipBar, h('div', { className: 'row' }, h('span', { className: 'name', textContent: 'Time' }), hour, hourLabel),
    h('div', { className: 'actions' }, toggle('Turntable', 'turn'), toggle('Show lineup', 'lineup'))),
  section('Hitboxes', h('p', { className: 'note', textContent: 'Tap the ground to walk there. Bodies block each other; a weapon reports what it touches.' }),
    h('div', { className: 'actions' }, toggle('Show hitboxes', 'boxes')), legend, readout),
  section('Body', h('div', { className: 'row' }, h('span', { className: 'name', textContent: 'Skin' }), inputs.skin),
    slider('height', 'Height', 0.8, 1.2), slider('bulk', 'Build', 0.75, 1.4), slider('head', 'Head size', 0.8, 1.3), ...byGroup('Body')),
  section('Head', ...byGroup('Head')),
  section('Clothing', ...byGroup('Clothing')),
  section('Gear', ...byGroup('Gear')),
  section('Use it', h('p', { className: 'note', textContent: 'This JSON is the whole character. Pass it to createCharacter() to get the same model in your own project.' }), h('div', { className: 'actions' }, copy), specBox),
);

// Drag the picture to turn the character.
let drag = null;
// A press that does not move is a tap: walk to that spot on the ground.
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, heading: state.heading, moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
  if (drag.moved) { state.target = null; state.heading = drag.heading + (e.clientX - drag.x) * 0.015; }
});
canvas.addEventListener('pointerup', (e) => { if (drag && !drag.moved) walkTo(stage.groundAt(e.clientX, e.clientY)); drag = null; });
canvas.addEventListener('pointercancel', () => { drag = null; });
function walkTo(point) {
  const from = stage.focus, dx = point.x - from.x, dz = point.z - from.z, far = Math.hypot(dx, dz), reach = 6;      // stay near the stage
  state.target = { x: from.x + dx * Math.min(1, reach / (far || 1)), z: from.z + dz * Math.min(1, reach / (far || 1)) };
  state.turn = false; turnBox.checked = false;
}

build(); reflect(); showHour();
// Hooks for test/characters.cjs and for tinkering.
window.workshop = { stage, state, frame, build, setSpec, lineup, world: boxes, walkTo, get hero() { return hero; } };
if (!manual) { const loop = (ms) => { frame(ms / 1000); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
else frame(0);
