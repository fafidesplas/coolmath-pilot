# Hop Race — game brief

> Two players, one key each: hold to charge, release to hop, first to the flag wins.

![How Hop Race plays](mechanic.svg)

**Rank:** Prototype · **Genre:** One-button race · **Art family:** Two-tone Minimal · **Audience habit:** Coolmath nostalgia (fans of two-players-one-keyboard games)

@../../STANDARDS.md
@../../PHASES.md

## Why it works for Coolmath
Each player has exactly one key, so anyone can pick it up in seconds and two kids can share one keyboard. Timing the charge and the sweeping aim is the whole skill, and a race is over in under a minute, so "one more" comes easily. The game is a set of modes that each give the one button a different meaning (hop, rocket, grappling hook, turn to sand), which keeps it fresh.

## Core loop
Pick a mode on the menu → both players start side by side on the left → hold your key to charge, release to act → cross pits and walls to the flag on the right → the first player to finish wins the round and gets a point → press A or L to race again, M for the menu. A round lasts about 20–60 s **[confirm]**.

## Mechanics
As built in `game.js`. P1 holds `A`, P2 holds `L`. Falling below the screen puts you back where you last stood.
- **Classic:** you move only by jumping. While you hold, power charges (full in 1.1 s) and the aim angle sweeps up and down between 18° and 80°; a dotted arc and an arrow show the jump. Release to jump. Walls bounce you back. Land grounded past the flag line to win.
- **Wall Jump:** same hop, but hitting a wall mid-air makes you cling, slide slowly down, and turn away from it; charge and jump off again. One hanging wall to duck under, one tall wall to climb by zigzagging.
- **Rocket Jump:** a launcher spins around you all the time. Press to fire a rocket; its blast shoves anyone nearby away from it (including you), and each shot reverses the spin (the prototype; the current game always spins clockwise, GDD §3.3). Shoot the red ceiling button to lift a gate, then drop down the shaft to the flag. Rockets also knock the other player around.
- **Grappling Hook:** the same spinning launcher fires a hook. Press to fire, hold to reel in toward where it stuck, release to cut loose and keep your speed. Pillars hang from the ceiling over a pit.
- **Flow:** you are a square of 49 sand grains on tilted slabs. Hold to crumble into sand that pours downhill; release to pack the grains back into a (smaller) square. Grains that fall off are lost; under 12 left and you respawn. At least 40 grains must touch the flag to win.
- **Flow 2:** the flag hangs from a sloping ceiling. Drop into the fire pit as sand to turn into gas that rises and slides up the ceiling to it. Press while gas to condense and fall as sand; let go to condense through liquid back into a solid square.
- **Hidden modes:** *Rocket Jump (pits)* and *Orbit* (concentric rings with rotating exits; hidden because it was dizzying) are still in the code with `hidden: true`.

