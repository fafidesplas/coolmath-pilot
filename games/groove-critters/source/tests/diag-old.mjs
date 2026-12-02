// One-off diagnosis of the prototype at commit 26285f8 (before the rework).
// Usage: npx vite --port 5199 (in another shell), then node tests/diag-old.mjs
import { chromium } from 'playwright';

const URL = 'http://localhost:5199/coolmath-music-maker/';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
page.on('console', (m) => m.type() === 'error' && console.log('console error:', m.text()));
await page.addInitScript(() => {
  const Orig = window.AudioContext;
  window.AudioContext = class extends Orig {
    constructor(o) { super(o); window.__ctx = this; }
  };
  window.__log = [];
  window.__tag = '';
  const start = AudioScheduledSourceNode.prototype.start;
  AudioScheduledSourceNode.prototype.start = function (when = 0, ...rest) {
    if (this.context === window.__ctx) {
      window.__log.push({ when, now: this.context.currentTime, tag: window.__tag, kind: this.constructor.name });
    }
    return start.call(this, when, ...rest);
  };
});
await page.goto(URL);
await page.click('#play', { force: true });
await page.waitForTimeout(500);
for (const k of ['2', '3', '4']) await page.keyboard.press(k);

async function window_(label, ms, setup) {
  await page.evaluate(() => { window.__log = []; });
  if (setup) await page.evaluate(setup);
  await page.waitForTimeout(ms);
  await page.evaluate(() => { clearInterval(window.__load); });
  const log = await page.evaluate(() => window.__log);
  const sched = log.filter((e) => e.when > 0);
  const late = sched.map((e) => e.now - e.when).filter((d) => d > 0.0005);
  console.log(`${label}: ${sched.length} starts, ${late.length} late, max late ${(Math.max(0, ...late) * 1000).toFixed(1)} ms`);
}

await window_('idle 6s', 6000);
await window_('load: 60 ms block every 100 ms', 6000, () => {
  window.__load = setInterval(() => { const t = performance.now(); while (performance.now() - t < 60); }, 100);
});
await window_('stall: 300 ms block every 1.5 s', 6000, () => {
  window.__load = setInterval(() => { const t = performance.now(); while (performance.now() - t < 300); }, 1500);
});

// Pads vs output latency: tap exactly on what the player hears (kick on each beat).
for (const L of [0.01, 0.04, 0.08]) {
  const res = await page.evaluate(async (L) => {
    Object.defineProperty(window.__ctx, 'outputLatency', { value: L, configurable: true });
    const out = [];
    for (let i = 0; i < 8; i++) {
      window.__log = [];
      // find upcoming beat from scheduled kicks (sine oscillators started on beats)
      await new Promise((r) => setTimeout(r, 120));
      const beats = window.__log.filter((e) => e.when > window.__ctx.currentTime).map((e) => e.when);
      const target = Math.min(...beats);
      if (!isFinite(target)) continue;
      // wait until the player *hears* that beat (+ 5 ms)
      while (window.__ctx.currentTime - L < target + 0.005) await new Promise((r) => setTimeout(r, 0));
      window.__log = [];
      window.__tag = 'tap';
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'z' }));
      window.__tag = '';
      const tap = window.__log.filter((e) => e.tag === 'tap');
      if (tap.length) out.push((Math.max(tap[0].when, tap[0].now) - target) * 1000);
    }
    return out;
  }, L);
  console.log(`pad tap on heard beat, outputLatency ${L * 1000} ms: offsets vs beat (ms) ${res.map((x) => x.toFixed(0)).join(', ')}`);
}

// Audible attack of each old instrument (offline render, time from scheduled start to -6 dB of peak).
const attacks = await page.evaluate(async () => {
  const I = await import('/coolmath-music-maker/src/audio/instruments.ts');
  const { Engine } = await import('/coolmath-music-maker/src/audio/engine.ts');
  const out = {};
  async function measure(name, fn) {
    const ctx = new OfflineAudioContext(1, 44100 * 1.2, 44100);
    const e = Object.create(Engine.prototype);
    e.ctx = ctx; e.bpm = 94;
    e.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = e.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    fn(e, ctx.destination, 0.1);
    const buf = await ctx.startRendering();
    const x = buf.getChannelData(0);
    let peak = 0, peakI = 0;
    for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > peak) { peak = Math.abs(x[i]); peakI = i; }
    const t0 = Math.round(0.1 * 44100);
    let i6 = t0;
    while (i6 < x.length && Math.abs(x[i6]) < peak * 0.5) i6++;
    out[name] = { attackMs: +(((i6 - t0) / 44100) * 1000).toFixed(1), peakMs: +(((peakI - t0) / 44100) * 1000).toFixed(1) };
  }
  for (const s of ['kick', 'snare', 'clap', 'hat']) await measure('drum:' + s, (e, d, t) => I.drum(e, d, s, t, 1, 'genre'));
  for (const s of I.BASS_SOUNDS) await measure('bass:' + s, (e, d, t) => I.bass(e, d, s, t, 45, 0.3, 0.9));
  for (const s of I.CHORD_SOUNDS) await measure('chord:' + s, (e, d, t) => I.chord(e, d, s, t, [57, 60, 64], 0.6, 0.8));
  for (const s of I.LEAD_SOUNDS) await measure('lead:' + s, (e, d, t) => I.voice(e, d, s, t, 69, 0.2, 0.7));
  return out;
});
console.log('attack to -6 dB of peak / time of peak (ms):');
for (const [k, v] of Object.entries(attacks)) console.log(`  ${k.padEnd(16)} ${String(v.attackMs).padStart(6)} ${String(v.peakMs).padStart(7)}`);

// Master peak of the old full mix (live, via analyser time-domain).
await browser.close();
