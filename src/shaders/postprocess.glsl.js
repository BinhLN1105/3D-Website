/**
 * Full-screen post-processing pass:
 * - Single-pixel leaf glint anti-aliasing
 * - Screen-space ambient occlusion (SSAO) from depth
 * - Far depth-of-field blur & soft bloom
 * - Diagonal sunbeam shaft
 * - Blurred foreground foliage bokeh overlay
 * - Contrast, vignette, subtle desaturation, and film grain
 */
export const postprocessVertexShader = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

export const postprocessFragmentShader = /* glsl */ `
uniform sampler2D image;
uniform sampler2D foreground;
uniform sampler2D depthMap;
varying vec2 vUv;
uniform vec2 resolution;
uniform vec2 camPlanes;
uniform float bank;
uniform float focus;
uniform vec4 season;
uniform vec2 night;

#ifndef POST_TAPS
#define POST_TAPS 16
#endif

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float depthAt(vec2 uv) {
  float v = texture2D(depthMap, uv).x;
  float n = camPlanes.x;
  float f = camPlanes.y;
  return (n * f) / (f - v * (f - n));
}

void main() {
  vec2 uv = vUv;
  vec2 ratio = resolution.y / resolution;
  vec4 pixel = texture2D(image, uv);
  vec3 c = pixel.rgb;

  // Suppress only unsupported single-pixel glints on leaf edges.
  // Leave every continuous edge, the water, and near bokeh untouched.
  if (pixel.a < .99) {
    vec2 dx = vec2(1. / resolution.x, 0.);
    vec2 dy = vec2(0., 1. / resolution.y);
    vec3 n = texture2D(image, uv + dy).rgb;
    vec3 s = texture2D(image, uv - dy).rgb;
    vec3 e = texture2D(image, uv + dx).rgb;
    vec3 w = texture2D(image, uv - dx).rgb;
    vec3 lo = min(min(n, s), min(e, w));
    vec3 hi = max(max(n, s), max(e, w));
    c = mix(c, clamp(c, lo - .045, hi + .045), .72);
  }

  float z = depthAt(uv);
  float vign = dot(uv - .5, uv - .5);
  float ao = 0.;
  vec3 bright = vec3(0.);
  vec3 blur = vec3(0.);
  vec4 bokeh = vec4(0.);
  float grain = hash(gl_FragCoord.xy);
  float far = smoothstep(8., 41., z - focus);
  float invTaps = 1. / float(POST_TAPS);

  // Adaptive golden-angle spiral sampling (8 / 12 / 16 taps)
  for (int i = 0; i < POST_TAPS; i++) {
    float f = (float(i) + .45) * invTaps;
    float t = float(i) * 2.39996;
    vec2 d = vec2(cos(t), sin(t)) * ratio;
    vec3 s = texture2D(image, uv + d * (.022 * f + .0005)).rgb;
    bright += s * s * s * s;
    if (far > .01) blur += texture2D(image, uv + d * .005 * sqrt(f) * far).rgb;
    if (uv.y < .46 && bank > .01) bokeh += texture2D(foreground, uv + d * .0092 * sqrt(f));
    if (z - focus < 38.) {
      float delta = z - depthAt(uv + d * (.024 * f * f + .001));
      ao += smoothstep(.018, .155, delta) * (1. - smoothstep(.27, 1.31, delta));
    }
  }

  float tapScale = 16. * invTaps;
  c *= 1. - .031 * ao * tapScale * (1. - smoothstep(5., 38., z - focus));
  c = mix(c, blur * invTaps, far * .87);
  // Dreamy soft halo bloom boosts gently at night so lanterns, fireflies & moonlight shimmer
  c += bright * (.0188 + night.x * .017) * tapScale;

  float shaft = exp(-7. * pow(uv.x - .58 - uv.y * .24, 2.) - 2.4 * pow(uv.y - 1., 2.));
  vec3 shaftCol = mix(vec3(.067, .059, .044), vec3(.024, .044, .078), night.x);
  c += shaft * shaftCol;

  bokeh *= invTaps * bank;
  c = c * (1. - bokeh.a) + bokeh.rgb;

  c = (c - .42) * mix(1.094, 1.04, night.x) + .42;
  c *= 1.057 - vign * mix(.941, 1.06, night.x);
  c *= 1. - .24 * (1. - smoothstep(-.08, .177, uv.y));
  c += mix(vec3(.024, .026, .038), vec3(.006, .012, .024), night.x);
  c = mix(c, vec3(dot(c, vec3(.284, .629, .087))), .053);
  c += .037 * (grain - .5);

  gl_FragColor = vec4(c, 1.);
}
`;
