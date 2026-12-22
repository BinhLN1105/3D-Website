import * as THREE from 'three';
import './styles.css';
import { TAU, vec3, lerp, smoothstep, rand, setSeed, clamp01 } from './core/math.js';
import { detectQualityProfile } from './core/quality.js';
import { createGardenRenderer } from './core/Renderer.js';
import { buildTerrain } from './geometry/terrain.js';
import { buildPavilion } from './geometry/pavilion.js';
import { buildTrees } from './geometry/trees.js';
import { buildFlora } from './geometry/flora.js';
import { TABLE_CENTER } from './fauna/tableArtifacts.js';
import { createGardenInteraction } from './interaction/gardenInteraction.js';
import { AmbientAudio } from './audio/AmbientAudio.js';
import { verifyAuthorizedOrigin, renderUnauthorizedFallback } from './core/domainGuard.js';
import { UI_TEXT, getSavedLang } from './portfolio/portfolioData.js';
import { createPortfolioUI } from './portfolio/portfolioUI.js';

const canvas = document.querySelector('canvas');
const glContext = canvas.getContext('webgl2', {
  alpha: false,
  antialias: false,
  powerPreference: 'high-performance',
});

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const preloaderFillEl = document.querySelector('#preloader-fill');
const preloaderPctEl = document.querySelector('#preloader-pct');
const preloaderStageEl = document.querySelector('#preloader-stage');

function updateBootProgress(pct, label) {
  if (preloaderFillEl) preloaderFillEl.style.width = `${pct}%`;
  if (preloaderPctEl) preloaderPctEl.textContent = `${pct}%`;
  if (preloaderStageEl) preloaderStageEl.textContent = label;
}

// Start staged async boot so the ink-wash preloader animates smoothly at 60 FPS with zero freeze
requestAnimationFrame(() => requestAnimationFrame(boot));

