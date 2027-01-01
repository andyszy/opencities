# Spatial tiles, version 1

From the repository root on a little-endian machine with Node 22.6+ and the workspace dependencies installed:

```sh
npm run spatial -- us/san-francisco --out .cache/spatial/sf
```

Use a dedicated folder. Read `manifest.json` only after the command succeeds. It lists the current tiles; don't enumerate old files. No network, browser or GPU is needed. The [synthetic reader fixture](../packages/opencities/tests/fixtures/spatial/manifest.json) has one 30 KB street tile. Run `node --test packages/opencities/tests/spatial.test.mjs` to check it; set `UPDATE_SPATIAL_FIXTURE=1` only when intentionally regenerating it.

## Manifest and streaming

- Reject unsupported `version` values. `place` is the repository ID. `origin` is `[latitude, longitude]` in degrees. All tiles use the same right-handed frame in meters: X east, Y up, Z south, no node transforms. Add `elevation` to Y for meters above sea level. Y zero is the map datum, **not** necessarily the surface. For a geographic point, X is the longitude difference times 111320 times the cosine of the origin latitude; Z is the latitude difference times -111320.
- Display `credit` on the map or in an easy-to-find credits screen. `sources` gives names, licenses, uses and URLs. Keep the accompanying `SOURCES.md` when present and follow [ATTRIBUTION.md](../ATTRIBUTION.md), including the ODbL data offer when distributing a changed map.
- Each `tiles` entry has `file` relative to the manifest, `tier`, `bounds` = `[minX,minZ,maxX,maxZ]`, `triangles`, `vertices`, and `bytes` (GLB only). Files use `tier/zoom_x_y.glb`, square web-map cells. Each triangle belongs to its centroid's cell, without clipping. Bounds enclose actual vertices and tree bases and can overlap. Select by bounds, not filename alone. Load neighbors for whole objects. Tiers are **alternatives**, not additive layers: swap the visible set together. Terrain and edges need not match across tiers.
- `overview` (zoom 12) has a shared 200,000-triangle ceiling. It uses up to 56 terrain cells per side, roads at least 13 m wide, deck tops, tour and walk-through models, then prioritizes contributed and tour buildings and ranks the rest by height times square root of footprint area. Whole shapes that don't fit are skipped. No tree instances.
- `district` (zoom 15) uses up to 144 cells per side, roads at least 7 m wide, buildings at least 8 m tall plus tour and contributed shapes, lightweight models and trees at least 12 m tall. Both coarser tiers omit rooftop equipment on ordinary blocks.
- `street` (zoom 17) uses the npm terrain limit of 320 cells per side, all roads, buildings, trees and the full `near` meshes where available. This is the static city, not the web roaming overlays, interiors, vehicles, animated lights or shader effects. Budget visible triangles across tiles, including any tree meshes the client adds. A single detailed landmark can consume most of a tabletop budget.
- Optional `photos`, sharpest first, lists unchanged WebP files beside the manifest with the same bounds convention. For a point inside a photo, use `(x-minX)/(maxX-minX)` and `(z-minZ)/(maxZ-minZ)` with top-left image origin. Blend toward the wider photo at the edge. Photos are not in the GLBs.

## GLB reader

Read little-endian UInt32 magic `0x46546c67`, version 2, total length, then two chunks, each prefixed by byte length and type. JSON (`0x4e4f534a`, space padded) precedes BIN (`0x004e4942`). One buffer. No extensions, images, skinning, compression, sparse data or interleaving. Each accessor occupies one tightly packed bufferView starting `bufferView.byteOffset` bytes into BIN; accessor offset is zero. Check all lengths and indices before reading.

One scene of root nodes, one mesh per kind, one indexed TRIANGLES primitive (`mode: 4`) each. Node, mesh and material names agree: `ground`, `water`, `green`, `sand`, `piers`, `roads`, `bridges`, `buildings`, `landmarks`, only when present. Use double-sided rendering. Indices are UInt32 (`5125`, SCALAR). All attributes are Float32 (`5126`); `POSITION`, unit `NORMAL` and **linear** `COLOR_0` are VEC3. No gamma decoding of vertex colors.

`buildings` and `landmarks` additionally carry:

| Attribute | Meaning |
| --- | --- |
| `_BUILDING` SCALAR | Exact integer, zero-based into **primitive** `extras.buildings` (strings). For face `f`, read index `3*f`, then this attribute at that vertex. All three corners agree. IDs can repeat across cells. `local:` denotes anonymous geometry without a source map ID, not an OpenStreetMap lookup key. A multi-house model identifies the model as a whole. |
| `_WALL` VEC2 | Engine `aWall`: horizontal window bays and vertical meters. Negative Y denotes a roof or non-wall. For simple windows repeat `(x,y/3.3)` on eligible walls. |
| `_BUILD` VEC4 | Engine `aBuild`: seed, knowledge level (0–3), facade, height parameter. Use flat interpolation. Facades: 0 punched, 1 glass, 2 ribbon, 3 piers, 4 equipment, 5 plain, 6 lit, 7 floodlit. Use seed and integer bay/floor to vary lit windows. Negative height encodes special terrace/vault walls; see `engine/parts.ts`. |

Close-up models have authored detail instead of procedural windows. For these `_BUILD.z` is `-1 - surfaceKind` from `engine/near-shaders.ts` (8 glass, 9 lamp, 12 neon); other components and `_WALL` are zero. Colors come from the palette, not the optional picture atlas.

`asset.extras.trees` is an array of `[x,y,z,height,shapeIndex]` instances. Index `manifest.treeShapes` for the shape name. The exporter resolves the default shape from the place style. There are no expanded tree triangles.

## Sharing boundary

`site/scripts/place.mjs` prepares one local place without neighbor seams. The exporter uses engine edits, terrain sampling, roof selection, block, part, model, landmark, road and deck generators. The npm adapter shares its terrain draping and linear color conversion via `npm/geometry.ts`. The exporter owns selection, layer ordering, coastal terrain classification, identity grouping, tiling and serialization. `readNear` decodes the detailed models; only the packed-to-world transform and palette conversion are done here because the viewer applies those in WebGL. The client does not need any OpenCities source data or geometry generators.
