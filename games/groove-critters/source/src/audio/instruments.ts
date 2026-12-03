import type { Engine } from './engine';

/**
 * Synthesized instruments (no samples). Every function schedules nodes at an
 * absolute audio time `t`. Design rules, checked by tests/audio.spec:
 *  - audible attack (to -6 dB of the note's peak) under 12 ms, so nothing
 *    "sounds late" because of a slow fade-in;
 *  - notes end at their gate (`dur`) plus a short release, so tails do not
 *    run into the next chord;
 *  - roughly normalised levels; the mix lives in the bus trims (engine.ts).
 */

export const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

function osc(e: Engine, type: OscillatorType, freq: number, t: number, stop: number): OscillatorNode {
  const o = e.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.start(t);
  o.stop(stop);
  return o;
}

function gain(e: Engine, value = 1): GainNode {
  const g = e.ctx.createGain();
  g.gain.value = value;
  return g;
}

/** Percussive envelope: fast linear attack, exponential decay. */
function perc(e: Engine, dest: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = e.ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(Math.max(1e-4, peak * 1e-3), t + attack + decay);
  g.gain.setValueAtTime(0, t + attack + decay + 0.001);
  g.connect(dest);
  return g;
}

/**
 * Gated envelope: attack, exponential decay towards `sustain`, then a short
 * release when the gate closes at t + dur.
 */
function adsr(
  e: Engine, dest: AudioNode, t: number, peak: number,
  a: number, d: number, sustain: number, dur: number, r: number,
): GainNode {
  const g = e.ctx.createGain();
  const p = g.gain;
  const end = t + Math.max(dur, a + 0.005);
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + a);
  p.setTargetAtTime(peak * sustain, t + a, d / 3);
  p.setTargetAtTime(0, end, r / 4);
  p.setValueAtTime(0, end + r * 1.5);
  g.connect(dest);
  return g;
}

