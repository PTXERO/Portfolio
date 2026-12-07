# Pixel Lit Kit

A small, no-build Three.js kit for 3D-lit pixel art: models are baked to sprite
sheets that carry normals and depth, then lit live, pixel by pixel, on a
low-resolution orthographic stage.

![Demo at dusk](demo/preview.png)

## Run it

Serve this folder with any static server and open `index.html`:

    python3 -m http.server 8000

Keys `1` `2` `3` switch day, dusk and night. Three.js is vendored in
`vendor/`, and so are the two typefaces the Saga page is set in
(`vendor/fonts/`, each with its licence), so there is nothing to install
and nothing is fetched from anywhere else.

## How the look is made

1. **Low-res stage** (`src/stage.js`). An orthographic camera renders at
   480x270 with one world texel per screen pixel. The camera moves in whole
   texels and the canvas is upscaled with nearest-neighbour.
2. **Bake** (`src/bake.js`). A model is rendered from N directions and M
   animation frames into two textures: *albedo* (flat colour) and *surface*
   (RG normal, B material kind, A depth). A mesh is one colour, its
   material's; a geometry that has a `color` attribute is painted vertex by
   vertex instead, so a whole tree, bark and every leaf, can be one mesh.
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
   A model may keep parts for the eye only and parts for the lights only: a
   tree's thousands of leaves are drawn into its sheet once, and its shadow is
   thrown by a dozen plain triangles under its crown.
5. **Day cycle** (`src/sky.js`). An hour of the day sets the sun or moon
   direction and colour, sky fill, mist, exposure and lamp bloom. Near the
   horizon the direct light fades, and its shadows fade with it.
6. **Grass** (`src/grass.js`). No geometry: each screen pixel hashes the
   lattice cells below it to find a blade that covers it. Blades have height,
   tone, wind lean, flower heads, flatten under "press" discs, and glow when a
   low sun shines through them. Grass, trees, bushes, reeds and corn all lean
   to one wind (`WIND` in `src/glsl.js`): the same gusts run across a meadow
   and through a wood, and a turning wind does not make the field jump.
   Between the blades of thick grass the pixel shows the grass's own shade,
   the lower blades seen down between the tips, so a gap reads as depth and
   not as a speck of earth; only where the grass is thin does bare soil show.
7. **Post** (`src/stage.js`). Stepped ground mist, lamp halos in flat rings
   and a Bayer-dithered vignette. A halo is the air about a lamp glowing, so
   what stands well in front of the lamp hides it: a tree between the eye and
   a fire is dark against the glow, not veiled by it.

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
- One model, many sheets: bake each set of poses separately and swap with `sprite.use(sheet, casterPose)`, which keeps the sprite's place and heading. A model that is already standing in the world as a shadow caster can be baked where it stands (it is baked as if at the origin and put back); pass `spin`, its resting rotation about Y.
- `bakeSprite` takes `anchor`, how far up the cell the model's origin sits (an eighth by default). A wide thing on the ground reaches well below its own middle on the screen, so give it a higher anchor instead of a bigger cell.
- A sheet costs two textures and nothing else: 8 bytes a pixel, so a 64-pixel character in 8 directions and 14 frames is about 3.7 MB. It is drawn in a shared scratch target that has the depth buffer, then copied out. Call `sheet.dispose()` when the last sprite using it is gone.
- `sprite.sway(amount, { curve, rate, band, height })` sways a baked sprite in the shared wind by shifting whole rows of texels sideways, more the higher they stand above the foot, so a crown moves and the foot of its trunk stays put. Its shadow leans with it. `band` darkens and lightens rows with the gusts, as wind does to ripe corn. Nothing sways until you ask.
- Baking keeps its materials (`bakeMaterials`): a second bake of the same colours costs a fifth of the first, and every sheet comes out exactly as before.
- `sprite.fade(amount)` lets what is behind show through (0 solid, 1 gone) as a dither fixed to the world's pixel grid, so two faded things in a row share their holes. `sprite.roll(angle)` tips the card over about its foot: a tree coming down. The shadow follows neither.
- Paint a model vertex by vertex: give a geometry a `color` attribute (linear RGB) and the baker multiplies it into the material's colour. Thousands of small parts in one mesh cost one draw to bake.
- `seenOnly(object)` marks a part of a model as for the eye only: it is baked into the sheet, and throws no shadow when the model stands as a caster. `castOnly(object)` marks a part as for the lights only: it throws a shadow and is never drawn. Use them where what is seen is too fine to throw its own shadow well, or too costly: leaves, fur, a fence of a hundred pickets. `object.clone()` keeps the marks, so the copy handed over as `caster` needs nothing more.
- `stage.resize(width, height)` gives the picture a new size in texels without touching the world, its lights or its sheets; `stage.width` and `stage.height` say what it is now. It returns true if anything changed. A canvas that changes size is wiped, so `render()` again before the page is next shown. `demo/saga.js` uses it to keep a picture that fills the window at whatever zoom.
- A world kept on a grid needs a smooth map before the ground reads it, or every tile shows as a square. A 2D canvas can blur a picture (`context.filter`), but not in every browser: iPhones have no such thing, and a page that leans on it draws squares there and nowhere else. `softener(cells, px, blur)` does the sum in plain arithmetic, the same everywhere. It gives a function `soften(source, channels, ax, az, bx, bz)` that returns the pixels of that rectangle of the softened picture of a grid of `cells` by `cells` numbers, `px` pixels to a cell, each cell spread by a Gaussian of `blur` cells. Any rectangle gives exactly the numbers the whole picture would, so a few changed cells cost only their surroundings; put the numbers in a `THREE.DataTexture` and hand that to `createGround` as `mask` or `tint`.
- `createGround(stage, { soft })` sets how the blades' tones gather. At `0` (the default) neighbouring blades share a tone, in light and dark clumps a metre or so across with clear edges. At `1` the clumps become broad, gentle swells and each blade is more its own tone, so one shade gives way to the next over a dithered band instead of an edge. It costs nothing: only the numbers change. The Saga's meadows use `1`; the Campfire and Emberwick keep `0`.
- `stage.patch(texture, x, y, width, height)` sends one rectangle of a data texture to the graphics card, for a map that changes a little at a time (`texture.needsUpdate` sends all of it). `demo/saga/page/groundview.js` keeps the saga's ground this way: tiles and footprints softened into two maps, repainted in blocks of four tiles where something changed.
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

