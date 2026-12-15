import * as THREE from 'three';
import { vec3, smoothstep } from '../core/math.js';
import { createButterfliesAndPetals } from '../fauna/butterflies.js';

const CELL_SIZE = 0.32;
const toCell = (coord) => Math.floor(coord / CELL_SIZE);
const hashCell = (cx, cy, cz) => cx + 4096 * cy + 131072 * cz;

const ISLAND_BOUNDS = new THREE.Box3(vec3(-9, -0.01, -6), vec3(9, 7, 6));

// Reusable scratch vectors for ray-triangle intersection
const v0 = vec3();
const v1 = vec3();
const v2 = vec3();
const hitPoint = vec3();
const boxEntry = vec3();

/**
 * Spatial 3D voxel hash grid for fast cursor raycasting (DDA traversal) and
 * physical spring-damper bending of individual grass blades, flowers, canopy leaves,
 * and floating lotus pads via the dynamic `flex` vertex attribute.
 */
export function createBrushPhysics(renderer, initialMeshes, spawnRipple) {
  const { u: uniforms, fish, cam } = renderer;
  const cells = new Map();
  const activeStems = new Set();
  const dirtyRanges = new Map();
  const flowerPerches = [];
  const meshEntries = [];

  const getCell = (cx, cy, cz) => {
    const id = hashCell(cx, cy, cz);
    if (!cells.has(id)) {
      cells.set(id, { id, triangles: [], stems: [] });
    }
    return cells.get(id);
  };

  function register(mesh) {
    const freeSlot = meshEntries.indexOf(null);
    const slot = freeSlot < 0 ? meshEntries.length : freeSlot;
    const touchedCells = new Set();
    const geometry = mesh.geometry;
    const { position, origin, traits } = geometry.attributes;
    const indices = geometry.index.array;

    // Normalized Int16 flex displacement (x, z) updated in 512-vertex chunks
    const flexAttr = new THREE.BufferAttribute(new Int16Array(position.count * 2), 2, true).setUsage(
      THREE.DynamicDrawUsage
    );
    geometry.setAttribute('flex', flexAttr);

    // Index all triangles into spatial cells
    for (let i = 0; i < indices.length; i += 3) {
      v0.fromBufferAttribute(position, indices[i]);
      v1.fromBufferAttribute(position, indices[i + 1]);
      v2.fromBufferAttribute(position, indices[i + 2]);

      const minX = toCell(Math.min(v0.x, v1.x, v2.x));
      const maxX = toCell(Math.max(v0.x, v1.x, v2.x));
      const minY = toCell(Math.min(v0.y, v1.y, v2.y));
      const maxY = toCell(Math.max(v0.y, v1.y, v2.y));
      const minZ = toCell(Math.min(v0.z, v1.z, v2.z));
      const maxZ = toCell(Math.max(v0.z, v1.z, v2.z));

      for (let cz = minZ; cz <= maxZ; cz++) {
        for (let cy = minY; cy <= maxY; cy++) {
          for (let cx = minX; cx <= maxX; cx++) {
            const cell = getCell(cx, cy, cz);
            cell.triangles.push(i * 64 + slot);
            if (slot >= 4) touchedCells.add(cell);
          }
        }
      }
    }

    // Group vertices sharing a common `origin` into bendable stem/leaf springs
    let currentStem;
    for (let i = 0; i < position.count; i++) {
      const kind = traits.getX(i);
      if (kind !== 4 && kind !== 5 && kind !== 6 && kind !== 8) continue;

      v0.fromBufferAttribute(origin, i);
      if (!currentStem || i !== currentStem.end || !v0.equals(currentStem.base)) {
        const seed = Math.sin(i * 33.719 + slot) * 0.5 + 0.5;
        currentStem = {
          base: v0.clone(),
          point: v0.clone(),
          flex: flexAttr,
          start: i,
          end: i,
          k: kind,
          x: 0,
          z: 0,
          vx: 0,
          vz: 0,
          seed,
        };
        const cell = getCell(toCell(v0.x), toCell(v0.y), toCell(v0.z));
        cell.stems.push(currentStem);
        if (slot >= 4) touchedCells.add(cell);
      }

      if (kind === 6 && currentStem.k !== 6) {
        currentStem.k = 6;
        if (slot === 3 && v0.y > 0.07) {
          flowerPerches.push(currentStem.point);
        }
      }

      currentStem.end = i + 1;
      if (position.getY(i) > currentStem.point.y) {
        currentStem.point.fromBufferAttribute(position, i);
      }
    }

    meshEntries[slot] = { position, indices, traits, mesh };

    if (slot >= 4) {
      mesh.userData.onRemove = () => {
        meshEntries[slot] = null;
        for (const cell of touchedCells) {
          cell.triangles = cell.triangles.filter((triId) => triId % 64 !== slot);
          cell.stems = cell.stems.filter((stem) => stem.flex !== flexAttr);
          if (!cell.stems.length && !cell.triangles.length) {
            cells.delete(cell.id);
          }
        }
        for (const stem of activeStems) {
          if (stem.flex === flexAttr) activeStems.delete(stem);
        }
      };
    }
  }

  initialMeshes.forEach(register);

  const butterflies = createButterfliesAndPetals(renderer, flowerPerches, spawnRipple);
  const waterPlane = new THREE.Plane(vec3(0, 1, 0), 0);
  const raycaster = new THREE.Raycaster();

  /** DDA voxel-accelerated raycast against the water plane and all registered garden triangles. */
  function pick(clientX, clientY) {
    raycaster.setFromCamera(new THREE.Vector2((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2), cam);
    const ray = raycaster.ray;
    if (!ray.intersectPlane(waterPlane, hitPoint)) return;

    let bestHit = { point: hitPoint.clone(), kind: -1 };
    let bestDistSq = hitPoint.distanceToSquared(ray.origin);
    if (!ray.intersectBox(ISLAND_BOUNDS, boxEntry)) return bestHit;

    const dir = ray.direction;
    let cx = toCell(boxEntry.x);
    let cy = toCell(boxEntry.y);
    let cz = toCell(boxEntry.z);

    const stepX = Math.sign(dir.x);
    const stepY = Math.sign(dir.y);
    const stepZ = Math.sign(dir.z);
    const tDeltaX = CELL_SIZE / Math.abs(dir.x);
    const tDeltaY = CELL_SIZE / Math.abs(dir.y);
    const tDeltaZ = CELL_SIZE / Math.abs(dir.z);

    const nextBoundary = (coord, cell, axisDir) =>
      axisDir ? ((cell + (axisDir > 0 ? 1 : 0)) * CELL_SIZE - coord) / axisDir : Infinity;

    let tMaxX = nextBoundary(boxEntry.x, cx, dir.x);
    let tMaxY = nextBoundary(boxEntry.y, cy, dir.y);
    let tMaxZ = nextBoundary(boxEntry.z, cz, dir.z);
    const entryDist = ray.origin.distanceTo(boxEntry);

    for (let step = 0; step < 136; step++) {
      const cell = cells.get(hashCell(cx, cy, cz));
      if (cell) {
        for (const triCode of cell.triangles) {
          const slot = triCode % 64;
          const triOffset = (triCode - slot) / 64;
          const { position, indices, traits, mesh } = meshEntries[slot];
          const i0 = indices[triOffset];
          const kind = traits.getX(i0);

          if (
            (uniforms.growth.value < 0.98 && kind >= 3) ||
            (slot >= 4 && uniforms.time.value - mesh.material.uniforms.plant.value.z < traits.getZ(i0) + 1.65) ||
            (uniforms.season.value.w > 0.75 && (kind === 6 || kind === 8))
          ) {
            continue;
          }

          v0.fromBufferAttribute(position, i0);
          v1.fromBufferAttribute(position, indices[triOffset + 1]);
          v2.fromBufferAttribute(position, indices[triOffset + 2]);
          if (!ray.intersectTriangle(v0, v1, v2, false, hitPoint)) continue;

          const distSq = hitPoint.distanceToSquared(ray.origin);
          if (distSq < bestDistSq) {
            bestDistSq = distSq;
            bestHit = { point: hitPoint.clone(), kind, mesh, old: traits.getZ(i0) > 0.9 };
          }
        }
      }

      const tNext = Math.min(tMaxX, tMaxY, tMaxZ);
      if ((entryDist + tNext) ** 2 >= bestDistSq) break;

      if (tNext === tMaxX) {
        cx += stepX;
        tMaxX += tDeltaX;
      } else if (tNext === tMaxY) {
        cy += stepY;
        tMaxY += tDeltaY;
      } else {
        cz += stepZ;
        tMaxZ += tDeltaZ;
      }
    }

    return bestHit;
  }

  /** Apply an impulse along `pushDir` to nearby foliage stems around `hit`. */
  function impulseStems(hit, pushDir, strength) {
    const p = hit.point;
    const cx = toCell(p.x);
    const cy = toCell(p.y);
    const cz = toCell(p.z);

    for (let z = cz - 2; z <= cz + 2; z++) {
      for (let y = cy - 2; y <= cy + 2; y++) {
        for (let x = cx - 2; x <= cx + 2; x++) {
          const cell = cells.get(hashCell(x, y, z));
          if (!cell) continue;
          for (const stem of cell.stems) {
            const radius = stem.k === 8 ? 0.36 : stem.k === 4 ? 0.44 : 0.286;
            const distSq = stem.point.distanceToSquared(p);
            if (distSq >= radius * radius) continue;
            const falloff = (1 - distSq / (radius * radius)) * strength * (0.55 + 0.8 * stem.seed);
            const gain = stem.k === 8 ? 1.9 : stem.k === 4 ? 9.6 : 12.2;
            stem.vx += falloff * gain * pushDir.x;
            stem.vz += falloff * gain * pushDir.z;
            activeStems.add(stem);
          }
        }
      }
    }
  }

  let lastCursor;
  let lastRippleTime = -10;
  let lastScatterTime = -10;
  const pushDir = vec3();
  const camForwardXZ = vec3();

  /** Handle pointer hover brushing across water, foliage, trees, and butterflies. */
  function brush(clientX, clientY) {
    const time = uniforms.time.value;
    const prev = lastCursor;
    lastCursor = { x: clientX, y: clientY, time };
    if (!prev || prev.time + 0.35 < time) return;

    const dx = clientX - prev.x;
    const dy = clientY - prev.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.35) return;

    const speed = dist / Math.max(0.012, time - prev.time);
    const intensity = smoothstep(28, 990, speed);

    pushDir.setFromMatrixColumn(cam.matrixWorld, 0);
    camForwardXZ.set(pushDir.z, 0, -pushDir.x);
    pushDir.multiplyScalar(dx).addScaledVector(camForwardXZ, dy).normalize();

    const samples = Math.min(4, Math.ceil(dist / 11));
    for (let i = 1; i <= samples; i++) {
      const hit = pick(prev.x + (dx * i) / samples, prev.y + (dy * i) / samples);
      if (!hit) continue;
      const { point, kind } = hit;

      if (kind === -1 || kind === 8) {
        if (time - lastRippleTime > 0.195 && speed > 42) {
          lastRippleTime = time;
          spawnRipple(point.x, point.z, 0.11 + 0.22 * intensity);
        }
        if (point.lengthSq() < 169) fish.disturb(point, intensity);
        if (kind < 0) impulseStems(hit, pushDir, 0.47);
      }
      if (kind < 0) continue;

      const brushStrength = Math.min(1, dist / (samples * 13)) * (0.48 + 0.63 * intensity);
      if (kind >= 4 || kind === 1) impulseStems(hit, pushDir, brushStrength);
      butterflies.startle(point, pushDir);
    }
  }

  /** Step damped harmonic oscillators for brushed stems and upload modified attribute ranges to GPU. */
  function update(dt) {
    for (const stem of activeStems) {
      const omega = (stem.k === 8 ? 5 : stem.k === 4 ? 16 : stem.k === 6 ? 8 : 12) * (1 + stem.seed * 0.39);
      const damp = omega * (stem.k === 4 ? 0.41 : 0.51);
      const maxBend = stem.k === 8 ? 0.19 : 0.73;

      for (let rem = dt; rem > 0; rem -= 0.009) {
        const step = Math.min(rem, 0.009);
        stem.vx -= (stem.x * omega * omega + 2 * damp * stem.vx) * step;
        stem.vz -= (stem.z * omega * omega + 2 * damp * stem.vz) * step;
        stem.x += stem.vx * step;
        stem.z += stem.vz * step;

        const mag = Math.hypot(stem.x, stem.z);
        if (mag > maxBend) {
          stem.x *= maxBend / mag;
          stem.z *= maxBend / mag;
          stem.vx *= 0.35;
          stem.vz *= 0.35;
        }
      }

      if (Math.abs(stem.x) + Math.abs(stem.z) + 0.09 * (Math.abs(stem.vx) + Math.abs(stem.vz)) < 0.001) {
        activeStems.delete(stem);
        stem.x = stem.z = stem.vx = stem.vz = 0;
      }

      const flexAttr = stem.flex;
      for (let v = stem.start; v < stem.end; v++) {
        flexAttr.setXY(v, stem.x, stem.z);
      }

      if (!dirtyRanges.has(flexAttr)) dirtyRanges.set(flexAttr, new Set());
      for (let chunk = stem.start >> 9; chunk <= (stem.end - 1) >> 9; chunk++) {
        dirtyRanges.get(flexAttr).add(chunk);
      }
    }

    for (const [attr, chunks] of dirtyRanges) {
      for (const chunk of chunks) {
        attr.addUpdateRange(chunk * 1024, Math.min(1024, attr.array.length - chunk * 1024));
      }
      attr.needsUpdate = true;
    }
    dirtyRanges.clear();

    butterflies.update(dt);
  }

  /** Gently shake a tree canopy around `point` and shed fluttering seasonal leaves/petals. */
  function shakeTree(point) {
    // If tapped on lower trunk, center the canopy rustle slightly higher where the foliage crowns
    const center = vec3(point.x, Math.max(point.y, 2.55), point.z);
    const angle = Math.random() * Math.PI * 2;
    const dir = vec3(Math.cos(angle), 0, Math.sin(angle));

    const cx = toCell(center.x);
    const cy = toCell(center.y);
    const cz = toCell(center.z);
    const maxRadSq = 1.95 * 1.95;

    for (let z = cz - 5; z <= cz + 5; z++) {
      for (let y = cy - 4; y <= cy + 6; y++) {
        for (let x = cx - 5; x <= cx + 5; x++) {
          const cell = cells.get(hashCell(x, y, z));
          if (!cell) continue;
          for (const stem of cell.stems) {
            // Strictly shake tree canopy leaves only (k === 4 & above ground shrubs), leaving island grass & ground flowers untouched
            if (stem.k !== 4 || stem.point.y < 1.35) continue;
            const dSq = stem.point.distanceToSquared(center);
            if (dSq >= maxRadSq) continue;
            const falloff = (1 - dSq / maxRadSq) * (0.45 + 0.85 * stem.seed);
            const swirl = (stem.seed - 0.5) * 1.2;
            const sx = dir.x * Math.cos(swirl) - dir.z * Math.sin(swirl);
            const sz = dir.x * Math.sin(swirl) + dir.z * Math.cos(swirl);
            stem.vx += falloff * 5.2 * sx;
            stem.vz += falloff * 5.2 * sz;
            activeStems.add(stem);
          }
        }
      }
    }

    // Shed 3 gentle bursts of seasonal leaves/petals drifting down from the shaken branches
    for (let b = 0; b < 3; b++) {
      const a = angle + b * 2.1 + (Math.random() - 0.5) * 0.5;
      const r = 0.28 + Math.random() * 0.72;
      const dropPos = vec3(
        center.x + Math.cos(a) * r,
        center.y + 0.15 + Math.random() * 0.65,
        center.z + Math.sin(a) * r
      );
      butterflies.scatter(dropPos, dir, 0.55 + Math.random() * 0.35);
    }
    butterflies.startle(center, dir);
  }

  return {
    register,
    pick,
    brush,
    shakeTree,
    update,
    leave() {
      lastCursor = null;
    },
  };
}