function filter(e: Engine, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = e.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function shaper(e: Engine, drive: number): WaveShaperNode {
  const s = e.ctx.createWaveShaper();
  s.curve = e.shaper(drive);
  s.oversample = '2x';
  return s;
}

// ───────────────────────────── Drums ─────────────────────────────

export type DrumSound =
  | 'kick' | 'kickRound' | 'kickTight'
  | 'snare' | 'snareSoft' | 'clap' | 'rim'
  | 'hat' | 'ohat' | 'shaker' | 'guiro'
  | 'clave' | 'cowbell' | 'conga' | 'congaHi' | 'crash';

export const DRUM_SOUNDS: DrumSound[] = [
  'kick', 'kickRound', 'kickTight', 'snare', 'snareSoft', 'clap', 'rim', 'hat', 'ohat',
  'shaker', 'guiro', 'clave', 'cowbell', 'conga', 'congaHi', 'crash',
];

export function drum(e: Engine, dest: AudioNode, sound: DrumSound, t: number, vel: number): void {
  switch (sound) {
    // Short, defined low hit: fast pitch drop, ~200 ms body, small click.
    case 'kick': return kick(e, dest, t, vel, 150, 48, 0.055, 0.22, 0.25);
    case 'kickRound': return kick(e, dest, t, vel * 0.9, 120, 50, 0.07, 0.2, 0.1);
    case 'kickTight': return kick(e, dest, t, vel, 165, 52, 0.045, 0.17, 0.35);
    case 'snare': return snare(e, dest, t, vel, 1.0);
    case 'snareSoft': return snare(e, dest, t, vel * 0.85, 0.55);
    case 'clap': return clap(e, dest, t, vel);
    case 'rim': return rim(e, dest, t, vel);
    case 'hat': return hat(e, dest, t, vel, 0.035);
    case 'ohat': return hat(e, dest, t, vel * 0.8, 0.2);
    case 'shaker': return shaker(e, dest, t, vel);
    case 'guiro': return guiro(e, dest, t, vel);
    case 'clave': return clave(e, dest, t, vel);
    case 'cowbell': return cowbell(e, dest, t, vel);
    case 'conga': return conga(e, dest, t, vel, 196);
    case 'congaHi': return conga(e, dest, t, vel, 262);
    case 'crash': return crash(e, dest, t, vel);
  }
}

function kick(e: Engine, dest: AudioNode, t: number, vel: number, f0: number, f1: number, sweep: number, decay: number, click: number): void {
  const o = osc(e, 'sine', f0, t, t + decay + 0.05);
  o.frequency.exponentialRampToValueAtTime(f1, t + sweep);
  // Mild saturation adds harmonics so the kick reads on small speakers.
  o.connect(shaper(e, 1.6)).connect(perc(e, dest, t, vel * 0.95, 0.0015, decay));
  if (click > 0) {
    e.noiseSource(t, 0.012, 0.1)
      .connect(filter(e, 'bandpass', 3200, 0.9))
      .connect(perc(e, dest, t, vel * click, 0.0008, 0.008));
  }
}

function snare(e: Engine, dest: AudioNode, t: number, vel: number, noiseAmt: number): void {
  // Body: two detuned tones with a small pitch drop.
  const body = perc(e, dest, t, vel * 0.55, 0.0015, 0.11);
  for (const [f, a] of [[190, 1], [330, 0.45]] as const) {
    const o = osc(e, 'triangle', f * 1.25, t, t + 0.16);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    o.connect(gain(e, a)).connect(body);
  }
  // Snares: band-limited noise, darker than a bright hiss.
  e.noiseSource(t, 0.22, 0.37)
    .connect(filter(e, 'highpass', 1400, 0.6))
    .connect(filter(e, 'lowpass', 7500, 0.5))
    .connect(perc(e, dest, t, vel * 0.5 * noiseAmt, 0.001, 0.15));
}

function clap(e: Engine, dest: AudioNode, t: number, vel: number): void {
  const g = e.ctx.createGain();
  const p = vel * 0.75;
  g.gain.setValueAtTime(0, t);
  for (let i = 0; i < 3; i++) {
    const s = t + i * 0.009;
    g.gain.setValueAtTime(p, s);
    g.gain.exponentialRampToValueAtTime(p * 0.25, s + 0.008);
  }
  g.gain.setValueAtTime(p * 0.8, t + 0.027);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.2);
  g.gain.setValueAtTime(0, t + 0.21);
  e.noiseSource(t, 0.22, 0.61)
    .connect(filter(e, 'bandpass', 1300, 1.1))
    .connect(g)
    .connect(dest);
}

function rim(e: Engine, dest: AudioNode, t: number, vel: number): void {
  osc(e, 'triangle', 820, t, t + 0.05).connect(perc(e, dest, t, vel * 0.4, 0.001, 0.03));
  e.noiseSource(t, 0.03, 0.83)
    .connect(filter(e, 'bandpass', 2200, 1.5))
    .connect(perc(e, dest, t, vel * 0.25, 0.001, 0.02));
}

function hat(e: Engine, dest: AudioNode, t: number, vel: number, decay: number): void {
  // Highpassed noise with the top octave rolled off: less piercing.
  e.noiseSource(t, decay + 0.03, (t * 7.31) % 1)
    .connect(filter(e, 'highpass', 6500, 0.6))
    .connect(filter(e, 'lowpass', 11000, 0.5))
    .connect(perc(e, dest, t, vel * 0.32, 0.001, decay));
}

function shaker(e: Engine, dest: AudioNode, t: number, vel: number): void {
  e.noiseSource(t, 0.09, (t * 3.7) % 1)
    .connect(filter(e, 'bandpass', 6000, 0.8))
    .connect(perc(e, dest, t, vel * 0.28, 0.004, 0.06));
}

function guiro(e: Engine, dest: AudioNode, t: number, vel: number): void {
  const am = gain(e, 0.55);
  const lfo = osc(e, 'square', 34, t, t + 0.14);
  lfo.connect(gain(e, 0.45)).connect(am.gain);
  e.noiseSource(t, 0.14, 0.27)
    .connect(filter(e, 'bandpass', 3400, 1.6))
    .connect(am)
    .connect(perc(e, dest, t, vel * 0.5, 0.002, 0.11));
}

