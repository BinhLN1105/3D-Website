---
name: webgl-organic-motion-fauna
description: >-
  Implements skeletal-free GPU vertex animations (swimming fish spines,
  articulated flapping bird wings, wind gusts, floral growth/regrowth) and
  lightweight fauna AI (koi boids/collision avoidance, circling bird formations,
  startled butterflies, drifting petals) in Three.js. Use when adding organic
  life and natural motion to 3D scenes.
---

# WebGL Organic Motion & Procedural Fauna AI

Use this skill to animate living flora and fauna smoothly on the GPU without rigged skeletons or keyframe clips, paired with lightweight steering AI.

## 1. Vertex-Shader Articulation (No Bones Needed)

- **Swimming Fish (Arc-Length Spine Integration)**: Instead of naively offsetting `p.z += sin(x)` (which stretches the body during sharp turns), integrate a travelling heading angle `heading(d)` in 6 small steps from nose to tail so the body curves naturally at constant length. Rotate normals with the same `2×2` heading matrix and drive `beat`, `effort`, and `bend` uniforms from AI speed and turn rate.
- **Flapping Birds (3-Joint Span Integration)**: Split wingspan `|p.z|` into 3 anatomical segments (`shoulder`, `elbow`, `wrist`). Integrate `sin(pose.xyz)` (rise) and `cos(pose.xyz)` (run) along the span, apply aft sweep during recovery (`pose.w`), and rotate `n.yz` by smoothly blended twist angles. Drive `pose` with phase-lagged sine waves (`0`, `-0.42`, `-0.89`) modulated by an alternating flap/glide envelope.
- **Wind, Travelling Gusts & Regrowth**:
  - Combine two low-frequency spatial sine waves for ambient sway plus a Gaussian travelling gust `exp(-0.65 * (time - windTime - 1.4 - p.x * 0.18)^2)`.
  - Damp canopy tip flutter under heavy winter snow (`free = 1. - 0.82 * smoothstep(0.02, 0.84, season.w)`).
  - Animate whole-garden regrowth (`growth` 0→1) or dynamic click-planted blooms (`plant = vec4(x, z, birthTime, y + 1)`) by interpolating vertices outward from their anchor `origin` with staggered radial delays.

## 2. Lightweight Fauna AI Systems

- **Schooling Koi (`createKoiSchool`)**:
  - Follow an elliptical shoreline orbit with gentle radial wander and burst-and-coast speed cycles (`max(0, sin(coast))^3`).
  - Predict closest-approach collisions using relative velocity `tClosest = clamp(-relVel·diff / |relVel|², 0, 1.37)` and steer laterally around approaching fish, plus hard pairwise separation (`dist < 0.407`).
  - Support interactive `attract(point)` (gentle click lure) and `disturb(point, strength)` (fast ripple startle that dives deeper and boosts tail `effort`).
- **Circling Bird Formation (`createCranes`)**:
  - Evaluate analytic smooth orbital curves `sampleFlightPath(t)` at `t - Δ`, `t`, `t + Δ` to derive tangent (yaw/pitch) and second-derivative curvature (natural banking roll into turns).
- **Perched Butterflies & Falling Petals (`createButterfliesAndPetals`)**:
  - Anchor butterflies on extracted flower perches; when the cursor brushes nearby, launch them on a smooth parabolic arc with sinusoidal flutter to a new flower perch.
  - Simulate shaken leaves/petals with drag, gentle helical drift, water-surface splash ripples, and fade-out lifecycle.

## Reference Formulas

See [references/motion-and-ai.md](./references/motion-and-ai.md) for the exact spine integration GLSL, 3-joint wing shader, curvature banking math, and predictive fish avoidance code.

## Validation

- Verify fish tails curve smoothly during tight turns without body stretching or overlapping neighbors.
- Confirm birds bank into curves, alternate between flapping and gliding, and butterflies hide/scale down cleanly in winter (`1 - season.w`).