## Trees and bushes

`demo/foliage.js` grows the trees and bushes of all three scenes. A tree is a
plan first (where the stem bends, where each limb goes, where the leaves
gather) and a drawing second, written triangle by triangle into a heap that
becomes one painted mesh however many leaves there are.

```js
import { createHeap, growBroadleaf, timber, leaves, crownShade, ramp, rand } from './demo/foliage.js';

const plan = growBroadleaf(7, 3.3, 2);                // seed, height, size: 0 a sapling, 1 young, 2 grown
const greens = ramp(['#2c6a5a', '#3f8b63', '#80b16a']);   // five tones from three, deepest first
const tree = new THREE.Group();
tree.add(timber(createHeap(), plan.wood, '#5b4134').seen());                                      // stem, roots, limbs
tree.add(leaves(createHeap(), plan.clumps, greens, { r: rand(7), low: plan.low, high: plan.high, centre: plan.centre }).seen('tint'));
tree.add(timber(crownShade(createHeap(), plan), plan.wood, '#5b4134').cast());                    // what the lights see

const sheet = bakeSprite(stage, tree, { cell: 112, directions: 4 });
const sprite = createSprite(stage, sheet, { caster: tree.clone() });
```

- **Leaves are tufts**: small kites lying on the outside of a dark heart, hanging downhill. A tuft's faces do not keep their own normals: each is bent most of the way toward the way the crown faces at that spot, so the light sees a round crown made of round clumps and the eye still sees leaves. Which of five tones a tuft takes says where it sits: pale on top of a clump and at the top of the crown, deep underneath and inside.
- **The same tufts, other colours.** `leaves` draws from a seeded source, so one tree in spring, summer and autumn is the same tree: `fleck` scatters blossom among the tufts, `thin` lets some fall, and a clump's `others` mix a second and third set of colours into it (an autumn crown is gold here and red there). `snowOn` lays snow along bare limbs.
- **Conifers** (`growConifer`, `boughs`, `spire`) are tiers of drooping three-pointed boughs about a dark heart, lighter toward their ends and toward the top; snow whitens the inside of each tier and leaves the tips green.
- **Shadows.** No leaf throws one. `crownShade` lays level plates under the lowest clumps of a crown and `spire` stands a plain cone inside a conifer, both for the lights only: light from above never finds a plate between itself and a leaf, so a crown is never spotted with the shadows of its own clumps, and the stem, the ground and whoever stands beneath are in its shade.
- `heap.mesh(kind)` gives the painted mesh, `heap.seen(kind)` the same for the eye only, `heap.cast()` a bare one for the lights only. Leaves of kind `'tint'` take the sprite's tint and leave the bark alone, so a wood can be a hundred greens from one sheet.
- A grown oak is about 22,000 triangles in a sheet cell of 104 pixels and takes under 20 ms to grow; its caster is about 500.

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

## Emberwick Saga: a world that keeps real time

`saga.html` is a much larger simulation built on the same kit. Eleven people light a fire in a generated valley and everything after that is theirs: nothing is scripted.

**One to one.** A second in the valley is a second. A day is 24 hours and a year is 365 days; the sun rises and sets when it would at that time of year (about sixteen hours of daylight at midsummer, under eight at midwinter). People walk at walking pace, a tree takes a quarter of an hour to fell, a hut takes days, wheat sown in spring is reaped in late summer, and a child takes nine months to arrive. Nothing ticks: every person and animal knows when they will next finish something and the world jumps from one such moment to the next, so a quiet night costs nothing and the same world comes out however it is stepped.

