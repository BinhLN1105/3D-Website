---
name: webgl-procedural-geometry
description: >-
  Guides the creation of 100% procedural 3D scenes in Three.js/WebGL without
  external .glb/.gltf models or image textures. Use when building procedural
  islands, terrain heightfields, SDF/Surface Nets sculpted rocks, traditional
  architecture, branching trees, foliage, or single-draw-call interleaved
  geometry builders.
---

# WebGL Procedural 3D Geometry (Zero-Asset Three.js)

Use this skill to construct rich, organic, and architectural 3D worlds purely from math and code—minimizing draw calls while keeping generation 100% deterministic.

## Core Architecture

1. **Deterministic Seeded PRNG & 3D Value Noise**
   - Always use an explicit seeded LCG (`state = (Math.imul(1664525, state) + 1013904223) >>> 0`) instead of `Math.random()` so worlds, boulders, and placement exclusions stay reproducible.
   - Reset the seed per logical mesh group (`terrain`, `architecture`, `trees`, `flora`) so tweaking one layer never scrambles the RNG stream of other layers.
   - Pair with a fast integer-hash 3D smoothstep value noise (`noise3D`) for terrain micro-relief, rock displacement, and meadow patchiness.

2. **Interleaved Single-Draw-Call `MeshBuilder`**
   - Pack per-vertex data into a single growable `Float32Array` with stride 12 floats:
     - `position` (3), `normal` (3), `pigment` RGB (3), `traits` (3: `[surfaceKind, tipWeight, delayOrFlag]`).
   - Store a separate `origin` (`vec3`) attribute recording each stem/leaf's anchor point so shaders can sway, grow, shed, or bend individual leaves without splitting meshes.
   - Expose high-level primitives on the builder: `tube` (with parallel-transport frame & bark corrugation), `line`, `ball`, `face`, `box`, `beam`, and `leaf` (diamond arched quad).
   - Set `mesh.frustumCulled = false` when vertices deform in shaders.

3. **Surface Taxonomy via `traits.x` (`SurfaceKind`)**
   - Assign integer material IDs (`0: architecture`, `1: ground`, `2: rock`, `3: wood`, `4: canopy leaf`, `5: grass/stem`, `6: flower`, `8: lotus pad`) so one shared uber-shader can shade, light, and animate thousands of disparate objects in 1–4 draw calls.

4. **Procedural Generators**
   - **Island Heightfield**: Radial elliptical distance warped by multi-frequency noise + additive 2D Gaussians for hills + smoothstep cove carving. Record boulder ellipsoids and walkway step coordinates so flora never clips into rocks or paths.
   - **Hollow Sculpted Rocks (SDF + Surface Nets)**: Combine ellipsoid SDFs via smooth-min (`smin`), carve eroded cavities via smooth subtraction (`-smin(-d, holes, k)`), add 3D noise strata, and polygonize on a 3D grid (~54×68×40) using Surface Nets with central-difference normals and SDF ambient occlusion.
   - **Displaced Stratified Boulders**: Start from cached `IcosahedronGeometry(1, detail)` buffers; apply superellipsoid shaping (`sign(v) * |v|^p`), multi-octave noise, tilted bedding planes, and blended flat/smooth normals.
   - **Curved-Eave Architecture**: Parameterize polygonal bays with `(u, v)` roof curves using power-law sag + corner upturned flare (`v^3.1 * |2u-1|^2.75`), corrugated tile ribs (`tube`), and repeated bracket modules.
   - **Branching Trees & Flora**: Extrude tapered `CatmullRomCurve3` trunks/boughs (`tube`), scatter radial foliage pads with golden-angle (`2.4 rad`) twig/leaf sprays, and build flowers/ferns/notched lotus pads directly into one flora mesh.

## Reference Blueprints

Read [references/mesh-patterns.md](./references/mesh-patterns.md) for exact formulas, interleaved buffer setup, Surface Nets polygonization, and curved roof math.

## Validation

- Confirm every procedural layer builds cleanly with deterministic seeds and merges into 1–4 meshes total.
- Verify no grass/flowers intersect recorded boulders or walkway steps and normals point outward (check lighting in a WebGL preview).
