import { Engine, LAYER_IDS } from '../audio/engine';
import { lead } from '../audio/instruments';
import { Transport, type StepTime } from '../audio/transport';
import { Band, arrangement, cloneArr, sameArr, type Arrangement, type Hit } from './band';
import { GENRES, GENRE_ORDER, REFERENCE_GENRE, fusionName } from './music';
import type { GenreId, LayerId } from './types';

/** View callbacks. All fire when the sound is *heard* (after output latency). */
export interface GameListener {
  onBeat(beat: number, bar: number): void;
  onHit(layer: LayerId | 'fx', strength: number): void;
  onApplied(): void;
  onChange(): void;
}

export interface PadResult {
  /** 'now' = played immediately; 'snap' = waited for the nearest 16th. */
  mode: 'now' | 'snap';
  /** Seconds from the press to the scheduled sound. */
  wait: number;
}

/** Start: a short, balanced base (beat + bass); chords and melody are offered next. */
export const START_LAYERS: LayerId[] = ['drums', 'bass'];

export class Game {
  engine = new Engine();
  band: Band;
  transport: Transport;
  running = false;
  paused = false;
  comparing = false;
  /** Committed arrangements before each change (for undo / compare). */
  history: Arrangement[] = [];
  /** Diagnostics read by the automated tests. */
  diag = { visualLag: [] as number[], padLog: [] as { press: number; at: number; grid: number; L: number }[] };

  private target: Arrangement;
  private vis: { time: number; fn: () => void }[] = [];

  constructor(private listener: GameListener) {
    this.target = arrangement(REFERENCE_GENRE, START_LAYERS);
    this.band = new Band(this.target, (t, h) => this.onBandHit(t, h));
    this.transport = new Transport(() => this.engine.now, {
      onBar: (bar, t) => {
        const had = this.band.pending !== null;
        const phase = this.band.phase;
        const feel = this.band.barStart(this.engine, bar, t);
        if (had || phase !== this.band.phase) this.at(t, () => {
          this.listener.onApplied();
          this.listener.onChange();
        });
        return feel;
      },
      onStep: (n, t, sd, missed) => {
        if (n % 4 === 0) this.at(t, () => this.listener.onBeat((n / 4) % 4, Math.floor(n / 16)));
        if (!missed) this.band.step(this.engine, n, t, sd);
      },
    });
  }

  // ───────── state for the view ─────────

  /** What the band will play once pending changes land. */
  get arr(): Arrangement {
    return this.target;
  }
  get playing(): Arrangement {
    return this.band.arr;
  }
  get hasPending(): boolean {
    return this.band.pending !== null || (this.band.buildRequested && this.band.phase === 'normal');
  }
  get bpm(): number {
    return this.transport.feel.bpm;
  }
  get activeCount(): number {
    return LAYER_IDS.filter((id) => this.target[id].on).length;
  }
  /** Name of what is heard now (not of pending changes). */
  get songName(): string {
    return fusionName(LAYER_IDS.filter((id) => this.band.arr[id].on).map((id) => this.band.arr[id].genre));
  }
  partName(id: LayerId): string {
    const s = this.target[id];
    const g = GENRES[s.genre];
    const parts = id === 'drums' ? g.drums : id === 'bass' ? g.bass.parts : id === 'chords' ? g.chords.parts : g.melody.parts;
    return parts[s.part % parts.length].name;
  }
  partCount(id: LayerId): number {
    const g = GENRES[this.target[id].genre];
    return id === 'drums' ? g.drums.length : id === 'bass' ? g.bass.parts.length : id === 'chords' ? g.chords.parts.length : g.melody.parts.length;
  }

  /** Heard-time countdown to the next bar line (for "enters next bar"). */
  nextBarIn(): { seconds: number; beats: number } {
    const nb = this.transport.nextBar();
    const heard = this.engine.started ? this.engine.now - this.engine.outputLatency : 0;
    const seconds = Math.max(0, nb.time - heard);
    return { seconds, beats: Math.ceil(seconds / (60 / this.bpm) - 0.05) };
  }

  /** 0..1 position inside the bar currently heard. */
  barPhase(): number {
    if (!this.running) return 0;
    const heard = this.engine.now - this.engine.outputLatency;
    const tr = this.transport;
    let start = tr.barStart;
    while (start > heard) start -= tr.barDur;
    return Math.min(1, Math.max(0, (heard - start) / tr.barDur));
  }

  // ───────── lifecycle ─────────

  async start(): Promise<void> {
    await this.engine.start();
    if (this.running) return;
    this.running = true;
    for (const id of LAYER_IDS) this.engine.layerBus[id].gain.value = this.band.arr[id].on ? 1 : 0;
    this.transport.start(this.engine.now + 0.08);
    this.listener.onChange();
  }

