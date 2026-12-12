---
name: webgl-multipass-rendering
description: >-
  Architects high-craft multi-pass WebGL2 rendering pipelines and cinematic
  post-processing in Three.js. Use when implementing directional shadow depth
  maps, planar water mirror reflections, underwater/foreground auxiliary passes,
  4x MSAA render targets, SSAO, far depth-of-field, bloom, foreground bokeh,
  or anti-sparkle foliage filtering.
---

# WebGL2 Multi-Pass Rendering & Post-Processing Pipeline

Use this skill to achieve filmic depth, crisp reflections, soft shadows, and painterly framing in Three.js without relying on heavy third-party post-processing libraries.

## 6-Pass Pipeline Architecture

Organize each frame into 6 lightweight render passes using `THREE.WebGLRenderTarget`:

1. **Underwater / Auxiliary Pass (`poolTarget`, ~0.82× res)**: Render underwater elements (e.g., koi fish) in a separate scene with the main camera so the water shader can sample and refract them through wave warp.
2. **Foreground Framing Pass (`foregroundTarget`, ~0.42× res)**: Render orthographic corner foliage/vignette geometry that shifts subtly with camera yaw/tilt for parallax depth.
3. **Directional Shadow Map (`shadowTarget`, 2048×2048 `DepthTexture`)**: Render the main scene with `scene.overrideMaterial` using a `#define SUN_PASS 1` depth-only shader (`colorWrite: false`) from an orthographic sun camera. **Throttle updates**—only re-render when dynamic geometry (`growth`, `season`) actually changes (at most every ~84 ms).
4. **Planar Mirror Reflection (`reflectionTarget`, ~0.65× res)**: Mirror camera across `y = 0` (`pos.y -> -pos.y`, `target.y -> -target.y`), copy `projectionMatrix`, hide the water plane, set `mirror = 1`, and render. **Throttle** to ~9 Hz when idle, updating immediately on camera motion or manual `refresh()`.
5. **Main Scene Pass (`mainTarget`, 4× MSAA + `DepthTexture`)**: Render the full scene with water visible into an MSAA render target.
6. **Full-Screen Post-Processing Composite**: Render a single `PlaneGeometry(2, 2)` quad sampling `mainTarget.texture`, `mainTarget.depthTexture`, and `foregroundTarget.texture`.

## Performance & Camera Layer Discipline

- **Pixel-budget DPR clamping**: Prevent 4K/Retina GPU overload with:
  ```js
  const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(32e5 / (w * h)));
  ```
- **Three.js Layers**:
  - Layer `0`: Core terrain, architecture, water.
  - Layer `1`: Main-camera-only elements (ambient particles) — excluded from reflections.
  - Layer `2`: Dynamic elements visible in both main and mirror cameras (birds, dynamically planted flora).

## Full-Screen Post-Processing Stack

Execute all effects in **one** 16-tap golden-angle spiral fragment pass (read [references/pipeline-and-postprocess.md](./references/pipeline-and-postprocess.md) for GLSL):
- **Spare-alpha foliage glint suppression**: Output `alpha = 0` for canopy leaves in the main pass; in post-process, clamp isolated single-pixel specular spikes against their 4-neighbor min/max (`lo - 0.045 .. hi + 0.045`) without blurring continuous edges or water.
- **Depth-based SSAO & Far DOF**: Linearize `depthMap`, accumulate AO from nearby depth deltas, and blend far-field blur smoothly beyond `focus`.
- **Cheap Bloom + Foreground Bokeh**: Accumulate `pow(color, 4)` for soft highlights and sample `foreground` with spiral blur only in the lower viewport (`uv.y < 0.46`).
- **Color Grading**: Analytical diagonal sunbeam shaft, contrast pivot around `0.42`, radial vignette, subtle desaturation, and high-frequency hash film grain to eliminate sky/water banding.

## Validation

- Confirm zero WebGL framebuffer completeness errors and verify `sunDepth` & `mainTarget.depthTexture` resize cleanly on `window.resize`.
- Verify shadows and reflections stay crisp during camera orbit and season transitions while frame time remains smooth.
