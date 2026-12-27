# Skybreach asset credits

## Created for the game

| Files | Origin |
| --- | --- |
| [voyage.glb](public/voyage.glb) and [campaign portraits](public/voyage/) | Original Blender regions, guardians, courier, enemies, props and elemental shells. The [source board](art/voyage.blend) contains 20 pivot animations. The [generator](art/voyage.py) exports 26 reusable roots and renders 21 PNGs. See the [rebuild guide](art/voyage.md). |
| [Regional scores and boss music](public/music/) | Six original 32-second stereo instrumentals generated for Skybreach with OpenAI Sound. Tracks 0–4 follow the atlas order. Track 5 plays during boss encounters. Encoded locally as MP3 with loudness normalization and short fades. |
| [Atlas](src/campaign/atlas.ts) and [battle overlay](src/campaign/stage.ts) | Original inline SVG route islands, paths and ore, with canvas weather, target indicators and trajectories. |
| [fortress.glb](public/fortress.glb) and [inventory portraits](public/icons/) | Original Blender meshes, vertex paint and rigid animation pivots for the citadel, three heroes, artillery and ammunition. Cycles rendered the transparent PNGs from the same models. See the [citadel rebuild guide](art/fortress.md). |
| [islands.glb](public/islands.glb) | Original Blender models of the floating terrain, waterfalls, trees, mountains and airship. See the [scenery rebuild guide](art/islands.md). |
| [crest.svg](public/crest.svg) and [blades.svg](public/blades.svg) | Original vector art of the star shield and crossed swords. |
| [logo.webp](public/logo.webp), [sky.jpg](public/sky.jpg), [sunset.jpg](public/sunset.jpg) and [storm.jpg](public/storm.jpg) | Custom title artwork and sky backdrops generated for Skybreach with OpenAI ImageGen. |
| [onward.mp3](public/onward.mp3) | Original instrumental score generated for Skybreach with OpenAI Sound and encoded locally as a 54-second stereo MP3 at 48 kHz. |
| [sound.ts](src/sound.ts) | The Web Audio API synthesizes wind, weapon fire, impacts, falling masonry, abilities, elemental strikes, regional ambience, return fire and interface cues using oscillators and filtered noise. |

The editable Blender scenes and Python generators live in [art/](art/). All game assets ship locally. Playback and rendering require no generation service.

This inventory records provenance. It grants no project-wide license for the game code, branding, models, artwork or recordings. Ask the project owner about reuse. No claim of exclusivity is made for generated images or audio.

## Bundled third-party material

The [lockfile](package-lock.json) records the package versions. Vite copies [public/licenses/](public/licenses/) into the static release. Keep that directory with the deployed game. Its [index](public/licenses/index.html) links the full notices without requiring network access to another site.

| Package | Role | License and attribution |
| --- | --- | --- |
| `three` | WebGL rendering, glTF loading and utilities | [MIT · three.js authors](public/licenses/three.txt) |
| `@dimforge/rapier3d-compat` | Rigid-body engine, JS bindings and embedded WebAssembly | [Apache 2.0 · Dimforge EURL](public/licenses/rapier.txt) |
| `lucide` | Interface icons | [ISC · Lucide contributors and MIT · Cole Bemis for Feather derivatives](public/licenses/lucide.txt) |
| `@fontsource/lilita-one` | Lilita One display type | [SIL Open Font License 1.1 · Juan Montoreano](public/licenses/lilita-one.txt) |
| `@fontsource/nunito` | Nunito interface type | [SIL Open Font License 1.1 · The Nunito Project Authors](public/licenses/nunito.txt) |

Rapier's JavaScript distribution also contains [base64-js](public/licenses/base64-js.txt) and [tslib](public/licenses/tslib.txt). The release includes notices for [Vite](public/licenses/vite.txt) and [Rolldown](public/licenses/rolldown.txt) for their generated browser helpers.

When upgrading dependencies, compare the new packages' license and notice files with the copies in `public/licenses/`. Check embedded libraries as well as direct imports.
