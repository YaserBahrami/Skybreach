# Skybreach 2.0

[Play Skybreach](https://yaserbahrami.github.io/Skybreach/) · [Development notes](docs/PLAN.md) · [Architecture](docs/ARCHITECTURE.md) · [Asset credits](ASSETS.md)

Take one cannon across five regions in **Campaign**. Bring down a bridge by cutting both piers, thread a shot past a moving courier, or freeze a powder line to save a village. The route includes 40 missions, 12 objective types and five three-phase guardians. Collect up to 120 stars, spend ore in the workshop and build your own challenge in the mission editor.

![The Brass Wyrm above the Ember Dominion](docs/qa/wyrm.jpg)

## First mission

Choose **Campaign → 1 · Signal Hill**. Tap or drag to aim at a gold ring. The white ring shows where your shell will first make contact. Press **Fire**, then hit the second beacon. **Next** opens the next briefing. A perfect first mission earns enough ore for an upgrade.

The [campaign and editor guide](docs/CAMPAIGN.md) covers shooting, timing, protection, stars, workshop choices and building a verified mission. See the [design notes](docs/EXPANSION.md) for the thinking behind the five regions.

## Fortress duels

Two fortresses float above the clouds. Your job is to break the golden star, the **Crown**, before the other captain breaks yours. Shoot straight through a wall, drop a loaded tower onto a support, or light a Powder chain. The front column carries the cannon, so losing a block can change your next firing angle.

![A shot lined up over Emberfall](docs/emberfall.jpg)

### First duel

Open **How to play** for a short practice duel in calm skies. Tap or click the rival star to set a shot. The gold ring shows where the shell will hit. Adjust the sliders if a roof gets in the way, then press **Fire**. The first training win unlocks the Ranger and the piercing Bolt for skirmishes.

| Action | Mouse or touch | Keyboard |
| --- | --- | --- |
| Pick a target | Tap or drag across the enemy fort | Adjust angle and power |
| Favor a steep arc | Shift-click | Up / Down for angle |
| Set power | Power slider | Left / Right |
| Fine adjustment | Drag a slider | Hold Shift with an arrow key outside the sliders |
| Inspect the enemy | Focus button below pause | Z |
| Choose Ball, Bomb or Bolt | Weapon buttons | 1, 2, 3 |
| Use captain skill | Captain portrait | E |
| Launch | Fire button | Space outside buttons or Enter on Fire |
| Pause | Pause button | Esc |

Tab to move between controls. Arrow keys adjust a focused slider directly. On small screens use the focus button for a close look at individual blocks. Zoom returns to the duel when you fire.

### Choose a fight

- **Skirmish** pits your first fort and captain against an Easy, Normal or Hard rival. Sunspire has a breeze, Emberfall is calm and Stormwatch brings stronger gusts. The first shot is always calm.
- **Local duel** lets two players take turns on one device. Both sides can build a separate fortress and pick a crew. Each side has access to all three weapons.
- **Sandbox** gives the first player unlimited shots, energy and reusable skills against the second fortress. Break its Crown to finish.
- **Tempest** unlocks at level four. Use the sliders to defeat a veteran Mage with an armored Crown in Stormwatch. Tap targeting is disabled for this challenge.

Each captain starts with two energy and gains one on subsequent turns, up to five. Ball is free. Bomb costs three for a wide blast. Bolt costs two to pierce up to two blocks. A Knight can halve incoming damage, a Ranger can ignore wind and boost one shot by 50%, and a Mage can restore 35 Crown health. Time these skills carefully. Each is available once per duel.

In **Fortress**, choose a piece and tap a grid square. Blocks stack from the ground up. Pick Crown to move the star, or Erase to remove a block. Each fort has seven columns, five courses, a 24-block budget and room for six Armor blocks. Powder explodes and gives its owner one energy, which makes placement a gamble. **Test defense** lets you attack your draft without spending the saved match. **Save** keeps both designs.

Tap the rank badge to see XP, battle records and rewards. Skirmishes award XP even in defeat. Winning in four shots or fewer earns a bonus. Crew upgrades and banner colors appear as you progress.

## Local saves and settings

Campaign clears, records, upgrades and cosmetics save separately from duels. On first entry, a previous training or skirmish win gives three starting ore. An unfinished mission restarts from its briefing. Export mission drafts as JSON before leaving the page.

The game uses browser storage on the current origin. It saves the profile, settings, forts and one match between turns. Reopening mid-flight restores the preceding decision. Starting a different regular battle replaces that saved match. Clearing site data clears progress. There is no account, server-side save, analytics, payment or online matchmaking.

WebGL 2 and WebAssembly are required. Music starts with a gesture. Settings include independent music and effects levels, mute, reduced motion, and Low, Auto and High graphics. Low disables dynamic shadows and limits pixel density. Reduced motion suppresses camera shake, impact zoom and ambient motion.

## Develop and verify

Use Node.js 24 or 26 and npm. All artwork, fonts, game audio and physics code ship locally. Blender is only needed to rebuild the models.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Serve the game over HTTP so the browser can load the models.

```sh
npm test
npm run build
npm run preview
```

The browser suite starts its own production preview on port 4173. Stop any manual preview before running it, or set `SKYBREACH_PREVIEW` to the running preview origin.

```sh
npx playwright install chromium --only-shell
npx playwright install firefox webkit
npm run test:browser
```

With a production preview running separately on port 4173, run `npm run test:voyage` for a complete playthrough with screenshots and `npm run test:performance` for a Chrome timing and allocation check. Override the URL with `SKYBREACH_URL` and set `SKYBREACH_BROWSER=chrome` to use installed Chrome.

See [the verification record](docs/QA.md) for scope and limitations. See [the campaign kit](art/voyage.md), [the citadel kit](art/fortress.md) and [the scenery guide](art/islands.md) for Blender scripts, scene files and export instructions. The [architecture guide](docs/ARCHITECTURE.md) describes combat resolution, AI, rendering, save validation and a possible future network boundary.

## Publish

The build is static. Vite uses relative asset URLs so the contents of `dist/` work under a repository path. For a GitHub fork, select **Settings → Pages → Build and deployment → GitHub Actions**. Push to `main` or run **Skybreach Pages** from Actions. The [workflow](.github/workflows/pages.yml) installs the locked packages, runs unit tests, type-checks the source, builds and publishes only `dist/`. Pull requests run the build without deployment.

See [asset ownership and license notices](ASSETS.md) before redistributing.
