import * as THREE from 'three';
import { TAU, vec3, smoothstep, hexToRgb, scaleRgb } from '../core/math.js';
import { MeshBuilder } from '../core/MeshBuilder.js';
import { craneVertexShader, craneFragmentShader } from '../shaders/crane.glsl.js';

// Coastal Ha Long sea gull / sea bird palette (pure white body, coastal slate-grey wingtips)
const CRANE_WHITE = hexToRgb(0xf4f6f4);
const CRANE_BLACK = hexToRgb(0x4b5863);
const CRANE_SLATE = hexToRgb(0x7e8d98);

// [phaseOffset, altitudeOffset, scale] for 3 coastal seabirds soaring around the limestone peaks
const CRANE_FORMATION = [
  [0, 0.4, 0.44],
  [1.43, 0.95, 0.39],
  [2.84, 0.25, 0.37],
];

/** Build procedural crane body geometry (torso, curved neck, red crown, beak, trailing legs & tail). */
function buildCraneBodyGeometry() {
  const b = new MeshBuilder();
  b.ball(vec3(0.026, 0, 0), vec3(0.355, 0.106, 0.099), CRANE_WHITE, 18, 10);

  const neck = [
    vec3(-0.173, 0.016, 0),
    vec3(-0.27, 0.048, 0),
    vec3(-0.386, 0.069, 0),
    vec3(-0.563, 0.058, 0),
    vec3(-0.729, 0.083, 0),
  ];
  b.tube(neck, [0.081, 0.06, 0.036, 0.028, 0.032], CRANE_BLACK, 10);
  b.tube(neck.map((pt) => pt.clone().add(vec3(0, 0.024, 0))), [0.064, 0.056, 0.024, 0.013, 0.015], CRANE_WHITE, 9);

  // Head, red crown, and beak
  b.ball(vec3(-0.749, 0.09, 0), vec3(0.084, 0.051, 0.047), CRANE_BLACK, 12, 8);
  b.ball(vec3(-0.767, 0.126, 0), vec3(0.05, 0.017, 0.034), hexToRgb(12796976), 12, 6);
  b.line(vec3(-0.809, 0.091, 0), vec3(-1.057, 0.081, 0), 0.021, hexToRgb(10917478), 8, 0.0016);

  for (const side of [-1, 1]) {
    b.ball(vec3(-0.78, 0.091, side * 0.042), vec3(0.012, 0.012, 0.009), hexToRgb(1117972));
    b.tube(
      [vec3(0.15, -0.036, side * 0.047), vec3(0.397, -0.051, side * 0.043), vec3(0.846, -0.067, side * 0.038)],
      [0.024, 0.014, 0.008],
      CRANE_BLACK,
      7
    );
    for (let toe = -1; toe <= 1; toe++) {
      b.line(
        vec3(0.817, -0.068, 0.038 * side),
        vec3(0.94 - Math.abs(toe) * 0.019, -0.065, side * 0.042 + toe * 0.02),
        0.0055,
        CRANE_BLACK,
        4,
        0.001
      );
    }
    for (let f = 0; f < 6; f++) {
      b.leaf(
        vec3(0.117, 0.035, side * 0.019),
        vec3(0.35 - f * 0.015, -0.065, 0.016 * f * side),
        vec3(0, 0.015, 0.046),
        CRANE_WHITE,
        CRANE_WHITE,
        0.048
      );
    }
  }

  return b.mesh(null).geometry;
}

/** Build layered feathered crane wing pair geometry. */
function buildCraneWingGeometry() {
  const b = new MeshBuilder();

  for (const side of [-1, 1]) {
    const addFeather = (x0, z0, dx, dz, width, rgb, yOffset) => {
      for (let i = 0; i <= 7; i++) {
        const t = i / 7;
        const w = width * (0.29 + 0.75 * Math.pow(Math.sin(Math.PI * Math.min(0.9999, 0.82 * t)), 0.56)) * (1 - 0.92 * smoothstep(0.81, 1, t));
        const len = Math.hypot(dx, dz);
        for (const u of [-1, 0, 1]) {
          const pz = z0 + dz * t + (u * w * dx) / len;
          const px = x0 + dx * t - (u * w * dz) / len + 0.031 * t * t;
          const py = yOffset + 0.018 * Math.sin(t * Math.PI) - 0.072 * t * t - 0.011 * u * u + 0.043 * Math.sin(pz * 2.83);
          const v = b.vert(vec3(px, py, pz * side), vec3(t * 0.23, 1, side * u * 0.21).normalize(), scaleRgb(rgb, 1 - 0.076 * t - 0.058 * u * u));
          if (i && u !== -1) b.quad(v - 4, v - 3, v, v - 1);
        }
      }
    };

    // Black secondary flight feathers
    for (let i = 0; i < 14; i++) {
      const s = i / 13;
      addFeather(-0.141 - 0.111 * s, 0.05 + 0.682 * s, 0.553 - 0.072 * s, 0.022 + 0.152 * s, 0.061, CRANE_BLACK, -0.012);
    }

    // Outer primary feathers
    for (let i = 0; i < 10; i++) {
      const s = i / 9;
      addFeather(
        -0.198 - 0.094 * s,
        0.696 + 0.292 * s,
        0.434 - 0.381 * s,
        0.197 + 0.168 * s,
        0.051,
        i < 2 ? CRANE_SLATE : scaleRgb(CRANE_WHITE, 0.943 + 0.04 * s),
        -0.008
      );
    }

    // Upper white wing coverts (2 overlapping rows)
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 25; i++) {
        const s = i / 24;
        const x0 = -0.188 - 0.106 * Math.sin(s * 2.34) + 0.053 * Math.sin(s * TAU);
        addFeather(
          x0,
          0.025 + 0.991 * s,
          (0.352 - 0.205 * s + 0.066 * Math.sin(3.14 * s)) * (1 - 0.39 * row),
          0.046 + 0.147 * s,
          0.056,
          scaleRgb(CRANE_WHITE, 0.915 + 0.065 * row + 0.02 * Math.sin(i * 42)),
          0.012 + 0.016 * row
        );
      }
    }

    // Leading-edge wing airfoil surface
    for (let i = 0; i <= 30; i++) {
      const s = i / 30;
      const leadX = -0.192 - 0.106 * Math.sin(s * 2.34) + 0.053 * Math.sin(s * TAU);
      for (let j = 0; j < 5; j++) {
        const chord = j / 4;
        const v = b.vert(
          vec3(leadX + chord * (0.284 - 0.179 * s), 0.033 + 0.039 * Math.sin(3.14 * s) - 0.026 * chord * chord, side * (0.018 + 0.995 * s)),
          vec3(-0.12, 1, 0.09 * side),
          CRANE_WHITE
        );
        if (i && j) b.quad(v - 6, v - 5, v, v - 1);
      }
    }
  }

  return b.mesh(null).geometry;
}