function clave(e: Engine, dest: AudioNode, t: number, vel: number): void {
  osc(e, 'sine', 1900, t, t + 0.07).connect(perc(e, dest, t, vel * 0.42, 0.001, 0.05));
  osc(e, 'triangle', 3800, t, t + 0.03).connect(perc(e, dest, t, vel * 0.05, 0.001, 0.015));
}

function cowbell(e: Engine, dest: AudioNode, t: number, vel: number): void {
  const bp = filter(e, 'bandpass', 1500, 1.2);
  bp.connect(perc(e, dest, t, vel * 0.28, 0.001, 0.13));
  osc(e, 'square', 560, t, t + 0.18).connect(bp);
  osc(e, 'square', 845, t, t + 0.18).connect(bp);
}

function conga(e: Engine, dest: AudioNode, t: number, vel: number, f: number): void {
  const o = osc(e, 'sine', f * 1.35, t, t + 0.25);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.025);
  o.connect(perc(e, dest, t, vel * 0.7, 0.0015, 0.18));
  osc(e, 'triangle', f * 2.02, t, t + 0.06).connect(perc(e, dest, t, vel * 0.08, 0.001, 0.04));
}

function crash(e: Engine, dest: AudioNode, t: number, vel: number): void {
  e.noiseSource(t, 1.3, 0.05)
    .connect(filter(e, 'highpass', 4000, 0.6))
    .connect(filter(e, 'lowpass', 10000, 0.5))
    .connect(perc(e, dest, t, vel * 0.3, 0.002, 1.2));
}

// ───────────────────────────── Bass ─────────────────────────────

export type BassSound = 'sub' | 'pluck' | 'round' | 'saw' | 'warm';
export const BASS_SOUNDS: BassSound[] = ['sub', 'pluck', 'round', 'saw', 'warm'];

export function bass(e: Engine, dest: AudioNode, sound: BassSound, t: number, midi: number, dur: number, vel: number): void {
  const f = mtof(midi);
  const r = 0.05;
  const end = t + dur + r * 2 + 0.02;
  switch (sound) {
    case 'sub': {
      // 808-style: sine with a short pitch settle, soft-clipped for harmonics,
      // decaying inside the note so it never drones.
      const o = osc(e, 'sine', f * 1.12, t, end);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
      const lp = filter(e, 'lowpass', 900, 0.5);
      o.connect(shaper(e, 2.2)).connect(lp).connect(adsr(e, dest, t, vel * 0.8, 0.003, 0.5, 0.55, dur, r));
      break;
    }
    case 'pluck': {
      const lp = filter(e, 'lowpass', 1600, 1.2);
      lp.frequency.setValueAtTime(1600, t);
      lp.frequency.exponentialRampToValueAtTime(320, t + 0.14);
      lp.connect(adsr(e, dest, t, vel * 0.75, 0.003, 0.25, 0.35, dur, r));
      osc(e, 'square', f, t, end).connect(gain(e, 0.6)).connect(lp);
      osc(e, 'sine', f, t, end).connect(lp);
      break;
    }
    case 'round': {
      const lp = filter(e, 'lowpass', 650, 0.6);
      lp.connect(adsr(e, dest, t, vel * 1.2, 0.004, 0.35, 0.4, dur, r));
      osc(e, 'triangle', f, t, end).connect(lp);
      osc(e, 'sine', f * 2, t, t + 0.08).connect(perc(e, dest, t, vel * 0.12, 0.002, 0.05));
      break;
    }
    case 'saw': {
      const lp = filter(e, 'lowpass', 1300, 2);
      lp.frequency.setValueAtTime(1300, t);
      lp.frequency.exponentialRampToValueAtTime(280, t + 0.16);
      lp.connect(adsr(e, dest, t, vel * 0.65, 0.003, 0.3, 0.6, dur, r));
      osc(e, 'sawtooth', f, t, end).connect(lp);
      osc(e, 'sine', f, t, end).connect(gain(e, 0.8)).connect(lp);
      break;
    }
    case 'warm': {
      const lp = filter(e, 'lowpass', 450, 0.5);
      lp.connect(adsr(e, dest, t, vel * 0.72, 0.006, 0.6, 0.6, dur, r));
      osc(e, 'sine', f, t, end).connect(lp);
      osc(e, 'triangle', f, t, end).connect(gain(e, 0.4)).connect(lp);
      break;
    }
  }
}

