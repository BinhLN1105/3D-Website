import * as THREE from 'three';
import { TAU, UP, vec3, polar, scaleRgb } from './math.js';

/**
 * Material/vertex surface kinds encoded into `traits.x` for the garden shaders
 * and physical brush interaction.
 */
export const SurfaceKind = {
  PAVILION: 0,
  GROUND: 1,
  ROCK: 2,
  WOOD: 3,
  CANOPY_LEAF: 4,
  GRASS_STEM: 5,
  FLOWER: 6,
  LOTUS_PAD: 8,
};

/**
 * Dynamic interleaved procedural mesh builder.
 *
 * Each vertex stores 12 floats:
 *   - position (3)
 *   - normal   (3)
 *   - pigment  (3)  base RGB color
 *   - traits   (3)  [kind, tipWeight/progress, delay/flag]
 * Plus a separate `origin` (3) attribute recording the stem/leaf anchor root
 * used for wind sway, growth animation, snow shedding, and spring-damper bending.
 */
export class MeshBuilder {
  constructor() {
    this.vertexCount = 0;
    this.indexCount = 0;
    this.data = new Float32Array(12 * 8192);
    this.indices = new Uint32Array(8192 * 3);
    this.kind = 0;
    this.root = vec3();
    this.delay = 0;
    this.roots = new Float32Array(8192 * 3);
  }

  vert(pos, normal, rgb, tipWeight = 0) {
    let offset = this.vertexCount * 12;
    let data = this.data;

    if (offset >= data.length) {
      this.data = new Float32Array(data.length * 2);
      this.data.set(data);
      data = this.data;

      const nextRoots = new Float32Array(this.roots.length * 2);
      nextRoots.set(this.roots);
      this.roots = nextRoots;
    }

    this.root.toArray(this.roots, 3 * this.vertexCount);
    data[offset] = pos.x;
    data[offset + 1] = pos.y;
    data[offset + 2] = pos.z;
    data[offset + 3] = normal.x;
    data[offset + 4] = normal.y;
    data[offset + 5] = normal.z;
    data[offset + 6] = rgb[0];
    data[offset + 7] = rgb[1];
    data[offset + 8] = rgb[2];
    data[offset + 9] = this.kind;
    data[offset + 10] = tipWeight;
    data[offset + 11] = this.delay;

    return this.vertexCount++;
  }

  tri(a, b, c) {
    let indices = this.indices;
    if (this.indexCount >= indices.length) {
      this.indices = new Uint32Array(indices.length * 2);
      this.indices.set(indices);
      indices = this.indices;
    }
    indices[this.indexCount++] = a;
    indices[this.indexCount++] = b;
    indices[this.indexCount++] = c;
  }

  quad(a, b, c, d) {
    this.tri(a, b, d);
    this.tri(b, c, d);
  }

  /** Finalize buffers into a THREE.Mesh and release temporary typed arrays. */
  mesh(material) {
    const geometry = new THREE.BufferGeometry();
    const interleaved = new THREE.InterleavedBuffer(this.data.slice(0, this.vertexCount * 12), 12);

    ['position', 'normal', 'pigment', 'traits'].forEach((name, idx) => {
      geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(interleaved, 3, idx * 3));
    });

    geometry.setAttribute(
      'origin',
      new THREE.BufferAttribute(this.roots.slice(0, 3 * this.vertexCount), 3)
    );
    geometry.setIndex(new THREE.BufferAttribute(this.indices.slice(0, this.indexCount), 1));

    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;

