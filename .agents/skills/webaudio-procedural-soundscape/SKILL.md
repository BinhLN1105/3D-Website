---
name: webaudio-procedural-soundscape
description: >-
  Synthesizes calming, zero-asset generative ambient soundscapes using the
  native Web Audio API: LFO-modulated wind noise, synthetic stereo convolution
  reverb, harmonic pentatonic plucked-string notes, birdsong chirps, and
  autoplay/tab-visibility lifecycle management. Use when adding procedural
  sound effects or ambient audio to interactive web apps without audio files.
---

# Web Audio Procedural Soundscape (Zero-Asset Audio)

Use this skill to add rich, serene, responsive ambient soundscapes and musical interaction feedback using only the browser's native `AudioContext`—no `.mp3`/`.wav` downloads required.

## Audio Graph Architecture

1. **Master Output & Synthetic Stereo Reverb**
   - Create a master `GainNode` initialized at `0` connected to `ctx.destination`.
   - Build a `ConvolverNode` fed by a 3.7-second stereo noise impulse response shaped with cubic decay `(Math.random() * 2 - 1) * (1 - i / length) ** 3`. Route musical tones to both dry master and wet reverb for lush open-air acoustics.

2. **Breathing Ambient Wind**
   - Generate a 7-second mono white-noise `AudioBuffer` on a looping `AudioBufferSourceNode`.
   - Pass through a low-pass `BiquadFilterNode` (`frequency = 590 Hz`, `Q = 0.52`) into a subtle gain (`~0.098`).
   - Modulate `filter.frequency` with a very slow sine LFO (`0.093 Hz`, depth `225 Hz`) so the breeze ebbs and flows organically without audible loops.

3. **Pentatonic Plucked-String Synthesis (`pluck`)**
   - Map note indices to a D-major pentatonic scale `[146.83, 164.81, 185, 220, 246.94]` across octaves (`* 2 ** Math.floor(idx / 5)`).
   - Layer 4 slightly inharmonic partials per note with crisp attack (`24 ms` linear ramp) and staggered exponential decay:
     - `1.000× f` (gain `1.00`, `5.0 s`)
     - `2.000× f` (gain `0.41`, `3.5 s`)
     - `3.005× f` (gain `0.12`, `1.3 s`)
     - `4.010× f` (gain `0.064`, `0.85 s`)
   - Tie different pitch subsets to interactive events (low notes for rocks, mid notes for flowers, high shimmering notes for water ripples, arpeggio pairs for camera focus).

4. **Synthesized Birdsong (`chirp`) & Ambient Scheduler**
   - Chain 3 short frequency-swept sine tones (`1800–2700 Hz`, rising then falling `×1.42`, `×0.79`, `×1.26` over `0.24–0.38 s`) routed through the reverb.
   - Run a gentle `setInterval` (~10.8 s) that triggers occasional pentatonic notes or bird chirps—automatically silencing birds during winter (`season === 3`) or when `document.hidden` is true.

5. **Browser Autoplay & Visibility Lifecycle**
   - Lazily instantiate `new AudioContext()` only on the first user tap/click or mute-toggle keypress.
   - Handle `visibilitychange` cleanly via `sync()`: fade gain with `setTargetAtTime(active ? 0.42 : 0, now, 0.16)` and call `ctx.suspend()` after `770 ms` when muted or backgrounded to save battery and prevent clicks/pops.

## Validation

- Confirm clicking anywhere unlocks audio smoothly without browser autoplay errors or audio pops.
- Confirm pressing mute (`m`) or switching browser tabs fades audio out smoothly and suspends the `AudioContext`.
