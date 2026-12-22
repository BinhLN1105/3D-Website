import * as THREE from 'three';
import { vec3, rand } from './math.js';
import { commonShaderChunk } from '../shaders/common.glsl.js';
import { gardenVertexShader, gardenFragmentShader } from '../shaders/garden.glsl.js';
import { waterVertexShader, waterFragmentShader } from '../shaders/water.glsl.js';
import { postprocessVertexShader, postprocessFragmentShader } from '../shaders/postprocess.glsl.js';
import { createKoiSchool } from '../fauna/koi.js';
import { createCranes } from '../fauna/cranes.js';
import { createForegroundFoliage } from '../environment/foregroundFoliage.js';
import { createAmbientParticles } from '../environment/particles.js';
import { createRainSystem } from '../environment/rain.js';
import { createFishingBoat } from '../fauna/fishingBoat.js';
import { createWaterfowl } from '../fauna/waterfowl.js';
import { createTableArtifacts } from '../fauna/tableArtifacts.js';
import { createHaLongIslets } from '../geometry/halongIslets.js';

function createRenderTarget(samples = 0) {
  return new THREE.WebGLRenderTarget(4, 4, {
    samples,
    depthBuffer: true,
  });
}

function createDetailNoiseTexture() {
  const bytes = new Uint8Array(256 * 256);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = rand(0, 256);
  }
  const tex = new THREE.DataTexture(bytes, 256, 256, THREE.RedFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Multi-pass WebGL2 rendering pipeline with Adaptive Quality & smart pavilion pass skipping:
 *  1. Underwater koi pool render target (`poolTarget`)
 *  2. Foreground bokeh foliage target (`foregroundTarget`, skipped when inside pavilion)
 *  3. Orthographic directional sun shadow depth map (`shadowTarget`, 1024/2048px)
 *  4. Planar mirrored reflection target (`reflectionTarget`)
 *  5. MSAA main scene + depth target (`mainTarget`, 0/2/4x MSAA)
 *  6. Full-screen post-processing composite (`postScene`, 8/12/16 taps)
 */
export function createGardenRenderer(canvas, glContext, quality) {
  const gl = new THREE.WebGLRenderer({
    canvas,
    context: glContext,
    alpha: false,
  });
  gl.setClearColor(0, 0);

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(18, 1, 0.35, 1200);
  const mirrorCam = cam.clone();

  // Sun shadow map & orthographic sun camera
  const shadowSize = quality.shadowSize;
  const shadowTarget = createRenderTarget();
  shadowTarget.setSize(shadowSize, shadowSize);
  shadowTarget.depthTexture = new THREE.DepthTexture(shadowSize, shadowSize, THREE.UnsignedIntType);

  const sunDir = vec3(0.71, 0.85, -0.47).normalize();
  const sunCam = new THREE.OrthographicCamera(-9.2, 9.2, 9.2, -9.2, 0.1, 43);
  sunCam.position.copy(sunDir).multiplyScalar(21);
  sunCam.lookAt(0, 0, 0);
  sunCam.updateMatrixWorld();

  const reflectionTarget = createRenderTarget();
  const mainTarget = createRenderTarget(quality.msaaSamples);
  mainTarget.depthTexture = new THREE.DepthTexture(4, 4);
  const foregroundTarget = createRenderTarget();
  const poolTarget = createRenderTarget();

  const uniforms = {
    pool: { value: poolTarget.texture },
    bank: { value: 1 },
    focus: { value: 39 },
    camPlanes: { value: new THREE.Vector2(cam.near, cam.far) },
    sun: { value: sunDir },
    sunDepth: { value: shadowTarget.depthTexture },
    shadowTexel: { value: 1 / shadowSize },
    detail: { value: createDetailNoiseTexture() },
    shadowVP: { value: new THREE.Matrix4().multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse) },
    moss: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 0, -100)) },
    windTime: { value: -30 },
    time: { value: 0 },
    resolution: { value: new THREE.Vector2() },
    season: { value: new THREE.Vector4(1, 0, 0, 0) },
    weather: { value: new THREE.Vector4(0, 0, 0, 0) },
    night: { value: new THREE.Vector2(0, 0) },
    boatPose: { value: new THREE.Vector4(-6.25, 3.55, 0.76, 0.08) },
    pavilionLight: { value: new THREE.Vector4(0.28, 3.48, -1.22, 0.55) },
    growth: { value: 1 },
    reflection: { value: reflectionTarget.texture },
    plant: { value: new THREE.Vector4(0, 0, 0, 0) },
    ripples: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0)) },
    mirror: { value: 0 },
  };

  const fish = createKoiSchool();

  const makeMaterial = (extraUniforms = {}) =>
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, ...extraUniforms },
      vertexShader: gardenVertexShader,
      fragmentShader: commonShaderChunk + gardenFragmentShader,
      side: THREE.DoubleSide,
    });

  const material = makeMaterial();
  const foreground = createForegroundFoliage();
  const cranes = createCranes(uniforms);
  const particles = createAmbientParticles(uniforms);
  const rain = createRainSystem(uniforms, quality.rainCount);
  const boat = createFishingBoat(uniforms);
  const waterfowl = createWaterfowl(uniforms);
  const artifacts = createTableArtifacts(uniforms);
  const halongIslets = createHaLongIslets(uniforms);

  // Layer 0: main island & water, Layer 1: particles & rain (main only), Layer 2: seabirds, junk boat, waterfowl, distant karst islets, table artifacts & planted flora
  cam.layers.enable(1);
  cam.layers.enable(2);
  mirrorCam.layers.enable(2);
  cranes.group.traverse((obj) => obj.layers.set(2));
  particles.layers.set(1);
  scene.add(particles, rain, cranes.group, boat.group, waterfowl.group, artifacts.group, halongIslets.mesh);

  const waterPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: waterVertexShader,
      fragmentShader: commonShaderChunk + waterFragmentShader,
    })
  );
  scene.add(waterPlane);

  const shadowDepthMaterial = new THREE.ShaderMaterial({
    uniforms,
    defines: { SUN_PASS: 1 },
    vertexShader: gardenVertexShader,
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
    colorWrite: false,
    side: THREE.DoubleSide,
  });

  let needsReflection = true;
  let lastReflectionTime = -1;
  let lastShadowTime = -1;
  let prevGrowth = -1;
  let prevWinter = -1;
  let prevSummer = -1;
  let dynamicScale = 1;

  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    const dpr = Math.min(devicePixelRatio, quality.maxDpr, Math.sqrt(quality.pixelBudget / (w * h))) * dynamicScale;
    const pw = Math.max(2, Math.round(w * dpr));
    const ph = Math.max(2, Math.round(h * dpr));

    gl.setSize(pw, ph, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();

    mainTarget.setSize(pw, ph);
    poolTarget.setSize(Math.ceil(pw * quality.poolScale), Math.ceil(ph * quality.poolScale));
    foregroundTarget.setSize(Math.ceil(pw * 0.42), Math.ceil(ph * 0.42));
    uniforms.resolution.value.set(pw, ph);
    reflectionTarget.setSize(Math.ceil(pw * quality.reflectionScale), Math.ceil(ph * quality.reflectionScale));
    needsReflection = true;
  }

  function setDynamicScale(nextScale) {
    if (Math.abs(nextScale - dynamicScale) < 0.04) return;
    dynamicScale = nextScale;
    resize();
  }

  const postScene = new THREE.Scene();
  const postQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      defines: { POST_TAPS: quality.postTaps },
      uniforms: {
        image: { value: mainTarget.texture },
        foreground: { value: foregroundTarget.texture },
        depthMap: { value: mainTarget.depthTexture },
        ...uniforms,
      },
      vertexShader: postprocessVertexShader,
      fragmentShader: postprocessFragmentShader,
    })
  );
  postQuad.frustumCulled = false;
  postScene.add(postQuad);
  resize();

  function draw(target, cameraMoved = false, insidePavilion = false) {
    const pos = cam.position;
    uniforms.focus.value = pos.distanceTo(target);
    uniforms.camPlanes.value.set(cam.near, cam.far);

    cranes.update(uniforms.time.value);
    fish.update(uniforms.time.value);

    // Pass 1: Koi pool
    gl.setRenderTarget(poolTarget);
    gl.render(fish.scene, cam);

    // Pass 2: Foreground corner foliage (skipped when zoomed inside pavilion where bank == 0)
    if (!insidePavilion && uniforms.bank.value > 0.01) {
      foreground.move(
        uniforms.time.value,
        Math.atan2(pos.x, pos.z),
        Math.atan2(pos.y - target.y, Math.hypot(pos.x, pos.z)) - 0.3,
        cam.aspect,
        uniforms.season.value,
        uniforms.night.value
      );
      gl.setRenderTarget(foregroundTarget);
      gl.render(foreground.scene, foreground.camera);
    }

    // Pass 3: Directional sun shadow map
    const { y: summer, w: winter } = uniforms.season.value;
    const growth = uniforms.growth.value;
    const shadowDirty = prevGrowth !== growth || prevWinter !== winter || prevSummer !== summer;
    const shadowInterval = insidePavilion ? 0.65 : 0.35;
    if (
      lastShadowTime < 0 ||
      (shadowDirty && uniforms.time.value - lastShadowTime > 0.084) ||
      uniforms.time.value - lastShadowTime > shadowInterval
    ) {
      prevGrowth = growth;
      prevWinter = winter;
      prevSummer = summer;
      lastShadowTime = uniforms.time.value;
      waterPlane.visible = false;
      scene.overrideMaterial = shadowDepthMaterial;
      gl.setRenderTarget(shadowTarget);
      gl.render(scene, sunCam);
      scene.overrideMaterial = null;
    }

    // Pass 4: Planar lake reflection (throttled when inside pavilion)
    const reflInterval = insidePavilion ? 0.28 : 0.109;
    if (needsReflection || cameraMoved || uniforms.time.value - lastReflectionTime > reflInterval) {
      lastReflectionTime = uniforms.time.value;
      waterPlane.visible = false;
      mirrorCam.position.set(pos.x, -pos.y, pos.z);
      mirrorCam.lookAt(target.x, -target.y, target.z);
      mirrorCam.projectionMatrix.copy(cam.projectionMatrix);
      uniforms.mirror.value = 1;
      gl.setRenderTarget(reflectionTarget);
      gl.render(scene, mirrorCam);
      uniforms.mirror.value = 0;
    }

    // Pass 5 & 6: Main MSAA render + full-screen post-processing
    needsReflection = false;
    waterPlane.visible = true;
    gl.setRenderTarget(mainTarget);
    gl.render(scene, cam);
    gl.setRenderTarget(null);
    gl.render(postScene, cam);
  }

  return {
    scene,
    cam,
    u: uniforms,
    fish,
    boat,
    waterfowl,
    artifacts,
    islets: halongIslets,
    material,
    makeMaterial,
    resize,
    setDynamicScale,
    draw,
    gl,
    refresh() {
      needsReflection = true;
    },
  };
}
