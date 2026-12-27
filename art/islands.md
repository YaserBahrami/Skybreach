# Skybreach scenery

Open `art/islands.blend` to inspect the original floating rock terraces, evergreen groves, glasswater falls, the Blue Horns and the packet ship Halcyon. Each asset occupies one collection. Keep hand edits in a separate copy, as the generator rewrites the source board and the delivery GLB.

Run from the repository root with Blender 5.2 LTS or its absolute executable path.

```sh
blender --background --factory-startup --python-exit-code 1 --python art/islands.py
```

Append `-- Board /tmp/skybreach-proof.png` for an orthographic proof, or replace `Board` with a mesh name for a perspective close-up. Generation uses a fixed random seed and Blender's Python installation. No downloads or third-party textures are needed.

## Runtime placement

One unit equals one fortress tile. The GLB uses Y up and +Z toward the camera. The authoring board is Z up, facing −Y. The generator removes board offsets, batches by material and uses `pack_gltf.py` to store normalized 8-bit colors and normals. The four top-level objects in `public/islands.glb` can be cloned independently.

| Object | Triangles | Draws | Placement |
| --- | ---: | ---: | --- |
| Island | 7,753 | 2 | Deck centered at the origin, about 11 units wide. Mirror X for the opposing side. |
| Islet | 3,126 | 2 | Decorative grove with a five-unit span, anchored at grass level. |
| Peak | 430 | 1 | Distant ridge rising to Y 7.51. Hide the base behind haze or clouds. |
| Airship | 3,807 | 2 | Bow points toward +X. Width 3.5, centered near the hull rigging. |

The main waterfall starts near (−2.25, 0, 3.13) and tapers toward (−2.0, −5.34, 3.75). Its `Cascade` material is separate from the terrain material `Skyrock`. Clone `TeamCanvas` before tinting an individual airship. All colors are linear vertex attributes except the team fabric tint.
