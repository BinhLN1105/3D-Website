import * as THREE from 'three';
import { TAU, vec3, polar, lerp, smoothstep, rand, hexToRgb, scaleRgb, mixRgb } from '../core/math.js';
import { MeshBuilder } from '../core/MeshBuilder.js';
import { commonShaderChunk } from '../shaders/common.glsl.js';
import { rockEllipsoids } from '../geometry/terrain.js';

const waterfowlVertexShader = /* glsl */ `
attribute vec3 pigment;
attribute vec3 traits;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vColor;
varying float vKind;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.);
  vWorld = wp.xyz;
  vLocal = position;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vColor = pigment;
  vKind = traits.x;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const waterfowlFragmentShader = /* glsl */ `
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vColor;
varying float vKind;

void main() {
  vec3 p = vWorld;
  vec3 lp = vLocal;
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - p);
  if (!gl_FrontFacing) N = -N;

  vec3 c = vColor;
  float snow = season.w;
  float rain = weather.x;

  // Organic layered down-feather texture (completely matte velvety plumage — zero plastic gloss!)
  vec2 fuv = lp.xz * 22. + lp.y * vec2(9., 16.);
  float feather = multi(fuv * 2.4);
  float barbs = field(fuv * 15.);
  float layeredQuills = sin(lp.z * 96. + lp.x * 24. + feather * 3.2) * .5 + .5;

  if (vKind < 3.5) {
    c *= .84 + .18 * feather + .08 * layeredQuills + .06 * (barbs - .5);
    // Natural damp darkening right where breast feathers meet the emerald bay water
    float wetLine = 1. - smoothstep(.0, .058, p.y);
    c *= 1. - wetLine * .3;
  } else {
    c *= .92 + .1 * feather;
  }

  // Soft wrap diffuse lighting + cool water bounce from underneath
  float ndl = dot(N, sun);
  float sunlit = shadowAt(p + N * .008, .0006);
  float up = clamp(N.y * .5 + .5, 0., 1.);
  float nAmt = night.x;
  float bolt = night.y;
  float sunDim = (1. - rain * .5) * (1. - nAmt * .52);

  vec3 tint = mix(vec3(1.12, 1.02, .88), vec3(1.22, .93, .74), season.z);
  tint = mix(tint, vec3(.9, .98, 1.14), snow);
  tint = mix(tint, vec3(.74, .82, .9), rain * .58);
  tint = mix(tint, vec3(.48, .64, .92), nAmt);

  float diff = max(0., (ndl + .3) / 1.3);
  vec3 waterBounce = mix(vec3(.07, .14, .13), vec3(.03, .06, .1), nAmt) * (1. - up);
  vec3 ambient = vec3(.25, .3, .34) + vec3(.22, .25, .28) * up + waterBounce;
  vec3 nightAmb = vec3(.08, .125, .21) * (.65 + .5 * up) + waterBounce;
  ambient = mix(ambient, nightAmb, nAmt) + bolt * vec3(.52, .68, .95) * (.5 + .5 * up);
  vec3 color = c * (ambient + sunlit * sunDim * diff * tint * .78);

  // Velvety backlit feather rim (warm soft sunlight or silvery moonlit plumage edge)
  float rim = pow(1. - clamp(dot(N, V), 0., 1.), 2.8);
  color += c * tint * rim * (.2 + nAmt * .14) * sunDim * (.45 + .55 * sunlit);

  // Tràng An aerial depth haze matching surrounding karsts
  float dist = length(p - cameraPosition);
  float haze = smoothstep(32., 88., dist) * .35;
  vec3 hazeCol = mix(vec3(.38, .6, .64), vec3(.64, .56, .51), season.z * .75);
  hazeCol = mix(hazeCol, vec3(.74, .81, .87), snow * .8);
  hazeCol = mix(hazeCol, vec3(.045, .095, .175), nAmt);
  color = mix(color, hazeCol, haze);

  vec3 hot = max(vec3(0.), color - .8);
  color = min(color, vec3(.8)) + hot / (1. + 2.2 * hot);
  gl_FragColor = vec4(color, 1.);
}
`;

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Helper: emit layered tapered plumage feathers along a wing/tail spine so silhouettes look soft & real. */
function addFeatherPlumes(builder, origin, dir, span, count, colDark, colLight, spreadYaw = 0.25) {
  for (let i = 0; i < count; i++) {
    const f = count > 1 ? i / (count - 1) : 0.5;
    const pos = origin.clone().addScaledVector(dir, f * span);
    const len = lerp(0.11, 0.16, Math.sin(f * Math.PI)) * (span / 0.24);
    const ang = Math.atan2(dir.x, dir.z) + (f - 0.5) * spreadYaw;
    const lVec = polar(ang, len, lerp(0.02, -0.025, f));
    const wVec = polar(ang + Math.PI * 0.5, len * 0.34, 0.015);
    const rgb = mixRgb(colDark, colLight, 0.4 + 0.6 * f);
    builder.leaf(pos, lVec, wVec, scaleRgb(rgb, 0.78), rgb, len * 0.12);
  }
}

/**
 * Build a truly articulated Mute Swan (Thiên Nga Trắng) with real nested Three.js joints:
 *   bodyPivot -> tailPivot, leftWingPivot, rightWingPivot, neckPivot -> headPivot!
 * Every joint animates independently (graceful S-neck bending, head looking left/right,
 * preening over the shoulder, wing rustling/flapping, tail wagging).
 */
function buildArticulatedSwan(material) {
  const whiteWarm = hexToRgb(0xefeae0);
  const whiteCream = hexToRgb(0xded7c9);
  const whiteShade = hexToRgb(0xc7bfb0);
  const beakOrange = hexToRgb(0xd46e2b);
  const darkKnob = hexToRgb(0x221f1c);

  const bodyPivot = new THREE.Group();

  // 1. Sleek tapered boat-like swan torso (low buoyant belly + smooth chest)
  const bodyB = new MeshBuilder();
  bodyB.kind = 0;
  const spine = [
    vec3(0, 0.095, -0.25),
    vec3(0, 0.062, -0.14),
    vec3(0, 0.048, 0.0),
    vec3(0, 0.058, 0.13),
    vec3(0, 0.088, 0.22),
  ];
  const sPts = new THREE.CatmullRomCurve3(spine).getPoints(14);
  const sRad = sPts.map((_, i) => {
    const t = i / 14;
    return 0.036 + 0.082 * Math.sin(Math.pow(t, 0.85) * Math.PI);
  });
  bodyB.tube(sPts, sRad, whiteCream, 12, 0.012, true);
  // Broad buoyant lower flanks sitting naturally in the water
  bodyB.ball(vec3(0, 0.048, 0.02), vec3(0.118, 0.068, 0.205), whiteWarm, 14, 10);
  bodyPivot.add(bodyB.mesh(material));

  // 2. Articulated feathered tail pivot (wags lightly after preening or dipping)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.088, -0.21);
  const tailB = new MeshBuilder();
  tailB.kind = 0;
  tailB.tube([vec3(0, 0, 0), vec3(0, 0.042, -0.11), vec3(0, 0.072, -0.17)], [0.048, 0.026, 0.008], whiteCream, 8, 0.01, true);
  addFeatherPlumes(tailB, vec3(0, 0.01, -0.02), vec3(0, 0.35, -0.94).normalize(), 0.14, 5, whiteShade, whiteWarm, 0.55);
  tailPivot.add(tailB.mesh(material));
  bodyPivot.add(tailPivot);

  // 3. Articulated layered feathered wings (left & right shoulder pivots!)
  const wings = [];
  for (const side of [-1, 1]) {
    const wp = new THREE.Group();
    wp.position.set(side * 0.082, 0.088, 0.09);

    const wB = new MeshBuilder();
    wB.kind = 1;
    // Arched sculpted wing covert shell + overlapping primary feather plumes
    const arc = [
      vec3(0, 0.0, 0.0),
      vec3(side * 0.056, 0.058, -0.09),
      vec3(side * 0.048, 0.075, -0.21),
      vec3(side * 0.01, 0.055, -0.32),
    ];
    const wPts = new THREE.CatmullRomCurve3(arc).getPoints(10);
    wB.tube(wPts, wPts.map((_, i) => 0.014 + 0.038 * Math.sin((i / 10) * Math.PI)), whiteWarm, 8, 0.01, true);
    // Feathered secondary bustle plumes arching up cleanly (the signature swan elegance!)
    addFeatherPlumes(
      wB,
      vec3(side * 0.032, 0.032, -0.03),
      vec3(side * 0.06, 0.24, -0.96).normalize(),
      0.28,
      7,
      whiteShade,
      whiteWarm,
      side * 0.32
    );
    addFeatherPlumes(
      wB,
      vec3(side * 0.052, 0.008, -0.04),
      vec3(side * -0.08, 0.08, -0.99).normalize(),
      0.27,
      6,
      whiteCream,
      whiteWarm,
      side * 0.2
    );

    wp.add(wB.mesh(material));
    bodyPivot.add(wp);
    wings.push(wp);
  }

  // 4. Articulated graceful S-curved neck pivot at chest -> nested headPivot at top of neck!
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.095, 0.175);

  const neckB = new MeshBuilder();
  neckB.kind = 2;
  const neckCtrl = [
    vec3(0, 0, 0),
    vec3(0, 0.095, 0.048),
    vec3(0, 0.215, 0.005),
    vec3(0, 0.31, 0.025),
    vec3(0, 0.352, 0.068),
  ];
  const nPts = new THREE.CatmullRomCurve3(neckCtrl).getPoints(14);
  neckB.tube(nPts, nPts.map((_, i) => lerp(0.044, 0.024, i / 14)), whiteWarm, 10, 0.006, true);
  neckPivot.add(neckB.mesh(material));

  // Nested Head Pivot (looks left/right independently, tilts curiously, dips to sip water!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.352, 0.072);

  const headB = new MeshBuilder();
  headB.kind = 2;
  headB.ball(vec3(0, 0.004, 0.014), vec3(0.031, 0.029, 0.044), whiteWarm, 10, 8);
  headB.kind = 4; // Beak & face mask
  headB.tube([vec3(0, 0.0, 0.048), vec3(0, -0.012, 0.108)], [0.017, 0.008], beakOrange, 8, 0, true);
  headB.ball(vec3(0, 0.008, 0.052), vec3(0.013, 0.012, 0.015), darkKnob, 6, 4);
  headB.ball(vec3(-0.024, 0.01, 0.028), vec3(0.0055, 0.0055, 0.0055), darkKnob, 5, 4);
  headB.ball(vec3(0.024, 0.01, 0.028), vec3(0.0055, 0.0055, 0.0055), darkKnob, 5, 4);
  headPivot.add(headB.mesh(material));

  neckPivot.add(headPivot);
  bodyPivot.add(neckPivot);

  return {
    root: bodyPivot,
    parts: { tailPivot, leftWing: wings[0], rightWing: wings[1], neckPivot, headPivot },
  };
}

/**
 * Build an articulated wild duck (Vịt Trời — drake or mottled hen) with real nested joints:
 * body -> tail, leftWing, rightWing, neck -> head (natural head bobbing, looking around & dabbling!).
 */
function buildArticulatedDuck(material, isDrake = true) {
  const bodyCol = isDrake ? hexToRgb(0xb8b1a5) : hexToRgb(0x886e54);
  const chestCol = isDrake ? hexToRgb(0x6b402e) : hexToRgb(0x967a5c);
  const wingCol = isDrake ? hexToRgb(0x787169) : hexToRgb(0x6c5540);
  const wingLight = isDrake ? hexToRgb(0x9b958c) : hexToRgb(0x8b7056);
  const wingAccent = isDrake ? hexToRgb(0x284b6e) : hexToRgb(0x524234);
  const headCol = isDrake ? hexToRgb(0x1d5841) : hexToRgb(0x785e45);
  const collarWhite = hexToRgb(0xeae6dc);
  const tailDark = isDrake ? hexToRgb(0x26282a) : hexToRgb(0x554232);
  const beakCol = isDrake ? hexToRgb(0xc79a3c) : hexToRgb(0x9a713e);
  const eyeDark = hexToRgb(0x1b1917);

  const bodyPivot = new THREE.Group();

  // 1. Sleek low-riding buoyant duck body
  const bodyB = new MeshBuilder();
  bodyB.kind = 0;
  bodyB.ball(vec3(0, 0.044, -0.005), vec3(0.088, 0.06, 0.148), bodyCol, 12, 8);
  bodyB.ball(vec3(0, 0.052, 0.082), vec3(0.075, 0.056, 0.08), chestCol, 10, 6);
  bodyPivot.add(bodyB.mesh(material));

  // 2. Perky articulated tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.058, -0.115);
  const tailB = new MeshBuilder();
  tailB.kind = 0;
  tailB.tube([vec3(0, 0, 0), vec3(0, 0.04, -0.082)], [0.038, 0.009], tailDark, 7, 0.01, true);
  addFeatherPlumes(tailB, vec3(0, 0.005, -0.01), vec3(0, 0.42, -0.9).normalize(), 0.075, 4, tailDark, wingCol, 0.5);
  tailPivot.add(tailB.mesh(material));
  bodyPivot.add(tailPivot);

  // 3. Articulated feathered duck wings
  const wings = [];
  for (const side of [-1, 1]) {
    const wp = new THREE.Group();
    wp.position.set(side * 0.068, 0.066, 0.055);
    const wB = new MeshBuilder();
    wB.kind = 1;
    wB.tube([vec3(0, 0, 0), vec3(side * 0.032, 0.016, -0.085), vec3(side * 0.008, 0.012, -0.185)], [0.024, 0.032, 0.013], wingCol, 7, 0.01, true);
    wB.ball(vec3(side * 0.028, 0.012, -0.105), vec3(0.014, 0.015, 0.038), wingAccent, 6, 4);
    addFeatherPlumes(wB, vec3(side * 0.018, 0.008, -0.02), vec3(side * 0.04, 0.04, -0.99).normalize(), 0.16, 5, wingCol, wingLight, side * 0.25);
    wp.add(wB.mesh(material));
    bodyPivot.add(wp);
    wings.push(wp);
  }

  // 4. Short expressive neck -> nested head pivot
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.078, 0.105);

  const neckB = new MeshBuilder();
  neckB.kind = 2;
  neckB.tube([vec3(0, 0, 0), vec3(0, 0.062, 0.022), vec3(0, 0.118, 0.028)], [0.04, 0.033, 0.029], isDrake ? chestCol : bodyCol, 8, 0.006, true);
  if (isDrake) {
    neckB.tube([vec3(0, 0.066, 0.023), vec3(0, 0.082, 0.025)], [0.036, 0.035], collarWhite, 10, 0, true);
  }
  neckPivot.add(neckB.mesh(material));

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.125, 0.032);
  const headB = new MeshBuilder();
  headB.kind = 2;
  headB.ball(vec3(0, 0.006, 0.008), vec3(0.04, 0.036, 0.045), headCol, 10, 8);
  headB.kind = 4;
  headB.ball(vec3(0, -0.004, 0.066), vec3(0.022, 0.011, 0.036), beakCol, 8, 5);
  headB.ball(vec3(-0.03, 0.012, 0.024), vec3(0.0055, 0.0055, 0.0055), eyeDark, 5, 4);
  headB.ball(vec3(0.03, 0.012, 0.024), vec3(0.0055, 0.0055, 0.0055), eyeDark, 5, 4);
  headPivot.add(headB.mesh(material));

  neckPivot.add(headPivot);
  bodyPivot.add(neckPivot);

  return {
    root: bodyPivot,
    parts: { tailPivot, leftWing: wings[0], rightWing: wings[1], neckPivot, headPivot },
  };
}

/**
 * Create a lifelike flock of Ha Long Bay waterfowl using organic Steering/Coast-Burst AI
 * (matching the natural feel of the koi school — NEVER robotic rail loops!):
 *  - Pair of Mute Swans: lead swan glides, pauses to drift & gaze around, dips neck to sip, preens wings;
 *    mate softly follows & mirrors with affectionate separation.
 *  - 3 playful wild ducks: alternating paddle bursts, resting drifts, curious head turns & tail-wags!
 */
export function createWaterfowl(sharedUniforms) {
  const group = new THREE.Group();

  const material = new THREE.ShaderMaterial({
    uniforms: { ...sharedUniforms },
    vertexShader: waterfowlVertexShader,
    fragmentShader: commonShaderChunk + waterfowlFragmentShader,
    side: THREE.DoubleSide,
  });

  // Initial calm open-water spawn points (all strictly outside the 8.06 x 5.05 island shoreline!)
  const defs = [
    { kind: 'swan', scale: 1.08, x: 7.4, z: 4.1, dir: 1, laneR: 1.14, mateOf: -1 },
    { kind: 'swan', scale: 0.98, x: 8.3, z: 3.3, dir: 1, laneR: 1.18, mateOf: 0 },
    { kind: 'duck', isDrake: true, scale: 0.92, x: 2.4, z: 6.1, dir: -1, laneR: 1.12, mateOf: -1 },
    { kind: 'duck', isDrake: false, scale: 0.86, x: 3.3, z: 6.2, dir: -1, laneR: 1.15, mateOf: 2 },
    { kind: 'duck', isDrake: false, scale: 0.84, x: -2.4, z: 6.25, dir: 1, laneR: 1.13, mateOf: -1 },
  ];

  const birds = [];
  const hitTargets = [];

  defs.forEach((def, index) => {
    const built =
      def.kind === 'swan'
        ? buildArticulatedSwan(material)
        : buildArticulatedDuck(material, def.isDrake);

    const pivot = new THREE.Group();
    built.root.scale.setScalar(def.scale);
    built.root.traverse((obj) => {
      obj.layers.set(2);
      obj.frustumCulled = false;
    });
    pivot.add(built.root);

    const hitR = def.kind === 'swan' ? 0.56 : 0.42;
    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(hitR, 8, 6),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.set(0, def.kind === 'swan' ? 0.24 : 0.14, 0.04);
    hitMesh.userData.birdIndex = index;
    pivot.add(hitMesh);
    hitTargets.push(hitMesh);

    // Initial heading tangent around the island
    const startAng = Math.atan2(def.z / 5.25, def.x / 8.2);
    const initYaw = Math.atan2(-Math.sin(startAng) * 8.2 * def.dir, Math.cos(startAng) * 5.25 * def.dir);
    pivot.position.set(def.x, 0, def.z);
    pivot.rotation.y = initYaw;

    group.add(pivot);
    birds.push({
      ...def,
      index,
      pivot,
      parts: built.parts,
      pos: vec3(def.x, 0, def.z),
      yaw: initYaw,
      turnRate: 0,
      speed: def.kind === 'swan' ? 0.25 : 0.32,
      // Lifelike behavioral state machine: 'glide' | 'drift' | 'sip' | 'preen'
      mood: index % 2 === 0 ? 'glide' : 'drift',
      moodTimer: rand(2.5, 6.5),
      paddlePhase: rand(0, TAU),
      headLookTarget: rand(-0.45, 0.45),
      headLookYaw: 0,
      headLookTimer: rand(1.4, 3.8),
      neckPitch: 0,
      neckYaw: 0,
      tailWag: 0,
      flapEnergy: 0,
      boostSpeed: 0,
      rippleTimer: rand(0.8, 2.2),
    });
  });

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const steer = vec3();
  const tmp = vec3();

  function raycastWaterfowl(clientX, clientY, camera) {
    ndc.set((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hitTargets, false);
    if (!hits.length) return null;
    const idx = hits[0].object.userData.birdIndex;
    return { index: idx, kind: birds[idx].kind };
  }

  /** Clicking a swan or duck triggers a lively wing-flap splash, tail wag, and graceful glide burst! */
  function triggerInteract(index, spawnRipple) {
    const bird = birds[index];
    if (!bird) return;
    bird.flapEnergy = 1.15;
    bird.boostSpeed = 1.4;
    bird.tailWag = 1.0;
    bird.mood = 'glide';
    bird.moodTimer = 4.5;

    for (const other of birds) {
      if (other !== bird && other.pos.distanceTo(bird.pos) < 2.6) {
        other.flapEnergy = Math.max(other.flapEnergy, 0.55);
        other.boostSpeed = Math.max(other.boostSpeed, 0.7);
        other.mood = 'glide';
        other.moodTimer = Math.max(other.moodTimer, 3.5);
      }
    }

    if (spawnRipple) {
      spawnRipple(bird.pos.x, bird.pos.z, bird.kind === 'swan' ? 0.72 : 0.52);
      spawnRipple(bird.pos.x, bird.pos.z, 0.42, 0.24);
    }
  }

  function update(time, dt, spawnRipple) {
    const weather = sharedUniforms.weather.value;
    const season = sharedUniforms.season.value;
    const boatPose = sharedUniforms.boatPose?.value;
    const wind = weather.y;
    const calmFactor = 1 - season.w * 0.32;

    for (const bird of birds) {
      bird.flapEnergy *= Math.exp(-dt * 1.75);
      bird.boostSpeed *= Math.exp(-dt * 1.25);
      bird.tailWag *= Math.exp(-dt * 2.1);

      // 1. Organic behavioral state transitions (glide -> drift/rest -> sip water -> preen shoulder)
      bird.moodTimer -= dt;
      if (bird.moodTimer <= 0 && bird.flapEnergy < 0.15) {
        const r = Math.random();
        if (bird.mood === 'glide') {
          if (r < 0.42) {
            bird.mood = 'drift';
            bird.moodTimer = rand(2.6, 5.2);
          } else if (r < 0.74) {
            bird.mood = 'sip';
            bird.moodTimer = rand(2.2, 3.2);
            if (spawnRipple) {
              spawnRipple(
                bird.pos.x + Math.sin(bird.yaw) * 0.34,
                bird.pos.z + Math.cos(bird.yaw) * 0.34,
                0.24
              );
            }
          } else {
            bird.mood = 'preen';
            bird.moodTimer = rand(2.4, 3.6);
            bird.tailWag = 0.65;
          }
        } else {
          bird.mood = 'glide';
          bird.moodTimer = rand(5.5, 11.0);
          bird.tailWag = Math.max(bird.tailWag, 0.5);
        }
      }

      // 2. Curious independent head gazing (changes focus every 1.6-4s instead of staring dead-ahead!)
      bird.headLookTimer -= dt;
      if (bird.headLookTimer <= 0) {
        bird.headLookTimer = rand(1.6, 4.2);
        bird.headLookTarget = rand(-0.58, 0.58);
      }

      // 3. Lifelike steering forces (gentle island ring + companion affinity + obstacle avoidance)
      const px = bird.pos.x;
      const pz = bird.pos.z;
      const eDist = Math.hypot(px / 8.2, pz / 5.25);
      const shoreNx = (px / (8.2 * 8.2)) / Math.max(1e-4, Math.hypot(px / (8.2 * 8.2), pz / (5.25 * 5.25)));
      const shoreNz = (pz / (5.25 * 5.25)) / Math.max(1e-4, Math.hypot(px / (8.2 * 8.2), pz / (5.25 * 5.25)));

      // Tangential meander around the bay ring (with slow organic radial drift)
      const tx = -shoreNz * bird.dir;
      const tz = shoreNx * bird.dir;
      const desiredR = bird.laneR + 0.08 * Math.sin(time * 0.16 + bird.index * 2.1);
      const radialCorrection = (desiredR - eDist) * 1.45;
      steer.set(tx + shoreNx * radialCorrection, 0, tz + shoreNz * radialCorrection);

      // Affectionate companion steering (mate gently shadows partner without overlapping!)
      if (bird.mateOf >= 0) {
        const mate = birds[bird.mateOf];
        const targetSpotX = mate.pos.x - Math.sin(mate.yaw) * 0.95 + Math.cos(mate.yaw) * 0.45;
        const targetSpotZ = mate.pos.z - Math.cos(mate.yaw) * 0.95 - Math.sin(mate.yaw) * 0.45;
        tmp.set(targetSpotX - px, 0, targetSpotZ - pz);
        const distMate = tmp.length();
        if (distMate > 0.35) {
          steer.lerp(tmp.normalize(), smoothstep(0.4, 2.8, distMate) * 0.72);
        }
      }

      // Soft separation from other waterfowl so birds never clip each other
      for (const other of birds) {
        if (other === bird) continue;
        tmp.subVectors(bird.pos, other.pos).setY(0);
        const d = tmp.length();
        const minSep = bird.kind === 'swan' || other.kind === 'swan' ? 1.15 : 0.82;
        if (d < minSep && d > 1e-4) {
          steer.addScaledVector(tmp.divideScalar(d), (minSep - d) * 2.4);
        }
      }

      // Smooth repulsion from anchored fishing boat
      if (boatPose) {
        const bx = px - boatPose.x;
        const bz = pz - boatPose.y;
        const bDist = Math.hypot(bx, bz);
        if (bDist < 2.75 && bDist > 1e-4) {
          const w = (2.75 - bDist) / 2.75;
          steer.x += (bx / bDist) * w * 3.4;
          steer.z += (bz / bDist) * w * 3.4;
        }
      }

      // Smooth repulsion from island shoreline & boulders
      if (eDist < 1.12) {
        steer.x += shoreNx * (1.12 - eDist) * 6.5;
        steer.z += shoreNz * (1.12 - eDist) * 6.5;
      }

      // 4. Natural paddle-burst & coast speed rhythm (NOT constant robotic speed!)
      const isResting = bird.mood !== 'glide' && bird.boostSpeed < 0.2;
      bird.paddlePhase += dt * (isResting ? 1.2 : (bird.kind === 'swan' ? 2.4 : 3.6) + bird.boostSpeed * 2.4);
      const paddleKick = Math.pow(Math.max(0, Math.sin(bird.paddlePhase)), 2.2);

      let targetSpeed;
      if (isResting) {
        targetSpeed = 0.032 + wind * 0.035; // Peaceful drifting almost still on the water!
      } else {
        const baseSpd = bird.kind === 'swan' ? 0.24 : 0.32;
        targetSpeed = (baseSpd + paddleKick * (bird.kind === 'swan' ? 0.16 : 0.22)) * calmFactor * (1 + bird.boostSpeed);
      }

      // Match mate pace softly so the pair stays together naturally
      if (bird.mateOf >= 0 && !isResting) {
        const mate = birds[bird.mateOf];
        const dMate = bird.pos.distanceTo(mate.pos);
        if (dMate > 1.8) targetSpeed *= 1.32;
        else if (dMate < 0.95) targetSpeed *= 0.62;
      }

      bird.speed = lerp(bird.speed, targetSpeed, 1 - Math.exp(-dt * (targetSpeed > bird.speed ? 3.2 : 1.5)));

      // Smooth damped turning (realistic water inertia)
      if (steer.lengthSq() > 1e-5) {
        const desiredYaw = Math.atan2(steer.x, steer.z);
        const turnCap = isResting ? 0.42 : 1.15 + bird.boostSpeed * 0.8;
        const desiredTurn = Math.max(-turnCap, Math.min(turnCap, wrapAngle(desiredYaw - bird.yaw) * 1.9));
        bird.turnRate = lerp(bird.turnRate, desiredTurn, 1 - Math.exp(-dt * 3.8));
        bird.yaw = wrapAngle(bird.yaw + bird.turnRate * dt);
      }

      bird.pos.x += Math.sin(bird.yaw) * bird.speed * dt;
      bird.pos.z += Math.cos(bird.yaw) * bird.speed * dt;

      // Hard safety clamps: never enter island shoreline, boulders, or boat hull
      const minClear = bird.kind === 'swan' ? 1.09 : 1.06;
      if (boatPose) {
        const bx = bird.pos.x - boatPose.x;
        const bz = bird.pos.z - boatPose.y;
        const bd = Math.hypot(bx, bz);
        if (bd < 2.15 && bd > 1e-4) {
          bird.pos.x = boatPose.x + (bx / bd) * 2.15;
          bird.pos.z = boatPose.y + (bz / bd) * 2.15;
        }
      }
      for (let i = 0; i < rockEllipsoids.length; i++) {
        const [rx0, rz0, radX, radZ] = rockEllipsoids[i];
        const padX = radX + 0.55;
        const padZ = radZ + 0.55;
        const dx = bird.pos.x - rx0;
        const dz = bird.pos.z - rz0;
        const d = Math.hypot(dx / padX, dz / padZ);
        if (d < 1.0 && d > 1e-4) {
          bird.pos.x = rx0 + (dx / d) * 1.02;
          bird.pos.z = rz0 + (dz / d) * 1.02;
        }
      }
      const eAfter = Math.hypot(bird.pos.x / 8.2, bird.pos.z / 5.25);
      if (eAfter < minClear && eAfter > 1e-4) {
        bird.pos.x *= minClear / eAfter;
        bird.pos.z *= minClear / eAfter;
      }

      // 5. Animate real articulated body, neck, head, wings & tail!
      const bobY =
        (0.01 + wind * 0.015) * Math.sin(time * (2.1 + wind * 0.85) + bird.index * 1.9) +
        paddleKick * (isResting ? 0 : 0.008) +
        bird.flapEnergy * 0.026 * Math.abs(Math.sin(time * 16));
      const bodyPitch =
        (bird.mood === 'sip' ? 0.14 : 0) +
        0.024 * Math.sin(time * 2.0 + bird.index) -
        paddleKick * 0.032 -
        bird.boostSpeed * 0.04;
      const bodyRoll =
        Math.sin(bird.paddlePhase * 0.5) * (isResting ? 0.02 : 0.055) - bird.turnRate * 0.09;

      bird.pivot.position.set(bird.pos.x, bobY - 0.005, bird.pos.z);
      bird.pivot.rotation.set(bodyPitch, bird.yaw, bodyRoll);

      // Articulated Neck & Independent Head Gazing / Sipping / Preening over shoulder!
      let targetNeckPitch = Math.sin(bird.paddlePhase) * (isResting ? 0.03 : 0.075);
      let targetNeckYaw = bird.turnRate * 0.25;
      let targetHeadYaw = bird.headLookTarget;
      let targetHeadPitch = 0;

      if (bird.mood === 'sip') {
        targetNeckPitch = bird.kind === 'swan' ? 0.72 : 0.58;
        targetHeadPitch = 0.28 + Math.sin(time * 7.5) * 0.09;
        targetHeadYaw = 0;
      } else if (bird.mood === 'preen') {
        // Tuck beak gracefully back toward the wing feathers to preen!
        const side = bird.index % 2 === 0 ? 1 : -1;
        targetNeckYaw = side * 0.68;
        targetNeckPitch = 0.26;
        targetHeadYaw = side * 0.55 + Math.sin(time * 9.5) * 0.12;
        targetHeadPitch = 0.35 + Math.cos(time * 8.5) * 0.12;
      } else if (bird.mateOf >= 0 && bird.mood === 'drift') {
        // Affectionately turn head slightly toward its partner while drifting!
        const mate = birds[bird.mateOf];
        const angToMate = Math.atan2(mate.pos.x - bird.pos.x, mate.pos.z - bird.pos.z);
        targetHeadYaw = Math.max(-0.75, Math.min(0.75, wrapAngle(angToMate - bird.yaw)));
      }

      const neckSmooth = 1 - Math.exp(-dt * 4.5);
      bird.neckPitch = lerp(bird.neckPitch, targetNeckPitch, neckSmooth);
      bird.neckYaw = lerp(bird.neckYaw, targetNeckYaw, neckSmooth);
      bird.headLookYaw = lerp(bird.headLookYaw, targetHeadYaw, 1 - Math.exp(-dt * 5.2));

      bird.parts.neckPivot.rotation.set(bird.neckPitch, bird.neckYaw, -bird.turnRate * 0.08);
      bird.parts.headPivot.rotation.set(
        lerp(bird.parts.headPivot.rotation.x, targetHeadPitch, neckSmooth),
        bird.headLookYaw,
        Math.sin(time * 1.4 + bird.index) * 0.04
      );

      // Articulated Wings: subtle breathing lift, ruffling during preen, lively splash-flap on click!
      const wingBreath = 0.035 * Math.sin(time * 2.1 + bird.index);
      const preenLift = bird.mood === 'preen' ? 0.12 + 0.05 * Math.sin(time * 6.5) : 0;
      const flap = bird.flapEnergy * (0.58 * Math.sin(time * 17.5) + 0.35);
      bird.parts.leftWing.rotation.z = -(wingBreath + preenLift + flap);
      bird.parts.rightWing.rotation.z = wingBreath + preenLift + flap;
      bird.parts.leftWing.rotation.x = flap * 0.22;
      bird.parts.rightWing.rotation.x = flap * 0.22;

      // Perky little tail wag after preening, resting, or clicking!
      const wag = Math.sin(time * 22) * bird.tailWag * 0.26;
      bird.parts.tailPivot.rotation.set(0.05 * Math.sin(bird.paddlePhase), wag, wag * 0.4);

      // Natural water wake ripples proportional to real swim speed (quieter while resting/drifting!)
      const rippleRate = isResting ? 0.35 : 0.9 + bird.speed * 1.5;
      bird.rippleTimer -= dt * rippleRate;
      if (bird.rippleTimer <= 0) {
        bird.rippleTimer = bird.kind === 'swan' ? rand(1.9, 3.0) : rand(2.2, 3.3);
        if (spawnRipple) {
          spawnRipple(
            bird.pos.x - Math.sin(bird.yaw) * 0.24,
            bird.pos.z - Math.cos(bird.yaw) * 0.24,
            (bird.kind === 'swan' ? 0.28 : 0.2) * (isResting ? 0.65 : 1.0)
          );
        }
      }
    }
  }

  return { group, update, raycastWaterfowl, triggerInteract };
}
