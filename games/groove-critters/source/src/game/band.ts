import { LAYER_IDS, type Engine } from '../audio/engine';
import { bass, chord, drum, lead, riser } from '../audio/instruments';
import type { BarFeel } from '../audio/transport';
import { GENRES, MINOR, bassRoot, chordNotes, holdLength, melodyRoot, scaleNote } from './music';
import type { GenreId, LayerId } from './types';

export interface Slot {
  on: boolean;
  part: number;
  genre: GenreId;
}
export type Arrangement = Record<LayerId, Slot>;

export const cloneArr = (a: Arrangement): Arrangement =>
  Object.fromEntries(LAYER_IDS.map((id) => [id, { ...a[id] }])) as Arrangement;

export const sameArr = (a: Arrangement, b: Arrangement): boolean =>
  LAYER_IDS.every((id) => a[id].on === b[id].on && a[id].part === b[id].part && a[id].genre === b[id].genre);

export function arrangement(genre: GenreId, on: LayerId[]): Arrangement {
  return Object.fromEntries(LAYER_IDS.map((id) => [id, { on: on.includes(id), part: 0, genre }])) as Arrangement;
}

export type Hit = { layer: LayerId | 'fx'; strength: number };

/**
 * The band: musical state + "what plays at step n". Shared by the live game
 * and by the offline renders used in the tests, so both play the same notes.
 * Every arrangement change waits in `pending` and is applied on a bar line.
 */
export class Band {
  arr: Arrangement;
  pending: Arrangement | null = null;
  key = 0;
  /** Build-up: requested -> 'build' bars -> return on the next bar line. */
  buildRequested = false;
  releaseRequested = false;
  buildBars = 0;
  phase: 'normal' | 'build' | 'return' = 'normal';
  appliedBar = -1;
  private hpTop = 10;

  constructor(arr: Arrangement, private onHit?: (t: number, h: Hit) => void) {
    this.arr = cloneArr(arr);
  }

  /** Applied on every bar line; returns tempo/swing for that bar. */
  barStart(e: Engine, bar: number, t: number): BarFeel {
    if (this.pending) {
      this.applyMutes(e, this.pending, t);
      this.arr = this.pending;
      this.pending = null;
      this.appliedBar = bar;
    }
    // Build-up state machine (all on bar lines).
    if (this.phase === 'return') this.phase = 'normal';
    if (this.phase === 'build') {
      this.buildBars++;
      if (this.releaseRequested || this.buildBars >= 4) {
        this.phase = 'return';
        this.releaseRequested = false;
        this.buildRequested = false;
        // Open the filter over 40 ms: an instant jump of a biquad's cutoff
        // rings and was measured at +10 dB over the mix.
        e.hp.frequency.cancelScheduledValues(t);
        e.hp.frequency.setValueAtTime(this.hpTop, t);
        e.hp.frequency.exponentialRampToValueAtTime(10, t + 0.04);
        drum(e, e.fx, 'crash', t, 0.5);
        this.onHit?.(t, { layer: 'fx', strength: 1 });
      }
    } else if (this.buildRequested && this.phase === 'normal') {
      this.phase = 'build';
      this.buildBars = 0;
    }
    const feel = { bpm: GENRES[this.arr.drums.genre].bpm, swing: GENRES[this.arr.drums.genre].swing };
    if (this.phase === 'build') {
      const len = (60 / feel.bpm) * 4;
      const n = this.buildBars;
      const from = [10, 250, 500, 800][Math.min(n, 3)];
      const to = [250, 500, 800, 1000][Math.min(n, 3)];
      e.hp.frequency.cancelScheduledValues(t);
      e.hp.frequency.setValueAtTime(from, t);
      e.hp.frequency.exponentialRampToValueAtTime(to, t + len);
      this.hpTop = to;
      riser(e, e.fx, t, len);
    }
    return feel;
  }

  /** Mutes/unmutes with a short ramp exactly on the bar line. */
  private applyMutes(e: Engine, next: Arrangement, t: number): void {
    for (const id of LAYER_IDS) {
      const g = e.layerBus[id].gain;
      // A layer that was off has no notes scheduled, so it can open just
      // before the bar line; a layer going off fades its tails on the line.
      const from = Math.max(0, t - 0.003);
      g.cancelScheduledValues(from);
      if (next[id].on) g.setValueAtTime(1, from);
      else g.setTargetAtTime(0, t, 0.006);
    }
  }

