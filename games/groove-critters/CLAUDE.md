# Groove Critters — game brief

> Start a band of critters and shape a groove that sounds good. No music knowledge needed.

**Rank:** Prototype · **Genre:** Music maker · **Art family:** Procedural 2D critters (own) · **Audience habit:** Play at the desk

@../../STANDARDS.md
@../../PHASES.md

Snapshot of the standalone repo [coolmath-music-maker](https://github.com/fafidesplas/coolmath-music-maker), commit `279a3df` (main, "fix timing causes, rebuild sound and onboarding"), brought in 2026-12-02. That repo stays the place where it is developed. Work that was still uncommitted there on that day (a sample-pack sound rebuild) is **not** in this snapshot.

## How it plays
- A short reference groove (Reggaeton, beat and bass) starts at once. Two more critters are offered; one tap adds a critter, another changes its part, the small cross removes it.
- Every change enters on the next bar line; the card confirms the tap at once and counts the beats left.
- **Undo** and **Compare** (listen to the mix before your last change).
- With three or more critters: jam pads (play now, or snap to the nearest 16th when you are a little early) and **Hold to build up** (let go and the band returns on the next bar).
- **More** opens the advanced view: layer names and six styles (Reggaeton, House, Lo-fi, Cumbia, Synthwave, Salsa).

## Controls
`1-4` critter, `Shift+1-4` remove, `Z X C V B N M ,` jam pads, hold `Space` for the build-up, `U` undo, `C` compare, `P` pause, `A` advanced view. Mouse and touch.

## What is in this folder
- `index.html`, `assets/`: production build (Vite, relative paths) for GitHub Pages. Sound needs a first tap or click (browser audio rules).
- `source/`: full project source and tests (`npm ci`, `npm run dev`, `npm test`; `PLANNING.md` has the hypotheses and test results). Built with `vite build --base=./`.
- All sound is synthesized and all art is drawn in code: no third-party assets. See `assets/CREDITS.md`.

## Gaps against STANDARDS.md
Brought in as is; not yet checked against the done checklist. No GDD yet.