## Controls
Keyboard only today.
- **In a race:** P1 `A`, P2 `L`. Hold or press depends on the mode (shown under each player's score).
- **Menu:** Up/Down and Enter, Space, A or L to start; number keys jump straight to a mode. `M` returns to the menu from anywhere; A, L or Space races again after a win.
- No mouse, touch, pause, settings or solo mode.

## Progression and content (what exists now)
- Six modes in the menu, each one fixed level: Classic, Wall Jump, Rocket Jump, Grappling Hook, Flow, Flow 2.
- A win counter per player for the session. No levels list, stars, unlocks or saved progress.

## Retention
- **Exists:** quick rematches, a running score between two players, several modes that reinterpret the one button.
- **Ideas [confirm]:** several levels per mode; a solo mode against a ghost or a timer with stars; best times saved per level; best-of-N matches.

## Art direction (current look)
Close to Night Neon: dark navy-purple background with faint stars, dark purple platforms with a cyan top edge. Players are flat squares with a light inner square and a black eye (P1 blue, P2 orange) plus a fading trail and squash-and-stretch. Yellow pennant flag with a checker line. Dotted aim arcs, power bars, particle puffs on landing, explosion rings and screen shake for rockets, sand/gas/liquid grains drawn as circles in Flow. Everything is drawn with engine primitives; no image files.

## Audio
Synthesized ZzFX effects through `SoundGenerator` in `templates/gameFx.js`: jump, land, fall, charge ticks (pitch rises with power), rocket fire, explosion, win jingle. No music, no mute toggle.

## GameAnalytics
Wired to the GameAnalytics JS SDK (GDD §11); sends once the game key and secret are in `HR_GA` (`src/config.js`). Besides the core events:
- Extra events: `mode:<name>` on start, `race:winner` (P1/P2) with round time, `player:respawn` per mode.
- Question to answer: which modes do pairs play most, and how long does a round take in each?

## Scope
- **v1 [confirm]:** pick which modes ship (keep, cut or merge), a few levels per mode, the full game shell, saving and GameAnalytics per `STANDARDS.md`, and a decision on solo play.
- **Later:** more modes built on the same one-button idea.

## Risks and open questions
Gaps against `STANDARDS.md` and decisions for the GDD:
- **Two players only:** there is no solo mode or AI. Many Coolmath players are alone at the desk. **[confirm]**
- **Engine and build:** LittleJS (`dist/littlejs.js`, about 650 KB unminified) plus `templates/gameFx.js`, against "no build step, no frameworks unless the brief says so". It runs from `index.html` without building; `build.mjs` is an optional minify-and-zip step. Keep LittleJS (and say so in the GDD) or port. **[confirm]**
- **Input:** keyboard only, with P1 and P2 on fixed keys. Standards want mouse/trackpad first and touch through Pointer Events; two-player one-button could map to the two halves of a touch screen. **[confirm]**
- **Shell:** the menu is a mode list; no title, settings, sound toggles, pause, restart button, stars or Next button.
- **Saving and testing hook:** nothing is saved; no GameAnalytics; no `window.game`.
- **Debug leftovers:** `RC_SAND.debug` is on, so grain counts show above players in Flow.
- **Focus:** six very different modes is a lot for one game. Decide whether Hop Race is one mode done deep or a party pack. **[confirm]**
- **Canvas:** world view is 42×23 units scaled to fit; check letterboxing from 800×450 to 1920×1080 and pausing on a hidden tab. **[confirm]**
- **Fairness:** P2 starts 1.4 units to the right of P1 on the same ground; check no mode gives one side an edge.

## Definition of done
`STANDARDS.md` checklist, plus: every shipped level is winnable in each mode by both players; P1 and P2 are told apart by more than color.

## Working on the code
- **GDD file:** `GDD.md` is a symlink to `canvas/documents/gdd.md`, the OhMyGame canvas main design document. Edit the target path; never use `sed -i` or other tools that replace the file, because they turn the link into a separate copy.
- **Run:** open `index.html` directly, or serve the folder (`python3 -m http.server`) and load `http://localhost:8000`. Prefer HTTP when driving it from an agent browser; `file://` previews can render only a static snapshot.
- **Syntax check:** `for f in src/*.js src/modes/*.js levels/*.js; do node --check $f; done` (there is no test suite or linter).
- **Release zip (only when shipping):** copy `littlejs.release.js` from the LittleJS plugin's `dist/` into `./dist/`, then `npm install && npm run build`. Output is `build/index.html` plus `hopRace.zip` (both gitignored). Confirm the build log says it used the release engine, not the debug one. `build.json` lists the sources in the same order as `index.html`; keep the two in sync, except `tools/editor.js` and `tools/debug.js`, which only `index.html` loads so release builds leave them out.
- **Sounds:** every sound is a named slot in `HR_SOUNDS` (`src/audio.js`), played as `hrSfx.<slot>.play(pos, volume, pitch)`. A slot plays its mp3 from `assets/sfx/` once loaded, and its ZzFX synth when it has no file or the file fails (always on `file://`). Music is `HR_MUSIC` (`assets/music/`), on the Music setting, paused during ads and on a hidden tab. `assets/sfx/README.md` lists the slots; `hrAudioReport()` in the console shows file or synth per slot; `?synth` forces the synth. `npm run build` runs `tools/sync-audio.mjs` first, which lists every mp3 in those folders in `build.json` data. Credit packs in `CREDITS.md`.
- **Level editor (debug only):** press `E` on any screen (or open `index.html?edit=hop-07`). Drag to move, drag an edge to resize, drag on empty space for a new solid; `E` play-tests from the start (`Shift+E` from the mouse) and `E` comes back; keys are listed in its panel. `M` makes a solid move (every mode): drag its see-through ghost to set where it turns back. **Save** (`⌘S`) writes `levels/<world>.js` in place through Chrome's file access (pick the `hop-race` or `levels` folder once): only edited levels change, comments are kept, and Climb's `...hrClimbTeeth(...)` stays one line unless a tooth is edited. If Save can't write (for example in a cross-origin iframe), a modal shows the edited levels as code, with Copy buttons for the whole patched file and for each level; **Code** opens it at any time, and **Mark as saved** clears the unsaved marks after you paste by hand. **Check** runs `tools/hop-bot.js` on a Hop level and marks its route and dead ends. `hrEditor.selfTest()` in the console (over HTTP) checks that rewriting every level reproduces its file. The game's hooks are `window.hrEditor?.` calls and `hrEditDef` in `src/main.js`, so without the script they do nothing.
- **Debug panel (debug only):** type `debug` on any screen to open or close `tools/debug.js` (top left). It tunes the player size (`HR_PSIZE`, 0.4 to 2 u) live while you play, and shows how tall the player is on screen. Its Rocket section tunes every `HR_ROCKET` value (gravity, aim turn speed, rocket speed, cooldown, recoil, blast, friction, bounce); "Copy values" copies the whole block, comments included, to paste over it in `src/modes/rocket.js`. Its Pits section tunes `HR_SINK` (how long and how fast a player sinks in a boiling pit before going back to the start); its "Copy values" gives the block for `src/player.js`. Nothing is saved; a reload goes back to the defaults in the code. Like the editor, only `index.html` loads it. The E in "debug" does not open the editor.
- **Playtest build (debug only):** open `index.html?playtest` (`tools/playtest.js`, loaded only by `index.html`). Title with only Play 1P (all live levels in order, Hop to Climb) and Play 2P (3 rounds on random levels of different worlds); Skip Level in the pause menu (Play 1P); fresh save every load, no coins, ads, Levels button, ghost or editor. It replaces functions of `src/save.js`, `src/cmg.js` and `src/ui.js`, so it loads after them and before `src/main.js`.
- **Level overview (debug only):** open `tools/levels.html` for a thumbnail of every level, world by world in game order, with Solo and Versus apart, drafts and hidden worlds included (a checkbox hides them). The thumbnails are drawn by the game's own `hrDrawLevel` and friends, so they match the game; click one to open it in the editor. It loads the same `src/` and `levels/` scripts as `index.html` except `ui.js`, `cmg.js`, `store.js`, `medals.js` and `main.js`, so the engine never starts; when a new script is added to `index.html` that the render code needs, add it here too. Reload after editing a level file.
- **Built-in ghosts (debug tool):** `levels/ghosts.js` is generated, don't edit it. After changing a Hop or Leap level or their physics, serve the game, then in the console `await import('./tools/ghost-gen.js'); await hrMakeGhosts()`; it copies the new file to the clipboard (and returns it) to paste over `levels/ghosts.js`.
- **Layout:** classic scripts (not ES modules, so `file://` works), loaded in order by `index.html`. All globals are prefixed `hr` / `HR_` to avoid colliding with LittleJS globals.
  - `src/config.js` palette, `HR_WORLDS`, `HR_LEVELS`, `isUnlocked()` · `src/save.js` · `src/analytics.js` (GameAnalytics SDK, GDD §11) · `src/audio.js` · `src/input.js` · `src/camera.js` · `src/level.js` · `src/player.js` · `src/ghost.js` · `src/render.js` · `src/hats.js` (hat art) · `src/store.js` (cosmetics store) · `src/medals.js` (medals and the coins they pay) · `src/cmg.js` (Coolmath SDK: game events, midrolls) · `src/ui.js` · `src/main.js`
  - `src/modes/<world>.js` adds `HR_MODES.<world> = {reset(p), step(p, input), draw(p)}`. Input is `{down, pressed, released}`; modes never read devices.
  - `levels/<world>.js` adds `HR_LEVELS.<world> = [...]` in the GDD §6 format.
- **State machine:** `hrScreen` is `title | levels | settings | store | playing | paused | complete | round | match`. `hrStartLevel(world, index, versus)` loads and starts a level. Each screen lists its buttons in `hrUiButtons()`, which drives hit tests, keyboard focus and drawing.
- **Testing hook:** `window.game` (`screen`, `level`, `mode`, `versus`, `score`, `start(levelId, versus)`, `restart()`, `win()`). For frame-exact tests, set `hrGo('title')` so the engine stops stepping players, then call `hrPlayerStep(p, {down, pressed, released})` yourself.
- **Prototype:** `prototype/index.html` + `prototype/game.js` is the original six-mode game, kept as the tuning reference until Rocket, Grapple and Phase are ported (phase 3). Don't add features to it. The Hop port matched it frame for frame (Classic and Wall Jump levels at size 42, same inputs).
- **Vendored:** `dist/littlejs.js`, `build.mjs` and `templates/` come from the LittleJS plugin (`linguist-vendored` in `.gitattributes`). Don't edit or review them.
- **LittleJS gotchas:** circle/ellipse sizes are diameters, `ParticleEmitter` speed is per frame, `Color.scale(scale, alphaScale)` scales alpha separately; `keyIsDown`/`keyWasPressed` take `KeyboardEvent.code` strings (`'KeyA'`). WebGL is off (`setGLEnable(false)`) so world, HUD and menus draw in call order on one 2D canvas; screen-space polygons are y up while screen-space rects and text are y down.

## Prototype status
Began in its own repo (onebutton-twoplayer-game) and was moved here with its git history. The prototype is playable from `prototype/index.html`. `GDD.md` is Approved (2026-10-21) and is the source of truth for the design; the sections above describe the prototype as it was built.

## How to start
Phase 2 (vertical slice) of `../../PHASES.md`: Hop levels 1–3 with the full shell, as `GDD.md` §13 describes. Check `DEVLOG.md` for where it stands.