function createCraneMaterial(isWing, sharedUniforms) {
  return new THREE.ShaderMaterial({
    vertexShader: craneVertexShader,
    fragmentShader: craneFragmentShader,
    side: THREE.DoubleSide,
    defines: isWing ? { WING: 1 } : {},
    uniforms: {
      pose: { value: new THREE.Vector4() },
      night: sharedUniforms?.night || { value: new THREE.Vector2() },
    },
  });
}

function sampleFlightPath(time, craneIdx, out) {
  const [phase, altOffset] = CRANE_FORMATION[craneIdx];
  const s = time - 0.56 * phase;
  const angle = 0.483 - s * 0.167 - 0.105 * Math.sin(s * 0.53) + 0.018 * craneIdx * Math.sin(time * 0.71 + craneIdx);
  const radius = 12.63 + Math.sin(s * 0.82 + craneIdx * 0.69) * 0.82 + 0.96 * phase;
  const x = radius * Math.sin(angle) + 0.64 * Math.sin(s * 0.72 + craneIdx);
  const z = -radius * Math.cos(angle) + 1.14 * Math.sin(s * 0.417 + craneIdx * 0.62);
  const y = 2.93 - 1.19 * Math.cos(angle) + 0.37 * Math.sin(s * 0.894 + 0.16 * craneIdx) + 0.24 * Math.sin(s * 0.519 + 1.8 * craneIdx) + altOffset;
  return out.set(x, y, z);
}

/** Create the circling formation of 3 red-crowned cranes. */
export function createCranes(sharedUniforms) {
  const group = new THREE.Group();
  const bodyGeo = buildCraneBodyGeometry();
  const wingGeo = buildCraneWingGeometry();
  const bodyMat = createCraneMaterial(false, sharedUniforms);

  for (const [, , scale] of CRANE_FORMATION) {
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    const wings = new THREE.Mesh(wingGeo, createCraneMaterial(true, sharedUniforms));
    body.add(wings);
    body.scale.setScalar(scale);
    group.add(body);
  }

  const nextPos = vec3();
  const prevPos = vec3();
  const forward = vec3();

  function update(time) {
    group.children.forEach((crane, idx) => {
      sampleFlightPath(time, idx, crane.position);
      sampleFlightPath(time + 0.055, idx, nextPos);
      sampleFlightPath(time - 0.055, idx, prevPos);
      forward.subVectors(nextPos, prevPos).normalize();

      // Alternating periods of wingbeats and thermal gliding
      const flapPhase = time * (7.96 + idx * 0.29) - 1.91 * idx + 0.38 * Math.sin(time * 2.1 + idx);
      const flapAmplitude = smoothstep(-0.49, 0.44, Math.sin(time * 1.19 - idx * 0.74 + 0.83) + 0.37 * Math.sin(time * 2.13 - idx));
      const skewed = flapPhase + 0.14 * Math.sin(flapPhase);
      const shoulder = 0.098 + 0.777 * flapAmplitude * Math.sin(skewed);
      const elbow = 0.161 + 0.89 * flapAmplitude * Math.sin(skewed - 0.42);
      const wrist = -0.044 + 0.953 * flapAmplitude * Math.sin(skewed - 0.89);
      const fold = flapAmplitude * (0.45 + 0.45 * Math.cos(skewed - 0.21));

      crane.children[0].material.uniforms.pose.value.set(shoulder, elbow, wrist, fold);

      // Bank into turns using path curvature
      prevPos.add(nextPos).addScaledVector(crane.position, -2);
      const bank = THREE.MathUtils.clamp((forward.x * prevPos.z - forward.z * prevPos.x) * 83, -0.39, 0.39);
      crane.rotation.set(
        bank + 0.073 * Math.sin(time * 1.68 + idx),
        Math.atan2(forward.z, -forward.x),
        -Math.asin(forward.y) + 0.026 * flapAmplitude * Math.cos(flapPhase),
        'YZX'
      );
      crane.position.y -= 0.049 * flapAmplitude * Math.sin(skewed - 0.36);
    });
  }

  return { group, update };
}
