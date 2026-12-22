import * as THREE from 'three';
import { TAU, vec3, polar, smoothstep, rand, noise3D, hexToRgb, scaleRgb, mixRgb, setSeed } from '../core/math.js';
import { MeshBuilder, SurfaceKind } from '../core/MeshBuilder.js';
import { commonShaderChunk } from '../shaders/common.glsl.js';

const BARK_COLOR = hexToRgb(0x513627);
const SUNLIT_LEAF_TIP = hexToRgb(0xdbe09f);

const karstVertexShader = /* glsl */ `
uniform float time;
uniform vec4 weather;
attribute vec3 pigment;
attribute vec3 traits;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
varying float vKind;
varying float vTip;

void main() {
  vec3 pos = position;
  float kind = traits.x;
  float tip = traits.y;

  // Soft natural wind sway for cliffside foliage (amplifies gently in rain/storms)
  if (kind > 3.5 && kind < 5.5) {
    float gust = 1. + weather.y * 2.1 + weather.x * 0.45;
    float ph = pos.x * 0.72 + pos.z * 0.62 + pos.y * 1.35;
    float sway = (sin(time * (1.65 + weather.y * 1.6) + ph) + 0.42 * cos(time * 2.9 + ph * 1.5)) * 0.018 * gust;
    pos.x += sway * (0.25 + tip * 0.75);
    pos.z += sway * 0.6 * (0.25 + tip * 0.75);
  }

  vec4 wp = modelMatrix * vec4(pos, 1.);
  vWorld = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vColor = pigment;
  vKind = kind;
  vTip = tip;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const karstFragmentShader = /* glsl */ `
uniform vec4 isletBlooms[6];
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
varying float vKind;
varying float vTip;

