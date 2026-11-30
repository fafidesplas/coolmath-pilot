# Hop Race sound files

Put sound-effect mp3s here and music mp3s in `../music/`. Then type the file name in the slot's `file` in `src/audio.js` (`HR_SOUNDS`, or `HR_MUSIC` for music). A slot with no file keeps its synth sound, so the game always has sound.

- **Format:** mp3. Short and mono is enough for effects.
- **Names:** every file name must be unique across `sfx/` and `music/`, because the release build puts them in one folder.
- **Variants:** a list, such as `file: ['land1.mp3', 'land2.mp3']`, picks one at random each time.
- **Loudness:** use the slot's `volume` (and `pitch`) to match a pack sound to the others.
- **One file for two slots:** if a pack sound covers a pair (gate press and chime, or splash and sizzle), set the other slot to `file: false` so the synth doesn't play on top of it.
- **Credits:** add the pack and its license to `CREDITS.md` in the game folder.
- **Check:** serve the game over HTTP (files don't load from `file://`), then run `hrAudioReport()` in the console. Add `?synth` to the URL to hear the old synth sounds.
- **Release:** `npm run build` adds every mp3 in these folders to `build.json` before it builds.

## Slots

| Slot | Plays when | File |
|---|---|---|
| `charge` | Ticks while charging; pitch rises with power (Leap) | |
| `jump` | Jumping (Hop, Leap) | |
| `land` | Landing on a floor | |
| `wallThunk` | Bumping into a wall; louder and lower on hard hits | |
| `goo` | Landing on a sticky floor | |
| `splash` | Touching a pit's pool (with `sizzle`) | |
| `sizzle` | Steam hiss, about 0.5 s, with `splash` | |
| `fall` | Sent back to the start (pit or fall) | |
| `finish` | Reaching the flag | |
| `rocketFire` | Rocket: firing | |
| `rocketBoom` | Rocket: the blast | |
| `hookFire` | Grapple: firing the hook | |
| `hookStick` | Grapple: the hook sticks | |
| `armStrike` | Climb: the head strikes a surface hard | |
| `cupStick` | Climb: the suction cup sticks (played low) | |
| `blockBreak` | A breakable block breaks | |
| `gatePress` | A gate button is pressed (with `gateChime`) | |
| `gateChime` | Chime with the gate button | |
| `melt`, `evaporate`, `freeze` | Phase (rejected world, still in the code) | |
| `countdown` | Versus: 3, 2, 1 | |
| `countGo` | Versus: GO | |
| `newBest` | A new best time | |
| `coin` | Coins pop in (medal coins, reward ads) | |
| `uiClick` | Pressing any button | |
| `uiMove` | Moving the store cursor with the keys | |
| `music` (`HR_MUSIC`) | Loops on every screen while Music is on (off by default) | |