  /** Called every animation frame: wakes the scheduler and fires due visuals. */
  frame(): void {
    if (!this.running) return;
    this.transport.tick();
    const heard = this.engine.now - this.engine.outputLatency;
    while (this.vis.length && this.vis[0].time <= heard) {
      const v = this.vis.shift()!;
      if (this.diag.visualLag.length < 4000) this.diag.visualLag.push(heard - v.time);
      v.fn();
    }
  }

  async setPaused(p: boolean): Promise<void> {
    if (!this.running || p === this.paused) return;
    this.paused = p;
    // Suspending the context freezes the audio clock: notes already scheduled
    // keep their place on the grid and resume exactly where they were.
    if (p) await this.engine.live.suspend();
    else await this.engine.live.resume();
    this.listener.onChange();
  }

  // ───────── arrangement changes (always on the next bar line) ─────────

  private commit(next: Arrangement): void {
    if (sameArr(next, this.target) && !this.comparing) return;
    if (!this.comparing) this.history.push(cloneArr(this.target));
    if (this.history.length > 40) this.history.shift();
    this.comparing = false;
    this.target = next;
    this.band.pending = cloneArr(next);
    if (sameArr(next, this.band.arr)) this.band.pending = null;
    this.listener.onChange();
  }

  /** Main control of a critter: join, or switch to its next part. */
  tapCritter(id: LayerId): void {
    const next = cloneArr(this.target);
    if (!next[id].on) next[id].on = true;
    else next[id].part = (next[id].part + 1) % this.partCount(id);
    this.commit(next);
  }

  removeCritter(id: LayerId): void {
    if (!this.target[id].on) return;
    const next = cloneArr(this.target);
    next[id].on = false;
    this.commit(next);
  }

  /** Advanced view: cycle one critter's style. */
  cycleCritterStyle(id: LayerId): void {
    const next = cloneArr(this.target);
    const i = GENRE_ORDER.indexOf(next[id].genre);
    next[id].genre = GENRE_ORDER[(i + 1) % GENRE_ORDER.length];
    next[id].part = 0;
    this.commit(next);
  }

  /** Advanced view: whole band to one style (keeps who is playing). */
  setStyle(g: GenreId): void {
    const next = cloneArr(this.target);
    for (const id of LAYER_IDS) next[id] = { ...next[id], genre: g, part: 0 };
    this.commit(next);
  }

  undo(): void {
    const prev = this.history.pop();
    if (!prev) return;
    this.comparing = false;
    this.target = prev;
    this.band.pending = sameArr(prev, this.band.arr) ? null : cloneArr(prev);
    this.listener.onChange();
  }

  /** A/B: listen to the mix before the last change, then back. */
  toggleCompare(): void {
    const before = this.history[this.history.length - 1];
    if (!before) return;
    this.comparing = !this.comparing;
    const want = this.comparing ? before : this.target;
    this.band.pending = sameArr(want, this.band.arr) ? null : cloneArr(want);
    this.listener.onChange();
  }

  // ───────── build-up and return ─────────

  buildDown(): void {
    if (!this.running || this.band.phase === 'build' || this.band.buildRequested) return;
    this.band.buildRequested = true;
    this.band.releaseRequested = false;
    this.listener.onChange();
  }

  buildUp(): void {
    if (this.band.buildRequested) this.band.releaseRequested = true;
    this.listener.onChange();
  }

  // ───────── jam pads (respond now, snap to the nearest 16th) ─────────

  padDown(pad: number): PadResult {
    const e = this.engine;
    if (!this.running || this.paused) return { mode: 'now', wait: 0 };
    const now = e.now;
    const L = e.outputLatency;
    const heard = now - L; // what the player is hearing at the moment of the press
    const grid = this.nearestStep(heard);
    // Early press: wait for that 16th (at most half a step). On time or late:
    // play immediately; never push a note to the following 16th.
    let at = now;
    let mode: PadResult['mode'] = 'now';
    if (grid !== null && grid > now + 0.003) {
      at = grid;
      mode = 'snap';
    }
    const g = GENRES[this.target.lead.genre];
    lead(e, e.jamBus, g.melody.sound, at, this.band.padNote(pad), (60 / this.bpm / 4) * 1.5, 0.8);
    if (this.diag.padLog.length < 500) this.diag.padLog.push({ press: now, at, grid: grid ?? now, L });
    return { mode, wait: at - now };
  }

  private nearestStep(heard: number): number | null {
    const recent: StepTime[] = this.transport.recent;
    if (!recent.length) return null;
    let best = recent[0].time;
    for (const s of recent) if (Math.abs(s.time - heard) < Math.abs(best - heard)) best = s.time;
    // Extrapolate one step past the scheduled horizon if needed.
    const last = recent[recent.length - 1].time;
    const nextGuess = last + this.transport.stepDur;
    if (Math.abs(nextGuess - heard) < Math.abs(best - heard)) best = nextGuess;
    return best;
  }

  // ───────── visuals ─────────

  private at(time: number, fn: () => void): void {
    this.vis.push({ time, fn });
  }

  private onBandHit(t: number, h: Hit): void {
    this.at(t, () => this.listener.onHit(h.layer, h.strength));
  }
}
