import * as THREE from 'three';
import { TAU, vec3, lerp, smoothstep, hexToRgb } from '../core/math.js';
import { MeshBuilder } from '../core/MeshBuilder.js';
import { koiVertexShader, koiFragmentShader } from '../shaders/koi.glsl.js';

// Cross-section profile [x, halfWidth, halfHeight, centerOffset] from nose to tail
const KOI_PROFILE = [
  [0.54, 0.005, 0.006, -0.011],
  [0.519, 0.026, 0.025, -0.006],
  [0.463, 0.047, 0.047, 0.003],
  [0.38, 0.062, 0.071, 0.009],
  [0.291, 0.071, 0.089, 0.011],
  [0.163, 0.075, 0.097, 0.012],
  [0.031, 0.07, 0.088, 0.009],
  [-0.13, 0.058, 0.072, 0.002],
  [-0.274, 0.039, 0.048, 0],
  [-0.398, 0.022, 0.033, 0],
  [-0.483, 0.012, 0.025, 0.002],
];

// [initialAngle, orbitDirection, orbitRadiusMultiplier, scale, patternHex]
const KOI_CONFIGS = [
  [-0.735, 1, 1.031, 1.08, 15547672],
  [-0.977, 1, 1.136, 0.81, 15886114],
  [0.79, -1, 1.07, 1.01, 16623149],
  [1.017, -1, 1.183, 0.86, 15287842],
  [2.73, -1, 1.123, 0.96, 16758072],
  [-2.6, 1, 1.077, 1.11, 15089698],
];

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clampSym = (v, limit) => Math.max(-limit, Math.min(limit, v));

/** Build procedural koi body, eyes, barbels, and dorsal/pectoral/pelvic/caudal fins. */
function buildKoiGeometry() {
  const b = new MeshBuilder();
  const baseCream = hexToRgb(16773076);
  const spine = new THREE.CatmullRomCurve3(KOI_PROFILE.map(([x, w, h]) => vec3(x, w, h))).getPoints(42);

  for (let i = 0; i < spine.length; i++) {
    const pt = spine[i];
    const camber = 0.012 * Math.sin((0.54 - pt.x) * 5.8) - 0.011 * smoothstep(0.435, 0.54, pt.x);
    const tangent = spine[Math.min(i + 1, 42)].clone().sub(spine[Math.max(i - 1, 0)]);

    for (let s = 0; s < 20; s++) {
      const angle = (TAU * s) / 20;
      const normal = vec3(
        (tangent.y * Math.sin(angle) ** 2 + tangent.z * Math.cos(angle) ** 2) / -tangent.x,
        Math.cos(angle) * 0.81,
        Math.sin(angle)
      ).normalize();
      const v = b.vert(vec3(pt.x, camber + pt.z * Math.cos(angle), pt.y * Math.sin(angle)), normal, baseCream);
      const next = s === 19 ? v - 19 : v + 1;
      if (i) b.quad(v - 20, next - 20, next, v);
    }
  }

  function addFinRibbon(rootFn, tipFn, segs, finKind) {
    b.kind = finKind;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const p0 = rootFn(u);
      const p1 = tipFn(u);
      for (let j = 0; j <= 5; j++) {
        const vFrac = j / 5;
        const pos = p0.clone().lerp(p1, vFrac);
        if (finKind === 2) {
          pos.y += 0.019 * Math.sin(Math.PI * vFrac);
        } else {
          pos.z += 0.006 * Math.sin(Math.PI * vFrac);
        }
        const v = b.vert(pos, vec3(0, 0.83, 0.17), baseCream, vFrac);
        if (i && j) b.quad(v - 7, v - 6, v, v - 1);
      }
    }
  }

  // Eyes, barbels, pectoral and pelvic fins (left & right)
  for (const side of [-1, 1]) {
    b.kind = 1;
    const eyePos = vec3(0.424, 0.031, 0.051 * side);
    b.ball(eyePos, vec3(0.013, 0.013, 0.01), hexToRgb(9459506));
    b.ball(eyePos.clone().add(vec3(0.001, 0.002, side * 0.005)), vec3(0.008, 0.008, 0.008), hexToRgb(1185302));
    b.line(vec3(0.508, -0.018, 0.026 * side), vec3(0.451, -0.04, 0.043 * side), 0.0023, baseCream, 4, 0.0006);

    addFinRibbon(
      (u) => vec3(0.269 - 0.079 * u, -0.021, side * 0.066),
      (u) => vec3(0.216 - 0.179 * u, -0.048 + 0.013 * u, side * (0.149 + 0.038 * Math.sin(u * 3.14) - 0.062 * u)),
      13,
      2
    );
    addFinRibbon(
      (u) => vec3(-0.062 - 0.068 * u, -0.043, 0.039 * side),
      (u) => vec3(-0.168 - 0.089 * u, -0.059, side * (0.092 + 0.017 * Math.sin(u * 3.14) - 0.052 * u)),
      9,
      2
    );
  }

  // Dorsal fin & forked tail fin
  addFinRibbon(
    (u) => vec3(0.198 - 0.421 * u, 0.103 - 0.057 * u, 0),
    (u) => vec3(0.102 - 0.391 * u, 0.168 - 0.115 * u, 0),
    14,
    3
  );
  addFinRibbon(
    (u) => vec3(-0.465, (u - 0.5) * 0.05, 0),
    (u) => vec3(-0.627 - 0.111 * Math.pow(Math.abs(u * 2 - 1), 1.6), 0.269 * (u - 0.5), 0.004 * Math.sin(u * 8)),
    26,
    3
  );

  return b.mesh(null).geometry;
}

