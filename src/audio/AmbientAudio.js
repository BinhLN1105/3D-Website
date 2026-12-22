import { DAN_SCORES, noteToFreq } from './danScores.js';

/**
 * Procedural Web Audio ambient soundscape & sheet-music folk lute synthesizer:
 * - Filtered white-noise breeze modulated by a slow LFO (scales with storm wind)
 * - Procedural stereo rain patter layer (fades in smoothly during rain/storm)
 * - Synthetic stereo impulse-response convolution reverb
 * - Karplus-Strong physical string synthesis for Vietnamese Đàn Nguyệt & Đàn Bầu sheet scores
 * - Optional external audio file playback (`audioUrl`) per score entry
 * - Occasional synthesized birdsong chirps (silent during Winter or Rain)
 */
export class AmbientAudio {
  enabled = false;
  season = 0;
  nightLevel = 0;
  rainLevel = 0;
  windLevel = 0;
  zitherTimers = [];
  midiScheduler = null;
  lastPieceIndex = -1;
  currentPieceTitle = null;
  activeAudioEl = null;
  luteCache = new Map();

  init() {
    const ctx = (this.ctx = new AudioContext());
    const out = (this.out = ctx.createGain());
    out.gain.value = 0;
    out.connect(ctx.destination);

    // 3.7-second decaying stereo reverb impulse response
    const irBuffer = ctx.createBuffer(2, ctx.sampleRate * 3.7, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = irBuffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
      }
    }
    const reverb = (this.reverb = ctx.createConvolver());
    reverb.buffer = irBuffer;
    reverb.connect(out);

    // Dedicated bus for the pavilion Đàn Nguyệt / Đàn Bầu so stopping fades out cleanly in 120ms!
    const zitherBus = (this.zitherBus = ctx.createGain());
    zitherBus.gain.value = 1;
    zitherBus.connect(out);
    zitherBus.connect(reverb);

