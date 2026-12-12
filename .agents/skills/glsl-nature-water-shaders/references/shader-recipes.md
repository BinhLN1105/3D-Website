# GLSL Nature, Water & Seasonal Shader Recipes

## 1. Repeating Noise Texture (`DataTexture`)

```js
const bytes = new Uint8Array(256 * 256);
for (let i = 0; i < bytes.length; i++) bytes[i] = rand(0, 256);
const tex = new THREE.DataTexture(bytes, 256, 256, THREE.RedFormat);
tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
tex.magFilter = THREE.LinearFilter;
tex.minFilter = THREE.LinearMipmapLinearFilter;
tex.generateMipmaps = true;
tex.needsUpdate = true;
```

```glsl
float field(vec2 p) { return texture2D(detail, p * (1. / 256.)).r; }
float multi(vec2 p) {
  return field(p) * .47 + field(p * 2.06) * .27 + field(p * 4.19) * .15
       + field(p * 8.42) * .073 + field(p * 17.) * .037;
}
```

## 2. Deterministic Leaf Abscission & Mip-Locked Snow

```glsl
// Vertex shader: collapse individual leaves cleanly to their anchor `origin` in winter
if (season.w > 0. && plant.w == 0. && (kind == 4. || kind == 6. || kind == 8.)) {
  float rank = fract(dot(origin, vec3(37.23, 19.71, 63.17)));
  float start = kind == 4. ? .035 + rank * 1.04 : .015 + rank * .64;
  float shed = smoothstep(start, start + .235, season.w);
  p = mix(p, origin, shed);
}

// Fragment shader: lock mip level so snow does not flicker at grazing angles
if (k == 4. && snow > 0.) {
  vec2 st = uv / 256.;
  grain = textureLod(detail, st * 8., 0.).r * .57
        + textureLod(detail, st * 16., 0.).r * .27
        + textureLod(detail, st * 32., 0.).r * .16;
}
```

## 3. Concentric Interactive Water Ripples

```glsl
// ripples[i] = vec4(worldX, worldZ, spawnTime, amplitude)
for (int i = 0; i < 8; i++) {
  vec4 w = ripples[i];
  float age = time - w.z;
  if (age < 4.5 && age > 0.) {
    vec2 d = uv - w.xy;
    float r = length(d);
    float phase = r - sqrt(age) * 1.14 + .062 * (field(p.xz * 3.2) - .5);
    float amp = w.w * smoothstep(0., .16, age) * (1. - smoothstep(.5, 4.5, age));
    float signal = cos(phase * 26.) * exp(-phase * phase * 12.) * amp;
    wave += normalize(d) * signal;
    rings += max(0., signal);
  }
}
```

## 4. Soft Highlight Shoulder Compression

Prevents harsh white clipping on sunlit leaves, snow, and flowers while preserving midtone vibrancy:
```glsl
vec3 hot = max(vec3(0.), color - .74);
color = min(color, vec3(.74)) + hot / (1. + 2.4 * hot);
```

## 5. Multi-Mode GPU Particle Point Shader

A single `THREE.Points` buffer (`position` + `seed` `vec3`) renders 4 distinct effects based on `seed` and `season`:
- **Warm dust motes** (default soft Gaussian dot + cross-star sparkle when `sparkle > 0.93`)
- **Summer fireflies** (`seed.y < 0.42 && p.y < 2.85`, pulsing yellow-green glow boosted by `season.y`)
- **Falling rotated petals/leaves** (`seed.x > 0.955` or wind-gust burst when `seed.x < 0.15 && time - windTime < 7.1`, oval cutout rotated by `angle`)
- **Winter snowfall** (smooth wrap `6.5 - mod(time * speed + position.y, 6.5)` mixed by `season.w`)
