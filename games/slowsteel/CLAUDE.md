# Slowsteel — game brief

> A first-person medieval arena where time moves only when you move.

**Rank:** Prototype · **Genre:** Slow-motion first-person arena · **Art family:** Procedural low-poly 3D with CC0 animated knights · **Audience habit:** Play at the desk

@../../STANDARDS.md
@../../PHASES.md

Snapshot of the standalone repo [coolmath-slowmo-arena](https://github.com/fafidesplas/coolmath-slowmo-arena), commit `8cf5813` (main), brought in 2026-12-02. That repo stays the place where it is developed.

## How it plays
Stand still and the arrows hang in the air; walk and the world wakes up. Pick a first weapon (longsword, war hammer or bow). Every weapon breaks after a few uses, so the run is about taking the next one out of the air, off the ground or from a knight's hands. Knights drop what they carry, can be disarmed with a punch, and raise shields that you split with a hammer or stagger with a throw. Fire, frost and storm flasks lie around the yard: throw one for an elemental burst or break it over your weapon. Every few kills you choose one of three upgrades. Three hearts; when they are gone the run ends.

The game captures the mouse. Press `Esc` to get it back.

## Controls
| Action | Desktop | Mobile |
| --- | --- | --- |
| Move | WASD / arrows | Left-thumb joystick |
| Look | Mouse (pointer lock) | Drag on the right half |
| Attack / use | Left click | ATTACK |
| Throw what you hold | Right click (or F / Q) | THROW |
| Grab / swap / catch | E | GRAB |
| Choose an upgrade | 1 2 3 or click | tap |

## What is in this folder
- `index.html`, `assets/`, `anim/`: production build (Three.js, Vite, relative paths) for GitHub Pages. `anim/` holds the knight skeleton and clips.
- `source/`: full project source (`npm ci`, `npm run dev`). Built with `vite build --base=./`. `source/tools/build-anims.mjs` rebuilds `anim/` from the Quaternius pack (license file in `source/tools/src-assets/`).
- Sound is synthesized with Web Audio; geometry is procedural. The only external asset is the CC0 animation set. See `assets/CREDITS.md`.

## Gaps against STANDARDS.md
Brought in as is; not yet checked against the done checklist. Pointer lock inside the dashboard's player frame may need a click first. No GDD yet.