// ───────────────────────────── Chords ─────────────────────────────

export type ChordSound = 'pluck' | 'keys' | 'stab' | 'pad' | 'squeeze' | 'piano';
export const CHORD_SOUNDS: ChordSound[] = ['pluck', 'keys', 'stab', 'pad', 'squeeze', 'piano'];

/** `dur` is the gate: notes are released at t + dur. */
export function chord(e: Engine, dest: AudioNode, sound: ChordSound, t: number, notes: number[], dur: number, vel: number): void {
  const v = (vel / notes.length) * 0.9;
  const r = 0.06;
  const end = t + dur + r * 2 + 0.02;
  for (const m of notes) {
    const f = mtof(m);
    switch (sound) {
      case 'pluck': {
        const lp = filter(e, 'lowpass', 3200, 0.8);
        lp.frequency.setValueAtTime(3200, t);
        lp.frequency.exponentialRampToValueAtTime(900, t + 0.22);
        lp.connect(adsr(e, dest, t, v, 0.002, 0.35, 0.25, dur, r));
        osc(e, 'sawtooth', f, t, end).connect(gain(e, 0.5)).connect(lp);
        osc(e, 'triangle', f, t, end).connect(lp);
        break;
      }
      case 'keys': {
        // Two-operator FM electric piano: bright attack that mellows.
        const car = osc(e, 'sine', f, t, end);
        const mod = osc(e, 'sine', f, t, end);
        const idx = e.ctx.createGain();
        idx.gain.setValueAtTime(f * 0.9, t);
        idx.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.5);
        mod.connect(idx).connect(car.frequency);
        car.connect(adsr(e, dest, t, v * 1.1, 0.003, 0.9, 0.4, dur, r));
        break;
      }
      case 'stab': {
        const lp = filter(e, 'lowpass', 2600, 0.8);
        lp.frequency.setValueAtTime(2600, t);
        lp.frequency.exponentialRampToValueAtTime(1100, t + 0.15);
        lp.connect(adsr(e, dest, t, v, 0.002, 0.2, 0.3, dur, r));
        for (const [mul, a] of [[1, 1], [2, 0.45], [3, 0.2]] as const) {
          osc(e, 'sine', f * mul, t, end).connect(gain(e, a)).connect(lp);
        }
        osc(e, 'sawtooth', f, t, end).connect(gain(e, 0.25)).connect(lp);
        break;
      }
      case 'pad': {
        // Fast attack (no slow fade-in) with a gentle filter bloom instead.
        const lp = filter(e, 'lowpass', 900, 0.6);
        lp.frequency.setValueAtTime(900, t);
        lp.frequency.linearRampToValueAtTime(1800, t + 0.4);
        lp.connect(adsr(e, dest, t, v * 0.8, 0.008, 1.2, 0.8, dur, r * 1.5));
        for (const d of [-7, 7]) {
          const o = osc(e, 'sawtooth', f, t, end);
          o.detune.value = d;
          o.connect(gain(e, 0.5)).connect(lp);
        }
        break;
      }
      case 'squeeze': {
        const lp = filter(e, 'lowpass', 2200, 0.7);
        lp.connect(adsr(e, dest, t, v * 1.05, 0.006, 0.3, 0.75, dur, r));
        osc(e, 'square', f, t, end).connect(gain(e, 0.5)).connect(lp);
        const o2 = osc(e, 'sawtooth', f, t, end);
        o2.detune.value = 9;
        o2.connect(gain(e, 0.5)).connect(lp);
        break;
      }
      case 'piano': {
        const lp = filter(e, 'lowpass', 3500, 0.5);
        lp.frequency.setValueAtTime(3500, t);
        lp.frequency.exponentialRampToValueAtTime(1200, t + 0.3);
        lp.connect(adsr(e, dest, t, v * 1.1, 0.002, 0.5, 0.3, dur, r));
        osc(e, 'triangle', f, t, end).connect(lp);
        osc(e, 'sine', f * 2, t, end).connect(gain(e, 0.3)).connect(lp);
        break;
      }
    }
  }
}

