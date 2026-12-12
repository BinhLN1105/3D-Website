---
name: webgl-tactile-interaction
description: >-
  Builds tactile, high-performance 3D interactions in Three.js: voxel-hashed
  DDA ray-triangle picking, spring-damper foliage bending via dynamic Int16
  vertex buffers, click-to-plant procedural geometry, ring-buffered water
  ripples/moss, and silky damped orbit/pinch/focus camera UX. Use when adding
  responsive physical interaction to dense 3D scenes.
---

# WebGL Tactile Interaction & Fast Spatial Picking

Use this skill to make dense procedural 3D scenes feel physically alive under mouse and touch without frame drops.

## 1. Voxel Spatial Hash Grid + DDA Raycasting

Standard `THREE.Raycaster.intersectObjects()` stalls on single merged meshes with hundreds of thousands of triangles. Instead:
- Quantize triangle AABBs into a uniform 3D grid (`CELL_SIZE = 0.32`), encoding `(cx, cy, cz)` into an integer hash key (`cx + 4096 * cy + 131072 * cz`) in a `Map`.
- Pack `(triangleIndex * 64 + meshSlot)` into each cell's `triangles` array so dynamically added/removed meshes can register and unregister cleanly.
- Traverse only cells along the ray inside the world `Box3` using **3D Amanatides–Woo DDA** (capped at ~136 steps), skipping non-pickable/hidden geometry and breaking early once `(entryDist + tNext)² >= bestDistSq`.

## 2. Physical Foliage Brushing (`flex` Spring-Damper Buffer)

- Attach a dynamic normalized `Int16Array` attribute (`flex`, itemSize `2`, `THREE.DynamicDrawUsage`) to every interactive mesh.
- Group contiguous vertices sharing the same `origin` into stem objects `{ base, point, flex, start, end, k, x, z, vx, vz, seed }` indexed into the same voxel cells.
- On pointer hover (`brush`), compute screen-space drag velocity projected onto camera right/forward XZ axes, look up nearby cells, and inject impulses into stems within radius `0.24–0.36`.
- Integrate damped harmonic oscillators in fixed sub-steps (`0.009 s`) only for the `activeStems` `Set`; remove stems once settled (`< 0.001`).
- Upload only dirty 512-vertex chunks via `flexAttr.addUpdateRange(chunk * 1024, len)` before setting `needsUpdate = true`.
- In the vertex shader, rotate `(p - origin)` and `normal` around the perpendicular horizontal axis via Rodrigues' rotation formula so stem length stays constant!

## 3. Contextual Click Actions & Ring Buffers

- **Click Water**: Push `(x, z, time, amplitude)` into an 8-slot `ripples` uniform ring buffer, attract nearby fish, and spawn lotus pads/flowers in a new `MeshBuilder` mesh with `plant` birth uniform.
- **Click Rock**: Push `(x, y, z, time)` into a 12-slot `moss` uniform ring buffer for animated shader lichen growth + sprout rock ferns.
- **Click Ground/Foliage**: Sprout wildflowers & leaves; cap dynamic meshes (e.g., 38) and properly `dispose()` geometry/material + unregister voxel entries when recycling the oldest mesh.
- **Hero Landmarks**: Short tap on landmark A toggles smooth focus-orbit mode; short tap on landmark B cycles seasons; long press (`> 1.4 s`) triggers full regrowth.

## 4. Silky Camera & Accessibility UX

- Interpolate `{ yaw, tilt, zoom, focus }` with frame-rate-independent exponential smoothing (`1 - Math.exp(-dt * rate)`), switching to slower cinematic easing during focus/reset transitions.
- Support mouse drag, two-finger pinch zoom (`PointerEvent` Map + `setPointerCapture`), smooth exponential wheel zoom, keyboard shortcuts, `prefers-reduced-motion`, and auto-hiding idle cursor (`canvas.rest` after ~2.7 s).

## Reference Code

Read [references/interaction-patterns.md](./references/interaction-patterns.md) for the Rodrigues vertex rotation, chunked `addUpdateRange` upload, and spring-damper integration snippet.

## Validation

- Verify hovering rapidly across dense grass stays at 60 FPS with zero GC spikes.
- Verify creating 40+ dynamic planted clusters properly disposes old geometries/materials without WebGL memory leaks.
