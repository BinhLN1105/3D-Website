import * as THREE from 'three';
import { rand } from '../core/math.js';

/**
 * 1,070 ambient GPU particles adapting to wind gusts and all four seasons:
 * - Warm sunlit motes in Spring
 * - Glowing yellow-green fireflies in Summer
 * - Drifting golden/crimson leaves in Autumn & wind gusts
 * - Gently falling snowflakes in Winter
 */
export function createAmbientParticles(sharedUniforms) {
  const count = 1070;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    positions.set([rand(-10.1, 10.1), rand(0.01, 5.95), rand(-7.6, 5.9)], i * 3);
    seeds.set([rand(), rand(), rand()], i * 3);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 3));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      uniform float time;
      uniform float windTime;
      uniform vec2 resolution;
      uniform vec4 season;
      uniform vec4 weather;
      uniform vec2 night;
      attribute vec3 seed;
      varying vec4 vC;
      varying float sparkle;
      varying float angle;

      void main() {
        float t = time * mix(.41, 1.11, seed.x) + seed.y * 62.;
        vec3 p = position;
        p.x += .49 * sin(t) + .27 * sin(t * 1.76);
        p.z += .37 * cos(t * .8);

        float age = time - windTime;
        float gust = smoothstep(.0, 2.4, age) * (1. - smoothstep(2.5, 6.7, age));
        bool leaf = seed.x > .955;

        if (seed.x < .15 && age < 7.1) {
          p = vec3(-2.56 + seed.y * 2.03, 4. + seed.z * 1.71, -1.14 + 2.74 * seed.x);
          p.x += age * (.37 + seed.y * 1.2 + weather.y * 1.6) + .31 * sin(t * 3.);
          p.y -= age * (.241 + seed.z * .54);
          p.z += .7 * sin(t * 1.75) + age * .27;
          leaf = true;
        }

        p.y += .23 * sin(1.21 * t) + .2 * cos(t * .54);
        if (seed.x >= .15) {
          float fall = leaf ? 1. : smoothstep(.08 + seed.z * .47, .45 + seed.z * .47, season.w);
          float fallSpeed = (.24 + .45 * seed.y) * (1. + weather.y * 1.35 * season.w);
          p.y = mix(p.y, 6.5 - mod(time * fallSpeed + position.y, 6.5), fall);
          p.x += fall * 1.09 * sin(t * .9);
          p.x = mod(p.x + 10.1 + time * weather.y * 2.6 * fall, 20.2) - 10.1;
        }

        float a = smoothstep(.05, .71, p.y) * (1. - smoothstep(4.3, 6.4, p.y));
        float pulse = pow(.5 + .5 * cos(t * 2.4), 3.);
        float size = (.46 + seed.z * 1.67) * (.62 + pulse * .73);
        vec3 c = mix(vec3(1., .89, .48), vec3(1., 1., .94), seed.y);
        a *= .056 + .595 * pulse;
        sparkle = seed.z;

        if (seed.y < .42 && p.y < 2.85) {
          c = mix(c, vec3(1., .986, .4), season.y);
          a *= 1. + season.y * .93;
          size *= 1. + season.y * .96;
        }

        // Nocturnal bioluminescent fireflies (vibrant in clear Spring/Summer/Autumn nights; naturally shelter in Winter & Rain!)
        float fireflyEnv = night.x * (1. - season.w) * (1. - weather.x * .86);
        if (!leaf && fireflyEnv > .01 && seed.y < .58 && p.y < 3.55) {
          float glowBeat = pow(.5 + .5 * sin(t * 2.15 + seed.z * 19.3), 2.2);
          vec3 ffCol = mix(vec3(1.22, 1.02, .36), vec3(1.12, 1.28, .44), season.y * .85 + seed.x * .3);
          c = mix(c, ffCol, fireflyEnv);
          size = mix(size, (1.55 + seed.z * 2.1) * (.68 + .72 * glowBeat), fireflyEnv);
          a = mix(a, (.22 + .92 * glowBeat) * smoothstep(.05, .45, p.y) * (1. - smoothstep(2.6, 3.55, p.y)), fireflyEnv);
        } else if (!leaf && night.x > .01 && season.w < .5) {
          // Softly dim non-firefly daytime dust motes at night so fireflies pop cleanly
          a *= 1. - night.x * .62;
        }

        if (leaf) {
          size = (2.6 + seed.z * 5.);
          c = mix(vec3(1., .784, .765), vec3(1., .42, .092), season.z);
          c = mix(c, vec3(.784, 1., .384), season.y);
          c *= 1. - night.x * .52;
          a *= 1.39;
        }
        if (season.w > .0) {
          c = mix(c, mix(vec3(1.), vec3(.78, .88, 1.), night.x), season.w);
          size = mix(size, 1. + seed.y * 3.6, season.w);
          a += .41 * season.w;
        }
        if (seed.x < .15 && age < 7.1) a *= gust;

        vec4 mv = viewMatrix * vec4(p, 1.);
        angle = sin(t * 3.) * 3.14;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1., size * resolution.y * .044 / -mv.z) * (leaf ? 1. : 2.);
        vC = vec4(c, min(a, 1.));
        if (leaf) sparkle = -1.;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 vC;
      varying float sparkle;
      varying float angle;

      void main() {
        vec2 uv = gl_PointCoord * 2. - 1.;
        float r = length(uv);
        float m = exp(-r * r * 3.) * .32 + 1. - smoothstep(.03, .47, r);
        if (sparkle > .93) m += max(0., 1. - abs(uv.x * uv.y) * 17.) * (1. - r);
        if (sparkle < 0.) {
          uv = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * uv;
          m = 1. - smoothstep(.59, .95, length(uv * vec2(.97, 1.71)));
        }
        gl_FragColor = vec4(vC.rgb, vC.a * max(0., m));
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}
