import { Band, type Arrangement, type Hit } from '../game/band';
import { Engine } from './engine';
import { Transport } from './transport';
import { lead } from './instruments';
import { GENRES } from '../game/music';
import type { LayerId } from '../game/types';

export interface RenderOptions {
  arr: Arrangement;
  bars: number;
  sampleRate?: number;
  /** false = measure the mix before the protection limiter. */
  limiter?: boolean;
  /** Hold the build-up from this bar and release it at `release`. */
  build?: { from: number; release: number };
  /** Arrangement changes queued at the given bars (applied on the bar line). */
  changes?: { bar: number; arr: Arrangement }[];
  start?: number;
  /** Jam pad notes (step -> pad index) played on top. */
  pads?: { step: number; pad: number }[];
}

export interface RenderResult {
  buffer: AudioBuffer;
  hits: { t: number; layer: LayerId | 'fx'; strength: number }[];
  steps: { step: number; time: number }[];
}

/**
 * Renders the band faster than real time with OfflineAudioContext, driving
 * the very same Transport and Band code as the live game with a fake clock.
 */
export async function renderOffline(o: RenderOptions): Promise<RenderResult> {
  const sr = o.sampleRate ?? 48000;
  const start = o.start ?? 0.1;
  // Upper bound on length: slowest genre is 80 BPM.
  const seconds = start + o.bars * (60 / 80) * 4 + 1.5;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr);
  const e = new Engine();
  e.init(ctx, { limiter: o.limiter !== false });
  const hits: RenderResult['hits'] = [];
  const band = new Band(o.arr, (t: number, h: Hit) => hits.push({ t, ...h }));
  for (const id of ['drums', 'bass', 'chords', 'lead'] as const) e.layerBus[id].gain.value = o.arr[id].on ? 1 : 0;
  const steps: RenderResult['steps'] = [];
  let fake = 0;
  let endTime = 0;
  const tr = new Transport(() => fake, {
    onBar: (bar, t) => {
      const c = o.changes?.find((x) => x.bar === bar);
      if (c) band.pending = c.arr;
      if (o.build && bar === o.build.from) band.buildRequested = true;
      if (o.build && bar === o.build.release) band.releaseRequested = true;
      if (bar === o.bars) endTime = t;
      return band.barStart(e, bar, t);
    },
    onStep: (n, t, sd, missed) => {
      if (n < o.bars * 16) steps.push({ step: n, time: t });
      if (!missed && n < o.bars * 16) band.step(e, n, t, sd);
      for (const p of o.pads ?? []) {
        if (p.step === n) lead(e, e.jamBus, GENRES[o.arr.lead.genre].melody.sound, t, band.padNote(p.pad), sd * 1.5, 0.8);
      }
    },
  });
  tr.start(start, 'none');
  while (tr.step < o.bars * 16 + 1) {
    fake += 0.05;
    tr.tick();
  }
  const buffer = await ctx.startRendering();
  // Trim to the end of the last bar plus tails.
  const len = Math.min(buffer.length, Math.ceil((endTime + 0.6) * sr));
  const out = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: sr });
  for (let ch = 0; ch < 2; ch++) out.copyToChannel(buffer.getChannelData(ch).subarray(0, len), ch);
  return { buffer: out, hits, steps };
}
