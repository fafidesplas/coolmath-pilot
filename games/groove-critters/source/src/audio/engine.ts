import type { LayerId } from '../game/types';

export const LAYER_IDS: LayerId[] = ['drums', 'bass', 'chords', 'lead'];

/**
 * Mix graph (same for live AudioContext and OfflineAudioContext):
 *
 *   drums  ─ trim ─┐
 *   bass   ─ trim ─┤
 *   chords ─ trim ─┼─► band ─► drop HPF ─┐
 *   lead   ─ trim ─┤                      ├─► pre (headroom) ─► limiter ─► master ─► out
 *   jam    ─ trim ─┘   room (chords/lead) ┘
 *   fx (build-up, crash) ───────────────────┘
 *
 * Bus trims are the mix. The limiter is protection only: every style is
 * checked offline to peak below its threshold, so it should never act.
 */
export const BUS_TRIM: Record<LayerId | 'jam' | 'fx', number> = {
  drums: 0.79,
  bass: 0.23,
  chords: 0.37,
  lead: 0.28,
  jam: 0.28,
  fx: 0.32,
};
/** Room sends (short, quiet). Drums and bass stay dry. */
const ROOM_SEND: Partial<Record<LayerId | 'jam', number>> = { chords: 0.22, lead: 0.2, jam: 0.2 };
export const LIMIT_DB = -1.5;

export class Engine {
  ctx!: BaseAudioContext;
  noise!: AudioBuffer;
  pre!: GainNode;
  limiter!: WaveShaperNode;
  master!: GainNode;
  hp!: BiquadFilterNode;
  band!: GainNode;
  fx!: GainNode;
  analyser?: AnalyserNode;
  layerBus = {} as Record<LayerId, GainNode>;
  jamBus!: GainNode;
  bpm = 94;
  started = false;
  private shaperCurves = new Map<number, Float32Array<ArrayBuffer>>();

  /** Build the graph on any context (live or offline). */
  init(ctx: BaseAudioContext, opts: { limiter?: boolean } = {}): void {
    this.ctx = ctx;
    this.noise = makeNoise(ctx, 2, 0x5eed);

    this.master = ctx.createGain();
    this.master.gain.value = 1;
    this.pre = ctx.createGain();
    this.pre.gain.value = 0.66; // headroom for kick + bass landing together
    // Peak protection without look-ahead (a DynamicsCompressor would delay
    // everything by ~6 ms): exactly linear below LIMIT_DB, soft above.
    this.limiter = ctx.createWaveShaper();
    this.limiter.curve = limiterCurve();
    const into = ctx.createGain();
    into.gain.value = 0.5; // curve input spans +-2.0 (+6 dBFS) of real signal
    if (opts.limiter === false) this.pre.connect(this.master);
    else this.pre.connect(into).connect(this.limiter).connect(this.master);
    this.master.connect(ctx.destination);

    this.hp = ctx.createBiquadFilter();
    this.hp.type = 'highpass';
    this.hp.frequency.value = 10;
    this.hp.Q.value = 0.7;
    this.band = ctx.createGain();
    this.band.connect(this.hp).connect(this.pre);
    this.fx = ctx.createGain();
    this.fx.gain.value = BUS_TRIM.fx;
    this.fx.connect(this.pre);

    // Short, dark room for chords and melody only.
    const room = ctx.createConvolver();
    room.buffer = makeRoom(ctx, 0.9);
    const roomIn = ctx.createGain();
    const roomLp = ctx.createBiquadFilter();
    roomLp.type = 'lowpass';
    roomLp.frequency.value = 4500;
    const roomHp = ctx.createBiquadFilter();
    roomHp.type = 'highpass';
    roomHp.frequency.value = 300;
    roomIn.connect(roomHp).connect(room).connect(roomLp).connect(this.band);

    for (const id of [...LAYER_IDS, 'jam'] as const) {
      const bus = ctx.createGain();
      bus.gain.value = 1;
      const trim = ctx.createGain();
      trim.gain.value = BUS_TRIM[id];
      bus.connect(trim).connect(this.band);
      const send = ROOM_SEND[id];
      if (send) {
        const g = ctx.createGain();
        g.gain.value = send;
        trim.connect(g).connect(roomIn);
      }
      if (id === 'jam') this.jamBus = bus;
      else this.layerBus[id] = bus;
    }
  }

  /** Live start. Must be called from inside a user gesture. */
  async start(): Promise<void> {
    if (this.started) {
      await (this.ctx as AudioContext).resume();
      return;
    }
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) {
      try {
        nav.audioSession.type = 'playback';
      } catch {
        /* ignore */
      }
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor({ latencyHint: 'interactive' });
    // Older iOS unlock trick.
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, 22050);
    src.connect(ctx.destination);
    src.start(0);
    this.init(ctx);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.75;
    this.master.connect(this.analyser);
    this.started = true;
    await ctx.resume();
  }

  get live(): AudioContext {
    return this.ctx as AudioContext;
  }

  get now(): number {
    return this.ctx.currentTime;
  }

  /** Seconds between ctx.currentTime and the sound reaching the speaker. */
  get outputLatency(): number {
    const c = this.ctx as AudioContext & { outputLatency?: number; baseLatency?: number };
    return (c.outputLatency ?? 0) || c.baseLatency || 0;
  }

  noiseSource(t: number, dur: number, offset = 0): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.start(t, offset % 1.5);
    s.stop(t + dur);
    return s;
  }

  /** tanh soft-clip curve with a given drive (cached). */
  shaper(drive: number): Float32Array<ArrayBuffer> {
    let c = this.shaperCurves.get(drive);
    if (!c) {
      const n = 2048;
      c = new Float32Array(new ArrayBuffer(n * 4));
      const norm = Math.tanh(drive);
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        c[i] = Math.tanh(x * drive) / norm;
      }
      this.shaperCurves.set(drive, c);
    }
    return c;
  }
}

function limiterCurve(): Float32Array<ArrayBuffer> {
  const n = 8193;
  const c = new Float32Array(new ArrayBuffer(n * 4));
  const T = Math.pow(10, LIMIT_DB / 20);
  for (let i = 0; i < n; i++) {
    const a = ((i / (n - 1)) * 2 - 1) * 2;
    const m = Math.abs(a);
    const y = m <= T ? m : T + (1 - T) * Math.tanh((m - T) / (1 - T));
    c[i] = Math.sign(a) * y;
  }
  return c;
}

/** Deterministic noise so offline renders are repeatable. */
function makeNoise(ctx: BaseAudioContext, seconds: number, seed: number): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  let s = seed >>> 0;
  for (let i = 0; i < d.length; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    d[i] = (s / 4294967296) * 2 - 1;
  }
  return buf;
}

function makeRoom(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  let s = 0x2b0b;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const n = (s / 4294967296) * 2 - 1;
      const pre = i < rate * 0.012 ? 0 : 1; // 12 ms pre-delay
      d[i] = pre * n * Math.exp((-6.9 * i) / len) * 0.5;
    }
  }
  return buf;
}