/**
 * Create the school of 6 koi fish rendered into the underwater pool pass,
 * complete with elliptical island-hugging orbit, collision avoidance,
 * click attraction, and cursor-ripple startle behavior.
 */
export function createKoiSchool() {
  const geo = buildKoiGeometry();
  const scene = new THREE.Scene();

  KOI_CONFIGS.forEach(([angle, sign, radiusScale, scale, patternHex], idx) => {
    const uniforms = {
      beat: { value: idx },
      phase: { value: idx * 2.6 },
      pattern: { value: vec3(...hexToRgb(patternHex, 1.12)) },
      effort: { value: 0.6 },
      bend: { value: 0 },
      clarity: { value: 0.98 },
    };

    const fish = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: koiVertexShader,
        fragmentShader: koiFragmentShader,
        side: THREE.DoubleSide,
      })
    );
    fish.scale.setScalar(scale);
    fish.position.set(8.06 * radiusScale * Math.sin(angle), -0.194, 5.05 * radiusScale * Math.cos(angle));
    fish.rotation.y = Math.atan2(5.05 * sign * Math.sin(angle), 8.06 * sign * Math.cos(angle));
    fish.userData = {
      sign,
      r: radiusScale,
      speed: 0.62,
      turn: 0,
      alert: 0,
      coast: idx * 0.97,
      rest: -1,
      wake: vec3(),
      velocity: vec3(),
    };
    scene.add(fish);
  });

  let lastTime = 0;
  let attractTime = -100;
  const attractPoint = vec3();
  const steer = vec3();
  const diff = vec3();
  const shoreNormal = vec3();
  const relVel = vec3();
  const forward = vec3();
  const sideVec = vec3();

  function update(time) {
    const dt = Math.min(time - lastTime, 0.095);
    lastTime = time;

    scene.children.forEach((fish, idx) => {
      const state = fish.userData;
      const pos = fish.position;
      const uniforms = fish.material.uniforms;
      const ellipseDist = Math.hypot(pos.x / 8.06, pos.z / 5.05);

      forward.set(Math.cos(fish.rotation.y), 0, -Math.sin(fish.rotation.y));
      sideVec.set(-forward.z, 0, forward.x);
      state.velocity.copy(forward).multiplyScalar(state.speed);
      shoreNormal.set(pos.x / 8.06 ** 2, 0, pos.z / 5.05 ** 2).normalize();

      const wander = Math.sin(time * 0.69 + idx * 1.56);
      steer.set(shoreNormal.z * state.sign, 0, -shoreNormal.x * state.sign);
      steer.addScaledVector(shoreNormal, clampSym((state.r + 0.053 * wander - ellipseDist) * 5.7, 1.37));

      const distToLure = attractPoint.distanceTo(pos);
      const lureWeight = (1 - smoothstep(0.85, 3.67, time - attractTime)) * (1 - smoothstep(1.6, 4.3, distToLure));
      const burst = Math.max(0, Math.sin(state.coast)) ** 3;
      state.coast += dt * (1.66 + idx * 0.136);

      let targetSpeed = 0.424 + 0.58 * burst + 0.105 * Math.cos(time * 0.81 + idx);

      if (lureWeight > 0 && state.alert < 0.08) {
        diff.subVectors(attractPoint, pos).setY(0).normalize();
        steer.lerp(diff, lureWeight * 0.9);
        targetSpeed = lerp(targetSpeed, 0.106 + smoothstep(0.47, 2.25, distToLure) * 0.949, lureWeight);
      }

      if (state.alert > 0.01) {
        diff.subVectors(pos, state.wake).setY(0).normalize();
        steer.addScaledVector(diff, 2.45 * state.alert);
        targetSpeed += 1.47 * state.alert;
        state.alert *= Math.exp(-dt * 1.91);
      }

      // Predictive collision avoidance against other koi
      for (const other of scene.children) {
        if (fish === other) continue;
        diff.subVectors(pos, other.position).setY(0);
        const dist = diff.length();
        if (dist > 2.8) continue;

        relVel.subVectors(state.velocity, other.userData.velocity);
        const tClosest = Math.min(1.37, Math.max(0, -relVel.dot(diff) / (relVel.lengthSq() + 0.001)));
        const inFront = diff.dot(forward) < 0;
        const minSep = diff.addScaledVector(relVel, tClosest).length();

        if (inFront && minSep < 0.69) {
          const urgency = (1 - smoothstep(0.17, 0.69, minSep)) * (1 - smoothstep(0.35, 1.38, tClosest));
          const dodgeSide = diff.dot(sideVec) > 0.02 ? 1 : -1;
          steer.addScaledVector(sideVec, dodgeSide * urgency * 1.74);
          targetSpeed *= 1 - 0.48 * urgency;
        }
        if (dist < 0.87) {
          steer.addScaledVector(diff.subVectors(pos, other.position).setY(0).normalize(), (0.87 - dist) * 1.58);
        }
      }

      // Soft island shoreline repulsion
      const facingShore = Math.max(0, -forward.dot(shoreNormal));
      const shoreWeight = 1 - smoothstep(0.997, 1.081, ellipseDist);
      steer.addScaledVector(shoreNormal, shoreWeight * (0.66 + facingShore * 2.41));
      if (ellipseDist < 1.047) {
        const inward = Math.min(0, steer.dot(shoreNormal));
        steer.addScaledVector(shoreNormal, -inward + (1.047 - ellipseDist) * 12.8);
        targetSpeed *= 1 - shoreWeight * facingShore * 0.74;
      }

      const targetHeading = Math.atan2(-steer.z, steer.x);
      const desiredTurn = clampSym(wrapAngle(targetHeading - fish.rotation.y) * 3.13, 1.74 + state.alert * 0.88);
      state.turn = lerp(state.turn, desiredTurn, 1 - Math.exp(-5.3 * dt));
      fish.rotation.y += state.turn * dt;
      fish.rotation.x = -state.turn * 0.156;
      state.speed = lerp(state.speed, targetSpeed, 1 - Math.exp(-dt * (targetSpeed > state.speed ? 4.1 : 1.39)));

      pos.x += Math.cos(fish.rotation.y) * dt * state.speed;
      pos.z -= Math.sin(fish.rotation.y) * dt * state.speed;

      const nextEllipse = Math.hypot(pos.x / 8.06, pos.z / 5.05);
      if (nextEllipse < 0.99) {
        pos.x *= 0.99 / nextEllipse;
        pos.z *= 0.99 / nextEllipse;
      }

      pos.y = lerp(pos.y, -0.186 - 0.072 * Math.sin(time * 0.79 + idx) - 0.173 * state.alert + 0.04 * lureWeight, 1 - Math.exp(-3 * dt));

      uniforms.beat.value += dt * (3.98 + 4.2 * state.speed + 1.77 * burst);
      uniforms.effort.value = lerp(uniforms.effort.value, 0.31 + 0.68 * burst + 0.42 * state.alert, 1 - Math.exp(-6 * dt));
      uniforms.bend.value = -0.54 * state.turn;
      uniforms.clarity.value = Math.min(1, 1.13 + pos.y * 1.62);
    });

    // Hard pairwise separation to prevent overlapping fish meshes
    const list = scene.children;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const pA = list[i].position;
        const pB = list[j].position;
        diff.subVectors(pA, pB).setY(0);
        const dist = diff.length();
        if (dist < 0.407) {
          diff.multiplyScalar(((0.407 - dist) * 0.5) / Math.max(1e-5, dist));
          pA.add(diff);
          pB.sub(diff);
        }
      }
    }
  }

  function disturb(point, strength) {
    if (strength < 0.36) {
      attractPoint.copy(point);
      attractTime = lastTime;
      return;
    }
    for (const fish of scene.children) {
      if (fish.position.distanceTo(point) < 1.21 && lastTime - fish.userData.rest > 0.65) {
        fish.userData.alert = strength;
        fish.userData.rest = lastTime;
        fish.userData.wake.copy(point);
      }
    }
  }

  return {
    scene,
    update,
    disturb,
    attract(point) {
      attractPoint.copy(point);
      attractTime = lastTime;
    },
  };
}