// ───────────────────────────── Melody ─────────────────────────────

export type LeadSound = 'pluck' | 'bell' | 'square' | 'squeeze' | 'brass';
export const LEAD_SOUNDS: LeadSound[] = ['pluck', 'bell', 'square', 'squeeze', 'brass'];

export function lead(e: Engine, dest: AudioNode, sound: LeadSound, t: number, midi: number, dur: number, vel: number): void {
  const f = mtof(midi);
  const r = 0.07;
  const end = t + dur + r * 2 + 0.02;
  switch (sound) {
    case 'pluck': {
      const lp = filter(e, 'lowpass', 3800, 0.9);
      lp.frequency.setValueAtTime(3800, t);
      lp.frequency.exponentialRampToValueAtTime(1300, t + 0.2);
      lp.connect(adsr(e, dest, t, vel * 0.7, 0.002, 0.3, 0.35, dur, r));
      osc(e, 'triangle', f, t, end).connect(lp);
      const o = osc(e, 'square', f, t, end);
      o.detune.value = 5;
      o.connect(gain(e, 0.35)).connect(lp);
      break;
    }
    case 'bell': {
      const car = osc(e, 'sine', f, t, end);
      const mod = osc(e, 'sine', f * 3.5, t, end);
      const idx = e.ctx.createGain();
      idx.gain.setValueAtTime(f * 1.2, t);
      idx.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.6);
      mod.connect(idx).connect(car.frequency);
      car.connect(adsr(e, dest, t, vel * 0.7, 0.002, 0.6, 0.3, dur, r * 2));
      break;
    }
    case 'square': {
      const lp = filter(e, 'lowpass', 2400, 0.7);
      lp.connect(adsr(e, dest, t, vel * 0.45, 0.004, 0.3, 0.7, dur, r));
      const o = osc(e, 'square', f, t, end);
      o.connect(lp);
      // Delayed, shallow vibrato only on longer notes.
      if (dur > 0.25) {
        const lfo = osc(e, 'sine', 5.5, t, end);
        const d = e.ctx.createGain();
        d.gain.setValueAtTime(0, t);
        d.gain.linearRampToValueAtTime(f * 0.006, t + 0.3);
        lfo.connect(d).connect(o.frequency);
      }
      break;
    }
    case 'squeeze': {
      chord(e, dest, 'squeeze', t, [midi], dur, vel * 1.1);
      break;
    }
    case 'brass': {
      const lp = filter(e, 'lowpass', 1500, 0.8);
      lp.frequency.setValueAtTime(1500, t);
      lp.frequency.linearRampToValueAtTime(3000, t + 0.04);
      lp.frequency.exponentialRampToValueAtTime(1600, t + 0.3);
      lp.connect(adsr(e, dest, t, vel * 0.85, 0.006, 0.3, 0.7, dur, r));
      for (const d of [-6, 6]) {
        const o = osc(e, 'sawtooth', f, t, end);
        o.detune.value = d;
        o.connect(gain(e, 0.5)).connect(lp);
      }
      break;
    }
  }
}

// ───────────────────────────── Build-up / return ─────────────────────────────

/** Filtered noise swell over `len` seconds, cut just before the return. */
export function riser(e: Engine, dest: AudioNode, t: number, len: number): void {
  const bp = filter(e, 'bandpass', 500, 1.5);
  bp.frequency.setValueAtTime(500, t);
  bp.frequency.exponentialRampToValueAtTime(7000, t + len);
  const g = e.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.35, t + len - 0.01);
  g.gain.linearRampToValueAtTime(0, t + len);
  e.noiseSource(t, len + 0.02, 0.4).connect(bp).connect(g).connect(dest);
}
