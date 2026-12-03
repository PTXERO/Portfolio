# Pixel Lit Kit

A small, no-build Three.js kit for 3D-lit pixel art: models are baked to sprite
sheets that carry normals and depth, then lit live, pixel by pixel, on a
low-resolution orthographic stage.

![Demo at dusk](demo/preview.png)

## Run it

Serve this folder with any static server and open `index.html`:

    python3 -m http.server 8000

Keys `1` `2` `3` switch day, dusk and night. Three.js is vendored in
`vendor/`, so there is nothing to install.

## How the look is made

1. **Low-res stage** (`src/stage.js`). An orthographic camera renders at
   480x270 with one world texel per screen pixel. The camera moves in whole
   texels and the canvas is upscaled with nearest-neighbour.
2. **Bake** (`src/bake.js`). A model is rendered from N directions and M
   animation frames into two textures: *albedo* (flat colour) and *surface*
   (RG normal, B material kind, A depth).
3. **Lit sprites** (`src/sprite.js`). Each sprite is a camera-facing card. Its
   shader rebuilds the normal and world position of every pixel and shades it:
   sky/ground fill, sun, rim, up to six point lights, a soft highlight knee.
   Material kinds give metal highlights, glow, and palette-swap tinting.
4. **Real shadows** (`src/stage.js`, `src/glsl.js`). A shadow is never painted
   on; it is a light that did not arrive. A hidden copy of each model (its
   "caster") is drawn every frame into a depth map for the sun and a distance
   cube for each point light. Every pixel of every sprite and blade of grass
   asks each light's map whether that light reaches it, so each light casts
   its own shadows, as dark as that light is bright. Sun and lamp shadows are
   crisp at the contact point and soften with distance, in a stippled penumbra.
5. **Day cycle** (`src/sky.js`). An hour of the day sets the sun or moon
   direction and colour, sky fill, mist, exposure and lamp bloom. Near the
   horizon the direct light fades, and its shadows fade with it.
6. **Grass** (`src/grass.js`). No geometry: each screen pixel hashes the
   lattice cells below it to find a blade that covers it. Blades have height,
   tone, wind lean, flower heads, flatten under "press" discs, and glow when a
   low sun shines through them.
7. **Post** (`src/stage.js`). Stepped ground mist, dithered lamp halos and a
   Bayer-dithered vignette.

## Use it

```js
import * as THREE from 'three';
import { createStage, bakeSprite, createSprite, createGround, paintMask, createDayCycle } from './src/index.js';

const stage = createStage({ canvas, width: 480, height: 270, texel: 1 / 32 });

const mask = paintMask(40, 256, (ctx) => { ctx.fillStyle = 'rgb(220,30,0)'; ctx.fillRect(0, 0, 256, 256); });
const ground = createGround(stage, { size: 40, mask, blades: ['#1d3a36', '#2c5942', '#4c7d44', '#8aab4e'], flowers: ['#f3e7c4', '#d9583a'] });
stage.scene.add(ground.object);

const makeBall = () => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  mesh.position.y = 0.5;
  mesh.userData.kind = 'tint';                      // 'matte' | 'tint' | 'metal' | 'glow'
  return new THREE.Group().add(mesh);
};
const sheet = bakeSprite(stage, makeBall(), { cell: 64, directions: 8, frames: 1 });

// The sprite is what you see; the caster is what the lights see.
const ball = createSprite(stage, sheet, { tint: '#c9453d', caster: makeBall() });
ball.position.set(1, 0, 2);
stage.scene.add(ball.object);

const day = createDayCycle(stage);
day.set(17.5);                                             // half past five
stage.setLight(0, [0, 1, 0], [1.5, 0.9, 0.4], 6);          // a lamp: position, colour, range
stage.render(performance.now() / 1000);
```

- Model origin is the ground contact point; keep the model inside `cell * texel` world units.
- Animate by passing `pose(object, t)` to `bakeSprite`; pick a column with `sprite.frame(i)` and a row with `sprite.face(heading)`.
- `createDayCycle(stage).set(hour)` drives the sun; or set `stage.uniforms` yourself (`uSunDir`, `uSunColor`, `uSkyColor`, `uGroundColor`, `uRim`).
- `stage.setLight(i, position, color, range)` places up to six shadow-casting point lights.
- Shadow softness: `uSunSoft` and `uPointSoft`. Meshes of kind `glow` never cast shadows.
- A sprite that carries a light (a lantern) takes `ownLight: i`: that light passes straight through its holder, so a lamp held close to the body does not throw a giant wedge of shadow. The holder still casts shadows from every other light.
- `sprite.face(angle)` snaps the drawn image to the nearest sheet row, but the caster and `sprite.heading` keep the true angle, so attach carried lights to `sprite.heading` and they glide instead of jumping.
- `demo/main.js` is the full worked example.

