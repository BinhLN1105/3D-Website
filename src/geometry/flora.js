import { TAU, vec3, polar, smoothstep, rand, pick, noise3D, hexToRgb, scaleRgb, mixRgb } from '../core/math.js';
import { MeshBuilder, SurfaceKind } from '../core/MeshBuilder.js';
import { terrainHeight, terrainPoint, distanceToSteps, rockEllipsoids } from './terrain.js';

const WILDFLOWER_PALETTE = [
  16734085,
  16751535,
  16767592,
  16775398,
  16775935,
  15418755,
  16757556,
  15392767,
];

/** Add a single curved grass blade. */
export function addGrassBlade(builder, base, height, angle, rgb) {
  builder.root = base;
  const bend = rand(0.14, 0.84);
  const tipOffset = polar(angle, height * bend, height);
  const halfWidth = polar(angle + 1.57, rand(0.004, 0.013), 0);
  const mid = base.clone().addScaledVector(tipOffset, 0.33);
  mid.y += height * 0.27;

  const normal = polar(angle, 0.7, 0.714);
  const baseRgb = scaleRgb(rgb, 0.37);
  const tipRgb = scaleRgb(rgb, 1.31);

  const v0 = builder.vert(base.clone().sub(halfWidth), normal, baseRgb, 0);
  builder.vert(base.clone().add(halfWidth), normal, baseRgb, 0);
  halfWidth.multiplyScalar(0.66);
  builder.vert(mid.clone().add(halfWidth), normal, rgb, 0.58);
  builder.vert(mid.sub(halfWidth), normal, rgb, 0.58);
  builder.vert(base.clone().add(tipOffset), normal, tipRgb, 1);

  builder.quad(v0, v0 + 1, v0 + 2, v0 + 3);
  builder.tri(v0 + 3, v0 + 2, v0 + 4);
}

/** Add a wildflower or layered floating lotus blossom (`isLotus = true`). */
export function addFlower(builder, base, stemHeight, petalSize, colorHex, isLotus = false) {
  builder.root = base;
  const stemDir = polar(rand(0, TAU), rand(0.08, 0.38) * stemHeight, stemHeight);
  const stemMid = base.clone().addScaledVector(stemDir, 0.51);
  stemMid.x += stemHeight * 0.088;
  const head = base.clone().add(stemDir);

  builder.kind = SurfaceKind.GRASS_STEM;
  builder.tube([base, stemMid, head], [petalSize * 0.083, petalSize * 0.066, petalSize * 0.04], hexToRgb(7903032), 4);

  if (!isLotus) {
    for (let i = 0; i < 3; i++) {
      const a = rand(0, TAU);
      const pos = stemMid.clone().lerp(base, rand(-0.35, 0.89));
      builder.leaf(pos, polar(a, stemHeight * 0.24, stemHeight * 0.27), polar(a + 1.57, stemHeight * 0.054), hexToRgb(5079848), hexToRgb(10073399));
    }
  }

  builder.kind = SurfaceKind.FLOWER;
  const petalCount = isLotus ? 21 : pick([5, 6, 8]);
  const basePetalRgb = hexToRgb(colorHex, 0.94);
  const tipPetalRgb = mixRgb(hexToRgb(colorHex, 1.22), hexToRgb(16777215), 0.26);
  const tiltX = rand(-0.46, 0.46);
  const tiltZ = rand(-0.44, 0.47);

  for (let i = 0; i < petalCount; i++) {
    const angle = (i * TAU) / (isLotus ? 7 : petalCount) + 0.33 * (i / 7);
    const petalVec = polar(angle, petalSize * rand(0.84, 1.14), petalSize * rand(0.21, 0.59));

    if (isLotus) {
      const ring = Math.floor(i / 7);
      petalVec.multiplyScalar(1 - ring * 0.27);
      petalVec.y = petalSize * (0.44 + ring * 0.43) * rand(0.86, 1.14);
    } else {
      petalVec.y += petalVec.x * tiltX + petalVec.z * tiltZ;
    }

    const sideVec = polar(angle + 1.571, petalSize * (isLotus ? 0.303 : 0.358));
    const petalBase = head.clone().addScaledVector(petalVec, -0.065);

    if (isLotus) {
      const mid = petalBase.clone().addScaledVector(petalVec, 0.6);
      mid.y -= petalSize * 0.12;
      const normal = polar(angle, -0.69, 0.72);
      const v0 = builder.vert(petalBase, normal, hexToRgb(16772536));
      builder.vert(mid.clone().add(sideVec), normal, tipPetalRgb, 0.5);
      builder.vert(petalBase.clone().add(petalVec), normal, basePetalRgb, 1);
      builder.vert(mid.clone().sub(sideVec), normal, tipPetalRgb, 0.5);
      mid.y -= petalSize * 0.134;
      builder.vert(mid, normal, tipPetalRgb, 0.5);
      for (let f = 0; f < 4; f++) {
        builder.tri(v0 + f, v0 + ((f + 1) % 4), v0 + 4);
      }
    } else {
      builder.leaf(petalBase, petalVec, sideVec, basePetalRgb, tipPetalRgb, petalSize * 0.126);
    }
  }

  // Golden flower stamen center
  builder.ball(
    head.clone().add(vec3(0, petalSize * 0.15, 0)),
    vec3(0.31, 0.29, 0.31).multiplyScalar(petalSize),
    hexToRgb(16760110, 1.17),
    6,
    3
  );
}

