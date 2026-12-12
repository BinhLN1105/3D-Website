import * as THREE from 'three';
import './styles.css';
import { TAU, vec3, lerp, smoothstep, rand, setSeed } from './core/math.js';
import { createGardenRenderer } from './core/Renderer.js';
import { buildTerrain } from './geometry/terrain.js';
import { buildPavilion } from './geometry/pavilion.js';
import { buildTrees } from './geometry/trees.js';
import { buildFlora } from './geometry/flora.js';
import { createGardenInteraction } from './interaction/gardenInteraction.js';
import { AmbientAudio } from './audio/AmbientAudio.js';

const canvas = document.querySelector('canvas');
if (!canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })) {
  document.querySelector('#notice').hidden = false;
  throw new Error('WebGL 2 is required to render the garden.');
}

// 1. Initialize multi-pass WebGL2 renderer & ambient environment
const renderer = createGardenRenderer(canvas);
const { scene, cam, material, u: uniforms } = renderer;

// 2. Build deterministic procedural island geometry
function buildSeeded(builderFn, seed) {
  setSeed(seed);
  return builderFn().mesh(material);
}

const terrainMesh = buildSeeded(buildTerrain, 3574871723);
const pavilionMesh = buildSeeded(buildPavilion, 3190526952);
const treesMesh = buildSeeded(buildTrees, 3308471456);
const floraMesh = buildSeeded(buildFlora, 2213129001);
scene.add(terrainMesh, pavilionMesh, treesMesh, floraMesh);

// 3. Setup audio & interactive raycasting/planting/brushing
const audio = new AmbientAudio();
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const { touch, interaction, ripple, clear } = createGardenInteraction(
  renderer,
  terrainMesh,
  treesMesh,
  audio,
  pavilionMesh,
  floraMesh
);

// 4. Camera orbit, season cycle & regrowth state
const lookTarget = vec3(0, 2.12, 0);
const DEFAULT_VIEW = { yaw: 0, tilt: 0.304, zoom: 1, focus: 0 };
const currentView = { ...DEFAULT_VIEW };
const targetView = { ...DEFAULT_VIEW };
const activePointers = new Map();

let tapStart = null;
let pinchStartDist = 0;
let pinchStartZoom = 1;
let focusPavilion = false;
let slowEase = false;
let elapsed = 0;
let lastFrameMs = 0;
let currentSeason = 0; // 0: Spring, 1: Summer, 2: Autumn, 3: Winter
let regrowStart = null;
let clearedForRegrow = false;
let nextAmbientRipple = 2;
let lastActivityTime = 0;
let userMuted = false;

const seasonFrom = new THREE.Vector4(1, 0, 0, 0);
const seasonTo = seasonFrom.clone();
let seasonChangeTime = -10;

// Weather presets: [rain, windStrength, 0, 0]
const SEASON_LABELS = ['Mùa Xuân', 'Mùa Hạ', 'Mùa Thu', 'Mùa Đông'];
const WEATHER_PRESETS = [
  { label: 'Quang đãng', rain: 0, wind: 0 },
  { label: 'Mưa rào', rain: 0.72, wind: 0.42 },
  { label: 'Mưa bão · Gió mạnh', rain: 1.0, wind: 1.0 },
];
let currentWeather = 0;
const weatherFrom = new THREE.Vector4(0, 0, 0, 0);
const weatherTo = weatherFrom.clone();
let weatherChangeTime = -10;

const toastEl = document.querySelector('#toast');
let toastTimer = null;

function showToast(text) {
  if (!toastEl) return;
  toastEl.textContent = text;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2300);
}

function setSeason(index) {
  const next = (index + 4) % 4;
  if (next === currentSeason) return;
  currentSeason = next;
  seasonFrom.copy(uniforms.season.value);
  seasonChangeTime = elapsed;
  seasonTo.set(0, 0, 0, 0).setComponent(next, 1);
  uniforms.windTime.value = elapsed;
  audio.season = next;
  audio.applyWeather();
  audio.pluck(next + 1, 0.051);
  showToast(SEASON_LABELS[next]);
}

function setWeather(index) {
  const next = (index + WEATHER_PRESETS.length) % WEATHER_PRESETS.length;
  currentWeather = next;
  const preset = WEATHER_PRESETS[next];
  weatherFrom.copy(uniforms.weather.value);
  weatherChangeTime = elapsed;
  weatherTo.set(preset.rain, preset.wind, 0, 0);
  uniforms.windTime.value = elapsed;
  audio.setWeather(preset.rain, preset.wind);
  const label = currentSeason === 3 && next > 0 ? (next === 1 ? 'Tuyết rơi dày' : 'Bão tuyết · Gió mạnh') : preset.label;
  showToast(label);
}

