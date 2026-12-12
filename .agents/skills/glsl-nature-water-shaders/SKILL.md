---
name: glsl-nature-water-shaders
description: >-
  Provides procedural GLSL shader recipes for natural materials, stylized
  reflective water, atmospheric lighting, 4-season color & snow transitions,
  and seasonal weather particles without external textures. Use when writing
  custom Three.js ShaderMaterials for rocks, moss, foliage, bark, lakes/ponds,
  clouds, ripples, or seasonal effects.
---

# GLSL Nature, Water & Four-Season Shaders

Use this skill to craft cohesive, painterly outdoor lighting, procedural materials, stylized reflective water, and smooth seasonal transitions using only a single 256×256 procedural noise `DataTexture`.

## 1. Shared Noise Texture & PCF Shadows

- Generate a single repeating `256×256` `THREE.RedFormat` `DataTexture` filled with seeded random bytes (`LinearMipmapLinearFilter` + `generateMipmaps = true`).
- Sample it via `field(p) = texture2D(detail, p / 256.).r` and 5-octave `multi(p)` for ultra-fast procedural texturing (cheaper than analytic Simplex/Perlin in fragment shaders).
- Sample directional sun shadows with a 3×3 PCF kernel (`shadowAt(pos, bias)`) using `smoothstep(-0.00034, 0.00012, depth - coord.z + bias)`.

## 2. Procedural World-Space Materials (Zero Image Maps)

Drive surface appearance by world coordinates `vWorld` and `SurfaceKind`:
- **Stratified Rock & Moss**: Project tilted bedding planes (`bedding = p.y - 0.19*p.x + 0.11*p.z + noise`), carve crevices (`sin(bedding)`), darken wet waterline band (`p.y < 0.16`), perturb normals analytically, and blend static lichen + up to 12 interactive spreading moss circles (`uniform vec4 moss[12]` storing `(x, y, z, birthTime)`).
- **Foliage & Subsurface Backlighting**: Soften `ndl` on vegetation (`0.21 + 0.53 * abs(ndl) + 0.145 * up`), add warm backlit glow (`pow(max(dot(-V, sun), 0.), 3.)`) weighted by `traits.y`, and apply soft shoulder highlight compression (`min(c, 0.74) + hot / (1. + 2.4 * hot)`).
- **Ground & Bark**: Modulate soil with multi-octave grain + shore sand transition; stretch noise vertically along `p.y` for bark striations.

## 3. Four-Season System (`uniform vec4 season`)

Encode seasons as a normalized 4-component weight vector `(spring, summer, autumn, winter)` smoothly interpolated via `Vector4.lerpVectors`:
- **Summer (`season.y`)**: Deepen foliage emerald/blue-green, grow aquatic stems/pads taller, tint water cooler green-teal, brighten firefly particles.
- **Autumn (`season.z`)**: Shift foliage via `mix(crimson, gold, smoothstep(shape)) * c.g`, warm sunlight tint, warm water amber, spawn autumn leaf particles.
- **Winter (`season.w`)**:
  - **Deterministic Leaf Shedding**: Compute a per-leaf hash `rank = fract(dot(origin, vec3(37.23, 19.71, 63.17)))` so every vertex of a leaf shares one abscission date and collapses to `origin`, leaving sparse twigs to catch snow.
  - **Mip-Locked Snow**: Use `textureLod(detail, st * scale, 0.)` so grazing angles don't alter snow coverage via mip selection.
  - **Snowfall Particles**: Switch ambient motes to vertical falling white flakes (`6.5 - mod(time * speed + y, 6.5)`).

## 4. Stylized Reflective Water Shader

Combine 5 layers in `water.glsl.js` (see [references/shader-recipes.md](./references/shader-recipes.md)):
1. **Ripples**: Sum up to 8 concentric damped cosine waves (`uniform vec4 ripples[8]`) into screen-space `warp` and highlight `rings`.
2. **Sky & fBm Cumulus/Cirrus Reflection**: Reflect camera ray (`r = ray * vec3(1, -1, 1)`), project onto sky plane, evaluate rotated-octave `cumulus()` noise, and tint shallow shoreline turquoise.
3. **Planar Mirror Reflection**: Sample `reflection` render target at `vec2(screen.x, 1. - screen.y) + warp`.
4. **Underwater Pool Compositing**: Sample `pool` target with gentle refraction (`screen + warp * 0.108`) modulated by shadow & surface wave visibility.
5. **Sun Glints & Glitter**: Layer crisp broad specular (`spec`), sharp ripple glints (`glint`), and high-frequency golden micro-sparkles (`glitter`), then apply seasonal water color grading.

## Validation

- Verify zero GLSL compile warnings in WebGL2 (`textureLod` requires WebGL2 / GLSL ES 3.00 or `EXT_shader_texture_lod`).
- Test smooth interpolation across all 4 seasons (`1`–`4`) to confirm no popping on leaves, snow, or water reflections.
