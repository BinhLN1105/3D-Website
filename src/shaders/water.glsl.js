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

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// Constant-cost O(1) procedural raindrop ripples tiled across the lake surface
void addRainRipples(vec2 uv, float t, float rainAmt, inout vec2 wave, inout float rings) {
  if (rainAmt < .01) return;
  for (int layer = 0; layer < 3; layer++) {
    float scale = layer == 0 ? 1.05 : (layer == 1 ? 1.55 : 2.15);
    vec2 g = uv * scale + vec2(float(layer) * 17.3, float(layer) * 29.7);
    vec2 cell = floor(g);
    vec2 local = fract(g);
    vec2 h = hash22(cell + float(layer) * 41.1);
    float cycle = fract(t * (1.28 + h.x * .62) + h.y);
    vec2 center = .2 + .6 * h;
    vec2 d = local - center;
    float r = length(d);
    float radius = cycle * .46;
    float diff = r - radius;
    float env = (1. - cycle) * smoothstep(0., .06, cycle) * exp(-diff * diff * 260.);
    float sig = cos(diff * 52.) * env * rainAmt * .38;
    wave += (d / max(.001, r)) * sig;
    rings += max(0., sig) * 1.15;
  }
}

void main() {
  vec3 p = vWorld;
  vec3 ray = normalize(p - cameraPosition);
  vec2 screen = gl_FragCoord.xy / resolution;
  vec2 uv = p.xz;
  float stormWind = weather.y;
  float rainLiquid = weather.x * (1. - season.w);
  float t = time * (.31 + stormWind * .24);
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

  // Procedural O(1) raindrop ripples across the entire lake
  addRainRipples(uv, time, rainLiquid, wave, rings);

  // Analytic hull wake & waterline foam hugging the wooden fishing boat
  float boatFoam = 0.;
  float boatShadow = 1.;
  float lanternRefl = 0.;
  {
    vec2 rel = uv - boatPose.xy;
    float cB = cos(boatPose.z);
    float sB = sin(boatPose.z);
    // Boat local coords: lx = across beam, lz = along bow-stern
    vec2 bLocal = vec2(rel.x * cB - rel.y * sB, rel.x * sB + rel.y * cB);
    // Elliptical hull SDF (half-beam ~0.30, half-length ~0.82)
    vec2 q = bLocal / vec2(.31, .84);
    float hullDist = (length(q) - 1.) * .42;
    if (hullDist > -.12 && hullDist < 1.85) {
      float outDist = max(0., hullDist);
      float waveSpeed = 1.15 + stormWind * .75;
      float hullWave = sin(outDist * 20. - time * (3.1 + stormWind * 1.6)) * exp(-outDist * 2.65);
      float hullAmp = (.26 + stormWind * .22) * smoothstep(-.03, .05, hullDist);
      vec2 grad = normalize(rel + vec2(1e-4));
      wave += grad * hullWave * hullAmp;
      rings += max(0., hullWave) * hullAmp * .95;
      boatFoam = (1. - smoothstep(.0, .095, abs(hullDist - .015))) * (.38 + .25 * sin(time * 2.5 + bLocal.y * 9.));
      boatShadow = smoothstep(-.08, .26, hullDist);
    }
    if (boatPose.w > .01) {
      vec2 lPos = boatPose.xy + vec2(sB, cB) * .68;
      float ld = length(uv - lPos);
      lanternRefl = boatPose.w * exp(-ld * ld * 2.1);
    }
  }

  float wide = field(uv * 1.69 - wind * .3);
  vec2 a = uv * vec2(3.5, 11.) + wide * .98;
  float n1 = field(a + wind);
  float n2 = field(a * 2.51 - wind * 1.7);
  float n3 = field(a * 5. + wind * 2.34 + 1.1 * n1);
  float n4 = field(a * .58 - 2.2 * wind.yx);
  float roll = (n1 * .39 + n2 * .27 + n3 * .18 + n4 * .16 - .5) * (1. + stormWind * .65);
  float dx = field(a.yx * 1.62 + wind) - .5;
  float dy = roll * 1.79 + .76 * wave.y;
  vec2 warp = vec2(dx * .46 + wave.x * .92, dy + roll) * mix(.016, .009, depth) * (1. + stormWind * .45);

  vec3 r = ray * vec3(1., -1., 1.);
  vec2 cloudUV = r.xz / (r.y + .275) * 6.6 + vec2(67.6, 49.6) + .019 * time + warp * 12.;
  float cirrus = cumulus(cloudUV * .82 + 11.);
  float cloud = cumulus(cloudUV + 1.46 * cirrus);
  float puff = smoothstep(.495 - weather.x * .16, .83, cloud + cirrus * .147 - .052);
  float silky = smoothstep(.56, .78, cirrus + .063 * cloud);

  float nAmt = night.x;
  float bolt = night.y;

  vec3 paleDay = mix(vec3(.34, .61, .67), vec3(.26, .35, .41), weather.x * .72);
  vec3 blueDay = mix(vec3(.078, .275, .315), vec3(.08, .17, .21), weather.x * .75);
  vec3 paleNight = mix(vec3(.068, .135, .235), vec3(.045, .072, .115), weather.x * .75);
  vec3 blueNight = mix(vec3(.018, .046, .105), vec3(.015, .03, .062), weather.x * .75);
  vec3 pale = mix(paleDay, paleNight, nAmt) + bolt * vec3(.16, .22, .32);
  vec3 blue = mix(blueDay, blueNight, nAmt) + bolt * vec3(.1, .15, .24);
  vec3 sky = mix(pale, blue, pow(horizon, .78));
  sky += vec3(.048, .056, .042) * (wide - .5) * (1. - nAmt * .65);

  float luminance = pow(max(0., dot(r, normalize(vec3(.3, .38, -.84)))), 32.) * (1. - weather.x * .7);
  sky += mix(vec3(.044, .078, .085), vec3(.14, .21, .34), nAmt) * luminance;

  // Delicate moon halo & twinkling starlight reflected on calm clear night water
  if (nAmt > .02) {
    float clearNight = nAmt * (1. - weather.x * .82);
    vec3 moonDir = normalize(vec3(.24, .34, -.91));
    float mDot = max(0., dot(normalize(r + vec3(warp.x * .55, 0., warp.y * .55)), moonDir));
    float moonHalo = pow(mDot, 18.) * .38 + pow(mDot, 140.) * 1.15;
    sky += moonHalo * vec3(.62, .78, 1.) * clearNight * (1. - puff * .65);

    vec2 starGrid = (r.xz / (r.y + .34)) * 34. + warp * 9.;
    vec2 scell = floor(starGrid);
    vec2 sloc = fract(starGrid) - .5;
    vec2 sh = hash22(scell + 7.13);
    float starMask = step(.945, sh.x);
    float starSpot = smoothstep(.18, .02, length(sloc - (sh - .5) * .5));
    float twinkle = .55 + .45 * sin(time * (2.2 + sh.y * 4.5) + sh.x * 40.);
    sky += starMask * starSpot * twinkle * vec3(.78, .88, 1.) * clearNight * (1. - puff * .9) * (1. - horizon * .45) * .68;
  }

  vec3 cloudDay = mix(vec3(.955, .958, .98), vec3(.58, .63, .67), weather.x * .75);
  vec3 cloudNight = mix(vec3(.13, .21, .33), vec3(.07, .1, .16), weather.x * .7) + bolt * vec3(.42, .52, .68);
  vec3 cloudCol = mix(cloudDay, cloudNight, nAmt);
  sky = mix(sky, cloudCol + .13 * luminance, (puff * .52 + silky * .15) * (.99 - .66 * horizon));
  sky += (.048 * roll + .028 * (n4 - .5)) * (1. - nAmt * .55);

  // Signature Tràng An emerald-jade shallow bay tint hugging the limestone island
  float coast = 1. - smoothstep(.65, 5.2, length(vec2(uv.x * .75, uv.y)) - 3.64 + wide * .85);
  vec3 coastDay = vec3(.052, .355, .318) + vec3(.175, .268, .165) * wide + roll * .11;
  vec3 coastNight = vec3(.014, .095, .118) + vec3(.028, .062, .068) * wide + roll * .03;
  sky = mix(sky, mix(coastDay, coastNight, nAmt), coast * .62);

  float shadow = shadowAt(p, .0005);
  sky *= (.66 + .34 * shadow) * (.72 + .28 * boatShadow);

  vec2 coords = vec2(screen.x, 1. - screen.y) + warp;
  vec4 refl = texture2D(reflection, coords);
  vec3 reflTint = mix(vec3(.685, .737, .762), vec3(.62, .72, .86), nAmt);
  vec3 water = sky * (1. - .88 * refl.a) + refl.rgb * reflTint;

  vec4 carp = texture2D(pool, screen + warp * .108);
  float visible = (.49 + .12 * n1 + .12 * shadow) * (1. - rainLiquid * .22) * (1. - nAmt * .38);
  water = mix(water, carp.rgb * mix(vec3(1.), vec3(.58, .66, .84), nAmt), visible * carp.a);

  float glint = smoothstep(.664, .801, n3 * .34 + n2 * .29 + n1 * .26 + n4 * .11) * (1. - weather.x * .55);
  float spec = smoothstep(.724, .916, n2 * .52 + n1 * .24 + n3 * .24) * smoothstep(.44, .72, wide) * (1. - weather.x * .65);
  vec3 glintCol = mix(vec3(1., .959, .88), vec3(.56, .74, 1.), nAmt);
  vec3 specCol = mix(vec3(1.68, 1.58, 1.26), vec3(.72, .92, 1.28), nAmt);
  water += glint * (.119 + .41 * luminance) * glintCol * (1. - nAmt * .25);
  water += spec * specCol * shadow * (.31 + 1.37 * luminance) * (1. - nAmt * .22);
  water += rings * mix(vec3(.233, .284, .337), vec3(.16, .24, .34), nAmt) * (1. + rainLiquid * .35 + bolt * .9);
  water += boatFoam * mix(vec3(.42, .5, .56), vec3(.18, .25, .36), nAmt);
  water += lanternRefl * vec3(.78, .4, .13) * (.7 + .65 * n2) * (1. + nAmt * .55);

  // Warm reflection cast onto the lake from the glowing pavilion lantern at night
  if (pavilionLight.w > .05) {
    float pd = length((uv - vec2(pavilionLight.x, pavilionLight.z + 2.1)) * vec2(.55, .42));
    float pavRefl = pavilionLight.w * exp(-pd * pd * .52) * (.45 + .55 * n2);
    water += pavRefl * vec3(.52, .27, .09) * (.18 + .82 * nAmt);
  }

  float fleck = field(uv * vec2(13.1, 29.1) + roll * .89 + .16 * wind);
  float glitter = smoothstep(.696, .867, .53 * fleck + .32 * n1 + .15 * n2) * (1. - weather.x * .6);
  water += glitter * mix(vec3(.68, .52, .262), vec3(.34, .48, .72), nAmt) * (.22 + 1.47 * luminance);
  water += .021 * (fleck - .5) * (1. - nAmt * .5);

  float seasonScale = 1. - nAmt * .68;
  water = mix(water, water * vec3(.51, 1.13, .89) + vec3(.0, .041, .023) * seasonScale, season.y * .86 * seasonScale);
  water = mix(water, water * vec3(1.22, .94, .81) + vec3(.13, .037, .016) * seasonScale, season.z * .9 * seasonScale);
  water = mix(water, water * vec3(.76, .87, 1.) + vec3(.167, .146, .116) * seasonScale, season.w * .93 * (1. - nAmt * .5));

  gl_FragColor = vec4(water, 1.);
}
`;
