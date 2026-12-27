# Release verification

## Skybreach 2.0

| Check | Observed on the production build |
| --- | --- |
| `npm test` | 84 tests passed in six files. Includes the previous simulation tests and a stock three-star solution for each mission. |
| `npm run build` | TypeScript and Vite passed. The game uses relative URLs. |
| `npm run test:browser` | 19 tests passed in Chromium, Firefox, WebKit, emulated Pixel 5 and emulated iPhone 14. |
| `npm run test:voyage` | Chrome played all 40 missions in order with 129 launches, five three-phase bosses and 120 stars restored after reload. All six new tracks loaded. |
| `npm run test:performance` | Chrome on Apple M5 with ANGLE Metal at 1280 × 768 measured 58.6 FPS in aim and 60.0 during the bridge shot. |
| `node tests/hosted.mjs` | Local rehearsal completed Signal Hill and training, bought an upgrade, restored the save and compared 61 public files byte for byte. |

The first five missions were played through the interface before expanding the catalog. The full [voyage](../tests/voyage.mjs) starts in a fresh browser with reduced motion, uses real pointer and button input and checks each turn, the result and the reloaded map. It has no access to the simulation or prefilled progression. The first long run caught an intermittent shot on entry to mission 22. The stage now sets up projection before accepting input. A repeat run cleared the mission and the rest of the campaign.

The [simulation checks](../src/campaign/engine.test.ts) cover ordered targets, shield and attack cycles, frost and ignition, lightning, direct and indirect friendly loss, escort and fortress failure, guard and repair, deadlines, ammunition, each star rating, ice fracture, multi-anchor collapses and malformed replays. [Aim tolerance](../src/campaign/accuracy.test.ts) replays each solution at nine offsets up to ±0.08 tiles on both axes with stock and fully upgraded equipment, for 720 runs. These are checks of achievable solutions. They do not measure how readily new players discover those solutions.

The [browser tests](../tests/campaign.spec.ts) exercise the map, touch aiming, retry, loading a second mission, landscape and 768 × 1024 tablet layouts, upgrade persistence and preserving the saved Sandbox match. Chromium also tests a failed rescue, repeat rewards, drafting, playtesting, verifying, exporting, reimporting and rejecting malformed editor files. The [duel tests](../tests/skybreach.spec.ts) still run. Mobile and tablet coverage uses emulation. Real phone GPU, thermals and speaker behavior remain unmeasured. Music checks covered decoding, levels and playback requests. The new mixes did not receive a listening review.

The [performance diagnostic](../tests/performance.mjs) samples animation frame timestamps for 2.2 seconds each. The 95th percentile frame intervals were 16.8 and 16.7 ms. After warmup and 20 additional UI retries, garbage-collected JS heap changed from 12.19 to 12.23 MiB. DOM nodes stayed at 142 and listeners at 38. WebGL create minus delete counts stayed at 9 textures, 177 buffers, 6 programs, 5 framebuffers, 79 vertex arrays and 0 renderbuffers. These short samples describe one machine and one level. Long sessions and different GPUs can vary.

### Evidence

| Screen | Captured checks |
| --- | --- |
| Baseline and route | [Original training](qa/training-v1.jpg) · [Fresh Highlands](qa/highlands.jpg) · [Workshop after buying Ball I](qa/workshop.jpg) |
| New regions | [Iron Undertow](qa/ironclad.jpg) · [Snow Courier](qa/courier.jpg) · [Brass Wyrm](qa/wyrm.jpg) · [Sun Engine on a phone viewport](qa/phone.jpg) |
| Authoring and completion | [Editor](qa/editor.jpg) · [Final rewards](qa/results.jpg) · [Reloaded 120-star map](qa/all-stars.jpg) |

### Reproduce

Use Node.js 24 or 26 and the browser installation commands in the [README](../README.md). The browser suite builds and runs its own preview by default. To share an existing Vite preview set `SKYBREACH_PREVIEW` to its origin. For the following standalone checks, run `npm run build` then `npm run preview -- --host 127.0.0.1 --port 4173` in one terminal. In a second terminal run the commands below. Omit `SKYBREACH_BROWSER=chrome` to use Playwright's bundled Chromium.

```sh
SKYBREACH_BROWSER=chrome npm run test:voyage
SKYBREACH_BROWSER=chrome npm run test:performance
SKYBREACH_BROWSER=chrome node tests/hosted.mjs
```

After the [Pages action](https://github.com/YaserBahrami/Skybreach/actions/workflows/pages.yml) completes, verify the public URL from the same checkout. [The smoke test](../tests/hosted.mjs) checks the title, runs campaign and training, reloads after an upgrade, checks bundle requests, compares every public file and fails on HTTP errors or uncaught exceptions. Set `SKYBREACH_CAPTURES` to change the screenshot directory. Keep the trailing slash on the URL.

```sh
SKYBREACH_URL=https://yaserbahrami.github.io/Skybreach/ SKYBREACH_BROWSER=chrome node tests/hosted.mjs
```

# Original duel release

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
