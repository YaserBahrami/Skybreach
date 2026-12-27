# Skybreach architecture

Skybreach runs entirely in the browser. [Vite](../vite.config.ts) builds an ES2022 application with relative asset paths so the same distribution can run under a repository subdirectory. The simulation runs independently of WebGL, audio, browser storage and the DOM.

## Campaign flow

[main.ts](../src/main.ts) switches between the duel session, the atlas and a [Play](../src/campaign/play.ts) controller. Each mission owns its ammunition, pieces, clock, current wave, support kits, action history and result. The renderer, audio bus, settings and selected captain are shared. Opening the atlas leaves a saved duel intact. The atlas, workshop and editor use the DOM and suspend battlefield drawing.

1. [Levels](../src/campaign/levels.ts) define objectives, health, ammunition, score thresholds, and arrays of waves. [Atlas](../src/campaign/atlas.ts) groups them by world and splits long routes into pages of eight. [Progress](../src/campaign/progress.ts) controls unlocking and one-time payments. [Author](../src/campaign/author.ts) works on a copy with its own undo stack. See [authoring](CAMPAIGN.md#create-a-mission).
2. [Mission](../src/campaign/engine.ts) runs a deterministic planar simulation in 1/60-second steps. Aiming, predicted contact and flight share a ballistic function. Analytic motion uses the same tick clock. A held aim consumes no movement ticks. A moving aim can skip directly to the next pose. A launch records the aim wait, kit choice, weapon, arc and position.
3. An impact can schedule pressure, combustion or fracture. Each wave has a directed acyclic support graph. A piece falls when every listed support has broken or detached. Release propagates through the graph before the next gravity step. A falling piece damages the first piece underneath according to vertical velocity. Each body resolves on impact, at the floor or after 80 ticks. Pulses originate from destroyed pieces and cannot repeatedly detonate the same object.
4. After secondary events settle, surviving unfrozen guns fire along the lanes shown before launch. Guards intercept one lane. Friendly loss or a broken Relay takes precedence over clearing the final mark. A final clear on the last legal turn counts. Otherwise the mission evaluates the remaining budget and advances to the next wave or aim.
5. [Stage](../src/campaign/stage.ts) draws Three.js models and a projected targeting overlay. Camera setup runs before the first pointer event. The model library loads the third GLB only when entering a mission. Rigid pivots, pooled particle buffers, shared geometry and cached material variants limit allocations. The render clock can slow down after a collapse without changing step size. Reduced motion disables that effect and idle motion. [AudioBus](../src/sound.ts) streams one active theme and routes synthesized effects and ambience separately.
6. [Validation](../src/campaign/validation.ts) checks editor inputs before simulation. [Replay](../src/campaign/verify.ts) applies public actions, checks legality and bounds settling. A three-star replay permits verified export. The catalog's [solutions](../src/campaign/solutions.ts) are used in tests only. Draft playtests disable upgrades and progression.

The campaign uses explicit anchors, severable links, falling weights and scripted orbits for repeatable puzzles. Decorative chains and articulated model parts have no separate rigid bodies. The original duel simulation continues to use Rapier for loose fort blocks.

### Campaign storage

`skybreach.v2.campaign` holds version 2 records keyed by mission ID, upgrade tiers, unspent ore and selected trail. The initial load reads legacy wins or training completion for a three-ore credit when the new key is absent. It preserves both v1 keys. Completion stores the highest rating and lowest shot count independently. The game pays the difference in earned stars and four ore on the first clear of each boss. The loader filters invalid fields and the saver refuses to overwrite a newer format. A failed write displays a warning. A mission in progress lives only in memory.

## Duel ownership and update flow

1. [main.ts](../src/main.ts) loads the profile, creates one renderer and audio bus, and waits for the models, Rapier WebAssembly and fonts. It owns the menus, modal pause state, input handlers and animation loop.
2. [Session](../src/session.ts) translates the selected mode, arena and loadouts into match options. It owns each side's current aim, tutorial prompts, CPU timing, HUD updates and rewards. Pointer input goes through the camera's inverse projection. Sliders and keys adjust the same aim.
3. [Match](../src/game/match.ts) owns the live [battle state and command contract](../src/game/types.ts). The session submits ability and fire commands. Match validates them and advances the simulation. Consumers treat the live state as read-only.
4. Each visible, unpaused animation frame calls `Session.tick` before drawing. The session drains `Match.events()` once, synchronizes changed blocks, and sends events through its `Ports` callbacks. A single impact can trigger particles, sound, brief hit stop and a damage label. The [HUD](../src/ui.ts) reads the resulting health and energy from state.
5. Leaving or restarting a battle disposes the match's Rapier world and event queue. The renderer reuses the asset library across scenes. Hiding the tab suspends audio and pauses active play.

## Construction and coordinates

A [fort](../src/game/fort.ts) contains seven columns ordered from the owner's rear toward the enemy. Each column lists tiles from bottom to top. Both sides use the same format. Layout mirrors the second side across the center of the battlefield. Island centers sit at X −10 and +10, with the deck at Y 0. One tile spans one world unit.

[Blueprint](../src/editor.ts) edits a copy and keeps up to 80 undo entries. Validation permits five courses per column, 24 tiles overall, at most six Armor tiles and exactly one Crown. The layout pass assigns stable block IDs. After destruction, the highest standing blocks determine the roof and parapet fixtures and the front column determines gun elevation. An empty front column leaves a usable deck gun.

## Resolving a shot

| Phase | Decisions and simulation |
| --- | --- |
| `aim` | The active player selects a weapon and may use a crew ability. Firing checks angle, power and energy, pays the cost and fixes the shot path. |
| `flight` | The projectile follows the computed path. Each contact applies damage and emits impact events. A Bolt can cross two tiles. A Crown or terrain stops it. |
| `settling` | Loose courses fall, impacts can break further supports, and a displaced Crown takes damage when it lands. |
| `over` | A destroyed Crown ends the match after settling. The win event identifies the winner and places the final blast at the fallen Crown. |

If both Crowns survive, the next turn gets a new wind value. Players regenerate energy after their first turn. Training and Sandbox keep the first player active with unlimited ammunition and renewed abilities.

[Trajectory](../src/game/trajectory.ts) uses the same ballistic calculation for tap targeting, preview dots, AI evaluation and flight. Gravity acts downwards and signed wind accelerates shots horizontally. Collision checks sweep line segments along the parabola against rectangles expanded by projectile radius. This keeps fast shots from skipping thin edges. The flight search ends at the world bounds or four seconds.

[Combat](../src/game/combat.ts) estimates direct damage, radial falloff and Powder chains without mutating the battle. Each destroyed Powder tile explodes once and gives its owner one energy, capped at five. The [AI](../src/game/ai.ts) samples trajectories toward Crowns, Powder and supports. It weighs predicted damage, falling columns and ammunition cost. Difficulty changes the sampling density, candidate selection and aim error. Wind and AI decisions share the match's seeded random stream.

[Structure](../src/game/physics.ts) keeps supported blocks fixed in Rapier. A gap releases the courses above it as dynamic rigid bodies. The Crown can slide vertically and reattach to a surviving support. The simulation accumulates time in 1/60-second steps. Rapier advances only while blocks are loose. Individual falls expire after one second and settling forces remaining bodies to resolve after 1.8 seconds. No turn waits for the last fragment to stop moving.

## Presentation

[World](../src/view/world.ts) draws an orthographic Three.js scene and projects the aiming guide onto a separate canvas. [Models](../src/view/models.ts) loads the two GLBs, shares mesh resources across clones and caches team and damage materials. [Fortress](../src/view/fortress.ts) tracks visible pieces by block ID. [Effects](../src/view/effects.ts) recycles particles in bounded instanced meshes. Graphics presets control pixel density and shadows. Reduced motion suppresses camera shake and hit stop.

[AudioBus](../src/sound.ts) starts Web Audio on interaction. Separate gains feed the looping score and synthesized effects into a shared compressor. Presentation randomness stays outside the simulation.

## Duel save format and recovery

[Profile storage](../src/profile.ts) uses two independent JSON records in local storage.

| Key | Contents |
| --- | --- |
| `skybreach.v1` | Stats and XP, both teams' forts and loadouts, settings, difficulty and arena. Rank derives from XP. The loader falls back to defaults for invalid fields. |
| `skybreach.v1.battle` | Mode, arena, difficulty, team colors, active aim and a version 1 checkpoint containing match options, live state and the random generator state. |

The session writes a checkpoint at battle start, on returning to aim, after a player ability and immediately before a player fires. Reloading mid-flight returns to the last saved decision. Editor test battles leave the saved match alone. Completing a regular match clears the battle record.

[Checkpoint validation](../src/game/checkpoint.ts) reconstructs the original layout, checks surviving block IDs, positions, health, both Crowns and turn ownership, and rejects unsupported versions or transient phases. Restoration creates new physics bodies and recalculates gun positions and fixtures. Browser objects, Rapier handles and event queues never enter the save.

## Future online play

Local play needs no server. A future online mode could add a match service alongside the session's current local command path. Matchmaking would supply a match ID, assigned side and agreed ruleset. The service would validate loadouts, turn numbers and command IDs, run one authoritative Match, and broadcast accepted commands, events and settled checkpoints. Clients could keep aiming previews local and restore the latest confirmed checkpoint after reconnecting. This avoids depending on identical physics results across devices. Server-side progression would need separate validation because browser saves are editable.

## Verification

Run `npm test` for the [simulation suite](../src/game/match.test.ts), including seeded matches, collapses, save recovery and frame-rate comparisons. The [campaign tests](../src/campaign/engine.test.ts) exercise the catalog and [aim tolerance](../src/campaign/accuracy.test.ts). The [Playwright suite](../tests/skybreach.spec.ts) exercises the visible controls, assets and persistent state through the browser with `npm run test:browser`.
