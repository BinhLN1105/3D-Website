/**
 * Main garden vertex & fragment shaders shared by terrain, rocks, pavilion,
 * trees, shrubs, grass, flowers, vines, and lotus pads.
 *
 * `traits.x` encodes SurfaceKind:
 *   0 = pavilion, 1 = ground, 2 = rock, 3 = wood,
 *   4 = canopy leaf, 5 = grass/stem, 6 = flower, 8 = lotus pad
 */
export const gardenVertexShader = /* glsl */ `
uniform float time;
uniform float growth;
uniform float windTime;
attribute vec2 flex;
uniform vec4 season;
uniform vec4 weather;

uniform vec4 plant;
attribute vec3 pigment;
attribute vec3 origin;
attribute vec3 traits;
centroid varying vec3 vWorld;
centroid varying vec3 vNormal;
centroid varying vec3 vColor;
centroid varying vec3 vData;

vec3 rotatePart(vec3 v, vec3 axis, float a) {
  float c = cos(a);
  return v * c + sin(a) * cross(axis, v) + axis * dot(axis, v) * (1. - c);
}

void main() {
  vec3 p = position;
  float kind = traits.x;

  #ifndef SUN_PASS
  float stormWind = weather.y;
  float swaySpeed = 1. + stormWind * 1.15;
  float sway = sin(p.z * 3.7 + p.x * 2.51 + time * 1.72 * swaySpeed)
    + .68 * sin(p.x * 1.4 - p.z * 2.7 + time * .98 * swaySpeed);
  float wind = sin(p.z * 1.7 + p.y * .69 + p.x * 1.6 + time * 1.41 * swaySpeed)
    + .46 * sin(p.z * 2.8 - p.x * 3.8 + time * 2.36 * swaySpeed);
  float gust = time - windTime - 1.4 - p.x * .18;
  float breeze = exp(-.65 * gust * gust) + stormWind * (.62 + .42 * sin(time * 2.4 - p.x * .35));

  if (kind == 4.) {
    // A snow-laden spray moves together, with much less tip flutter.
    float free = 1. - .82 * smoothstep(.02, .84, season.w);
    float amp = 1. + stormWind * 1.45;
    p.x += free * (breeze * (.12 + .029 * sway) + wind * .024 * amp + traits.y * sway * .017 * amp + stormWind * .085);
    p.z += free * .016 * wind * amp;
    p.y += free * traits.y * .016 * sway * amp;
  } else if (kind == 5. || kind == 6.) {
    float freeTip = smoothstep(.0, .182, position.y - origin.y);
    float amp = 1. + stormWind * 1.85;
    p.x += freeTip * (breeze * .072 + sway * .033 * amp + stormWind * .065);
    p.z += wind * freeTip * .013 * amp;
  }
  if (kind == 8.) p.y += (.007 + stormWind * .012) * sin(time * (2. + stormWind * 1.8) + p.x * 1.6 + p.z * 2.);
  #endif

  if ((kind == 8. || kind == 6. || kind == 5.) && origin.y < .034 && plant.w == 0.) {
    p = origin + (p - origin) * (1. + season.y * (kind == 8. ? .42 : .92));
  }

  // A single abscission date for every vertex of a leaf, shared by all views.
  // The final few leaves stay on the boughs and catch snow.
  if (season.w > 0. && plant.w == 0. && (kind == 4. || kind == 6. || kind == 8.)) {
    float rank = fract(dot(origin, vec3(37.23, 19.71, 63.17)));
    float start = kind == 4. ? .035 + rank * 1.04 : .015 + rank * .64;
    float shed = smoothstep(start, start + .235, season.w);
    p = mix(p, origin, shed);
  }

  if (plant.w > 0.) {
    float age = (time - plant.z) - traits.z;
    float u = smoothstep(0., 1.94, age);
    vec3 source = vec3(plant.x, plant.w - 1., plant.y);
    vec3 d = p - origin;
    float open = smoothstep(.13, 2.12, age);
    if (kind == 6.) open = smoothstep(.77, 2.31, age);
    p = source + (origin - source) * u + d * vec3(open, u, open);
  } else if (growth < 1. && kind >= 3. && (kind < 7. || kind == 8.)) {
    float delay = .031 * length(origin.xz) + .032 * sin(8.61 * origin.x + origin.z * 6.3);
    if (traits.z > .9) {
      vec3 root = vec3(-1.4, 1.22, -1.62);
      float reach = clamp(.086 * (position.y - root.y) + .041 * length(position.xz - root.xz), .0, .48);
      float f = smoothstep(.015, .61, growth);
      f *= 1. - .39 * reach * (1. - smoothstep(.2, .72, growth));
      if (kind == 4.) {
        float start = .23 + .087 * (origin.y - 1.22) + .034 * length(origin.xz - root.xz) + delay * .44;
        start = min(.86, start);
        p = mix(origin, p, smoothstep(start, min(.995, start + .18), growth));
      }
      p = root + (p - root) * vec3(f * f, f, f * f);
    } else if (kind == 3.) {
      float t = smoothstep(.08, .34, growth);
      p = mix(origin, p, t);
    } else {
      float start = delay + (kind == 4. ? .32 : (kind == 5. ? .07 : .385));
      float g = smoothstep(start, min(start + .27, .99), growth);
      p = mix(origin, p, g);
    }
  }

  #ifndef SUN_PASS
  vNormal = normal;
  if (dot(flex, flex) > .0000001) {
    float angle = length(flex);
    vec3 axis = normalize(vec3(flex.y, kind == 4. ? .57 * angle : 0., -flex.x));
    vec3 d = p - origin;
    // Rotate around the stem joint, keeping the foot and blade length fixed.
    if (kind == 5.) angle *= .68 + .32 * smoothstep(0., .22, position.y - origin.y);
    if (kind == 8.) angle *= .52;
    p = origin + rotatePart(d, axis, angle);
    vNormal = rotatePart(normal, axis, angle);
  }
  // Sample the canopy's lighting in its rest pose as the tips sway.
  vWorld = kind == 4. && plant.w == 0. ? mix(p, position, smoothstep(.8, 1., growth)) : p;
  vColor = pigment;
  vData = traits;
  #endif

  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}
`;

