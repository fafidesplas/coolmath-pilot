# Turn Ball — game brief

> Turn-based street hoops, one move at a time: every possession is a short chain of decisions with the exact odds shown first. A 3D edition, a pixel-art edition and several duel and playbook modes.

**Rank:** Prototype · **Genre:** Turn-based sports strategy · **Art family:** Low-poly 3D (own) and Pixel art (licensed third-party pack) · **Audience habit:** Play at the desk

@../../STANDARDS.md
@../../PHASES.md

Snapshot of the standalone repo [coolmath-turn-ball](https://github.com/fafidesplas/coolmath-turn-ball), `main` at `dd3f588` (includes `76b872f`, the Pixel readability round), brought in 2026-12-02. That repo stays the place where Turn Ball is developed. The folder opens on the **mode menu**.

## Modes
All of them run from this folder; paths are relative to `games/turn-ball/`.

| Mode | Path | What it is |
|---|---|---|
| Menu | `menu/` (and `index.html`, which redirects to it) | Picks a version or mode |
| Classic 3D | `classic/` | The original 3x3 game in 3D |
| Pixel 3x3 | `pixel/` | Same rules and odds in pixel art, with Fire meter, signature specials, combos and a league |
| 1v1 Timing | `1v1/?mode=timing` | Pick a move, then pull it off with a well-timed press |
| 1v1 Dice | `1v1/?mode=dice` | Same duel, every move rolled with its odds |
| Cards | `cards/` | Both hands face up: a move card against a stance card |
| Playbook 5v5 | `5v5/` | Coach a five: call plays, pick the read at the key moment |
| Animation viewer | `anims/` | Every animation of the sprite pack |

In the upstream repo the classic 3D game is the site root. Here the root is the menu and the 3D game moved to `classic/`, so the dashboard opens on the menu. Two links were changed in `source/` for that (the menu's "3D 3x3" entry and the Pixel edition's "Classic 3D version" link).

## How it plays
Every possession is a chain of decisions: shoot, pass, drive with the ball, or run a play. Each move comes in techniques the players learn as they level up. The defense picks a stance (press, give space, deny the pass) and a defensive technique at the same time, without seeing the attack's move. Selecting an option previews it: the route or shot is drawn on the court with the exact odds the game uses. Then the play runs and one line says why it went that way. No timers, no walls of text.

## Controls
- **Attack:** pick Shoot, Pass, Drive or Play, then a technique. Selecting previews, selecting again (or GO) plays it.
- **Defense:** pick Press, Give space or Deny pass, then a defensive technique, then GO.
- **Desktop:** hover previews, click confirms. Keys `S` `P` `D` `C` for the actions, `Q` `W` `E` `R` for techniques, `1-9` for targets, `Enter` confirms, `Esc` goes back.
- **Touch:** tap to preview, tap again or GO to confirm.

## What is in this folder
- `index.html`, `menu/`, `classic/`, `pixel/`, `1v1/`, `cards/`, `5v5/`, `anims/`, `assets/`: the production build of every mode (Vite, relative paths, no build step needed in the Pages workflow).
- `source/`: full project source (TypeScript, Three.js, Vite). `npm ci && npm run dev` runs it. This folder was built with `npm run art:unseal` first, then `vite build -c vite.pilot.config.ts`.
- `assets/atlas-*.png` and `atlas-*.json`: the pixel atlas used by every pixel mode. **Licensed art, see below.**

## Art license (read before sharing)
The pixel modes use *Basketball Asset Pack - Hoops in Pixel* by Josee (n3cloud, itch.io, paid). The license allows using the art in a game, but not redistributing the raw assets, sprite sheets or source files, even modified, and not using them to train AI/ML models. Upstream keeps the atlas encrypted in git (`source/tools/pixel-art/art.sealed`) and unseals it only inside its own Pages build. This folder contains the unsealed atlas inside the build (`assets/atlas-*`), in a public repo: **Fafi accepted that risk on 2026-12-02 on the condition that this is not shown to anyone outside the team.** If that changes, remove `assets/atlas-*` and the pixel modes, or move the build to a private repo. See `assets/CREDITS.md`.

## Gaps against STANDARDS.md
Brought in as is; not yet checked against the done checklist (shell, saving format, analytics). No GDD yet: next step is phase 1.
