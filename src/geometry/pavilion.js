import { TAU, vec3, polar, rand, hexToRgb, scaleRgb } from '../core/math.js';
import { MeshBuilder, SurfaceKind } from '../core/MeshBuilder.js';
import { PAVILION_ORIGIN } from './terrain.js';

/**
 * Build the traditional hexagonal lakeside pavilion (đình lục giác):
 * - 3-tiered octagonal/hexagonal stone plinth
 * - 6 crimson columns with stone bases, bracket beams, and carved wooden railings
 * - Sweeping upturned curved eaves with roof tiles, rafters, ridge beams, and corner wind-bells
 * - Tiered bronze/gold finial spire
 */
export function buildPavilion() {
  const builder = new MeshBuilder();
  const atPavilion = (angle, radius, y) => polar(angle, radius, y).add(PAVILION_ORIGIN);

  // Traditional architectural palette
  const crimson = hexToRgb(0xa3361c); // 10696476 — lacquered pillars
  const darkWood = hexToRgb(0x6a281a); // 6957082 — deep beams & eaves underside
  const warmOchre = hexToRgb(0xc64912); // 12994338 — rafters & capitals
  const goldAccent = hexToRgb(0xe6ac15); // 15117397 — decorative trim & bells
  const darkTile = hexToRgb(0x222c2b); // 2239547 — roof tile body
  const slateTile = hexToRgb(0x515861); // 5331041 — tile ridges & drip caps

  const sides = 6;
  const sectorAngle = TAU / sides;
  const baseAngle = sectorAngle * 0.5 - 0.14;

  const finialRing = (radius, height, y, rgb, segs = sides) => {
    builder.tube([atPavilion(0, 0, y), atPavilion(0, 0, y + height)], radius, rgb, segs, 0, true);
  };

  // Stone foundation plinth
  builder.kind = SurfaceKind.ROCK;
  function addPlinthTier(radius, baseY, height, rgb) {
    for (let s = 0; s < sides; s++) {
      const a0 = s * sectorAngle + baseAngle;
      const b0 = atPavilion(a0, radius, baseY);
      const b1 = atPavilion(a0 + sectorAngle, radius, baseY);
      const t0 = atPavilion(a0, radius, baseY + height);
      const t1 = atPavilion(a0 + sectorAngle, radius, baseY + height);
      builder.face(b0, b1, t1, t0, rgb);

      const v = builder.vert(t0, vec3(0, 1, 0), rgb);
      builder.vert(t1, vec3(0, 1, 0), rgb);
      builder.vert(atPavilion(a0, 0, baseY + height), vec3(0, 1, 0), rgb);
      builder.tri(v, v + 1, v + 2);
    }
  }

  addPlinthTier(1.035, -0.083, 0.096, hexToRgb(9537399));
  addPlinthTier(1.005, 0.01, 0.05, hexToRgb(13878959));
  addPlinthTier(0.96, 0.06, 0.023, hexToRgb(14801604));

  // Timber frame, railings, and tiled roof per hexagonal bay
  builder.kind = SurfaceKind.PAVILION;

  for (let s = 0; s < sides; s++) {
    const a0 = s * sectorAngle + baseAngle;
    const bayPoint = (u, y, radius = 0.826) =>
      atPavilion(a0, radius, y).lerp(atPavilion(a0 + sectorAngle, radius, y), u);

    const addBeam = (u0, u1, y, depth, height, rgb, radius) => {
      builder.beam(bayPoint(u0, y, radius), bayPoint(u1, y, radius), depth, height, rgb);
    };

    const addColumnSegment = (radiusStart, y, height, rgb, segs = 10, radiusEnd = radiusStart) => {
      builder.line(bayPoint(0, y), bayPoint(0, y + height), radiusStart, rgb, segs, radiusEnd);
    };

    // Main pillar with stone drum base, collar rings, and capital
    addColumnSegment(0.056, 0.11, 1.24, crimson, 14, 0.048);
    addColumnSegment(0.082, 0.081, 0.09, hexToRgb(8943463));
    addColumnSegment(0.074, 0.17, 0.027, hexToRgb(13811621));
    addColumnSegment(0.061, 0.199, 0.024, darkWood);
    addColumnSegment(0.058, 0.22, 0.009, goldAccent);
    addColumnSegment(0.064, 1.208, 0.025, darkWood);
    addColumnSegment(0.061, 1.239, 0.018, goldAccent);
    addColumnSegment(0.084, 1.255, 0.112, warmOchre, 8);

    // Top lintels & frieze beams
    addBeam(-0.09, 1.09, 1.305, 0.105, 0.091, crimson);
    addBeam(0.02, 0.98, 1.245, 0.081, 0.021, goldAccent);
    addBeam(0.01, 0.99, 1.211, 0.062, 0.037, hexToRgb(3294519));
    addBeam(-0.18, 1.18, 1.383, 0.105, 0.055, darkWood);
    addBeam(-0.13, 1.13, 1.43, 0.079, 0.051, warmOchre, 1.024);

    // Corner decorative braces (con sơn góc mái)
    for (const sideIdx of [0, 1]) {
      const dir = sideIdx === 1 ? -1 : 1;
      builder.line(bayPoint(sideIdx, 1.015), bayPoint(sideIdx + dir * 0.23, 1.226), 0.022, crimson, 6);
      for (let b = 0; b < 3; b++) {
        addBeam(sideIdx, sideIdx + dir * (0.112 + b * 0.044), 1.102 + b * 0.035, 0.045, 0.03, darkWood);
      }
    }

    // Frieze ornament blocks & tiered roof brackets (đấu củng)
    for (let k = 0; k < 9; k++) {
      addBeam(k / 9, k / 9 + 0.068, 1.212, 0.066, 0.018, goldAccent);
    }
    for (let k = 0; k < 3; k++) {
      builder.box(
        atPavilion(a0, 0.86 + k * 0.068, 1.283 + k * 0.059),
        0.155 + k * 0.06,
        0.044,
        0.15 + k * 0.095,
        k === 1 ? goldAccent : crimson,
        -a0
      );
    }

    // Wooden railings & benches on 4 sides (leaving front & stair entrance bays open)
    if (s !== 0 && s !== sides - 1) {
      addBeam(0, 1, 0.256, 0.113, 0.043, darkWood);
      addBeam(0, 1, 0.424, 0.048, 0.038, crimson);
      addBeam(0, 1, 0.299, 0.034, 0.024, crimson);
      for (let k = 0; k < 8; k++) {
        const u = (k + 1) / 9;
        builder.line(bayPoint(u, 0.287), bayPoint(u, 0.415), 0.012, crimson, 4);
        if (k === 0 || k === 7) {
          builder.line(bayPoint(u, 0.09), bayPoint(u, 0.24), 0.019, darkWood, 5);
        }
      }
    }

    // Curved roof surface sampler: u across bay [0..1], v from apex to eave [0..1]
    const roofPoint = (u, v, offsetY = 0) => {
      const edgeWeight = Math.abs(u * 2 - 1);
      const radius = 1.605 * v;
      const y =
        1.482 +
        1.177 * Math.pow(Math.max(1 - v, 0), 2.68) +
        0.329 * Math.pow(v, 3.1) * Math.pow(edgeWeight, 2.75) +
        offsetY;
      return atPavilion(a0, radius, y).lerp(atPavilion(a0 + sectorAngle, radius, y), u);
    };

    // 18 corrugated tile rows per roof facet
    for (let col = 0; col < 18; col++) {
      const u0 = col / 18;
      const u1 = (col + 1) / 18;
      const tileRgb = scaleRgb(darkTile, rand(0.92, 1.17));
      const ribPoints = [];

      for (let row = 0; row <= 14; row++) {
        const v1 = row / 14;
        ribPoints.push(roofPoint(u0, v1, 0.012));
        if (row === 0) continue;
        const v0 = (row - 1) / 14;
        builder.face(roofPoint(u0, v1), roofPoint(u1, v1), roofPoint(u1, v0), roofPoint(u0, v0), tileRgb);
        builder.face(
          roofPoint(u0, v0, -0.064),
          roofPoint(u1, v0, -0.064),
          roofPoint(u1, v1, -0.064),
          roofPoint(u0, v1, -0.064),
          darkWood
        );
        if (col % 2 === 0 && row >= 10) {
          builder.line(roofPoint(u0, v0, -0.071), roofPoint(u0, v1, -0.071), 0.019, warmOchre, 5);
        }
      }

      builder.tube(
        ribPoints,
        ribPoints.map((_, idx) => 0.003 + idx * 0.00155),
        scaleRgb(slateTile, rand(0.83, 1.15)),
        6,
        0,
        true
      );
      builder.line(roofPoint(u0, 1, -0.022), roofPoint(u1, 1, -0.022), 0.042, darkTile, 7);
      builder.line(roofPoint(u0, 1, -0.066), roofPoint(u1, 1, -0.066), 0.012, hexToRgb(11896143), 5);
      builder.ball(roofPoint(u0, 1.008, -0.016), vec3(0.021, 0.024, 0.021), slateTile, 6, 4);
    }

    // Sweeping corner hip ridge & hanging wind-bell (chuông gió góc mái)
    const ridgeMain = [];
    const ridgeCap = [];
    for (let k = 0; k <= 24; k++) {
      const v = k / 24;
      ridgeMain.push(roofPoint(0, v, 0.066 + 0.072 * Math.pow(v, 9)));
      ridgeCap.push(roofPoint(0, v, 0.119 + 0.072 * Math.pow(v, 9)));
    }
    const eaveTip = atPavilion(a0, 1.698, 2.085);
    ridgeMain.push(eaveTip);
    ridgeCap.push(eaveTip.clone().add(vec3(0, 0.026, 0)));

    builder.tube(ridgeMain, ridgeMain.map((_, idx) => (idx === 25 ? 0.008 : 0.061)), hexToRgb(3159877), 9, 0, true);
    builder.tube(ridgeCap, ridgeCap.map((_, idx) => (idx === 25 ? 0.006 : 0.014)), hexToRgb(10132368), 6);
    builder.line(roofPoint(0, 0.54, -0.127), roofPoint(0, 0.97, -0.092), 0.047, darkWood, 7);
    builder.line(roofPoint(0, 0.94, -0.076), roofPoint(0, 0.94, -0.21), 0.005, goldAccent, 5);

    const bellPos = roofPoint(0, 0.94, -0.25);
    builder.line(bellPos.clone().add(vec3(0, 0.052, 0)), bellPos, 0.017, goldAccent, 8, 0.035);
    builder.line(bellPos, bellPos.clone().add(vec3(0, -0.124, 0)), 0.007, crimson, 5);
  }

  // Roof apex finial (đỉnh chóp mái)
  finialRing(0.126, 0.063, 2.628, darkTile, 12);
  finialRing(0.084, 0.127, 2.667, slateTile, 12);
  finialRing(0.103, 0.022, 2.749, goldAccent, 12);
  builder.ball(atPavilion(0, 0, 2.865), vec3(0.103, 0.138, 0.103), hexToRgb(6775895), 14, 9);
  finialRing(0.052, 0.042, 2.991, goldAccent, 10);
  builder.line(atPavilion(0, 0, 3), atPavilion(0, 0, 3.109), 0.032, goldAccent, 10, 0.003);

  return builder;
}
