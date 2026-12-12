/**
 * Lake surface vertex & fragment shaders:
 * - Procedural fBm cloud sky reflection
 * - Planar mirror reflection of the island, pavilion, and cranes
 * - Underwater koi pool compositing with refraction warp
 * - Interactive concentric ripples, sunlight glints, and seasonal water tinting
 */
export const waterVertexShader = /* glsl */ `
varying vec3 vWorld;

void main() {
  vWorld = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}
`;

export const waterFragmentShader = /* glsl */ `
uniform sampler2D reflection;
uniform vec4 ripples[8];
uniform vec2 resolution;
uniform sampler2D pool;
varying vec3 vWorld;

float cumulus(vec2 p) {
  mat2 m = mat2(1.68, 1.16, -1.16, 1.68);
  float s = .48 * field(p);
  p = m * p; s += .25 * field(p);
  p = m * p; s += .134 * field(p);
  p = m * p; s += .073 * field(p);
  p = m * p; s += .04 * field(p);
  p = m * p; s += .023 * field(p);
  return s;
}

void main() {
  vec3 p = vWorld;
  vec3 ray = normalize(p - cameraPosition);
  vec2 screen = gl_FragCoord.xy / resolution;
  vec2 uv = p.xz;
  float t = time * .31;
  float dist = length(p.xz);
  float horizon = smoothstep(.07, .57, -ray.y);
  float depth = 1. - smoothstep(3., 18., dist);
  vec2 wind = vec2(t, -t * .29);
  vec2 wave = vec2(0.);
  float rings = 0.;

  for (int i = 0; i < 8; i++) {
    vec4 w = ripples[i];
    float age = time - w.z;
    if (age < 4.5 && age > 0.) {
      vec2 d = uv - w.xy;
      float r = length(d);
      float phase = r - sqrt(age) * 1.14 + .062 * (field(p.xz * 3.2) - .5);
      float a = w.w * smoothstep(0., .16, age) * (1. - smoothstep(.5, 4.5, age));
      float signal = cos(phase * 26.) * exp(-phase * phase * 12.) * a;
      wave += normalize(d) * signal;
      rings += max(0., signal);
    }
  }

  float wide = field(uv * 1.69 - wind * .3);
  vec2 a = uv * vec2(3.5, 11.) + wide * .98;
  float n1 = field(a + wind);
  float n2 = field(a * 2.51 - wind * 1.7);
  float n3 = field(a * 5. + wind * 2.34 + 1.1 * n1);
  float n4 = field(a * .58 - 2.2 * wind.yx);
  float roll = n1 * .39 + n2 * .27 + n3 * .18 + n4 * .16 - .5;
  float dx = field(a.yx * 1.62 + wind) - .5;
  float dy = roll * 1.79 + .76 * wave.y;
  vec2 warp = vec2(dx * .46 + wave.x * .92, dy + roll) * mix(.016, .009, depth);

  vec3 r = ray * vec3(1., -1., 1.);
  vec2 cloudUV = r.xz / (r.y + .275) * 6.6 + vec2(67.6, 49.6) + .019 * time + warp * 12.;
  float cirrus = cumulus(cloudUV * .82 + 11.);
  float cloud = cumulus(cloudUV + 1.46 * cirrus);
  float puff = smoothstep(.495, .83, cloud + cirrus * .147 - .052);
  float silky = smoothstep(.56, .78, cirrus + .063 * cloud);

  vec3 pale = vec3(.39, .57, .744);
  vec3 blue = vec3(.128, .252, .359);
  vec3 sky = mix(pale, blue, pow(horizon, .78));
  sky += vec3(.055, .048, .036) * (wide - .5);

  float luminance = pow(max(0., dot(r, normalize(vec3(.3, .38, -.84)))), 32.);
  sky += vec3(.046, .067, .095) * luminance;
  sky = mix(sky, vec3(.951, .948, 1.) + .13 * luminance, (puff * .55 + silky * .16) * (.99 - .66 * horizon));
  sky += .051 * roll + .03 * (n4 - .5);

  // Shallow turquoise tint along the island shore
  float coast = 1. - smoothstep(.65, 4.2, length(vec2(uv.x * .75, uv.y)) - 3.64 + wide * .81);
  sky = mix(sky, vec3(.066, .284, .284) + vec3(.195, .238, .121) * wide + roll * .107, coast * .49);

  float shadow = shadowAt(p, .0005);
  sky *= .66 + .34 * shadow;

  vec2 coords = vec2(screen.x, 1. - screen.y) + warp;
  vec4 refl = texture2D(reflection, coords);
  vec3 water = sky * (1. - .88 * refl.a) + refl.rgb * vec3(.685, .737, .762);

  vec4 carp = texture2D(pool, screen + warp * .108);
  float visible = .49 + .12 * n1 + .12 * shadow;
  water = mix(water, carp.rgb, visible * carp.a);

  float glint = smoothstep(.664, .801, n3 * .34 + n2 * .29 + n1 * .26 + n4 * .11);
  float spec = smoothstep(.724, .916, n2 * .52 + n1 * .24 + n3 * .24) * smoothstep(.44, .72, wide);
  water += glint * (.119 + .41 * luminance) * vec3(1., .959, .88);
  water += spec * vec3(1.68, 1.58, 1.26) * shadow * (.31 + 1.37 * luminance);
  water += rings * vec3(.233, .284, .337);

  float fleck = field(uv * vec2(13.1, 29.1) + roll * .89 + .16 * wind);
  float glitter = smoothstep(.696, .867, .53 * fleck + .32 * n1 + .15 * n2);
  water += glitter * vec3(.68, .52, .262) * (.22 + 1.47 * luminance);
  water += .021 * (fleck - .5);

  water = mix(water, water * vec3(.51, 1.13, .89) + vec3(.0, .041, .023), season.y * .86);
  water = mix(water, water * vec3(1.22, .94, .81) + vec3(.13, .037, .016), season.z * .9);
  water = mix(water, water * vec3(.76, .87, 1.) + vec3(.167, .146, .116), season.w * .93);

  gl_FragColor = vec4(water, 1.);
}
`;
