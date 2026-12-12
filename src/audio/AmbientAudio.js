/**
 * Procedural Web Audio ambient soundscape (zero external audio files):
 * - Filtered white-noise breeze modulated by a slow LFO
 * - Synthetic stereo impulse-response convolution reverb
 * - D-major pentatonic guzheng/harp plucks with harmonic overtones
 * - Occasional synthesized birdsong chirps (silent during Winter)
 */
export class AmbientAudio {
  enabled = false;
  season = 0;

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

    // Looping wind noise through a slowly modulated low-pass filter
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = ctx.createBuffer(1, ctx.sampleRate * 7, ctx.sampleRate);
    const noiseData = noiseSource.buffer.getChannelData(0);
    for (let i = 0; i < noiseData.length; i++) {
      noiseData[i] = Math.random() * 2 - 1;
    }
    noiseSource.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 590;
    filter.Q.value = 0.52;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.098;
    noiseSource.connect(filter).connect(windGain).connect(out);
    noiseSource.start();

    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.frequency.value = 0.093;
    lfoDepth.gain.value = 225;
    lfo.connect(lfoDepth).connect(filter.frequency);
    lfo.start();

    // Gentle periodic ambient notes & birdsong
    this.timer = setInterval(() => {
      if (!this.enabled || document.hidden) return;
      if (Math.random() < 0.64) {
        this.pluck(Math.floor(Math.random() * 5), 0.062);
        if (Math.random() < 0.67) {
          this.pluck(3 + Math.floor(Math.random() * 5), 0.043, 0.86);
        }
      } else if (this.season !== 3) {
        this.chirp();
      }
    }, 10800);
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
