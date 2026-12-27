# Skybreach citadel kit

All meshes, colors, insignia, props and crew portraits in this kit are original. The four-point star on the banners reappears on the shield, the cannon fuse and the Crown. The same geometry supplies the battle, title scene and transparent inventory icons.

## Rebuild

Open `art/fortress.blend` in Blender 5.2 LTS for an editable art board. Play frames 1–57 to inspect the eight rigid pivots and their example animations. Use rendered view to see team colors. In edit mode, hover over any brick or fitting and press L to select its linked geometry. Per-face paint is stored in the `Gouache` color attribute.

Run from the repository root with Blender on the path, or substitute its full executable path.

```sh
blender --background --factory-startup --python-exit-code 1 --python art/fortress.py -- --icons --proof
```

The generator rewrites `art/fortress.blend` and `public/fortress.glb`. Save any manual changes in a separate file. Both trailing options are independent.

- `--icons` renders 14 transparent 192 × 192 PNGs into `public/icons/` with Cycles.
- `--proof` renders the full art board to `skybreach-fortress.png` in the system temporary directory.

The Python code uses Blender's built-in glTF exporter and the local `pack_gltf.py` script. It requires no textures, external services or extra Python packages.

## Placement

One unit equals one fortress tile. Blender uses +Z up and −Y facing the viewer. The GLB uses +Y up and +Z facing the viewer. Each named root is exported at the origin. Children keep their local offsets. The runtime animates those pivots directly.

| Root | Placement and use |
| --- | --- |
| Wall, WallWindow, WallMoss, Gate | Center on the block. The window, vines and gate are interchangeable stone treatments. |
| Wood, Powder, Armor, Crown | Center on the block. Raised trim, warning plaque and the star reactor project toward the camera. |
| Turret | Center on the block. Radius about 0.64. Stack to vary the height of a tower. |
| Roof | Set the base on top of a turret. Full height 2.35. Rotate the child Pennant around Y for wind. |
| Parapet | Place at the top surface of a stone or timber course. Height 0.36. |
| Banner | Place at tile center. Cloth hangs over the front, extending below the block. |
| Cannon | Pivot 0.38 above the deck, muzzle at local X 0.80. Rotate the Barrel child around Z to aim. Mirror the entire gun for the right team. |
| Knight, Ranger, Mage | Pivot at the feet. The child names end in Head and Hand for independent aim and reaction poses. |
| Ball, Bomb, Bolt | Center on the shot. The bolt points along +X. |

The GLB contains 19 roots with 20,110 triangles across the full library. Materials share normalized linear RGBA8 vertex colors and signed byte normals through `KHR_mesh_quantization`. Positions retain full precision. Tint a clone of `Team` to change the livery. Leave `Porcelain` white to preserve the painted colors.
