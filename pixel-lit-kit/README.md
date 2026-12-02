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
   sky/ground fill, sun, rim, up to four point lights, a soft highlight knee.
   Material kinds give metal highlights, glow, and palette-swap tinting.
4. **Projected shadows** (`src/sprite.js`). The sprite's silhouette is slid
   along the sun ray onto the ground.
5. **Grass** (`src/grass.js`). No geometry: each screen pixel hashes the
   lattice cells below it to find a blade that covers it. Blades have height,
   tone, wind lean, flower heads, and flatten under "press" discs.
6. **Post** (`src/stage.js`). Stepped ground mist and a Bayer-dithered
   vignette.

## Use it

```js
import * as THREE from 'three';
import { createStage, bakeSprite, createSprite, createGround, paintMask } from './src/index.js';

const stage = createStage({ canvas, width: 480, height: 270, texel: 1 / 32 });

const mask = paintMask(40, 256, (ctx) => { ctx.fillStyle = 'rgb(220,30,0)'; ctx.fillRect(0, 0, 256, 256); });
const ground = createGround(stage, { size: 40, mask, blades: ['#1d3a36', '#2c5942', '#4c7d44', '#8aab4e'], flowers: ['#f3e7c4', '#d9583a'] });
stage.scene.add(ground.object);

const model = new THREE.Mesh(new THREE.SphereGeometry(0.5), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
model.position.y = 0.5;
model.userData.kind = 'tint';                       // 'matte' | 'tint' | 'metal' | 'glow'
const group = new THREE.Group().add(model);
const sheet = bakeSprite(stage, group, { cell: 64, directions: 8, frames: 1 });

const ball = createSprite(stage, sheet, { tint: '#c9453d' });
ball.position.set(1, 0, 2);
stage.scene.add(ball.object);

stage.render(performance.now() / 1000);
```

- Model origin is the ground contact point; keep the model inside `cell * texel` world units.
- Animate by passing `pose(object, t)` to `bakeSprite`; pick a column with `sprite.frame(i)` and a row with `sprite.face(heading)`.
- Lighting lives in `stage.uniforms` (`uSunDir`, `uSunColor`, `uSkyColor`, `uGroundColor`, `uRim`, `uPointPos/Color/Range`).
- `demo/main.js` is the full worked example.

## Validate

    node test/validate.cjs

Loads the demo in headless Chromium (needs Playwright) and checks eleven
things, including: the sheet holds normals and depth, moving the sun relights
sprites with no re-bake, shadows and the point light land, wind moves the
grass, and a camera pan is pixel-identical after shifting.

## Limits

- Ground is a flat plane at y = 0.
- Sprites do not receive shadows from each other, and point lights cast none.
- Shadows treat each sprite as an upright card turned to the sun.
- Sheets are baked at load; there is no export to PNG yet.
