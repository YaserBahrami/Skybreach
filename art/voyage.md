# Skybreach campaign kit

The [editable Blender board](voyage.blend) arranges the five regions from left to right. The top row contains the ammunition, courier and other small pieces. Each column pairs a guardian with a landmark and its terrain. Play frames 1–72 to see all 20 pivot animations. Frame 73 closes the loop.

Choose rendered view to see the painted faces. Each object holds disconnected shapes so an artist can select an individual gear or roof with **L** in edit mode. Face colors use the `Gouache` corner attribute. Keep hand edits in a separate copy before regenerating.

## Rebuild

Run the [generator](voyage.py) from the repository root with Blender 5.2 LTS. The script uses a fixed seed, Blender's glTF exporter and [the shared packing script](pack_gltf.py).

```sh
blender --background --factory-startup --python-exit-code 1 --python art/voyage.py -- --icons --proof
```

The command replaces the source board and [campaign GLB](../public/voyage.glb). The two trailing options are independent.

- `--icons` renders [21 transparent Cycles portraits](../public/voyage/) from the same models. The PNGs measure 512 px for landmarks, 320 px for bosses, 192 px for ammunition and 128 px for editor pieces.
- `--proof` renders the complete board to `skybreach-voyage.png` in the system temporary directory.

## Scene integration

The GLB contains 26 roots and 60,652 triangles across the full kit. Each mesh uses the shared `Voyage` material and packed vertex colors. The game clones the roots it needs for the current region. Geometry stays in the model library between missions.

One unit matches a fortress tile. Blender uses Z up and −Y toward the viewer. The exported roots are at the origin with Y up and +Z toward the viewer. The board retains its keyframes. The GLB preserves the pivot hierarchy so [Stage](../src/campaign/stage.ts) can animate each clone at runtime and honor reduced motion.

| Region index | Terrain at Y 0 | Landmark at its base | Guardian centered behind targets |
| --- | --- | --- | --- |
| 0 | Land0 · meadow and pines | Vista0 · village mill | Boss0 · walking oak keep |
| 1 | Land1 · jetty and waterfalls | Vista1 · harbor light | Boss1 · ironclad with narwhal ram |
| 2 | Land2 · glacier | Vista2 · ice court | Boss2 · glacier giant |
| 3 | Land3 · basalt and lava spills | Vista3 · caldera | Boss3 · furnace dragon |
| 4 | Land4 · marble and crystal | Vista4 · sanctuary | Boss4 · celestial orrery |

The land slabs span six units. Each guardian spans about six units before scaling. Enemy weak points, collision and damage belong to the mission pieces in front of the guardian.

| Root | Placement and pivot |
| --- | --- |
| Frost, Flare, Storm | Center on the shot and aim along +X. |
| Mark, Ice, Rope | Center on the tile for a red crystal bullseye, ice block or breakable hoist. |
| Friend, Drone, Shield | Center on the tile. The courier waves FriendHand, DroneRotor turns about Y and Aegis turns about Z. |
| Ship, Sentry | Face the firing island. ShipSail and Gunner rotate about Z. |
| Land0, Vista0–4 | Saplings, Windmill, LavaPlume and Eclipse rotate about Z. LightBeacon and PearlCrown rotate about Y. |
| Boss0–2 | StrideL and StrideR swing in opposition. Broadside tilts the gun bank. FistL and FistR swing at the shoulders. |
| Boss3–4 | DragonJaw and DragonWing hinge independently. SunWheel and MoonWheel counterrotate around the central eye. |
