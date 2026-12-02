# Turn Ball Pixel — game brief

> The same turn-based street hoops as Turn Ball, drawn in pixel art, with a Fire meter, signature specials, combos and a league.

**Rank:** Prototype · **Genre:** Turn-based sports strategy · **Art family:** Pixel art (licensed third-party pack) · **Audience habit:** Play at the desk

@../../STANDARDS.md
@../../PHASES.md

**This folder holds no game build and no art.** `index.html` is a launcher that opens the Pixel edition where it is already published: https://fafidesplas.github.io/coolmath-turn-ball/pixel/ (source and development in [coolmath-turn-ball](https://github.com/fafidesplas/coolmath-turn-ball), branch `main`, includes commit `76b872f`, "readable court, no teleports, defensive duels in three beats").

Why: the sprites come from *Basketball Asset Pack - Hoops in Pixel* (n3cloud, itch.io), a paid pack whose license forbids redistributing the raw assets, sprite sheets or source files, even modified. That repo keeps the art encrypted and only its own Pages build unseals it with a repository secret. coolmath-pilot is public and has no such step, so copying the build here would publish the art. See `assets/CREDITS.md`.

## How it plays
Same rules and odds as the 3D edition (see `games/turn-ball/CLAUDE.md`), on a top-down pixel court with side-view animated players. On top of that:
- **Fire meter:** each team fills up to 4 flames by winning duels; a full meter unlocks one signature special per possession (a stronger, riskier move with one counter stance).
- **Duels in three beats:** anticipation (everyone in place, the attacker's route shown), action, and a short hold on the decisive moment. After every duel a card says whose move won and why.
- **Combos** between two or three players (alley-oop, pick and roll, give and go, kick-out, backdoor...), a league of rival teams, and a step-by-step coach for the first attack and defense.
- The published build also has a mode menu (`/menu/`): 1v1 Timing and Dice duels, Cards, and the 5v5 Playbook.
- Accessibility: nothing reads by color alone; "FX low" (default with reduced motion) removes slow motion, zoom, shake and flashes.

## Controls
Same as Turn Ball: click or tap to preview and confirm; keys `S` `P` `D` `C`, `Q` `W` `E` `R`, `1-9`, `Enter`, `Esc`.

## Gaps against STANDARDS.md
A launcher, not a build: when the published site is unavailable, the game does not load here. No GDD yet.
