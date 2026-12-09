# Art and asset pipeline

How images, sprites, 3D models and fonts get from source files to the small, fast files a phone downloads. The budgets in `ARCHITECTURE.md` are only met if every asset goes through this pipeline (DEC-014).

## Folders
```
assets-src/<game or shared>/      source files: SVG, PNG, Blender/glTF exports, fonts (in git; large binaries in Git LFS)
games/<slug>/public/assets/       built files the game loads (generated; never edited by hand)
tools/assets/                     the build scripts below
```
`npm run assets` rebuilds everything that changed. `npm run assets:check` runs in `npm test` and fails the build when a budget is broken.

## Images and sprites (Phaser games, site pages)
| Step | Tool | Rule |
|---|---|---|
| Vector art (UI, characters, icons) | SVG, rendered with `sharp` | rendered at 2× the largest size it's shown at |
| Sprite sheets | an atlas packer (`free-tex-packer-cli`, or TexturePacker if Brad buys it) | one atlas per game screen, power-of-two size, max 2048×2048; Phaser loads it with `load.atlas` |
| Backgrounds and photos | `sharp` → WebP | quality 80–85; power-of-two when scaled down in-game |
| Anything a child interacts with (cards, gates, buttons, numbers) | drawn in code, not images | sharp at any size and costs no download |

## 3D (Three.js games)
| Step | Tool | Rule |
|---|---|---|
| Models | glTF 2.0 (`.glb`), exported from Blender or made in code | low-poly; under 10k triangles per car, under 50k for a whole track section |
| Optimise | `@gltf-transform/cli` (`optimize`: dedupe, weld, simplify, meshopt compression) | run on every model; the source stays in `assets-src` |
| Textures | KTX2 (Basis Universal) via `toktx`, through `gltf-transform` | max 1024×1024; mipmaps on |
| Repeated scenery (trees, rocks, cones) | `InstancedMesh` | one draw call per kind |
| Lighting | baked into textures or vertex colours where possible | one directional light plus ambient at run time; no real-time shadows on phones (use a blob shadow) |

## Fonts
Self-hosted WOFF2, latin subset only. One display font (Fredoka) and the system font stack.

## Budgets (checked by `assets:check`)
| What | Budget |
|---|---|
| Any single image or texture file | 300 KB |
| Any single 3D model | 500 KB |
| A 2D game's assets in total | 1.5 MB |
| A 3D game's assets in total | 4 MB |
| A sprite atlas | 2048×2048 |

## Licences
Every asset is original, made for this project, or under a licence that allows commercial use. Record each bought or free asset's source and licence in `assets-src/LICENSES.md`. No known characters or brands, and nothing that looks like them.
