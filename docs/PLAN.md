# Skybreach · development log

## Skybreach 2.0

- Played the original training build and audited the duel simulation, user profiles, assets, tests and Pages workflow. Recorded the [direction and references](EXPANSION.md) before introducing missions.
- Built and played five Highlands missions before expanding the route. The first slice covered limited ammunition, bridge supports, a protected ally, powder and moving targets.
- Extended the campaign to five regions with distinct hazards and three-phase machines. Kept hand-authored layouts and action recordings independent of rendering. Added five landmarks, five terrain kits, five guardians, new pieces and elemental ammunition to the [Blender board](../art/voyage.md).
- Connected route unlocks, workshop choices, three-star rewards and boss trails. Preserved the profile and active duel under their existing keys. Added the visual editor and required three-star replays for verified designs.
- Reviewed aim, framing, the phone HUD and editor layouts. Adjusted the guard controls, fixed the first-tap camera race and retained the active score between consecutive missions. Added six campaign themes.
- Recorded [browser playthroughs, validation and timing checks](QA.md) and a repeatable verification script for the existing Pages deployment.

## Original release

Release target — a single-player or pass-and-play artillery duel in a sky archipelago. Players defend a star crystal or shatter the rival one. A shot can change the support structure, the elevation of the gun and the tactical value of a column. Readable results and short turns take priority over a large arsenal.

1. **Research and direction** — reviewed the [genre reference](https://apps.apple.com/tr/app/castle-busters/id6746328263), [Rapier collision guidance](https://rapier.rs/docs/user_guides/javascript/rigid_body_ccd/), [Three shadow mapping](https://threejs.org/manual/en/shadows.html) and [Pages workflow requirements](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). Chose a planar artillery simulation so the projected aim and side view agree. Distinguish teams by heraldry, facing and position. Key design changes are floating islands, load-bearing towers, a crystal objective and wind-aware aim.
2. **Foundation** — initialized an empty workspace, local build and testing dependencies. Split simulation, scene renderer and interaction layer at a typed battle contract. Blender kit and island workstreams run in parallel.
3. **Art and sound** — generated the sky plate, logotype and 54-second score. Checked the source and compressed recording by ear. The soundtrack opens with plucked instruments and swells into brass and strings. Use short gain fades at the loop.
4. **Integration** — wire shot feedback, skill use, fort construction, unlocks, saved turns and modes. Inspect rendered results before locking camera and scale.
5. **Verification** — headless logic suites, full matches, mobile input, heavy destruction and screenshot review. Iterate on handling and balance.
6. **Release** — audit assets, document operation, build with relative paths and verify deployment.

## Release work

- Integrated the three captains, Ball, Bomb and Bolt, charge regeneration, Powder chains and interruptible local battles. Added the manual Tempest challenge, an editor test mode and a recoverable turn checkpoint.
- Adjusted the original damage curve after simulated matches ended too quickly. Limited plated blocks to six per fort and made an exploded Powder tile return energy to its owner.
- Reworked the narrow HUD, reduced camera motion, added target zoom and brought the portrait fort preview above the grid. Replaced temporary color variations with individual sky paintings.
- Reduced the title image from about 1.7 MB to 365 KB, separated the engine bundles and reused particle buffers. Completed the [verification pass](QA.md).
- Configured the public Skybreach repository for the Pages workflow. The local release includes source, editable artwork, tests, credits and deployment instructions.
- Published the [playable release](https://yaserbahrami.github.io/Skybreach/) and verified a full training battle and second arena on GitHub Pages.