function exitFocus() {
  focusPavilion = false;
  slowEase = false;
  targetView.focus = 0;
}

function resetCamera() {
  exitFocus();
  slowEase = true;
  Object.assign(targetView, DEFAULT_VIEW);
  targetView.yaw = Math.round(currentView.yaw / TAU) * TAU;
}

function togglePavilionFocus() {
  if (focusPavilion) {
    resetCamera();
    return;
  }
  slowEase = focusPavilion = true;
  targetView.tilt = 0.264;
  targetView.focus = 1;
  targetView.zoom = Math.max(0.45, Math.min(0.79, currentView.zoom * 0.78));
  uniforms.windTime.value = elapsed;
  audio.pluck(0, 0.065);
  audio.pluck(5, 0.026, 1.2);
}

function triggerRegrowth() {
  if (regrowStart !== null) return;
  regrowStart = elapsed;
  uniforms.windTime.value = elapsed;
  audio.pluck(0, 0.056);
}

function updateRegrowth() {
  if (regrowStart === null) return;
  const age = elapsed - regrowStart;
  const shrinkTime = 2.15;
  const growTime = prefersReducedMotion ? 3 : 10.5;

  if (age < shrinkTime) {
    uniforms.growth.value = 1 - smoothstep(0, shrinkTime, age);
  } else {
    if (!clearedForRegrow) {
      clear();
      clearedForRegrow = true;
    }
    uniforms.growth.value = Math.min(1, (age - shrinkTime) / growTime);
    if (uniforms.growth.value === 1) {
      regrowStart = null;
      clearedForRegrow = false;
      renderer.refresh();
    }
  }
}

function setZoom(nextZoom) {
  targetView.zoom = Math.max(0.38, Math.min(1.46, nextZoom));
}

function orbitBy(dx, dy) {
  targetView.yaw -= (dx * 4.85) / Math.max(520, innerWidth);
  targetView.tilt = Math.max(0.226, Math.min(1.25, targetView.tilt + (dy * 1.62) / innerHeight));
}

function pinchDistance() {
  const [a, b] = activePointers.values();
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function wakeCursor() {
  lastActivityTime = elapsed;
  canvas.classList.remove('rest');
}

function handleTap(clientX, clientY, holdDuration) {
  if (!userMuted && !audio.enabled && window.AudioContext) {
    audio.toggle();
  }
  const hitType = touch(clientX, clientY, holdDuration);
  if (hitType === 'hall') togglePavilionFocus();
  if (hitType === 'tree') {
    if (holdDuration > 1.4) {
      triggerRegrowth();
    } else {
      setSeason(currentSeason + 1);
    }
  }
}

// 5. Pointer, wheel, resize, and keyboard listeners
canvas.addEventListener('pointerleave', interaction.leave);

canvas.addEventListener('pointerdown', (e) => {
  interaction.leave();
  if (e.button !== 0) return;
  wakeCursor();
  canvas.setPointerCapture(e.pointerId);
  const pt = { x: e.clientX, y: e.clientY, time: elapsed };
  activePointers.set(e.pointerId, pt);
  tapStart = activePointers.size === 1 ? pt : null;
  if (activePointers.size === 2) {
    exitFocus();
    pinchStartDist = Math.max(1, pinchDistance());
    pinchStartZoom = targetView.zoom;
  }
});

canvas.addEventListener('pointermove', (e) => {
  wakeCursor();
  const prev = activePointers.get(e.pointerId);
  const x = e.clientX;
  const y = e.clientY;
  if (!prev) {
    if (e.pointerType === 'mouse' && !prefersReducedMotion) {
      interaction.brush(x, y);
    }
    return;
  }

  activePointers.set(e.pointerId, { x, y });
  if (activePointers.size === 2) {
    setZoom((pinchStartZoom * pinchStartDist) / Math.max(1, pinchDistance()));
    return;
  }

  if (tapStart && Math.hypot(x - tapStart.x, y - tapStart.y) < 6) return;
  tapStart = null;
  exitFocus();
  canvas.classList.add('dragging');
  orbitBy(x - prev.x, y - prev.y);
});

canvas.addEventListener('pointerup', (e) => {
  if (tapStart && activePointers.has(e.pointerId)) {
    handleTap(e.clientX, e.clientY, elapsed - tapStart.time);
  }
  activePointers.delete(e.pointerId);
  tapStart = null;
});

canvas.addEventListener('lostpointercapture', (e) => {
  activePointers.delete(e.pointerId);
  tapStart = null;
  if (!activePointers.size) canvas.classList.remove('dragging');
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    wakeCursor();
    exitFocus();
    const scale = (e.deltaMode === 1 ? 18 : 1) * (e.ctrlKey ? 0.006 : 0.001);
    setZoom(targetView.zoom * Math.exp(e.deltaY * scale));
  },
  { passive: false }
);

window.addEventListener('resize', renderer.resize);

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const actions = {
    ArrowLeft: () => orbitBy(-54, 0),
    ArrowRight: () => orbitBy(54, 0),
    ArrowUp: () => orbitBy(0, 34),
    ArrowDown: () => orbitBy(0, -34),
    '=': () => setZoom(targetView.zoom * 0.88),
    '+': () => setZoom(targetView.zoom * 0.88),
    '-': () => setZoom(targetView.zoom * 1.14),
    1: () => setSeason(0),
    2: () => setSeason(1),
    3: () => setSeason(2),
    4: () => setSeason(3),
    w: () => setWeather(currentWeather + 1),
    r: resetCamera,
    g: triggerRegrowth,
    m: () => {
      userMuted = !userMuted;
      if (audio.enabled === userMuted && window.AudioContext) audio.toggle();
    },
    f: async () => {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.fullscreenEnabled) {
        await document.documentElement.requestFullscreen().catch(() => {});
      }
    },
  };

  if (!Object.hasOwn(actions, e.key)) return;
  e.preventDefault();
  if (e.key.startsWith('Arrow') || ['=', '+', '-'].includes(e.key)) exitFocus();
  if (!e.repeat || e.key.startsWith('Arrow')) actions[e.key]();
});