export const gardenFragmentShader = /* glsl */ `
centroid varying vec3 vWorld;
centroid varying vec3 vNormal;
centroid varying vec3 vColor;
centroid varying vec3 vData;
uniform float growth;
uniform vec4 plant;
uniform float mirror;
uniform vec4 moss[12];

void main() {
  vec3 p = vWorld;
  float k = floor(vData.x + .5);
  if (p.y < -.008) discard;
  if (plant.w > 0. && time < plant.z + vData.z + .013) discard;

  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - p);
  float side = dot(N, V);
  vec3 c = vColor;
  bool veg = k == 4. || k == 5. || k == 6. || k == 8.;
  float snow = season.w;
  float shape = field(p.xz * 3. + p.y);

  // Seasonal color palette shifts (summer lushness, autumn gold/crimson, winter frost)
  if (k == 4. || k == 5. || k == 8. || k == 1.) {
    vec3 autumn = mix(vec3(1.32, .49, .085), vec3(1.39, 1.03, .19), smoothstep(.22, .85, shape));
    if (k != 4.) autumn = vec3(1.09, .84, .34);
    c = mix(c, c * vec3(.57, .936, 1.24), season.y);
    c = mix(c, autumn * c.g, season.z);
    c = mix(c, vec3(.46, .46, .47) * c.g, season.w);
  }

  vec2 uv = p.xz + p.y * vec2(.36, .81);
  float speckle = field(uv * 83.);
  float grain = multi(uv * 8.);

  // Keep snow attached to the leaf. A grazing viewing angle should not
  // change the amount of snow by selecting a different texture mip.
  if (k == 4. && snow > 0.) {
    vec2 st = uv / 256.;
    grain = textureLod(detail, st * 8., 0.).r * .57
      + textureLod(detail, st * 16., 0.).r * .27
      + textureLod(detail, st * 32., 0.).r * .16;
    speckle = textureLod(detail, st * 83., 1.).r;
  }

  // Procedural rock strata, cracks, waterline wetness, and interactive moss
  if (k == 2.) {
    // Sediment, veins and water staining in a common world-space frame.
    vec2 a = vec2(p.x * .97 + p.z * .61, p.y * 1.07 + p.z * .45 - .19 * p.x);
    float h = multi(a * 3.26 + shape * .41);
    float bedding = p.y - .19 * p.x + .11 * p.z + .155 * h;
    vec2 beds = vec2(p.x - .46 * p.z, bedding * 2.96);
    float strata = multi(beds * 3.7 + grain * .73);
    float ridge = abs(multi(a * 3.21 + strata * 1.3) - .53);
    float detailRock = .46 * multi(a * 39. + 2.8 * h)
      + .54 * multi(vec2(p.x - .34 * p.z, p.y * .48 + p.z) * 47.);
    float flakes = field(p.xy * 97. + p.z * 49.);
    float mineral = smoothstep(.52, .761, detailRock * .64 + grain * .36);
    float seams = (1. - smoothstep(.0, .04, ridge)) * smoothstep(.36, .65, strata);
    float layer = abs(sin(bedding * 16.34 + grain * 2.4));
    float crack = (1. - smoothstep(.02, .19, layer)) * smoothstep(.34, .56, h);
    float wet = 1. - smoothstep(.009, .24, p.y + .085 * (grain - .58));
    // Vertical limestone mineral rain-streaks characteristic of Ha Long Bay karst
    float karstStreak = multi(vec2(p.x * 3.8 + p.z * 2.9, p.y * .55));

    c = mix(c, c * vec3(1.04, .99, .92), smoothstep(.52, .68, h + .27 * (strata - .41)));
    c *= .56 + .52 * strata + .16 * karstStreak + .154 * grain + .27 * speckle + .22 * mineral - .26 * crack - .31 * seams;
    c = mix(c, vec3(.84, .827, .774), smoothstep(.72, .797, .52 * grain + .48 * strata) * .58);

    float mossField = .39 * shape + .29 * grain + .16 * detailRock + .14 * strata + .17 * N.y + .06 * seams;
    float covered = smoothstep(.626, .805, mossField);
    for (int j = 0; j < 12; j++) {
      if (moss[j].w < 0.) continue;
      float age = time - moss[j].w;
      float rad = smoothstep(.0, 4.8, age) * (.05 + .36 * grain + .53 * strata + .073 * flakes);
      covered = max(
        covered,
        smoothstep(.19, .617, mossField + .087 * flakes) *
          (1. - smoothstep(rad * .33, rad + .037, length(p - moss[j].xyz)))
      );
    }

    vec3 lichen = mix(vec3(.151, .218, .087), vec3(.552, .606, .234), smoothstep(.29, .71, detailRock));
    c = mix(c, lichen * (1.18 - .64 * seams), covered * .83);
    c *= .88 + .284 * flakes - .41 * wet;
    if (vData.y > .6) c = mix(c, c * vec3(.843, .973, 1.04), .72);
    N = normalize(
      N + vec3(detailRock - .5, grain - .5, strata - .5) * .65
        + vec3(.22, -.23, .09) * (speckle - .5)
        + seams * vec3(.19, -.21, .13)
    );
  }

  // Island ground & sandy cove near the front shore
  if (k == 1.) {
    c *= .48 + grain * .67 + .3 * speckle;
    if (p.y < .17 && p.z > 1.68 && p.x > -2.2 && p.x < .46) {
      c = mix(c, vec3(.93, .845, .729) * (.739 + .28 * speckle + .16 * grain), 1. - smoothstep(.077, .174, p.y));
    }
  }

  // Bark grain
  if (k == 3.) c *= .67 + .59 * field(vec2(p.x * 39. + p.z * 21., p.y * 6.) + grain) + speckle * .13;

  float ndl = dot(N, sun);
  float sunlit = shadowAt(p + N * (veg ? .002 : .006), veg ? .00046 : .00056);
  float up = clamp(N.y * .5 + .5, 0., 1.);
  float rainWet = weather.x * (1. - snow);

  // Dampen albedo slightly when surfaces are rain-soaked
  c *= 1. - rainWet * (veg ? .1 : .2);

  if (snow > .0) {
    float amount = smoothstep(.31, .62, N.y + (grain - .44) * 1.88 + speckle * .28);
    c = mix(c, vec3(.93, .97, 1.) * (.92 + .14 * grain), snow * amount);
  }

  float direct = max(0., ndl);
  float sky = up;
  if (veg) {
    sky = .76 + .21 * N.y;
    direct = .21 + .53 * abs(ndl) + .145 * up;
  }

  float nAmt = night.x;
  float bolt = night.y;

  vec3 tint = mix(vec3(1.14, 1.022, .85), vec3(1.24, .93, .71), season.z);
  tint = mix(tint, vec3(.9, .99, 1.15), snow);
  tint = mix(tint, vec3(.72, .81, .92), weather.x * .62);
  // Moonlit nocturnal tint (preserves winter snow clarity & subtle autumn warmth)
  vec3 moonTint = mix(vec3(.38, .54, .82), vec3(.58, .66, .88), snow * .6 + season.z * .25);
  tint = mix(tint, moonTint, nAmt);

  float low = smoothstep(-.03, .54, p.y);
  float air = clamp(p.y * .16, 0., 1.);
  vec3 ambient = vec3(.237, .266, .303) + vec3(.237, .246, .287) * sky;
  ambient = mix(ambient, ambient * vec3(.84, .92, 1.05), weather.x * .5);
  vec3 nightAmb = mix(vec3(.048, .082, .145), vec3(.11, .16, .24), snow * .65) * (.65 + .55 * sky);
  ambient = mix(ambient, nightAmb, nAmt);
  ambient *= .8 + .2 * low;
  if (veg) ambient *= .74 + .37 * air;

  float back = pow(max(dot(-V, sun), 0.), 3.);
  float sunDim = (1. - weather.x * .54) * (1. - nAmt * .48);
  vec3 light = ambient + sunlit * sunDim * direct * tint * (veg ? .995 : .835);
  light += bolt * vec3(.62, .76, 1.02) * (.45 + .55 * up);
  vec3 color = c * light;

  vec3 H = normalize(sun + V);
  float spec = pow(abs(dot(N, H)), veg ? 22. : mix(32., 64., rainWet));
  if (veg) {
    vec3 vegSpecTint = mix(vec3(1., 1., .74), vec3(.58, .76, 1.), nAmt);
    color += sunlit * sunDim * (.042 + .3 * spec + .11 * back) * vegSpecTint * (.2 + .8 * vData.y);
    color += rainWet * .12 * pow(max(0., dot(N, normalize(vec3(0., 1., 0.) + V))), 12.) * vec3(.75, .85, .95) * (1. - nAmt * .35 + bolt * 1.4);
    if (k == 6.) color += c * .086 * (1. - nAmt * .65);
  } else {
    color += sunlit * sunDim * spec * (k == 0. ? .31 : .12) + rainWet * spec * .26 * vec3(.78, .88, 1.) * (1. - nAmt * .3 + bolt * 1.4);
  }

  // Warm ambient bounce from the fishing boat bow lantern & the hanging pavilion lantern
  if (boatPose.w > .01) {
    vec3 lanternPos = vec3(boatPose.x + sin(boatPose.z) * .68, .58, boatPose.y + cos(boatPose.z) * .68);
    float lDist = length(p - lanternPos);
    float lGlow = boatPose.w / (1. + lDist * lDist * 3.4);
    color += c * vec3(1.55, .82, .32) * lGlow;
  }
  if (pavilionLight.w > .01) {
    vec3 toLantern = pavilionLight.xyz - p;
    float pDist = length(toLantern);
    float pNdl = max(.22, dot(N, toLantern / max(.01, pDist)));
    float pGlow = pavilionLight.w / (1. + pDist * pDist * 2.1);
    color += c * vec3(1.52, .94, .44) * pNdl * pGlow;
  }

  if (k == 8.) color = color * .68 + vec3(.057, .084, .041);
  if (k == 6.) color = color * vec3(1.1, .93, 1.) + vec3(.08, .04, .04);
  if (k == 0.) color += sunlit * .12 * pow(1. - abs(side), 2.);
  if (k == 3.) color *= .92 + .35 * grain;

  color += vec3(.025, .037, .057) * (.6 + air);
  color += sunlit * vec3(.057, .036, .013) * (.57 + air);
  if (k == 4. || k == 5.) color *= vec3(1.039, 1., .897);

  color = mix(color, vec3(.56, .747, .86), .065 * air + .024);

  // Soft shoulder highlight compression
  vec3 hot = max(vec3(0.), color - .74);
  color = min(color, vec3(.74)) + hot / (1. + 2.4 * hot);

  // Use spare alpha in the resolved main view for leaf sample coverage.
  gl_FragColor = vec4(color, k == 4. && mirror < .5 ? 0. : 1.);
}
`;
