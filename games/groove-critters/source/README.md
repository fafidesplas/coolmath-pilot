# Groove Critters · Coolmath Music Maker

Start a band of critters and shape a groove that sounds good. No music knowledge needed.

Play: https://fafidesplas.github.io/coolmath-music-maker/
Plan, hypotheses and test results: [PLANNING.md](./PLANNING.md)

## How it plays

- **Start your band**: a short reference groove (Reggaeton, beat + bass) starts at once.
- Two more critters are offered. One tap adds a critter; another tap changes its part; the small cross removes it.
- Every band change enters on the next bar line. The card confirms the tap at once and counts the beats left.
- **Undo** and **Compare** (listen to the mix before your last change).
- With three or more critters: jam pads (play now, or snap to the nearest 16th when you are a little early) and **Hold to build up** (let go and the band returns on the next bar).
- **More** opens the advanced view: layer names and styles (Reggaeton, House, Lo-fi, Cumbia, Synthwave, Salsa).

Keyboard: `1-4` critter, `Shift+1-4` remove, `Z X C V B N M ,` pads, hold `Space` build-up, `U` undo, `C` compare, `P` pause, `A` advanced.

## Run and test

Requires Node 20.19+ or 22.12+.

```bash
npm install
npx playwright install chromium webkit   # once, for the tests
npm run dev          # http://localhost:5173/coolmath-music-maker/
npm run build        # tsc + production build into dist/
npm test             # build, emoji scan, offline audio, live timing, e2e (desktop + mobile)
npm run test:audio   # offline + live audio suites only
```

Test output goes to `tests/out/` (report.json, screenshots, `reference-8-bars.wav`).

## Layout

```
src/audio/engine.ts       context, buses, room, peak limiter (same graph live and offline)
src/audio/transport.ts    look-ahead scheduler on the audio clock, one transport for all layers
src/audio/instruments.ts  synthesized drums, bass, chords, melody (no samples)
src/audio/render.ts       OfflineAudioContext render with the same transport and band code
src/game/music.ts         styles, patterns (velocity, chord-relative bass and melody), registers
src/game/band.ts          what plays on each step; changes applied on bar lines; build-up
src/game/game.ts          live game: undo/compare, pads, pause, visuals timed to what is heard
src/ui/stage.ts           canvas stage
src/main.ts               DOM and input
tests/                    offline.mjs, live.mjs, e2e.mjs, run.mjs, diag-old.mjs (old prototype)
```

Deploy: every push to `main` builds and publishes `dist/` to GitHub Pages (`.github/workflows/deploy.yml`).
