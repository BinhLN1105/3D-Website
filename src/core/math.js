import * as THREE from 'three';

/** Full circle in radians (2π). */
export const TAU = Math.PI * 2;

/** World up vector (0, 1, 0). */
export const UP = new THREE.Vector3(0, 1, 0);

/** Convenience factory for THREE.Vector3. */
export const vec3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/**
 * Polar horizontal vector with optional vertical offset.
 * Note: x = sin(angle) * radius, z = cos(angle) * radius.
 */
export const polar = (angle, radius = 1, y = 0) =>
  vec3(Math.sin(angle) * radius, y, Math.cos(angle) * radius);

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;

/** Cubic Hermite smoothstep interpolation. */
export const smoothstep = (edge0, edge1, x) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

// Deterministic linear congruential PRNG (keeps island generation reproducible).
let rngState = 22314787;

export function setSeed(seed) {
  rngState = seed;
}

export function rand(min = 0, max = 1) {
  rngState = (Math.imul(1664525, rngState) + 1013904223) >>> 0;
  return lerp(min, max, rngState / 4294967296);
}

export const pick = (list) => list[Math.floor(rand(0, list.length))];

/** Integer 3D hash returning [-1, 1]. */
function hash3(ix, iy, iz) {
  let n = Math.imul(ix, 1619) + Math.imul(iy, 31337) + Math.imul(iz, 6971);
  n = (n << 13) ^ n;
  return (
    ((Math.imul(n, Math.imul(Math.imul(n, n), 15731) + 789221) + 1376312589) & 2147483647) /
      1073741824 -
    1
  );
}

/** Smooth 3D value noise in [-1, 1]. */
export function noise3D(x, y, z = 0) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smoothstep(0, 1, x - ix);
  const fy = smoothstep(0, 1, y - iy);
  const fz = smoothstep(0, 1, z - iz);

  function plane(pz) {
    return lerp(
      lerp(hash3(ix, iy, pz), hash3(ix + 1, iy, pz), fx),
      lerp(hash3(ix, iy + 1, pz), hash3(ix + 1, iy + 1, pz), fx),
      fy
    );
  }
  return lerp(plane(iz), plane(iz + 1), fz);
}

/** Convert 24-bit hex color integer to normalized [r, g, b] array with optional brightness scale. */
export const hexToRgb = (hex, scale = 1) => [
  ((hex >> 16) / 255) * scale,
  (((hex >> 8) & 255) / 255) * scale,
  ((hex & 255) / 255) * scale,
];

/** Scale an [r, g, b] color triplet. */
export const scaleRgb = (rgb, factor) => [rgb[0] * factor, rgb[1] * factor, rgb[2] * factor];

/** Linearly blend two [r, g, b] color triplets. */
export const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