document.addEventListener('visibilitychange', () => {
  lastFrameMs = 0;
  audio.sync();
});

// 6. Main animation loop
function animate(nowMs) {
  const dt = lastFrameMs ? Math.min(0.11, (nowMs - lastFrameMs) * 0.001) : 0.016;
  lastFrameMs = nowMs;
  elapsed += dt;
  uniforms.time.value = elapsed;

  if (elapsed - lastActivityTime > 2.7 && !activePointers.size) {
    canvas.classList.add('rest');
  }
  if (focusPavilion && !prefersReducedMotion) {
    targetView.yaw += dt * 0.035 * currentView.focus;
  }

  const viewDelta =
    Math.abs(currentView.yaw - targetView.yaw) +
    Math.abs(currentView.tilt - targetView.tilt) +
    Math.abs(currentView.zoom - targetView.zoom) +
    Math.abs(currentView.focus - targetView.focus);

  if (viewDelta < 1e-4) {
    Object.assign(currentView, targetView);
  } else {
    for (const key in currentView) {
      const rate = slowEase ? (prefersReducedMotion ? 5 : 1.12) : key === 'focus' ? 2.8 : 11.2;
      currentView[key] = lerp(currentView[key], targetView[key], 1 - Math.exp(-dt * rate));
    }
  }

  const { yaw, tilt, zoom, focus } = currentView;
  const dist = 39 * Math.max(1, Math.min(2.82, lerp(1.18, 1.5, smoothstep(0.5, 1.3, cam.aspect)) / cam.aspect)) * zoom;

  lookTarget.set(0.23 * focus, 2.12 + (1 - zoom) * 0.56 + 0.84 * focus, -1.02 * focus);
  cam.position
    .set(dist * Math.sin(yaw) * Math.cos(tilt), dist * Math.sin(tilt), dist * Math.cos(yaw) * Math.cos(tilt))
    .add(lookTarget);
  cam.lookAt(lookTarget);

  uniforms.bank.value = smoothstep(0.55, 1, zoom);
  uniforms.season.value.lerpVectors(seasonFrom, seasonTo, smoothstep(0, 6.7, elapsed - seasonChangeTime));
  uniforms.weather.value.lerpVectors(weatherFrom, weatherTo, smoothstep(0, 3.6, elapsed - weatherChangeTime));

  updateRegrowth();
  interaction.update(dt);
  renderer.boat.update(elapsed, dt, renderer.fish, ripple);

  // Periodic ambient lake ripples
  if (elapsed > nextAmbientRipple) {
    nextAmbientRipple = elapsed + rand(3.1, 7.29) * (currentSeason === 1 ? 0.5 : 1);
    const angle = rand(0, TAU);
    ripple(8.6 * Math.sin(angle), 5.14 * Math.cos(angle), 0.29);
  }

  renderer.draw(lookTarget, viewDelta > 5e-5);
  if (!document.body.dataset.ready) {
    document.body.dataset.ready = 'yes';
  }
  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