  chordDegree(bar: number): number {
    const prog = GENRES[this.arr.chords.genre].progression;
    return prog[bar % prog.length];
  }

  step(e: Engine, n: number, t: number, sd: number): void {
    const s = n % 16;
    const bar = Math.floor(n / 16);
    const a = this.arr;
    const building = this.phase === 'build';
    const cg = GENRES[a.chords.genre];
    const degree = this.chordDegree(bar);

    // Drums
    if (a.drums.on) {
      const g = GENRES[a.drums.genre];
      const part = g.drums[a.drums.part % g.drums.length].data;
      const tracks = building ? [] : bar % 4 === 3 && part.fill ? part.fill : part.tracks;
      let hit = 0;
      for (const tr of tracks) {
        const c = tr.pattern[s];
        if (c >= '1' && c <= '9') {
          const v = Number(c) / 9;
          drum(e, e.layerBus.drums, tr.sound, t, v);
          if (tr.sound.startsWith('kick') || tr.sound.startsWith('snare') || tr.sound === 'clap' || tr.sound === 'clave') hit = Math.max(hit, v);
        }
      }
      if (hit) this.onHit?.(t, { layer: 'drums', strength: hit });
    }
    if (building) {
      // Snare roll that gets denser and louder through each build bar.
      const every = this.buildBars === 0 ? (s < 8 ? 4 : 2) : s < 8 ? 2 : 1;
      if (s % every === 0) {
        const v = 0.35 + 0.4 * (s / 16) + 0.1 * Math.min(this.buildBars, 2);
        drum(e, e.fx, 'snare', t, Math.min(0.7, v));
        if (s % 4 === 0) drum(e, e.fx, 'kickTight', t, 0.45);
        this.onHit?.(t, { layer: 'drums', strength: v });
      }
    }

    // Bass (drops out during the build-up so the return lands)
    if (a.bass.on && !building) {
      const g = GENRES[a.bass.genre];
      const pat = g.bass.parts[a.bass.part % g.bass.parts.length].data;
      const c = pat[s];
      if (c !== '.' && c !== '-') {
        const root = bassRoot(this.key, degree);
        const shift = root - scaleNote(33 + this.key, MINOR, degree);
        const lc = c.toLowerCase();
        const off = lc === 'f' ? 4 : lc === 't' ? 2 : lc === 'o' ? 7 : 0;
        const m = scaleNote(33 + this.key, MINOR, degree + off) + shift;
        const len = holdLength(pat, s);
        bass(e, e.layerBus.bass, g.bass.sound, t, m, len * sd * 0.85, c === lc ? 0.78 : 1);
        this.onHit?.(t, { layer: 'bass', strength: c === lc ? 0.7 : 1 });
      }
    }

    // Chords
    if (a.chords.on) {
      const pat = cg.chords.parts[a.chords.part % cg.chords.parts.length].data;
      if (pat[s] === 'x') {
        const len = holdLength(pat, s);
        const notes = chordNotes(this.key, degree, cg.sevenths);
        // Gate closes a little before the step after the hold: no smear into the next chord.
        chord(e, e.layerBus.chords, cg.chords.sound, t, notes, Math.max(0.06, len * sd - 0.03), s % 4 === 0 ? 0.9 : 0.75);
        this.onHit?.(t, { layer: 'chords', strength: 0.8 });
      }
    }

    // Melody
    if (a.lead.on && !building) {
      const g = GENRES[a.lead.genre];
      const bars = g.melody.parts[a.lead.part % g.melody.parts.length].data;
      const pat = bars[bar % bars.length];
      const c = pat[s];
      if (c >= '1' && c <= '8') {
        const root = melodyRoot(this.key, degree);
        const shift = root - scaleNote(69 + this.key, MINOR, degree);
        const m = scaleNote(69 + this.key, MINOR, degree + Number(c) - 1) + shift;
        const len = holdLength(pat, s);
        lead(e, e.layerBus.lead, g.melody.sound, t, m, Math.max(0.06, len * sd - 0.02), s % 4 === 0 ? 0.85 : 0.72);
        this.onHit?.(t, { layer: 'lead', strength: 0.8 });
      }
    }
  }

  /** Pentatonic jam note for pad 0..7, in the melody register. */
  padNote(pad: number): number {
    return scaleNote(69 + this.key, [0, 3, 5, 7, 10], pad);
  }
}