## Characters

`src/character.js` builds people from parts. Open `characters.html` for the
workshop: pick a variation, then swap, recolour or take off any part.

```js
import { createCharacter, PRESETS, randomSpec, SLOTS, CLIPS } from './src/index.js';

const spec = PRESETS.Knight;                    // or randomSpec(), or your own
const model = createCharacter(spec), shadow = createCharacter(spec);
const sheet = bakeSprite(stage, model.object, { cell: 96, directions: 16, frames: 8, pose: model.pose('walk') });
const knight = createSprite(stage, sheet, { caster: shadow.object, casterPose: shadow.pose('walk') });
```

- A spec is plain JSON: `{ build: { height, bulk, head }, skin, slots: { hat: { v: 'pointed', c: '#252a36' }, ... } }`. Anything left out takes a default.
- Eighteen slots (`SLOTS`): head, torso, arms, legs, eyes, hair, beard, hat, top, bottom, shoes, gloves, belt, cloak, scarf, back, right hand, left hand. Every slot, body parts included, accepts `'none'`.
- Five clips (`CLIPS`): idle, walk, run, wave, cheer. Each loops exactly. Limbs follow the clip; everything else follows through on its own joint: capes and scarves trail harder the faster the clip, hat tips and plumes bob, lanterns swing, flames flicker, eyes blink.
- Held lamps, torches and wands stay upright whatever the arm does, and a staff stays planted on the ground. Each is listed in `character.lights` as `{ anchor, color, range }`; read the anchor's world position on the caster copy and pass it to `stage.setLight` (see `demo/characters.js`).
- To add a part, add a builder to `PARTS[slot]` and its name to that slot's `options`.

    node test/characters.cjs

runs twelve checks: every option of every slot shows and can be removed,
removing everything leaves an empty sheet, each slot takes its own colour,
every clip loops, every mesh of every part moves in the walk, cloth trails
with speed, lamps hang upright, and a staff stays planted.

## Hitboxes

`src/collide.js` gives entities collision shapes. Every shape is a capsule (a
segment with a radius): a sphere is a capsule with no length, an upright one
stands in for a cylinder.

```js
import { createHitboxes } from './src/index.js';

const world = createHitboxes(stage);
world.add({ owner: rock, kind: 'body', a: [0, 0.5, 0], b: [0, 1.0, 0], radius: 0.6, fixed: true });
world.attach(knight, shadow);                 // a character's whole set; pass its caster copy

// each frame, after moving things:
world.update();                               // follow owners and animated joints
if (world.resolve()) world.update();          // push solid bodies apart along the ground
for (const c of world.contacts()) {           // { type, a, b, depth, normal, point }
  if (c.type === 'hit') console.log(c.a.name, 'touched', c.b.name);
}
world.draw(true);                             // outlines, touching boxes in white
```

- Kinds: `body` blocks movement, `hurt` can be struck, `hit` strikes, `block` stops a strike, `item` is anything else carried. `contacts()` reports `solid` (two bodies), `hit` and `block` pairs; boxes of one owner never meet each other.
- An owner is anything with a `position` (a sprite). `fixed: true` owners are never pushed; two free owners share the push.
- Ends `a` and `b` are relative to the owner's position and heading, or to `anchor` (any Object3D, such as a joint) so the box follows animation.
- `createCharacter(spec).hitboxes` describes a character's set: one body capsule, hurt capsules on the head, torso, arms and legs, a hit capsule along whatever the right hand holds, an item capsule for the left, a block disc for a shield. Remove a part and its boxes go with it.
- `world.ray(origin, direction)` and `world.near(point, radius)` pick boxes; `stage.groundAt(clientX, clientY)` turns a pointer position into a ground point.
- Every pair is tested each frame (no broad phase), which is fine for tens of entities, not thousands.

    node test/hitboxes.cjs

runs twelve checks on the capsule maths, pushing and sliding, strike and shield
contacts, ray picks, and boxes following a character's animated joints.

## Emberwick: a living world

Open `life.html`. Ten people, six sheep and one fire share a camp. Nobody
follows a script: every few moments each person scores what matters to them
now and goes and does it.

