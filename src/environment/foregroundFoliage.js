import * as THREE from 'three';
import { TAU, vec3, polar, rand, pick, hexToRgb, scaleRgb } from '../core/math.js';
import { MeshBuilder } from '../core/MeshBuilder.js';

/**
 * Orthographic foreground corner foliage rendered to a low-res target
 * and composited with a soft bokeh blur in the post-processing pass.
 */
export function createForegroundFoliage() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 12);
  camera.position.set(0, 0, 5);

  const uniforms = {
    time: { value: 0 },
    season: { value: new THREE.Vector4() },
    night: { value: new THREE.Vector2() },
  };

  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: /* glsl */ `
      uniform float time;
      uniform vec4 season;
      uniform vec2 night;
      attribute vec3 pigment;
      attribute vec3 traits;
      varying vec3 vColor;
      void main() {
        vec3 p = position;
        float drift = sin(time * 1.51 + p.x * 7. + p.z * 13.);
        p.x += (.013 + .008 * traits.y) * drift;
        p.y += .009 * cos(p.x * 24. + time * 1.7) * traits.y;
        vec3 c = mix(pigment, vec3(1.3, .59, .14) * pigment.g, season.z);
        c = mix(c, vec3(.33, .417, .53) * (.65 + normal.y * .38), season.w);
        vec3 col = c * (.72 + .49 * normal.y) + vec3(.02, .05, .08);
        vec3 nightCol = col * vec3(.22, .34, .54) + vec3(.01, .025, .048) + night.y * vec3(.25, .32, .45);
        vColor = mix(col, nightCol, night.x);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        gl_FragColor = vec4(vColor, 1.);
      }
    `,
  });

  for (const side of [-1, 1]) {
    const b = new MeshBuilder();
    for (let i = 0; i < 65; i++) {
      const dist = rand(0, 0.93);
      const tip = vec3(-dist * side, -1.085 + Math.exp(-dist * 4) * rand(0.18, 0.47) + 0.058 * Math.sin(dist * 20), rand(-1, 1));
      const base = tip.clone().add(vec3(0.14 * side, -0.37, 0));
      b.line(base, tip, 0.016, hexToRgb(3419677), 4, 0.005);

      const clusterRgb = hexToRgb(pick([3695141, 6258735, 5272636, 2970909]), rand(0.5, 1.28));
      for (let t = 0; t < 11; t++) {
        const a = rand(0, TAU);
        const twigEnd = tip.clone().add(polar(a, rand(0.031, 0.174), rand(0.04, 0.159)));
        b.line(tip, twigEnd, 0.003, hexToRgb(4801317), 3);
        for (let k = 0; k < 12; k++) {
          const leafAngle = a + rand(-2, 2);
          const leafLen = rand(0.034, 0.12);
          const rgb = scaleRgb(clusterRgb, rand(0.63, 1.79));
          b.leaf(
            tip.clone().lerp(twigEnd, rand(0.26, 1)),
            polar(leafAngle, leafLen, rand(-0.43, 0.81) * leafLen),
            polar(leafAngle + 1.57, 0.31 * leafLen, -0.34 * leafLen),
            scaleRgb(rgb, 0.45),
            rgb,
            0.018
          );
        }
      }
    }
    const mesh = b.mesh(material);
    mesh.userData.side = side;
    scene.add(mesh);
  }

  return {
    scene,
    camera,
    move(time, yaw, tiltDelta, aspect, season, night) {
      camera.left = -aspect;
      camera.right = aspect;
      camera.updateProjectionMatrix();
      uniforms.time.value = time;
      uniforms.season.value = season;
      if (night) uniforms.night.value.copy(night);
      for (const mesh of scene.children) {
        const side = mesh.userData.side;
        const scale = Math.min(1, aspect * 0.64);
        mesh.scale.set(scale, scale, 1);
        mesh.position.set(
          aspect * side + 0.104 * Math.sin(yaw * 3.6) + 0.034 * Math.sin(time * 0.38),
          -1 + scale - Math.max(0, tiltDelta) * 2.3 + 0.084 * Math.sin(yaw * 3 + side),
          0
        );
      }
    },
  };
}
