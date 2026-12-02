# Turn Ball — devlog

## 2026-12-02 — Every mode, with the pixel art, in coolmath-pilot
- Added the mode menu, the classic 3D game (now at `classic/`), the Pixel edition, 1v1 Timing and Dice, Cards, the 5v5 Playbook and the animation viewer, all built from coolmath-turn-ball `main` at `dd3f588`. Replaces the first version of this folder (3D only) and the `turn-ball-pixel` launcher.
- The pixel atlas is unsealed with the upstream script and ships inside the build (`assets/atlas-*`). The pilot workflow and secrets are untouched: this repo commits builds, like the other games.
- The folder root redirects to `menu/`; the menu's 3D link and the Pixel edition's "Classic 3D version" link point to `classic/`.
- Next: phase 1, a GDD for what is built.

## 2026-12-02 — Into coolmath-pilot
- First import: 3D classic only, with a separate launcher folder for the Pixel edition.
