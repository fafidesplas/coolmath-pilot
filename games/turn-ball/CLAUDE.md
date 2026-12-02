# Turn Ball — game brief

> 3x3 street hoops in 3D, one move at a time: every possession is a short chain of decisions with exact odds shown first.

**Rank:** Prototype · **Genre:** Turn-based sports strategy · **Art family:** Low-poly 3D (own, procedural) · **Audience habit:** Play at the desk

@../../STANDARDS.md
@../../PHASES.md

This folder is the **classic 3D edition** of Turn Ball. The pixel-art edition is `games/turn-ball-pixel/`. Both come from the standalone repo [coolmath-turn-ball](https://github.com/fafidesplas/coolmath-turn-ball), which stays the place where Turn Ball is developed; this folder is a snapshot of it. Brought in from commit `dd3f588` (main), 2026-12-02.

## How it plays
Every possession is a chain of decisions: shoot, pass, drive with the ball, or run a play. Each move comes in techniques the players learn as they level up (jump shot, bank shot, fadeaway, layup; bounce pass, lob, no-look; crossover, hesitation, spin, step-back; cut, backdoor, screen, pick and roll, give and go). The defense picks a stance (press, give space, deny the pass) and a defensive technique at the same time, without seeing the attack's move. Selecting an option previews it: the route or shot is drawn on the court with the exact odds the game uses. Then the play runs and one line says why it went that way. No timers, no walls of text.

## Controls
- **Attack:** pick Shoot, Pass, Drive or Play, then a technique. Selecting previews, selecting again (or GO) plays it.
- **Defense:** pick Press, Give space or Deny pass, then a defensive technique, then GO.
- **Desktop:** hover previews, click confirms. Keys `S` `P` `D` `C` for the actions, `Q` `W` `E` `R` for techniques, `1-9` for targets, `Enter` confirms, `Esc` goes back.
- **Touch:** tap to preview, tap again or GO to confirm.
- The first match has a short guided tutorial (replayable from Help).

## What is in this folder
- `index.html`, `assets/`: the production build of the 3D game, ready for GitHub Pages (relative paths, no build step needed here).
- `source/`: the full project source (TypeScript, Three.js, Vite). `npm ci && npm run dev` runs it. Build used for this folder: `vite build -c vite.pilot.config.ts` with `base: './'` (only the 3D entry).
- `source/` also holds the code of the Pixel edition and the other pixel modes (1v1 duels, cards, 5v5 playbook, animation viewer). They are **not built here**: they need a licensed art pack that may not be redistributed. See `assets/CREDITS.md`.

## Gaps against STANDARDS.md
Brought in as is; not yet checked against the done checklist (shell, saving format, analytics). No GDD yet: next step is phase 1.
