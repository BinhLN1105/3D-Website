import * as THREE from 'three';
import {
  TAU,
  UP,
  vec3,
  lerp,
  smoothstep,
  rand,
  pick,
  noise3D,
  hexToRgb,
  scaleRgb,
  mixRgb,
} from '../core/math.js';
import { MeshBuilder, SurfaceKind } from '../core/MeshBuilder.js';

/** Pavilion center anchor on the upper rocky summit. */
export const PAVILION_ORIGIN = vec3(0.28, 2.34, -1.22);

/** Recorded boulder ellipsoids [x, z, rx, rz, topY] so grass avoids growing inside rocks. */
export const rockEllipsoids = [];

/** Recorded stone step positions so grass and flowers stay clear of the walkway. */
export const stepPoints = [];

const ROCK_PALETTE = [
  0xa0a293, // 10527379
  0x9e9484, // 10392708
  0xb1ab90, // 11643552
  0x8d9272, // 9278098
  0x888678, // 8947064
  0xbab5a7, // 12235943
  0xa19983, // 10590867
];

const ROCK_BASE_GEOMETRIES = [0, 1, 2, 4, 8, 12].map((detail) =>
  new THREE.IcosahedronGeometry(1, detail).getAttribute('position')
);

const gaussian2D = (x, z, sx, sz) => Math.exp(-(x * x) / (sx * sx) - (z * z) / (sz * sz));

/** Smooth minimum for SDF blending. */
function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Ellipsoid signed distance approximation. */
function sdEllipsoid(x, y, z, rx, ry, rz) {
  return (Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2) - 1) * Math.min(rx, ry, rz);
}

/**
 * Signed distance field for the sculpted scholar rock (hòn non bộ / đá cảnh có lỗ)
 * with eroded cavities and natural stratified holes on the left ridge.
 */
function taihuRockSDF(x, y, z) {
  const sx = x + 0.155 * y - 0.12 * z + 0.074 * Math.sin(4.48 * y);
  let d = sdEllipsoid(sx + 0.03, y - 0.3, z, 0.64, 0.45, 0.41);
  d = smin(d, sdEllipsoid(sx - 0.02, y - 0.94, z, 0.42, 0.86, 0.304), 0.19);
  d = smin(d, sdEllipsoid(sx + 0.21, y - 1.47, z + 0.064, 0.292, 0.56, 0.276), 0.17);
  d = smin(d, sdEllipsoid(sx - 0.267, y - 1.25, z - 0.001, 0.33, 0.38, 0.29), 0.115);
  d = smin(d, sdEllipsoid(sx - 0.56, y - 0.63, z + 0.07, 0.23, 0.51, 0.272), 0.16);
  d = smin(d, sdEllipsoid(sx + 0.462, y - 0.72, z + 0.046, 0.176, 0.53, 0.21), 0.155);
  d = smin(d, sdEllipsoid(sx - 0.433, y - 1.446, z + 0.079, 0.131, 0.297, 0.19), 0.126);

  // Carve hollow Taihu holes via smooth subtraction
  let holes = sdEllipsoid(x + 0.154 + 0.009 * z, y - 0.27 * z - 1.24 + 0.15 * x, 0.1 * z, 0.207, 0.273, 0.227);
  holes = Math.min(holes, sdEllipsoid(sx + 0.31 + 0.09 * z, y - 0.19 * z - 0.73 - x * 0.31, 0.12 * z, 0.132, 0.23, 0.15));
  holes = Math.min(holes, sdEllipsoid(sx - 0.427 - 0.15 * z, y - 0.26 * z - 0.925 + sx * 0.186, 0.1 * z, 0.131, 0.181, 0.19));
  holes = Math.min(holes, sdEllipsoid(sx + 0.201 + 0.12 * z, y - 0.23 * z - 1.72, 0.175 * z, 0.096, 0.115, 0.174));
  holes = Math.min(holes, sdEllipsoid(sx - 0.16, y - 0.49, z - 0.36, 0.178, 0.13, 0.369));
  holes = Math.min(holes, sdEllipsoid(sx + 0.21, y - 0.965, z + 0.27, 0.158, 0.19, 0.141));
  holes = Math.min(holes, sdEllipsoid(sx + 0.022, y - 1.91, z + 0.02, 0.168, 0.374, 0.47));
  holes = Math.min(holes, sdEllipsoid(sx - 0.764, y - 1.09, z, 0.29, 0.143, 0.35));

  d = -smin(-d, holes, 0.079);

  const layerCoord = y + x * 0.32 + z * 0.16;
  return (
    d +
    0.063 * noise3D(x * 5.1, layerCoord * 2.92, z * 6.3) +
    0.047 * noise3D(x * 7.36, layerCoord * 9.83, z * 8.54) +
    0.026 * noise3D(x * 19, layerCoord * 10.6, z * 19) +
    0.021 * noise3D(x * 32, layerCoord * 21, z * 22)
  );
}

