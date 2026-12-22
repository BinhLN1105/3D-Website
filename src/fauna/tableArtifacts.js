import * as THREE from 'three';
import { TAU, vec3, lerp, smoothstep, hexToRgb, scaleRgb } from '../core/math.js';
import { MeshBuilder, SurfaceKind } from '../core/MeshBuilder.js';
import { PAVILION_ORIGIN } from '../geometry/terrain.js';
import { commonShaderChunk } from '../shaders/common.glsl.js';

/** World-space center of the round stone tabletop inside the Vietnamese pavilion. */
export const TABLE_CENTER = PAVILION_ORIGIN.clone().add(vec3(0, 0.442, 0));

const artifactVertexShader = /* glsl */ `
attribute vec3 pigment;
attribute vec3 traits;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
varying float vKind;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.);
  vWorld = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vColor = pigment;
  vKind = traits.x;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const artifactFragmentShader = /* glsl */ `
uniform float uHover;
uniform float uLanternGlow;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
varying float vKind;

void main() {
  vec3 p = vWorld;
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - p);
  vec3 c = vColor;

  // Emissive warm lantern silk core (vKind == 9.)
  if (vKind > 8.5) {
    float rim = pow(1. - abs(dot(N, V)), 1.4);
    vec3 core = mix(vec3(.96, .82, .56), vec3(1.52, .96, .42), clamp(uLanternGlow, 0., 1.2));
    vec3 col = core * (.82 + .55 * uLanternGlow) + vec3(.32, .14, .03) * rim * uLanternGlow;
    gl_FragColor = vec4(col, 1.);
    return;
  }

  float grain = multi(p.xz * 26. + p.y * 14.);
  c *= .91 + .16 * grain;

  float ndl = dot(N, sun);
  float sunlit = shadowAt(p + N * .004, .00045);
  float up = clamp(N.y * .5 + .5, 0., 1.);
  float nAmt = night.x;
  float sunDim = (1. - weather.x * .45) * (1. - nAmt * .68);

  vec3 tint = mix(vec3(1.14, 1.02, .86), vec3(1.24, .93, .72), season.z);
  tint = mix(tint, vec3(.92, .99, 1.12), season.w);
  tint = mix(tint, vec3(.45, .62, .9), nAmt);

  vec3 ambient = vec3(.33, .36, .4) + vec3(.23, .25, .28) * up;
  vec3 nightAmb = vec3(.09, .12, .19) * (.7 + .4 * up);
  ambient = mix(ambient, nightAmb, nAmt);
  vec3 color = c * (ambient + sunlit * sunDim * max(0., ndl) * tint * .8);

  // Warm overhead lighting from the hanging Vietnamese bamboo-silk lantern inside the pavilion
  if (pavilionLight.w > .01) {
    vec3 toL = pavilionLight.xyz - p;
    float d = length(toL);
    float lNdl = max(.34, dot(N, toL / max(.01, d)));
    float atten = pavilionLight.w / (1. + d * d * 1.45);
    color += c * vec3(1.62, 1.04, .52) * lNdl * atten;
  }

  vec3 H = normalize(sun + V);
  float spec = pow(abs(dot(N, H)), 30.);
  color += sunlit * sunDim * spec * .24;

  // Warm golden rim glow on hover & click-open
  float rim = pow(1. - max(0., dot(N, V)), 2.0);
  color += uHover * (vec3(.2, .16, .08) + rim * vec3(1.05, .8, .36));

  vec3 hot = max(vec3(0.), color - .86);
  color = min(color, vec3(.86)) + hot / (1. + 2. * hot);
  gl_FragColor = vec4(color, 1.);
}
`;

function makeArtifactMat(sharedUniforms, hoverUniform, lanternUniform) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sharedUniforms,
      uHover: hoverUniform,
      uLanternGlow: lanternUniform,
    },
    vertexShader: artifactVertexShader,
    fragmentShader: commonShaderChunk + artifactFragmentShader,
    side: THREE.DoubleSide,
  });
}

/** Hanging Vietnamese bamboo-ribbed warm silk lantern (đèn lồng mây tre treo giữa chòi). */
function buildPavilionLantern(material) {
  const pivot = new THREE.Group();
  const b = new MeshBuilder();
  const bambooDark = hexToRgb(0x472916);
  const bronze = hexToRgb(0xc29348);
  const tasselRed = hexToRgb(0xa83223);

  b.kind = SurfaceKind.PAVILION;
  b.line(vec3(0, 0, 0), vec3(0, -0.21, 0), 0.005, bronze, 6);
  b.tube([vec3(0, -0.21, 0), vec3(0, -0.232, 0)], [0.056, 0.068], bambooDark, 14, 0, true);
  b.tube([vec3(0, -0.385, 0), vec3(0, -0.405, 0)], [0.064, 0.048], bambooDark, 14, 0, true);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const pts = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const r = 0.062 + 0.042 * Math.sin(t * Math.PI);
      pts.push(vec3(Math.sin(a) * r, -0.22 - t * 0.175, Math.cos(a) * r));
    }
    b.tube(pts, 0.0042, bambooDark, 4);
  }

  b.line(vec3(0, -0.405, 0), vec3(0, -0.49, 0), 0.007, tasselRed, 6, 0.014);

  b.kind = 9;
  b.ball(vec3(0, -0.308, 0), vec3(0.088, 0.086, 0.088), hexToRgb(0xffd786), 16, 10);

  const mesh = b.mesh(material);
  mesh.layers.set(2);
  pivot.add(mesh);
  return pivot;
}

/**
 * 1. Cuộn Thư Cổ (About):
 * Detailed silk-bordered scroll with crimson tie cord, mahogany rollers, brass collars & jade end-beads.
 * On click: floats up toward viewer, tilts face-on, silk cord slips off, and rollers unroll wide in 3D!
 */
function buildScrollArtifact(material) {
  const root = new THREE.Group();
  const parchment = hexToRgb(0xf3e7cc);
  const silkBorder = hexToRgb(0xd9c297);
  const parchmentRoll = hexToRgb(0xe4d4b0);
  const mahogany = hexToRgb(0x632417);
  const brass = hexToRgb(0xd9aa4c);
  const jade = hexToRgb(0x5d8b79);
  const ink = hexToRgb(0x282d33);
  const sealRed = hexToRgb(0xb83223);

  // Center unrolling parchment sheet (scales smoothly wider on X during unroll!)
  const sheetB = new MeshBuilder();
  sheetB.kind = SurfaceKind.PAVILION;
  sheetB.box(vec3(0, 0.008, 0), 0.115, 0.005, 0.112, silkBorder);
  sheetB.box(vec3(0, 0.011, 0), 0.106, 0.003, 0.094, parchment);
  // Stylized vertical ink calligraphy strokes & tiny vermilion stamp on the scroll
  for (let col = 0; col < 5; col++) {
    const x = -0.036 + col * 0.018;
    sheetB.box(vec3(x, 0.0135, col % 2 ? -0.006 : 0.004), 0.0045, 0.0018, 0.056 - col * 0.004, ink);
  }
  sheetB.box(vec3(-0.042, 0.0138, 0.032), 0.009, 0.002, 0.009, sealRed);
  const sheetMesh = sheetB.mesh(material);

  // Crimson silk tie ribbon around closed scroll (scales/slips away on open)
  const ribbonB = new MeshBuilder();
  ribbonB.kind = SurfaceKind.PAVILION;
  ribbonB.box(vec3(0, 0.014, 0), 0.12, 0.006, 0.014, sealRed);
  ribbonB.ball(vec3(0, 0.019, 0), vec3(0.01, 0.007, 0.01), brass, 8, 6);
  const ribbonMesh = ribbonB.mesh(material);

  const buildRoller = () => {
    const rb = new MeshBuilder();
    rb.kind = SurfaceKind.PAVILION;
    // Centered at local y = 0 so the roller spins cleanly around its own wooden shaft axis while unrolling!
    rb.line(vec3(0, 0, -0.058), vec3(0, 0, 0.058), 0.0165, parchmentRoll, 14);
    rb.line(vec3(0, 0, -0.072), vec3(0, 0, 0.072), 0.0085, mahogany, 10);
    // Brass collars + jade finial beads at both ends
    for (const s of [-1, 1]) {
      rb.tube([vec3(0, 0, s * 0.062), vec3(0, 0, s * 0.07)], [0.011, 0.011], brass, 10, 0, true);
      rb.ball(vec3(0, 0, s * 0.076), vec3(0.009, 0.009, 0.009), jade, 10, 8);
    }
    const m = rb.mesh(material);
    m.position.y = 0.017;
    return m;
  };

  const leftRoller = buildRoller();
  const rightRoller = buildRoller();
  leftRoller.position.x = -0.056;
  rightRoller.position.x = 0.056;

  root.add(sheetMesh, ribbonMesh, leftRoller, rightRoller);
  return { root, parts: { sheetMesh, ribbonMesh, leftRoller, rightRoller } };
}

/**
 * 2. Sách Cổ & Bút Nghiên (Projects):
 * Articulated hardcover book with HINGED top cover (`coverPivot`) that physically flips open 148° on click,
 * revealing lined cream pages & crimson silk bookmark, paired with slate inkstone, ceramic rest & lifting brush!
 */
function buildProjectsArtifact(material) {
  const root = new THREE.Group();
  const coverBlue = hexToRgb(0x213a58);
  const coverTrim = hexToRgb(0x182b42);
  const pagesCream = hexToRgb(0xf4ecd8);
  const brass = hexToRgb(0xd6a94e);
  const ribbonRed = hexToRgb(0xbd3527);
  const slateInk = hexToRgb(0x282d33);
  const inkPool = hexToRgb(0x111519);
  const bamboo = hexToRgb(0xb29156);
  const brushTip = hexToRgb(0x1c2024);
  const ceramicRest = hexToRgb(0x5b8273);

  // Articulated book group (lifts & tilts toward camera on click!)
  const bookPivot = new THREE.Group();
  bookPivot.position.set(-0.024, 0, 0);
  bookPivot.rotation.y = 0.14;

  // Back cover + stitched spine + inner page block
  const baseB = new MeshBuilder();
  baseB.kind = SurfaceKind.PAVILION;
  baseB.box(vec3(0, 0.003, 0), 0.118, 0.005, 0.15, coverTrim);
  baseB.box(vec3(0.003, 0.013, 0), 0.106, 0.017, 0.138, pagesCream);
  // Subtle ink text lines printed on the open inner page!
  for (let row = 0; row < 5; row++) {
    baseB.box(vec3(0.005, 0.0225, -0.042 + row * 0.02), 0.072, 0.0012, 0.0035, hexToRgb(0x3a342c));
  }
  // Left spine edge + crimson silk bookmark
  baseB.box(vec3(-0.056, 0.014, 0), 0.01, 0.024, 0.15, coverBlue);
  baseB.box(vec3(0.008, 0.006, 0.088), 0.013, 0.0025, 0.042, ribbonRed, 0.22);
  const bookBaseMesh = baseB.mesh(material);

  // HINGED FRONT COVER pivoting cleanly around the left spine edge (x = -0.056, y = 0.024)
  const coverPivot = new THREE.Group();
  coverPivot.position.set(-0.056, 0.024, 0);

  const coverB = new MeshBuilder();
  coverB.kind = SurfaceKind.PAVILION;
  coverB.box(vec3(0.058, 0.0025, 0), 0.116, 0.005, 0.15, coverBlue);
  // Cream title slip & 4 brass corner clasps on front cover
  coverB.box(vec3(0.032, 0.0058, -0.015), 0.024, 0.0018, 0.074, pagesCream);
  coverB.box(vec3(0.032, 0.0068, -0.015), 0.004, 0.001, 0.046, hexToRgb(0x222830));
  for (const [cx, cz] of [
    [0.108, 0.068],
    [0.108, -0.068],
  ]) {
    coverB.box(vec3(cx, 0.003, cz), 0.015, 0.007, 0.015, brass);
  }
  // Inner cream endpaper on underside of front cover
  coverB.box(vec3(0.058, -0.0005, 0), 0.106, 0.0015, 0.138, pagesCream);
  const coverMesh = coverB.mesh(material);
  coverPivot.add(coverMesh);

  bookPivot.add(bookBaseMesh, coverPivot);

  // Inkstone & ceramic brush rest resting on the tabletop beside the book
  const deskB = new MeshBuilder();
  deskB.kind = SurfaceKind.PAVILION;
  deskB.box(vec3(0.068, 0.009, 0.014), 0.056, 0.016, 0.08, slateInk, -0.18);
  deskB.box(vec3(0.067, 0.018, 0.007), 0.038, 0.003, 0.05, inkPool, -0.18);
  // Tiny celadon mountain-shaped brush rest (gác bút)
  deskB.ball(vec3(0.066, 0.016, -0.048), vec3(0.02, 0.012, 0.008), ceramicRest, 8, 6);
  const deskMesh = deskB.mesh(material);

  // Independently animated calligraphy brush
  const brushB = new MeshBuilder();
  brushB.kind = SurfaceKind.PAVILION;
  brushB.line(vec3(0, 0, -0.06), vec3(0, 0, 0.056), 0.0055, bamboo, 8, 0.0045);
  brushB.tube([vec3(0, 0, 0.052), vec3(0, 0, 0.062)], [0.0065, 0.006], brass, 8, 0, true);
  brushB.line(vec3(0, 0, 0.062), vec3(0, -0.001, 0.088), 0.0058, brushTip, 8, 0.0012);
  const brushMesh = brushB.mesh(material);
  brushMesh.position.set(0.072, 0.026, 0.014);
  brushMesh.rotation.y = 0.24;

  root.add(bookPivot, deskMesh, brushMesh);
  return { root, parts: { bookPivot, coverPivot, brushMesh } };
}

/**
 * 3. Bộ Trà Đạo (Skills):
 * Raised-rim bamboo tray, Yixing terracotta teapot with waist ring & animated lid,
 * two porcelain cups on saucers, bamboo tea canister, pouring translucent amber tea arc & rising steam!
 */
function buildTeaSetArtifact(material) {
  const root = new THREE.Group();
  const trayWood = hexToRgb(0x52341e);
  const trayRim = hexToRgb(0x3b2313);
  const clayRed = hexToRgb(0x9b4530);
  const clayBand = hexToRgb(0x753020);
  const clayLid = hexToRgb(0xb3553d);
  const cupPorcelain = hexToRgb(0xedf0ea);
  const saucerDark = hexToRgb(0x472d1b);
  const teaAmber = hexToRgb(0xb8862b);
  const canisterWood = hexToRgb(0x7d5834);

  // Raised-rim round wooden tea tray + 2 porcelain teacups on saucers + bamboo tea canister
  const trayB = new MeshBuilder();
  trayB.kind = SurfaceKind.PAVILION;
  trayB.tube([vec3(0, 0, 0), vec3(0, 0.01, 0)], [0.104, 0.108], trayWood, 24, 0.008, true);
  // Raised circular outer gallery rim around tray
  const rimPts = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * TAU;
    rimPts.push(vec3(Math.sin(a) * 0.104, 0.014, Math.cos(a) * 0.104));
  }
  trayB.tube(rimPts, 0.0055, trayRim, 5);

  // Bamboo tea canister (hũ trà) at rear-left of tray
  trayB.tube([vec3(-0.056, 0.01, -0.044), vec3(-0.056, 0.052, -0.044)], [0.022, 0.021], canisterWood, 12, 0.01, true);
  trayB.tube([vec3(-0.056, 0.052, -0.044), vec3(-0.056, 0.06, -0.044)], [0.023, 0.02], trayRim, 12, 0, true);

  // 2 porcelain cups sitting on tiny wooden saucers
  for (const [cx, cz] of [
    [0.054, 0.036],
    [-0.006, 0.062],
  ]) {
    trayB.tube([vec3(cx, 0.01, cz), vec3(cx, 0.014, cz)], [0.022, 0.024], saucerDark, 12, 0, true);
    trayB.tube([vec3(cx, 0.014, cz), vec3(cx, 0.037, cz)], [0.014, 0.021], cupPorcelain, 14, 0, true);
    trayB.tube([vec3(cx, 0.034, cz), vec3(cx, 0.037, cz)], [0.017, 0.017], teaAmber, 12, 0, true);
  }
  const trayMesh = trayB.mesh(material);

  // Articulated teapot pivot (lifts & tilts to pour into the front teacup!)
  const potPivot = new THREE.Group();
  potPivot.position.set(-0.016, 0.047, -0.01);

  const potB = new MeshBuilder();
  potB.kind = SurfaceKind.PAVILION;
  potB.ball(vec3(0, 0, 0), vec3(0.046, 0.038, 0.046), clayRed, 18, 10);
  potB.tube([vec3(0, -0.003, 0), vec3(0, 0.004, 0)], [0.047, 0.047], clayBand, 18, 0, false);
  potB.tube([vec3(0.036, -0.004, 0.012), vec3(0.064, 0.014, 0.022), vec3(0.076, 0.03, 0.026)], [0.012, 0.0085, 0.0055], clayRed, 8, 0, true);
  potB.tube([vec3(-0.036, 0.018, -0.01), vec3(-0.068, 0.015, -0.016), vec3(-0.064, -0.012, -0.014), vec3(-0.034, -0.016, -0.008)], 0.006, clayRed, 6);
  const potMesh = potB.mesh(material);

  const lidB = new MeshBuilder();
  lidB.kind = SurfaceKind.PAVILION;
  lidB.ball(vec3(0, 0.035, 0), vec3(0.027, 0.011, 0.027), clayLid, 14, 6);
  lidB.ball(vec3(0, 0.049, 0), vec3(0.009, 0.009, 0.009), clayLid, 10, 6);
  const lidMesh = lidB.mesh(material);
  potPivot.add(potMesh, lidMesh);

  // Dynamic parabolic amber tea stream (rebuilt smoothly each frame from exact live spout tip -> teacup surface!)
  const STREAM_SEGS = 12;
  const STREAM_SIDES = 6;
  const streamVertCount = (STREAM_SEGS + 1) * STREAM_SIDES;
  const streamPositions = new Float32Array(streamVertCount * 3);
  const streamIndices = [];
  for (let i = 0; i < STREAM_SEGS; i++) {
    for (let j = 0; j < STREAM_SIDES; j++) {
      const nj = (j + 1) % STREAM_SIDES;
      const a = i * STREAM_SIDES + j;
      const b = i * STREAM_SIDES + nj;
      const c = (i + 1) * STREAM_SIDES + nj;
      const d = (i + 1) * STREAM_SIDES + j;
      streamIndices.push(a, b, c, a, c, d);
    }
  }
  const pourGeo = new THREE.BufferGeometry();
  pourGeo.setAttribute('position', new THREE.BufferAttribute(streamPositions, 3));
  pourGeo.setIndex(streamIndices);
  const pourMat = new THREE.MeshBasicMaterial({
    color: 0xd8962e,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const teaStream = new THREE.Mesh(pourGeo, pourMat);
  teaStream.frustumCulled = false;
  teaStream.layers.set(2);

  // Delicate expanding amber ripple ring on the teacup surface where the tea stream lands
  const cupRipple = new THREE.Mesh(
    new THREE.RingGeometry(0.004, 0.011, 16),
    new THREE.MeshBasicMaterial({
      color: 0xe6b44c,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  cupRipple.rotation.x = -Math.PI / 2;
  cupRipple.position.set(0.054, 0.0385, 0.036);
  cupRipple.layers.set(2);

  // 4 curling translucent steam wisps rising genuinely from the hot teacup
  const steamWisps = [];
  const steamGeo = new THREE.SphereGeometry(0.013, 8, 6);
  for (let i = 0; i < 4; i++) {
    const sm = new THREE.Mesh(
      steamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf9f5eb,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    sm.layers.set(2);
    root.add(sm);
    steamWisps.push(sm);
  }

  root.add(trayMesh, potPivot, teaStream, cupRipple);
  return { root, parts: { potPivot, lidMesh, teaStream, cupRipple, steamWisps, streamSegs: STREAM_SEGS, streamSides: STREAM_SIDES } };
}

/**
 * 4. Phong Thư & Ấn Triện (Contact):
 * Articulated wax-sealed envelope with HINGED triangular flap (`flapPivot`) + sliding inner letter card (`letterCard`)!
 * On click: floats up toward camera, flap physically flips wide open, and inner cream letter slides half-out!
 */
function buildContactArtifact(material) {
  const root = new THREE.Group();
  const ivory = hexToRgb(0xf6efe0);
  const ivoryFold = hexToRgb(0xe8dec6);
  const letterCream = hexToRgb(0xfcf7eb);
  const waxRed = hexToRgb(0xc63226);
  const sealJade = hexToRgb(0x5b8575);
  const goldTrim = hexToRgb(0xd4a448);

  const envPivot = new THREE.Group();
  envPivot.position.set(-0.012, 0, 0);
  envPivot.rotation.y = -0.22;

  // Hollow envelope pocket: back panel (y=0.0012), side/bottom walls, front pocket panel (y=0.0086)
  // leaving a real open slot at the top (-Z) so the inner letter slides cleanly out without ever clipping!
  const bodyB = new MeshBuilder();
  bodyB.kind = SurfaceKind.PAVILION;
  bodyB.box(vec3(0, 0.0014, 0), 0.126, 0.0022, 0.086, ivoryFold); // bottom/back sheet
  bodyB.box(vec3(0, 0.0084, 0.002), 0.126, 0.002, 0.082, ivory); // front pocket sheet
  bodyB.box(vec3(-0.061, 0.005, 0), 0.004, 0.0072, 0.086, ivoryFold); // left sealed edge
  bodyB.box(vec3(0.061, 0.005, 0), 0.004, 0.0072, 0.086, ivoryFold); // right sealed edge
  bodyB.box(vec3(0, 0.005, 0.041), 0.126, 0.0072, 0.004, ivoryFold); // bottom sealed edge
  bodyB.box(vec3(0, 0.0098, 0.039), 0.126, 0.0016, 0.005, goldTrim); // delicate gold footer trim
  const envBodyMesh = bodyB.mesh(material);

  // Inner cream letter card nestled completely inside the hollow pocket (y = 0.0048);
  // stays hidden inside until the flap flips wide open, then slides cleanly out along -Z!
  const letterB = new MeshBuilder();
  letterB.kind = SurfaceKind.PAVILION;
  letterB.box(vec3(0, 0, 0), 0.106, 0.0018, 0.068, letterCream);
  for (let row = 0; row < 3; row++) {
    letterB.box(vec3(0, 0.0011, -0.015 + row * 0.015), 0.07, 0.0006, 0.0026, hexToRgb(0x4a3b2e));
  }
  const letterCard = letterB.mesh(material);
  letterCard.position.set(0, 0.0048, 0.003);
  letterCard.visible = false;

  // HINGED TRIANGULAR ENVELOPE FLAP pivoting along the top crease (z = -0.043, y = 0.0098)
  const flapPivot = new THREE.Group();
  flapPivot.position.set(0, 0.0098, -0.043);

  const flapB = new MeshBuilder();
  flapB.kind = SurfaceKind.PAVILION;
  // Double-sided triangular flap with subtle thickness so both inner & outer faces stay crisp when opened 152°
  const topL = flapB.vert(vec3(-0.062, 0.0018, 0), vec3(0, 1, 0), ivoryFold);
  const topR = flapB.vert(vec3(0.062, 0.0018, 0), vec3(0, 1, 0), ivoryFold);
  const topTip = flapB.vert(vec3(0, 0.0018, 0.052), vec3(0, 1, 0), ivoryFold);
  flapB.tri(topL, topTip, topR);
  const botL = flapB.vert(vec3(-0.062, 0.0, 0), vec3(0, -1, 0), letterCream);
  const botR = flapB.vert(vec3(0.062, 0.0, 0), vec3(0, -1, 0), letterCream);
  const botTip = flapB.vert(vec3(0, 0.0, 0.052), vec3(0, -1, 0), letterCream);
  flapB.tri(botL, botR, botTip);
  // Delicate gold crease edges framing the triangular flap
  flapB.line(vec3(-0.062, 0.0022, 0), vec3(0, 0.0022, 0.052), 0.0014, goldTrim, 5);
  flapB.line(vec3(0.062, 0.0022, 0), vec3(0, 0.0022, 0.052), 0.0014, goldTrim, 5);
  // Sculpted vermilion wax seal medallion mounted cleanly on the flap tip!
  flapB.tube([vec3(0, 0.0018, 0.047), vec3(0, 0.0072, 0.047)], [0.0155, 0.0145], waxRed, 16, 0, true);
  flapB.ball(vec3(0, 0.0076, 0.047), vec3(0.0065, 0.0022, 0.0065), hexToRgb(0xe86655), 8, 4);
  const flapMesh = flapB.mesh(material);
  flapPivot.add(flapMesh);

  envPivot.add(envBodyMesh, letterCard, flapPivot);

  // Cinnabar ink pad box resting on table
  const padB = new MeshBuilder();
  padB.kind = SurfaceKind.PAVILION;
  padB.tube([vec3(0.07, 0, -0.036), vec3(0.07, 0.013, -0.036)], [0.023, 0.023], hexToRgb(0xdfd9cc), 16, 0, true);
  padB.tube([vec3(0.07, 0.013, -0.036), vec3(0.07, 0.0155, -0.036)], [0.017, 0.017], waxRed, 14, 0, true);
  const padMesh = padB.mesh(material);

  // Carved jade chop seal (ấn triện) beside the envelope
  const sealB = new MeshBuilder();
  sealB.kind = SurfaceKind.PAVILION;
  sealB.box(vec3(0, 0.024, 0), 0.026, 0.046, 0.026, sealJade, 0.35);
  sealB.ball(vec3(0, 0.052, 0), vec3(0.011, 0.013, 0.011), scaleRgb(sealJade, 1.15), 10, 6);
  const sealMesh = sealB.mesh(material);
  sealMesh.position.set(0.07, 0, 0.014);

  root.add(envPivot, padMesh, sealMesh);
  return { root, parts: { envPivot, flapPivot, letterCard, sealMesh } };
}

/**
 * 5. Đàn Nguyệt (Đàn Kìm — traditional Vietnamese moon lute) leaning gracefully
 * against the rear-right ironwood column inside the pavilion (100% clear of the balustrade!).
 * Features round paulownia moon body, dark rosewood rim, raised bamboo frets,
 * curved pegbox with twin wooden tuning pegs, silk tassel & subtle acoustic shimmer rings.
 */
function buildDanNguyetArtifact(material) {
  const root = new THREE.Group();
  const rosewood = hexToRgb(0x4a2214);
  const darkWood = hexToRgb(0x2e160d);
  const moonFace = hexToRgb(0xd4b078);
  const moonTrim = hexToRgb(0x6c361f);
  const ivoryFret = hexToRgb(0xefe6d0);
  const silkString = hexToRgb(0xe8cf86);
  const tasselRed = hexToRgb(0xb03224);

  // Entire lute leans gently backward (~14°) against the ironwood pillar so its round base rests on the stone floor
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.135, 0);
  bodyPivot.rotation.x = -0.22;

  const b = new MeshBuilder();
  b.kind = SurfaceKind.PAVILION;

  // 1. Iconic full-moon circular wooden soundbox (diameter ~0.25m, thickness ~0.044m) facing +Z
  const rimSegs = 22;
  const frontPts = [];
  const backPts = [];
  const rad = 0.122;
  const halfT = 0.022;
  for (let i = 0; i <= rimSegs; i++) {
    const a = (i / rimSegs) * TAU;
    frontPts.push(vec3(Math.cos(a) * rad, Math.sin(a) * rad, halfT));
    backPts.push(vec3(Math.cos(a) * rad, Math.sin(a) * rad, -halfT));
  }
  // Soundbox cylindrical wall & front/back faces
  const fCenter = b.vert(vec3(0, 0, halfT + 0.003), vec3(0, 0, 1), scaleRgb(moonFace, 1.05));
  const bCenter = b.vert(vec3(0, 0, -halfT - 0.002), vec3(0, 0, -1), rosewood);
  const fRing = [];
  const bRing = [];
  for (let i = 0; i <= rimSegs; i++) {
    const a = (i / rimSegs) * TAU;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    fRing.push(b.vert(frontPts[i], vec3(0, 0, 1), moonFace));
    bRing.push(b.vert(backPts[i], vec3(0, 0, -1), rosewood));
    if (i > 0) {
      b.tri(fCenter, fRing[i - 1], fRing[i]);
      b.tri(bCenter, bRing[i], bRing[i - 1]);
      // Side rim quad
      const s0 = b.vert(frontPts[i - 1], vec3(nx, ny, 0), rosewood);
      const s1 = b.vert(frontPts[i], vec3(nx, ny, 0), rosewood);
      const s2 = b.vert(backPts[i], vec3(nx, ny, 0), darkWood);
      const s3 = b.vert(backPts[i - 1], vec3(nx, ny, 0), darkWood);
      b.quad(s0, s3, s2, s1);
    }
  }
  // Rosewood binding rings around the moon face & carved wooden tailpiece bridge (ngựa đàn)
  b.tube(frontPts, 0.0065, moonTrim, 5);
  b.box(vec3(0, -0.055, halfT + 0.008), 0.056, 0.014, 0.014, darkWood);
  // Subtle decorative pearl coin rosette at center of soundboard
  b.ball(vec3(0, 0.015, halfT + 0.004), vec3(0.014, 0.014, 0.003), ivoryFret, 10, 4);

  // 2. Slender long Vietnamese neck (cần đàn) rising smoothly from top of moon body (y = 0.11 -> 0.56)
  b.box(vec3(0, 0.335, 0.002), 0.028, 0.45, 0.022, rosewood);

  // 8 characteristic raised bamboo/ivory frets (phím đàn cao) along neck & upper moon face
  for (let f = 0; f < 8; f++) {
    const fy = 0.065 + f * 0.056;
    b.box(vec3(0, fy, halfT + (fy > 0.115 ? -0.005 : 0.006)), 0.032, 0.0055, 0.014, ivoryFret);
  }

  // 3. Curved carved pegbox finial (đầu đàn uốn cong) + 2 traditional wooden tuning pegs (trục đàn)
  b.tube(
    [vec3(0, 0.55, 0.002), vec3(0, 0.61, -0.008), vec3(0, 0.655, -0.035), vec3(0, 0.64, -0.062)],
    [0.016, 0.015, 0.013, 0.009],
    darkWood,
    7,
    0.01,
    true
  );
  // Twin tuning pegs sticking out left & right
  b.line(vec3(-0.058, 0.575, -0.005), vec3(0.018, 0.575, -0.005), 0.0065, darkWood, 6);
  b.ball(vec3(-0.062, 0.575, -0.005), vec3(0.01, 0.01, 0.01), ivoryFret, 6, 4);
  b.line(vec3(-0.018, 0.605, -0.01), vec3(0.058, 0.605, -0.01), 0.0065, darkWood, 6);
  b.ball(vec3(0.062, 0.605, -0.01), vec3(0.01, 0.01, 0.01), ivoryFret, 6, 4);

  // Vermilion silk tassel hanging gently from the scroll finial
  b.line(vec3(0, 0.635, -0.056), vec3(0.012, 0.52, -0.052), 0.0045, tasselRed, 5, 0.008);

  // 4. Two gleaming silk strings running from bridge up over frets to the pegbox
  for (const sx of [-0.0065, 0.0065]) {
    b.line(vec3(sx, -0.055, halfT + 0.013), vec3(sx, 0.58, 0.017), 0.0014, silkString, 4);
  }

  const luteMesh = b.mesh(material);
  bodyPivot.add(luteMesh);

  // Warm floating golden acoustic rings radiating softly from the moon soundbox when played
  const noteRings = [];
  const ringGeo = new THREE.TorusGeometry(0.068, 0.003, 6, 24);
  for (let i = 0; i < 3; i++) {
    const rm = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf4cf76,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    rm.layers.set(2);
    bodyPivot.add(rm);
    noteRings.push(rm);
  }

  root.add(bodyPivot);
  return { root, parts: { bodyPivot, noteRings } };
}

// Compute pavilion-local world position aligned with `pavYaw = 0.08` from `pavilion.js`
const PAV_YAW = 0.08;
const atPavilionFloor = (lx, lz) =>
  vec3(lx, 0.085, lz).applyAxisAngle(vec3(0, 1, 0), PAV_YAW).add(PAVILION_ORIGIN);

const ARTIFACT_DEFS = [
  { id: 'about', label: 'Cuộn Thư', subtitle: 'Giới thiệu', offset: vec3(-0.145, 0, -0.095), yaw: 0.24, build: buildScrollArtifact },
  { id: 'projects', label: 'Bút Nghiên', subtitle: 'Dự án', offset: vec3(0.115, 0, -0.105), yaw: -0.18, build: buildProjectsArtifact },
  { id: 'skills', label: 'Trà Đạo', subtitle: 'Kỹ năng', offset: vec3(0.145, 0, 0.11), yaw: -0.35, build: buildTeaSetArtifact },
  { id: 'contact', label: 'Phong Thư', subtitle: 'Liên hệ', offset: vec3(-0.135, 0, 0.115), yaw: 0.32, build: buildContactArtifact },
  {
    id: 'zither',
    label: 'Đàn Nguyệt',
    subtitle: 'Gảy làn điệu dân gian',
    // Leaning cleanly against the rear-right ironwood pillar (+0.68, -0.68): 100% inside pavilion & clear of rails!
    worldPos: atPavilionFloor(0.51, -0.49),
    hitRadius: 0.22,
    hitYOffset: 0.34,
    tooltipYOffset: 0.62,
    yaw: -0.68,
    build: buildDanNguyetArtifact,
  },
];

/**
 * Create the hanging bamboo-silk pavilion lantern + 4 richly detailed, articulated 3D Portfolio artifacts.
 * Supports smooth hover previews AND dramatic click-to-open 3D animations (`setActiveArtifact(id)`):
 *  - Cuộn Thư: floats up & unrolls wide
 *  - Bút Nghiên: book lifts & flips its hinged cover 148° open
 *  - Trà Đạo: teapot lifts & pours translucent amber tea + steam
 *  - Phong Thư: floats up, flips its triangular wax-sealed flap open & slides the letter out
 */
export function createTableArtifacts(sharedUniforms) {
  const group = new THREE.Group();
  const entries = [];
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const projVec = vec3();

  const lanternGlowUniform = { value: 0.55 };
  const lanternHoverUniform = { value: 0 };
  const lanternMat = makeArtifactMat(sharedUniforms, lanternHoverUniform, lanternGlowUniform);
  const lanternPivot = buildPavilionLantern(lanternMat);
  lanternPivot.position.copy(PAVILION_ORIGIN).add(vec3(0, 1.38, 0));
  group.add(lanternPivot);

  for (const def of ARTIFACT_DEFS) {
    const hoverUniform = { value: 0 };
    const mat = makeArtifactMat(sharedUniforms, hoverUniform, lanternGlowUniform);
    const { root, parts } = def.build(mat);
    if (def.worldPos) {
      root.position.copy(def.worldPos);
    } else {
      root.position.copy(TABLE_CENTER).add(def.offset);
    }
    root.rotation.y = def.yaw;
    root.traverse((obj) => obj.layers.set(2));
    group.add(root);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(def.hitRadius ?? 0.09, 8, 6),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitSphere.position.copy(root.position).add(vec3(0, def.hitYOffset ?? 0.032, 0));
    hitSphere.userData.artifactId = def.id;
    group.add(hitSphere);

    entries.push({
      ...def,
      root,
      basePos: root.position.clone(),
      baseYaw: def.yaw,
      parts,
      hitMesh: hitSphere,
      hoverUniform,
      openVal: 0,
    });
  }

  const hitMeshes = entries.map((e) => e.hitMesh);
  const lanternWorld = vec3();
  let activeArtifactId = null;
  let zitherPlayEnergy = 0;

  function setActiveArtifact(id) {
    activeArtifactId = id;
  }

  function triggerZitherStrum(strength = 1.0) {
    zitherPlayEnergy = Math.max(zitherPlayEnergy, strength);
  }

  function pick(clientX, clientY, camera) {
    ndc.set((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    if (!hits.length) return null;
    const id = hits[0].object.userData.artifactId;
    const entry = entries.find((e) => e.id === id);
    if (!entry) return null;

    projVec.copy(entry.root.position).add(vec3(0, entry.tooltipYOffset ?? 0.12, 0)).project(camera);
    return {
      id: entry.id,
      label: entry.label,
      subtitle: entry.subtitle,
      screenX: (projVec.x * 0.5 + 0.5) * innerWidth,
      screenY: (-projVec.y * 0.5 + 0.5) * innerHeight,
    };
  }

  function update(time, dt, hoveredId, insidePavilion = false) {
    const season = sharedUniforms.season.value;
    const weather = sharedUniforms.weather.value;
    const wind = weather.y;
    const rain = weather.x;

    // 1. Gently sway the hanging interior bamboo-silk lantern & broadcast its warm point light
    lanternPivot.rotation.z = Math.sin(time * (1.7 + wind * 1.6)) * (0.045 + wind * 0.14);
    lanternPivot.rotation.x = Math.cos(time * (1.4 + wind * 1.3) + 0.8) * (0.03 + wind * 0.09);

    const flicker = 0.94 + 0.06 * Math.sin(time * 8.4) * Math.cos(time * 5.7);
    const nightAmt = sharedUniforms.night?.value?.x ?? 0;
    const targetGlow =
      (0.38 + (insidePavilion ? 0.34 : 0) + season.z * 0.32 + season.w * 0.56 + rain * 0.42 + nightAmt * 1.25) * flicker;
    lanternGlowUniform.value = lerp(lanternGlowUniform.value, targetGlow, 1 - Math.exp(-dt * 5));

    lanternPivot.updateMatrixWorld(true);
    lanternWorld.set(0, -0.308, 0).applyMatrix4(lanternPivot.matrixWorld);
    sharedUniforms.pavilionLight.value.set(
      lanternWorld.x,
      lanternWorld.y,
      lanternWorld.z,
      lanternGlowUniform.value
    );

    // 2. Per-artifact hover previews + dramatic click-to-open 3D choreography!
    for (const entry of entries) {
      const isActive = entry.id === activeArtifactId;
      const isHover = entry.id === hoveredId || isActive;
      const h = (entry.hoverUniform.value = lerp(entry.hoverUniform.value, isHover ? 1 : 0, 1 - Math.exp(-dt * 11)));
      const o = (entry.openVal = lerp(entry.openVal, isActive ? 1 : 0, 1 - Math.exp(-dt * (isActive ? 7.5 : 8.5))));
      const oEase = smoothstep(0, 1, o);
      const { root, basePos, baseYaw, parts } = entry;

      if (entry.id === 'about') {
        // Cuộn Thư: floats up toward viewer, silk tie slips off, and rollers spin & unroll seamlessly connected to the sheet!
        const lift = h * 0.022 + oEase * 0.135;
        const spread = h * 0.016 + oEase * 0.072;
        const rollerX = 0.056 + spread;
        root.position.set(
          lerp(basePos.x, TABLE_CENTER.x - 0.02, oEase * 0.55),
          basePos.y + lift + (h > 0.05 ? Math.sin(time * 3.1) * 0.004 * h : 0),
          lerp(basePos.z, TABLE_CENTER.z + 0.14, oEase * 0.55)
        );
        root.rotation.set(h * 0.14 + oEase * 0.62, lerp(baseYaw, 0.05, oEase), 0);
        // Exact mathematical match: sheet spans seamlessly into both roller cores at every frame (zero detachment!)
        parts.leftRoller.position.x = -rollerX;
        parts.rightRoller.position.x = rollerX;
        parts.leftRoller.rotation.z = spread * 46;
        parts.rightRoller.rotation.z = -spread * 46;
        parts.sheetMesh.scale.x = (rollerX * 2 + 0.008) / 0.115;
        parts.ribbonMesh.scale.setScalar(Math.max(0.001, 1 - oEase * 2.6));
      } else if (entry.id === 'projects') {
        // Sách Cổ & Bút Nghiên: book lifts toward camera and its HINGED FRONT COVER flips open 148°!
        parts.bookPivot.position.set(
          lerp(-0.024, -0.04, oEase),
          h * 0.012 + oEase * 0.115,
          lerp(0, 0.12, oEase)
        );
        parts.bookPivot.rotation.set(oEase * 0.54, lerp(0.14, -0.04, oEase), 0);
        parts.coverPivot.rotation.z = h * 0.34 + oEase * 2.24; // Smooth physical hinge open (0° -> ~148°!)

        // Calligraphy brush rises gracefully off the inkstone and traces a gentle stroke
        parts.brushMesh.position.set(
          0.072 - h * 0.02 + Math.sin(time * 3.6) * 0.008 * h,
          0.026 + h * 0.052 + oEase * 0.03 + Math.cos(time * 3.6) * 0.005 * h,
          0.014 + h * 0.012
        );
        parts.brushMesh.rotation.x = -h * 0.85 + Math.sin(time * 4.1) * 0.1 * h;
        parts.brushMesh.rotation.z = h * 0.24;
      } else if (entry.id === 'skills') {
        // Bộ Trà Đạo (physically exact pouring arc):
        // Stage 1 (0..0.45): Teapot lifts gracefully and glides so its spout aligns directly over the front teacup.
        // Stage 2 (0.28..1.0): Teapot tilts 36°, and a curved ballistic amber tea stream emerges from the EXACT live spout tip into the cup center!
        const liftEase = smoothstep(0.0, 0.55, oEase);
        const tiltEase = smoothstep(0.18, 0.92, oEase);
        const pourFlow = smoothstep(0.36, 0.82, oEase);

        // Position teapot so that when tilted -0.62 rad around Z, local spout tip (0.076, 0.030, 0.026) lands right above teacup (0.054, 0.036, 0.036)!
        const potX = lerp(-0.016, -0.028, liftEase);
        const potY = 0.047 + h * 0.014 * (1 - liftEase) + liftEase * 0.075;
        const potZ = lerp(-0.01, 0.01, liftEase);
        const tiltZ = -(h * 0.12 * (1 - liftEase) + tiltEase * 0.62 + 0.025 * Math.sin(time * 3.0) * h * (1 - liftEase));

        parts.potPivot.position.set(potX, potY, potZ);
        parts.potPivot.rotation.z = tiltZ;

        // Lid simmers gently on hover, then sits firmly seated while pouring so it never floats off!
        const simmer = h * (1 - liftEase);
        parts.lidMesh.position.y = simmer * (0.005 + 0.003 * Math.abs(Math.sin(time * 7.5)));
        parts.lidMesh.rotation.z = simmer * 0.06 * Math.sin(time * 7.5);

        // Compute EXACT live spout tip in tray space from local (0.076, 0.030, 0.026) rotated by tiltZ
        const cosZ = Math.cos(tiltZ);
        const sinZ = Math.sin(tiltZ);
        const sx = potX + (0.076 * cosZ - 0.030 * sinZ);
        const sy = potY + (0.076 * sinZ + 0.030 * cosZ);
        const sz = potZ + 0.026;

        // Exact teacup liquid center
        const ex = 0.054;
        const ey = 0.0355;
        const ez = 0.036;

        // Quadratic Bezier control point extending slightly outward along the tilted spout axis before gravity bends it down
        const cx = sx + (ex - sx) * 0.65 + 0.006;
        const cy = sy - (sy - ey) * 0.14;
        const cz = (sz + ez) * 0.5;

        const posAttr = parts.teaStream.geometry.attributes.position;
        const arr = posAttr.array;
        const segs = parts.streamSegs;
        const sides = parts.streamSides;

        if (pourFlow > 0.01) {
          for (let i = 0; i <= segs; i++) {
            const u = (i / segs) * pourFlow;
            const omt = 1 - u;
            // Point on parabolic gravity arc
            const px = omt * omt * sx + 2 * omt * u * cx + u * u * ex;
            const py = omt * omt * sy + 2 * omt * u * cy + u * u * ey;
            const pz = omt * omt * sz + 2 * omt * u * cz + u * u * ez;
            // Subtle organic stream shimmer & natural thinning as velocity accelerates downward
            const flutter = Math.sin(time * 24 - u * 10) * 0.00045 * u;
            const rad = lerp(0.0034, 0.0023, u) * (0.85 + 0.15 * Math.sin(time * 18 - u * 7));

            for (let j = 0; j < sides; j++) {
              const a = (j / sides) * TAU;
              const idx = (i * sides + j) * 3;
              arr[idx] = px + Math.cos(a) * rad + flutter;
              arr[idx + 1] = py;
              arr[idx + 2] = pz + Math.sin(a) * rad;
            }
          }
          posAttr.needsUpdate = true;
          parts.teaStream.visible = true;
          parts.teaStream.material.opacity = smoothstep(0.02, 0.35, pourFlow) * 0.84;
        } else {
          parts.teaStream.visible = false;
          parts.teaStream.material.opacity = 0;
        }

        // Expanding amber surface ripple inside the teacup once the poured stream reaches the surface
        const hitCup = smoothstep(0.78, 1.0, pourFlow);
        if (hitCup > 0.01) {
          const rCycle = (time * 2.2) % 1;
          parts.cupRipple.visible = true;
          parts.cupRipple.scale.setScalar(0.35 + rCycle * 1.15);
          parts.cupRipple.material.opacity = hitCup * Math.sin(rCycle * Math.PI) * 0.72;
        } else {
          parts.cupRipple.visible = false;
          parts.cupRipple.material.opacity = 0;
        }

        // Gentle steam wisps rising directly from the hot front teacup (0.054, 0.040, 0.036)
        parts.steamWisps.forEach((wisp, idx) => {
          const cycle = (time * (0.62 + oEase * 0.35) + idx * 0.25) % 1;
          const steamVis = (0.14 + h * 0.42 + hitCup * 0.45) * Math.sin(cycle * Math.PI);
          wisp.position.set(
            ex + Math.sin(time * 2.4 + idx * 1.8) * 0.012,
            0.042 + cycle * (0.095 + hitCup * 0.05),
            ez + Math.cos(time * 2.1 + idx) * 0.01
          );
          wisp.scale.setScalar(0.5 + cycle * (0.95 + hitCup * 0.45));
          wisp.material.opacity = steamVis * 0.42;
        });
      } else if (entry.id === 'contact') {
        // Phong Thư (2-stage realistic physics):
        // Stage 1: Envelope lifts and hinged wax-sealed flap flips wide open (164°).
        // Stage 2: ONLY AFTER the flap clears the slot does the inner letter glide cleanly out along -Z!
        parts.envPivot.position.set(
          lerp(-0.012, 0.04, oEase),
          h * 0.016 + oEase * 0.12,
          lerp(0, 0.08, oEase)
        );
        parts.envPivot.rotation.set(h * 0.12 + oEase * 0.54, lerp(-0.22, -0.02, oEase), 0);

        const flapOpen = smoothstep(0.0, 0.48, oEase);
        const letterSlide = smoothstep(0.42, 1.0, oEase);
        parts.flapPivot.rotation.x = -(h * 0.26 * (1 - flapOpen) + flapOpen * 2.86);

        parts.letterCard.visible = letterSlide > 0.01;
        // Keeps the letter inside the exact hollow slot height (y = 0.0048) while gliding cleanly out of the -Z mouth!
        parts.letterCard.position.set(0, 0.0048 + smoothstep(0.75, 1.0, letterSlide) * 0.002, 0.003 - letterSlide * 0.072);

        // Jade seal stamp hovers gently beside the envelope
        const press = Math.sin(time * 4.2) * 0.5 + 0.5;
        parts.sealMesh.position.set(
          0.07,
          h * (1 - oEase) * (0.042 - press * 0.018),
          0.014
        );
        parts.sealMesh.rotation.z = h * (1 - oEase) * 0.12 * Math.sin(time * 4.2);
      } else if (entry.id === 'zither') {
        // Đàn Nguyệt: gentle acoustic shimmer & golden concentric rings radiating forward from the moon soundbox!
        zitherPlayEnergy *= Math.exp(-dt * 1.15);
        entry.hoverUniform.value = Math.min(1.0, Math.max(h, zitherPlayEnergy * 0.85));
        const vib = zitherPlayEnergy * 0.0025 * Math.sin(time * 26);
        parts.bodyPivot.position.y = 0.135 + h * 0.008 + vib;
        parts.bodyPivot.rotation.z = zitherPlayEnergy * 0.012 * Math.sin(time * 22);
        parts.noteRings.forEach((ring, idx) => {
          const cycle = (time * 0.8 + idx * 0.33) % 1;
          const active = zitherPlayEnergy > 0.04 ? zitherPlayEnergy : h * 0.35;
          ring.position.set(0, 0.02 + cycle * 0.06, 0.032 + cycle * 0.16);
          ring.scale.setScalar(0.45 + cycle * 1.45);
          ring.material.opacity = active * Math.sin(cycle * Math.PI) * 0.56;
        });
      }
    }
  }

  return { group, pick, update, setActiveArtifact, triggerZitherStrum, entries };
}