/** Add a notched floating lily / lotus pad on the water surface. */
export function addLotusPad(builder, center, radius) {
  builder.root = center;
  builder.kind = SurfaceKind.LOTUS_PAD;
  const normal = vec3(rand(-0.11, 0.11), 1, rand(-0.1, 0.1)).normalize();
  const startAngle = rand(0, TAU);
  const rgb = hexToRgb(pick([8232511, 9087288, 5802819, 8361780, 9743438]), rand(0.83, 1.23));
  const hub = builder.vert(center, normal, scaleRgb(rgb, 0.76));

  for (let i = 0; i <= 18; i++) {
    const pt = polar(startAngle + (i / 18) * 6, radius * rand(0.94, 1.065));
    pt.y = radius * rand(0.024, 0.139) - pt.dot(normal);
    const v = builder.vert(pt.add(center), normal, scaleRgb(rgb, rand(0.92, 1.12)), 1);
    if (i) builder.tri(hub, v - 1, v);
  }
}

/** Add an arched rock fern cluster (used when clicking boulders to grow moss & ferns). */
export function addFern(builder, origin, size, startAngle, frondCount = 9) {
  const stemRgb = hexToRgb(4351520);
  const leafTipRgb = hexToRgb(10267459);
  builder.kind = SurfaceKind.GRASS_STEM;
  builder.root = origin;

  for (let i = 0; i < frondCount; i++) {
    const angle = startAngle + i * 2.39;
    const len = size * rand(0.62, 1.24);
    const spine = [];
    for (let k = 0; k < 10; k++) {
      const t = k / 9;
      spine.push(origin.clone().add(polar(angle, len * t, len * (1.54 * t - t * t * 1.16))));
    }
    builder.tube(spine, spine.map((_, k) => len * (0.014 - k * 0.001)), stemRgb, 3);

    for (let k = 2; k < 10; k++) {
      const t = k / 9;
      for (const side of [-1, 1]) {
        const pinna = len * (0.056 + 0.114 * Math.sin(3.14 * t));
        builder.leaf(
          spine[k],
          polar(angle + side * 1.06, pinna, pinna * (0.45 - 0.68 * t)),
          polar(angle + side * 2.64, 0.22 * pinna),
          stemRgb,
          leafTipRgb,
          pinna * 0.21
        );
      }
    }
  }
}

/**
 * Build all ground cover and aquatic flora on the island:
 * - Up to 26,600 grass tuft samples (6 blades each) avoiding cove, steps, and boulders
 * - Wildflower meadows
 * - Rosette fern/sedge clumps
 * - Hanging rock vines
 * - Shoreline lotus pads & pink/white lotus blossoms
 */