void main() {
  vec3 p = vWorld;
  if (p.y < -.04) discard;

  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - p);
  vec3 c = vColor;
  float snow = season.w;
  float rain = weather.x;
  float wind = weather.y;

  vec2 uv = p.xz + p.y * vec2(.36, .81);
  float grain = multi(uv * 6.5);
  float speckle = field(uv * 64.);
  float streak = multi(vec2(p.x * 2.8 + p.z * 2.2, p.y * .48));
  float strata = multi(vec2(p.x * .85 - p.z * .5, (p.y - .14 * p.x) * 3.1));
  float shape = field(p.xz * 3. + p.y);

  // Interactive click blooms: lush emerald moss + golden cliff flowers spreading from clicked spot
  float bloomMoss = 0.;
  float bloomGlow = 0.;
  for (int i = 0; i < 6; i++) {
    vec4 b = isletBlooms[i];
    if (b.w < 0.) continue;
    float age = time - b.w;
    if (age < 0.) continue;
    float rad = smoothstep(0., 3.2, age) * (1.45 + .6 * grain + .45 * strata);
    float d = length(p - b.xyz);
    float ring = smoothstep(rad * .25, rad, d) * (1. - smoothstep(rad * .85, rad + .24, d));
    float fill = 1. - smoothstep(rad * .45, rad + .18, d);
    bloomMoss = max(bloomMoss, fill * smoothstep(.22, .66, grain + .22 * streak));
    bloomGlow = max(bloomGlow, ring * exp(-age * .42));
  }

  bool isVeg = vKind > 3.5 && vKind < 5.5;
  bool isBark = vKind > 2.5 && vKind <= 3.5;

  if (isVeg) {
    // Match exact seasonal palette & painterly leaf shading of the main hero island trees
    vec3 autumn = mix(vec3(1.32, .49, .085), vec3(1.39, 1.03, .19), smoothstep(.22, .85, shape));
    c = mix(c, c * vec3(.57, .936, 1.24), season.y);
    c = mix(c, autumn * c.g, season.z);
    c = mix(c, vec3(.46, .46, .47) * c.g, snow * .82);
    c *= .78 + .32 * grain + .12 * speckle;
  } else if (isBark) {
    // Gnarled weathered bark matching the hero ancient tree
    float barkGroove = multi(vec2(p.x * 9.5 + p.z * 9.5, p.y * 2.2));
    c *= .58 + .46 * barkGroove + .14 * speckle;
    float barkMoss = smoothstep(.62, .9, N.y + grain * .45) * (1. - snow * .72);
    c = mix(c, vec3(.22, .35, .15), barkMoss * .48);
    N = normalize(N + vec3(barkGroove - .5, 0., grain - .5) * .35);
  } else {
    // Faceted Ha Long Bay limestone karsts: bedding layers, vertical fissures, tidal algae & foam collar
    float bedding = p.y - .16 * p.x + .11 * p.z + .16 * strata;
    float crack = (1. - smoothstep(.02, .19, abs(sin(bedding * 13.5 + grain * 2.4)))) * smoothstep(.3, .58, streak);
    float ridge = abs(multi(vec2(p.x * 1.7 + p.z * 1.3, p.y * 1.45) + strata * 1.1) - .52);
    float seams = (1. - smoothstep(.0, .058, ridge)) * smoothstep(.32, .64, strata);
    float wetBand = 1. - smoothstep(.02, .48, p.y + .09 * (grain - .5));

    float waveLap = 0.045 * sin(time * (2.2 + wind * 1.6) + p.x * 1.9 + p.z * 1.7);
    float tideBand = 1. - smoothstep(0.01, 0.24 + wind * 0.08, p.y + waveLap);
    float foamLine = (1. - smoothstep(0.0, 0.085 + wind * 0.045, abs(p.y - 0.055 + waveLap))) * smoothstep(.32, .72, grain + speckle * .35);

    c = mix(c, c * vec3(1.07, .99, .9), smoothstep(.46, .7, streak));
    c *= .56 + .45 * strata + .24 * streak + .16 * grain + .22 * speckle - .3 * crack - .32 * seams;

    float mossNoise = .42 * streak + .34 * grain + .24 * strata + .38 * N.y + .2 * smoothstep(.42, 2.2, p.y);
    float mossMask = max(smoothstep(.74, 1.02, mossNoise), bloomMoss * .94);
    vec3 lichen = mix(vec3(.12, .25, .1), vec3(.38, .52, .2), smoothstep(.26, .74, grain));
    c = mix(c, lichen * (1.12 - .55 * seams), mossMask * .88 * (1. - snow * .72));

    c = mix(c, vec3(.09, .21, .16), tideBand * .52 * (1. - snow * .5));
    c *= 1. - wetBand * .42;
    c = mix(c, vec3(.82, .91, .9), foamLine * (.42 + wind * .32));

    float blossom = bloomMoss * smoothstep(.76, .91, speckle);
    c = mix(c, vec3(1.06, .88, .44), blossom * .88);

    N = normalize(N + vec3(strata - .5, grain - .5, streak - .5) * .72 + vec3(.18, -.2, .12) * (speckle - .5));
  }

  if (snow > .01) {
    float frost = smoothstep(.32, .66, N.y + (grain - .44) * 1.45 + speckle * .24);
    c = mix(c, vec3(.92, .96, 1.) * (.92 + .12 * grain), snow * frost * .88);
  }

  float ndl = dot(N, sun);
  float up = clamp(N.y * .5 + .5, 0., 1.);
  float nAmt = night.x;
  float bolt = night.y;
  float sunDim = (1. - rain * .52) * (1. - nAmt * .46);

  vec3 sunTint = mix(vec3(1.12, 1.02, .86), vec3(1.24, .92, .7), season.z);
  sunTint = mix(sunTint, vec3(.9, .98, 1.14), snow);
  sunTint = mix(sunTint, vec3(.74, .82, .88), rain * .6);
  vec3 moonTint = mix(vec3(.38, .54, .82), vec3(.58, .68, .9), snow * .65);
  sunTint = mix(sunTint, moonTint, nAmt);

  vec3 ambient = vec3(.22, .29, .32) + vec3(.22, .25, .28) * up;
  vec3 nightAmb = mix(vec3(.042, .078, .14), vec3(.1, .15, .23), snow * .6) * (.65 + .55 * up);
  ambient = mix(ambient, nightAmb, nAmt) + bolt * vec3(.58, .72, .98) * (.45 + .55 * up);

  vec3 color;
  if (isVeg) {
    // Organic canopy lighting with soft shadow core + warm sun-dappled translucent leaf tips (zero plastic sheen)
    float canopyShade = 0.56 + 0.44 * up;
    float direct = max(0., ndl * 0.7 + 0.3) * canopyShade;
    float backlit = pow(max(0., dot(-sun, V)), 2.5) * (0.28 + 0.45 * vTip) * sunDim;
    color = c * (ambient * (0.68 + 0.34 * up) + sunDim * direct * sunTint * 0.94);
    color += c * backlit * mix(vec3(0.45, 0.52, 0.22), vec3(0.18, 0.3, 0.48), nAmt);
  } else {
    float direct = max(0., ndl);
    color = c * (ambient + sunDim * direct * sunTint * .86);
  }

  color += bloomGlow * vec3(.48, .86, .58);

  // Soft misty Tràng An aerial depth haze (transitions to moonlit indigo fog at night)
  float dist = length(p - cameraPosition);
  float fogAmt = smoothstep(42., 94., dist);
  float lowMist = (1. - smoothstep(.0, 1.15, p.y)) * smoothstep(40., 70., dist) * .25;
  vec3 hazeCol = mix(vec3(.38, .6, .64), vec3(.32, .52, .56), season.y * .45);
  hazeCol = mix(hazeCol, vec3(.64, .56, .51), season.z * .75);
  hazeCol = mix(hazeCol, vec3(.74, .81, .87), snow * .8);
  hazeCol = mix(hazeCol, vec3(.38, .47, .52), rain * .65);
  vec3 nightHaze = mix(vec3(.045, .095, .175), vec3(.075, .125, .2), snow * .6) + bolt * vec3(.14, .2, .3);
  hazeCol = mix(hazeCol, nightHaze, nAmt);

  color = mix(color, hazeCol, clamp(fogAmt * .46 + lowMist, 0., .62));

  vec3 hot = max(vec3(0.), color - .78);
  color = min(color, vec3(.78)) + hot / (1. + 2.2 * hot);
  gl_FragColor = vec4(color, 1.);
}
`;

/**
 * Emit a faceted, craggy limestone pinnacle (reusable for main spire, secondary shoulders & reef rocks).
 */
function addLimestoneSpire(builder, cx, cz, rx, rz, height, leanX = 0, leanZ = 0, undercut = 0.24, seed = 1, rings = 16, segs = 22) {
  const ringPts = [];
  const limestoneA = hexToRgb(0x838c89);
  const limestoneB = hexToRgb(0xacaeb0);
  const limestoneWarm = hexToRgb(0x9d998c);

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const yBase = -0.22 + v * (height + 0.22);

    const notch = 1 - undercut * Math.exp(-((v - 0.13) ** 2) / 0.011);
    const terrace = 1 + 0.085 * Math.sin(v * 20.0 + seed * 2.1) + 0.04 * Math.cos(v * 37.0 + seed);
    const crown = Math.pow(Math.max(0.08, 1 - Math.pow(Math.max(0, (v - 0.08) / 0.92), 1.48)), 0.6);
    const scale = notch * crown * terrace;

    const shiftX = leanX * Math.pow(v, 1.32);
    const shiftZ = leanZ * Math.pow(v, 1.32);
    const pts = [];

    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rib = 0.11 * Math.cos(a * 5 + seed * 1.7 + v * 2.2);
      const crag =
        1 +
        rib +
        0.28 * noise3D(sa * 2.4 + seed, v * 2.0, ca * 2.4 + seed) +
        0.17 * noise3D(sa * 5.8 + seed * 3.1, v * 4.8, ca * 5.8) +
        0.1 * Math.abs(noise3D(sa * 10.6 + seed, v * 7.8, ca * 10.6));
      const px = cx + shiftX + sa * rx * scale * crag;
      const pz = cz + shiftZ + ca * rz * scale * crag;
      const py = yBase + 0.15 * noise3D(px * 1.6, pz * 1.6, seed + v * 2.1);
      pts.push(vec3(px, py, pz));
    }
    ringPts.push(pts);
  }

  builder.kind = SurfaceKind.ROCK;
  builder.delay = 0;
  const emitTri = (p0, p1, p2) => {
    const fn = p1.clone().sub(p0).cross(p2.clone().sub(p0)).normalize();
    const mid = p0.clone().add(p1).add(p2).multiplyScalar(1 / 3);
    const n1 = smoothstep(-0.45, 0.55, noise3D(mid.x * 0.9, mid.y * 0.9, seed));
    const n2 = smoothstep(-0.3, 0.5, noise3D(mid.z * 1.1, mid.y * 1.3, seed + 5.3));
    const rgb = mixRgb(mixRgb(limestoneA, limestoneB, n1), limestoneWarm, n2 * 0.35);
    const start = builder.vertexCount;
    for (const p of [p0, p1, p2]) {
      const radialN = vec3(p.x - cx, (p.y - height * 0.4) * 0.35, p.z - cz).normalize();
      builder.vert(p, fn.clone().lerp(radialN, 0.24).normalize(), rgb);
    }
    builder.tri(start, start + 1, start + 2);
  };

  for (let r = 1; r <= rings; r++) {
    const prev = ringPts[r - 1];
    const curr = ringPts[r];
    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      emitTri(prev[s], prev[next], curr[s]);
      emitTri(prev[next], curr[next], curr[s]);
    }
  }

  const peak = vec3(cx + leanX, height + 0.14, cz + leanZ);
  const topRing = ringPts[rings];
  for (let s = 0; s < segs; s++) {
    emitTri(peak, topRing[s], topRing[(s + 1) % segs]);
  }

  return ringPts;
}

/**
 * Painterly fine-leaf spray matching `trees.js` (narrow feathery leaves with dark-base to bright-tip shading).
 */
function addFineLeafSpray(builder, origin, dir, leafSize, baseRgb, count = 4) {
  for (let k = 0; k < count; k++) {
    const t = rand(0.08, 1);
    const angle = rand(0, TAU);
    const pos = origin.clone().addScaledVector(dir, t);
    const len = leafSize * rand(0.62, 1.24);
    const lengthVec = polar(angle, len, rand(-0.34, 0.72) * len).addScaledVector(dir, 0.14);
    const widthVec = polar(angle + 1.57, len * rand(0.18, 0.32), rand(-0.2, 0.2) * len);
    const rgb = scaleRgb(baseRgb, rand(0.8, 1.18));
    builder.leaf(pos, lengthVec, widthVec, scaleRgb(rgb, 0.58), rgb, len * rand(0.06, 0.22));
  }
}

/**
 * Dense painterly canopy pad matching the hero island trees:
 * deep shadowed core below -> warm sunlit olive tips above, composed of fine twigs & delicate leaves.
 */
function addPainterlyCanopy(builder, from, center, radiusX, radiusY, radiusZ, twigCount = 10, leafSize = 0.092, foliageHex = 0x77a439) {
  const mid = from.clone().lerp(center, 0.55).add(polar(rand(0, TAU), 0.06, -radiusY * 0.35));
  builder.kind = SurfaceKind.WOOD;
  builder.tube([from, mid, center], [radiusX * 0.075, radiusX * 0.045, 0.008], BARK_COLOR, 5, 0.015);

  const clusterRgb = hexToRgb(foliageHex, rand(0.84, 1.14));
  for (let i = 0; i < twigCount; i++) {
    const angle = rand(0, TAU);
    const radial = Math.sqrt(rand());
    const dx = Math.sin(angle) * radiusX * radial;
    const dz = Math.cos(angle) * radiusZ * radial;
    const dy = (rand(-0.72, 1.05) - radial * 0.42) * radiusY + dx * 0.12;
    const tip = center.clone().add(vec3(dx, dy, dz));
    const twigMid = mid.clone().lerp(tip, 0.52).add(polar(angle, 0.025, -radiusY * 0.2));

    builder.kind = SurfaceKind.WOOD;
    builder.tube([mid, twigMid, tip], [leafSize * 0.1, leafSize * 0.07, leafSize * 0.02], scaleRgb(BARK_COLOR, 1.08), 4);

    // Crucial anti-plastic gradient: deep AO shade inside/underneath -> warm sunlit yellow-green on top!
    const sprayRgb = mixRgb(
      scaleRgb(clusterRgb, 0.56 + 0.34 * (dy / Math.max(0.08, radiusY) + 0.65)),
      SUNLIT_LEAF_TIP,
      smoothstep(-0.38, 1.35, dy / Math.max(0.08, radiusY) + dx * 0.35) * rand(0.14, 0.72)
    );

    let sprayAngle = rand(0, TAU);
    builder.kind = SurfaceKind.CANOPY_LEAF;
    for (let k = 0; k < 4; k++) {
      sprayAngle += 2.4;
      const sprayDir = polar(sprayAngle, leafSize * rand(0.58, 1.65), leafSize * rand(-0.42, 1.35));
      addFineLeafSpray(builder, tip, sprayDir, leafSize, sprayRgb, 4);
    }
  }
}

/**
 * Add an organic rock-clinging karst tree (cây tùng / si bám đá tự nhiên):
 * short gnarled trunk hugging the limestone contour + 2-3 overlapping painterly canopy clouds.
 */
function addKarstTree(builder, anchor, outDirAngle, scale = 1.0) {
  const dx = Math.sin(outDirAngle);
  const dz = Math.cos(outDirAngle);
  const sx = -dz;
  const sz = dx;

  // Short, wind-twisted CatmullRom trunk that hugs close to the stone rather than sticking out like a plastic peg
  const ctrl = [
    anchor.clone().add(vec3(-dx * 0.08 * scale, -0.1 * scale, -dz * 0.08 * scale)),
    anchor.clone().add(vec3(dx * 0.04 * scale, 0.14 * scale, dz * 0.04 * scale)),
    anchor.clone().add(vec3((dx * 0.16 + sx * 0.06) * scale, 0.32 * scale, (dz * 0.16 + sz * 0.06) * scale)),
    anchor.clone().add(vec3((dx * 0.24 - sx * 0.04) * scale, 0.44 * scale, (dz * 0.24 - sz * 0.04) * scale)),
  ];
  const sampled = new THREE.CatmullRomCurve3(ctrl).getPoints(9);
  builder.kind = SurfaceKind.WOOD;
  builder.delay = 0;
  builder.tube(
    sampled,
    sampled.map((_, idx) => (0.012 + 0.052 * Math.pow(1 - idx / 9, 1.28)) * scale),
    BARK_COLOR,
    6,
    0.025
  );

  // Overlapping natural cloud-like foliage clusters (same tones & feathery density as the hero island trees!)
  const palette = [0x6f9937, 0x5c8532, 0x77a439, 0x4f742b];
  const crownCenter = sampled[9].clone().add(vec3(dx * 0.08 * scale, 0.08 * scale, dz * 0.08 * scale));
  addPainterlyCanopy(
    builder,
    sampled[6],
    crownCenter,
    0.42 * scale,
    0.22 * scale,
    0.38 * scale,
    11,
    0.095 * Math.min(1.15, scale),
    palette[Math.floor(rand(0, palette.length))]
  );

  // Lower secondary side canopy hugging the rock slope
  const sideCenter = sampled[5].clone().add(vec3((sx * 0.26 + dx * 0.1) * scale, 0.04 * scale, (sz * 0.26 + dz * 0.1) * scale));
  addPainterlyCanopy(
    builder,
    sampled[4],
    sideCenter,
    0.34 * scale,
    0.18 * scale,
    0.31 * scale,
    8,
    0.088 * Math.min(1.15, scale),
    palette[Math.floor(rand(0, palette.length))]
  );
}

/**
 * Add organic mossy cliff scrub clusters hugging limestone crevices (feathery small leaves, shaded core).
 */
function addCliffScrub(builder, ringPts, rings, segs, rx, count = 12) {
  const scrubPalette = [0x587d31, 0x496d29, 0x6c9239, 0x3f6025];
  builder.kind = SurfaceKind.CANOPY_LEAF;
  builder.delay = 0;

  for (let i = 0; i < count; i++) {
    const rIdx = Math.floor(rings * rand(0.42, 0.98));
    const sIdx = Math.floor(rand(0, segs));
    const center = ringPts[Math.min(rings, rIdx)][sIdx].clone();
    center.y += rand(-0.02, 0.06);

    const rad = rand(0.18, 0.34) * Math.min(1.2, 0.65 + rx * 0.35);
    const baseRgb = hexToRgb(scrubPalette[i % scrubPalette.length], rand(0.84, 1.15));
    const leafSize = rand(0.068, 0.096);

    for (let k = 0; k < 14; k++) {
      const ang = k * 2.39996 + rand(-0.25, 0.25);
      const r = Math.sqrt((k + 0.5) / 14) * rad;
      const dy = rand(-0.4, 0.95) * rad * 0.48;
      const pos = center.clone().add(vec3(Math.sin(ang) * r, dy, Math.cos(ang) * r));
      const leafRgb = mixRgb(
        scaleRgb(baseRgb, 0.58 + 0.34 * (dy / (rad * 0.5) + 0.6)),
        SUNLIT_LEAF_TIP,
        smoothstep(-0.2, 1.1, dy / (rad * 0.45)) * rand(0.1, 0.52)
      );
      const len = leafSize * rand(0.7, 1.25);
      builder.leaf(
        pos,
        polar(ang, len, rand(0.05, 0.7) * len),
        polar(ang + 1.57, len * rand(0.2, 0.32), rand(-0.15, 0.15) * len),
        scaleRgb(leafRgb, 0.58),
        leafRgb,
        len * 0.15
      );
    }
  }
}

/**
 * Add delicate hanging mossy cliff vines draping naturally down limestone ledges.
 */
function addHangingVines(builder, ringPts, rings, segs, count = 4) {
  const vineRgbA = hexToRgb(0x3a5b27);
  const vineRgbB = hexToRgb(0x638938);
  builder.kind = SurfaceKind.CANOPY_LEAF;
  builder.delay = 0;

  for (let v = 0; v < count; v++) {
    const rIdx = Math.floor(rings * rand(0.55, 0.85));
    const sIdx = Math.floor(rand(0, segs));
    const anchor = ringPts[rIdx][sIdx].clone();
    const strandLen = rand(0.32, 0.68);
    const segCount = 5;

    for (let k = 0; k < segCount; k++) {
      const f = k / segCount;
      const pt = anchor.clone().add(vec3(rand(-0.03, 0.03), -f * strandLen, rand(-0.03, 0.03)));
      const ang = rand(0, TAU);
      const leafLen = rand(0.075, 0.115);
      builder.leaf(
        pt,
        vec3(Math.sin(ang) * leafLen * 0.42, -leafLen * 0.92, Math.cos(ang) * leafLen * 0.42),
        polar(ang + 1.57, leafLen * 0.24, 0),
        scaleRgb(vineRgbA, 0.82),
        mixRgb(vineRgbB, SUNLIT_LEAF_TIP, (1 - f) * 0.25),
        0.015
      );
    }
  }
}

/**
 * Add a natural limestone sea arch (vòm đá Cổng Trời / Hang Luồn) bridging two craggy pillars,
 * draped with lush painterly ridge foliage instead of a toy stick tree.
 */
function addSeaArch(builder, cx, cz, spanX, height, seed = 4.8) {
  const limestoneA = hexToRgb(0x808985);
  const limestoneB = hexToRgb(0xa5a8a0);
  const leftRings = addLimestoneSpire(builder, cx - spanX * 0.56, cz, 0.92, 0.85, height, 0.34, 0.04, 0.3, seed, 14, 18);
  const rightRings = addLimestoneSpire(builder, cx + spanX * 0.56, cz, 0.88, 0.82, height * 0.92, -0.32, -0.04, 0.3, seed + 1.9, 14, 18);

  // Curved natural stone bridge arching cleanly over the water passage
  const archPts = [];
  const archRad = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = cx + (t - 0.5) * spanX * 1.15;
    const y = height * (0.58 + 0.32 * Math.sin(t * Math.PI)) + 0.08 * noise3D(x * 1.4, t * 3, seed);
    const z = cz + 0.14 * Math.sin(t * Math.PI) * noise3D(t * 2, seed, 1);
    archPts.push(vec3(x, y, z));
    archRad.push(0.42 - 0.14 * Math.sin(t * Math.PI));
  }
  builder.kind = SurfaceKind.ROCK;
  builder.delay = 0;
  builder.tube(archPts, archRad, mixRgb(limestoneA, limestoneB, 0.45), 9, 0.06, true);

  // Organic foliage cushions & windswept dwarf karst shrub hugging the arch crest and shoulders
  addCliffScrub(builder, leftRings, 14, 18, 0.95, 7);
  addCliffScrub(builder, rightRings, 14, 18, 0.9, 7);
  addKarstTree(builder, vec3(cx - 0.12, height * 0.88, cz + 0.04), 0.85, 0.88);
  addPainterlyCanopy(
    builder,
    vec3(cx + 0.42, height * 0.78, cz),
    vec3(cx + 0.52, height * 0.92, cz + 0.08),
    0.34,
    0.16,
    0.3,
    8,
    0.082,
    0x5d8431
  );
}

/**
 * Sculpt a rich, organic Ha Long Bay karst islet matching the painterly art direction of the hero island:
 * multi-peak craggy limestone + waterline reef boulders + dense feathery cliffside trees & scrub.
 */
function addKarstIslet(builder, item) {
  const { cx, cz, rx, rz, h, lx, lz, u, seed, twin, arch, treeCount = 1 } = item;

  if (arch) {
    addSeaArch(builder, cx, cz, rx * 1.45, h, seed);
  }

  const rings = 17;
  const segs = 24;
  const mainRings = arch
    ? null
    : addLimestoneSpire(builder, cx, cz, rx, rz, h, lx, lz, u, seed, rings, segs);

  // 1. Secondary shoulder spire(s) for natural asymmetric karst silhouette
  if (!twin && !arch) {
    const shAngle = seed * 2.15;
    const shDist = rx * 0.68;
    const shX = cx + Math.sin(shAngle) * shDist;
    const shZ = cz + Math.cos(shAngle) * shDist * 0.85;
    const shH = h * rand(0.46, 0.66);
    const shRings = addLimestoneSpire(
      builder,
      shX,
      shZ,
      rx * 0.56,
      rz * 0.54,
      shH,
      Math.sin(shAngle) * 0.24,
      Math.cos(shAngle) * 0.22,
      u * 0.78,
      seed + 4.3,
      11,
      14
    );
    addCliffScrub(builder, shRings, 11, 14, rx * 0.6, 5);

    if (rx >= 1.75) {
      const sh2Ang = shAngle + 2.35;
      addLimestoneSpire(
        builder,
        cx + Math.sin(sh2Ang) * rx * 0.78,
        cz + Math.cos(sh2Ang) * rz * 0.78,
        rx * 0.42,
        rz * 0.4,
        h * rand(0.32, 0.45),
        Math.sin(sh2Ang) * 0.14,
        Math.cos(sh2Ang) * 0.14,
        0.18,
        seed + 8.7,
        9,
        12
      );
    }
  }

  // 2. Waterline reef boulders & half-submerged rocky outcrops around the island base
  const reefCount = twin ? 3 : Math.round(3 + rx * 1.4);
  for (let b = 0; b < reefCount; b++) {
    const ang = (b / reefCount) * TAU + rand(-0.35, 0.35) + seed;
    const dist = rand(0.95, 1.42);
    const bx = cx + Math.sin(ang) * rx * dist;
    const bz = cz + Math.cos(ang) * rz * dist;
    const brx = rand(0.24, 0.52);
    const brz = brx * rand(0.75, 1.25);
    const bh = rand(0.24, 0.64);
    addLimestoneSpire(builder, bx, bz, brx, brz, bh, rand(-0.08, 0.08), rand(-0.08, 0.08), 0.12, seed + b * 3.1, 6, 10);
  }

  // 3. Dense organic cliffside scrub, trailing vines & painterly rock-hugging karst trees
  if (mainRings) {
    addCliffScrub(builder, mainRings, rings, segs, rx, twin ? 7 : Math.round(11 + rx * 4));
    addHangingVines(builder, mainRings, rings, segs, twin ? 2 : 5);

    // Crown & ridge trees hugging closely to upper limestone shoulders
    for (let p = 0; p < treeCount; p++) {
      const rIdx = Math.floor(rings * (p === 0 ? rand(0.78, 0.94) : rand(0.56, 0.74)));
      const sIdx = Math.floor(rand(0, segs));
      const anchor = mainRings[rIdx][sIdx].clone();
      const outAngle = Math.atan2(anchor.x - cx, anchor.z - cz) + rand(-0.3, 0.3);
      const treeScale = (twin ? 0.58 : rand(0.84, 1.12)) * Math.min(1.12, 0.65 + rx * 0.26);
      addKarstTree(builder, anchor, outAngle, treeScale);
    }
  }
}

// Complete 360-degree Tràng An · Ninh Bình limestone karst ring surrounding the water pavilion island
const ISLET_LAYOUT = [
  // Rear-left mountains (prominent in default Hero view)
  { name: 'Núi Non Nước', cx: -8.8, cz: -11.6, rx: 1.65, rz: 1.25, h: 3.25, lx: 0.25, lz: 0.08, u: 0.24, seed: 1.3, treeCount: 2 },
  { name: 'Đỉnh Rêu Xanh', cx: -11.8, cz: -14.8, rx: 2.1, rz: 1.5, h: 3.75, lx: -0.3, lz: 0.12, u: 0.22, seed: 2.7, treeCount: 2 },
  { name: 'Núi Sương Mờ', cx: -6.2, cz: -16.8, rx: 1.55, rz: 1.2, h: 2.85, lx: 0.18, lz: -0.1, u: 0.2, seed: 3.4, treeCount: 1 },
  // Rear-right twin limestone spires & natural water-cave arch (Vòm Hang Sáng)
  { name: 'Song Thạch Tây', cx: 6.95, cz: -11.4, rx: 0.92, rz: 0.74, h: 2.8, lx: 0.56, lz: 0.06, u: 0.44, seed: 7.2, twin: true, treeCount: 1 },
  { name: 'Song Thạch Đông', cx: 8.95, cz: -11.9, rx: 0.88, rz: 0.72, h: 2.6, lx: -0.52, lz: -0.05, u: 0.44, seed: 8.6, twin: true, treeCount: 1 },
  { name: 'Núi Ngọc Bích', cx: 12.2, cz: -15.4, rx: 1.85, rz: 1.35, h: 3.2, lx: 0.22, lz: -0.08, u: 0.24, seed: 9.4, treeCount: 2 },
  { name: 'Vòm Hang Sáng', cx: 1.6, cz: -19.5, rx: 2.0, rz: 1.45, h: 3.0, lx: -0.15, lz: 0, u: 0.22, seed: 4.8, arch: true },
  // East & West flank limestone karsts
  { name: 'Núi Mây Tây', cx: -15.4, cz: -2.4, rx: 1.9, rz: 1.5, h: 3.45, lx: 0.3, lz: -0.15, u: 0.26, seed: 11.2, treeCount: 2 },
  { name: 'Núi Cò Trắng', cx: 15.2, cz: -1.8, rx: 1.85, rz: 1.4, h: 3.35, lx: -0.28, lz: 0.1, u: 0.26, seed: 12.6, treeCount: 2 },
  // Front 360-degree limestone karsts
  { name: 'Núi Vũ Lâm Tây', cx: -12.8, cz: 10.6, rx: 1.75, rz: 1.35, h: 3.15, lx: 0.24, lz: -0.14, u: 0.26, seed: 14.1, treeCount: 2 },
  { name: 'Núi Vũ Lâm Đông', cx: 12.6, cz: 10.2, rx: 1.85, rz: 1.4, h: 3.3, lx: -0.22, lz: -0.12, u: 0.25, seed: 15.7, treeCount: 2 },
  { name: 'Bến Khê Cốc', cx: -6.4, cz: 15.8, rx: 1.6, rz: 1.25, h: 3.0, lx: 0.2, lz: -0.15, u: 0.28, seed: 16.9, treeCount: 1 },
  { name: 'Núi Gió Ngàn', cx: 6.8, cz: 16.4, rx: 1.75, rz: 1.35, h: 3.1, lx: -0.18, lz: -0.1, u: 0.24, seed: 18.3, treeCount: 2 },
  { name: 'Đỉnh Tràng An', cx: 0.4, cz: 21.2, rx: 2.1, rz: 1.5, h: 3.45, lx: 0.1, lz: -0.08, u: 0.22, seed: 19.5, treeCount: 2 },
];

/**
 * Create the 360-degree interactive Ha Long Bay karst archipelago (single draw call).
 */
export function createHaLongIslets(sharedUniforms) {
  setSeed(94721831);
  const b = new MeshBuilder();
  const bloomSlots = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, -100));
  let bloomCursor = 0;

  for (const item of ISLET_LAYOUT) {
    addKarstIslet(b, item);
  }

  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...sharedUniforms,
      isletBlooms: { value: bloomSlots },
    },
    vertexShader: karstVertexShader,
    fragmentShader: commonShaderChunk + karstFragmentShader,
    side: THREE.DoubleSide,
  });

  const mesh = b.mesh(material);
  mesh.layers.set(2);

  const hitGroup = new THREE.Group();
  const hitMeshes = [];
  for (const item of ISLET_LAYOUT) {
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(item.rx * 0.85, item.rx * 1.12, item.h * 1.05, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    col.position.set(item.cx, item.h * 0.52, item.cz);
    col.userData.islet = item;
    hitGroup.add(col);
    hitMeshes.push(col);
  }
  mesh.add(hitGroup);

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function pickAndBloom(clientX, clientY, camera, spawnRipple) {
    ndc.set((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    if (!hits.length) return null;

    const hit = hits[0];
    const islet = hit.object.userData.islet;
    const pt = hit.point;
    const now = sharedUniforms.time.value;

    bloomSlots[bloomCursor++ % 6].set(pt.x, pt.y, pt.z, now);

    if (spawnRipple) {
      spawnRipple(islet.cx, islet.cz, 0.95);
      spawnRipple(pt.x, pt.z, 0.62, 0.35);
    }

    return { name: islet.name, point: pt.clone(), islet };
  }

  return { mesh, pickAndBloom };
}