async function boot() {
  if (!verifyAuthorizedOrigin()) {
    renderUnauthorizedFallback();
    return;
  }

  const bootStartMs = performance.now();

  if (!glContext) {
    // Graceful static fallback with working portfolio modals
    document.querySelector('#fallback').hidden = false;
    document.querySelector('#notice').hidden = false;
    canvas.hidden = true;
    const fallbackUI = createPortfolioUI({
      onEnterPavilion: () => fallbackUI.openModal('about'),
      onExitPavilion: () => fallbackUI.closeModal(),
    });
    fallbackUI.updateScrollState(1);
    fallbackUI.dismissPreloader();
    return;
  }

  // Stage 1: Adaptive Quality & WebGL2 multi-pass pipeline
  const bootText = UI_TEXT[getSavedLang()] || UI_TEXT.vi;
  updateBootProgress(15, bootText.bootStages[0]);
  await nextFrame();
  const quality = detectQualityProfile(glContext);
  const renderer = createGardenRenderer(canvas, glContext, quality);
  const { scene, cam, material, u: uniforms, artifacts, islets } = renderer;

  // Stage 2–5: Staged deterministic procedural island generation (yields between stages to keep preloader silky)
  function buildSeeded(builderFn, seed) {
    setSeed(seed);
    return builderFn().mesh(material);
  }

  updateBootProgress(36, bootText.bootStages[1]);
  await nextFrame();
  const terrainMesh = buildSeeded(buildTerrain, 3574871723);

  updateBootProgress(56, bootText.bootStages[2]);
  await nextFrame();
  const pavilionMesh = buildSeeded(buildPavilion, 3190526952);

  updateBootProgress(74, bootText.bootStages[3]);
  await nextFrame();
  const treesMesh = buildSeeded(buildTrees, 3308471456);

  updateBootProgress(90, bootText.bootStages[4]);
  await nextFrame();
  const floraMesh = buildSeeded(() => buildFlora(quality.grassCount), 2213129001);
  scene.add(terrainMesh, pavilionMesh, treesMesh, floraMesh);

  // Setup procedural audio & tactile brushing/planting interaction
  const audio = new AmbientAudio();
  const prefersReducedMotion = quality.prefersReducedMotion;
  const { touch, interaction, ripple, clear } = createGardenInteraction(
    renderer,
    terrainMesh,
    treesMesh,
    audio,
    pavilionMesh,
    floraMesh
  );

  // Camera orbit, scroll-to-pavilion journey, seasons, weather & Smart GPU Pause state
  const lookTarget = vec3(0, 2.12, 0);
  const orbitPos = vec3();
  const orbitLook = vec3();
  const journeyPos = vec3();
  const journeyLook = vec3();
  const DEFAULT_VIEW = { yaw: 0, tilt: 0.304, zoom: 1, focus: 0 };
  // Start slightly elevated & pulled back for a cinematic opening crane-in settle when the curtain parts
  const currentView = prefersReducedMotion
    ? { ...DEFAULT_VIEW }
    : { yaw: -0.14, tilt: 0.375, zoom: 1.18, focus: 0 };
  const targetView = { ...DEFAULT_VIEW };
  const activePointers = new Map();

  // Smooth curve waypoints entering unobstructed front doorway bay (bay s === 5) right to the stone table
  const WAYPOINT_MID = vec3(-0.22, 4.9, 8.6);
  const WAYPOINT_DOOR = vec3(0.15, 3.3, -0.18);
  const TABLE_SEAT_POS = vec3(0.19, 3.24, -0.56);
  const TABLE_LOOK_POS = TABLE_CENTER.clone().add(vec3(0, 0.015, 0));

  let scrollProgress = 0;
  let targetScroll = 0;
  let parallaxX = 0;
  let parallaxY = 0;
  let hoveredArtifactId = null;

  let tapStart = null;
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  let pinchStartScroll = 0;
  let wasPinching = false;
  let pinchAutoLocked = false;
  let fastAutoGlide = false;
  let slowEase = !prefersReducedMotion;
  let elapsed = 0;
  let lastFrameMs = 0;
  let currentSeason = 0;
  let regrowStart = null;
  let clearedForRegrow = false;
  let nextAmbientRipple = 2;
  let lastActivityTime = 0;
  let userMuted = false;
  let scenePaused = false;
  let rafId = null;
  let pendingOpenTimer = null;

  // Rolling FPS watchdog for dynamic downscaling on sluggish GPUs
  let slowFrameTime = 0;
  let downscaled = false;

  const seasonFrom = new THREE.Vector4(1, 0, 0, 0);
  const seasonTo = seasonFrom.clone();
  let seasonChangeTime = -10;

  const WEATHER_PRESETS = [
    { rain: 0, wind: 0 },
    { rain: 0.72, wind: 0.42 },
    { rain: 1.0, wind: 1.0 },
  ];
  let currentWeather = 0;
  const weatherFrom = new THREE.Vector4(0, 0, 0, 0);
  const weatherTo = weatherFrom.clone();
  let weatherChangeTime = -10;

  let isNight = false;
  let nightFrom = 0;
  let nightTo = 0;
  let nightChangeTime = -10;
  let nextLightningTime = 4.5;
  let lightningFlash = 0;

  const toastEl = document.querySelector('#toast');
  let toastTimer = null;

  function showToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2300);
  }

  function ensureAudioUnlocked() {
    if (!userMuted && !audio.enabled && window.AudioContext) {
      audio.toggle();
      ui.setAudioState(audio.enabled);
    }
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
    ui.setActiveSeason(next);
    showToast(ui.t().seasonsToast[next]);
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
    ui.setWeatherLabel(next);
    const tr = ui.t();
    const label = currentSeason === 3 && next > 0 ? tr.winterWeatherToasts[next] : tr.weatherToasts[next];
    showToast(label);
  }

  function toggleNight() {
    isNight = !isNight;
    nightFrom = uniforms.night.value.x;
    nightTo = isNight ? 1 : 0;
    nightChangeTime = elapsed;
    audio.setNight(nightTo);
    audio.pluck(isNight ? 1 : 5, 0.044);
    ui.setNightState(isNight);
    showToast(isNight ? ui.t().nightToast : ui.t().dayToast);
  }

  function toggleAudio() {
    userMuted = audio.enabled;
    if (window.AudioContext) audio.toggle();
    ui.setAudioState(audio.enabled);
  }

  function cancelPendingArtifactOpen() {
    if (pendingOpenTimer !== null) {
      clearTimeout(pendingOpenTimer);
      pendingOpenTimer = null;
    }
  }

  function stopZither() {
    audio.stopZitherPiece();
    ui.setZitherState(null);
    showToast(ui.t().zitherStopped);
  }

  function playRandomZither() {
    userMuted = false;
    if (!audio.enabled && window.AudioContext) {
      audio.toggle();
      ui.setAudioState(audio.enabled);
    }
    artifacts.triggerZitherStrum(1.1);
    audio.playRandomZitherPiece(
      () => artifacts.triggerZitherStrum(0.75),
      () => ui.setZitherState(null),
      (title) => {
        ui.setZitherState(title);
        showToast(`${ui.t().zitherPlayingPrefix}${title}`);
      }
    );
  }

  function openArtifactSequence(id) {
    if (!id || ui.isModalOpen()) return;
    if (id === 'zither') {
      // Clicking the 3D lute directly toggles play / mute-strings naturally!
      if (audio.isZitherPlaying()) {
        stopZither();
      } else {
        playRandomZither();
      }
      return;
    }
    ensureAudioUnlocked();
    ui.hideTooltip();
    ui.closeGuide();
    cancelPendingArtifactOpen();
    artifacts.setActiveArtifact(id);

    // Immediate tactile audio feedback as the 3D scroll unrolls / book opens / teapot pours / letter lifts
    const noteByArtifact = { about: 4, projects: 2, skills: 5, contact: 6 };
    audio.pluck(noteByArtifact[id] ?? 4, 0.052);

    const delayMs = prefersReducedMotion ? 0 : 620;
    if (delayMs === 0) {
      ui.openModal(id);
      return;
    }
    pendingOpenTimer = setTimeout(() => {
      pendingOpenTimer = null;
      if (scrollProgress > 0.55) {
        ui.openModal(id);
      } else {
        artifacts.setActiveArtifact(null);
      }
    }, delayMs);
  }

  function enterPavilion() {
    ensureAudioUnlocked();
    ui.closeGuide();
    targetScroll = 1;
    slowEase = false;
    uniforms.windTime.value = elapsed;
    audio.pluck(0, 0.06);
    audio.pluck(5, 0.028, 0.9);
  }

  function exitPavilion() {
    cancelPendingArtifactOpen();
    artifacts.setActiveArtifact(null);
    targetScroll = 0;
    hoveredArtifactId = null;
    ui.hideTooltip();
    canvas.classList.remove('pointer');
  }

  function resetCamera() {
    exitPavilion();
    slowEase = true;
    Object.assign(targetView, DEFAULT_VIEW);
    targetView.yaw = Math.round(currentView.yaw / TAU) * TAU;
  }

  function triggerRegrowth() {
    if (regrowStart !== null) return;
    regrowStart = elapsed;
    uniforms.windTime.value = elapsed;
    audio.pluck(0, 0.056);
  }

  function setScenePaused(paused) {
    if (scenePaused === paused) return;
    scenePaused = paused;
    if (!paused) {
      lastFrameMs = 0;
      if (rafId === null) rafId = requestAnimationFrame(animate);
    } else if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // 5. Wire Portfolio UI & Type B Diegetic Modals
  const ui = createPortfolioUI({
    onEnterPavilion: enterPavilion,
    onExitPavilion: exitPavilion,
    onSelectSeason: (idx) => {
      ensureAudioUnlocked();
      setSeason(idx);
    },
    onCycleWeather: () => {
      ensureAudioUnlocked();
      setWeather(currentWeather + 1);
    },
    onToggleNight: () => {
      ensureAudioUnlocked();
      toggleNight();
    },
    onToggleAudio: () => {
      toggleAudio();
      if (!audio.enabled) {
        audio.stopZitherPiece();
        ui.setZitherState(null);
      }
    },
    onPauseChange: setScenePaused,
    onSelectArtifact: openArtifactSequence,
    onModalClose: () => {
      cancelPendingArtifactOpen();
      artifacts.setActiveArtifact(null);
    },
    onOpenArtifactAudio: () => {
      ensureAudioUnlocked();
      audio.pluck(7, 0.032, 0.04);
    },
    onPageFlipAudio: () => {
      ensureAudioUnlocked();
      audio.playPageFlip();
    },
    onPlayZither: playRandomZither,
    onStopZither: stopZither,
  });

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
    ensureAudioUnlocked();

    // When seated at the stone table inside the pavilion, check clicks on the 4 3D artifacts first
    if (scrollProgress > 0.65) {
      const hit = artifacts.pick(clientX, clientY, cam);
      if (hit) {
        openArtifactSequence(hit.id);
        return;
      }
      return;
    }

    // 1. Check direct click on the wooden bat-wing boat, fishing bobber, or swimming swans/ducks first
    const boatHit = renderer.boat.raycastBoat(clientX, clientY, cam);
    if (boatHit) {
      renderer.boat.triggerInteract(boatHit, renderer.fish, ripple);
      audio.pluck(boatHit === 'bobber' ? 7 : 5, 0.056);
      audio.pluck(9, 0.034, 0.13);
      return;
    }

    const birdHit = renderer.waterfowl.raycastWaterfowl(clientX, clientY, cam);
    if (birdHit) {
      renderer.waterfowl.triggerInteract(birdHit.index, ripple);
      if (birdHit.kind === 'swan') {
        audio.pluck(6, 0.052);
        audio.pluck(8, 0.036, 0.15);
      } else {
        audio.pluck(8, 0.048);
        audio.pluck(10, 0.032, 0.11);
      }
      return;
    }

    // 2. Check if the tap hit the foreground island; if open water, check outer 360-degree karst islets silently (no text toast!)
    const mainPick = interaction.pick(clientX, clientY);
    if (!mainPick || mainPick.kind === -1) {
      const isletHit = islets.pickAndBloom(clientX, clientY, cam, ripple);
      if (isletHit) {
        audio.pluck(0, 0.055);
        audio.pluck(4, 0.032, 0.18);
        return;
      }
    }

    const hitType = touch(clientX, clientY, holdDuration);
    if (hitType === 'hall') enterPavilion();
    if (hitType === 'tree_regrow') {
      triggerRegrowth();
    }
  }

  // 6. Pointer, scroll-journey wheel, resize, and keyboard listeners
  canvas.addEventListener('pointerleave', () => {
    interaction.leave();
    hoveredArtifactId = null;
    ui.hideTooltip();
    canvas.classList.remove('pointer');
  });

  canvas.addEventListener('pointerdown', (e) => {
    interaction.leave();
    if (e.button !== 0 || ui.isModalOpen()) return;
    wakeCursor();
    canvas.setPointerCapture(e.pointerId);
    const pt = { x: e.clientX, y: e.clientY, time: elapsed };
    activePointers.set(e.pointerId, pt);
    tapStart = activePointers.size === 1 && !wasPinching ? pt : null;
    if (activePointers.size === 2) {
      pinchStartDist = Math.max(1, pinchDistance());
      pinchStartZoom = targetView.zoom;
      pinchStartScroll = targetScroll;
      wasPinching = true;
      pinchAutoLocked = fastAutoGlide;
      tapStart = null;
      slowEase = false;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (ui.isModalOpen()) return;
    wakeCursor();
    const prev = activePointers.get(e.pointerId);
    const x = e.clientX;
    const y = e.clientY;

    // Gentle parallax + 3D artifact hover detection when inside the pavilion (mouse-only so touch never leaves stuck tooltips)
    if (scrollProgress > 0.65 && !prev) {
      if (e.pointerType !== 'mouse') return;
      parallaxX = (x / innerWidth - 0.5) * 2;
      parallaxY = (y / innerHeight - 0.5) * 2;
      const hit = artifacts.pick(x, y, cam);
      if (hit) {
        hoveredArtifactId = hit.id;
        canvas.classList.add('pointer');
        ui.showTooltip(hit);
      } else {
        hoveredArtifactId = null;
        canvas.classList.remove('pointer');
        ui.hideTooltip();
      }
      return;
    }

    if (!prev) {
      if (e.pointerType === 'mouse' && scrollProgress < 0.25) {
        const boatHover = renderer.boat.raycastBoat(x, y, cam);
        const birdHover = !boatHover && renderer.waterfowl.raycastWaterfowl(x, y, cam);
        const interactiveHover = Boolean(boatHover || birdHover);
        canvas.classList.toggle('pointer', interactiveHover);
        if (!prefersReducedMotion && !interactiveHover) {
          interaction.brush(x, y);
        }
      }
      return;
    }

    activePointers.set(e.pointerId, { x, y });

    // Two-finger pinch zoom with Auto-Commit Fast Glide:
    // Once user crosses the entry/exit threshold, manual pinch locks out and the camera zips smoothly into/out of the pavilion!
    if (activePointers.size === 2) {
      if (pinchAutoLocked || fastAutoGlide) return;
      const ratio = Math.max(0.25, pinchDistance() / Math.max(1, pinchStartDist));
      if (pinchStartScroll > 0.12) {
        // Started inside pavilion: gentle pinch-in past threshold immediately launches fast auto-exit to lake!
        if (ratio <= 0.86) {
          pinchAutoLocked = true;
          fastAutoGlide = true;
          exitPavilion();
          setZoom(1);
          return;
        }
        const scrollDelta = ratio < 1 ? -(1 - ratio) * 1.4 : (ratio - 1) * 0.8;
        targetScroll = clamp01(pinchStartScroll + scrollDelta);
      } else {
        // Started outside on lake: manual orbit zoom down to 0.78, then crossing threshold launches fast auto-entry into pavilion!
        const desiredZoom = pinchStartZoom / ratio;
        if (desiredZoom < 0.78) {
          const previewScroll = clamp01((0.78 - desiredZoom) / 0.24);
          if (previewScroll >= 0.22) {
            pinchAutoLocked = true;
            fastAutoGlide = true;
            setZoom(1);
            enterPavilion();
            return;
          }
          setZoom(0.78);
          targetScroll = previewScroll;
        } else {
          targetScroll = 0;
          setZoom(desiredZoom);
        }
      }
      return;
    }

    // Prevent micro-jump from remaining finger right after a 2-finger pinch or during fast auto-glide
    if (wasPinching || fastAutoGlide) return;

    if (tapStart && Math.hypot(x - tapStart.x, y - tapStart.y) < 6) return;
    tapStart = null;
    if (scrollProgress < 0.35) {
      slowEase = false;
      canvas.classList.add('dragging');
      orbitBy(x - prev.x, y - prev.y);
    }
  });

  function finishPinchSnap() {
    if (!wasPinching) return;
    wasPinching = false;
    if (pinchAutoLocked) {
      pinchAutoLocked = false;
      return;
    }
    // Gently return tiny uncommitted drags back to clean rest pose (0 or 1)
    if (pinchStartScroll > 0.5) {
      targetScroll = 1;
    } else if (targetScroll > 0.02) {
      targetScroll = 0;
    }
  }

  canvas.addEventListener('pointerup', (e) => {
    if (tapStart && activePointers.has(e.pointerId)) {
      handleTap(e.clientX, e.clientY, elapsed - tapStart.time);
    }
    activePointers.delete(e.pointerId);
    tapStart = null;
    if (activePointers.size === 0) {
      canvas.classList.remove('dragging');
      finishPinchSnap();
    }
  });

  function releasePointer(e) {
    activePointers.delete(e.pointerId);
    tapStart = null;
    if (!activePointers.size) {
      canvas.classList.remove('dragging');
      finishPinchSnap();
    }
  }

  canvas.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('lostpointercapture', releasePointer);

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Scroll wheel smoothly drives camera journey from lake panorama -> stone table inside pavilion
  window.addEventListener(
    'wheel',
    (e) => {
      if (ui.isModalOpen()) return;
      e.preventDefault();
      wakeCursor();
      slowEase = false;
      const delta = (e.deltaMode === 1 ? 18 : 1) * e.deltaY * 0.00085;
      targetScroll = clamp01(targetScroll + delta);
      if (targetScroll < 0.6) {
        hoveredArtifactId = null;
        ui.hideTooltip();
        canvas.classList.remove('pointer');
      }
    },
    { passive: false }
  );

  window.addEventListener('resize', renderer.resize);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (ui.isModalOpen()) {
        ui.closeModal();
        return;
      }
      if (ui.isGuideOpen()) {
        ui.closeGuide();
        return;
      }
    }
    // Allow left/right arrow keys to flip pages naturally while reading the Projects book!
    if (ui.isModalOpen()) {
      if (ui.getOpenSectionId?.() === 'projects') {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          ui.flipProjectPage(1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          ui.flipProjectPage(-1);
        }
      }
      return;
    }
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
      n: toggleNight,
      N: toggleNight,
      r: resetCamera,
      g: triggerRegrowth,
      m: toggleAudio,
      h: () => ui.toggleGuide(),
      H: () => ui.toggleGuide(),
      '?': () => ui.toggleGuide(),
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
    if (!e.repeat || e.key.startsWith('Arrow')) actions[e.key]();
  });

  document.addEventListener('visibilitychange', () => {
    lastFrameMs = 0;
    audio.sync();
  });

  // 7. Compute blended exterior-orbit -> inside-pavilion camera curve
  function sampleCubicBezier(p0, p1, p2, p3, t, out) {
    const it = 1 - t;
    const b0 = it * it * it;
    const b1 = 3 * it * it * t;
    const b2 = 3 * it * t * t;
    const b3 = t * t * t;
    return out.set(
      p0.x * b0 + p1.x * b1 + p2.x * b2 + p3.x * b3,
      p0.y * b0 + p1.y * b1 + p2.y * b2 + p3.y * b3,
      p0.z * b0 + p1.z * b1 + p2.z * b2 + p3.z * b3
    );
  }

  let preloaderDismissed = false;
  let curtainOpen = prefersReducedMotion;

  // 8. Main animation loop (supports instant Smart Pause when portfolio modal is open)
  function animate(nowMs) {
    if (scenePaused) {
      rafId = null;
      return;
    }

    const dt = lastFrameMs ? Math.min(0.11, (nowMs - lastFrameMs) * 0.001) : 0.016;
    lastFrameMs = nowMs;
    elapsed += dt;
    uniforms.time.value = elapsed;

    // Live FPS watchdog: downscale render targets slightly if device struggles below ~30 FPS
    if (!downscaled && quality.tier !== 'low' && elapsed > 3) {
      if (dt > 0.036) {
        slowFrameTime += dt;
        if (slowFrameTime > 2.6) {
          downscaled = true;
          renderer.setDynamicScale(0.76);
        }
      } else {
        slowFrameTime = Math.max(0, slowFrameTime - dt * 0.5);
      }
    }

    if (elapsed - lastActivityTime > 2.7 && !activePointers.size && scrollProgress < 0.65) {
      canvas.classList.add('rest');
    }

    // Smoothly interpolate exterior orbit view (holds opening crane pose until preloader curtain parts)
    const viewDelta = curtainOpen
      ? Math.abs(currentView.yaw - targetView.yaw) +
        Math.abs(currentView.tilt - targetView.tilt) +
        Math.abs(currentView.zoom - targetView.zoom) +
        Math.abs(currentView.focus - targetView.focus)
      : 0;

    if (curtainOpen) {
      if (viewDelta < 1e-4) {
        Object.assign(currentView, targetView);
      } else {
        for (const key in currentView) {
          const rate = slowEase ? (prefersReducedMotion ? 5 : 1.12) : key === 'focus' ? 2.8 : 11.2;
          currentView[key] = lerp(currentView[key], targetView[key], 1 - Math.exp(-dt * rate));
        }
      }
    }

    // Smoothly damp scroll progress along the lake -> pavilion stone table path (2x brisk glide when pinch auto-commits!)
    const prevScroll = scrollProgress;
    const scrollRate = prefersReducedMotion ? 10 : fastAutoGlide ? 8.6 : 4.2;
    scrollProgress = lerp(scrollProgress, targetScroll, 1 - Math.exp(-dt * scrollRate));
    if (Math.abs(scrollProgress - targetScroll) < 0.008) {
      if (Math.abs(scrollProgress - targetScroll) < 1e-4) scrollProgress = targetScroll;
      fastAutoGlide = false;
    }
    const scrollMoved = Math.abs(scrollProgress - prevScroll) > 1e-4;

    ui.updateScrollState(scrollProgress);

    // Compute exterior orbit camera pose
    const { yaw, tilt, zoom } = currentView;
    const dist = 39 * Math.max(1, Math.min(2.82, lerp(1.18, 1.5, smoothstep(0.5, 1.3, cam.aspect)) / cam.aspect)) * zoom;
    orbitLook.set(0, 2.12 + (1 - zoom) * 0.56, 0);
    orbitPos
      .set(dist * Math.sin(yaw) * Math.cos(tilt), dist * Math.sin(tilt), dist * Math.cos(yaw) * Math.cos(tilt))
      .add(orbitLook);

    // Adapt inside-pavilion camera framing for portrait mobile & tablet screens so all 4 table artifacts + Moon Lute stay visible
    const portraitFactor = clamp01((1.05 - cam.aspect) / 0.62);

    // Blend seamlessly into the stone table close-up curve as scrollProgress moves 0 -> 1
    const sCurve = smoothstep(0, 1, scrollProgress);
    if (sCurve > 1e-4) {
      const seatWithParallax = TABLE_SEAT_POS.clone().add(
        vec3(
          parallaxX * 0.055 * sCurve + 0.015 * portraitFactor,
          -parallaxY * 0.032 * sCurve + 0.16 * portraitFactor,
          0.16 * portraitFactor
        )
      );
      const tableLookAdjusted = TABLE_LOOK_POS.clone().add(vec3(0, -0.02 * portraitFactor, 0));
      sampleCubicBezier(orbitPos, WAYPOINT_MID, WAYPOINT_DOOR, seatWithParallax, sCurve, journeyPos);
      journeyLook.lerpVectors(orbitLook, tableLookAdjusted, smoothstep(0.05, 0.88, sCurve));
      cam.position.copy(journeyPos);
      lookTarget.copy(journeyLook);
    } else {
      cam.position.copy(orbitPos);
      lookTarget.copy(orbitLook);
    }

    // Smoothly widen FOV & tighten near plane when entering the pavilion (extra vertical FOV on portrait mobile/tablet)
    const insideFov = lerp(41, 54, portraitFactor);
    const targetFov = lerp(18, insideFov, smoothstep(0.25, 1, sCurve));
    const targetNear = lerp(0.35, 0.06, smoothstep(0.35, 0.9, sCurve));
    if (Math.abs(cam.fov - targetFov) > 0.01 || Math.abs(cam.near - targetNear) > 0.002) {
      cam.fov = targetFov;
      cam.near = targetNear;
      cam.updateProjectionMatrix();
    }

    cam.lookAt(lookTarget);

    // Fade out foreground bokeh early during zoom-in so inside-pavilion view stays crystal clear
    uniforms.bank.value = smoothstep(0.55, 1, zoom) * (1 - smoothstep(0.05, 0.42, scrollProgress));
    uniforms.season.value.lerpVectors(seasonFrom, seasonTo, smoothstep(0, 6.7, elapsed - seasonChangeTime));
    uniforms.weather.value.lerpVectors(weatherFrom, weatherTo, smoothstep(0, 3.6, elapsed - weatherChangeTime));

    // Smooth day <-> night transition (~2.6s) + occasional distant lightning during Night Storms (non-Winter)
    const nightCur = lerp(nightFrom, nightTo, smoothstep(0, 2.6, elapsed - nightChangeTime));
    if (nightCur > 0.45 && currentWeather === 2 && currentSeason !== 3) {
      if (elapsed >= nextLightningTime) {
        lightningFlash = 0.72 + Math.random() * 0.28;
        nextLightningTime = elapsed + rand(5.2, 11.8);
      }
    }
    lightningFlash *= Math.exp(-dt * 9.5);
    if (lightningFlash < 0.004) lightningFlash = 0;
    uniforms.night.value.set(nightCur, lightningFlash);

    const insidePavilion = scrollProgress > 0.78;
    updateRegrowth();
    interaction.update(dt);
    renderer.boat.update(elapsed, dt, renderer.fish, ripple);
    renderer.waterfowl.update(elapsed, dt, ripple);
    artifacts.update(elapsed, dt, hoveredArtifactId, insidePavilion);

    if (elapsed > nextAmbientRipple) {
      nextAmbientRipple = elapsed + rand(3.1, 7.29) * (currentSeason === 1 ? 0.5 : 1);
      const angle = rand(0, TAU);
      ripple(8.6 * Math.sin(angle), 5.14 * Math.cos(angle), 0.29);
    }

    renderer.draw(lookTarget, viewDelta > 5e-5 || scrollMoved, insidePavilion);

    if (!preloaderDismissed) {
      preloaderDismissed = true;
      document.body.dataset.ready = 'yes';
      updateBootProgress(100, 'Khai cảnh…');
      const minDwell = prefersReducedMotion ? 0 : 1250;
      const remain = Math.max(0, minDwell - (performance.now() - bootStartMs));
      setTimeout(() => {
        curtainOpen = true;
        ui.dismissPreloader();
        uniforms.windTime.value = elapsed;
        ripple(-3.2, 4.1, 0.42);
      }, remain);
    }

    rafId = requestAnimationFrame(animate);
  }

  rafId = requestAnimationFrame(animate);
}
