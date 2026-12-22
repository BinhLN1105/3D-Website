import * as THREE from 'three';
import { rand } from '../core/math.js';

/**
 * 100% GPU-driven raindrop streaks rendered in a single draw call (THREE.LineSegments).
 * Zero per-frame CPU particle updates: every drop loops in the vertex shader via `mod()`,
 * tilts automatically with wind strength (`weather.y`), and fades out in Winter (`season.w`)
 * so winter storms seamlessly transition into wind-blown snow.
 */
export function createRainSystem(sharedUniforms, dropCount = 2400) {
  const positions = new Float32Array(dropCount * 2 * 3);
  const seeds = new Float32Array(dropCount * 2 * 4); // (speedScale, phase, lengthScale, endFlag 0|1)

  for (let i = 0; i < dropCount; i++) {
    const x = rand(-14, 14);
    const y = rand(0, 14);
    const z = rand(-10, 10);
    const speed = rand(0.78, 1.32);
    const phase = rand(0, 1);
    const len = rand(0.28, 0.56);

    for (let end = 0; end < 2; end++) {
      const idx = i * 2 + end;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      seeds[idx * 4] = speed;
      seeds[idx * 4 + 1] = phase;
      seeds[idx * 4 + 2] = len;
      seeds[idx * 4 + 3] = end;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      uniform float time;
      uniform vec4 season;
      uniform vec4 weather;
      attribute vec4 aSeed;
      varying float vAlpha;

      void main() {
        float rainAmt = weather.x * (1. - season.w);
        if (rainAmt < .005 || aSeed.y > rainAmt) {
          gl_Position = vec4(2., 2., 2., 1.);
          vAlpha = 0.;
          return;
        }

        float wind = weather.y;
        float fallSpeed = (11.5 + wind * 5.2) * aSeed.x;
        float windDrift = (1.6 + wind * 5.6) * aSeed.x;

        float h = 14.;
        float y = h - mod(time * fallSpeed + position.y, h);
        float x = mod(position.x + 14. + time * windDrift, 28.) - 14.;
        float z = position.z + sin(time * .8 + aSeed.y * 6.28) * .12 * wind;

        // Stretch streak along velocity vector from head (end=0) to tail (end=1)
        float streakLen = aSeed.z * (1. + wind * .45);
        vec3 velDir = normalize(vec3(windDrift, -fallSpeed, 0.));
        vec3 p = vec3(x, y, z) - velDir * (aSeed.w * streakLen);

        float edgeFade = smoothstep(.05, .95, p.y) * (1. - smoothstep(10.5, 13.8, p.y));
        float tailFade = mix(.92, .12, aSeed.w);
        vAlpha = rainAmt * edgeFade * tailFade * .44;

        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec2 night;
      varying float vAlpha;

      void main() {
        if (vAlpha < .005) discard;
        vec3 col = mix(vec3(.84, .91, .97), vec3(.58, .74, .96), night.x) + night.y * vec3(.35, .42, .5);
        gl_FragColor = vec4(col, vAlpha * (1. - night.x * .18 + night.y * .45));
      }
    `,
  });

  const rainLines = new THREE.LineSegments(geometry, material);
  rainLines.frustumCulled = false;
  rainLines.layers.set(1); // Main camera only (lake rain ripples handle water visuals)
  return rainLines;
}
