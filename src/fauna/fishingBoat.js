import * as THREE from 'three';
import { TAU, vec3, polar, lerp, hexToRgb, scaleRgb } from '../core/math.js';
import { MeshBuilder, SurfaceKind } from '../core/MeshBuilder.js';
import { commonShaderChunk } from '../shaders/common.glsl.js';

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
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vTraits;

void main() {
  vec3 p = position;
  vec3 n = normal;

  // traits.x == 7. tags the flexible bamboo fishing rod (traits.y = 0 at grip, 1 at tip)
  if (traits.x > 6.5 && traits.x < 7.5) {
    float t = traits.y;
    float curve = t * t;
    p.y -= rodBend * curve * .58;
    p.x += rodSway * curve * .16;
    p.z += rodBend * curve * .08;
  }

  // traits.x == 10. tags the slatted Ha Long bat-wing junk sail billowing gently with wind + interactive gust
  if (traits.x > 9.5) {
    float sailT = traits.y;
    float gust = weather.y + sailGust;
    float billow = (.055 + gust * .15) * sin(sailT * 3.14159);
    float flutter = sin(time * (2.6 + gust * 3.1) + p.y * 5.2 + p.z * 4.1) * (.012 + gust * .032) * sailT;
    p.x += billow + flutter;
  }

  vec4 worldPos = modelMatrix * vec4(p, 1.);
  vWorld = worldPos.xyz;
  vNormal = normalize(mat3(modelMatrix) * n);
  vColor = pigment;
  vTraits = traits;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const boatFragmentShader = /* glsl */ `
uniform float lanternGlow;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vTraits;

void main() {
  vec3 p = vWorld;
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - p);
  vec3 c = vColor;
  float kind = floor(vTraits.x + .5);

  // Warm glowing lantern glass (kind == 9)
  if (kind == 9.) {
    vec3 warmCore = mix(vec3(.88, .76, .58), vec3(1.55, .94, .38), clamp(lanternGlow, 0., 1.));
    float rim = pow(1. - abs(dot(N, V)), 1.6);
    vec3 col = warmCore * (.78 + .65 * lanternGlow) + vec3(.25, .1, .02) * rim * lanternGlow;
    gl_FragColor = vec4(col, 1.);
    return;
  }

  vec2 uv = p.xz + p.y * vec2(.45, .75);
  float grain = multi(uv * 11.);
  float speckle = field(uv * 76.);
  float snow = season.w;
  float rainWet = weather.x * (1. - snow);

  // Wood plank grain & subtle seasonal tint
  if (kind == 3.) {
    c *= .76 + .42 * field(vec2(p.x * 26. + p.z * 8., p.y * 16.) + grain);
  } else {
    c *= .88 + .24 * grain + .08 * speckle;
  }

  // Darken & add gloss when rain-soaked
  c *= 1. - rainWet * .22;

  // Autumn warm wood/cloak tone & Winter snow accumulation on upward-facing surfaces (hat, cape, hull rim)
  c = mix(c, c * vec3(1.08, .97, .88), season.z * .35);
  if (snow > .0 && kind != 7.) {
    float snowMask = smoothstep(.38, .72, N.y + (grain - .45) * 1.15);
    c = mix(c, vec3(.93, .97, 1.) * (.92 + .12 * grain), snow * snowMask * .92);
  }

  float ndl = dot(N, sun);
  float sunlit = shadowAt(p + N * .008, .0006);
  float up = clamp(N.y * .5 + .5, 0., 1.);
  float sunDim = 1. - weather.x * .54;

  vec3 tint = mix(vec3(1.14, 1.02, .85), vec3(1.24, .93, .71), season.z);
  tint = mix(tint, vec3(.9, .99, 1.15), snow);
  tint = mix(tint, vec3(.72, .81, .92), weather.x * .62);

  vec3 ambient = vec3(.25, .28, .32) + vec3(.24, .25, .29) * up;
  vec3 color = c * (ambient + sunlit * sunDim * max(0., ndl) * tint * .86);

  vec3 H = normalize(sun + V);
  float spec = pow(abs(dot(N, H)), mix(24., 56., rainWet));
  color += sunlit * sunDim * spec * .14 + rainWet * spec * .28 * vec3(.78, .88, 1.);

  // Warm bow lantern point light illuminating boat bow, hat rim, and angler
  if (lanternGlow > .02) {
    vec3 lanternPos = vec3(boatPose.x + sin(boatPose.z) * .68, .58, boatPose.y + cos(boatPose.z) * .68);
    vec3 toLight = lanternPos - p;
    float d = length(toLight);
    float ndlL = max(.15, dot(N, toLight / max(.01, d)));
    float atten = lanternGlow / (1. + d * d * 2.8);
    color += c * vec3(1.48, .78, .28) * ndlL * atten;
  }

  // Atmospheric blend & soft highlight shoulder
  color = mix(color, vec3(.56, .747, .86), .03);
  vec3 hot = max(vec3(0.), color - .78);
  color = min(color, vec3(.78)) + hot / (1. + 2.2 * hot);

  gl_FragColor = vec4(color, 1.);
}
`;

/** Build the curved wooden sampan hull, ribs, bench, resting oar, creel, and bow lantern frame. */
function buildHullGeometry() {
  const b = new MeshBuilder();
  const hullDark = hexToRgb(0x4f321f);
  const hullMid = hexToRgb(0x6c462b);
  const deckWarm = hexToRgb(0x8a613e);
  const gunwaleDark = hexToRgb(0x361f12);
  const oarWood = hexToRgb(0x9a7449);

  const stations = 18;
  const profilePts = 7; // cross-section points from port gunwale -> bottom -> starboard gunwale
  const ringVerts = [];

  // Hull lofted cross-sections (local +Z = bow, -Z = stern)
  b.kind = SurfaceKind.WOOD;
  for (let i = 0; i <= stations; i++) {
    const u = i / stations; // 0 = stern, 1 = bow
    const s = u * 2 - 1; // -1 .. +1
    const z = s * 0.84;
    const widthProfile = Math.pow(Math.max(0.02, 1 - s * s), 0.58);
    const halfBeam = 0.285 * widthProfile;
    const bottomHalf = halfBeam * 0.58;
    const sheer = 0.095 + 0.145 * Math.pow(Math.abs(s), 2.35) + (s > 0 ? 0.035 * Math.pow(s, 2) : 0);
    const keelY = -0.055 + 0.115 * Math.pow(Math.abs(s), 2.6);

    const pts = [
      vec3(-halfBeam, sheer, z),
      vec3(-halfBeam * 0.86, lerp(keelY, sheer, 0.45), z),
      vec3(-bottomHalf, keelY, z),
      vec3(0, keelY - 0.012, z),
      vec3(bottomHalf, keelY, z),
      vec3(halfBeam * 0.86, lerp(keelY, sheer, 0.45), z),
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

  // Interior floorboards & gunwale rails
  const portRail = [];
  const starRail = [];
  for (let i = 0; i <= stations; i++) {
    const s = (i / stations) * 2 - 1;
    const z = s * 0.84;
    const w = 0.285 * Math.pow(Math.max(0.02, 1 - s * s), 0.58);
    const sheer = 0.095 + 0.145 * Math.pow(Math.abs(s), 2.35) + (s > 0 ? 0.035 * Math.pow(s, 2) : 0);
    portRail.push(vec3(-w, sheer + 0.012, z));
    starRail.push(vec3(w, sheer + 0.012, z));
  }
  b.tube(portRail, 0.021, gunwaleDark, 6, 0.04, true);
  b.tube(starRail, 0.021, gunwaleDark, 6, 0.04, true);

  // Inner deck floor planks
  for (let p = -1; p <= 1; p++) {
    b.box(vec3(p * 0.095, 0.015, 0), 0.088, 0.018, 1.18, scaleRgb(deckWarm, 0.94 + p * 0.05));
  }

  // Cross benches (center seat for the angler + bow thwart)
  b.box(vec3(0, 0.095, -0.14), 0.52, 0.028, 0.19, deckWarm);
  b.box(vec3(0, 0.115, 0.42), 0.36, 0.024, 0.13, hullMid);
  b.box(vec3(0, 0.105, -0.54), 0.32, 0.024, 0.12, hullMid);

  // Resting wooden oar along port side
  b.line(vec3(-0.22, 0.145, -0.55), vec3(-0.16, 0.135, 0.38), 0.014, oarWood, 6, 0.011);
  b.box(vec3(-0.23, 0.145, -0.66), 0.075, 0.012, 0.26, scaleRgb(oarWood, 0.92), 0.08);

  // Woven bamboo fish creel (giỏ đựng cá) beside the fisherman
  const creelPos = vec3(0.17, 0.095, 0.14);
  b.ball(creelPos, vec3(0.082, 0.072, 0.082), hexToRgb(0xb08b53), 10, 6);
  b.tube([creelPos.clone().add(vec3(0, 0.06, 0)), creelPos.clone().add(vec3(0, 0.092, 0))], [0.052, 0.046], hexToRgb(0x7c5b2f), 10, 0, true);

  // Curved bow lantern pole & warm paper lantern at +Z prow
  const polePts = [
    vec3(0.04, 0.18, 0.58),
    vec3(0.04, 0.44, 0.64),
    vec3(0.02, 0.65, 0.7),
    vec3(0, 0.72, 0.74),
    vec3(0, 0.68, 0.74),
  ];
  b.tube(polePts, [0.016, 0.013, 0.011, 0.009, 0.007], gunwaleDark, 6);

  // Lantern top/bottom wooden caps
  const lanternCenter = vec3(0, 0.56, 0.74);
  b.tube([vec3(0, 0.64, 0.74), vec3(0, 0.66, 0.74)], [0.048, 0.024], gunwaleDark, 8, 0, true);
  b.tube([vec3(0, 0.47, 0.74), vec3(0, 0.49, 0.74)], [0.032, 0.046], gunwaleDark, 8, 0, true);

  // Emissive lantern paper body (kind == 9)
  b.kind = 9;
  b.ball(lanternCenter, vec3(0.058, 0.082, 0.058), hexToRgb(0xffd27a), 12, 8);

  // Iconic Ha Long Bay reddish-brown slatted bat-wing junk sail (buồm cánh dơi nâu đỏ)
  // Stepped slightly aft-port so it frames the seated fisherman without blocking his hat or fishing rod
  b.kind = SurfaceKind.WOOD;
  const mastBase = vec3(-0.07, 0.04, -0.36);
  const mastTop = vec3(-0.1, 1.56, -0.44);
  b.line(mastBase, mastTop, 0.022, gunwaleDark, 8, 0.011);

  const sailRedA = hexToRgb(0x983c21); // iconic Ha Long dyed reddish-brown sail canvas
  const sailRedB = hexToRgb(0x7d2e18);
  const battenDark = hexToRgb(0x3b2214);
  const sailCols = 8;
  const sailRows = 12;
  const sailGrid = [];

  // Fan-shaped bat-wing sail lofted with bamboo battens (traits.x = 10 for GPU wind billow)
  b.kind = 10;
  for (let r = 0; r <= sailRows; r++) {
    const v = r / sailRows; // 0 = bottom boom, 1 = curved upper peak
    const y = 0.44 + v * 1.12;
    const zLead = lerp(-0.18, -0.34, v) - Math.sin(v * Math.PI) * 0.06;
    const zTrail = lerp(-0.76, -1.04, Math.pow(v, 0.72)) + Math.pow(v, 2.2) * 0.28;
    const row = [];

    for (let c = 0; c <= sailCols; c++) {
      const u = c / sailCols; // 0 = mast luff, 1 = trailing bat-wing leech
      const z = lerp(zLead, zTrail, u);
      const camberedX = -0.08 + Math.sin(u * Math.PI) * (0.095 + 0.04 * Math.sin(v * Math.PI)) + u * 0.04;
      // Scalloped bat-wing leech edge between bamboo battens
      const scallop = u > 0.85 ? -Math.abs(Math.sin(v * Math.PI * 5)) * 0.028 * ((u - 0.85) / 0.15) : 0;
      const py = y + Math.sin(u * Math.PI) * 0.055 * v + u * 0.14 * Math.pow(v, 1.4);
      const norm = vec3(0.95, 0.18, 0.24).normalize();
      const panelShade = (r % 2 === 0 ? 1.0 : 0.91) * (0.94 + 0.12 * u);
      const rgb = scaleRgb(r % 3 === 0 ? sailRedB : sailRedA, panelShade);
      row.push(b.vert(vec3(camberedX, py, z + scallop), norm, rgb, u));
    }
    if (r > 0) {
      const prev = sailGrid[r - 1];
      for (let c = 0; c < sailCols; c++) {
        b.quad(prev[c], prev[c + 1], row[c + 1], row[c]);
      }
    }
    sailGrid.push(row);

    // Horizontal bamboo battens (nan tre) every 2 rows
    if (r % 2 === 0) {
      const battenPts = [];
      for (let c = 0; c <= sailCols; c++) {
        const u = c / sailCols;
        const z = lerp(zLead, zTrail, u);
        const camberedX = -0.075 + Math.sin(u * Math.PI) * (0.095 + 0.04 * Math.sin(v * Math.PI)) + u * 0.04;
        const py = y + Math.sin(u * Math.PI) * 0.055 * v + u * 0.14 * Math.pow(v, 1.4);
        battenPts.push(vec3(camberedX, py, z));
      }
      b.tube(battenPts, 0.0085, battenDark, 5);
    }
  }

  return b.mesh(null).geometry;
}

/** Build the seated old fisherman (ngư ông đội nón lá, áo tơi, râu bạc) around local origin at his seat. */
function buildAnglerGeometry() {
  const b = new MeshBuilder();
  const robeDark = hexToRgb(0x2f3e4f);
  const strawCape = hexToRgb(0x9a8052);
  const hatStraw = hexToRgb(0xc7a76c);
  const hatRim = hexToRgb(0x7c5e34);
  const skin = hexToRgb(0xdcb89b);
  const beardWhite = hexToRgb(0xefece4);

  b.kind = SurfaceKind.PAVILION;

  // Seated legs & folded knees
  b.tube([vec3(-0.08, 0.05, -0.02), vec3(-0.11, 0.07, 0.14), vec3(-0.07, -0.04, 0.22)], [0.058, 0.052, 0.04], robeDark, 8);
  b.tube([vec3(0.08, 0.05, -0.02), vec3(0.11, 0.07, 0.14), vec3(0.07, -0.04, 0.22)], [0.058, 0.052, 0.04], robeDark, 8);

  // Torso & straw rain cape (áo tơi)
  b.ball(vec3(0, 0.22, -0.01), vec3(0.145, 0.195, 0.125), robeDark, 12, 8);
  // Layered conical straw cape over shoulders/back
  b.tube(
    [vec3(0, 0.12, -0.02), vec3(0, 0.25, -0.01), vec3(0, 0.37, 0.01)],
    [0.185, 0.165, 0.105],
    strawCape,
    14,
    0.09,
    true
  );

  // Head & flowing white beard
  b.ball(vec3(0, 0.445, 0.035), vec3(0.068, 0.076, 0.072), skin, 12, 8);
  b.tube(
    [vec3(0, 0.4, 0.095), vec3(0, 0.34, 0.115), vec3(0, 0.275, 0.11)],
    [0.036, 0.028, 0.008],
    beardWhite,
    8,
    0.1,
    true
  );

  // Wide conical bamboo hat (nón lá) tilted gently forward
  const hatBase = vec3(0, 0.485, 0.035);
  const hatApex = vec3(0, 0.655, 0.015);
  const hatSegs = 22;
  const apexV = b.vert(hatApex, vec3(0, 1, 0), scaleRgb(hatStraw, 1.08));
  const rimVerts = [];
  for (let i = 0; i <= hatSegs; i++) {
    const a = (i / hatSegs) * TAU;
    const pt = hatBase.clone().add(polar(a, 0.245, -0.015 * Math.cos(a)));
    const norm = polar(a, 0.52, 0.85).normalize();
    const shade = 0.94 + 0.08 * Math.sin(a * 6);
    const v = b.vert(pt, norm, scaleRgb(hatStraw, shade));
    rimVerts.push(pt);
    if (i > 0) b.tri(apexV, v - 1, v);
  }
  b.tube(rimVerts, 0.009, hatRim, 5);

  // Arms reaching forward to grip the bamboo fishing rod
  b.tube([vec3(0.13, 0.34, 0.01), vec3(0.15, 0.23, 0.13), vec3(0.08, 0.21, 0.26)], [0.044, 0.036, 0.028], robeDark, 8);
  b.tube([vec3(-0.13, 0.34, 0.01), vec3(-0.1, 0.23, 0.14), vec3(0.04, 0.2, 0.24)], [0.044, 0.036, 0.028], robeDark, 8);
  b.ball(vec3(0.08, 0.21, 0.27), vec3(0.024, 0.024, 0.024), skin, 6, 4);
  b.ball(vec3(0.04, 0.2, 0.245), vec3(0.023, 0.023, 0.023), skin, 6, 4);

  return b.mesh(null).geometry;
}

/** Build the tapered arched bamboo fishing rod (tagged with traits.x = 7 for live GPU bend). */
function buildRodGeometry() {
  const b = new MeshBuilder();
  b.kind = 7; // Custom rod bend kind in boatVertexShader
  const bamboo = hexToRgb(0x9f8b4d);

  const curvePts = [
    vec3(0.04, 0.19, 0.22),
    vec3(0.14, 0.34, 0.56),
    vec3(0.28, 0.54, 1.02),
    vec3(0.42, 0.66, 1.48),
    vec3(0.54, 0.64, 1.88),
  ];
  const samples = new THREE.CatmullRomCurve3(curvePts).getPoints(24);
  const radii = samples.map((_, idx) => lerp(0.013, 0.0032, idx / 24));
  b.tube(samples, radii, bamboo, 6, 0.03, true);

  return {
    geometry: b.mesh(null).geometry,
    tipLocal: curvePts[curvePts.length - 1].clone(),
  };
}

/** Build the red-and-white floating fishing bobber (phao câu). */
function buildBobberGeometry() {
  const b = new MeshBuilder();
  b.kind = SurfaceKind.PAVILION;
  b.ball(vec3(0, 0.014, 0), vec3(0.022, 0.03, 0.022), hexToRgb(0xd93829), 10, 6);
  b.ball(vec3(0, -0.008, 0), vec3(0.02, 0.024, 0.02), hexToRgb(0xf4efe4), 10, 6);
  b.line(vec3(0, 0.035, 0), vec3(0, 0.075, 0), 0.0035, hexToRgb(0xefe6cf), 4, 0.002);
  return b.mesh(null).geometry;
}

/**
 * Create the wooden fishing boat + seated old fisherman + dynamic rod, line, and bobber:
 * - Floats and bobs smoothly on the open left-front lake water
 * - Reacts to wind strength, storms, and all 4 seasons (snow on hat/hull, glowing bow lantern)
 * - Interacts with the swimming koi school (fish nibble -> bobber dips, rod bends, water ripples)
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
    opacity: 0.58,
  });
  const fishingLine = new THREE.Line(lineGeo, lineMat);
  fishingLine.frustumCulled = false;
  group.add(fishingLine);

  // Render on Layer 2 so boat, angler, rod & bobber appear in both main view and water reflections
  group.traverse((obj) => {
    obj.layers.set(2);
    obj.frustumCulled = false;
  });

  // Invisible interactive hitboxes around hull/sail and bobber for crisp pointer hover & click
  const boatHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 1.85, 2.2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  boatHitMesh.position.set(0, 0.72, -0.05);
  boatPivot.add(boatHitMesh);

  const bobberHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 8, 6),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bobberMesh.add(bobberHitMesh);

  const hitTargets = [boatHitMesh, bobberHitMesh];
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  // Base anchorage on the serene open water to the front-left of the island
  const baseX = -6.25;
  const baseZ = 3.55;
  const baseYaw = 0.76;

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

    // Decay interactive impulses smoothly
    rockPhase += dt * 5.2;
    rockEnergy *= Math.exp(-dt * 1.45);
    pullImpulse *= Math.exp(-dt * 2.1);
    lanternPulse *= Math.exp(-dt * 1.9);
    sailGustEnergy *= Math.exp(-dt * 1.6);
    localUniforms.sailGust.value = sailGustEnergy;

    // Gentle drift & wave bobbing + lively rocking when clicked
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

    // Bow lantern glows warm in Autumn, Winter, Rain/Storm + flares brightly on click
    const flicker = 0.92 + 0.08 * Math.sin(time * 9.5) * Math.cos(time * 6.1);
    const targetLantern =
      (0.08 + season.z * 0.62 + season.w * 1.08 + rain * 0.85 + lanternPulse * 0.9) * flicker;
    localUniforms.lanternGlow.value = targetLantern;

    // Publish live boat pose for water shader hull wake & lantern reflection
    sharedUniforms.boatPose.value.set(
      boatPivot.position.x,
      boatPivot.position.z,
      yaw,
      targetLantern
    );

    // Check if any koi fish swims near the bobber to nibble the line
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

    // Trigger natural periodic nibbles (more active in Summer, rare in Winter)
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

    // Angler breathing + pronounced lean-back when pulling the hooked rod!
    anglerPivot.rotation.x = -0.025 * Math.sin(time * 1.1) - biteStrength * 0.14;
    anglerPivot.rotation.z = 0.015 * Math.sin(time * 0.72) + rockRoll * 0.25;

    // Flexible bamboo rod bend & sway
    const rodBend = 0.14 + wind * 0.22 + biteStrength * 0.66 + 0.03 * Math.sin(time * 2.1);
    const rodSway = Math.sin(time * (2.2 + wind * 2.4)) * (0.12 + wind * 0.55) + pullImpulse * 0.38 * Math.sin(time * 11);
    localUniforms.rodBend.value = rodBend;
    localUniforms.rodSway.value = rodSway;

    // Update world matrices so we know exact rod tip position for the dynamic fishing line
    boatPivot.updateMatrixWorld(true);
    tipWorld
      .copy(tipLocal)
      .add(vec3(rodSway * 0.16, -rodBend * 0.58, rodBend * 0.08))
      .applyMatrix4(anglerPivot.matrixWorld);

    // Bobber floats directly beneath the rod tip with slight wind/wave drift and bite plunge
    const bobberDip = -biteStrength * 0.068 + (0.008 + wind * 0.012) * Math.sin(time * 3.4);
    bobberWorld.set(
      tipWorld.x + 0.18 + Math.sin(time * 1.2) * 0.035 + wind * 0.08,
      0.015 + bobberDip,
      tipWorld.z + 0.14 + Math.cos(time * 1.05) * 0.035
    );
    bobberMesh.position.copy(bobberWorld);
    bobberMesh.rotation.z = Math.sin(time * 2.8) * (0.14 + wind * 0.25) + biteStrength * 0.36;

    // Update sagging catenary fishing line between rod tip and bobber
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
