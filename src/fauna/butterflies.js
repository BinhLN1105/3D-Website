import * as THREE from 'three';
import { TAU, vec3, polar, smoothstep, rand, pick, hexToRgb, scaleRgb } from '../core/math.js';
import { MeshBuilder } from '../core/MeshBuilder.js';
import { terrainHeight } from '../geometry/terrain.js';

function createPigmentMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 pigment;
      varying vec3 c;
      void main() {
        c = pigment * (.78 + .23 * abs((normalMatrix * normal).z));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 c;
      void main() {
        gl_FragColor = vec4(c, 1.);
      }
    `,
  });
}

function buildButterflyMesh(material, wingHex) {
  const bodyBuilder = new MeshBuilder();
  bodyBuilder.line(vec3(-0.045, 0, 0), vec3(0.049, 0, 0), 0.007, hexToRgb(5584677), 5, 0.004);
  const butterfly = bodyBuilder.mesh(material);

  for (const side of [-1, 1]) {
    const wingBuilder = new MeshBuilder();
    for (let lobe = 0; lobe < 2; lobe++) {
      const span = lobe ? 0.071 : 0.1;
      const rgb = hexToRgb(wingHex, lobe ? 0.91 : 1.18);
      const hub = wingBuilder.vert(vec3(lobe ? 0.022 : -0.018, 0.004, 0), vec3(0, 1, 0), scaleRgb(rgb, 0.62));
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * TAU;
        const r = 0.48 + 0.5 * Math.sin(a);
        const pt = vec3(
          (lobe ? 0.027 : -0.017) + Math.cos(a) * 0.045 - r * (lobe ? 0.006 : 0.056),
          0.012 * r,
          side * span * r
        );
        const v = wingBuilder.vert(pt, vec3(0, 1, 0), scaleRgb(rgb, 1.07 - 0.16 * Math.cos(a)));
        if (i) wingBuilder.tri(hub, v - 1, v);
      }
    }
    const wing = wingBuilder.mesh(material);
    wing.userData.sign = side;
    butterfly.add(wing);
  }

  return butterfly;
}

/**
 * Manage perched butterflies (which startle and flutter to nearby flowers when brushed)
 * and fluttering seasonal leaves/petals shaken loose from tree canopies.
 */
export function createButterfliesAndPetals({ scene, u: uniforms }, flowerPerches, spawnRipple) {
  const material = createPigmentMaterial();
  const fallenPetals = [];
  const butterflies = [];
  const group = new THREE.Group();
  scene.add(group);

  // Two harmonious natural leaf/frost tones per season matching the ancient tree canopy in garden.glsl.js:
  // 0 = Spring (lush young green), 1 = Summer (deep cool emerald), 2 = Autumn (amber gold & russet), 3 = Winter (frosted snow)
  const seasonalLeafPalettes = [
    [0x86b847, 0xb2d462],
    [0x488a54, 0x62a368],
    [0xe6a52c, 0xd46224],
    [0xe4eef4, 0xc9d6de],
  ];
  const petalGeometries = seasonalLeafPalettes.map((pair, seasonIdx) =>
    pair.map((hex) => {
      const b = new MeshBuilder();
      const rgb = hexToRgb(hex, 1.04);
      b.leaf(
        vec3(-0.066, 0, 0),
        vec3(0.125, 0.005, 0),
        vec3(0, 0, seasonIdx === 1 ? 0.032 : 0.039),
        scaleRgb(rgb, 0.72),
        rgb,
        0.017
      );
      return b.mesh(material).geometry;
    })
  );

  function scatter(origin, pushDir, intensity) {
    const seasonArr = uniforms.season.value.toArray();
    const seasonGeos = petalGeometries[seasonArr.indexOf(Math.max(...seasonArr))];
    for (let i = 0; i < 2 + 3 * intensity && fallenPetals.length < 44; i++) {
      const mesh = new THREE.Mesh(seasonGeos[i % seasonGeos.length], material);
      const velocity = polar(rand(0, TAU), rand(0.12, 0.49), rand(0.19, 0.58));
      mesh.layers.set(2);
      mesh.position.copy(origin).addScaledVector(velocity, rand(0.016, 0.24));
      group.add(mesh);
      fallenPetals.push({
        mesh,
        v: velocity.addScaledVector(pushDir, 0.37 + intensity),
        age: 0,
        phase: rand(0, TAU),
        settled: -1,
      });
    }
  }

  function nearestPerch(target) {
    let best = null;
    let bestDistSq = 2.4;
    for (const perch of flowerPerches) {
      const dSq = perch.distanceToSquared(target);
      if (dSq < bestDistSq) {
        best = perch;
        bestDistSq = dSq;
      }
    }
    return best || target;
  }

  function spawnButterfly(nearPos, wingHex, index) {
    const mesh = buildButterflyMesh(material, wingHex);
    mesh.traverse((child) => child.layers.set(2));
    mesh.position.copy(nearestPerch(nearPos));
    mesh.rotation.y = index * 2.42;
    group.add(mesh);
    butterflies.push({
      m: mesh,
      start: mesh.position.clone(),
      end: mesh.position.clone(),
      push: vec3(),
      age: 10,
      phase: index * 1.73,
      duration: 3,
    });
  }

  spawnButterfly(vec3(-1.21, 0.79, 1.47), 16773835, 0);
  spawnButterfly(vec3(3.79, 0.81, 1.84), 16764759, 1);
  spawnButterfly(vec3(-4.67, 0.62, 1.87), 16772536, 2);
  spawnButterfly(vec3(0.873, 1.14, 0.56), 16769195, 3);

  function startle(point, pushDir) {
    for (const bf of butterflies) {
      if (bf.m.position.distanceToSquared(point) > 0.92 || bf.age < bf.duration) continue;
      bf.age = 0;
      bf.duration = rand(2.56, 4.23);
      bf.start.copy(bf.m.position);
      bf.push.copy(pushDir).multiplyScalar(rand(0.38, 0.97));
      const candidates = flowerPerches.filter((p) => p.y > 0.27 && p.distanceToSquared(point) < 6 && p.distanceToSquared(point) > 0.52);
      if (candidates.length) bf.end.copy(pick(candidates));
    }
  }

  function update(dt) {
    const time = uniforms.time.value;

    // Update drifting fallen petals/leaves
    for (let i = fallenPetals.length - 1; i >= 0; i--) {
      const item = fallenPetals[i];
      const mesh = item.mesh;
      const pos = mesh.position;
      const age = (item.age += dt);

      if (item.settled < 0) {
        const w = age * 4.7 + item.phase;
        item.v.y += (-0.84 - item.v.y) * dt * 3.14;
        item.v.x += (0.31 + 0.48 * Math.sin(w * 0.62) - item.v.x) * dt * 1.86;
        item.v.z += (0.22 + 0.35 * Math.cos(w) - item.v.z) * dt * 1.86;
        pos.addScaledVector(item.v, dt);
        pos.y += 0.21 * Math.sin(w) * dt;
        mesh.rotation.set(w * 0.82, w * 0.63, 0.69 * Math.sin(w));

        const floorY = Math.max(0.012, terrainHeight(pos.x, pos.z) + 0.016);
        if (pos.y < floorY) {
          if (floorY === 0.012) spawnRipple(pos.x, pos.z, 0.135);
          pos.y = floorY;
          item.settled = age;
        }
      } else {
        mesh.rotation.x *= Math.exp(-dt * 9);
        mesh.rotation.z *= Math.exp(-dt * 9);
        if (pos.y < 0.03) pos.x += dt * 0.063;
      }

      mesh.scale.setScalar(smoothstep(0, 0.14, age) * (1 - smoothstep(6.2, 8.2, age)));
      if (age > 8.2) {
        group.remove(mesh);
        fallenPetals.splice(i, 1);
      }
    }

    // Update butterflies
    for (const bf of butterflies) {
      bf.age += dt;
      const u = Math.min(1, bf.age / bf.duration);
      const arc = Math.sin(Math.PI * u);
      const flutter = bf.age * 4.86 + bf.phase;
      const mesh = bf.m;

      mesh.scale.setScalar(smoothstep(0.7, 1, uniforms.growth.value) * (1 - uniforms.season.value.w));

      if (u < 1) {
        mesh.position.lerpVectors(bf.start, bf.end, smoothstep(0, 1, u)).addScaledVector(bf.push, arc * (1 - u));
        mesh.position.x += 0.31 * arc * Math.sin(flutter * 1.17);
        mesh.position.z += 0.37 * arc * Math.cos(flutter);
        mesh.position.y += Math.pow(arc, 0.68) * (0.673 + 0.18 * Math.sin(flutter * 1.84) + 0.24 * Math.sin(bf.phase));
        mesh.rotation.y = bf.phase + 1.65 * Math.cos(flutter * 0.73);
        mesh.rotation.z = 0.41 * Math.sin(flutter) * arc;
      } else {
        mesh.position.copy(bf.end);
      }

      const wingAngle = u < 1 ? 0.65 + 0.77 * Math.sin(bf.age * 44 + bf.phase) : 0.93 + 0.182 * Math.sin(3.64 * time + bf.phase);
      for (const wing of mesh.children) {
        wing.rotation.x = -wing.userData.sign * wingAngle;
      }
    }
  }

  return { update, scatter, startle };
}
