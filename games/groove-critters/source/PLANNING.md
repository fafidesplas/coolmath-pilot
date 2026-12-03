# Groove Critters · Planning

Goal now: the basic groove is something you want to leave playing. No new instruments, styles or effects until a base is validated with people.

Inputs: Fafi's feedback (sounds bad, horrible sounds, UI not intuitive, notes sometimes off time) and the BS Hub review of 2026-11-23 (Eco, Dado, Combo; none of them heard the game, so their points were treated as a work plan, not as confirmed faults).

## 1. Timing: diagnosis and fix

Measured on the old prototype (commit 26285f8) with `tests/diag-old.mjs`, Chromium:

| Test | Old result | Conclusion |
|---|---|---|
| Notes scheduled in the past, idle and with 60 ms blocks every 100 ms | 0 | The audio clock and look-ahead idea were fine |
| Main thread stalls of 300 ms (look-ahead was 120 ms) | 26 notes late, up to 154 ms, in bursts | Cause 1: stalls longer than the look-ahead played notes late |
| Pad tapped on the heard beat, output latency 40 or 80 ms | Sound pushed a full 16th late (+160 ms) | Cause 2 (main): quantization judged on the audio clock, not on what the player hears |
| Pad, output latency 10 ms | +15 to +21 ms | Played immediately but off grid |
| Attack of the chord pad / accordion / flute (to -6 dB) | 207 / 16 / 25 ms; pad peak at 580 ms | Cause 3: slow attacks sound late even when scheduled right |

Changes (the audio clock was kept; the transport was rewritten around it):

- `transport.ts`: one transport for all layers, events scheduled 200 ms ahead against `AudioContext.currentTime`, woken by a worker timer and every frame. A step whose time has passed is skipped, never played late; more than a bar behind, the grid jumps by whole bars. Tempo and swing change only on bar lines.
- Pads: judged on heard time (`currentTime - outputLatency`). Early press: waits for the nearest 16th (max half a step). On time or late: plays at once. Never pushed to the next 16th.
- Every band change (join, leave, part, style, undo, compare, build-up) is applied on the next bar line.
- Visuals fire when the sound is heard (output latency included).
- Found and fixed during testing: the new transport first opened each bar ~30 times (once per timer wake-up), which stacked build-up risers; a sudden high-pass jump at the band's return peaked at +8.6 dBFS. Both now covered by tests.

## 2. Sound

- Reference mix built first: Reggaeton, 94 BPM, no swing, Am F C G, 8 bars (`tests/out/reference-8-bars.wav` after `npm test`).
  - Drums: short kick (~200 ms) with small click; snare with tonal body plus darker noise; hats high-passed with the top rolled off; velocities per hit (louder off-beat hats, accented dembow).
  - Bass: on the kick, stops before the next kick, fifth as pickup before the chord change. Register A1-G#2. No sidechain.
  - Chords: three-note triads in G3-A4, voice-led; gate closes 30 ms before the next step.
  - Melody: call and answer with rests, written as chord tones relative to the current chord.
- Then the other five styles were ported to the same instruments and rules. Swing is per style (House 0.08, Lo-fi 0.22, others 0).
- All attacks under 12 ms; tails below -40 dB 250 ms after the gate.
- Mix lives in bus trims. Small dark room only on chords and melody. Peak limiter without look-ahead (linear below -1.5 dBFS) as protection only; tests require the mix to stay below it.
- Removed: delay, long reverb, sound swapping, 13 jam voices.

## 3. Interface

- Start screen: one button, "Start your band". The reference beat + bass starts at once.
- Keys and Pip are offered ("Who joins next?"). One control per critter: tap to add, tap again to change part; small cross to remove.
- Immediate confirmation on every tap (press animation, "Joining" / "Switching" / "Leaving", dashed ring on stage) and a consistent wait signal: beat dots counting down to the bar line, then a short flash when it lands. Pads answer now: a different response on purpose.
- Undo and Compare (A/B with the mix before the last change).
- Removed from the first experience: HYPE, score, combos, goals, stars, unlocks, random events, key changes.
- Build-up is a gesture: hold to build (bass and melody drop out, filter sweep, snare roll), let go and the band returns on the next bar. Shown only with 3+ critters; no meter to fill.
- Advanced view ("More"): layer names, per-critter style, whole-band style, a note on quantization and harmony.

## 4. Hypotheses and how to test them

| Change | Hypothesis | Automated check (done) | With people (pending) |
|---|---|---|---|
| Transport skips late steps | No more late bursts under load | 0 late notes idle, 60 ms blocks, CPU x6, 300 ms stalls, 6 s freeze | Play on a low-end Chromebook / Android, tab switching |
| Pads judged on heard time | Pads stop feeling a 16th late | Added delay after press 0.00 ms at 10/40/80/200 ms latency; early taps land on the beat | Wired vs Bluetooth headphones, tap along, ask "late?" |
| Fast attacks | Nothing "sounds late" by timbre | Max attack 9.9 ms | Blind listen to the auto sequence |
| Reference mix | Beat + bass is pleasant on its own | Levels and balance below | Time until a mix the player wants to keep |
| Bar-line changes + countdown | Player understands when a change enters | UI shows pending at once (e2e) | Can the player say what changed and when? |
| No HYPE, build-up as gesture | Players compose by ear, not to fill a bar | Build lasts exactly the held bars | Compare a version without build-up vs build-up only (variant not built yet) |

## 5. Test results (last run, `npm test`)

79/79 checks passed (offline 11, live 29, e2e 39) plus build and emoji scan.

- Live timing, real AudioContext, full band: 0 late notes in all conditions; grid deviation 0.000 ms; notes scheduled 190-196 ms ahead (median); 3 steps skipped with 300 ms stalls; 2 whole-bar resyncs after a 6 s freeze.
- Live capture vs offline render (kick onset vs grid): offline 2.76 ms mean, live 2.75 ms, live under load 2.76 ms (max 2.88). The ~2.7 ms is the kick's own attack.
- Visuals: within 9.8 ms of the heard sound idle (p95), never early; 62 ms under 60 ms blocks.
- Pause/resume and style change: bar lines continuous (error < 0.00001 ms), new tempo starts exactly on the bar line.
- Levels, before the limiter (threshold -1.5 dBFS): reference beat -5.9 dBFS / -22.6 LUFS; full band -2.7 dBFS / -19.5 LUFS; with pads every 8th -1.8 dBFS; with build-up and return -2.7 dBFS. All six styles with build-up -1.8 to -4.6 dBFS, -18.9 to -21.5 LUFS. The limiter never acts.
- Solo balance (LUFS): drums -22.6, bass -24.7, melody -27.1, chords -28.7.
- E2E on desktop Chromium, Android emulation (Chromium) and iPhone emulation (WebKit): flow, layout and no console errors. Found and fixed a touch "ghost click" that re-added a critter right after removing it.

## 6. Pending

- Nobody has listened to the new mix yet. First check: Fafi listens to the reference WAV and the game with wired headphones or speakers; Bluetooth as a separate condition.
- Real devices (iOS Safari, Android Chrome, Chromebook). Tests used emulation.
- Optional comparison: a small drum kit from clearly licensed samples vs the synth kit, same patterns and levels.
- Five-minute first session without help, beginners and Fafi: first sound, first groove they like, actions they do not understand, when they would quit; time to a mix they want to keep; changes they can explain; taps with no perceived answer.
- Only after that: more parts per critter, style mixing rules, build-up tuning.

## 7. Not now

More instruments, styles or effects; general reverb or compression; a louder drop to compensate; random timing humanization; touching the audio clock without a measured fault.