- **Individuals.** Each has four needs (fed, rested, warm, company), a temperament (sociable, diligent, brave, early bird or night owl), a calling, a home tent, an opinion of every other person, and a short memory. Tap anyone to follow them and read what they are doing and why.
- **A shared economy.** The woodcutter fills the woodpile, the fire eats it, and whoever notices it burning low feeds it. The forager fills the pantry, everyone empties it. The pile, the pantry and the flames visibly grow and shrink. Let them run out and the camp goes cold and hungry.
- **Lives that cross.** People seek each other out to talk; talks go well or badly and friendships form or sour. Gossip spreads grudges. The child brings flowers to favourites and scatters the sheep. The elder tells a story when enough people sit by the fire. A full pantry becomes a feast.
- **Trouble.** The rogue raids the pantry when the camp sleeps; if anyone sees, they remember, and the guard gives chase. At dusk a sheep sometimes slips away and the shepherd goes looking by lantern.
- **A chronicle** records what happens, in words.

`demo/life/sim.js` is the whole simulation and draws nothing; tasks are
generator functions, so each reads top to bottom like the thing being done.
It is seeded: the same seed replays the same history (`life.html?seed=3` for
another). `demo/life.js` draws it with the kit: one sheet per person holding
every clip, hitboxes for bodies, carried lamps as real lights.

    node test/life.cjs

runs twelve checks over six simulated days: everyone sleeps and eats, nobody
gets stuck, the economy turns over, people spend their days differently,
relationships move, the chronicle fills, the flock keeps its hours, and a
seed replays exactly.

## Emberwick Saga: a world that writes its own history

`saga.html` is a much larger simulation built on the same kit. Eleven people light a fire in a generated valley and everything after that is theirs: nothing is scripted.

- **The land** (`demo/saga/world.js`): a seeded valley with a river, lakes, rock, forests and soil of varying richness. Trees grow, seed and burn; crops depend on soil, rain and frost; feet wear paths into the grass; four seasons, drought, storms and snow.
- **The people** (`demo/saga/sim.js`): born, raised, aged and buried. Looks and temperament are inherited from both parents. Each has needs, skills, wounds that scar, memories with causes, and opinions of everyone they know. Every choice is scored, and the panel shows what they weighed.
- **The village** (`demo/saga/town.js`): a council decides what to build and says why. Grain becomes bread, ore becomes tools, wool becomes winter coats. When a village is crowded, a family leads people out to found another; villages then trade, send gifts, hold grudges and raid.
- **The story** (`demo/saga/lore.js`): every event records what caused it, so any event can be traced back. Notable deeds become tales. Each village keeps its own version, which drifts with each telling until someone carves it in stone. Omens become beliefs, tales become customs and taboos, rumours accuse the wrong person, and places are named after what happened there.
- **You** (`demo/saga/panel.js`): you are the weather, not the ruler. Send rain, lightning, wolves, a stranger, a good year or a falling star and watch what they make of it.

Three things that are rare in games of this kind:

1. **True foresight.** The world is fully deterministic and can be copied, so "Foresee the year ahead" runs a secret copy forward and shows what *will* happen. Act, foresee again, and it lists which future events you created and which you erased.
2. **Truth versus telling.** The Legends tab shows each tale as it happened next to how each village now tells it, with a log of who changed it.
3. **Why, all the way down.** Click any chronicle entry for its chain of causes; click any person for the options they weighed.

You can also turn back to the start of any earlier year, save and load, download a world, or start a new one from a seed. `?seed=12&skip=72` opens world 12 six years in (skip is in days; a year is 12 days).

The core has no dependency on the browser: `node test/saga.cjs` checks determinism, save and load, forking, and that worlds grow.

## Validate

    node test/validate.cjs

Loads the demo in headless Chromium (needs Playwright) and runs sixteen
checks, including: the sheet holds normals and depth, the hour relights the
scene with no re-bake, the sun, the fire and a lantern each cast their own
shadows, shadows fade as their light fades, a held lantern casts no shadow of its holder,
carried lights move smoothly, wind moves the grass, and a camera
pan is pixel-identical after shifting.

## Limits

- Ground is a flat plane at y = 0.
- Grass receives shadows but does not cast them.
- Each point light redraws the casters six times a frame; six lights is the cap.
- Sheets are baked at load; there is no export to PNG yet.

## Snapshots

- `bc14e8d`: characters, workshop and hitboxes, before the living world was added. `git checkout bc14e8d` to return to it.