    this.roots = null;
    this.data = null;
    this.indices = null;
    return mesh;
  }

  /** Extrude a circular tube along a polyline with optional bark corrugation & end caps. */
  tube(points, radii, rgb, radialSegments = 6, roughness = 0, capped = false) {
    let frameUp = vec3(1, 0, 0);
    const startVertex = this.vertexCount;

    for (let i = 0; i < points.length; i++) {
      const tangent = points[Math.min(i + 1, points.length - 1)]
        .clone()
        .sub(points[Math.max(i - 1, 0)])
        .normalize();

      if (Math.abs(frameUp.dot(tangent)) > 0.98) {
        frameUp = vec3(0, 0, 1);
      }

      const side = tangent.clone().cross(frameUp).normalize();
      frameUp = side.clone().cross(tangent).normalize();

      const radius = typeof radii === 'number' ? radii : radii[i];

      for (let s = 0; s < radialSegments; s++) {
        const angle = ((s + i * roughness * 0.31) * TAU) / radialSegments;
        const barkWave = Math.sin(s * 42.2 + i * 0.3) * roughness;
        const radial = frameUp
          .clone()
          .multiplyScalar(Math.cos(angle))
          .addScaledVector(side, Math.sin(angle));

        const v = this.vert(
          points[i].clone().addScaledVector(radial, radius * (1 + barkWave)),
          radial,
          scaleRgb(rgb, 1 + barkWave * 1.4),
          i / (points.length - 1)
        );

        const next = s === radialSegments - 1 ? v - radialSegments + 1 : v + 1;
        if (i) {
          this.quad(v - radialSegments, next - radialSegments, next, v);
        }
      }
    }

    if (capped) {
      for (let s = 1; s < radialSegments - 1; s++) {
        const endStart = this.vertexCount - radialSegments;
        this.tri(startVertex, startVertex + s + 1, startVertex + s);
        this.tri(endStart, endStart + s, endStart + s + 1);
      }
    }
  }

  /** Capped tapered cylinder between two points. */
  line(from, to, radiusStart, rgb, radialSegments = 6, radiusEnd = radiusStart) {
    this.tube([from, to], [radiusStart, radiusEnd], rgb, radialSegments, 0, true);
  }

  /** Ellipsoid / sphere primitive. */
  ball(center, scale, rgb, radialSegments = 8, rings = 6) {
    for (let r = 0; r <= rings; r++) {
      const phi = (Math.PI * r) / rings;
      for (let s = 0; s < radialSegments; s++) {
        const dir = polar((TAU * s) / radialSegments, Math.sin(phi), Math.cos(phi));
        const v = this.vert(dir.clone().multiply(scale).add(center), dir, rgb, r / rings);
        if (r) {
          const next = s === radialSegments - 1 ? v - radialSegments + 1 : v + 1;
          this.quad(v - radialSegments, v, next, next - radialSegments);
        }
      }
    }
  }

  /** Flat shaded quad face from 4 corner points. */
  face(a, b, c, d, rgb) {
    const normal = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    const start = this.vert(a, normal, rgb);
    this.vert(b, normal, rgb);
    this.vert(c, normal, rgb);
    this.vert(d, normal, rgb);
    this.quad(start, start + 1, start + 2, start + 3);
  }

  /** Rotated box centered at `center` with dimensions (width, height, depth) rotated around Y. */
  box(center, width, height, depth, rgb, yaw = 0) {
    const corners = [];
    for (let i = 0; i < 8; i++) {
      corners.push(
        vec3(
          ((i & 1 ? 1 : -1) * width) / 2,
          ((i & 2 ? 1 : -1) * height) / 2,
          ((i & 4 ? 1 : -1) * depth) / 2
        )
          .applyAxisAngle(UP, yaw)
          .add(center)
      );
    }
    const faces = [
      [4, 5, 7, 6],
      [1, 0, 2, 3],
      [2, 6, 7, 3],
      [0, 1, 5, 4],
      [5, 1, 3, 7],
      [0, 4, 6, 2],
    ];
    for (const [i0, i1, i2, i3] of faces) {
      this.face(corners[i0], corners[i1], corners[i2], corners[i3], rgb);
    }
  }

  /** Structural beam connecting two endpoints. */
  beam(from, to, depth, height, rgb) {
    const mid = from.clone().lerp(to, 0.5);
    this.box(mid, from.distanceTo(to) + 0.002, height, depth, rgb, Math.atan2(from.z - to.z, to.x - from.x));
  }

  /** Diamond-shaped arched leaf or petal quad. */
  leaf(base, lengthVec, halfWidthVec, baseRgb, tipRgb, archHeight = 0.02) {
    if (this.kind === SurfaceKind.CANOPY_LEAF) {
      this.root = base;
    }
    const normal = lengthVec.clone().cross(halfWidthVec).normalize();
    if (normal.y < 0) normal.negate();

    const mid = base.clone().addScaledVector(lengthVec, 0.48);
    mid.y += archHeight;

    const v0 = this.vert(base, normal, baseRgb);
    this.vert(mid.clone().add(halfWidthVec), normal, tipRgb, 0.52);
    this.vert(base.clone().add(lengthVec), normal, tipRgb, 1);
    this.vert(mid.sub(halfWidthVec), normal, tipRgb, 0.52);
    this.quad(v0, v0 + 1, v0 + 2, v0 + 3);
  }
}
