# Release verification

## Repeatable checks

| Command | Observed result |
| --- | --- |
| `npm test` | 18 Vitest tests passed across simulation, profile and editor logic |
| `npm run build` | TypeScript passed and Vite emitted a static distribution with relative paths |
| `npm run test:browser` | 12 Playwright tests passed against a fresh production build |

Chromium, Firefox, WebKit, emulated Pixel 5 and emulated iPhone 14 each completed a local duel, reached results, started a rematch and returned to the menu. Touch projects also checked landscape and tablet layouts. The Chromium suite additionally covered AI turns, XP, undo and independent fort persistence, keyboard input, shields, saved turns, restart, tutorial unlocks, settings, editor test isolation and the Tempest challenge.

## Design and performance checks

- Reviewed live screenshots from 320 × 568 up to 1440 × 900. The first phone HUD overlapped the pause control. The dock now wraps, and portrait editing keeps the preview above the grid. A target zoom helps select individual blocks.
- A tuning run completed 324 seeded AI duels with a checkpoint restore at each nonterminal turn. Mean total shots for equal opponents were 9.0 on Easy, 7.3 on Normal and 5.9 on Hard. A separate run of 240 custom-fort cases finished within 36 shots. The committed regression suite keeps a smaller sample for fast feedback.
- For a heavy destruction check, build seven columns of heights 4, 4, 4, 3, 3, 3, 3. Put the Crown at the bottom of the rear column and fill the remaining 23 slots with Powder. Test the defense and hit it with Bomb. After preparing particle buffers before first contact, a Chrome run on Apple M5 with the Metal backend at 1280 × 768 measured roughly 60 animation frames per second in aim, flight and settling. This is a single-device observation from requestAnimationFrame timestamps.
- Destruction tests include sweeps across thin obstacles, a chain blast, Crown drops, energy, shielding, repair, deterministic checkpoints, bounded settlement and victory states. Real-time frames can vary. The simulation uses fixed 1/60-second increments.
- The two GLBs were loaded through Three.js and visually compared with Blender proofs. The score was auditioned before and after MP3 encoding. Reviewed sky, UI, aim, blast and results captures in Chrome.

## Limits

Mobile checks used browser emulation. Physical iPhone, iPad and Android GPU performance, thermal throttling and hardware audio behavior were not measured. Site storage is local to each browser and origin. The GitHub Actions workflow runs unit tests and builds the site. Run the browser suite separately before shipping a change to gameplay or presentation.

## Hosted release

[The initial Pages run](https://github.com/YaserBahrami/Skybreach/actions/runs/52052585456) built on Ubuntu with Node.js 24 and deployed the artifact. A Chrome session loaded [the public game](https://yaserbahrami.github.io/Skybreach/), completed training, saw the Ranger and Bolt unlock, returned to the menu and opened a Stormwatch skirmish. No HTTP error responses or uncaught page errors occurred. A runner warning about an older artifact action prompted an update to the Node.js 24 Pages actions.
