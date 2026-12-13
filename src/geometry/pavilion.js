import { TAU, UP, vec3, polar, lerp, rand, hexToRgb, scaleRgb } from '../core/math.js';
import { MeshBuilder, SurfaceKind } from '../core/MeshBuilder.js';
import { PAVILION_ORIGIN } from './terrain.js';

/**
 * Build an authentic traditional Vietnamese 4-sided ironwood pavilion (Nhà Chòi Gỗ Lim Tứ Trụ 4 Mái):
 * - 2-tiered square limestone foundation plinth
 * - 4 sturdy Vietnamese ironwood (gỗ lim) corner columns with stone drum bases & timber brackets
 * - Low carved wooden balustrade on rear & west bays (leaving front lake view & east stairs wide open)
 * - Classic 4-sided Vietnamese hipped clay-tile roof (mái ngói mũi hài dốc thẳng với bờ nóc ngang — NO Chinese upturned pagoda horns)
 * - Carved round stone table & 3 drum stone stools centered inside
 */
export function buildPavilion() {
  const builder = new MeshBuilder();
  const pavYaw = 0.08;
  const atPavilion = (lx, ly, lz) => vec3(lx, ly, lz).applyAxisAngle(UP, pavYaw).add(PAVILION_ORIGIN);

  // Authentic Vietnamese coastal timber & terracotta palette
  const ironwood = hexToRgb(0x573420); // gỗ lim trầm ấm
  const darkTimber = hexToRgb(0x3a2013); // xà ngang / rui mè gỗ sẫm
  const warmWood = hexToRgb(0x7c4e2e); // con tiện lan can & hoành mái
  const bronzeTrim = hexToRgb(0xb88b4a); // chi tiết đồng cổ
  const terracottaTile = hexToRgb(0x8f3e26); // ngói mũi hài đất nung
  const terracottaDark = hexToRgb(0x6d2b19); // sống ngói & bờ nóc nung đậm
  const ridgeLime = hexToRgb(0xcbc4b4); // viền vôi trắng bờ nóc đặc trưng nhà cổ Bắc Bộ

  // 1. Two-tiered square limestone foundation plinth
  builder.kind = SurfaceKind.ROCK;
  const addSquarePlinth = (halfW, y0, height, rgb) => {
    const b0 = atPavilion(-halfW, y0, halfW);
    const b1 = atPavilion(halfW, y0, halfW);
    const b2 = atPavilion(halfW, y0, -halfW);
    const b3 = atPavilion(-halfW, y0, -halfW);
    const t0 = atPavilion(-halfW, y0 + height, halfW);
    const t1 = atPavilion(halfW, y0 + height, halfW);
    const t2 = atPavilion(halfW, y0 + height, -halfW);
    const t3 = atPavilion(-halfW, y0 + height, -halfW);
    builder.face(b0, b1, t1, t0, rgb);
    builder.face(b1, b2, t2, t1, rgb);
    builder.face(b2, b3, t3, t2, rgb);
    builder.face(b3, b0, t0, t3, rgb);
    builder.face(t0, t1, t2, t3, scaleRgb(rgb, 1.04));
  };

  addSquarePlinth(0.98, -0.1, 0.115, hexToRgb(0x8e938f));
  addSquarePlinth(0.9, 0.015, 0.068, hexToRgb(0xb8b6aa));

  // 2. Four sturdy Vietnamese ironwood columns (tứ trụ) at (±0.68, ±0.68)
  builder.kind = SurfaceKind.PAVILION;
  const colSpan = 0.68;
  const corners = [
    [-colSpan, colSpan],  // front-left
    [colSpan, colSpan],   // front-right
    [colSpan, -colSpan],  // back-right
    [-colSpan, -colSpan], // back-left
  ];

  for (const [cx, cz] of corners) {
    // Carved stone column footing (chân tảng đá)
    builder.line(atPavilion(cx, 0.08, cz), atPavilion(cx, 0.165, cz), 0.095, hexToRgb(0x9b9d96), 10, 0.082);
    // Main turned ironwood column
    builder.line(atPavilion(cx, 0.165, cz), atPavilion(cx, 1.38, cz), 0.064, ironwood, 14, 0.056);
    // Decorative wood collar rings
    builder.line(atPavilion(cx, 0.175, cz), atPavilion(cx, 0.21, cz), 0.072, darkTimber, 12);
    builder.line(atPavilion(cx, 1.24, cz), atPavilion(cx, 1.28, cz), 0.068, darkTimber, 12);
    builder.line(atPavilion(cx, 1.28, cz), atPavilion(cx, 1.31, cz), 0.066, bronzeTrim, 12);
    // Traditional wooden capital block (đầu cột / kẻ truyền)
    builder.box(atPavilion(cx, 1.385, cz), 0.18, 0.065, 0.18, darkTimber, pavYaw);
  }

  // Tie beams (xà ngang) & central cross-beam for the hanging lantern
  for (let i = 0; i < 4; i++) {
    const [x0, z0] = corners[i];
    const [x1, z1] = corners[(i + 1) % 4];
    const p0 = atPavilion(x0, 1.34, z0);
    const p1 = atPavilion(x1, 1.34, z1);
    const p0Low = atPavilion(x0, 1.22, z0);
    const p1Low = atPavilion(x1, 1.22, z1);
    // Upper structural beam & lower decorative frieze beam
    builder.beam(p0, p1, 0.095, 0.082, darkTimber);
    builder.beam(p0Low, p1Low, 0.065, 0.042, warmWood);

    // Corner diagonal knee-braces (kẻ góc gỗ)
    for (const tEnd of [0.18, 0.82]) {
      const colPos = tEnd < 0.5 ? atPavilion(x0, 1.04, z0) : atPavilion(x1, 1.04, z1);
      const beamPos = p0Low.clone().lerp(p1Low, tEnd);
      builder.line(colPos, beamPos, 0.022, ironwood, 6);
    }

    // Carved wooden balustrade only on rear (i=2) and left (i=3) sides; front (i=0) & east stair (i=1) stay open
    if (i === 2 || i === 3) {
      const railTop0 = atPavilion(x0, 0.44, z0);
      const railTop1 = atPavilion(x1, 0.44, z1);
      const railBot0 = atPavilion(x0, 0.16, z0);
      const railBot1 = atPavilion(x1, 0.16, z1);
      builder.beam(railTop0, railTop1, 0.056, 0.044, ironwood);
      builder.beam(railBot0, railBot1, 0.062, 0.036, darkTimber);
      for (let k = 1; k <= 8; k++) {
        const u = k / 9;
        builder.line(railBot0.clone().lerp(railBot1, u), railTop0.clone().lerp(railTop1, u), 0.015, warmWood, 6);
      }
    }
  }

  // Interior ceiling tie-beams supporting the hanging lantern over the stone table
  builder.beam(atPavilion(-colSpan, 1.39, 0), atPavilion(colSpan, 1.39, 0), 0.08, 0.075, darkTimber);
  builder.beam(atPavilion(0, 1.39, -colSpan), atPavilion(0, 1.39, colSpan), 0.08, 0.075, darkTimber);

  // 3. Authentic Vietnamese 4-sided hipped clay-tile roof (mái ngói 4 mái có bờ nóc ngang, dốc thẳng mộc mạc)
  const eaveSpan = 1.42;
  const eaveY = 1.38;
  const ridgeHalfX = 0.34; // Traditional Vietnamese horizontal roof ridge (bờ nóc ngang)
  const ridgeY = 2.38;

  // Map a 4-sided hipped roof facet cleanly from ridge (v=0) to eave (v=1)
  const roofCorners = [
    [-eaveSpan, eaveSpan],  // front-left
    [eaveSpan, eaveSpan],   // front-right
    [eaveSpan, -eaveSpan],  // back-right
    [-eaveSpan, -eaveSpan], // back-left
  ];
  const ridgeEnds = [
    [-ridgeHalfX, 0],
    [ridgeHalfX, 0],
    [ridgeHalfX, 0],
    [-ridgeHalfX, 0],
  ];

  // 4 faces: front (0->1), right (1->2), back (2->3), left (3->0)
  for (let side = 0; side < 4; side++) {
    const [ex0, ez0] = roofCorners[side];
    const [ex1, ez1] = roofCorners[(side + 1) % 4];
    const [rx0, rz0] = ridgeEnds[side];
    const [rx1, rz1] = ridgeEnds[(side + 1) % 4];

    const sampleRoof = (u, v, dy = 0) => {
      // Very gentle traditional Vietnamese roof sag (no sharp upturned Chinese pagoda spikes!)
      const sag = -0.055 * Math.sin(v * Math.PI);
      const subtleTip = 0.025 * Math.pow(v, 4) * Math.pow(Math.abs(u * 2 - 1), 3);
      const topX = lerp(rx0, rx1, u);
      const topZ = lerp(rz0, rz1, u);
      const botX = lerp(ex0, ex1, u);
      const botZ = lerp(ez0, ez1, u);
      const x = lerp(topX, botX, v);
      const z = lerp(topZ, botZ, v);
      const y = lerp(ridgeY, eaveY, v) + sag + subtleTip + dy;
      return atPavilion(x, y, z);
    };

    const tileCols = side % 2 === 0 ? 18 : 16;
    const tileRows = 12;

    for (let col = 0; col < tileCols; col++) {
      const u0 = col / tileCols;
      const u1 = (col + 1) / tileCols;
      const tileRgb = scaleRgb(terracottaTile, rand(0.9, 1.13));
      const ribPts = [];

      for (let row = 0; row <= tileRows; row++) {
        const v1 = row / tileRows;
        ribPts.push(sampleRoof(u0, v1, 0.015));
        if (row === 0) continue;
        const v0 = (row - 1) / tileRows;

        // Upper fired clay tile surface + dark timber soffit underside
        builder.face(sampleRoof(u0, v1), sampleRoof(u1, v1), sampleRoof(u1, v0), sampleRoof(u0, v0), tileRgb);
        builder.face(
          sampleRoof(u0, v0, -0.058),
          sampleRoof(u1, v0, -0.058),
          sampleRoof(u1, v1, -0.058),
          sampleRoof(u0, v1, -0.058),
          darkTimber
        );

        // Exposed wooden rafters (rui mè) beneath the wide overhanging eaves
        if (col % 2 === 0 && row >= 6) {
          builder.line(sampleRoof(u0, v0, -0.068), sampleRoof(u0, v1, -0.068), 0.017, warmWood, 5);
        }
      }

      // Clay tile rib & eave drip trim
      builder.tube(ribPts, 0.011, scaleRgb(terracottaDark, rand(0.88, 1.12)), 5, 0, true);
      builder.line(sampleRoof(u0, 1, -0.018), sampleRoof(u1, 1, -0.018), 0.032, terracottaDark, 6);
      builder.line(sampleRoof(u0, 1, -0.055), sampleRoof(u1, 1, -0.055), 0.014, warmWood, 5);
    }

    // Straight hip ridge beam (bờ quyết) running from ridge end to each corner
    const hipPts = [];
    for (let k = 0; k <= 12; k++) {
      hipPts.push(sampleRoof(0, k / 12, 0.048));
    }
    builder.tube(hipPts, 0.038, terracottaDark, 7, 0, true);
    builder.tube(
      hipPts.map((p) => p.clone().add(vec3(0, 0.025, 0))),
      0.014,
      ridgeLime,
      6
    );
  }

  // Classic Vietnamese horizontal roof ridge beam (bờ nóc ngang) with lime plaster trim
  const ridgeL = atPavilion(-ridgeHalfX - 0.04, ridgeY + 0.06, 0);
  const ridgeR = atPavilion(ridgeHalfX + 0.04, ridgeY + 0.06, 0);
  builder.beam(ridgeL, ridgeR, 0.095, 0.11, terracottaDark);
  builder.beam(
    atPavilion(-ridgeHalfX - 0.03, ridgeY + 0.125, 0),
    atPavilion(ridgeHalfX + 0.03, ridgeY + 0.125, 0),
    0.052,
    0.034,
    ridgeLime
  );
  // Modest traditional end-ornaments on the ridge (kìm nóc nhỏ gọn)
  builder.ball(atPavilion(-ridgeHalfX - 0.035, ridgeY + 0.14, 0), vec3(0.035, 0.048, 0.035), terracottaDark, 8, 6);
  builder.ball(atPavilion(ridgeHalfX + 0.035, ridgeY + 0.14, 0), vec3(0.035, 0.048, 0.035), terracottaDark, 8, 6);

  // 4. Center carved limestone round table & 3 stone stools inside the pavilion (tabletop localY = 0.442 -> worldY = 2.782)
  builder.kind = SurfaceKind.ROCK;
  const stoneLight = hexToRgb(0xd2cfc3);
  const stoneMid = hexToRgb(0xb3b0a4);
  const stoneDark = hexToRgb(0x8e8c82);

  const tableProfile = [
    [0.083, 0.185],
    [0.125, 0.165],
    [0.195, 0.105],
    [0.275, 0.098],
    [0.355, 0.142],
    [0.392, 0.328],
    [0.402, 0.352],
    [0.436, 0.352],
    [0.442, 0.338],
  ];
  const tableSegs = 28;
  const prevRing = [];
  for (let r = 0; r < tableProfile.length; r++) {
    const [ly, rad] = tableProfile[r];
    const rgb = r >= 5 ? stoneLight : r <= 1 ? stoneDark : stoneMid;
    const ring = [];
    for (let s = 0; s < tableSegs; s++) {
      const a = (s / tableSegs) * TAU;
      const p = polar(a, rad, ly).add(PAVILION_ORIGIN);
      const norm = polar(a, r === tableProfile.length - 1 ? 0.25 : 0.95, r === tableProfile.length - 1 ? 0.96 : 0.15).normalize();
      ring.push(builder.vert(p, norm, rgb));
    }
    if (r > 0) {
      const last = prevRing[r - 1];
      for (let s = 0; s < tableSegs; s++) {
        const next = (s + 1) % tableSegs;
        builder.quad(last[s], last[next], ring[next], ring[s]);
      }
    }
    prevRing.push(ring);
  }
  const topRing = prevRing[prevRing.length - 1];
  const tableCenterV = builder.vert(PAVILION_ORIGIN.clone().add(vec3(0, 0.442, 0)), vec3(0, 1, 0), hexToRgb(0xdad6c9));
  for (let s = 0; s < tableSegs; s++) {
    builder.tri(tableCenterV, topRing[s], topRing[(s + 1) % tableSegs]);
  }

  // 3 carved limestone drum stools around back, left & right (leaving front camera doorway open)
  for (const ang of [Math.PI + 0.12, Math.PI * 0.56, -Math.PI * 0.54]) {
    const sc = polar(ang, 0.55, 0.083).add(PAVILION_ORIGIN);
    const stoolPts = [
      sc.clone(),
      sc.clone().add(vec3(0, 0.06, 0)),
      sc.clone().add(vec3(0, 0.13, 0)),
      sc.clone().add(vec3(0, 0.21, 0)),
      sc.clone().add(vec3(0, 0.245, 0)),
    ];
    builder.tube(stoolPts, [0.102, 0.116, 0.122, 0.112, 0.098], stoneMid, 16, 0.015, true);
  }

  return builder;
}
