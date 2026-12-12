/**
 * Shaders for swimming koi fish:
 * - Vertex shader integrates a travelling sinusoidal heading down the spine
 *   so sharp turns curve naturally without stretching the body.
 * - Fragment shader renders procedural calico/kohaku markings, scales, and translucent fins.
 */
export const koiVertexShader = /* glsl */ `
uniform float beat, effort, bend;
attribute vec3 traits;
attribute vec3 pigment;
varying vec3 pos, n, base;
varying vec2 fin;

// Integrate a travelling angle down the spine so hard turns don't stretch it.
float heading(float d) {
  return smoothstep(.01, .98, d) * (.76 * effort * sin(beat - 5.8 * d) + bend);
}

void main() {
  float d = max(0., .412 - position.x);
  float stepSize = d / 6.;
  vec2 center = vec2(position.x + d, 0.);

  for (int i = 0; i < 6; i++) {
    float a = heading((float(i) + .5) * stepSize);
    center += vec2(-cos(a), sin(a)) * stepSize;
  }

  float a = heading(d);
  vec3 p = position;
  if (traits.x == 2.) {
    p.y += sin(beat * .73 + sign(p.z) * .52) * .036 * traits.y;
  }
  p.xz = center + vec2(sin(a), cos(a)) * p.z;

  n = normal;
  n.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * n.xz;
  n = normalize(normalMatrix * n);

  pos = position;
  fin = traits.xy;
  base = pigment;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}
`;

export const koiFragmentShader = /* glsl */ `
uniform vec3 pattern;
uniform float phase, clarity;
varying vec3 pos, n, base;
varying vec2 fin;

void main() {
  float marking = sin(pos.x * 16. + phase + pos.z * 9.)
    + .8 * cos(pos.z * 29. + pos.x * 9. + phase * .6)
    + .28 * cos(pos.x * 43. - pos.y * 17. + phase)
    + .105 * sin(pos.x * 102. + pos.z * 67.);

  vec3 c = mix(base, pattern, smoothstep(-.56, -.4, marking));
  float scales = cos(226. * pos.x + 2.6 * sin(189. * pos.z)) * .027;
  float light = .71 + .24 * n.z + .13 * n.y + .09 * n.x + scales;
  float opacity = 1.;

  if (fin.x == 1.) c = base;
  if (fin.x > 1.5) {
    c = mix(base, pattern, .32);
    opacity = .78 - .46 * fin.y;
  }

  c *= light;
  c += .14 * pow(max(0., dot(n, normalize(vec3(.44, .29, .85)))), 16.);
  gl_FragColor = vec4(c, opacity * clarity);
}
`;