export function buildFlora() {
  const builder = new MeshBuilder();
  builder.kind = SurfaceKind.GRASS_STEM;

  // Dense island meadow grass
  for (let i = 0; i < 26600; i++) {
    const x = rand(-7.55, 7.43);
    const z = rand(-4.45, 4.73);
    const pt = terrainPoint(x, z, -0.021);

    const inSandyCove = z > 1.65 && x > -2.2 && x < 0.43 && pt.y < 0.136;
    const onPath = distanceToSteps(x, z) < (z < 1.11 ? 0.37 : 0.216);
    const insideBoulder = rockEllipsoids.some(
      ([rx, rz, sx, sz, topY]) => topY > pt.y + 0.06 && ((x - rx) / sx) ** 2 + ((z - rz) / sz) ** 2 < 0.63
    );

    if (inSandyCove || pt.y < 0.006 || pt.y > 1.78 || onPath || insideBoulder) continue;

    const patchNoise = noise3D(x * 2.6, z * 2.6);
    const height = rand(0.095, 0.235) + patchNoise * 0.079;
    const rgb = mixRgb(hexToRgb(6128677), hexToRgb(11843144), smoothstep(-0.7, 0.9, noise3D(x * 1.38, z * 1.38, 2)));
    const baseAngle = rand(0, TAU);

    for (let k = 0; k < 6; k++) {
      const a = k * 2.39 + baseAngle;
      addGrassBlade(builder, pt.clone().add(polar(a, rand(0.006, 0.062))), height * rand(0.41, 1.32), a, scaleRgb(rgb, rand(0.73, 1.13)));
    }
  }

  // Wildflower clusters
  const flowerBeds = [
    [-4.62, 1.8],
    [-5.6, 1.34],
    [-3.1, 2.19],
    [-2, 0.65],
    [-1.37, 1.13],
    [-1.11, 1.45],
    [-0.39, 0.96],
    [0.55, 0.53],
    [1.09, 0.4],
    [1.88, 1.97],
    [3.73, 2.54],
    [4.21, 2.14],
    [4.14, 1.86],
    [3.25, 1.15],
    [3.12, 0.45],
    [5.49, 2.05],
    [6.45, 0],
    [2.59, 3.52],
    [3.45, 3.31],
    [-2.9, 2.8],
  ];
  for (let i = 0; i < 64; i++) {
    flowerBeds.push([rand(-6.9, 6.9), rand(-3.67, 3.89)]);
  }

  for (const [bx, bz] of flowerBeds) {
    const bedColor = pick(WILDFLOWER_PALETTE);
    for (let k = 0; k < rand(8, 22); k++) {
      const angle = rand(0, TAU);
      const dist = rand(0.01, 0.58);
      const pt = terrainPoint(bx + dist * Math.cos(angle), bz + dist * Math.sin(angle), -0.028);
      if (pt.y < 0.028 || pt.y > 1.61 || distanceToSteps(pt.x, pt.z) < 0.29) continue;
      addFlower(builder, pt, rand(0.145, 0.41), rand(0.026, 0.066), rand() < 0.87 ? bedColor : pick(WILDFLOWER_PALETTE));
    }
  }

  // Broad-leaf rosette clumps
  for (let i = 0; i < 330; i++) {
    const x = rand(-7.09, 7);
    const z = rand(-4.28, 4.32);
    const pt = terrainPoint(x, z, -0.014);
    if (pt.y < -0.016 || distanceToSteps(x, z) < 0.34) continue;
    builder.root = pt;
    builder.kind = SurfaceKind.GRASS_STEM;
    const rgb = hexToRgb(pick([7709490, 9808168, 8495402, 6525493]), rand(0.74, 1.09));
    for (let k = 0; k < 11; k++) {
      const a = k * 2.4;
      builder.leaf(pt, polar(a, rand(0.11, 0.3), rand(0.12, 0.39)), polar(a + 1.57, rand(0.029, 0.066)), scaleRgb(rgb, 0.46), rgb, rand(0.073, 0.128));
    }
  }

  // Trailing cliff vines
  const vineAnchors = [
    [0.13, 2.28, 0.031],
    [-0.42, 2.24, -0.06],
    [0.81, 2.17, -0.02],
    [-5.03, 1.33, 0.06],
    [-3.88, 0.94, 1.56],
    [4.1, 1, 0.4],
    [-0.3, 2.14, -2.48],
  ];
  for (const [vx, vy, vz] of vineAnchors) {
    for (let strand = 0; strand < 9; strand++) {
      let cursor = vec3(vx + rand(-0.27, 0.27), vy, vz);
      builder.kind = SurfaceKind.CANOPY_LEAF;
      const links = rand(7, 24);
      for (let k = 0; k < links; k++) {
        const next = cursor.clone().add(vec3(rand(-0.041, 0.06), -0.058, rand(0.008, 0.039) * Math.sign(vz + 1.2)));
        builder.line(cursor, next, 0.006, hexToRgb(4878117), 3);
        const sideAngle = k % 2 ? 1.25 : -1.25;
        const size = rand(0.081, 0.148);
        builder.leaf(cursor, polar(sideAngle, size, -size * 0.74), vec3(0, size * 0.43, -size * 0.32), hexToRgb(5472040), hexToRgb(9480503), size * 0.24);
        cursor = next;
      }
    }
  }

  // Shoreline lotus pads & blossoms
  const lotusPatches = [
    [-7.1, 1.31],
    [-6.35, 2.39],
    [-4.46, 3.22],
    [-2.61, 2.99],
    [-2.13, 3.81],
    [0.84, 3.32],
    [1.72, 3.95],
    [3.57, 4.37],
    [5.57, 2.82],
    [6.93, 1.6],
    [7.34, -1.12],
    [-6.64, -2.4],
    [-3.06, -3.84],
    [1, -4.7],
    [4.49, -3.7],
  ];
  for (const [lx, lz] of lotusPatches) {
    for (let i = 0; i < 17; i++) {
      const pt = vec3(lx + rand(-0.93, 0.93), rand(0.012, 0.031), lz + rand(-0.53, 0.53));
      if (terrainHeight(pt.x, pt.z) > 0.008) continue;
      addLotusPad(builder, pt, rand(0.042, 0.178));
      if (rand() < 0.105) {
        addFlower(builder, pt, rand(0.04, 0.147), rand(0.073, 0.133), pick([16745643, 16757454, 16774382]), true);
      }
    }
  }

  return builder;
}