/** Polygonize the Taihu rock SDF using Surface Nets on a 54×68×40 grid. */
function addTaihuRock(builder, offset) {
  const nx = 54;
  const ny = 68;
  const nz = 40;
  const strideZ = nx * ny; // 3672
  const field = new Float32Array(nx * ny * nz);
  const vertIndex = new Int32Array(field.length);
  const cornerOffsets = [0, 1, nx, nx + 1, strideZ, strideZ + 1, strideZ + nx, strideZ + nx + 1];
  const axisStrides = [1, nx, strideZ];

  const toX = (i) => i * 0.035 - 0.9;
  const toY = (j) => j * 0.035 - 0.18;
  const toZ = (k) => k * 0.035 - 0.68;

  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        field[i + j * nx + k * strideZ] = taihuRockSDF(toX(i), toY(j), toZ(k));
      }
    }
  }

  builder.kind = SurfaceKind.ROCK;

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const idx = i + j * nx + k * strideZ;
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          if (field[idx + cornerOffsets[c]] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        let cx = 0;
        let cy = 0;
        let cz = 0;
        let crossings = 0;

        for (let c = 0; c < 8; c++) {
          for (let axis = 0; axis < 3; axis++) {
            const bit = 1 << axis;
            if (c & bit) continue;
            const d0 = field[idx + cornerOffsets[c]];
            const d1 = field[idx + cornerOffsets[c | bit]];
            if ((d0 < 0) === (d1 < 0)) continue;
            const t = d0 / (d0 - d1);
            cx += c & 1 ? 1 : axis === 0 ? t : 0;
            cy += c & 2 ? 1 : axis === 1 ? t : 0;
            cz += c & 4 ? 1 : axis === 2 ? t : 0;
            crossings++;
          }
        }

        const wx = toX(i + cx / crossings);
        const wy = toY(j + cy / crossings);
        const wz = toZ(k + cz / crossings);
        const eps = 0.012;
        const normal = vec3(
          taihuRockSDF(wx + eps, wy, wz) - taihuRockSDF(wx - eps, wy, wz),
          taihuRockSDF(wx, wy + eps, wz) - taihuRockSDF(wx, wy - eps, wz),
          taihuRockSDF(wx, wy, wz + eps) - taihuRockSDF(wx, wy, wz - eps)
        ).normalize();

        const aoSample = taihuRockSDF(wx + normal.x * 0.123, wy + normal.y * 0.123, wz + normal.z * 0.123);
        const rgb = scaleRgb(hexToRgb(11844022), 0.59 + 0.55 * smoothstep(-0.06, 0.156, aoSample));

        vertIndex[idx] = builder.vert(vec3(wx, wy, wz).add(offset), normal, rgb, 0.72);

        if (!i || !j || !k) continue;

        for (let axis = 0; axis < 3; axis++) {
          if ((field[idx] < 0) === (field[idx + axisStrides[axis]] < 0)) continue;
          const u = axisStrides[(axis + 1) % 3];
          const v = axisStrides[(axis + 2) % 3];
          if (field[idx] < 0) {
            builder.quad(vertIndex[idx], vertIndex[idx - u], vertIndex[idx - u - v], vertIndex[idx - v]);
          } else {
            builder.quad(vertIndex[idx], vertIndex[idx - v], vertIndex[idx - u - v], vertIndex[idx - u]);
          }
        }
      }
    }
  }
}

