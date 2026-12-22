import * as THREE from 'three';
import { TAU, vec3, polar, lerp, hexToRgb, scaleRgb, mixRgb } from '../core/math.js';
import { MeshBuilder, SurfaceKind } from '../core/MeshBuilder.js';
import { commonShaderChunk } from '../shaders/common.glsl.js';

/**
 * Custom surface material IDs encoded into `traits.x` for the fishing boat:
 *  3  = weathered wooden hull planks, mast, oar, battens (matte timber + wet waterline)
 *  7  = flexible bamboo fishing rod (live GPU bend & sway)
 *  9  = warm glowing rice-paper bow lantern
 *  10 = coarse-woven Ha Long bat-wing hemp sail cloth (GPU wind billow + cloth weave + sunlit translucency)
 *  11 = woven palm-leaf Vietnamese conical hat (nón lá with radial/concentric weave, zero plastic sheen)
 *  12 = layered palm-thatch rain cape & rustic cotton robe (matte cloth folds)
 *  13 = warm matte skin & silver-white beard
 *  14 = hemp rigging ropes & cords
 */

const boatVertexShader = /* glsl */ `
uniform float time;
uniform vec4 season;
uniform vec4 weather;
uniform float rodBend;
uniform float rodSway;
uniform float sailGust;
attribute vec3 pigment;
attribute vec3 traits;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vTraits;

void main() {
  vec3 p = position;
  vec3 n = normal;
  float kind = floor(traits.x + .5);

  // Flexible bamboo fishing rod (traits.y = 0 at grip, 1 at tip)
  if (kind == 7.) {
    float t = traits.y;
    float curve = t * t;
    p.y -= rodBend * curve * .58;
    p.x += rodSway * curve * .16;
    p.z += rodBend * curve * .08;
  }

  // Bat-wing junk sail & battens billowing gracefully with wind + interactive gust
  if (kind == 10.) {
    float sailU = traits.y; // 0 at mast luff, 1 at trailing bat-wing leech
    float gust = weather.y + sailGust;
    float belly = (.045 + gust * .14) * sin(sailU * 3.14159);
    float ripple = sin(time * (2.3 + gust * 2.9) + p.y * 4.8 + p.z * 3.6) * (.01 + gust * .026) * sailU;
    // Push along the sail's outward belly normal (angled out toward +X/+Z so it swells naturally)
    p.x += (belly + ripple) * .86;
    p.z += (belly + ripple) * .51;
  }

  vec4 worldPos = modelMatrix * vec4(p, 1.);
  vWorld = worldPos.xyz;
  vLocal = p;
  vNormal = normalize(mat3(modelMatrix) * n);
  vColor = pigment;
  vTraits = traits;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const boatFragmentShader = /* glsl */ `
uniform float lanternGlow;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vTraits;

