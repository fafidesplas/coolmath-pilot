/**
 * One transport for the whole band. It never plays anything itself: it
 * decides *when* each 16th step happens on the audio clock and asks the
 * band to schedule that step ahead of time (look-ahead scheduling).
 *
 *  - Times come from the audio clock (`clock()` = AudioContext.currentTime),
 *    never from timers or frames. Timers only wake the scheduler up.
 *  - Tempo and swing are read once per bar, so they change on bar lines.
 *  - A step whose time is already in the past (main thread stalled longer
 *    than the look-ahead) is skipped instead of played late. If we fall
 *    more than a bar behind, the grid jumps forward by whole bars.
 */
export const LOOKAHEAD = 0.2; // seconds scheduled ahead of the clock
export const MIN_LEAD = 0.004; // a step closer than this to "now" counts as missed
export const STEPS_PER_BAR = 16;

export interface BarFeel {
  bpm: number;
  /** 0..0.5 of a 16th: delay applied to every odd 16th. */
  swing: number;
}

export interface TransportHooks {
  /** Called before step 0 of every bar; returns tempo/swing for that bar. */
  onBar(bar: number, time: number): BarFeel;
  /** Schedule step `n` at audio time `t`. `missed` = too late to play. */
  onStep(n: number, t: number, stepDur: number, missed: boolean): void;
}

export interface StepTime {
  step: number;
  time: number;
}

export class Transport {
  step = 0; // next step to schedule
  barStart = 0; // audio time of the current bar's step 0
  feel: BarFeel = { bpm: 94, swing: 0 };
  missed = 0;
  resyncs = 0;
  running = false;
  recent: StepTime[] = [];
  private stopTimer: (() => void) | null = null;

  constructor(private clock: () => number, private hooks: TransportHooks) {}

  get stepDur(): number {
    return 60 / this.feel.bpm / 4;
  }
  get barDur(): number {
    return this.stepDur * STEPS_PER_BAR;
  }
  get bar(): number {
    return Math.floor(this.step / STEPS_PER_BAR);
  }

  /** Audio time of step `s` (0..15) inside a bar starting at `barStart`. */
  static offset(s: number, feel: BarFeel): number {
    const sd = 60 / feel.bpm / 4;
    return s * sd + (s % 2 === 1 ? feel.swing * sd : 0);
  }

  /** Start at `at` (audio time) from bar 0. */
  start(at: number, timer: 'worker' | 'interval' | 'none' = 'worker'): void {
    this.step = 0;
    this.barStart = at;
    this.running = true;
    this.recent = [];
    this.tick();
    if (timer !== 'none') this.stopTimer = startTimer(() => this.tick(), timer);
  }

  stop(): void {
    this.running = false;
    this.stopTimer?.();
    this.stopTimer = null;
  }

  /** First bar whose step 0 has not been scheduled yet, and its start time. */
  nextBar(): { bar: number; time: number } {
    const inBar = this.step % STEPS_PER_BAR;
    if (inBar === 0) return { bar: this.bar, time: this.barStart };
    return { bar: this.bar + 1, time: this.barStart + this.barDur };
  }

  tick(): void {
    if (!this.running) return;
    const now = this.clock();
    for (let guard = 0; guard < 256; guard++) {
      const s = this.step % STEPS_PER_BAR;
      if (s === 0) {
        // Far behind (tab frozen, long stall): jump ahead by whole bars.
        if (this.barStart + this.barDur < now - 0.05) {
          const behind = Math.floor((now - this.barStart) / this.barDur);
          this.barStart += behind * this.barDur;
          this.step += behind * STEPS_PER_BAR;
          this.resyncs++;
        }
        // Step 0 is always at barStart; only open the bar (once) when it is
        // inside the horizon.
        if (this.barStart >= now + LOOKAHEAD) break;
        this.feel = this.hooks.onBar(this.bar, this.barStart);
      }
      const t = this.barStart + Transport.offset(s, this.feel);
      if (t >= now + LOOKAHEAD) break;
      const missed = t < now + MIN_LEAD;
      if (missed) this.missed++;
      this.hooks.onStep(this.step, t, this.stepDur, missed);
      this.recent.push({ step: this.step, time: t });
      if (this.recent.length > 48) this.recent.shift();
      this.step++;
      if (this.step % STEPS_PER_BAR === 0) this.barStart += this.barDur;
    }
  }
}

/**
 * Wakes the scheduler every ~20 ms. A worker timer keeps running when the
 * main-thread timers are throttled (background tabs); the audio clock stays
 * the only source of musical time either way.
 */
function startTimer(fn: () => void, kind: 'worker' | 'interval'): () => void {
  if (kind === 'worker' && typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
    try {
      const src = 'let id=0;onmessage=(e)=>{clearInterval(id);if(e.data>0)id=setInterval(()=>postMessage(0),e.data)}';
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const w = new Worker(url);
      w.onmessage = fn;
      w.postMessage(20);
      return () => {
        w.postMessage(0);
        w.terminate();
        URL.revokeObjectURL(url);
      };
    } catch {
      /* fall through to setInterval */
    }
  }
  const id = setInterval(fn, 20);
  return () => clearInterval(id);
}