/** Procedural heightfield of the lakeside island at world (x, z). */
export function terrainHeight(x, z) {
  let radial = Math.sqrt(((x + 0.15) / 7.3) ** 2 + ((z + 0.24) / 4.18) ** 2);
  radial += 0.076 * noise3D(x * 0.85, z * 0.85, 4) + 0.035 * noise3D(x * 2, z * 2) + 0.032 * Math.sin(x * 1.7 + z * 0.4);
  radial += 0.48 * gaussian2D(x + 0.65, z - 3.65, 2.03, 1.65) - 0.18 * gaussian2D(x - 3.2, z - 3.3, 1.5, 1.75);
  radial += 0.1 * gaussian2D(x - 6, z - 2.3, 1, 1.2);

  let h = -0.38 + 0.85 * smoothstep(1.102, 0.83, radial);
  h +=
    smoothstep(1.1, 0.74, radial) *
    (0.125 * noise3D(x * 1.2, z * 1.1) +
      0.046 * noise3D(x * 3, z * 3) +
      0.145 * Math.sin(x * 1.06 + z * 0.6) +
      0.13 * Math.cos(z * 1.5 - x * 0.7));
  h += 0.28 * gaussian2D(x + 5, z + 0.9, 1.6, 2.3) + 0.34 * gaussian2D(x - 4, z + 0.6, 1.55, 1.82);
  h += 1.18 * gaussian2D(x + 0.16, z + 1.34, 2.25, 1.65) + 0.37 * gaussian2D(x - 0.25, z + 1.22, 1.04, 0.95);

  // Carve a gentle front sandy cove
  if (z > 1.25 && x > -2.7 && x < 0.82) {
    const coveMask = smoothstep(1.25, 2.29, z) * smoothstep(1.63, 0.49, Math.abs(x + 0.83) + 0.084 * Math.sin(z * 6));
    const coveFloor = 0.076 + 0.146 * (2.33 - z) + 0.046 * noise3D(x * 2.67, z * 2.67);
    h = lerp(h, Math.min(h, coveFloor), coveMask);
  }

  return Math.min(h, 2.29);
}

/** Return a point sitting on the island surface with optional vertical offset. */
export function terrainPoint(x, z, offsetY = 0) {
  return vec3(x, terrainHeight(x, z) + offsetY, z);
}

/** Minimum horizontal distance from (x, z) to any stone step on the walkway. */
export function distanceToSteps(x, z) {
  let minSq = 100;
  for (const pt of stepPoints) {
    const dSq = (x - pt.x) ** 2 + (z - pt.z) ** 2;
    minSq = Math.min(dSq, minSq);
  }
  return Math.sqrt(minSq);
}

/** Add a displaced boulder or carved stone slab to `builder`. */
function addRock(
  builder,
  center,
  scale,
  yaw = 0,
  colorHex = pick(ROCK_PALETTE),
  roughness = 0.18,
  detailLevel = 3,
  isStepSlab = false
) {
  const posAttr = ROCK_BASE_GEOMETRIES[detailLevel];
  const seed = rand(0, 100);
  const shear = rand(-0.18, 0.18);
  const superPower = isStepSlab ? 0.29 : rand(0.53, 0.94);
  const rgb = hexToRgb(colorHex, rand(0.84, 1.09));
  const vertex = vec3();
  const baseDir = vec3();
  const shapeExp = (v) => Math.sign(v) * Math.pow(Math.abs(v), superPower);
  const triPos = [];
  const triNorm = [];
  const addStrata = scale.x > 0.39 && !isStepSlab;

  for (let i = 0; i < posAttr.count; i++) {
    baseDir.fromBufferAttribute(posAttr, i);
    const disp =
      1 +
      roughness *
        (noise3D(baseDir.x * 1.8 + seed, baseDir.y * 1.85, baseDir.z * 1.8) +
          0.52 * noise3D(baseDir.x * 4, baseDir.y * 4 + seed, baseDir.z * 4) +
          0.25 * noise3D(baseDir.x * 9, baseDir.y * 8, baseDir.z * 9 + seed));

    vertex
      .set(shapeExp(baseDir.x) + shear * baseDir.y, shapeExp(baseDir.y) + baseDir.x * shear * (isStepSlab ? 0 : 0.72), shapeExp(baseDir.z))
      .multiplyScalar(disp);

    if (addStrata) {
      const vx = vertex.x;
      const vy = vertex.y;
      const vz = vertex.z;
      const bed = vy - 0.19 * vx + 0.14 * vz;
      const strataNoise = noise3D(vx * 3.3, bed * 7.1 + seed, vz * 3.6);
      const crevice = Math.abs(noise3D(vx * 2.6 + seed, bed * 3.6, vz * 2.5));
      const factor = 1 - 0.096 * smoothstep(0.17, 0, crevice) + 0.075 * strataNoise + 0.039 * noise3D(vx * 13, bed * 19, vz * 12);
      vertex.x += 0.107 * bed + 0.045 * strataNoise;
      vertex.z += 0.023 * strataNoise;
      vertex.y += 0.045 * noise3D(vx * 6, bed * 3, vz * 5);
      vertex.multiplyScalar(factor);
    }

    vertex.multiply(scale).applyAxisAngle(UP, yaw).add(center);

    // Flatten any rock protruding above the pavilion platform floor
    if (vertex.y > 2.32 && Math.hypot(vertex.x - PAVILION_ORIGIN.x, vertex.z - PAVILION_ORIGIN.z) < 1.07) {
      vertex.y = 2.32;
    }

    const smoothNormal = baseDir.clone().divide(scale).normalize().applyAxisAngle(UP, yaw);
    triPos.push(vertex.clone());
    triNorm.push(smoothNormal);

    if (i % 3 === 2) {
      const flatNormal = triPos[1].clone().sub(triPos[0]).cross(triPos[2].clone().sub(triPos[0])).normalize();
      const start = builder.vertexCount;
      for (let k = 0; k < 3; k++) {
        builder.vert(triPos[k], flatNormal.clone().lerp(triNorm[k], isStepSlab ? 0.12 : 0.36).normalize(), rgb);
      }
      builder.tri(start, start + 1, start + 2);
      triPos.length = 0;
      triNorm.length = 0;
    }
  }
}

