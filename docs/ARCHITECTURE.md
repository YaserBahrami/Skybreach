# Skybreach architecture

Skybreach runs entirely in the browser. [Vite](../vite.config.ts) builds an ES2022 application with relative asset paths so the same distribution can run under a repository subdirectory. The simulation runs independently of WebGL, audio, browser storage and the DOM.

## Ownership and update flow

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

## Save format and recovery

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

Run `npm test` for the [simulation suite](../src/game/match.test.ts), including seeded matches, collapses, save recovery and frame-rate comparisons. The [Playwright suite](../tests/skybreach.spec.ts) exercises the visible controls, assets and persistent state through the browser with `npm run test:browser`.