    // Shared 7-second looping white noise buffer
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 7, ctx.sampleRate);
    const noiseData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseData.length; i++) {
      noiseData[i] = Math.random() * 2 - 1;
    }

    // Wind layer: looping noise -> LFO-modulated low-pass filter
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;

    const windFilter = (this.windFilter = ctx.createBiquadFilter());
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 590;
    windFilter.Q.value = 0.52;

    const windGain = (this.windGain = ctx.createGain());
    windGain.gain.value = 0.098;
    windSource.connect(windFilter).connect(windGain).connect(out);
    windSource.start();

    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.frequency.value = 0.093;
    lfoDepth.gain.value = 225;
    lfo.connect(lfoDepth).connect(windFilter.frequency);
    lfo.start();

    // Rain layer: filtered crisp noise + gentle hiss (zero audio assets)
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = noiseBuffer;
    rainSource.loop = true;

    const rainBand = ctx.createBiquadFilter();
    rainBand.type = 'bandpass';
    rainBand.frequency.value = 2600;
    rainBand.Q.value = 0.48;

    const rainGain = (this.rainGain = ctx.createGain());
    rainGain.gain.value = 0;
    rainSource.connect(rainBand).connect(rainGain).connect(out);
    rainGain.connect(reverb);
    rainSource.start(0, 1.3);

    this.applyWeather();

    // Gentle periodic ambient notes & birdsong (pauses ambient plucks while solo Đàn Nguyệt is performing!)
    this.timer = setInterval(() => {
      if (!this.enabled || document.hidden || this.isZitherPlaying()) return;
      if (Math.random() < 0.64) {
        this.pluck(Math.floor(Math.random() * 5), 0.062);
        if (Math.random() < 0.67) {
          this.pluck(3 + Math.floor(Math.random() * 5), 0.043, 0.86);
        }
      } else if (this.season !== 3 && this.rainLevel < 0.25) {
        if (this.nightLevel > 0.5) {
          this.cricket();
        } else {
          this.chirp();
        }
      }
    }, 10800);
  }

  setNight(level) {
    this.nightLevel = level;
  }

  setWeather(rain, wind) {
    this.rainLevel = rain;
    this.windLevel = wind;
    this.applyWeather();
  }

  applyWeather() {
    if (!this.ctx || !this.windGain || !this.rainGain) return;
    const now = this.ctx.currentTime;
    const liquidRain = this.season === 3 ? 0 : this.rainLevel;
    // Softly duck wind & rain bed (~55%) while the pavilion Đàn Nguyệt is playing so strings stay crystal clear
    const duck = this.isZitherPlaying() ? 0.55 : 1.0;
    this.windGain.gain.setTargetAtTime((0.098 + this.windLevel * 0.21) * duck, now, 0.45);
    this.windFilter.frequency.setTargetAtTime(590 + this.windLevel * 520, now, 0.45);
    this.rainGain.gain.setTargetAtTime(liquidRain * 0.145 * duck, now, 0.45);
  }

  tone(freqStart, peakGain, duration, delay = 0, freqEnd = freqStart) {
    const ctx = this.ctx;
    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, startTime + duration * 0.76);

    gain.gain.setValueAtTime(1e-5, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.024);
    gain.gain.exponentialRampToValueAtTime(1e-5, startTime + duration);

    osc.connect(gain);
    gain.connect(this.out);
    gain.connect(this.reverb);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  chirp() {
    const base = 1800 + Math.random() * 900;
    this.tone(base, 0.021, 0.32, 0, base * 1.42);
    this.tone(base * 1.41, 0.017, 0.38, 0.23, base * 0.79);
    this.tone(base, 0.016, 0.24, 0.5, base * 1.26);
  }

  /** Gentle nocturnal cricket trill (replaces daytime birdsong cleanly in Night Mode). */
  cricket() {
    const base = 3950 + Math.random() * 520;
    const pulses = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pulses; i++) {
      this.tone(base, 0.0075, 0.055, i * 0.072, base * 1.015);
    }
  }

  /** Play a resonant D-major pentatonic note (D3, E3, F#3, A3, B3 across octaves). */
  pluck(noteIndex = 2, volume = 0.11, delay = 0) {
    if (!this.enabled) return;
    const pentatonic = [146.83, 164.81, 185, 220, 246.94];
    const freq = pentatonic[noteIndex % 5] * 2 ** Math.floor(noteIndex / 5);
    this.tone(freq, volume, 5, delay);
    this.tone(freq * 2, volume * 0.41, 3.5, delay);
    this.tone(freq * 3.005, volume * 0.12, 1.3, delay);
    this.tone(freq * 4.01, volume * 0.064, 0.85, delay);
  }

  /**
   * Cached Karplus-Strong physical string AudioBuffer generator (keyed by rounded pitch).
   * Reusing buffers per pitch keeps dense/fast MIDI pieces at near-zero CPU & locked 60 FPS!
   */
  getLuteStringBuffer(freq) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const period = Math.max(8, Math.round(sr / freq));
    const cached = this.luteCache.get(period);
    if (cached) return cached;

    const duration = 2.35;
    const totalSamples = Math.floor(sr * duration);
    const buf = ctx.createBuffer(1, totalSamples, sr);
    const out = buf.getChannelData(0);
    const ring = new Float32Array(period);

    let lp = 0;
    for (let i = 0; i < period; i++) {
      const white = Math.random() * 2 - 1;
      lp = lp * 0.58 + white * 0.42;
      const body = Math.sin((i / period) * Math.PI * 2) * 0.36;
      ring[i] = lp * 0.72 + body;
    }

    const damping = 0.9952;
    let idx = 0;
    for (let i = 0; i < totalSamples; i++) {
      const next = (idx + 1) % period;
      const sample = 0.5 * (ring[idx] + ring[next]) * damping;
      ring[idx] = sample;
      out[i] = sample;
      idx = next;
    }

    if (this.luteCache.size > 96) this.luteCache.clear();
    this.luteCache.set(period, buf);
    return buf;
  }

  /**
   * Physical-modeling Karplus-Strong plucked wooden lute (Đàn Nguyệt / Đàn Kìm):
   * supports exact `when` AudioContext scheduling for jitter-free polyphonic MIDI playback.
   */
  playDanNguyetNote(freq, velocity = 0.85, bendSemitones = 0, when = null, maxDur = 2.35) {
    if (!this.enabled || !this.ctx || !freq) return;
    const ctx = this.ctx;
    const start = when ?? ctx.currentTime;
    const duration = Math.min(2.35, Math.max(0.28, maxDur));

    const src = ctx.createBufferSource();
    src.buffer = this.getLuteStringBuffer(freq);

    // Optional authentic Vietnamese left-hand string bend (nhấn phím cao trên cần Đàn Nguyệt)
    if (bendSemitones !== 0) {
      const ratio = 2 ** (bendSemitones / 12);
      src.playbackRate.setValueAtTime(1.0, start);
      src.playbackRate.setValueAtTime(1.0, start + 0.05);
      src.playbackRate.exponentialRampToValueAtTime(ratio, start + 0.22);
      src.playbackRate.exponentialRampToValueAtTime(1.0, start + 0.54);
    }

    // Round wooden soundbox resonance + gentle presence lift so the solo lute stands clearly above bay wind
    const bodyRes = ctx.createBiquadFilter();
    bodyRes.type = 'peaking';
    bodyRes.frequency.value = 340;
    bodyRes.Q.value = 1.3;
    bodyRes.gain.value = 4.6;

    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 1750;
    presence.Q.value = 1.1;
    presence.gain.value = 3.2;

    const warmth = ctx.createBiquadFilter();
    warmth.type = 'lowpass';
    warmth.frequency.setValueAtTime(Math.min(5400, freq * 9.5), start);
    warmth.frequency.exponentialRampToValueAtTime(Math.max(840, freq * 2.6), start + Math.min(1.2, duration));

    const gain = ctx.createGain();
    const peak = 0.34 * Math.min(1.0, Math.max(0.15, velocity));
    gain.gain.setValueAtTime(1e-4, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(1e-4, start + duration);

    src.connect(bodyRes).connect(presence).connect(warmth).connect(gain);
    gain.connect(this.zitherBus || this.out);
    src.start(start);
    src.stop(start + duration + 0.02);
  }

  /**
   * Pure harmonic monochord voice (Đàn Bầu) with expressive Vietnamese pitch-bend vibrato
   * and exact AudioContext `when` scheduling.
   */
  playDanBauNote(freq, velocity = 0.85, bendSemitones = 0.8, when = null, maxDur = 2.9) {
    if (!this.enabled || !this.ctx || !freq) return;
    const ctx = this.ctx;
    const now = when ?? ctx.currentTime;
    const duration = Math.min(2.9, Math.max(0.5, maxDur));

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'triangle';

    // Gentle upward approach & lyrical vibrato characteristic of Đàn Bầu's flexible bamboo rod
    const startRatio = bendSemitones > 0 ? 2 ** (-bendSemitones * 0.45 / 12) : 1;
    osc1.frequency.setValueAtTime(freq * startRatio, now);
    osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.18);
    osc2.frequency.setValueAtTime(freq * 2 * startRatio, now);
    osc2.frequency.exponentialRampToValueAtTime(freq * 2, now + 0.18);

    // Subtle hand vibrato on the rod
    const vib = ctx.createOscillator();
    const vibDepth = ctx.createGain();
    vib.frequency.value = 5.2;
    vibDepth.gain.setValueAtTime(0, now);
    vibDepth.gain.linearRampToValueAtTime(freq * 0.011 * Math.max(0.4, Math.abs(bendSemitones)), now + 0.42);
    vib.connect(vibDepth);
    vibDepth.connect(osc1.frequency);

    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    const peak = 0.22 * velocity;
    g1.gain.setValueAtTime(1e-5, now);
    g1.gain.linearRampToValueAtTime(peak, now + 0.032);
    g1.gain.exponentialRampToValueAtTime(peak * 0.35, now + Math.min(0.9, duration * 0.45));
    g1.gain.exponentialRampToValueAtTime(1e-5, now + duration);

    g2.gain.setValueAtTime(1e-5, now);
    g2.gain.linearRampToValueAtTime(peak * 0.18, now + 0.02);
    g2.gain.exponentialRampToValueAtTime(1e-5, now + 0.65);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(this.zitherBus || this.out);
    g2.connect(this.zitherBus || this.reverb);

    osc1.start(now);
    osc2.start(now);
    vib.start(now);
    osc1.stop(now + duration + 0.02);
    osc2.stop(now + 0.7);
    vib.stop(now + duration + 0.02);
  }

  /** Soft procedural paper rustle when flipping a page in the stitched portfolio book. */
  playPageFlip() {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.18);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      d[i] = (Math.random() * 2 - 1) * env * 0.32;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1250, now);
    bp.frequency.exponentialRampToValueAtTime(2500, now + 0.16);
    bp.Q.value = 0.85;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(1e-4, now + 0.18);
    src.connect(bp).connect(g).connect(this.out);
    src.start(now);
  }

  stopZitherPiece() {
    for (const id of this.zitherTimers) clearTimeout(id);
    this.zitherTimers = [];
    if (this.midiScheduler !== null) {
      clearInterval(this.midiScheduler);
      this.midiScheduler = null;
    }
    if (this.ctx && this.zitherBus) {
      const now = this.ctx.currentTime;
      this.zitherBus.gain.cancelScheduledValues(now);
      this.zitherBus.gain.setTargetAtTime(0, now, 0.045);
    }
    if (this.activeAudioEl) {
      this.activeAudioEl.pause();
      this.activeAudioEl.currentTime = 0;
      this.activeAudioEl = null;
    }
    this.currentPieceTitle = null;
    this.applyWeather(); // Restore full ambient bay wind volume smoothly
  }

  restoreZitherBus() {
    if (this.ctx && this.zitherBus) {
      const now = this.ctx.currentTime;
      this.zitherBus.gain.cancelScheduledValues(now);
      this.zitherBus.gain.setValueAtTime(1, now);
    }
  }

  isZitherPlaying() {
    return this.currentPieceTitle !== null;
  }

  /**
   * Play a solo folk sheet-music score with:
   *  - Expressive Intro arpeggio (dạo dây định âm)
   *  - Main melody with grace notes (nốt láy) & fret bends (nhấn dây)
   *  - Gentle Ritardando Outro (chậm dần lắng kết)
   *  - Soft ambient wind ducking while performing
   */
  playScore(score, onNote, onFinish) {
    if (!score) return null;
    if (!this.enabled) this.toggle();
    this.stopZitherPiece();
    this.restoreZitherBus();
    this.currentPieceTitle = score.title;
    this.applyWeather(); // Gently duck ambient wind bed while lute plays

    if (score.audioUrl) {
      const audioEl = new Audio(score.audioUrl);
      audioEl.volume = 0.72;
      audioEl.loop = false;
      this.activeAudioEl = audioEl;
      audioEl.play().catch(() => {});
      onNote?.(0);
      audioEl.addEventListener('ended', () => {
        this.currentPieceTitle = null;
        this.activeAudioEl = null;
        this.applyWeather();
        onFinish?.();
      });
      return score.title;
    }

    // Build complete musical arc: Intro (slow expressive strum) -> Main Body -> Outro (gentle ritardando)
    const secPerBeat = 60 / (score.bpm || 78);
    const graceDur = 0.125 * secPerBeat;
    const events = [];
    let cursorSec = 0;

    const pushSection = (list, tempoScale = 1, ritardando = false) => {
      const len = list.length;
      for (let k = 0; k < len; k++) {
        const [noteName, beats = 1, velocity = 0.8, bend = 0, graceName = null] = list[k];
        // Subtle natural slowing down (up to +30% beat length) across the closing outro notes
        const slowFactor = ritardando ? 1 + 0.3 * (k / Math.max(1, len - 1)) : 1;
        const totalSec = beats * secPerBeat * tempoScale * slowFactor;
        const freq = noteToFreq(noteName);

        if (freq) {
          const graceFreq = graceName ? noteToFreq(graceName) : null;
          if (graceFreq && totalSec > graceDur * 1.6) {
            events.push({
              timeSec: cursorSec,
              freq: graceFreq,
              velocity: Math.max(0.4, velocity - 0.16),
              bend: 0,
              dur: graceDur + 0.25,
              isGrace: true,
              name: graceName,
            });
            events.push({
              timeSec: cursorSec + graceDur,
              freq,
              velocity,
              bend,
              dur: Math.max(0.5, totalSec - graceDur + 0.75),
              isGrace: false,
              name: noteName,
            });
          } else {
            events.push({
              timeSec: cursorSec,
              freq,
              velocity,
              bend,
              dur: Math.max(0.5, totalSec + 0.8),
              isGrace: false,
              name: noteName,
            });
          }
        }
        cursorSec += totalSec;
      }
    };

    if (score.intro?.length) {
      pushSection(score.intro, 1.12, false);
      cursorSec += 0.35; // Brief breath between intro strum and main theme
    }
    pushSection(score.notes || [], 1.0, false);
    if (score.outro?.length) {
      pushSection(score.outro, 1.15, true);
    }

    const totalPieceSec = Math.max(1, cursorSec);
    const ctx = this.ctx;
    const startCtx = ctx.currentTime + 0.08;
    let idx = 0;

    const pump = () => {
      if (!this.enabled || document.hidden) return;
      const horizon = ctx.currentTime + 0.24;

      while (idx < events.length) {
        const ev = events[idx];
        const when = startCtx + ev.timeSec;
        if (when > horizon) break;

        idx++;
        if (score.instrument === 'dan-bau') {
          this.playDanBauNote(ev.freq, ev.velocity, ev.bend, when, ev.dur);
        } else {
          this.playDanNguyetNote(ev.freq, ev.velocity, ev.bend, when, ev.dur);
        }

        if (!ev.isGrace) {
          const delayMs = Math.max(0, (when - ctx.currentTime) * 1000);
          const tid = setTimeout(() => onNote?.(ev.name), delayMs);
          this.zitherTimers.push(tid);
        }
      }

      if (idx >= events.length && ctx.currentTime > startCtx + totalPieceSec + 1.9) {
        this.stopZitherPiece();
        onFinish?.();
      }
    };

    pump();
    this.midiScheduler = setInterval(pump, 55);
    return score.title;
  }

  /**
   * Play the pavilion folk recital sequentially through `DAN_SCORES`:
   * Starts with "Lưu Thủy Sơn Thủy", plays its complete Intro -> Body -> Outro,
   * pauses 3s in the bay breeze, then naturally advances to the next folk piece (stops cleanly after finishing all 4).
   */
  playRandomZitherPiece(onNote, onFinish, onPieceChange) {
    const startIdx = this.lastPieceIndex === -1 ? 0 : (this.lastPieceIndex + 1) % DAN_SCORES.length;
    let playedInSession = 0;

    const launch = (index) => {
      this.lastPieceIndex = index;
      playedInSession++;
      const score = DAN_SCORES[index];
      onPieceChange?.(score.title);

      this.playScore(score, onNote, () => {
        if (!this.enabled || playedInSession >= DAN_SCORES.length) {
          onFinish?.();
          return;
        }
        // Rest 2.8 seconds to hear the bay breeze before starting the next piece's intro
        const gapTid = setTimeout(() => {
          if (!this.enabled) return;
          launch((index + 1) % DAN_SCORES.length);
        }, 2800);
        this.zitherTimers.push(gapTid);
      });
    };

    launch(startIdx);
    return DAN_SCORES[startIdx].title;
  }

  toggle() {
    if (!this.ctx) this.init();
    this.enabled = !this.enabled;
    this.sync();
  }

  sync() {
    if (!this.ctx) return;
    const active = this.enabled && !document.hidden;
    const ctx = this.ctx;
    clearTimeout(this.stop);
    if (active) ctx.resume();
    this.out.gain.setTargetAtTime(active ? 0.42 : 0, ctx.currentTime, 0.16);
    if (!active) {
      this.stop = setTimeout(() => ctx.suspend(), 770);
    }
  }
}
