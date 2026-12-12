# Multi-Pass Pipeline & Post-Processing Recipes

## 1. Render Target Setup (WebGL2)

```js
function createRenderTarget(samples = 0) {
  return new THREE.WebGLRenderTarget(4, 4, { samples, depthBuffer: true });
}

// Sun shadow map (fixed 2048x2048)
const shadowTarget = createRenderTarget();
shadowTarget.setSize(2048, 2048);
shadowTarget.depthTexture = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType);

// Main MSAA target + depth texture for SSAO & DOF
const mainTarget = createRenderTarget(4);
mainTarget.depthTexture = new THREE.DepthTexture(4, 4);
```

## 2. Linear Depth Recovery

For `PerspectiveCamera(fov, aspect, near = 0.35, far = 1200)`:
```glsl
// near * far = 420.0; far - near = 1199.65
float depthAt(vec2 uv) {
  float v = texture2D(depthMap, uv).x;
  return 420. / (1200. - v * 1199.65);
}
```
General form: `(near * far) / (far - depth * (far - near))`.

## 3. Single-Pass 16-Tap Golden-Angle Spiral Loop

Combines bloom, far-field depth of field, foreground bokeh blur, and screen-space AO in a single loop (`2.39996 rad` = golden angle):

```glsl
vec2 ratio = resolution.y / resolution;
float far = smoothstep(8., 41., z - focus);

for (int i = 0; i < 16; i++) {
  float f = (float(i) + .45) / 16.;
  float t = float(i) * 2.39996;
  vec2 d = vec2(cos(t), sin(t)) * ratio;

  // Soft bloom accumulation
  vec3 s = texture2D(image, uv + d * (.022 * f + .0005)).rgb;
  bright += s * s * s * s;

  // Far depth-of-field blur
  if (far > .01) blur += texture2D(image, uv + d * .005 * sqrt(f) * far).rgb;

  // Lower-edge foreground bokeh
  if (uv.y < .46 && bank > .01) bokeh += texture2D(foreground, uv + d * .0092 * sqrt(f));

  // Depth-delta SSAO
  if (z - focus < 38.) {
    float delta = z - depthAt(uv + d * (.024 * f * f + .001));
    ao += smoothstep(.018, .155, delta) * (1. - smoothstep(.27, 1.31, delta));
  }
}
```

## 4. Spare-Alpha Anti-Sparkle Filter (Foliage Edges)

In the main scene fragment shader:
```glsl
gl_FragColor = vec4(color, k == 4. && mirror < .5 ? 0. : 1.);
```
In post-processing:
```glsl
if (pixel.a < .99) {
  vec2 dx = vec2(1. / resolution.x, 0.), dy = vec2(0., 1. / resolution.y);
  vec3 n = texture2D(image, uv + dy).rgb, s = texture2D(image, uv - dy).rgb;
  vec3 e = texture2D(image, uv + dx).rgb, w = texture2D(image, uv - dx).rgb;
  vec3 lo = min(min(n, s), min(e, w)), hi = max(max(n, s), max(e, w));
  c = mix(c, clamp(c, lo - .045, hi + .045), .72);
}
```
This tames thin sub-pixel leaf shimmering without softening the overall image.