- **Speed.** The slider locks onto 1, 2, 4, 5, 10, 20, 50, 100, 200, 500 and 1000×. Even at 1000× a day takes 86 seconds and a year almost nine hours, so "Let time pass" lives through an hour, the night, a day, a week, a season or a year without drawing it. `?rate=20` opens at a speed.
- **Every action is drawn** (`demo/saga/page/acts.js`): 43 animations layered on the character rig. Felling, limbing and sawing a tree, digging, sowing, reaping, binding sheaves, threshing, weaving wattle, daubing, thatching, cooking, eating, fishing, creeping up on a deer, carrying each kind of load, rocking a baby, standing up by the fire to tell a tale, stooping in at a door. The tool is in the hands only while it is in use, feet keep time with the ground covered, and trees come down.
- **Every building goes up in steps** (`demo/saga/build.js`, `demo/saga/page/stages.js`): 13 kinds, 52 steps. A step needs its materials carried to the site first, takes its hours of somebody's labour, has its own work animation, and shows in the building: stakes and string, post holes, posts, wattle, daub, rafters, thatch, the door hung.
- **Houses** (`demo/saga/page/props.js`, `demo/saga/page/stages.js`, `demo/saga/page/statics.js`): thatch is laid in courses, each lapping the one below, with eaves along its foot and a ridge cap bound along the top; the long house's roof is hipped, its hips capped, the round hut's cone is capped at its point, and the smithy's shingles lie in staggered rows. Gable ends are filled in with daub or boards. A hut's windows and doorway glow with a rushlight while somebody of the household old enough to tend one (seven or more) is inside and awake after dark; a baby awake beside its sleeping parents lights nothing. People go indoors to sleep, or out of rain and snow, so it is mostly on a wet evening that windows glow. The roofs carry snow once snow has fallen, for as long as the ground lies white after it, and lose it with the thaw; a dry frost whitens the ground with rime and leaves the roofs as they are, since no snow has fallen on them (the page watches the sky after every stride of the world it lives, a minute at most, or an hour while `?skip` lets days pass, and the sky changes only on the hour, so no fall of snow and no thaw goes unseen however fast time passes; snow lying on the roofs is remembered when the world is put away in the keeper, and since build 26 when a marker is left too, so that turning back time to it, or `?skip`'s days, bring the roofs back as they were). A window lit, or snow on a roof, goes the frame it stops being so. No house smokes, because no house has a fire in the simulation: flames are drawn on a village's hearth while it has fuel and on fires in the open, as before. A lit or snowy house is a sheet of two frames, made when first wanted: at once on Full, as every sheet is, and on a lighter step only in the time a frame has to spare (meanwhile the house shows its own sheet rather than a look that is no longer so); a hut's own sheet takes about 1.07 times as long to bake as build 24's did (the three huts, timed with each page opened first in turn), inside the 1.2 allowed, and its roof throws its shadow from a plain shell of itself, a slab to a slope, so the lights draw at most a seventh more triangles for a hut than before.
- **Every choice is somebody's** (`demo/saga/sim.js`, `demo/saga/work.js`, `demo/saga/town.js`): there is no village mind. Each person weighs what they could do and their card shows what they chose, what else they considered and why, and a running stream of what is going through their mind. A building exists because one person grew tired of something, walked out, weighed the ground and marked a spot; click it to see who, and their reasons.
- **What they say is so** (`demo/saga/sim.js`, `test/honest.mjs`): every line on a person's card, in their mind and in the bubble over their head is true where they are when it is shown, and claims only what they could know. A child "playing with Daris" is playing beside Daris. "Sitting by the fire with Ama and Tor" names the people at that fire and nobody at a door across the green. "Going in out of the rain" is said in rain. "Had a good talk with Ama" comes after a talk with Ama beside them, and "Taking a bowl from the pot" as a bowl comes out of a pot with stew in it. A line is put right the moment it stops being so: somebody sits down or gets up, the fire is lit or goes out, a tent is struck, the rain comes. Reasons are what the person knew when they chose ("when I looked"), and something they were told names who told them. Nothing checks this while the valley runs: a line is worked out again only when something changes where that person is, as somebody comes or goes at their fire, door or game. `node test/honest.mjs` lives through worlds young and old, a winter, and a staged one where the pot runs dry and somebody dies, and reads every line every villager says, thinks or gives as a reason against the world at that instant; build 25 breaks none of its rules.
- **Sickness has causes** (`demo/saga/sick.js`): nobody falls ill without a cause. The cough comes over the hills with a stranger or on a trader's cart, and the spotted fever, rarely, the same way. From there it goes from person to person by what they actually did: who shared a bed or a roof, sat together at the fire, worked side by side, played, tended or stopped to talk, and who carried and buried the dead. The flux comes out of the water: graves dug above where it is drawn, a body left lying, a rotting carcass, the village's own waste in hot wet weather. The jar carries what fouled the water home to whoever drinks from it there, and a well beside the landing draws a third of it or less. A chill builds in someone soaked and cold (caught in the rain, wading the river in winter, sleeping out on a freezing night) and can go to the chest. Each dose adds up from these, and whether it takes is decided by a threshold fixed for each person, so catching an illness never touches the dice the world runs on. The dice decide only what follows a real cause: how an illness runs and whether it kills, whether a wound festers or a chill goes to the chest, and which sickness the storyteller sends with a stranger. The sick lie abed at home ("Lying abed: coughing, day 3.") and their card says why ("I was sick with the cough"). Someone brings them water: a housemate who is awake and well, or failing that kin or a friend, dips a cup from the jar, carries it in and gives it kneeling ("Briwen lay sick with the cough and had had nothing to drink since this morning", said only by one who saw that drink), and the cup carries whatever fouls the jar and the giver stays close a while; one with nobody to bring it gets up, parched, drinks at the jar and lies down again. `node tools/sickbands.mjs` measures how far each sickness goes against the bands it is meant to keep. The flux keeps to its band now that the next well cook's boil clears a pot the sick cooked in, and the village's waste rots faster in the warm by a doubling every ten degrees, not faster than that: it breaks out among two or more in a village about once a year and reaches about a quarter of it. The cough is not tuned yet. A stranger often gives it to nobody, and most outbreaks stop at one or two, but where it takes hold in a small village it can still run through nearly everyone. An outbreak opens with its first case, ends a week after the last one, and gets a name when it was big ("Kawen's Cough"). Open a sickness in the Chronicle and it shows the true chain, up to three links ("Siwyn shared a bed with Briwen, who had the cough. Briwen shared a bed with Sodric, who had the cough, before anyone knew Sodric was sick."), then what the village says ("They say Kawen brought it over the hills."), whether that is right or wrong, and that the village does not know the chain. A fever in a world kept by an older build becomes a case with whatever is known of its cause.
- **The land** (`demo/saga/world.js`, `demo/saga/wild.js`): a seeded valley with a river, lakes, rock, forests and soil of varying richness. Weather by the hour, seasons by the day of the year, fire and growth. Oaks and pines stand at three ages and change with the year: blossom in spring, reds and golds in autumn, bare twigs and snow in winter. No two trees of a wood are the same shape or quite the same green, and a tree felled in autumn lies in autumn leaves.
- **Everything that lives has a life** (`demo/saga/wild.js`, `demo/saga/town.js`). A tree is given its span when it seeds: a pine a century or so, an oak two or three. Deer browse the saplings, drought takes the young, a storm now and then takes a grown tree, and one that reaches its years dies standing: bare for a few seasons, then down, and deadwood for whoever finds it. An oak stump sends up new shoots; a pine stump rots away. Berry bushes take two years to bear, seed others, and die in their teens. Every animal has a sex and a birthday. Deer rut in autumn and drop their fawns in late spring, wolves have one litter a pack in the den each spring, ewes go to the ram in autumn and lamb in spring, with twins from the older mothers. The young are drawn small, keep by their mothers for months and grow through the year; the old die of their years, the weak in hard winters, and wolves take the fawns and the old first. A village with no ram barters for one, buys from the drover who comes through twice a year, and kills its spare males for meat at Martinmas. Nobody hunts in fawning time while there is anything else to eat.
- **Footpaths** (`demo/saga/sim.js`, `demo/saga/world.js`, `demo/saga/page/groundview.js`): nobody lays a path. Every walk leaves its footprints on a grid a quarter of a metre fine, exactly along the line walked. One crossing does nothing to grass; a dozen leave a line in it; a hundred or so leave bare earth. A beaten path is a fifth faster to walk than grass (much less of that in mud), so anybody choosing a way prefers one that is already there, and will go round by a path if that is quicker than straight across: the ways people take gather into a few paths. In the growing season grass takes back whatever nobody walks, so the ground round a fire is grass crossed by worn lanes, not one bare yard. The ground draws them as smooth ribbons whichever way they run: the footprints are softened by the kit's own arithmetic and laid over the softened tiles, in every browser alike.
- **Roads and lights** (`demo/saga/town.js`, `demo/saga/work.js`): once a village builds in stone it starts carrying gravel to the ways that matter to it: from the fire to each door, and towards the next village. Only ground already worn bare by use is laid, a tile or two a day outwards from the fire, as long as there is rock within reach, so a road is a ribbon between places. Gravel is faster than earth and does not turn to mud or grow over. With a smith and iron tools the gravel is relaid as cobbles, a wider street. New houses, stores and workshops choose ground beside a path, never across one. When there are a few houses, torches go up on posts beside the road where the doors are; somebody takes a brand from the fire at dusk and lights them, they burn out in the night or go out in a storm, and a smith replaces them with iron lanterns that last till morning. Each is a real light in the picture: the six nearest the middle of the view are lit, each fading before it gives way to another.
- **The fire is kept** (`demo/saga/work.js`, `demo/saga/sim.js`): a village keeps two logs at the store for tonight's fire (a log burns six hours: one lit at dusk, one to keep it in), three while a gathering is coming or under way. Builders, the oven, the forge and anyone putting up a lamp take only what is above that, and so does a fire lit by day to cook or against a cold day: with less, the pot waits for the evening fire. The lamps are lit with a brand from the fire and take nothing from the store. A village with wood to spare lights its evening fire an hour and a half before sunset; one with no more than the two kept logs waits for dusk, or for an hour before a gathering due that day, so that its last wood is not burnt away in daylight. In the hour and a half before the day's work stops, somebody puts a log on if the fire will not last until half past ten ("the fire will not last the evening"), so a fire lit at dusk is not left to die at ten with the second log still at the store. From an hour before a wedding, festival or feast until it ends, if the fire would be out before the end and there is a log in the store, one person (two in a village of thirty or more, the second only while one log will not see it out) feeds it before joining in and says why ("The festival is about to begin, and the fire is out. Seeing to it."): never a child, somebody sick or carrying the dead, nor somebody parched, starving or frozen, or the one who should be bringing water to a sick neighbour. Where no grown tree is left near a village, firewood is picked up under the young ones. Over 90 days of the year-10 world (`test/fixtures/saga-b24-y10.json.gz`) the dark evening hours until ten with the fire lit went from 7% to 96% (by village 100%, 98%, 100%, 87% and 96%), and wood brought in from 173 logs to 1029; no village had a dark evening hour with a log in its store and the fire cold. Hartrest's 13% are hours with no wood at all: no grown tree is within reach, and it picked up all the dead wood that fell round it, 121 logs in the 90 days (about 1.3 a day, where a winter evening burns two). Its four festivals had a cold hearth in all 20 of their dark hours before and in none after; in the year-3 world over a year, 3 cold dark hours of 12 (with 169 and 14 logs in the store) before and none of 18 after. Building in the year-10 world over 90 days, one run: 3 buildings finished before (two tents and a monument) and 2 after (a hut and a tent), with 4 logs put into building sites before and 34 after. Nine runs each of a young and a lived world, a year apart, are within the chaos of the world before this last change on every headline count (the ensemble judge of `tools/fixtures.mjs`: least p 0.15), buildings among them (41.1 against 41.6, and 91.2 against 92.2).
- **Room for one** (`demo/saga/sim.js`, `demo/saga/work.js`, `demo/saga/town.js`): a place by the fire, a spot on the bank, a turn at the well, a seat in the sun, the step of a friend's door: each holds one person, who takes it when they set out and keeps it until they leave. Somebody who finds every place taken does something else. Nobody stands inside anybody else.
- **The storehouse yard** (`demo/saga/town.js`, `demo/saga/work.js`): a storehouse keeps clear ground beside it for its heaps of wood, stone, thatch, sheaves, food and the water jar. Nobody may lay a field or raise a hut on it, and it lies on whichever side has the room (the door side first, then right, left, behind), so goods are never heaped on a field or against a house. Whoever drinks from the jar, takes wood or comes to look in the store goes to that side.
- **Wind** (`demo/saga/page/weatherview.js`, `demo/saga/page/statics.js`, `demo/saga/page/props.js`): trees, bushes, reeds and corn sway in the same wind as the grass, gently on a breezy day and hard in a storm, and their shadows lean with them. A village's banner waves as one piece of cloth.
- **The story** (`demo/saga/lore.js`): every event records what caused it, so any event can be traced back. Places get names from what happened there, the sky is read for omens, and a rumour can fasten on the wrong person.
- **The record read as stories** (`demo/saga/story.js`): the Chronicle keeps one line for every thing that happened, so a hungry month or a long quarrel is many lines that say nearly the same. `sim.story` reads those lines as stories: a village's hunger with how many times it came and how often neighbours carried food, a quarrel counted ("their 15th fight"), the raids one village made on another's store, whom a village blamed and whether it was so, a sickness from its first case to its last, a building from the ground marked out to the day it was finished, a tale's spread, and each birth, death, wedding, founding and act of yours on its own. Every story is one sentence, and every number in it is a count of lines on the record. A story has a why where the record gives one: the nearest cause of another kind (a fight's why is never another fight), marked long-standing when it is more than a year older. Stories are ranked by worth, not by raw weight (the kind of thing, how rare it was that year, deaths, the people and villages it touched), so the fortieth fight sits below the first wedding. It tells what happened since a mark as five headlines and a count of the rest, says who somebody was at the time of a line as far as the record can truly tell (their age and village then, whom a village looked to; their trade only as it is today, said as today's), and gives a date in words ("12 days ago") beside the full date. It only reads: it draws no dice, writes nothing into the world and does nothing until it is asked.
- **Legends** (`demo/saga/legends.js`): a tale is not something a village has. It is in the head of each person who carries it, the way they heard it. Those who saw a thing happen carry it as it was; everybody else has it from somebody. Of an evening a person may decide to stand up by the fire and tell one, and their card shows which, to whom and why (a child has not heard it, it was a year ago to the day, the one it is about is sitting right there, the wolves are about again). The others decide for themselves whether to listen. A teller mostly tells it as they had it, and now and then changes it, always for a reason of their own that stays on record: misremembering, making it worth the hearing, boasting, family pride, a grudge, a lesson for the children, not believing the wonder in it, giving the deed to a more famous name. Somebody who was there can stand up and set the teller right. When the last of them is dead nobody can, and the tale is a legend, and later a myth. Tales also travel in gossip, in lessons, with traders, and with strangers, who bring tales older than anyone living. A village keeps its own tales and those of the fire its founders left; what happened at somebody else's fire is news once, and only a great deed or a wonder goes on being told there. People can only take so many tales in a week, so tales compete for the evenings: one with more to it is told more often, the embellished telling tends to win, and a plain one is let lie until it is forgotten. What is told often has consequences: a name for its hero, a feast kept on the day it happened, a taboo, a saying the village lives by, a child named after somebody in it. A carver can fix one village's telling in stone. A tale nobody carries any more is lost.
- **You** (`demo/saga/page/clockpane.js`): you are the weather, not the ruler. Send rain, lightning, wolves, a stranger, a good year or a falling star and watch what they make of it. The Powers button beside the picture opens them.
- **Tap anything**: a person for their mind, a building for its story, an animal for its age, sex and whether it is with young, a tree for its kind and years, a lamp, or the ground for how worn or how well made the path under your finger is.

Three things that are rare in games of this kind:

1. **True foresight.** The world is fully deterministic and can be copied, so "A day ahead" (or a week, a season, a year) runs a secret copy forward and shows what *will* happen. Act, foresee again, and it lists which future events you created and which you erased.
2. **Truth versus telling.** The Lore book's Told differently page shows what happened next to every way it is now told, who first told it that way, when and why, who stood up and said it was not so, and who alive still saw it. Each person's card lists the tales in their head and who they had them from.
3. **Why, all the way down.** Tap why on any line of the Chronicle for its chain of causes; tap any person for the options they weighed.

**The page** (`saga.html`, `demo/saga.css`, `demo/saga/page/furniture.js`, `cards.js` and the books, `book_*.js`). The picture fills the window and the furniture lies on it, made of what the valley is made of: dark timber, firelight, straw and bone, in whole pixels. The lettering is Jersey 10 at the one size where each dot of it is one pixel, with Jacquard 12, a pixel blackletter, for titles (both from the Soft Type Project, under the SIL Open Font License; the files and their licences are in `vendor/fonts/`). Icons are 9 by 9 bitmaps, what somebody is thinking stands in the same speech bubble that floats over their head, and every bar is cut into pips.

- **Tap anything for its card** (`demo/saga/page/cards.js`): a person, a building, a grave, an animal, a tree, a lamp, a village's green, a name on the map. A card says what the thing is and what it is doing now, then why, in the person's own words where there are any. Below that come its sections, each folded to one line; a tap opens one. Names in a card are links, and a link opens that card on top. Back (or the phone's back gesture) goes to the card before; × goes back to the bare picture. Somebody whose card is open is followed and kept in the part of the picture the card leaves free.
- **Four books** lie in the bar, each asking one question. **Village**, how are we doing: a village's stores, what is on their minds, what they need, what is being built and why, who leads and how many live there; swipe, or use ‹ and ›, to go from one village to the next. **People**, who's who: households with faces, the key to the marks beside names, families, and the graveyard. **Chronicle**, what happened and why: one timeline, from Today out to This season, This year and Eras, with "Only the great events", and on each line why (its chain of causes) and There (the camera flies to it). **Lore**, what do they believe: the tales told by the fire, the tales and how each is told differently, customs, sagas, sayings, rumours and named places. Each book has a small ? with one paragraph of help, and none opens with an explanation.
- **The clock** (`demo/saga/page/clockpane.js`): the clock in the strip at the top is a button. Behind it are how fast time runs, letting time pass, your clock, turning back time, the loom that looks ahead, worlds (save, load, download, a new one from a seed, time passing while you are away) and comfort (the text size, which hand the board stands on, the first visit again, the keys). Beside the picture stand Powers, zoom, the Map (the whole land, big; a name on it opens that village's or place's card) and full screen.
- **The first visit** (`demo/saga/page/coach.js`): somebody new sees three short steps over the picture. The first tells how the valley began, from its founding, and waits until you tap a person; the second points at the clock; the third at Powers. Skip ends it. It is not shown again in that browser unless you ask for it under comfort.
- **Coming back** to a kept world after a while away, a card says how long went by and who was born and who died, with the newest event as a link to its card.
- **Pick from what is in view** (`demo/saga/page/inview.js`): for a keyboard, a screen reader, or a finger that would rather not hunt, a list of everything in view that can be tapped, kind by kind, nearest the middle first. Tab reaches its link first; Enter on the picture, or I, opens it.
- **On a phone** the clock and the day lie along the top and the four books along the bottom; a card or a book comes up as a sheet that can be pulled up to peek, open or full. On its side, the bar and the sheet stand down the side; on a wide screen the board stands down the right-hand side. On a touch screen every button and every row that is a link is at least 44 px tall.
- **At rest it does nothing**: with the clock held, the page asks for no frames and no timers of its own and changes nothing on the page, and an open card rewrites only the values that changed, once a second.
- **Zoom** with two fingers, a trackpad pinch, the wheel, the + and - keys or the buttons. One texel of the world is always drawn on a whole number of screen pixels when at rest, so every texel is the same size: a pinch passes through the sizes in between and settles on the nearest whole one when the fingers lift. The buffer holds only what shows, so coming nearer costs less to draw, not more.
- **On a slow machine** (`demo/saga/page/look.js`, `demo/saga/page/chip.js`) the page watches how long its frames take. Where they come too slowly it draws the picture more lightly, one step at a time, and climbs back when there is time to spare. Nothing is ever blurred. The steps are Full (everything, every frame: the picture as it always was), Steady (at most 30 frames a second, and nothing in the picture changed: a phone starts here), Light shadows, Short grass, Closer and Closest (the view a whole step nearer, with the same crisp pixels) and Slow (20 frames a second). A button among the tools names the step it is on; tap it to choose one, or Auto. A step that brings the view nearer gives your own zoom back when it climbs again, and a machine at the edge is not stepped up and down over and over: a step that could not hold is tried again after a longer and longer wait. `?look=0` pins Full and `?look=debug` shows the frame rate.
- **One module to each part of the picture** (`demo/saga/page/`): since build 25 the page is split into the people, the buildings and things, the ground, the weather, the animals, the houses' doors and lights and the camera, listed in `demo/saga/page/manifest.js`, and it draws and keeps the world as build 24 did. Since build 26 the furniture round the picture is a shell of its own (`shell.js`, `refs.js`, `links.js`, `stack.js`, `settings.js`) with the cards, the four books, the clock, the map, the first visit and the list of what is in view on it; build 25's panel is gone.
- **Coming back** after time away, what the world is owed is lived through a minute at a time over the first frames instead of in one long freeze, and letting time pass draws its time-lapse without stalling: on a phone with a sixth of a laptop's speed a week passes in about eleven seconds (build 22: fourteen; build 20: ten, before villagers kept their lines true; build 19: three and a half minutes).
- **One shape for each kind of thing** (`demo/saga/shape.js`): every person, what each is doing, and every animal, village and building is laid out with all the fields its kind can have, in one order, so the JavaScript engine reads them the fast way. Before build 23 nearly every villager had a layout of their own, and two in three had fallen back to the engine's slow lookup, so every part of the valley that reads people read them slowly. Living through the valley now costs a fifth to a quarter less, and the world is exactly the same: every event and every word, in fresh worlds and in 320 worlds kept by older builds.

What is not one to one: a tile of field feeds more people than a square metre of wheat would, the valley is 120 metres across, and buildings are drawn smaller than the people who live in them (who stoop at the door).

**The world keeps itself** (`demo/saga/keep.js`). Nobody has to press Save. The page puts the whole world away in the browser, with the moment it did so, whenever something is done to it, whenever the page is hidden or left, and every so often as it runs. The next visit finds the valley as it was left: the same speed, the same place and zoom, the same person followed.

**And it goes on while nobody is looking.** Time spent hidden behind another tab, asleep in a pocket or closed for a week is owed to the world, at the speed it was left running at. A hidden tab goes on living it a second at a time; the rest is lived through on the way back in, a short absence at once and a long one where it can be watched and stopped, with a marker to turn back to from the moment you left. At most a year of the world's time is ever owed. A world left paused waits, and turning off "Time passes while you are away" (behind the clock, under worlds) makes any world wait.

- The world is kept in IndexedDB, as text in localStorage where that is not allowed, and where neither is, the page says that this world lasts only as long as the page stays open. It is kept in one browser on one device, and clearing the site's data removes it: Download keeps a copy.
- An address that names a seed (`?seed=12`) starts that world new, and it is then the one that is kept. A kept world that cannot be read is put aside, not written over, and a new one starts.
- `?manual=1` keeps nothing and owes nothing: the tests use it.

**Letting time pass** (`demo/saga.js`, `demo/saga/page/clockpane.js`). An hour, to the next dawn, a day, a week: the world lives through it as a time-lapse you can watch (two seconds for an hour, four for a day, six for a week) with a bar that fills in the strip, the clock running, and a Stop button; when it ends the page says how long went by and what time it is now. Longer passes, and time owed after an absence, go as fast as the machine can live them.

**Your own time.** "Time", beside Your clock, lets the valley's day run on to the time on your own clock and then holds it there at real speed, second for second; "Time + date" does the same for the day of the year as well (the valley's year begins at the spring equinox, so the 20th of March is Spring 1 and midsummer is midsummer). Neither jumps: the time between is lived through, with a marker to turn back to. The button stays lit while the valley is in step with you.

You can also turn back time: a marker is kept from when you arrived, before each thing you do, at each midnight and at each new year (the ten newest, and six new years). You can still save and load by hand, download a world, or start a new one from a seed. `?seed=12&skip=40` opens world 12 forty days in.

The core has no dependency on the browser: `node test/saga.cjs` lives through most of a year and checks 50 things, among them that a second is a second, that the same seed gives the same world however it is stepped, that a forked copy foresees the real future, that every action performed has an animation and every building step a work animation, that every adult has reasons on record for what they are doing, that nobody can walk off the edge of the map, that a tale is told by somebody to listeners for a reason, that nobody who saw a thing happen is talked out of what they saw, that a tale becomes a legend when its last witness dies and is lost with the last who knows it, that a path takes many walks to form and is followed round its bend once it has, that the ground round a fire stays mostly grass crossed by worn lines, that nobody stands inside anybody else, that a saved and forked world still agrees after a day the ground changed only a little, that grass takes back a path nobody walks while laid stone stays, that lights stand beside the roads, are lit at dusk and are out by day, that a ewe in lamb lambs and the lamb keeps by her, that a dead tree comes down and an oak stump sprouts, and that a world kept by an older build still loads and is given all of this the same way every time. `node test/scenes.mjs` puts villagers in one exact situation each (rain coming on while they sit out, a lesson somebody is called away from, wolves at night, a theft at first light, a festival with guests, a festival due at dusk with the fire out and wood in the store, or none) and checks in seconds what follows against the scene's own expectations and every rule of `test/honest.mjs`, reporting a scene that shows a known open bug as KNOWN rather than as a failure. The `sick-*` scenes stage each way sickness travels and each rule it keeps: a coughing stranger at the fire (the exact dose to each seated within three metres and nothing beyond, and how often it comes to a case over sixteen copies of the world), water brought to the sick by a housemate, the cup carried back to the jar when the sick one is no longer there and given out of doors to one with no roof, a parched villager getting up once for water, a housemate before a friend at the door, a body carried to the grave, the chain's words naming the dead or the cook as she or he was, graves above the landing and a well beside it, the jar carried home, a cold wade, an immune neighbour, a chill that doubles the dose, a villager lying abed, an outbreak from first case to its name, and what the storyteller may send. `node tools/sickbands.mjs` measures the cough and the flux over perturbed copies of lived and young worlds and fresh years against the bands they are held to (attack rate, also as the year-long gate counts it, outbreaks per village-year, case fatality by care with every case followed to its end) in a few minutes. `node test/saga/SK0.cjs` checks sickness from outside in about a minute: the same world however it is stepped, saved and loaded or forked in the middle of an outbreak; no draw on the dice in exposure; old saves migrated (an old wound fever made wound-rot only in the one who took the wound); no case without a cause and every chain true on three worlds; and the sickness code's own share of the step, quiet and in an outbreak. `node test/page/SK0.cjs` checks the abed card and every sickness entry's chain in the Chronicle on a phone-sized page and saves screenshots to `test/page/out`. Each scene starts from a fixture kept in `test/scenes/fixtures`, the world saved at the moment its staging begins (a fresh seed, or seed 1's third summer as build 21 lived it, lived on to the hour), so a change to the sim is tried only on the scene's own few minutes; `node test/scenes.mjs --refix` remakes the fixtures, which is needed only when a scene's staging point moves.

`node test/shape.cjs` checks in a few seconds that every person, plan, animal, village and building keeps its one shape, in a fresh world, in a build-19 world loaded and lived on, and after saving and loading. `node test/perf-hash.cjs` checks in a few seconds that the simulation is the same however its time is stepped: five days of one valley a day at a time, a frame at a time, saved and loaded in the middle of an afternoon, forked, and skipped a whole night at once must all give byte-identical saves and the same words in every mind. `node tools/saga-bench.mjs` measures what the simulation costs (milliseconds of CPU per simulated day, every frame at every speed with the worst ones replayed, saving and loading, memory), and `node tools/saga-bench.mjs --hash-only --roundtrip --jobs=4 --ref=<hashes.json>` proves a change to the simulation leaves every world it runs (five seeds, two lived-in villages, nearly two hundred days) byte-identical however it is stepped.

`node test/saga/F0.cjs` checks in under a minute the baselines later builds are measured against: `sim.hash()`, a hash of the whole saved world, equal for equal worlds and changed by a minute's step; three golden worlds whose digests are kept checkpoint by checkpoint; every world kept by builds 13 to 24 loading, saving to the same text and living a day; the dice drawn decision by decision as recorded; the profile by domain changing no world and covering the step; and the perturbation ensemble's judge, by which a later build that changes the world is held to the chaos (`node tools/fixtures.mjs --judge`: nine runs of its own of a young and a lived world against the fixture's nine, an exact rank test on each headline count, at most one false alarm in twenty), finding nine more unchanged runs within the chaos and a valley where no child is conceived once it holds 30 people changed. `node tools/saga-bench.mjs --only=domains` gives what the step costs per person per day in each domain, with the profile's own cost measured and taken off, and `node tools/saga-bench.mjs --hash-only --roundtrip --ref=test/fixtures/hashes-b27.json` shows that a change leaves every world, every event and every line said or thought as build 27 lived them, however the time is stepped. Build 27 changed the world (the fire): the golden points, the ensemble and its calibration, the dice and that reference are build 27's since, made by `tools/fixtures.mjs` and the bench; the saved worlds stay build 24's (`hashes-b24.json` with them), and the chain is remade from its recipe by build 24's own code. `node test/page/R0.cjs` sets the page against build 24 in headless Chromium, by default in about 70 s (build 25's took five minutes): two bookmarks, a village at night and somebody's card open, drawn the same to the pixel at a phone's size at Full and the lightest step (the roofed buildings left out since build 25), taps answered alike at both sizes, no world changed by drawing it, and every module stamped. `node test/page/R0.cjs all`, for a release, in about 13 minutes, draws five bookmarks at a phone's size and a laptop's at every step, build 24 first set against itself, and checks the split's own scripts within 2% of build 24's bytes (what the baselines and the house looks add counted apart), and its frames and its first frame on a slow connection within 5% of build 24's. `node test/page/HL.cjs` checks the houses in under a minute (build 25's took a minute and a half): windows at least twice as bright as their wall where somebody is awake inside and not where nobody is, snow on every roofed building after a staged snowfall, kept when the snow stops in a frost and gone at the thaw, none in a dry frost, a marker returned to after the thaw showing the roofs as they were when it was left, a kept world opened with `?skip=2` white with the snow its days brought (and the same world as day strides live), a window dark on the frame its household goes to sleep, no flame without a hearth's fuel or a fire, and `sim.hash()` unchanged by drawing; `all`, for a release, adds the night with everybody abed, summer, `?skip=1` and the camp drawn as build 24 draws it. `node test/page/GR.cjs` checks the grass in about 22 s: on an open meadow of the Saga at a phone's size, at Full and at Short grass, fewer than one pixel of the ground in a thousand is a speck of bare soil (build 26's grass, measured beside it the same way, 1.7% and 4.2%), and the Campfire, Emberwick and the character workshop differ from build 26 only where its soil showed between the blades (under 2% of each picture: 0.5% to 0.9%), build 26's frames hashing as `test/validate.cjs`'s goldens did to build 27 and this tree's as they do since build 28. Since build 28 R0 and HL set the page against build 24 with build 28's grass laid over build 24 as it is served (`test/page/R0-grass.cjs`). `node test/saga/UI-0.cjs` checks the page's core in a few seconds without drawing anything: what a card is made of and in which order, the links in card text, Back and the history it keeps, the viewer's settings (never in a save), the pickers' orders, and that reading the world for a card leaves `sim.hash()` as it was. `node test/page/UI-1.cjs` checks the furniture, the cards and the books in headless Chromium in about a minute, at three sizes (a phone upright and on its side, and a laptop; `all`, for a release, adds a tablet and a narrow window): every id build 25's panel and page had (build 18's 188 and the 4 builds 19 to 25 added, listed in `test/page/UI-1-ids.cjs` with where each lives now) all reached; the first visit (a script's tap on a person does not move it on, a real tap does, and it is not shown again); each book opening on its content, every row that is a link and every button 44 px or more, a swipe between villages, and no gallery; the strip's clock a button; the list of what is in view; Back and the history it keeps; every kind of card in one order; the camera keeping the chosen person in view; coming back after two days away; no frame, timer or change to the page of its own at rest; a card opened within 4 ms and kept within 2 ms a second; and `sim.hash()` the same after reading every card and every page of every book. It saves screenshots to `test/page/out`.

`node test/saga/ST0.cjs` checks the stories in about a second on the three-year and ten-year worlds: every line of a span in exactly one story, every count equal to the lines it folds (hungers, gifts, fights, raids and blame counted again from the raw lines), every why a cause on the record of another kind, no sentence twice in This year's default view and no kind more than a third of its top twenty by worth, the digest five headlines and a true remainder that loses no line, the same answer every time, what it says of a person at the three-year hour true of the three-year world, and the world left as it was to the byte. `node tools/story-digest.mjs` prints the digest of one fixed week of the ten-year world (seven days from Year 7, Summer 37) with the lines each headline opens, and with `--truth=<file>` writes beside it five answers taken straight from the raw lines, for a reader's answers to be checked against.

## Validate

    node test/validate.cjs

Loads the demo in headless Chromium (needs Playwright) and runs twenty-seven
checks, including: the sheet holds normals and depth, the hour relights the
scene with no re-bake, the sun, the fire and a lantern each cast their own
shadows, shadows fade as their light fades, a held lantern casts no shadow of its holder,
carried lights move smoothly, a painted mesh bakes its vertex colours, a part
for the eye only is drawn and throws no shadow while a part for the lights
only throws one and is not drawn, a lamp's halo is hidden by what stands in
front of it, wind moves the grass, a map softened from cells gives the same
numbers patch by patch as whole and turns a slanting row of cells into one
even ribbon, a patch of a map reaches the graphics card, a camera pan is
pixel-identical after shifting, the demos and every baked sheet are
pixel-identical to the build before (the demos' frames are build 28's since
the gaps in their grass were given its shade: `test/page/GR.cjs`), and in a Saga storm a tree's crown
sways while the foot of its trunk stays put. `node test/banner.cjs` checks
that a village's banner is one piece of cloth in every frame of its wave.

## Limits

- Ground is a flat plane at y = 0.
- Grass receives shadows but does not cast them.
- Each point light redraws the casters six times a frame; six lights is the cap.
- Sheets are baked at load; there is no export to PNG yet.

## Snapshots

- `bc14e8d`: characters, workshop and hitboxes, before the living world was added. `git checkout bc14e8d` to return to it.
