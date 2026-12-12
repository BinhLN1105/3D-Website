import * as THREE from 'three';
import { TAU, vec3, polar, smoothstep, rand, pick, hexToRgb, scaleRgb, mixRgb } from '../core/math.js';
import { MeshBuilder, SurfaceKind } from '../core/MeshBuilder.js';
import { terrainPoint } from './terrain.js';

const BARK_COLOR = hexToRgb(5322535);
const SUNLIT_LEAF_TIP = hexToRgb(14409055);

/**
 * Build all woody vegetation on the island:
 * - The hero ancient crooked pine beside the pavilion (`delay = 1` tags it as "old" for season/regrowth click)
 * - 6 secondary shore & ridge trees
 * - 43 island shrubs and low bushes
 */
export function buildTrees() {
  const builder = new MeshBuilder();
  let currentTreeRoot;

  function addBranchCurve(
    controlPoints,
    radiusStart,
    radiusEnd = 0.008,
    segments = 13,
    radialSegs = 8,
    roughness = 0.14,
    rgb = BARK_COLOR
  ) {
    const sampled = new THREE.CatmullRomCurve3(controlPoints).getPoints(segments);
    builder.kind = SurfaceKind.WOOD;
    builder.root = currentTreeRoot || controlPoints[0];
    builder.tube(
      sampled,
      sampled.map((_, idx) => radiusEnd + (radiusStart - radiusEnd) * Math.pow(1 - idx / segments, 1.24)),
      rgb,
      radialSegs,
      roughness
    );
    return sampled;
  }

  // Hero ancient tree (`delay = 1` enables special trunk-up regrowth & click detection)
  builder.delay = 1;
  const pineBase = vec3(-1.4, 1.22, -1.62);
  const trunkControlPoints = [
    pineBase,
    vec3(-1.37, 1.89, -1.55),
    vec3(-1.07, 2.72, -1.6),
    vec3(-1.05, 3.26, -1.55),
    vec3(-1.48, 3.78, -1.62),
    vec3(-1.79, 4.11, -1.72),
    vec3(-1.64, 4.55, -1.78),
    vec3(-1.87, 5.02, -1.98),
    vec3(-1.88, 5.41, -2.1),
  ];

  addBranchCurve(trunkControlPoints, 0.323, 0.041, 36, 18, 0.15);

  // Twisted bark ribs & spreading surface roots around the ancient trunk
  for (let i = 0; i < 9; i++) {
    const angle = (i * TAU) / 9;
    const ribPoints = trunkControlPoints.map((pt, idx) =>
      pt.clone().add(polar(angle + idx * 0.44, 0.298 * (1 - idx * 0.111)))
    );
    addBranchCurve(ribPoints, rand(0.05, 0.103), 0.006, 26, 6, 0.21, hexToRgb(pick([6636593, 4336417, 6044710])));

    const rootX = pineBase.x + Math.sin(angle) * rand(0.49, 1.02);
    const rootZ = pineBase.z + Math.cos(angle) * 0.83;
    addBranchCurve(
      [ribPoints[1], vec3((pineBase.x + rootX) / 2, 1.65, (pineBase.z + rootZ) / 2), terrainPoint(rootX, rootZ)],
      0.13,
      0.02,
      8
    );
  }

  // Major boughs of the hero pine
  const leftBough = addBranchCurve(
    [trunkControlPoints[3], vec3(-1.7, 3.76, -1.51), vec3(-2.37, 3.96, -1.45), vec3(-3.19, 3.98, -1.38), vec3(-3.8, 4.16, -1.57)],
    0.206,
    0.025,
    24,
    12
  );
  addBranchCurve([trunkControlPoints[2], vec3(-1.46, 3, -1.38), vec3(-1.72, 3.52, -1.36), leftBough[10]], 0.123, 0.045);

  const rightBough = addBranchCurve(
    [trunkControlPoints[4], vec3(-1.21, 4.05, -2.05), vec3(-1.06, 4.52, -2.42), vec3(-0.32, 4.69, -2.54), vec3(0.01, 5.03, -2.26)],
    0.141,
    0.038
  );
  const upperBough = addBranchCurve(
    [trunkControlPoints[5], vec3(-2.13, 4.5, -1.84), vec3(-2.8, 4.76, -2.04), vec3(-3.27, 5.14, -2.24)],
    0.128,
    0.028
  );

  function addLeafSpray(origin, dir, leafSize, baseRgb, count) {
    for (let k = 0; k < count; k++) {
      const t = rand(0.05, 1);
      const angle = rand(0, TAU);
      const pos = origin.clone().addScaledVector(dir, t);
      const len = leafSize * rand(0.57, 1.24);
      const lengthVec = polar(angle, len, rand(-0.36, 0.77) * len).addScaledVector(dir, 0.12);
      const widthVec = polar(angle + 1.57, len * rand(0.17, 0.32), rand(-0.21, 0.21) * len);
      const rgb = scaleRgb(baseRgb, rand(0.79, 1.2));
      builder.leaf(pos, lengthVec, widthVec, scaleRgb(rgb, 0.65), rgb, len * rand(0.06, 0.23));
    }
  }

  function addFoliageCluster(
    from,
    center,
    radiusX,
    radiusY,
    radiusZ,
    twigCount = 33,
    leafSize = 0.122,
    foliageHex = 7841081
  ) {
    const mid = from.clone().lerp(center, 0.55).add(polar(rand(0, TAU), 0.165, -radiusY * 0.46));
    addBranchCurve([from, mid, center], radiusX * 0.065, 0.011, 8, 6);

    const clusterRgb = hexToRgb(foliageHex, rand(0.86, 1.22));
    for (let i = 0; i < twigCount; i++) {
      const angle = rand(0, TAU);
      const radial = Math.sqrt(rand());
      const dx = Math.sin(angle) * radiusX * radial;
      const dz = Math.cos(angle) * radiusZ * radial;
      const dy = (rand(-0.74, 1.08) - radial * 0.43) * radiusY + dx * 0.13;
      const tip = center.clone().add(vec3(dx, dy, dz));
      const twigMid = mid.clone().lerp(tip, 0.53).add(polar(angle, 0.043, -radiusY * 0.23));

      builder.kind = SurfaceKind.WOOD;
      builder.root = currentTreeRoot || mid;
      builder.tube([mid, twigMid, tip], [leafSize * 0.099, leafSize * 0.081, leafSize * 0.021], scaleRgb(BARK_COLOR, 1.1), 4);

      const sprayRgb = mixRgb(
        scaleRgb(clusterRgb, 0.68 + 0.26 * (dy / radiusY + 0.65)),
        SUNLIT_LEAF_TIP,
        smoothstep(-0.44, 1.45, dy / radiusY + dx * 0.37) * rand(0.12, 0.81)
      );

      let sprayAngle = rand(0, TAU);
      for (let k = 0; k < 6; k++) {
        sprayAngle += 2.4;
        const sprayDir = polar(sprayAngle, leafSize * rand(0.64, 1.94), leafSize * rand(-0.46, 1.58));
        builder.kind = SurfaceKind.CANOPY_LEAF;
        addLeafSpray(tip, sprayDir, leafSize, sprayRgb, 6);
      }
    }
  }

  // Hero pine canopy pads
  addFoliageCluster(leftBough[13], vec3(-2.84, 4.35, -0.87), 0.84, 0.44, 0.62);
  addFoliageCluster(leftBough[17], vec3(-3.57, 4.12, -1.31), 0.87, 0.44, 0.82);
  addFoliageCluster(leftBough[20], vec3(-4.07, 3.81, -1.11), 0.73, 0.36, 0.66, 29);
  addFoliageCluster(leftBough[13], vec3(-3.1, 4.59, -1.94), 1, 0.38, 0.83);
  addFoliageCluster(upperBough[8], vec3(-3.37, 5.07, -2.39), 0.74, 0.34, 0.68, 25);
  addFoliageCluster(upperBough[9], vec3(-2.58, 5.18, -2.26), 0.86, 0.43, 0.76);
  addFoliageCluster(upperBough[4], vec3(-2.11, 4.96, -1.16), 0.74, 0.33, 0.75);
  addFoliageCluster(trunkControlPoints[6], vec3(-1.85, 5.57, -1.86), 0.98, 0.48, 0.85, 48);
  addFoliageCluster(trunkControlPoints[7], vec3(-2.12, 5.97, -1.98), 0.7, 0.29, 0.56, 26);
  addFoliageCluster(trunkControlPoints[7], vec3(-1.19, 5.57, -2.35), 0.77, 0.46, 0.68);
  addFoliageCluster(rightBough[6], vec3(-0.79, 5.14, -2.45), 0.71, 0.42, 0.72);
  addFoliageCluster(rightBough[5], vec3(-1.17, 4.85, -1.33), 0.48, 0.38, 0.61, 20);
  addFoliageCluster(rightBough[10], vec3(-0.28, 4.79, -2.74), 0.52, 0.3, 0.58, 18);
  addFoliageCluster(leftBough[5], vec3(-2.02, 4.22, -2.84), 0.77, 0.38, 0.59, 26);

  // Reset delay for regular trees & shrubs
  builder.delay = 0;

  function addSideTree(x, z, height, spread, leanX) {
    const base = terrainPoint(x, z, -0.15);
    currentTreeRoot = base;
    const crown = base.clone().add(vec3(leanX, height, -0.08));
    const stem = addBranchCurve(
      [
        base,
        base.clone().add(vec3(0, 0.29 * height, 0.1)),
        base.clone().add(vec3(leanX * 0.53, 0.53 * height, 0.06)),
        base.clone().add(vec3(leanX * 0.58, 0.8 * height, 0.12)),
        crown,
      ],
      height * 0.022,
      0.006,
      14
    );

    for (let i = 0; i < 9; i++) {
      const angle = i * 2.4;
      const frac = i / 9;
      const target = crown.clone().add(polar(angle, spread * (1 - frac) * rand(0.59, 0.96), -height * (1 - frac) * rand(0.2, 0.49)));
      addFoliageCluster(
        stem[3 + i],
        target,
        spread * 0.415,
        height * 0.139,
        spread * 0.38,
        10,
        0.081 * height ** 0.4,
        pick([8233263, 7574316, 6590514, 10331697])
      );
    }
  }

  addSideTree(4.89, 0.92, 2.68, 1.24, 0.54);
  addSideTree(4.6, 1.01, 1.81, 0.85, -0.42);
  addSideTree(-4.47, 0.57, 1.49, 0.67, 0.52);
  addSideTree(2.31, -1.12, 1.95, 0.76, -0.26);
  addSideTree(-4.28, -2.02, 1.48, 0.61, 0.16);
  addSideTree(-0.27, -3.02, 1.77, 1.06, -0.42);

  // Island shrubs
  const shrubs = [
    [-6.35, 0.13, 0.72],
    [-5.82, -0.44, 0.59],
    [-5, 0.36, 0.39],
    [-4.31, -0.44, 0.61],
    [-3.09, -1.21, 1],
    [-2.61, -0.55, 0.99],
    [-2.06, -0.62, 1.24],
    [-1.41, -0.39, 0.98],
    [-0.84, -0.5, 0.78],
    [-0.06, -0.04, 0.53],
    [0.55, 0.2, 0.5],
    [2, -0.98, 1.08],
    [2.77, -0.76, 0.98],
    [3.38, -1.09, 0.86],
    [3.61, -0.43, 0.54],
    [4.36, -1, 0.53],
    [5.8, 0.12, 1],
    [6.35, 0.63, 0.58],
    [5.34, 0.81, 0.85],
    [5.34, 1.74, 0.4],
    [2.18, 1.81, 0.36],
    [-4.48, 1.18, 0.55],
    [-5.25, 1.76, 0.38],
  ];
  for (let i = 0; i < 20; i++) {
    shrubs.push([rand(-5, 5), rand(-2.95, -1.87), rand(0.62, 1.13)]);
  }

  for (const [x, z, size] of shrubs) {
    const base = terrainPoint(x, z, -0.12);
    if (base.y < -0.09) continue;
    currentTreeRoot = base;
    const hex = pick([6851880, 5144370, 8362278, 7442723, 9215526]);
    for (let k = 0; k < 4; k++) {
      const angle = k * 2.4;
      addFoliageCluster(
        base,
        base.clone().add(polar(angle, k * 0.122 * size, size * rand(0.59, 0.95))),
        size * 0.41,
        size * 0.36,
        size * 0.39,
        7,
        rand(0.091, 0.154),
        hex
      );
    }
  }

  return builder;
}