void main() {
  vec3 p = vWorld;
  vec3 lp = vLocal;
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - p);
  // Flip normal for double-sided cloth/hat backfaces so lighting is always natural on both sides
  if (!gl_FrontFacing) N = -N;

  vec3 c = vColor;
  float kind = floor(vTraits.x + .5);

  // Warm glowing paper bow lantern (kind == 9)
  if (kind == 9.) {
    vec3 warmCore = mix(vec3(.88, .77, .6), vec3(1.52, .93, .4), clamp(lanternGlow, 0., 1.));
    float rim = pow(1. - abs(dot(N, V)), 1.6);
    vec3 col = warmCore * (.78 + .64 * lanternGlow) + vec3(.24, .1, .02) * rim * lanternGlow;
    gl_FragColor = vec4(col, 1.);
    return;
  }

  vec2 uv = lp.xz + lp.y * vec2(.45, .75);
  float grain = multi(uv * 13.);
  float speckle = field(uv * 82.);
  float snow = season.w;
  float rainWet = weather.x * (1. - snow);

  float specAmt = 0.0; // Default ZERO plastic specular on cloth, straw, hat, skin!
  float translucency = 0.0;

  if (kind == 3.) {
    // Weathered maritime timber planks: longitudinal wood fibers, subtle salt wear & wet waterline algae
    float plankGrain = field(vec2(lp.z * 9. + grain * 1.4, lp.x * 38. + lp.y * 26.));
    c *= .72 + .42 * plankGrain + .12 * speckle;
    float wetHull = 1. - smoothstep(.01, .16, p.y + .03 * (grain - .5));
    c = mix(c, c * vec3(.58, .66, .6), wetHull * .65);
    specAmt = .035 + wetHull * .08 + rainWet * .14;
  } else if (kind == 10.) {
    // Coarse-woven Vietnamese dyed hemp/cotton bat-wing sail: cross-hatch weave + stitched panel seams + sun-bleached patina
    float warp = sin((lp.y * 92. + lp.z * 14.) + grain * 2.5) * .5 + .5;
    float weft = sin((lp.z * 84. - lp.x * 40.) + grain * 2.1) * .5 + .5;
    float weave = .86 + .14 * (warp * .55 + weft * .45) + .08 * (speckle - .5);
    float saltFade = smoothstep(.35, .82, multi(vec2(lp.y * 3.8, lp.z * 4.2)));
    c = mix(c, c * vec3(1.12, 1.04, .92), saltFade * .38);
    c *= weave;
    // Slight darkening near lower boom from bay spray
    float sprayDark = 1. - smoothstep(.4, .95, lp.y);
    c *= 1. - sprayDark * .16;
    translucency = .42; // Warm amber glow when sunlight filters through taut sail canvas!
    specAmt = rainWet * .04;
  } else if (kind == 11.) {
    // Vietnamese nón lá: fine concentric bamboo rings + radial palm-leaf seams (completely matte natural straw)
    float rHat = length(lp.xz - vec2(0., .02));
    float aHat = atan(lp.x, lp.z - .02);
    float rings = sin(rHat * 145.) * .5 + .5;
    float ribs = sin(aHat * 28.) * .5 + .5;
    float palmWeave = .84 + .16 * rings + .08 * ribs + .07 * (speckle - .5);
    // Subtle weathered darkening near crown & outer brim
    float ageShade = 1. - .12 * smoothstep(.18, .25, rHat);
    c *= palmWeave * ageShade;
    translucency = .16;
    specAmt = 0.0;
  } else if (kind == 12.) {
    // Layered palm-leaf rain cape (áo tơi) & rustic homespun cloth: coarse vertical thatch fibers, deep fold shading
    float thatch = field(vec2(atan(lp.x, lp.z) * 26. + grain * 1.6, lp.y * 12.));
    float tier = sin(lp.y * 54. + grain * 3.5) * .5 + .5;
    c *= .76 + .28 * thatch + .1 * tier + .08 * (speckle - .5);
    specAmt = 0.0;
  } else if (kind == 13.) {
    // Soft matte skin & silver beard (zero plastic shine)
    c *= .92 + .12 * grain + .05 * speckle;
    specAmt = 0.0;
  } else {
    // Bamboo rod, hemp rigging ropes, bobber
    c *= .86 + .22 * grain + .08 * speckle;
    specAmt = (kind == 7. ? .06 : .02) + rainWet * .08;
  }

  // Rain darkens porous cloth, straw & wood naturally
  c *= 1. - rainWet * .2;

  // Autumn golden warmth & Winter snow dusting on upward-facing surfaces
  c = mix(c, c * vec3(1.07, .97, .88), season.z * .32);
  if (snow > .01 && kind != 7. && kind != 13. && kind != 14.) {
    float snowMask = smoothstep(.42, .74, N.y + (grain - .45) * 1.1);
    c = mix(c, vec3(.93, .97, 1.) * (.92 + .1 * grain), snow * snowMask * .9);
  }

  float ndl = dot(N, sun);
  float sunlit = shadowAt(p + N * .008, .0006);
  float up = clamp(N.y * .5 + .5, 0., 1.);
  float nAmt = night.x;
  float bolt = night.y;
  float sunDim = (1. - weather.x * .54) * (1. - nAmt * .52);

  vec3 tint = mix(vec3(1.13, 1.02, .86), vec3(1.23, .93, .72), season.z);
  tint = mix(tint, vec3(.9, .99, 1.15), snow);
  tint = mix(tint, vec3(.72, .81, .92), weather.x * .62);
  tint = mix(tint, vec3(.42, .58, .86), nAmt);

  // Soft wrap diffuse lighting for cloth/straw/skin so creases feel painterly rather than harsh CGI
  float wrap = (kind == 10. || kind == 11. || kind == 12. || kind == 13.) ? .24 : .05;
  float diff = max(0., (ndl + wrap) / (1. + wrap));

  vec3 ambient = vec3(.23, .28, .31) + vec3(.23, .25, .28) * up;
  vec3 nightAmb = vec3(.055, .092, .155) * (.65 + .55 * up);
  ambient = mix(ambient, nightAmb, nAmt) + bolt * vec3(.58, .72, .98) * (.45 + .55 * up);
  vec3 color = c * (ambient + sunlit * sunDim * diff * tint * .84);

  // Sunlit cloth subsurface scattering (dims softly at night, letting the bow lantern glow take center stage)
  if (translucency > .01) {
    float backSun = max(0., dot(-N, sun)) * .65 + pow(max(0., dot(-sun, V)), 2.2) * .55;
    color += c * vec3(1.22, .68, .28) * backSun * translucency * sunDim * (.55 + .45 * sunlit) * (1. - nAmt * .8);
  }

  if (specAmt > .001) {
    vec3 H = normalize(sun + V);
    float spec = pow(max(0., dot(N, H)), mix(20., 46., rainWet));
    color += sunlit * sunDim * spec * specAmt + rainWet * spec * specAmt * 1.4 * vec3(.78, .88, 1.);
  }

  // Warm bow lantern point light illuminating prow, hat brim, and sail foot
  if (lanternGlow > .02) {
    vec3 lanternPos = vec3(boatPose.x + sin(boatPose.z) * .68, .58, boatPose.y + cos(boatPose.z) * .68);
    vec3 toLight = lanternPos - p;
    float d = length(toLight);
    float ndlL = max(.22, dot(N, toLight / max(.01, d)));
    float atten = lanternGlow / (1. + d * d * 2.1);
    color += c * vec3(1.52, .82, .32) * ndlL * atten;
  }

  // Soft atmospheric perspective & highlight shoulder matching the bay islands
  color = mix(color, mix(vec3(.52, .72, .82), vec3(.05, .1, .18), nAmt), .035);
  vec3 hot = max(vec3(0.), color - .78);
  color = min(color, vec3(.78)) + hot / (1. + 2.2 * hot);

  gl_FragColor = vec4(color, 1.);
}
`;

/**
 * Build the traditional Ha Long Bay wooden sampan hull, gunwales, deck planks,
 * woven creel, resting oar, bow lantern, AND an authentic angled bat-wing junk sail
 * with bamboo battens, yard/boom spars, curved cloth belly, and hemp rigging lines!
 */
function buildHullGeometry() {
  const b = new MeshBuilder();
  const hullDark = hexToRgb(0x452d1d);
  const hullMid = hexToRgb(0x614129);
  const deckWarm = hexToRgb(0x7c593b);
  const gunwaleDark = hexToRgb(0x2e1c11);
  const oarWood = hexToRgb(0x8e6b44);
  const ropeColor = hexToRgb(0xa8926e);

  const stations = 20;
  const profilePts = 7;
  const ringVerts = [];

  // Lofted curved wooden sampan hull (local +Z = bow, -Z = stern)
  b.kind = SurfaceKind.WOOD;
  for (let i = 0; i <= stations; i++) {
    const u = i / stations;
    const s = u * 2 - 1;
    const z = s * 0.88;
    const widthProfile = Math.pow(Math.max(0.02, 1 - s * s), 0.56);
    const halfBeam = 0.295 * widthProfile;
    const bottomHalf = halfBeam * 0.58;
    const sheer = 0.095 + 0.155 * Math.pow(Math.abs(s), 2.3) + (s > 0 ? 0.045 * Math.pow(s, 2) : 0.025 * Math.pow(s, 2));
    const keelY = -0.055 + 0.118 * Math.pow(Math.abs(s), 2.55);

    const pts = [
      vec3(-halfBeam, sheer, z),
      vec3(-halfBeam * 0.86, lerp(keelY, sheer, 0.46), z),
      vec3(-bottomHalf, keelY, z),
      vec3(0, keelY - 0.012, z),
      vec3(bottomHalf, keelY, z),
      vec3(halfBeam * 0.86, lerp(keelY, sheer, 0.46), z),
      vec3(halfBeam, sheer, z),
    ];

    const ring = [];
    for (let j = 0; j < profilePts; j++) {
      const p = pts[j];
      const nx = j < 3 ? -0.78 : j > 3 ? 0.78 : 0;
      const ny = j === 0 || j === 6 ? 0.35 : j >= 2 && j <= 4 ? -0.92 : -0.35;
      const n = vec3(nx, ny, s * 0.22).normalize();
      const rgb = j === 0 || j === 6 ? gunwaleDark : j === 1 || j === 5 ? hullDark : hullMid;
      ring.push(b.vert(p, n, rgb));
    }
    ringVerts.push(ring);

    if (i > 0) {
      const prev = ringVerts[i - 1];
      for (let j = 0; j < profilePts - 1; j++) {
        b.quad(prev[j], prev[j + 1], ring[j + 1], ring[j]);
      }
    }
  }

  // Gunwale rails & interior ribs
  const portRail = [];
  const starRail = [];
  for (let i = 0; i <= stations; i++) {
    const s = (i / stations) * 2 - 1;
    const z = s * 0.88;
    const w = 0.295 * Math.pow(Math.max(0.02, 1 - s * s), 0.56);
    const sheer = 0.095 + 0.155 * Math.pow(Math.abs(s), 2.3) + (s > 0 ? 0.045 * Math.pow(s, 2) : 0.025 * Math.pow(s, 2));
    portRail.push(vec3(-w, sheer + 0.013, z));
    starRail.push(vec3(w, sheer + 0.013, z));
  }
  b.tube(portRail, 0.022, gunwaleDark, 6, 0.03, true);
  b.tube(starRail, 0.022, gunwaleDark, 6, 0.03, true);

  // Slatted interior wooden floorboards (sạp thuyền)
  for (let p = -2; p <= 2; p++) {
    b.box(vec3(p * 0.056, 0.016, 0), 0.049, 0.016, 1.2, scaleRgb(deckWarm, 0.92 + (p % 2) * 0.07));
  }

  // Cross benches (center seat, bow thwart, stern thwart)
  b.box(vec3(0, 0.095, -0.14), 0.54, 0.026, 0.2, deckWarm);
  b.box(vec3(0, 0.115, 0.44), 0.36, 0.024, 0.13, hullMid);
  b.box(vec3(0, 0.11, -0.56), 0.33, 0.024, 0.13, hullMid);

  // Resting wooden oar along port gunwale
  b.line(vec3(-0.23, 0.148, -0.58), vec3(-0.16, 0.138, 0.42), 0.013, oarWood, 6, 0.01);
  b.box(vec3(-0.24, 0.148, -0.7), 0.078, 0.011, 0.28, scaleRgb(oarWood, 0.9), 0.08);

  // Woven bamboo fish creel (giỏ đựng cá đan nan) + tiny clay tea jug beside the fisherman
  b.kind = 11;
  const creelPos = vec3(0.175, 0.092, 0.15);
  b.ball(creelPos, vec3(0.082, 0.07, 0.082), hexToRgb(0xa48554), 10, 6);
  b.tube([creelPos.clone().add(vec3(0, 0.058, 0)), creelPos.clone().add(vec3(0, 0.092, 0))], [0.052, 0.044], hexToRgb(0x6d502a), 10, 0, true);
  b.kind = SurfaceKind.WOOD;
  b.ball(vec3(-0.165, 0.072, 0.06), vec3(0.042, 0.052, 0.042), hexToRgb(0x6c4c39), 8, 6);

  // Curved bow lantern pole & warm rice-paper lantern at prow
  const polePts = [
    vec3(0.04, 0.18, 0.6),
    vec3(0.04, 0.44, 0.66),
    vec3(0.02, 0.65, 0.73),
    vec3(0, 0.72, 0.77),
    vec3(0, 0.68, 0.77),
  ];
  b.tube(polePts, [0.015, 0.012, 0.01, 0.0085, 0.007], gunwaleDark, 6);

  const lanternCenter = vec3(0, 0.56, 0.77);
  b.tube([vec3(0, 0.64, 0.77), vec3(0, 0.66, 0.77)], [0.048, 0.024], gunwaleDark, 8, 0, true);
  b.tube([vec3(0, 0.47, 0.77), vec3(0, 0.49, 0.77)], [0.032, 0.046], gunwaleDark, 8, 0, true);
  b.kind = 9;
  b.ball(lanternCenter, vec3(0.056, 0.08, 0.056), hexToRgb(0xffd27a), 12, 8);

  // =========================================================================
  // AUTHENTIC HA LONG BAY BAT-WING JUNK SAIL (Buồm cánh dơi nâu gụ căng gió)
  // Angled slightly across the wind (sheetYaw ~ -0.52 rad) so its iconic fan
  // silhouette, scalloped ribs, and curved belly read clearly from the Hero view!
  // =========================================================================
  b.kind = SurfaceKind.WOOD;
  const mastBase = vec3(-0.07, 0.03, -0.34);
  const mastTop = vec3(-0.11, 1.72, -0.4);
  b.line(mastBase, mastTop, 0.024, gunwaleDark, 8, 0.011);
  // Mast cleat & collar at deck
  b.tube([vec3(-0.07, 0.03, -0.34), vec3(-0.076, 0.16, -0.348)], [0.048, 0.034], hullDark, 8, 0, true);

  // Sail coordinate helper: sheeted out at angle `sheetYaw` from local -Z so camera sees full sail broadside!
  const sheetYaw = -0.52;
  const cs = Math.cos(sheetYaw);
  const ss = Math.sin(sheetYaw);
  const sailPivot = vec3(-0.09, 0.38, -0.37);

  // Map sail parametric (u: 0=luff near mast -> 1=trailing leech, v: 0=boom -> 1=peaked bat-wing head)
  function sampleSailPoint(u, v) {
    // Classic asymmetric Ha Long junk sail: wide chord fanning upward, curved peaked head, tucked foot
    const chord = lerp(0.76, 1.06, Math.pow(v, 0.68)) * (1 - 0.18 * Math.pow(Math.max(0, v - 0.72) / 0.28, 1.7));
    const luffFwd = lerp(0.18, 0.06, v) - 0.04 * Math.sin(v * Math.PI);
    const along = lerp(luffFwd, luffFwd - chord, u);

    // Scalloped bat-wing leech curves inward gracefully between the 6 bamboo battens
    const scallop = u > 0.8 ? -Math.pow(Math.abs(Math.sin(v * Math.PI * 5)), 0.75) * 0.055 * ((u - 0.8) / 0.2) : 0;

    // Height fans upward sharply toward the trailing peak (authentic Vietnamese junk gaff angle)
    const rise = v * 1.18 + u * (0.28 * Math.pow(v, 1.15) - 0.04 * (1 - v));

    // Natural wind-filled curved cloth belly (deepest around u=0.45, v=0.52, plus subtle inter-batten puff)
    const battenPuff = 0.012 * Math.sin(v * Math.PI * 5) * Math.sin(u * Math.PI);
    const belly = (0.145 * Math.sin(u * Math.PI) * (0.55 + 0.45 * Math.sin(v * Math.PI)) + battenPuff);

    const localAlong = along - scallop;
    const lx = sailPivot.x + belly * cs - localAlong * ss;
    const lz = sailPivot.z + belly * ss + localAlong * cs;
    const ly = sailPivot.y + rise;
    return vec3(lx, ly, lz);
  }

  // Natural dyed Vietnamese sail canvas palette (muted russet-ochre / weathered chestnut, NOT plastic orange!)
  const sailBaseA = hexToRgb(0x8a4228);
  const sailBaseB = hexToRgb(0x733520);
  const sailPatch = hexToRgb(0x9b5734);
  const battenWood = hexToRgb(0x3a2415);

  const sailCols = 10;
  const sailRows = 15; // 5 batten bays x 3 sub-rows for smooth scalloped cloth curves!
  const sailGrid = [];

  b.kind = 10;
  for (let r = 0; r <= sailRows; r++) {
    const v = r / sailRows;
    const row = [];
    for (let c = 0; c <= sailCols; c++) {
      const u = c / sailCols;
      const pt = sampleSailPoint(u, v);
      // Compute true smooth surface normal by finite difference so cloth shading follows the real wind belly!
      const du = sampleSailPoint(Math.min(1, u + 0.02), v).sub(sampleSailPoint(Math.max(0, u - 0.02), v));
      const dv = sampleSailPoint(u, Math.min(1, v + 0.02)).sub(sampleSailPoint(u, Math.max(0, v - 0.02)));
      const norm = dv.clone().cross(du).normalize();

      // Stitched horizontal cloth panels with subtle sun-bleached wear & stitched darkening along battens
      const bayIdx = Math.floor(r / 3);
      const nearBatten = r % 3 === 0 ? 0.88 : 1.0;
      const baseCol = bayIdx % 2 === 0 ? sailBaseA : sailBaseB;
      const weathered = mixRgb(baseCol, sailPatch, Math.max(0, Math.sin(u * 3.1 + bayIdx * 1.4)) * 0.32);
      const rgb = scaleRgb(weathered, nearBatten * (0.93 + 0.1 * Math.sin(u * Math.PI)));
      row.push(b.vert(pt, norm, rgb, u));
    }
    if (r > 0) {
      const prev = sailGrid[r - 1];
      for (let c = 0; c < sailCols; c++) {
        b.quad(prev[c], prev[c + 1], row[c + 1], row[c]);
      }
    }
    sailGrid.push(row);

    // Tapered curved bamboo battens (nan buồm) + stronger top yard & bottom boom
    if (r % 3 === 0) {
      const isYardOrBoom = r === 0 || r === sailRows;
      const battenPts = [];
      for (let c = 0; c <= sailCols; c++) {
        const u = c / sailCols;
        battenPts.push(sampleSailPoint(u, v));
      }
      b.kind = 10;
      b.tube(battenPts, isYardOrBoom ? 0.012 : 0.0075, battenWood, 5, 0.01, true);
    }
  }

  // Hemp rigging lines: halyard (dây kéo buồm), forestay/backstay, and multi-leg junk sheet lines (dây lèo)
  b.kind = 14;
  const topPeakMid = sampleSailPoint(0.42, 1.0);
  const topLeech = sampleSailPoint(0.95, 1.0);
  const midLeech = sampleSailPoint(0.96, 0.6);
  const lowLeech = sampleSailPoint(0.96, 0.2);
  const boomEnd = sampleSailPoint(0.95, 0.0);
  const sheetAnchor = vec3(0.21, 0.16, -0.56);

  // Halyard from masthead to upper yard & backstay down to stern
  b.line(mastTop, topPeakMid, 0.0045, ropeColor, 4);
  b.line(mastTop, vec3(0.0, 0.18, -0.82), 0.0042, ropeColor, 4);
  b.line(mastTop, vec3(0.0, 0.22, 0.62), 0.004, ropeColor, 4);
  // Classic multi-part junk sail euphroe / sheet bridle lines from leech battens to stern cleat
  b.line(topLeech, sheetAnchor, 0.0036, ropeColor, 4);
  b.line(midLeech, sheetAnchor, 0.0036, ropeColor, 4);
  b.line(lowLeech, sheetAnchor, 0.0036, ropeColor, 4);
  b.line(boomEnd, vec3(-0.18, 0.16, -0.62), 0.0042, ropeColor, 4);

  return b.mesh(null).geometry;
}

/**
 * Build the seated Vietnamese old fisherman (ngư ông đội nón lá đan nan, áo tơi lá cọ xếp tầng,
 * áo vải nâu sồng, râu bạc mảnh, dáng ngồi khom thư thái cầm cần trúc) — zero plastic toy look!
 */
function buildAnglerGeometry() {
  const b = new MeshBuilder();
  const robeBrown = hexToRgb(0x473a2f); // rustic Vietnamese nâu sồng homespun cotton
  const robeShadow = hexToRgb(0x322921);
  const pantsDark = hexToRgb(0x282b30);
  const capeStrawA = hexToRgb(0x887552); // natural weathered dried palm leaf (lá tơi)
  const capeStrawB = hexToRgb(0x746243);
  const hatPalm = hexToRgb(0xc6b48c); // natural sun-dried pale palm leaf (NOT plastic yellow!)
  const hatRimBamboo = hexToRgb(0x7c6744);
  const skinMatte = hexToRgb(0xcba688);
  const beardSilver = hexToRgb(0xe8e5dd);
  const strapColor = hexToRgb(0x52362a);

  // 1. Folded seated legs & rolled trouser cuffs resting naturally on the deck planks
  b.kind = 12;
  b.tube(
    [vec3(-0.075, 0.045, -0.02), vec3(-0.115, 0.068, 0.13), vec3(-0.085, -0.04, 0.23)],
    [0.054, 0.048, 0.036],
    pantsDark,
    8,
    0.04
  );
  b.tube(
    [vec3(0.075, 0.045, -0.02), vec3(0.115, 0.068, 0.13), vec3(0.085, -0.04, 0.23)],
    [0.054, 0.048, 0.036],
    pantsDark,
    8,
    0.04
  );
  // Bare/sandaled feet peeking gently below cuffs
  b.kind = 13;
  b.ball(vec3(-0.082, -0.052, 0.255), vec3(0.026, 0.018, 0.042), scaleRgb(skinMatte, 0.88), 6, 4);
  b.ball(vec3(0.082, -0.052, 0.255), vec3(0.026, 0.018, 0.042), scaleRgb(skinMatte, 0.88), 6, 4);

  // 2. Gently hunched torso in loose homespun brown robe with draped hem over the bench
  b.kind = 12;
  const spinePts = [
    vec3(0, 0.05, -0.035),
    vec3(0, 0.16, -0.025),
    vec3(0, 0.275, -0.005),
    vec3(0, 0.365, 0.028),
  ];
  b.tube(spinePts, [0.155, 0.145, 0.132, 0.088], robeBrown, 12, 0.06, true);
  // Draped front robe lap fold & waist sash
  b.box(vec3(0, 0.065, 0.08), 0.19, 0.045, 0.14, robeShadow, 0.0);
  b.tube(
    [vec3(-0.13, 0.15, 0.05), vec3(0, 0.145, 0.115), vec3(0.13, 0.15, 0.05)],
    0.018,
    robeShadow,
    6
  );

  // 3. Authentic 3-tiered draped palm-leaf rain cape (áo tơi lá cọ xếp lớp rủ mềm)
  const tiers = [
    { yTop: 0.375, yBot: 0.255, rTop: 0.092, rBot: 0.185, zShift: 0.01, col: capeStrawA },
    { yTop: 0.285, yBot: 0.165, rTop: 0.148, rBot: 0.205, zShift: -0.015, col: capeStrawB },
    { yTop: 0.195, yBot: 0.088, rTop: 0.172, rBot: 0.215, zShift: -0.032, col: scaleRgb(capeStrawA, 0.92) },
  ];
  const capeSegs = 18;
  for (const tier of tiers) {
    const topRing = [];
    const botRing = [];
    for (let s = 0; s <= capeSegs; s++) {
      const a = (s / capeSegs) * TAU;
      // Leave a natural narrow parting in front (+Z) so the dark robe & beard show cleanly
      const frontOpen = Math.max(0, Math.cos(a)) * 0.025;
      const drapeFold = 1 + 0.075 * Math.sin(a * 7 + tier.yTop * 12) + 0.035 * Math.cos(a * 11);
      const tPt = vec3(Math.sin(a) * tier.rTop * drapeFold, tier.yTop, tier.zShift + Math.cos(a) * tier.rTop * 0.85);
      const bPt = vec3(
        Math.sin(a) * tier.rBot * drapeFold,
        tier.yBot + Math.sin(a * 9) * 0.012,
        tier.zShift - 0.015 + Math.cos(a) * (tier.rBot * 0.84 - frontOpen)
      );
      const n = vec3(Math.sin(a), 0.32, Math.cos(a)).normalize();
      const shade = 0.88 + 0.16 * Math.sin(a * 7 + tier.yTop * 12);
      topRing.push(b.vert(tPt, n, scaleRgb(tier.col, shade * 1.04)));
      botRing.push(b.vert(bPt, n, scaleRgb(tier.col, shade * 0.88)));
      if (s > 0) {
        b.quad(topRing[s - 1], botRing[s - 1], botRing[s], topRing[s]);
      }
    }
  }

  // 4. Head tilted gently downward gazing at the floating bobber + multi-strand wispy silver beard
  b.kind = 13;
  b.ball(vec3(0, 0.432, 0.048), vec3(0.064, 0.073, 0.068), skinMatte, 12, 8);
  // Subtle nose bridge & cheek contour so head never looks like a plain marble
  b.ball(vec3(0, 0.425, 0.112), vec3(0.012, 0.016, 0.014), scaleRgb(skinMatte, 0.96), 6, 4);
  // Flowing wispy silver beard (3 overlapping tapered locks instead of one stiff cylinder)
  b.tube([vec3(0, 0.39, 0.104), vec3(0, 0.33, 0.125), vec3(0, 0.258, 0.118)], [0.025, 0.019, 0.005], beardSilver, 6, 0.04, true);
  b.tube([vec3(-0.022, 0.394, 0.098), vec3(-0.026, 0.34, 0.116), vec3(-0.018, 0.285, 0.114)], [0.016, 0.012, 0.004], scaleRgb(beardSilver, 0.94), 5, 0.03, true);
  b.tube([vec3(0.022, 0.394, 0.098), vec3(0.026, 0.34, 0.116), vec3(0.018, 0.285, 0.114)], [0.016, 0.012, 0.004], scaleRgb(beardSilver, 0.94), 5, 0.03, true);

  // 5. Authentic Vietnamese Nón Lá (multi-ring woven cone, subtle bell flare, bamboo cạp rims, silk chin strap)
  b.kind = 11;
  const hatBase = vec3(0, 0.468, 0.045);
  const hatApex = vec3(0, 0.655, 0.018);
  const hatRings = 5;
  const hatSegs = 28;
  const ringGrid = [];

  for (let r = 0; r <= hatRings; r++) {
    const f = r / hatRings; // 0 = apex, 1 = outer brim
    const rad = f * 0.265;
    // Authentic nón lá has an almost straight clean conical slope with tiny gentle flare at outer rim
    const y = lerp(hatApex.y, hatBase.y, Math.pow(f, 0.96));
    const zCenter = lerp(hatApex.z, hatBase.z, f);
    const ring = [];
    for (let s = 0; s <= hatSegs; s++) {
      const a = (s / hatSegs) * TAU;
      const tiltDip = -0.024 * Math.cos(a) * f; // tilted forward shading his eyes
      const pt = vec3(Math.sin(a) * rad, y + tiltDip, zCenter + Math.cos(a) * rad);
      const norm = vec3(Math.sin(a) * 0.56, 0.82, Math.cos(a) * 0.56).normalize();
      const shade = (0.94 + 0.06 * Math.sin(a * 14)) * (1.03 - 0.08 * f);
      ring.push(b.vert(pt, norm, scaleRgb(hatPalm, shade)));
    }
    if (r > 0) {
      const prev = ringGrid[r - 1];
      for (let s = 0; s < hatSegs; s++) {
        b.quad(prev[s], prev[s + 1], ring[s + 1], ring[s]);
      }
    }
    ringGrid.push(ring);
  }

  // Outer woven bamboo hoop rim & crown cap ring
  const brimPts = [];
  for (let s = 0; s <= hatSegs; s++) {
    const a = (s / hatSegs) * TAU;
    brimPts.push(vec3(Math.sin(a) * 0.265, hatBase.y - 0.024 * Math.cos(a), hatBase.z + Math.cos(a) * 0.265));
  }
  b.tube(brimPts, 0.008, hatRimBamboo, 5);
  // Subtle dark chin strap (quai nón) looping beneath chin
  b.kind = 14;
  b.tube(
    [vec3(-0.08, 0.47, 0.05), vec3(-0.055, 0.41, 0.065), vec3(0, 0.375, 0.075), vec3(0.055, 0.41, 0.065), vec3(0.08, 0.47, 0.05)],
    0.004,
    strapColor,
    4
  );

  // 6. Relaxed sleeves & hands reaching naturally to hold the bamboo rod
  b.kind = 12;
  b.tube(
    [vec3(0.125, 0.33, 0.02), vec3(0.145, 0.23, 0.135), vec3(0.078, 0.205, 0.255)],
    [0.044, 0.038, 0.029],
    robeBrown,
    8,
    0.04
  );
  b.tube(
    [vec3(-0.125, 0.33, 0.02), vec3(-0.095, 0.23, 0.145), vec3(0.038, 0.198, 0.238)],
    [0.044, 0.038, 0.029],
    robeBrown,
    8,
    0.04
  );
  b.kind = 13;
  b.ball(vec3(0.078, 0.205, 0.266), vec3(0.022, 0.021, 0.024), skinMatte, 6, 4);
  b.ball(vec3(0.038, 0.198, 0.246), vec3(0.021, 0.02, 0.023), skinMatte, 6, 4);

  return b.mesh(null).geometry;
}

/** Build the tapered arched bamboo fishing rod with subtle bamboo nodes (traits.x = 7 for live GPU bend). */
function buildRodGeometry() {
  const b = new MeshBuilder();
  b.kind = 7;
  const bamboo = hexToRgb(0x9a844a);
  const nodeDark = hexToRgb(0x69572f);

  const curvePts = [
    vec3(0.04, 0.19, 0.22),
    vec3(0.14, 0.34, 0.56),
    vec3(0.28, 0.54, 1.02),
    vec3(0.42, 0.66, 1.48),
    vec3(0.54, 0.64, 1.88),
  ];
  const samples = new THREE.CatmullRomCurve3(curvePts).getPoints(24);
  const radii = samples.map((_, idx) => lerp(0.013, 0.0032, idx / 24));
  b.tube(samples, radii, bamboo, 6, 0.02, true);

  // Subtle bamboo joint rings along the lower half of the rod
  for (const idx of [4, 9, 14]) {
    const pA = samples[idx];
    const pB = samples[idx + 1];
    b.tube([pA, pA.clone().lerp(pB, 0.25)], [radii[idx] * 1.25, radii[idx] * 1.25], nodeDark, 6);
  }

  return {
    geometry: b.mesh(null).geometry,
    tipLocal: curvePts[curvePts.length - 1].clone(),
  };
}

/** Build the traditional painted wooden fishing bobber (phao câu). */
function buildBobberGeometry() {
  const b = new MeshBuilder();
  b.kind = SurfaceKind.WOOD;
  b.ball(vec3(0, 0.014, 0), vec3(0.022, 0.03, 0.022), hexToRgb(0xc83e2b), 10, 6);
  b.ball(vec3(0, -0.008, 0), vec3(0.02, 0.024, 0.02), hexToRgb(0xeee7d8), 10, 6);
  b.line(vec3(0, 0.035, 0), vec3(0, 0.075, 0), 0.0035, hexToRgb(0xe8dec6), 4, 0.002);
  return b.mesh(null).geometry;
}

/**
 * Create the wooden Ha Long junk fishing boat + seated old fisherman + dynamic rod, line, and bobber.
 */
export function createFishingBoat(sharedUniforms) {
  const group = new THREE.Group();
  const boatPivot = new THREE.Group();
  const anglerPivot = new THREE.Group();
  anglerPivot.position.set(0, 0.11, -0.14);

  const localUniforms = {
    ...sharedUniforms,
    rodBend: { value: 0.12 },
    rodSway: { value: 0 },
    sailGust: { value: 0 },
    lanternGlow: { value: 0.1 },
  };

  const boatMaterial = new THREE.ShaderMaterial({
    uniforms: localUniforms,
    vertexShader: boatVertexShader,
    fragmentShader: commonShaderChunk + boatFragmentShader,
    side: THREE.DoubleSide,
  });

  const hullMesh = new THREE.Mesh(buildHullGeometry(), boatMaterial);
  const anglerMesh = new THREE.Mesh(buildAnglerGeometry(), boatMaterial);
  const { geometry: rodGeo, tipLocal } = buildRodGeometry();
  const rodMesh = new THREE.Mesh(rodGeo, boatMaterial);
  const bobberMesh = new THREE.Mesh(buildBobberGeometry(), boatMaterial);

  anglerPivot.add(anglerMesh, rodMesh);
  boatPivot.add(hullMesh, anglerPivot);
  group.add(boatPivot, bobberMesh);

  // Dynamic 10-point fishing line from live bent rod tip down to bobber
  const lineSegments = 10;
  const linePositions = new Float32Array((lineSegments + 1) * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xe7eef2,
    transparent: true,
    opacity: 0.56,
  });
  const fishingLine = new THREE.Line(lineGeo, lineMat);
  fishingLine.frustumCulled = false;
  group.add(fishingLine);

  group.traverse((obj) => {
    obj.layers.set(2);
    obj.frustumCulled = false;
  });

  // Invisible interactive hitboxes around hull/sail and bobber for pointer hover & click
  const boatHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 1.95, 2.3),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  boatHitMesh.position.set(0.05, 0.78, -0.08);
  boatPivot.add(boatHitMesh);

  const bobberHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 8, 6),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bobberMesh.add(bobberHitMesh);

  const hitTargets = [boatHitMesh, bobberHitMesh];
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  // Serene anchorage on front-left open water; slight 0.84 rad yaw showcases both curved hull & bat-wing sail
  const baseX = -6.25;
  const baseZ = 3.55;
  const baseYaw = 0.84;

  let biteTimer = 0;
  let biteStrength = 0;
  let nextAutoBite = 5.5;
  let lastBiteRipple = -10;
  let rockEnergy = 0;
  let rockPhase = 0;
  let pullImpulse = 0;
  let lanternPulse = 0;
  let sailGustEnergy = 0;
  const tipWorld = vec3();
  const bobberWorld = vec3();

  function raycastBoat(clientX, clientY, camera) {
    ndc.set((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hitTargets, false);
    if (!hits.length) return null;
    return hits[0].object === bobberHitMesh ? 'bobber' : 'boat';
  }

  /** Trigger a lively fish strike, rod yank, boat rock, sail gust & splash ripples when clicked! */
  function triggerInteract(kind, fishSchool, spawnRipple) {
    rockEnergy = Math.min(1.4, rockEnergy + (kind === 'boat' ? 1.05 : 0.6));
    rockPhase = 0;
    pullImpulse = 1.25;
    biteTimer = Math.max(biteTimer, 2.6);
    lanternPulse = 1.0;
    sailGustEnergy = Math.min(1.1, sailGustEnergy + 0.85);

    if (fishSchool) {
      fishSchool.attract(bobberWorld);
    }
    if (spawnRipple) {
      spawnRipple(bobberWorld.x, bobberWorld.z, 0.82);
      spawnRipple(bobberWorld.x, bobberWorld.z, 0.48, 0.28);
      spawnRipple(boatPivot.position.x, boatPivot.position.z, 0.56, 0.14);
    }
  }

  function update(time, dt, fishSchool, spawnRipple) {
    const season = sharedUniforms.season.value;
    const weather = sharedUniforms.weather.value;
    const rain = weather.x;
    const wind = weather.y;

    rockPhase += dt * 5.2;
    rockEnergy *= Math.exp(-dt * 1.45);
    pullImpulse *= Math.exp(-dt * 2.1);
    lanternPulse *= Math.exp(-dt * 1.9);
    sailGustEnergy *= Math.exp(-dt * 1.6);
    localUniforms.sailGust.value = sailGustEnergy;

    const calmFactor = 1 - season.w * 0.42;
    const driftX = Math.sin(time * 0.24) * 0.16 * calmFactor + wind * 0.12 * Math.sin(time * 0.7);
    const driftZ = Math.cos(time * 0.19) * 0.11 * calmFactor;
    const yaw = baseYaw + Math.sin(time * 0.27 + 0.6) * (0.065 + wind * 0.055) + rockEnergy * 0.05 * Math.sin(rockPhase * 0.7);

    const rockRoll = rockEnergy * 0.13 * Math.sin(rockPhase);
    const rockPitch = rockEnergy * 0.075 * Math.cos(rockPhase * 0.85);
    const bobY =
      (0.018 + wind * 0.026) * Math.sin(time * (1.75 + wind * 0.9)) +
      0.01 * Math.cos(time * 2.9 + 1.1) -
      0.012 -
      rockEnergy * 0.028 * Math.abs(Math.sin(rockPhase * 0.6));
    const pitch = (0.024 + wind * 0.048) * Math.sin(time * (1.55 + wind * 0.85) + 0.5) + rockPitch;
    const roll = (0.036 + wind * 0.065) * Math.cos(time * (1.92 + wind * 1.1) - 0.3) + rockRoll;

    boatPivot.position.set(baseX + driftX, bobY, baseZ + driftZ);
    boatPivot.rotation.set(pitch, yaw, roll);

    const flicker = 0.92 + 0.08 * Math.sin(time * 9.5) * Math.cos(time * 6.1);
    const nightAmt = sharedUniforms.night?.value?.x ?? 0;
    const targetLantern =
      (0.08 + season.z * 0.58 + season.w * 0.95 + rain * 0.72 + nightAmt * 1.38 + lanternPulse * 0.85) * flicker;
    localUniforms.lanternGlow.value = targetLantern;

    sharedUniforms.boatPose.value.set(
      boatPivot.position.x,
      boatPivot.position.z,
      yaw,
      targetLantern
    );

    let koiNear = false;
    if (fishSchool) {
      for (const fish of fishSchool.scene.children) {
        const dSq = (fish.position.x - bobberWorld.x) ** 2 + (fish.position.z - bobberWorld.z) ** 2;
        if (dSq < 1.35 * 1.35) {
          koiNear = true;
          break;
        }
      }
    }

    if (biteTimer <= 0 && (koiNear || time > nextAutoBite)) {
      biteTimer = 1.6 + Math.random() * 1.2;
      const seasonInterval = season.y > 0.5 ? 0.6 : season.w > 0.5 ? 2.1 : 1.0;
      nextAutoBite = time + (6.5 + Math.random() * 7.5) * seasonInterval;
    }

    let tug = 0;
    if (biteTimer > 0) {
      biteTimer = Math.max(0, biteTimer - dt);
      tug = Math.max(0, Math.sin(time * 13.5)) * Math.min(1, biteTimer * 1.2);
      if (spawnRipple && time - lastBiteRipple > 0.32 && tug > 0.45) {
        lastBiteRipple = time;
        spawnRipple(bobberWorld.x, bobberWorld.z, 0.36);
      }
    }
    const combinedTug = Math.min(1.45, tug + pullImpulse * (0.65 + 0.35 * Math.sin(time * 16)));
    biteStrength = lerp(biteStrength, combinedTug, 1 - Math.exp(-dt * 12));

    anglerPivot.rotation.x = -0.025 * Math.sin(time * 1.1) - biteStrength * 0.14;
    anglerPivot.rotation.z = 0.015 * Math.sin(time * 0.72) + rockRoll * 0.25;

    const rodBend = 0.14 + wind * 0.22 + biteStrength * 0.66 + 0.03 * Math.sin(time * 2.1);
    const rodSway = Math.sin(time * (2.2 + wind * 2.4)) * (0.12 + wind * 0.55) + pullImpulse * 0.38 * Math.sin(time * 11);
    localUniforms.rodBend.value = rodBend;
    localUniforms.rodSway.value = rodSway;

    boatPivot.updateMatrixWorld(true);
    tipWorld
      .copy(tipLocal)
      .add(vec3(rodSway * 0.16, -rodBend * 0.58, rodBend * 0.08))
      .applyMatrix4(anglerPivot.matrixWorld);

    const bobberDip = -biteStrength * 0.068 + (0.008 + wind * 0.012) * Math.sin(time * 3.4);
    bobberWorld.set(
      tipWorld.x + 0.18 + Math.sin(time * 1.2) * 0.035 + wind * 0.08,
      0.015 + bobberDip,
      tipWorld.z + 0.14 + Math.cos(time * 1.05) * 0.035
    );
    bobberMesh.position.copy(bobberWorld);
    bobberMesh.rotation.z = Math.sin(time * 2.8) * (0.14 + wind * 0.25) + biteStrength * 0.36;

    const posArr = lineGeo.attributes.position.array;
    const slack = Math.max(0.008, 0.085 * (1 - Math.min(1, biteStrength) * 0.92));
    for (let i = 0; i <= lineSegments; i++) {
      const f = i / lineSegments;
      const sag = Math.sin(Math.PI * f) * slack;
      posArr[i * 3] = lerp(tipWorld.x, bobberWorld.x, f) + wind * 0.04 * sag;
      posArr[i * 3 + 1] = lerp(tipWorld.y, bobberWorld.y + 0.065, f) - sag;
      posArr[i * 3 + 2] = lerp(tipWorld.z, bobberWorld.z, f);
    }
    lineGeo.attributes.position.needsUpdate = true;
  }

  return { group, update, raycastBoat, triggerInteract };
}
