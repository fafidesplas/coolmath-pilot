// Audio metrics used by the tests (runs inside the browser page).

export const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);

export function peak(buffer) {
  let p = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const a = Math.abs(d[i]);
      if (a > p) p = a;
    }
  }
  return p;
}

function biquad(x, b0, b1, b2, a0, a1, a2) {
  const y = new Float32Array(x.length);
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

/** ITU-R BS.1770-4 K-weighting for any sample rate (pyloudnorm constants). */
function kWeight(x, fs) {
  let G = 3.999843853973347, Q = 0.7071752369554196, fc = 1681.974450955533;
  let A = Math.pow(10, G / 40), w0 = (2 * Math.PI * fc) / fs, al = Math.sin(w0) / (2 * Q), c = Math.cos(w0);
  const s1 = biquad(
    x,
    A * (A + 1 + (A - 1) * c + 2 * Math.sqrt(A) * al),
    -2 * A * (A - 1 + (A + 1) * c),
    A * (A + 1 + (A - 1) * c - 2 * Math.sqrt(A) * al),
    A + 1 - (A - 1) * c + 2 * Math.sqrt(A) * al,
    2 * (A - 1 - (A + 1) * c),
    A + 1 - (A - 1) * c - 2 * Math.sqrt(A) * al,
  );
  Q = 0.5003270373238773; fc = 38.13547087602444;
  w0 = (2 * Math.PI * fc) / fs; al = Math.sin(w0) / (2 * Q); c = Math.cos(w0);
  return biquad(s1, (1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al);
}

/** Integrated loudness (LUFS) with absolute and relative gating. */
export function lufs(buffer) {
  const fs = buffer.sampleRate;
  const chans = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) chans.push(kWeight(buffer.getChannelData(ch), fs));
  const block = Math.round(0.4 * fs), hop = Math.round(0.1 * fs);
  const z = [];
  for (let s = 0; s + block <= buffer.length; s += hop) {
    let sum = 0;
    for (const d of chans) {
      let m = 0;
      for (let i = s; i < s + block; i++) m += d[i] * d[i];
      sum += m / block;
    }
    z.push(sum);
  }
  const L = (v) => -0.691 + 10 * Math.log10(v);
  const abs = z.filter((v) => L(v) > -70);
  if (!abs.length) return -Infinity;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const gated = abs.filter((v) => L(v) > rel);
  return L(gated.reduce((a, b) => a + b, 0) / gated.length);
}

export function rmsDb(buffer) {
  let s = 0, n = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < d.length; i++) s += d[i] * d[i];
    n += d.length;
  }
  return db(Math.sqrt(s / n));
}

/**
 * Onset of the first event inside [t-pre, t+post] (seconds), defined as the
 * first sample whose magnitude reaches `frac` of that window's peak.
 * Returns the onset time relative to t, in ms.
 */
export function onsetMs(data, sr, t, pre = 0.02, post = 0.06, frac = 0.3, startSample = 0) {
  const a = Math.max(0, Math.round((t - pre) * sr) - startSample);
  const b = Math.min(data.length, Math.round((t + post) * sr) - startSample);
  if (b <= a) return null;
  let p = 0;
  for (let i = a; i < b; i++) p = Math.max(p, Math.abs(data[i]));
  if (p < 1e-4) return null;
  for (let i = a; i < b; i++) if (Math.abs(data[i]) >= p * frac) return (((i + startSample) / sr) - t) * 1000;
  return null;
}

/** Attack (ms from t0 to -6 dB of peak) and energy left after `after` seconds. */
export function envelopeStats(buffer, t0, after) {
  const d = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  let p = 0;
  for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
  let i6 = Math.round(t0 * sr);
  while (i6 < d.length && Math.abs(d[i6]) < p * 0.5) i6++;
  let tail = 0;
  for (let i = Math.round((t0 + after) * sr); i < d.length; i++) tail = Math.max(tail, Math.abs(d[i]));
  return { attackMs: ((i6 - t0 * sr) / sr) * 1000, tailDb: db(tail / p), peak: p };
}

export function stats(xs) {
  const v = xs.filter((x) => x !== null && Number.isFinite(x));
  if (!v.length) return { n: 0 };
  const s = [...v].sort((a, b) => a - b);
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  return {
    n: v.length,
    mean,
    min: s[0],
    max: s[s.length - 1],
    p95: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))],
    maxAbs: Math.max(...v.map(Math.abs)),
  };
}