/** Build the complete island terrain mesh: soil heightfield, boulders, Taihu rock, stone steps, and shore pebbles. */
export function buildTerrain() {
  const builder = new MeshBuilder();
  builder.kind = SurfaceKind.GROUND;

  const segX = 238;
  const segZ = 146;
  for (let iz = 0; iz <= segZ; iz++) {
    for (let ix = 0; ix <= segX; ix++) {
      const x = (ix / segX - 0.5) * 17.6;
      const z = (iz / segZ - 0.5) * 11;
      const pos = terrainPoint(x, z);
      const normal = vec3(
        terrainHeight(x - 0.05, z) - terrainHeight(x + 0.05, z),
        0.1,
        terrainHeight(x, z - 0.05) - terrainHeight(x, z + 0.05)
      ).normalize();

      const baseColor = mixRgb(
        hexToRgb(13811615),
        hexToRgb(5792297),
        smoothstep(0.072, 0.34, pos.y + noise3D(x * 3, z * 3) * 0.128)
      );
      const v = builder.vert(pos, normal, scaleRgb(baseColor, 0.92 + 0.25 * noise3D(x * 2, z * 2)));
      if (ix * iz > 0 && pos.y > -0.28) {
        builder.quad(v - segX - 2, v - 1, v, v - segX - 1);
      }
    }
  }

  builder.kind = SurfaceKind.ROCK;

  function placeBoulder(x, y, z, rx, ry, rz, yaw = rand(-1, 1), hex = pick(ROCK_PALETTE), detail = 4) {
    addRock(builder, vec3(x, y, z), vec3(rx, ry, rz), yaw, hex, 0.215, detail);
    rockEllipsoids.push([x, z, rx, rz, y + ry]);
  }

  // Hero boulders & pavilion cliff foundation
  placeBoulder(0.2, 1.5, -1.26, 1.39, 0.85, 1.12, 0.04, 11841705, 5);
  placeBoulder(-0.55, 1.52, -0.8, 0.78, 0.81, 0.84, 0.83, 11511703);
  placeBoulder(0.09, 1.42, -0.25, 0.68, 0.84, 0.5, 0, 10920861);
  placeBoulder(0.75, 1.43, -0.46, 0.64, 0.79, 0.6, -0.25, 12631224);
  placeBoulder(-1.18, 1.17, -0.93, 0.76, 0.72, 0.69);
  placeBoulder(0.64, 1.02, -2.1, 1.07, 1.04, 0.68);
  placeBoulder(-0.32, 1.18, -2.31, 0.82, 0.96, 0.73);
  placeBoulder(1.34, 1.32, -1.48, 0.66, 0.82, 0.57);
  placeBoulder(-5.12, 0.69, -0.68, 0.95, 0.77, 0.85, 0.34, 7831414);
  placeBoulder(-5.26, 0.73, -0.81, 0.57, 0.5, 0.47, -0.8, 8685179);

  // Sculpted Taihu scholar rock on the western outcrop
  addTaihuRock(builder, vec3(-5.32, 0.746, -0.14));

  placeBoulder(-5.76, 0.43, -0.94, 0.62, 0.65, 0.5);
  placeBoulder(-3.23, 0.68, 1.08, 1.17, 0.42, 0.751, 0.22, 12432553, 5);
  placeBoulder(-3.82, 0.46, 1.33, 0.97, 0.31, 0.62);
  placeBoulder(-2.91, 0.46, 1.54, 0.74, 0.32, 0.51);
  placeBoulder(0.99, 0.41, 1.97, 0.95, 0.358, 0.683, 0.35, 12432291);
  placeBoulder(1.51, 0.29, 1.66, 0.69, 0.34, 0.43);
  placeBoulder(3.6, 0.64, -0.24, 0.9, 0.51, 0.7, -0.85);
  placeBoulder(4.28, 0.42, 0.46, 0.72, 0.43, 0.5);
  placeBoulder(5.73, 0.35, 1.21, 0.67, 0.58, 0.44);
  placeBoulder(6.58, 0.22, 0.73, 0.45, 0.42, 0.52);
  placeBoulder(-3.91, 0.1, 3.14, 0.72, 0.47, 0.45);
  placeBoulder(-3.45, 0.04, 3.23, 0.42, 0.33, 0.45);
  placeBoulder(-6.26, 0.18, 1.27, 0.59, 0.42, 0.36);
  placeBoulder(-6.67, 0.12, 1.15, 0.4, 0.32, 0.32);
  placeBoulder(4.15, 0.12, 3.11, 0.58, 0.47, 0.49);

  // Rear perimeter cliff boulders
  for (let i = 0; i < 67; i++) {
    const angle = rand(1.6, 4.65);
    const dist = rand(0.6, 1);
    const x = 6.45 * Math.sin(angle) * dist;
    const z = 4 * Math.cos(angle) * dist;
    const size = rand(0.18, 0.73);
    placeBoulder(x, terrainHeight(x, z) - size * 0.2, z, size, size * rand(0.56, 1.3), size * rand(0.5, 1.1), angle, pick(ROCK_PALETTE), 2);
  }

  // Scattered small shoreline rocks
  for (let i = 0; i < 450; i++) {
    const x = rand(-7.55, 7.4);
    const z = rand(-4.4, 4.6);
    const pt = terrainPoint(x, z);
    if (pt.y < -0.18 || (pt.y > 0.14 && rand() < 0.76)) continue;
    const size = rand(0.05, 0.26);
    addRock(builder, pt, vec3(size, size * rand(0.35, 0.82), size * rand(0.46, 0.95)), rand(0, 6), pick(ROCK_PALETTE), 0.24, 1);
  }

  // Curved stone staircase leading up to the pavilion
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const yaw = 1.03 - t * 1.25;
    const x = 1.01 + 1.56 * Math.sin(t * 1.58);
    const z = -0.67 + 1.74 * t - 0.2 * Math.sin(t * 3.14);
    const y = 2.335 - 0.141 * i;
    const pt = vec3(x, y, z);
    stepPoints.push(pt);
    const halfHeight = Math.max(0.11, (y - terrainHeight(x, z)) * 0.5 + 0.05);
    addRock(builder, vec3(x, y - halfHeight, z), vec3(rand(0.32, 0.4), halfHeight, 0.183), yaw, 12103321, 0.043, 3, true);
    if (i < 11 && i % 2 === 1) {
      addRock(builder, vec3(x - 0.21, y - halfHeight * 1.4, z + 0.06), vec3(0.46, halfHeight * 1.14, 0.27), yaw, 9606282, 0.18, 3);
    }
  }

  // Lower garden stepping stones along the front path
  for (let i = 0; i < 15; i++) {
    const t = i / 14;
    const x = 2.61 - 3.35 * t;
    const z = 1.25 + 0.54 * t - 0.36 * Math.sin(t * 4.14) + rand(-0.06, 0.06);
    const pt = terrainPoint(x, z);
    if (pt.y < 0.035) continue;
    const sinkPt = pt.clone().add(vec3(0, -0.068, 0));
    addRock(builder, sinkPt, vec3(rand(0.149, 0.238), 0.126, rand(0.156, 0.227)), rand(-0.43, 0.43), pick([12169885, 14075818, 10064258]), 0.125, 3);
    stepPoints.push(pt);
  }

  // Accent foreground ledges
  const ledges = [
    [-3.04, 0.88, 1.52, 0.79, 0.24],
    [-3.56, 0.62, 1.74, 0.62, -0.16],
    [-2.68, 0.47, 1.76, 0.74, 0.31],
    [0.93, 0.549, 2.16, 0.75, 0.4],
    [1.01, 0.33, 2.39, 0.71, 0.4],
    [1.36, 0.186, 2.55, 0.47, -0.27],
    [-5.37, 1.02, 0.12, 0.58, 0.12],
    [-5.02, 0.86, 0.43, 0.43, 0.12],
    [-5.65, 0.68, 0.37, 0.56, 0.47],
    [-0.18, 1.91, -0.012, 0.62, 0.43],
    [0.52, 1.67, 0.065, 0.38, -0.91],
    [-0.29, 1.32, 0.117, 0.45, 0.41],
    [4.02, 0.67, 0.82, 0.59, -0.9],
    [5.7, 0.47, 1.42, 0.46, 0.55],
    [6.24, 0.18, 1.65, 0.35, -0.45],
  ];
  for (const [x, y, z, size, yaw] of ledges) {
    addRock(builder, vec3(x, y, z), vec3(size, size * rand(0.21, 0.36), size * 0.56), yaw, pick(ROCK_PALETTE), 0.191, 3);
  }

  // Pebble clusters along rocky banks
  const pebbleCenters = [
    [-3.53, 3.22],
    [-6.14, 1.49],
    [0.9, 2.44],
    [1.72, 2.45],
    [-2.76, 2.78],
    [5.97, 1.6],
    [4.37, 3.25],
    [2.7, 1.2],
    [-5.48, 0.59],
    [-2.71, 1.78],
    [3.82, -2.32],
  ];
  for (const [cx, cz] of pebbleCenters) {
    for (let i = 0; i < 25; i++) {
      const pt = terrainPoint(cx + rand(-0.56, 0.56), cz + rand(-0.31, 0.42));
      const size = 0.035 + 0.199 * rand() ** 3;
      pt.y = Math.max(pt.y, -size * 0.48);
      addRock(builder, pt, vec3(size, size * rand(0.42, 0.92), size * 0.73), rand(0, 6), pick(ROCK_PALETTE), 0.16, 1);
    }
  }

  // Vertical accent crags around the Taihu rock & cliff face
  const crags = [
    [-5.89, 0.921, -0.243, 0.285, 0.604, 0.219, 0.28],
    [-5.683, 0.8, 0.192, 0.209, 0.427, 0.211, 0.31],
    [-5.129, 0.91, 0.274, 0.237, 0.429, 0.189, 0.62],
    [-4.738, 0.784, 0.098, 0.219, 0.287, 0.196, 0.917],
    [-5.474, 0.873, 0.473, 0.318, 0.173, 0.242, 0.438],
    [-5.98, 0.675, -0.197, 0.418, 0.235, 0.349, -0.43],
    [-0.435, 1.31, 0.145, 0.389, 0.557, 0.361, 0.639],
    [0.306, 1.243, 0.297, 0.342, 0.475, 0.297, 0.64],
    [0.673, 1.17, 0.224, 0.184, 0.28, 0.209, -0.23],
    [-0.54, 0.961, 0.43, 0.235, 0.31, 0.33, 0.294],
    [0.193, 0.956, 0.591, 0.389, 0.22, 0.32, 0.21],
  ];
  for (const [x, y, z, rx, ry, rz, yaw] of crags) {
    addRock(builder, vec3(x, y, z), vec3(rx, ry, rz), yaw, pick([9607053, 9803666, 11775910]), 0.25, 3);
  }

  // Fine sandy cove pebbles
  for (let i = 0; i < 175; i++) {
    const pt = terrainPoint(rand(-2.4, 0.32), rand(2.01, 2.88));
    if (pt.y < -0.09 || pt.y > 0.24) continue;
    const size = 0.011 + 0.069 * rand() ** 3;
    addRock(builder, pt, vec3(size, 0.52 * size, 0.773 * size), rand(0, 6), pick(ROCK_PALETTE), 0.09, 0);
  }

  return builder;
}
