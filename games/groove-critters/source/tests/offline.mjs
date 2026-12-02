// Offline suite: levels, loudness, attacks, tails and render timing.
// Runs inside Chromium against the Vite dev server (see tests/run.mjs).

export async function offlineSuite(page, check, save) {
  const r = await page.evaluate(async () => {
    const base = '/coolmath-music-maker/';
    const R = await import(base + 'src/audio/render.ts');
    const B = await import(base + 'src/game/band.ts');
    const M = await import(base + 'tests/lib/metrics.js');
    const I = await import(base + 'src/audio/instruments.ts');
    const { Engine, LIMIT_DB } = await import(base + 'src/audio/engine.ts');
    const { GENRES, GENRE_ORDER } = await import(base + 'src/game/music.ts');
    const out = { attacks: {}, tails: {}, ref: [], genres: {}, timing: {}, limitDb: LIMIT_DB };

    // 1. Every instrument alone: audible attack and tail after the gate.
    async function one(name, fn, gate) {
      const ctx = new OfflineAudioContext(1, 48000 * 1.6, 48000);
      const e = new Engine();
      e.init(ctx, { limiter: false });
      fn(e, ctx.destination, 0.1, gate);
      const buf = await ctx.startRendering();
      const s = M.envelopeStats(buf, 0.1, gate + 0.25);
      out.attacks[name] = +s.attackMs.toFixed(2);
      out.tails[name] = +s.tailDb.toFixed(1);
    }
    for (const s of I.DRUM_SOUNDS) await one('drum:' + s, (e, d, t) => I.drum(e, d, s, t, 1), 0.2);
    for (const s of I.BASS_SOUNDS) await one('bass:' + s, (e, d, t, g) => I.bass(e, d, s, t, 40, g, 1), 0.3);
    for (const s of I.CHORD_SOUNDS) await one('chords:' + s, (e, d, t, g) => I.chord(e, d, s, t, [57, 60, 64], g, 1), 0.5);
    for (const s of I.LEAD_SOUNDS) await one('lead:' + s, (e, d, t, g) => I.lead(e, d, s, t, 72, g, 1), 0.3);

    // 2. Reference mix, 8 bars, layers added one at a time (pre-limiter).
    const steps = [['drums'], ['drums', 'bass'], ['drums', 'bass', 'chords'], ['drums', 'bass', 'chords', 'lead']];
    for (const on of steps) {
      const res = await R.renderOffline({ arr: B.arrangement('reggaeton', on), bars: 8, limiter: false });
      out.ref.push({ layers: on.join('+'), peakDb: +M.db(M.peak(res.buffer)).toFixed(2), lufs: +M.lufs(res.buffer).toFixed(1) });
    }
    // Each layer solo (balance) and with the second part of every critter.
    for (const id of ['drums', 'bass', 'chords', 'lead']) {
      const res = await R.renderOffline({ arr: B.arrangement('reggaeton', [id]), bars: 8, limiter: false });
      out.ref.push({ layers: 'solo ' + id, peakDb: +M.db(M.peak(res.buffer)).toFixed(2), lufs: +M.lufs(res.buffer).toFixed(1) });
    }
    const alt = B.arrangement('reggaeton', ['drums', 'bass', 'chords', 'lead']);
    for (const id of ['drums', 'bass', 'chords', 'lead']) alt[id].part = 1;
    const altRes = await R.renderOffline({ arr: alt, bars: 8, limiter: false });
    out.ref.push({ layers: 'all, part 2', peakDb: +M.db(M.peak(altRes.buffer)).toFixed(2), lufs: +M.lufs(altRes.buffer).toFixed(1) });
    // Full band with a pad note on every 8th on top (busy jamming).
    const busy = [];
    for (let n = 0; n < 128; n += 2) busy.push({ step: n, pad: (n / 2) % 8 });
    const jam = await R.renderOffline({ arr: B.arrangement('reggaeton', ['drums', 'bass', 'chords', 'lead']), bars: 8, limiter: false, pads: busy });
    out.ref.push({ layers: 'all + pads every 8th', peakDb: +M.db(M.peak(jam.buffer)).toFixed(2), lufs: +M.lufs(jam.buffer).toFixed(1) });
    // Build-up and return (held 2 bars).
    const full = B.arrangement('reggaeton', ['drums', 'bass', 'chords', 'lead']);
    const drop = await R.renderOffline({ arr: full, bars: 8, limiter: false, build: { from: 3, release: 4 } });
    out.ref.push({ layers: 'all + build/return', peakDb: +M.db(M.peak(drop.buffer)).toFixed(2), lufs: +M.lufs(drop.buffer).toFixed(1) });

    // 3. Every style, full band and full band with build-up (pre-limiter and post).
    for (const g of GENRE_ORDER) {
      const a = B.arrangement(g, ['drums', 'bass', 'chords', 'lead']);
      const pre = await R.renderOffline({ arr: a, bars: 8, limiter: false, build: { from: 4, release: 5 } });
      const post = await R.renderOffline({ arr: a, bars: 8, limiter: true, build: { from: 4, release: 5 } });
      const plain = await R.renderOffline({ arr: a, bars: 4, limiter: false });
      out.genres[g] = {
        bpm: GENRES[g].bpm, swing: GENRES[g].swing,
        prePeakDb: +M.db(M.peak(pre.buffer)).toFixed(2),
        postPeakDb: +M.db(M.peak(post.buffer)).toFixed(2),
        lufs: +M.lufs(plain.buffer).toFixed(1),
      };
    }
    // Mixed styles (beat of one, harmony of another) stay under the limiter too.
    const mix = B.arrangement('reggaeton', ['drums', 'bass', 'chords', 'lead']);
    mix.drums.genre = 'house'; mix.bass.genre = 'synthwave'; mix.chords.genre = 'lofi'; mix.lead.genre = 'salsa';
    const mixed = await R.renderOffline({ arr: mix, bars: 8, limiter: false });
    out.genres['mixed'] = { prePeakDb: +M.db(M.peak(mixed.buffer)).toFixed(2), lufs: +M.lufs(mixed.buffer).toFixed(1) };

    // 4. Render timing: kick onsets vs the grid (drums only, limiter on, as live).
    const drums = await R.renderOffline({ arr: B.arrangement('reggaeton', ['drums']), bars: 8, limiter: true });
    const d = drums.buffer.getChannelData(0);
    const beats = drums.steps.filter((s) => s.step % 4 === 0).map((s) => s.time);
    const dev = beats.map((t) => M.onsetMs(d, drums.buffer.sampleRate, t, 0.01, 0.05));
    out.timing.kickOnsetMs = M.stats(dev);
    out.timing.beatTimes = beats.slice(0, 4);
    // Grid: every scheduled step at bar start + n * 16th (no swing in reggaeton).
    const sd = 60 / 94 / 4;
    out.timing.gridErrUs = Math.max(...drums.steps.map((s) => Math.abs(s.time - (0.1 + s.step * sd)) * 1e6));
    // Swing applied only where the style asks for it (lo-fi 0.22, house 0.08).
    for (const g of ['lofi', 'house', 'reggaeton']) {
      const rr = await R.renderOffline({ arr: B.arrangement(g, ['drums']), bars: 1, limiter: false });
      const s1 = rr.steps[1].time - rr.steps[0].time;
      const s2 = rr.steps[2].time - rr.steps[1].time;
      out.timing['swing_' + g] = +((s1 - s2) / (s1 + s2)).toFixed(3);
    }

    // 5. Registers: bass, chords and melody notes of the reference stay apart.
    const { chordNotes, bassRoot, melodyRoot } = await import(base + 'src/game/music.ts');
    const prog = GENRES.reggaeton.progression;
    out.registers = {
      bassMax: Math.max(...prog.map((p) => bassRoot(0, p) + 7)),
      chordMin: Math.min(...prog.flatMap((p) => chordNotes(0, p, false))),
      chordMax: Math.max(...prog.flatMap((p) => chordNotes(0, p, false))),
      melodyRootMin: Math.min(...prog.map((p) => melodyRoot(0, p))),
      chordSizes: [...new Set(GENRE_ORDER.flatMap((g) => GENRES[g].progression.map((p) => chordNotes(0, p, GENRES[g].sevenths).length)))],
    };

    // 6. Reference render as 16-bit WAV for listening.
    const ref = await R.renderOffline({ arr: full, bars: 8, limiter: true });
    out.wav = wav(ref.buffer);
    function wav(b) {
      const n = b.length, ch = 2, bytes = 44 + n * ch * 2;
      const v = new DataView(new ArrayBuffer(bytes));
      const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); v.setUint32(4, bytes - 8, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true);
      v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, b.sampleRate, true);
      v.setUint32(28, b.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
      w(36, 'data'); v.setUint32(40, n * ch * 2, true);
      const L = b.getChannelData(0), Rr = b.getChannelData(1);
      for (let i = 0; i < n; i++) {
        v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
        v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, Rr[i])) * 32767, true);
      }
      let s = '';
      const u = new Uint8Array(v.buffer);
      for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
      return btoa(s);
    }
    return out;
  });

  save('reference-8-bars.wav', Buffer.from(r.wav, 'base64'));
  delete r.wav;

  console.log('\n[offline] attack to -6 dB (ms) | level left 250 ms after gate (dB)');
  for (const k of Object.keys(r.attacks)) console.log(`  ${k.padEnd(18)} ${String(r.attacks[k]).padStart(6)}  ${String(r.tails[k]).padStart(7)}`);
  const slow = Object.entries(r.attacks).filter(([, v]) => v > 12);
  check('every instrument attack < 12 ms', slow.length === 0, slow.map(([k, v]) => `${k} ${v}`).join(', ') || `max ${Math.max(...Object.values(r.attacks)).toFixed(1)} ms`);
  const long = Object.entries(r.tails).filter(([k, v]) => !k.includes('crash') && !k.includes('ohat') && v > -40);
  check('tails below -40 dB 250 ms after the gate (except crash/open hat)', long.length === 0, long.map(([k, v]) => `${k} ${v}`).join(', ') || 'ok');

  console.log('\n[offline] reference mix (Reggaeton, 8 bars, before the limiter)');
  for (const x of r.ref) console.log(`  ${x.layers.padEnd(28)} peak ${String(x.peakDb).padStart(6)} dBFS   ${String(x.lufs).padStart(6)} LUFS`);
  const refMax = Math.max(...r.ref.map((x) => x.peakDb));
  check(`reference: every layer combination and the build-up peak below the limiter (${r.limitDb} dBFS)`, refMax <= r.limitDb, `max ${refMax} dBFS`);
  const fullLufs = r.ref.find((x) => x.layers === 'drums+bass+chords+lead').lufs;
  check('reference full band loudness between -20 and -13 LUFS', fullLufs >= -20 && fullLufs <= -13, `${fullLufs} LUFS`);
  const solo = Object.fromEntries(r.ref.filter((x) => x.layers.startsWith('solo')).map((x) => [x.layers.slice(5), x.lufs]));
  check('balance: drums loudest, chords and melody under the rhythm section', solo.drums >= solo.bass - 1 && solo.chords < solo.drums - 4 && solo.lead < solo.drums - 4, JSON.stringify(solo));

  console.log('\n[offline] all styles, full band + build-up');
  for (const [g, x] of Object.entries(r.genres)) console.log(`  ${g.padEnd(10)} ${JSON.stringify(x)}`);
  const gMax = Math.max(...Object.values(r.genres).map((x) => x.prePeakDb));
  check('all styles and a mixed band peak below the limiter before it', gMax <= r.limitDb, `max ${gMax} dBFS`);
  const postMax = Math.max(...Object.values(r.genres).filter((x) => x.postPeakDb !== undefined).map((x) => x.postPeakDb));
  check('output after the limiter never above -1 dBFS', postMax <= -1, `max ${postMax} dBFS`);

  console.log('\n[offline] timing', JSON.stringify(r.timing));
  check('offline grid error (scheduled step vs bar + n x 16th) < 1 us', r.timing.gridErrUs < 1, `${r.timing.gridErrUs.toFixed(3)} us`);
  check('offline kick audible onset 0..4 ms after the grid, spread < 0.2 ms', r.timing.kickOnsetMs.min >= -0.1 && r.timing.kickOnsetMs.max <= 4 && r.timing.kickOnsetMs.max - r.timing.kickOnsetMs.min < 0.2, `mean ${r.timing.kickOnsetMs.mean.toFixed(2)} ms, max ${r.timing.kickOnsetMs.max.toFixed(2)} ms`);
  check('swing per style (reggaeton 0, house 0.08, lo-fi 0.22)', r.timing.swing_reggaeton === 0 && r.timing.swing_house === 0.08 && r.timing.swing_lofi === 0.22, `${r.timing.swing_reggaeton} / ${r.timing.swing_house} / ${r.timing.swing_lofi}`);
  console.log('[offline] registers', JSON.stringify(r.registers));
  check('registers: bass below chords by 5+ semitones; max 3 chord notes', r.registers.bassMax <= r.registers.chordMin - 5 && Math.max(...r.registers.chordSizes) <= 3, JSON.stringify(r.registers));
  return r;
}
