# Cable Calm — game brief

> Untangle the mess, plug every cable into its matching port and light every LED.

**Rank:** Prototype · **Genre:** Cozy job simulator · **Art family:** Procedural flat (own, no asset files) · **Audience habit:** Play at the desk

@../../STANDARDS.md
@../../PHASES.md

Snapshot of the standalone repo [coolmath-cable-tidy](https://github.com/fafidesplas/coolmath-cable-tidy), commit `9863264` (main), brought in 2026-12-02. That repo stays the place where it is developed.

## How it plays
A satisfying tidy-tech job simulator. Drag each plug to the port with the same color and symbol. Cables behave like real rope (Verlet physics: they hang, snag, go taut and cross), so you tame them with zip ties, velcro, spiral wrap, reels, a comb, a label maker, hooks and slotted duct. Seven jobs, from a home router to a datacenter. Power on, compare the before and after photos and earn 1 to 3 stars. Colorblind-safe palette with symbols and shaped LEDs. Mouse and touch.

## Controls
- **Drag** a plug or a cable; release near a port to plug in (or swap a wrong plug out).
- **Number keys** or click pick a tool; `Esc` goes back to the hand.
- **Click:** zip tie, velcro, reel, label. **Press and drag:** comb, spiral, duster, driver. **Click a yellow ring** to flick a crossing loose.
- Add `?all` to the URL to unlock every job for review.

## What is in this folder
- `index.html`, `assets/`: production build (Vite, relative paths) for GitHub Pages.
- `source/`: full project source and tests (`npm ci`, `npm run dev`, `npm run test:physics`, `test:tangle`, `test:tools`, `test:colors`). Built with `vite build --base=./`.
- No third-party assets. See `assets/CREDITS.md`.

## Gaps against STANDARDS.md
Brought in as is; shell, saving format and analytics not yet checked against the done checklist. No GDD yet.
