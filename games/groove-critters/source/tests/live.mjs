// Live suite: real-time AudioContext in Chromium, driven through the game.
const MS = 1000;

const INIT = () => {
  const Orig = window.AudioContext;
  window.AudioContext = class extends Orig {
    constructor(o) {
      super(o);
      window.__ctx = this;
    }
  };
  window.__log = [];
  window.__tag = 'band';
  const start = AudioScheduledSourceNode.prototype.start;
  AudioScheduledSourceNode.prototype.start = function (when = 0, ...rest) {
    if (this.context === window.__ctx && window.__log.length < 200000) {
      window.__log.push({ when, now: this.context.currentTime, tag: window.__tag });
    }
    return start.call(this, when, ...rest);
  };
};

export async function liveSuite(browser, url, check) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(INIT);
  await page.goto(url);
  await page.click('#play', { force: true });
  await page.waitForFunction(() => window.__game && window.__game.running);

  // Shared helpers inside the page.
  await page.evaluate(() => {
    const g = window.__game;
    window.__bars = [];
    const h = g.transport.hooks;
    const ob = h.onBar;
    h.onBar = (bar, t) => {
      const f = ob(bar, t);
      window.__bars.push({ bar, t, bpm: f.bpm, swing: f.swing });
      return f;
    };
    window.__sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    window.__waitApplied = async () => {
      for (let i = 0; i < 200 && g.hasPending; i++) await window.__sleep(50);
      await window.__sleep(250);
    };
    window.__offset = (s, f) => { const sd = 60 / f.bpm / 4; return s * sd + (s % 2 ? f.swing * sd : 0); };
    /** Window analysis: late starts, grid deviation, scheduling lead. */
    window.__barsOk = () => {
      // each bar opened once, numbers strictly increasing
      const b = window.__bars;
      for (let i = 1; i < b.length; i++) if (b[i].bar <= b[i - 1].bar) return false;
      return true;
    };
    window.__analyse = (from) => {
      const log = window.__log.filter((e) => e.tag === 'band' && e.when > 0 && e.when >= from);
      let late = 0, maxLate = 0, maxDev = 0;
      const leads = [];
      for (const e of log) {
        const l = e.now - e.when;
        if (l > 0.0005) { late++; maxLate = Math.max(maxLate, l); }
        leads.push(e.when - e.now);
        const bars = window.__bars.filter((b) => b.t <= e.when + 1e-6);
        const b = bars[bars.length - 1];
        if (!b) continue;
        let best = Infinity;
        for (let s = 0; s < 16; s++) best = Math.min(best, Math.abs(e.when - (b.t + window.__offset(s, b))));
        maxDev = Math.max(maxDev, best);
      }
      leads.sort((a, b) => a - b);
      return { starts: log.length, late, maxLateMs: maxLate * 1000, maxGridDevMs: maxDev * 1000, minLeadMs: (leads[0] ?? 0) * 1000, medLeadMs: (leads[leads.length >> 1] ?? 0) * 1000 };
    };
    window.__load = 0;
    window.__startLoad = (block, every) => {
      window.__load = setInterval(() => { const t = performance.now(); while (performance.now() - t < block); }, every);
    };
    window.__stopLoad = () => clearInterval(window.__load);
  });

  // Full band, reference style.
  await page.evaluate(async () => {
    const g = window.__game;
    g.tapCritter('chords');
    g.tapCritter('lead');
    await window.__waitApplied();
  });

  const out = {};
  async function phase(name, ms, block, every, cpu) {
    let cdp;
    if (cpu) {
      cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    }
    const r = await page.evaluate(async ({ ms, block, every }) => {
      const g = window.__game;
      const from = window.__ctx.currentTime + 0.25;
      const missed0 = g.transport.missed, resync0 = g.transport.resyncs;
      g.diag.visualLag.length = 0;
      if (block) window.__startLoad(block, every);
      await window.__sleep(ms);
      window.__stopLoad();
      await window.__sleep(300);
      const lag = [...g.diag.visualLag].sort((a, b) => a - b);
      return {
        ...window.__analyse(from),
        skippedSteps: g.transport.missed - missed0,
        resyncs: g.transport.resyncs - resync0,
        visualLagP95Ms: (lag[Math.floor(lag.length * 0.95)] ?? 0) * 1000,
        visualLagMaxMs: (lag[lag.length - 1] ?? 0) * 1000,
        visualEarly: lag.filter((x) => x < 0).length,
      };
    }, { ms, block, every });
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    out[name] = r;
    console.log(`[live] ${name.padEnd(30)} ${JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, +(+v).toFixed(2)])))}`);
    return r;
  }

  const idle = await phase('idle 6 s', 6000);
  const load = await phase('load: 60 ms block / 100 ms', 6000, 60, 100);
  const cpu = await phase('CPU throttled x6', 6000, 0, 0, 6);
  const stalls = await phase('stalls: 300 ms / 1.5 s', 6000, 300, 1500);
  const freeze = await phase('freeze: 6 s once', 7000, 6000, 800);
  for (const [n, r] of Object.entries({ idle, load, cpu, stalls, freeze })) {
    check(`live ${n}: no note scheduled in the past (late)`, r.late === 0, `${r.starts} starts, ${r.late} late, max ${r.maxLateMs.toFixed(1)} ms`);
    check(`live ${n}: every note on the grid (< 0.5 ms)`, r.maxGridDevMs < 0.5, `max ${r.maxGridDevMs.toFixed(3)} ms`);
  }
  check('live idle: notes scheduled ahead of the clock (min lead > 0)', idle.minLeadMs > 0, `min ${idle.minLeadMs.toFixed(1)} ms, median ${idle.medLeadMs.toFixed(1)} ms`);
  check('live idle: visuals within one frame of the audible sound (p95 < 20 ms, never early)', idle.visualLagP95Ms < 20 && idle.visualEarly === 0, `p95 ${idle.visualLagP95Ms.toFixed(1)} ms, max ${idle.visualLagMaxMs.toFixed(1)} ms`);
  check('live stalls: missed steps skipped, not played late', stalls.skippedSteps > 0 && stalls.late === 0, `${stalls.skippedSteps} skipped`);
  check('live freeze: grid resynced by whole bars', freeze.resyncs >= 1 && freeze.late === 0, `${freeze.resyncs} resyncs, ${freeze.skippedSteps} skipped`);

  // Live output capture vs offline render (drums only, same grid analysis).
  await page.evaluate(async () => {
    const g = window.__game;
    g.removeCritter('bass');
    g.removeCritter('chords');
    g.removeCritter('lead');
    await window.__waitApplied();
    await window.__ctx.audioWorklet.addModule('/coolmath-music-maker/tests/lib/recorder-worklet.js');
    window.__rec = new AudioWorkletNode(window.__ctx, 'recorder');
    window.__chunks = [];
    window.__rec.port.onmessage = (e) => window.__chunks.push(e.data);
    g.engine.master.connect(window.__rec);
  });
  async function capture(block) {
    return page.evaluate(async (block) => {
      const M = await import('/coolmath-music-maker/tests/lib/metrics.js');
      const ctx = window.__ctx;
      window.__chunks = [];
      window.__rec.port.postMessage(true);
      if (block) window.__startLoad(block, 100);
      await window.__sleep(12000);
      window.__stopLoad();
      window.__rec.port.postMessage(false);
      await window.__sleep(200);
      const ch = window.__chunks;
      const start = ch[0].frame;
      const len = ch[ch.length - 1].frame + 128 - start;
      const data = new Float32Array(len);
      for (const c of ch) data.set(c.data, c.frame - start);
      const t0 = start / ctx.sampleRate, t1 = t0 + len / ctx.sampleRate;
      const beats = [];
      for (const b of window.__bars) for (let k = 0; k < 4; k++) {
        const t = b.t + (k * 60) / b.bpm;
        if (t > t0 + 0.05 && t < t1 - 0.1) beats.push(t);
      }
      const dev = beats.map((t) => M.onsetMs(data, ctx.sampleRate, t, 0.01, 0.05, 0.3, start));
      return M.stats(dev);
    }, block);
  }
  const liveIdle = await capture(0);
  const liveLoad = await capture(60);
  const offline = await page.evaluate(async () => {
    const R = await import('/coolmath-music-maker/src/audio/render.ts');
    const B = await import('/coolmath-music-maker/src/game/band.ts');
    const M = await import('/coolmath-music-maker/tests/lib/metrics.js');
    const r = await R.renderOffline({ arr: B.arrangement('reggaeton', ['drums']), bars: 8, limiter: true, sampleRate: window.__ctx.sampleRate });
    const d = r.buffer.getChannelData(0);
    return M.stats(r.steps.filter((s) => s.step % 4 === 0).map((s) => M.onsetMs(d, r.buffer.sampleRate, s.time, 0.01, 0.05)));
  });
  const fmt = (s) => `n ${s.n}, mean ${s.mean?.toFixed(2)} ms, min ${s.min?.toFixed(2)}, max ${s.max?.toFixed(2)}`;
  console.log(`[live] kick onset vs grid, offline render: ${fmt(offline)}`);
  console.log(`[live] kick onset vs grid, live capture:   ${fmt(liveIdle)}`);
  console.log(`[live] kick onset vs grid, live + load:    ${fmt(liveLoad)}`);
  out.onsets = { offline, liveIdle, liveLoad };
  check('live capture matches offline render (kick onset, mean diff < 0.5 ms, max < 1.5 ms)', liveIdle.n >= 16 && Math.abs(liveIdle.mean - offline.mean) < 0.5 && liveIdle.maxAbs < offline.maxAbs + 1.5, `live ${liveIdle.mean.toFixed(2)} vs offline ${offline.mean.toFixed(2)} ms`);
  check('live capture under load still matches (max < offline + 1.5 ms)', liveLoad.n >= 16 && liveLoad.maxAbs < offline.maxAbs + 1.5, `max ${liveLoad.max.toFixed(2)} ms`);

  // Pads: tap on the heard beat, and 30 ms early, with several output latencies.
  const pads = await page.evaluate(async () => {
    const g = window.__game;
    const ctx = window.__ctx;
    const res = {};
    for (const L of [0.01, 0.04, 0.08, 0.2]) {
      Object.defineProperty(ctx, 'outputLatency', { value: L, configurable: true });
      const onTime = [], early = [];
      for (const mode of ['on', 'early']) {
        for (let i = 0; i < 6; i++) {
          // Next beat on the grid, in audio time.
          const b = window.__bars[window.__bars.length - 1];
          const beat = 60 / b.bpm;
          let target = b.t;
          while (target - L < ctx.currentTime + 0.05) target += beat;
          const heardAt = mode === 'on' ? target + 0.003 : target - 0.03;
          while (ctx.currentTime - L < heardAt) await new Promise((r) => setTimeout(r, 0));
          window.__tag = 'pad';
          g.padDown(i % 8);
          window.__tag = 'band';
          const p = g.diag.padLog[g.diag.padLog.length - 1];
          // vs the beat; and the delay the game itself added after the press
          (mode === 'on' ? onTime : early).push({ vsBeat: (p.at - target) * 1000, added: (p.at - p.press) * 1000, beatAfterPress: (target - p.press) * 1000 });
          await new Promise((r) => setTimeout(r, 150));
        }
      }
      res[L * 1000] = { onTime, early };
    }
    Object.defineProperty(ctx, 'outputLatency', { value: 0, configurable: true });
    return res;
  });
  for (const [L, r] of Object.entries(pads)) {
    const f = (xs) => xs.map((x) => x.vsBeat.toFixed(0)).join(', ');
    console.log(`[live] pads, output latency ${L} ms: tap on the heard beat sounds at +${f(r.onTime)} ms vs beat; tap 30 ms early at ${f(r.early)} ms`);
    // On the beat as heard: the beat is already in the past for the audio clock -> play at once.
    const onAdded = Math.max(...r.onTime.map((x) => x.added));
    check(`pads (latency ${L} ms): tap on the heard beat plays at once, never pushed to the next 16th`, onAdded < 1, `added ${onAdded.toFixed(2)} ms after the press`);
    // Early: wait for the beat if it is still ahead of the audio clock, otherwise play at once.
    const bad = r.early.filter((x) => (x.beatAfterPress > 3 ? Math.abs(x.vsBeat) > 0.5 : x.added > 1));
    check(`pads (latency ${L} ms): early tap lands exactly on the beat when possible, else at once`, bad.length === 0, `${f(r.early)} ms vs beat`);
  }
  out.pads = pads;

  // Pause / resume: the clock freezes, the grid continues without gaps.
  const pause = await page.evaluate(async () => {
    const g = window.__game;
    g.tapCritter('bass');
    await window.__waitApplied();
    const from = window.__ctx.currentTime;
    const n0 = window.__bars.length;
    await g.setPaused(true);
    await window.__sleep(1200);
    await g.setPaused(false);
    await window.__sleep(4000);
    const bars = window.__bars.slice(n0 - 1);
    let gap = 0;
    for (let i = 1; i < bars.length; i++) gap = Math.max(gap, Math.abs(bars[i].t - bars[i - 1].t - (240 / bars[i - 1].bpm)));
    return { ...window.__analyse(from), barGapErrMs: gap * 1000, bars: bars.length };
  });
  console.log('[live] pause/resume', JSON.stringify(pause));
  check('pause/resume: no late notes, bar lines continuous (< 0.01 ms)', pause.late === 0 && pause.barGapErrMs < 0.01 && pause.maxGridDevMs < 0.5, `late ${pause.late}, bar gap err ${pause.barGapErrMs.toFixed(4)} ms`);

  // Style change: tempo and swing switch exactly on a bar line.
  const style = await page.evaluate(async () => {
    const g = window.__game;
    const from = window.__ctx.currentTime;
    const n0 = window.__bars.length;
    g.setStyle('house');
    await window.__waitApplied();
    await window.__sleep(3000);
    const bars = window.__bars.slice(n0 - 1);
    const i = bars.findIndex((b) => b.bpm === 120);
    const prev = bars[i - 1];
    const joinErr = Math.abs(bars[i].t - (prev.t + 240 / prev.bpm));
    g.setStyle('reggaeton');
    await window.__waitApplied();
    return { ...window.__analyse(from), joinErrMs: joinErr * 1000, newSwing: bars[i].swing };
  });
  console.log('[live] style change', JSON.stringify(style));
  check('style change: new tempo starts exactly on the bar line, notes on the new grid', style.joinErrMs < 0.01 && style.maxGridDevMs < 0.5 && style.late === 0, `join err ${style.joinErrMs.toFixed(4)} ms, grid ${style.maxGridDevMs.toFixed(3)} ms`);

  // Build-up held for one bar, then released: one build bar, then the band returns.
  const build = await page.evaluate(async () => {
    const g = window.__game;
    const seen = [];
    g.buildDown();
    const t0 = performance.now();
    while (g.band.phase !== 'build' && performance.now() - t0 < 4000) await window.__sleep(10);
    const bar0 = g.transport.bar;
    g.buildUp();
    while (g.band.phase === 'build' && performance.now() - t0 < 12000) await window.__sleep(10);
    seen.push(g.band.phase);
    return { buildBars: g.transport.bar - bar0, phaseAfter: seen[0], buildCount: g.band.buildBars };
  });
  console.log('[live] build-up', JSON.stringify(build));
  check('build-up: released during the first bar -> exactly one build bar, then the band returns', build.buildCount === 1 && build.phaseAfter === 'return', JSON.stringify(build));
  check('transport: every bar opened exactly once, in order', await page.evaluate(() => window.__barsOk()), '');

  check('live page: no console errors', errors.length === 0, errors.join(' | '));
  await page.close();
  return out;
}
