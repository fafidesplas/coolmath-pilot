# Hop Race — devlog

## 2026-12-02 — Level names in GA events
- Progression and medal events now end with the level's name, e.g. `Complete:world01:level08:Which Wall?` and `medal:silver:world02:level11:Rapid Fire` (`hrGaName` in `src/analytics.js`). The id stays first, so data still groups by level and a rename only changes the last part. Characters GA rejects are dropped; no usable name sends the id alone.
- Checked in Chrome: all 38 levels pass the SDK's own progression and design id validators.
- Next: once keys are in, check with `?ga` whether the dashboard can sum a level across names. Rename placeholders before release: `climb-04` "New Level", `rocket-12` "Sticky Situation copy".

## 2026-12-02 — GA level ids from the level's own id
- GA level ids came from a level's place in the visible list, so inserting, deleting, reordering or drafting a level changed which level an id meant. They now come from the level's `id`: `hop-05` is always `world01:level05` (`hrGaLevel`, `hrGaWhere` in `src/analytics.js`). Rule: never reuse a deleted level's id.
- `medal:<medal>` now names the level in the event id (`medal:gold:world02:level11`) instead of sending the Coolmath level number as the value, which overlapped between worlds (Hop 11 and Rocket 1 were both 11).
- Checked in Chrome: Rocket's visible order is 01, 02, 03, 11, 05, 07, 06; each now sends its own number (before, `rocket-11` went out as `level04`).
- Coolmath level numbering (10 per world, counts only visible worlds) has the same problem but is a separate decision: logged in the canvas Backlog.

## 2026-12-02 — GameAnalytics SDK
- The GA call sites already matched GDD §11 but only logged. `hrGaSend` (`src/analytics.js`) now sends through the official GameAnalytics JS SDK (5.1.0, MIT), vendored as `dist/gameanalytics.min.js` and added to `index.html` and `build.json` (release zip 166 KB).
- Keys go in `HR_GA` in `src/config.js` (empty for now, so nothing is sent yet). Sends only on coolmathgames.com, or anywhere with `?ga`; logs `[GA]` to the console off Coolmath and with `?ga`. Session stops and resumes with tab visibility.
- Checked in Chrome: dev page and release build load the SDK with no errors (the bundle is strict mode); with a stand-in SDK, progression and design events arrive with the right world/level split and rounded values.
- Next: add the game key and secret from the GameAnalytics dashboard, then open the game with `?ga` and confirm events show in the dashboard's Live Feed.

## 2026-11-30 — Wall thunk and sparks
- Bumping into a wall (or clinging to a grip wall) in Hop, Leap, Rocket and Grapple now plays a low "thunk" (`hrSfx.thunk`, `src/audio.js`) and sprays solid black sparks back off the wall face (`hrWallSparks`, `src/render.js`). It replaces the light land blip those bumps used to play. Harder hits are louder, lower and throw more, faster sparks.
- It fires once per contact, like Unity's OnCollisionEnter: `hrWallHit` (`src/player.js`) remembers whether the player touched a wall the step before, so a player held against a wall (reeling a hook into it, pushed by a blast) doesn't retrigger it every frame. Nudges under 1.5 u/s are ignored. Climb and Phase don't use it (their wall contact works differently).
- Sparks are fully opaque (owner): no color fade, `fadeRate` 0; they shrink away over 0.28 s. The bot tools (`hop-bot.js`, `ghost-gen.js`) mute them like the other effects.
- Seen in the preview on Hop 1-1 (sparks off the pit's far wall). The sound itself was not heard in the playtest.

## 2026-11-30 — Editor Save from file:// again
- Owner report: opened from disk (`file://`), Save did nothing. No folder picker and no code window opened. The console showed only a CORS error for `levels/hop.js`. Most likely cause: Save first asks Chrome to re-allow the remembered folder (`requestPermission`), and from `file://` that request may never answer, so Save waited forever. Headless Chrome can't pick a real folder, so this is not confirmed.
- `levelsDir()` (`tools/editor.js`) now checks `queryPermission` first and asks only when needed. It gives up after 2.5 s, forgets the folder and opens the picker while the click can still open one. If the click's permission has run out, Save says "click Save again to pick the hop-race folder". The status line shows each step ("Saving…", "Waiting for Chrome to allow editing the levels folder…", "Pick the hop-race folder…"). A second Save while one is running is ignored.
- Code window: the reason for a failed save is shown at the top. From `file://` it no longer fetches the level file, which Chrome blocks (the CORS error). It reads the file through the folder Save was given, so "Copy whole levels/<world>.js" works there once a folder was picked. Without a folder it shows the per-level code only, as before.
- Checked in headless Chrome with a stand-in folder over HTTP: normal save, save with the remembered folder, and a remembered folder whose permission never answers (it fell back to the picker and saved). Code shows the whole-file copy over HTTP. From `file://`, Code opens without the CORS error and Save reaches the picker. The real `file://` picker and permission prompt still need the owner's check.
- Follow-up: in the owner's work Chrome profile Save stayed on "Saving…", while Incognito (no remembered folder) saved. Every step now has a time limit and shows in the status line: checking the remembered folder (1.5 s, then the picker), opening, reading, getting ready to write, writing (3 to 5 s), and finishing (10 s, as Chrome may scan the file there). A step that runs out names itself in "Save failed: …". It also forgets the remembered folder, so the next Save asks for the folder again, and the code window opens. Tested over HTTP with stubs that never answer `createWritable` or `queryPermission`.
- Confirmed by the owner: Save works again in the work profile. The cause was the remembered folder's permission check, which never answered. Save forgot that folder, opened the picker, and saved without a "Save failed" message.

## 2026-11-29 — No more hairline seams between blocks
- Two pieces that share an edge exactly still showed a light 1 px line: Canvas 2D antialiases each piece's own edge, so the shared pixel row came out part ink, part background. Every ink block is now drawn through `hrInkRect` (`src/render.js`), which grows the drawn rect by half a device pixel on each side so neighbours overlap by one pixel of the same flat ink. Drawing only: the colliders, the level data and the boxes in the editor keep their exact sizes, so nothing has to be overlapped by hand.
- The same growth covers the level box's side walls, gate bars and their base, the finish block and its flag pole, and a boiling pit's foot and ends, where it meets the floor beside it.
- A pit is one closed polygon (along the floor right to left, then back left to right along the churning surface), so growing its ends means walking the surface across the wider span. The first attempt bolted the two extra surface points on at the end instead, which folded the outline back over the pool and cut a diagonal of background through it (owner saw it at once). Now the surface is sampled once from the grown left end to the grown right end.
- Checked with a throwaway in-page harness that reads the canvas back and counts partial-ink pixels pinned between solid ink: a test level with blocks stacked and side by side went from 495 seam pixels in a row and 849 in columns to 0, and 11 real levels (Hop, Rocket, Grapple, Climb) had no seam at 1280×720, 1920×1080, 800×450, 1024×768 or 640×360, with the four levels that carry pits (Hop 1–3, Grapple Versus Bunk Beds, both lanes) re-checked after the pit fix. The only lines it still finds are the 1 px gap between the two bars of the pause icon, which is meant.

## 2026-11-29 — Pits floored with spikes
- The empty pit under the level looked like a bottomless void. Every gap with no floor over the line a fall ends on is now floored with ink spikes (`hrDrawPits` in `src/render.js`): teeth on an ink base, 1.6 u tall at the level's bottom edge and 1 u on a stacked lane's band (the first pass drew 0.8 u teeth, which were too small to see from the platform), drawn after the solids so a spike bed under an overhang merges into it. The line is the level box's bottom edge, and on a stacked Versus level the band under each lane, so both lanes get spiked pits.
- Drawing only: falling behaves exactly as before (the kill line is unchanged). Seen in the browser on Hop 1 (a 3 u gap), Hop 12 (the big pit, and the spikes meeting the sticky block) and Hop Versus 5 Two Floors (both lanes). Not yet looked at in Rocket, Grapple, Climb or Phase.

## 2026-11-29 — Versus rounds mix worlds
- Play 2P went back to the last Versus world, and every round stayed in that world. Climb, Rocket and Grapple have one Versus level each, so a match there played the same level every round. Now `hrNextVersusLevel` (`src/main.js`) picks a random world, never the one just played, then a random level in it. Worlds and levels not played yet this match come first. Play 2P and Rematch start on a random level. `hrMatch.played` now holds level ids instead of indexes.
- Checked in Node: the first four rounds of a match visit all four worlds, and no world came twice in a row in 2,000 simulated matches. In the game, Play 2P starts a match with no errors. A full match was not played through.

## 2026-11-27 — GDD on the OhMyGame canvas, editor code fallback
- The GDD is now the OhMyGame canvas main design document. The file lives at `canvas/documents/gdd.md` (OhMyGame refuses symlinks inside `canvas/`), and `GDD.md` is a symlink to it, so an edit in either place changes both. Edit through `GDD.md` or the canvas, but not with tools that replace the file (`sed -i`), which turn the link into a plain copy.
- Level editor: when Save can't write the files (for example inside a cross-origin iframe), a modal shows the edited levels as code with Copy buttons for the whole patched file and for each level. The Code button opens it at any time, and Mark as saved clears the unsaved marks after you paste by hand.

## 2026-11-23 — Level select pages
- The level select shows 10 levels a page. With more than 10, arrows left and right of the grid turn the page (mouse, touch, or keyboard focus then Enter); they dim on the first and last page. It opens on the page with the world's next level (`hrLevelPage` in `src/ui.js`).
- Next on the level complete screen now goes on past level 10 when the world has more levels.
- Next: regenerate the built-in ghosts (`await import('./tools/ghost-gen.js'); await hrMakeGhosts()` over HTTP, paste over `levels/ghosts.js`). Medal target times come from them: Hop 5, 7, 8 and 9 changed since the last run, and Hop 11 and 12 have no ghost, so no medals yet.
- Then: Coolmath's level numbers (`hrCmgLevel`) still assume 10 levels a world, so Hop's level 11 posts the same number as Rocket's level 1.

## 2026-11-23 — World "done" count follows the level count
- The world cards on the title screen showed "done" out of a fixed 10 (`HR_LEVELS_PER_WORLD`), so Hop read 11/10. Every world now counts out of its live levels (drafts left out), as Lab worlds already did.

## 2026-11-23 — Sticky floors in Hop
- Sticky floors did nothing in Hop. Now they hold you back by `HR_HOP.sticky` (0 plain floor, 1 stuck; default 0.5): a slower run and a weaker takeoff, and the slow speed carries into the jump. Goo sound on landing, and the square is flattened as in Rocket.
- Debug panel (type "debug"): new Hop section with a Sticky slider, applied live.
- Next: tune the value on hop-12 and decide which Hop levels get sticky floors.

## 2026-11-23 — Grapple prompt on levels 1 and 2
- Grapple's prompt is now "Tap and hold A to launch your grapple." / "Release A to detach." (two lines), on 3-1 and 3-2. Any level with `prompt` now shows it (only level 1s had one); a level with its own prompt skips the bottom button hint.
- Next: check that the two lines fit and read well on both levels.

## 2026-11-23 — Sight lines in player colors
- Rocket and Grapple sight lines are drawn in each player's color (`hrDrawSightDot` in `src/render.js`) instead of faint ink: a thin white rim so P2's red reads on Rocket's coral, P1's dots square and P2's round so they differ by shape too, fading with distance.
- Next: check how it reads in 2P on all three backgrounds.

## 2026-11-23 — Stacked Versus levels; Versus plays only Versus levels
- Playtest fix: Versus no longer races on solo levels, where both players start on the same spot (testers were confused even with the overlap drawing). `hrLevelsOf(world, true)` returns only `HR_VERSUS.<world>`.
- New stacked Versus levels (`stack: true`, `src/level.js`): a level lists P1's lane, the top half; P2 races an exact copy one floor down, both from the left. Ink bands close each lane; touching the band under your lane is a fall. One per world: Hop Two Floors (hop-vs-05, after the 4 mirrored ones), Rocket Double Decker, Grapple Bunk Beds, Climb Upstairs. The editor edits P1's lane and tints P2's copy.
- Checked headless (node, stubbed browser): both lanes stay exactly alike under the same random input on all 4; Hop bot 5.4 s, no dead ends; Rocket, Grapple and Climb finished by random input. Not yet seen in a browser.
- Next: play them in 2P; Rocket, Grapple and Climb have one Versus level each, so their rounds repeat it.

## 2026-11-23 — A on the results screen goes to Next
- Playtest fix: pressing A on the level complete screen retried the level. LittleJS also sends A as ArrowLeft (its WASD-as-arrows option), so one press moved focus from Next to Retry and then pressed it. That option is now off (`src/main.js`). A, L, Space and Enter press Next; the arrow keys still move between buttons.
- Next: check the Versus match screen and the menus with A in the next playtest.

## 2026-11-20 — Playtest: Skip Level
- Playtest build only: **Skip Level** in the pause menu (Play 1P, under Restart) leaves the level unfinished and starts the next one in the sequence, or goes to the title after the last. Play 1P's resume treats a skipped level as done. Sends `ui:skip` (the level number) after the attempt's Fail.
- Next: note which levels testers skip.

## 2026-11-20 — Rocket: Sticky Situation before The Middle
- Swapped in `levels/rocket.js` (owner): 2-6 is now Sticky Situation, 2-7 The Middle. Level ids don't change, so best times and medals stay with their level. The playtest sequence follows the same order.
- Next: see how the breakable solids land earlier in the playtest.

## 2026-11-20 — Playtest build
- `index.html?playtest` (`tools/playtest.js`, debug only, not in `build.json`): the title has only Play 1P and Play 2P. Play 1P runs all 23 live levels in order (Hop, Rocket, Grapple, Climb) and Next crosses worlds; Play 2P is always 3 rounds, each on a random level of a different random world, and the most wins takes the match.
- Fresh every load (the normal save is never read or written), no coins on the results screens (medals stay), no ads, no Levels button, ghost off, no level editor.
- Next: playtest this afternoon; turn the notes into level and tuning changes.

## 2026-11-18 — Ghost off by default
- The ghost now starts off (Settings > Ghost turns it on). Saves from before get it turned off once. The level designs still change, so a ghost would race an old route.
- Kept: recording your best run, `levels/ghosts.js` (medal target times come from it) and `tools/ghost-gen.js`.
- Next: turn it back on by default once the levels are final, and make the built-in ghosts again first.

## 2026-11-16 — Triple coins for a rewarded ad
- Level complete screen: "Watch an ad: 3x coins" under Next / Retry / Menu, shown only with the Coolmath SDK. The ad triples that finish's coins (the 5, plus a first-time medal), once per finish; the screen's buttons then skip their midroll. Event `store:ad:triple`.
- Not yet seen running: the button needs the SDK, so check it on Coolmath's test page.
- Next: the economy. Tripling every first gold could pay 18,000 against a 6,700 catalog; retune prices or the multiplier.

## 2026-11-16 — Coins for every finish
- Every finished level pays 5 coins (`HR_FINISH_COINS`), replays included: each solo finish on top of any medal, and each Versus round won. The level complete screen always shows the coins; the Versus round and match screens show "+5 coins".
- Next: watch how fast replaying the shortest level earns (about 40 coins a minute) against ads and medals.

## 2026-11-16 — Medals and coins (scaffolding)
- Medals (`src/medals.js`): bronze for a finish, silver and gold for beating target times. Hop's come from the bot's times; Rocket, Grapple and Climb have none yet and give bronze only.
- Coins: a level's first bronze pays 25, silver 50 more, gold 75 more. With the 50 from a rewarded ad, these are the only sources; the 26 hats (6,700 coins) are the only sink. Best times from before medals are paid on load.
- Shown: medal on the level tiles and the level complete screen ("Silver   +75 coins", "Gold at 4.3"), the next medal's time in the HUD, the coin balance under the Store button.
- `hrEconReport()` in the console prints what medals can pay against the hat prices.
- Next: play in target times for Rocket, Grapple and Climb (`HR_MEDAL_TIMES`), then check the rewards and prices.

## 2026-11-16 — Elf hat traced again, smoothed
- Elf hat back to the trace of the owner's drawing, with its corners rounded (`hrHatSmooth`, corner cutting) and the points of the hood, ear and locks kept sharp. No ink outline: the white bangs run into the white of the eye.
- Next: check it on the somersault and in Versus.

## 2026-11-16 — Elf hat cleanup
- Elf hat redrawn in smooth curves with the same helpers as the other hats (arcs and tapers), not as a traced outline: a rounded hood sweeping back into a long drooping point, a side flap over the back of the head, a pointed ear out the back (white inside), and three white locks with an ink edge and a part over the top of the eye.
- Next: check it on the somersault and in Versus.

## 2026-11-16 — Elf hat
- New store hat: an elf hat (175 coins, after the Grad Cap), traced from the owner's drawing: a long ink hood swept back past the head into a point that hangs low, a white pointed ear along it, and white bangs with an ink outline and part over the top of the eye.
- Next: check it on the somersault and in Versus.

## 2026-11-16 — Graduation cap
- New store hat: a graduation cap (150 coins, after the Beret), traced from the owner's drawing: a board tilted back over a band, white edges on the board's front and the band, a tassel on a cord hanging off the back corner, past the head. The tassel is ink, not grey: hats have only two tones.
- Next: check it in a level and on its store tile.

## 2026-11-16 — Beret
- New store hat: a beret (150 coins, after the Football helmet), traced from the owner's guide (`assets/beret-guide.png`): a soft puff tilted well down toward the back, where it droops past the head, its sloped underside over the top of the eye, a curled stalk on top. All ink.

## 2026-11-16 — Thinner ninja eye slit
- Ninja mask: the eye slit is half as tall. The hood's lower part is drawn over the eye, so only its top half shows.

## 2026-11-16 — Button hover with a blinking eye
- Buttons, world cards, level tiles and store tiles grow 5 % under the mouse and the cursor becomes a hand.
- A hovered button opens a googly eye like the player's in its top right corner. It blinks as the mouse arrives, then every 2.5-5 s, and its pupil looks toward the mouse. Icon buttons (back, pause, restart) only grow. Touch never hovers.
- Next: check the eye's spot on every screen, mostly the small Store and Settings buttons and the On/Off rows.

## 2026-11-16 — Stronger rocket blasts
- Rocket: blast power 24 → 37.5 u/s and top speed 22 → 30.5 u/s, tuned by the owner in the debug panel. Every other `HR_ROCKET` value stays the same. GDD §3.3 is updated.
- Next: play the Rocket levels again with the stronger blast.

## 2026-11-16 — The finish is the whole platform
- No more finish logs on top of a platform: every level's finish is now a whole platform. Either the last platform became the finish, or the far end of a long floor was split off as its own finish block (owner did Hop 1-4 in the editor; the rest follow the same rule).
- Hop Versus 2 and 3: the finish sits on the middle tower that you bump to turn back, so only the tower's top 1 u is the finish. Versus 4: the shaft's floor between the towers.
- The flag marker is twice as big and finds room along its block (pointing left if it has to). Finish blocks running past a side wall are drawn only up to it.
- Editor: a new level's finish is the right end of its floor. Hop built-in ghosts made again; the bot finishes all 10 Hop levels.
- Editor: Close now closes only the editor; the level you were editing restarts as a normal run (it used to go back to the title). A draft keeps playing until you leave the level.
- Next: play Rocket, Grapple and Climb to their new finishes.

## 2026-11-16 — Finish blocks replace the flag
- The finish is now a block type, like ice or grip: a solid with `finish: true`. Touching it on any side wins (land on it, run into it, bump it from below). The flag and its invisible 1.44 × 3 u trigger box are gone.
- Drawn exactly on its collider: a checkered middle (two rows on a 0.5 u log) between ink end caps, with a small waving checkered flag on top as a marker only (no collider).
- Every level's flag became a 2.5 × 0.5 u finish block on the floor where the flag stood (Versus: centered on x = 0; Phase: a block in the low corner where the drops pool). Checked in Chrome that no finish block overlaps another solid or has less than a player's height above it.
- Phase counts drops touching a finish block; the stuck nudge measures the distance to the nearest one; `game.win()` puts the player on top of it.
- Editor: X (or the "finish" box) marks the selected solid as a finish block; the flag handle is gone.
- Next: play every level; regenerate the built-in ghosts if their times moved.

## 2026-11-16 — Racing helmet stripes
- Racing helmet: the flat stripe across the brow is now racing stripes, a wide band between two pinstripes that sweeps from above the visor over the top and down the back (`hrHatBand`). The hinge moved onto the visor's edge so it no longer cuts the stripes.
- Wizard hat: about 15% wider and taller (brim, cone and star); its tip is now 0.9 of the player's height, the tallest hat.
- Store: a hat you can't afford yet is one flat see-through silhouette. Its shapes used to be drawn one by one at 40% alpha, so every overlap showed darker. The hat is now drawn solid on an offscreen canvas and laid down once (`hrDrawHatIcon`). Checked in Chrome on all 23 tiles.
- Next: more hat tweaks as the owner asks.

## 2026-11-15 — Hat fixes and 4 more hats
- Pilot's cap: bigger goggles with two lenses. Cowboy hat: the brim now lies flat on the head and curls up only past its sides (it balanced on one point before); brim and crown are bigger.
- 4 new hats, 20 in all: bowler hat, racecar driver's helmet, ninja mask, spartan helmet with a crest. The store grid is now 7 per row in 3 rows of narrower tiles.
- Football helmet: the face mask's middle bar now runs back to the shell across the lower half of the eye. A hat polygon can be marked `front` to draw over the eye (`hrDrawHat` layer).
- Racing helmet: the shell closes over the eye, with a glass visor as a white band across the face.
- A French beret was tried and removed (owner: not working).
- Pirate hat: a tricorn with a trim and a button, and an eye patch on a strap that covers the eye. 21 hats, 7 per row in 3 full rows.
- Cap: a taller dome and a letter C on the front in place of the shine. Hats now get the facing direction, so the C is not mirrored when the player faces left.
- Astronaut's helmet (white bubble, dark visor over the eye) and deep sea diver's helmet (the eye is the porthole's glass). 23 hats.
- The store grid scrolls: 6 per row at the first tile size again, in a window between the coin balance and the ad button. Mouse wheel, drag (mouse or finger) and arrow keys scroll it; a scroll bar shows the position. A tile is picked on release, and only if the pointer did not drag (`hrStoreScrollUpdate`, `hrPointers` in `src/input.js`). Checked in Chrome: wheel, a simulated drag, a tap that buys, and arrow keys to the last row and back.
- Checked as a rendered sheet of the shapes on a player square, not in the running game.
- Next: a P2 pick, the hat on the ghost, other ways to earn coins.

## 2026-11-15 — Hat art
- `src/hats.js`: the store hats drawn in code as two-tone polygons (`HR_HATS`, `hrDrawHat`). In a level they are ink with white details; the halo bobs. An american football helmet (its shell covers the top, back and jaw of the square, with a face mask out in front) replaced the propeller hat.
- P1 wears the equipped hat (`hrDrawPlayer`): it faces the player's way and follows the lean and the somersault. The start prompt moves up to clear it.
- Store tiles show each hat over its name and state.
- 8 more hats, 16 in all: chef's hat, cowboy hat, bunny ears, wizard hat, WW1 pilot's cap, Dali-like moustache, jester's hat, salakot. The store grid is now 6 per row in 3 rows of smaller tiles.
- Checked only as a rendered sheet of the shapes, not in the running game yet: open the store with `hrStoreAddCoins(2000)` in the console, buy each hat and play a level.
- Next: a P2 pick, the hat on the ghost, other ways to earn coins.

## 2026-11-15 — Coolmath SDK and store scaffolding
- `src/cmg.js`: Coolmath game events (`start` 0 on the first Play, `start` / `replay` with a level number on every level start) and `cmgAdBreak()` midrolls when you leave the level complete or match result screen. An ad pauses the engine and mutes sound until it ends. `index.html` loads jQuery and `cmg-ads.js` at the end; the tab title follows Coolmath's format.
- `src/store.js` and a **Store** screen (button top left of the title): the 8 hats with placeholder prices, a coin balance, buy and equip for P1. Save gains `coins` and `owned`.
- Coolmath splash on load (`assets/cmg-splash.png`): fades in, holds 2 s, fades to the title; not clickable. `?nosplash` skips it.
- Store: **Watch an ad: +50 coins** (`cmgRewardAds()`). Coolmath's script has no "reward earned" signal, so the coins come on the `adBreakComplete` that ends the request, even if the ad was skipped. To confirm with Coolmath.
- Not tested in a browser yet. To test the ad pause, in the console: `cmgAdBreak = () => { document.dispatchEvent(new Event('adBreakStart')); setTimeout(() => document.dispatchEvent(new Event('adBreakComplete')), 3000); }`, then finish a level and press Next. `hrStoreAddCoins(500)` gives coins to try the store. A fake rewarded ad: `cmgRewardAds = () => document.dispatchEvent(new Event('adBreakComplete'))` (open the store after pasting it, so the button is live).
- Next: other ways to earn coins (and whether the store replaces level-count hat unlocks), drawing hats on the players.

## 2026-11-13 — Moving solids in the editor, every mode
- New solid option `move: {x, y, t}`: the solid glides from where it is placed to (x, y) u away and back, t s each way, eased at both ends (`hrMoversStep` / `hrMoveSolid` in `src/level.js`). It carries anyone standing on it or clinging to its side, and a grapple hook or Climb cup stuck in it; it shoves anyone else it runs into out the shortest way. You keep no speed from it when you leave.
- The motion runs with the timer (solo: from the first input; Versus and Hop: from GO) and keeps going through a fall, so ghosts stay in sync. Mirrored Versus copies move the mirror way. A faint dotted track shows its path. Breakable cracks keep their pattern while it moves.
- Editor: **M** or the "moving" box (starts as 4 u right, 2 s each way). A see-through ghost marks the far spot; drag it (or Delete on it removes the movement). Fields: move x, move y, s each way. Saved after the other flags.
- Editor: the breakable box and **B** show in Rocket only (owner).
- Checked with a Node simulation of the modes: riders stay on in Rocket, Grapple, Climb and Hop (sideways and up and down); Hop runs off the end; a sliding block shoves a standing player; the mirror copy moves the mirror way. Not checked in a browser (the editor UI, the track drawing and the ghost dragging are untested). No level uses it yet. The Hop bot and the ghost generator don't know about moving solids.

## 2026-11-13 — Rocket: 2-6 and 2-7 live, breakable levels
- Owner's editor changes. 2-6 **The Middle** (`rocket-06`, was the Mind the Gap draft): the middle island is now a tall pillar (top 4.5) between the two small steps.
- 2-7 **Sticky Situation** (`rocket-07`) is rebuilt around breakable solids: start on a breakable ledge high on the right, under a big ceiling block, and break through breakable pieces down to the flag at the bottom left. It has no sticky floor now; the name is kept for now.
- New draft `rocket-12` "Sticky Situation copy": a breakable ledge on the right over an ice floor, flag at the bottom left.
- Not re-checked with a bot or in a browser.

## 2026-11-13 — Rocket: breakable cracks run top to bottom
- Owner: a tall breakable solid looked only half cracked (cracks stopped after about 2 u). Each crack now runs from the top to the bottom (floors: to just past the bottom of the screen), with a short side branch every 0.8 to 1.6 u along it.

## 2026-11-13 — Rocket: breakable solids (experiment)
- New solid flag `breakable` (owner's idea). A rocket that hits one destroys the whole solid, with ink chunks, a low boom and a small shake. The blast still goes off, so a breakable floor under you boosts you as it breaks.
- Broken solids come back on a fall in solo (so a level can't be left with no way through) and on a restart; in Versus they stay broken for the round.
- Look: an ink block with jagged cracks in the background color, a fixed pattern per solid (`hrDrawCracks` in `src/render.js`).
- Editor: **B** toggles it, and there is a "breakable" box; it is saved like the other flags.
- Checked with a Node simulation of `HR_MODES.rocket` (stand on one, fire down: it breaks and you rise about 5.6 u; a respawn brings it back). The crack drawing and the chunks are not checked in a browser yet. No level uses it yet.

## 2026-11-13 — Rocket 2-5 Around the Corner reworked
- Owner's editor changes: the middle block (x −9.25…−0.75) is lower (top 2.5) and no longer a grip wall; the block over the gate is lower (top 2.5, bottom −0.25), so the gate is shorter; the button floats above that block at y 4.8.
- No live Rocket level has a grip wall now; the Rocket grip rule stays in the code.
- Not re-checked with a bot or in a browser.

## 2026-11-13 — Rocket: grip walls
- Owner: grip walls are grippy for the rocket player too. Hit one in the air and you stick: no riding up it, you face away and slide down at up to 3 u/s (`HR_ROCKET.clingSlide`, also in the debug panel's Rocket section). A blast or recoil pushing you away from the wall lets go; a push up or into it does not. If the wall ends below you, you fall. On the ground it stays a plain wall.
- Checked with a Node simulation of `HR_MODES.rocket.step` on 2-5's grip block (cling, slide, let go on a push away, still holds after an upward push, lands at the bottom). Not played in a browser yet.
- Next: play 2-5 Around the Corner with the grip block.

## 2026-11-13 — Rocket: Around the Corner live, 2-4 and 2-5 swapped
- Owner's editor rework of Around the Corner (`rocket-05`): the `draft` flag is gone; a tall grip block stands between the start and the gate, and the button is on the roof of the block over the gate.
- Owner: Rapid Fire and Around the Corner swap places, so Rapid Fire is 2-4 and Around the Corner is 2-5 (order in `levels/rocket.js`; ids unchanged, so saved times stay).
- Not re-checked with a bot or in a browser.

## 2026-11-13 — Rocket: new tutorial prompt
- Owner's wording for 2-1: "Hold A to aim the rocket. Release to launch it." It is drawn on two lines (one per sentence): on one line it would be about as wide as the 24 u level.

## 2026-11-13 — Debug panel: Leap section removed
- Owner: Leap is set aside, so the debug panel's Leap section (sliders, launch-key copy, jump arcs) is gone; the panel has player size and Rocket. The old section is in git history before this commit.
- `HR_MODES.leap.draw` calls the arcs hook with `?.`, so Leap still runs if it is shown again.

## 2026-11-13 — Debug panel: Rocket tuning
- `tools/debug.js` has a "Rocket" section: a slider and number box for every `HR_ROCKET` value (gravity, aim turn speed, rocket speed, cooldown, recoil, blast radius, button radius, blast power, top speed, friction, ice friction, sticky push, wall bounce). Changes apply live.
- "Copy values" copies the whole `HR_ROCKET` block with its comments, to paste over it in `src/modes/rocket.js`; "Reset" goes back to the values in the code. Nothing is saved. Release builds still leave the panel out.
- Next: tune Rocket's hold-to-aim in play.

## 2026-11-13 — Rocket: hold to aim, release to fire; Leap hidden
- Owner: hide Leap for now (`hidden: true` in `HR_WORLDS`; code, levels and ghosts stay).
- Rocket: the launcher no longer spins on its own. Holding turns it clockwise at 3 rad/s (first tried counter-clockwise; owner switched it); releasing fires (0.1 s cooldown, same rocket, recoil and blast). A tap fires where it already points; it still starts pointing down and back.
- Hint "Hold: aim · Release: blast"; 2-1's prompt "Hold to aim. Let go to blast."; the title card's schematic turns the launcher clockwise, then fires.
- Not checked in a browser yet (syntax check only). Next: play Rocket 1-3 with the new aim and tune the turn speed.

## 2026-11-13 — Leap 2 and 3 reworked; Coolmath build
- Owner's editor changes: 5-2 Stepping Stones starts on a high ledge (top 5) and drops across two stones to the flag; 5-3 Up We Go is one long ledge (top 3.75) from above the start to the flag.
- Solver: all 3 Leap levels can be finished. Leap's built-in ghosts made again (bot / ghost, s): 2 4.28/6.27, 3 4.35/6.33; 1 and Hop's are unchanged.
- `window.game.win()` is now removed when the engine's `debug` is off, so the release build has no instant win (STANDARDS.md testing hook).
- Release build (`npm run build`, release engine): `hopRace.zip` 87 KB, one `index.html`. Checked in Chrome from `build/`: loads to the title, 5-3 plays with its built-in ghost and "Ghost 6.3", no debug panel, editor or `game.win`; no console errors.
- Next: Coolmath SDK and real GameAnalytics are still not in (STANDARDS.md [confirm]s).

## 2026-11-13 — Leap: higher full charge
- Owner's values: the full-charge launch key is {vx: 3.5, vy: 34.5} (was 30 up). A full hold now goes 14.2 u high (was 10.7) and 5.8 u far; three quarters is unchanged.
- Solver: all 3 levels can be finished, by the same routes. `tools/ghost-gen.js` run again: the Leap ghosts are unchanged (their routes don't use more than three quarters).
- A full hold peaks above the top of the screen on all three levels (5-1 is 13.5 u tall); nothing stops it there.

## 2026-11-13 — Leap: shorter half charge
- Owner's values: the half-charge launch key is {vx: 8.5, vy: 21} (was 12 forward). Half charge now goes 8.5 u (was 12) at the same 5.3 u height; the farthest leap is near three quarters (9.5 u).
- Solver: all 3 levels can be finished. Leap's built-in ghosts made again with `tools/ghost-gen.js` (bot / ghost, s): 1 3.00/4.98, 2 4.22/6.20, 3 3.90/5.88. Hop's are unchanged.

## 2026-11-13 — Built-in ghosts for Hop and Leap
- Owner: ghosts from the bots with the current physics, at the bot's best time + 2 s. Until a player finishes a level, it now replays a built-in ghost; their first finish replaces it with their own. The HUD shows "Ghost 5.2" where "Best" goes.
- `tools/ghost-gen.js` (debug only, run from the console: `await import('./tools/ghost-gen.js'); await hrMakeGhosts()`): Hop uses `hopBot`'s fastest route (the bot now also returns it as `inputs`), Leap a fastest-route search over hold lengths 1 to 70 frames. Each route is replayed through `hrPlayerStep` and recorded like a run, after 2 s standing still (in Hop: pressing to run 2 s after GO). Output is `levels/ghosts.js` (13 KB), loaded after the levels in `index.html` and `build.json`.
- Times (bot / ghost, s): Hop 2.90/4.88, 3.90/5.88, 3.40/5.38, 7.17/9.15, 2.58/4.57, 2.07/4.05, 3.62/5.60, 8.50/10.48, 3.35/5.33, 3.72/5.70; Leap 2.48/4.47, 3.32/5.30, 3.20/5.18. Ghost times are 1 frame under +2 s because, like the game's timer, they stop on the frame before the flag touch.
- Checked in Chrome: every ghost starts on the start spot and reaches the flag box; on 5-3 the ghost plays and the HUD shows "Ghost 5.2"; no console errors.
- Next: Rocket, Grapple and Climb need a bot each before they can get built-in ghosts. Players who already have a best time (from before these physics changes) keep their own ghost.

## 2026-11-13 — Leap: three levels
- Owner: keep only Leap's first three levels. `levels/leap.js` now has First Leap, Stepping Stones and Up We Go; 4 to 10 are removed (still in git history at `e15abfe`). This also drops 6 Low Ceiling, which the new jump couldn't finish.
- The level select and the Next button already handle a world with fewer than 10 levels (Grapple has 3). Old saves for `leap-04`..`leap-10` are just ignored.
- Next: play the three by hand with the new jump; new Leap levels can be built for it in the editor.

## 2026-11-13 — Leap: owner's launch keys
- Owner's values from the debug panel: tap {1.5, 0}, quarter {8, 15}; half, three quarters and full unchanged; gravity 42, charge 1.1 s. A tap is now a small shuffle (0.1 u) instead of a flat dash.
- Headless solver: 9 of 10 levels finish. 6 Low Ceiling doesn't: its block hangs 2.5 u over the gap, so it needs a jump under about 1.1 u high and about 5.5 u long, and no charge gives that now (a quarter charge is 5.9 u long but 2.7 u high).
- Next: rework Low Ceiling for the new jump (raise the block or narrow the gap), or bring back a low, long jump early in the charge.

## 2026-11-13 — Debug panel: Leap jump tuning and arcs
- Owner: draw the jump arc for easier tuning, and expose the Leap values in the debug panel.
- `tools/debug.js` has a "Leap jump" section: sliders and number boxes for gravity, charge time and each launch key (forward and up speed, tap to full). "Show jump arcs" draws a faint arc for each key from a player who can jump, and a bright one for the charge you hold, which stays until the next charge. "Copy launch" copies the values as lines to paste over `HR_LEAP`; "Reset" goes back to the values in the code. Nothing is saved.
- Hooked in through `HR_MODES.leap.draw` (`window.hrDebug?.drawLeapArcs`), so release builds, which leave out the panel, draw nothing.
- Checked in Chrome on 5-3: the arcs draw, a released jump stays exactly on the bright arc, the sliders change the jump, Copy and Reset work; no console errors.
- Next: tune the keys by hand, then paste them into `src/modes/leap.js`.

## 2026-11-13 — Leap: jump arcs from the owner's sketch
- Owner sketch on 5-3: a tap is a fast, flat dash; longer holds go higher and steeper; a full hold goes almost straight up, the highest but not the farthest.
- `HR_LEAP.launch` replaces `vMin`/`vMax`/`angleLo`/`angleHi`: five keys of launch velocity {vx, vy} from a tap to full charge, read with a straight lerp. On flat ground: tap 4.3 u long and 0.4 u high, half charge 12 u and 5.3 u (the farthest), full 5 u and 10.7 u (83°). Gravity and charge time (1.1 s) are unchanged.
- Headless solver (the real `leap.js` and `level.js` in node with stubs, every hold length 1 to 70 frames, from every spot you can stand or cling): all 10 levels finish, most in fewer jumps than before (7 Grip in 2, 1 First Leap in 2). The jumps are much stronger than the levels were built for, so they may skip what they teach (Grip may not need the grip wall).
- Next: play it by hand; then tune the keys or rework levels for the new reach.

## 2026-11-13 — Leap: no dash pose
- Owner: remove the dash pose completely. Charging now only squashes toward the floor and leans back with power, starting from square. No squint, no lowered eye, no lunge pose in flight (`lungeCrouch`, `squint`, `eyeDrop`, `lungeKeep`, `dashZone`, `p.flat`, `p.lunge` and `easeLunge` are gone, plus the two lunge guards in `player.js`).
- The launch stretch still fades out toward a tap (`stretchZone` .4), so a tap doesn't narrow the body. Jump physics are unchanged.
- Next: play it by hand.

## 2026-11-13 — Leap: no side squeeze
- Owner: a quick tap still narrowed the player. The dash pose (and a low jump's lunge in flight) no longer squeezes in from the sides: it is just a little low (0.8 of the height) with the eye narrowed. `HR_LEAP.pinch` is gone.

## 2026-11-13 — Leap: no forward lean
- Owner: remove every forward-lean frame from Leap. It showed up when you held the button through a landing, because the charge restarts at 0 and 0 is the dash pose.
- The dash pose (fresh press, and a low jump's lunge in flight) is now upright: still squeezed from the sides with the eye narrowed, but it doesn't lean. Charging toward a full leap still leans back. `HR_LEAP.lean` is gone; jump physics are unchanged.
- Next: play it by hand to check the upright dash still reads as a dash.

## 2026-11-13 — Player size 1.4 u
- Owner: the default player size is now 1.4 u (`HR_PSIZE` in `src/config.js`, was 0.8). The debug panel's Reset goes to the new default.
- The start prompt ("Press A to leap") now sits 0.9 u above the player's top instead of a fixed 1.3 u above its center, so it clears the bigger square (same spot at 0.8 u).
- Checked in Chrome: `hopBot` finishes all 10 Hop levels and 4 Hop Versus levels, none with dead ends; the Leap solver finishes all 10 Leap levels. Rocket 2-3, Grapple 3-2 and Climb 4-2 load and look right; no console errors.
- Next: play Rocket, Grapple and Climb by hand (no bot there); Climb's 2 u arm looks short on the bigger body, so its length may need to scale with the player.

## 2026-11-13 — Leap: no aim sweep
- Owner: remove the oscillating aim. A tap should be a short forward dash and a full hold a high, far leap that tops out.
- `HR_MODES.leap.aim`: charge sets the speed (10 to 21 u/s) and the angle (15° to 60°) together; holding past full charge stays at full. The sweep (`sweep`, `p.t`) is gone.
- Pose follows the charge: the dash pose (side squeeze, forward lean) on a fresh press, easing out by 40 % into the crouch that leans back. Ticks stop at full charge.
- Solver check in Chrome (BFS over every hold length, also jumping mid-slide on ice): all 10 levels can be finished. 9 and 10 need a mid-power jump off the ice, under the hanging grip wall. No console errors.
- Next: play it by hand; if 9 and 10 feel too fiddly, raise their hanging walls a little.

## 2026-11-13 — Leap: the old charge hop as World 5
- Owner: bring back the hop with no auto-run as a fifth world, "Leap", next to Hop (Hop is unchanged).
- `src/modes/leap.js` is the hold-to-charge hop from before 2026-11-10 (`d93d052^`), as `HR_MODES.leap` with its own `HR_LEAP` tuning: hold to charge and sweep the aim, release to jump, ice slides, wall bounce, grip walls, the lunge pose. No countdown in solo.
- `levels/leap.js` is Hop's ten levels from before auto-run (`d4bcb1d`), ids `leap-01`..`leap-10`; level 1 is now "First Leap" with the prompt "Hold A, then let go to leap!".
- Wired in: `HR_WORLDS` (yellow, verb "leap", GA `world06`), `index.html`, `build.json`, the title card (the old charge-hop animation, restored as `hrSchemLeap`), and `player.js` gets back its two lunge guards (no effect on other worlds).
- Checked in Chrome: five cards fit on the title; 5-1 frame test charges, crouches, jumps and lands; 5-2 lands on the next stone with holds of 91 to 119 frames; 5-7 shows "Press A to leap"; Versus counts down and both players fall and respawn alike; no console errors.
- Next: play all ten by hand (the levels haven't been played since 2026-11-10, and the player size and eye have changed since).

## 2026-11-12 — Pause menu: Title Screen
- Owner: a fifth pause button, "Title Screen", under Settings. It ends a solo attempt the same way Levels does (GameAnalytics `Fail`), then goes to the title.
- To fit five buttons, they are packed a little closer (11 % of the screen height apart, was 12 %), and "Paused" and the hint moved up.
- GDD §8 (flow and Pause line) and changelog updated.
- Checked in Chrome: Hop 1-2, pause, Up wraps the focus to Title Screen, Enter lands on the title; no console errors.

## 2026-11-12 — Eye inside the square
- Owner: the eye moves inside the square and grows with the player size. `hrDrawPlayer` now sizes the eye at 0.625 × `HR_PSIZE` (0.5 u at 0.8 u) and places it 0.05 u (scaled) in from the top and front edges. It used to stick out past the top corner at a fixed 0.5 u. Pupil swing, the blink, the eye drop, the lean and the spin all scale with it.
- Phase's eye (hidden world) is unchanged.
- Checked in Chrome at 0.8 u and 1.6 u, standing and running (lean); no console errors.

## 2026-11-12 — Debug panel: live player size
- Feedback (Jon): the game still feels too zoomed out. The player is 0.8 u, about 4.8 % of the screen height on a size 28 level (34 px at 1280×720).
- New `tools/debug.js` (dev page only, like the editor): type `debug` to open it. A slider (0.4 to 2 u, plus −/+ and Reset) changes `HR_PSIZE` live; players keep their feet where they are. The readout shows the player's height on screen (% of screen, px at 1280×720). Not saved.
- `HR_PSIZE` is now `let` in `config.js`. Phase's drop size is still fixed at load (Phase is hidden).
- Checked in Chrome: typing opens and closes it, the E in "debug" leaves the editor closed, E alone still opens it, panel clicks don't make the player jump, Hop 1-2 plays at 1.4 u; no console errors.
- Next: pick a size with Jon, then decide whether to scale the player alone or the whole world (levels and physics are tuned around 0.8 u).

## 2026-11-11 — World select screen removed
- Owner: the "Pick a world" screen (Solo / Versus toggle and world cards) isn't needed; it repeated the title's cards and was only reached by Back from a level select. Back (and Escape) from a level select now goes to the title.
- Lost with it: picking a Versus world on purpose (Play 2P still goes to the last Versus level), and the "Versus needs a keyboard (A and L) or a touch screen" note. The title cards now always show "done" counts, even after a Versus match.
- GDD §8 flow, Title and testing-hook lines, §13 v1 shell list, changelog, and the state machine in CLAUDE.md updated.
- Checked in Chrome: Rocket Versus ▶ Levels ▶ Back and Escape both land on the title; no console errors.

## 2026-11-11 — Text readable over ink
- Owner: make all UI text readable on black. Every text was plain ink with no outline, so wherever it crossed an ink level piece (the start prompts over the floor, the hint at the bottom, the HUD over a wall or ceiling) it vanished.
- All text now goes through `hrDrawText` (`src/ui.js`): a round-joined halo 14 % of the text size, in the opposite tone (screen background around dark text, ink around light text), alpha matched to the text so fades still work. World-space prompts use `hrWorldText`; world cards pass their own color so the halo doesn't ring their panels.
- On plain backgrounds nothing changes visually. Checked in Chrome: Hop 1-1 with test lines forced over the floor and side wall, the world select, the pause overlay; no console errors. 20 % filled in the letter holes at small sizes, so 14 % it is.
- GDD §9 UI line and changelog updated.

## 2026-11-11 — Rocket: your blasts are yours
- Owner: one player's explosions shouldn't affect the other. Rockets no longer explode on the other player (they fly through both players and go off only on solids and buttons), and a blast pushes only the player who fired it. Gates still open for both, whoever presses the button.
- GDD §3.1 (no contact now has no exception), §3.3, §14 and the changelog updated.


## 2026-11-11 — Start prompts replace the body letters
- Owner: the A and L on the squares read as character names, not keys. Removed them from the bodies (`hrDrawPlayer`).
- Every level now opens with a line over each player: "P1: Press A to run" / "P2: Press L to run" in Versus, "Press A to run" solo. The verb is per world (`verb` in `HR_WORLDS`: run, blast, hook, swing). It shows through the countdown and fades on that player's own first press (`p.intro`). Lines stack (P1 on top) when both start on the same spot, and stay inside the level box. Solo tutorial levels (with their own prompt) skip it.
- Round and match screens say "P1 wins the round" / "P1 wins the match" with a plain color square, and the pip rows are labeled P1 and P2. The HUD still shows A and L by the pips (they are the keys).
- Checked in Chrome: Rocket 2-2 Versus (stacked lines), Hop Versus 2 (each line over its player; P1's fades on A while P2's stays), solo 1-2, solo 1-1 (tutorial only), the round screen; no console errors.
- Note: on a touch screen the lines still say "Press A", like the level 1 prompts.


## 2026-11-11 — Versus: striped overlap
- Owner: on shared levels the two players can sit on the same spot and P2 disappears. Prototyped seven drawings on a comparison page (X-ray outline, see-through, stripes, drawn apart, floating letters, outline plus letters, and the old eye nudge); owner picked the striped overlap.
- `hrDrawOverlap` (`render.js`): where P1's and P2's bodies overlap, diagonal stripes in P2's color, clipped to the overlap; then P1's letter and both eyes are drawn again on top. Same spot: a fully striped square. Lean and spin are ignored for the overlap box. `hrDrawPlayer(p, part)` can now draw just the letter or the eye; the old eye nudge is gone.
- Checked in Chrome on Rocket 2-1 Versus: partly overlapping and on the same spot, no console errors.


## 2026-11-11 — First upload build
- Built `hopRace.zip` (79 KB, release engine 1.18.30, one `index.html`) for a Coolmath upload.
- Fixed: the release page still had `<script src=editor.js>` (the build keeps tags it doesn't bundle), a 404 and a network request. `index.html` now adds the editor from a small inline script only when the dev `src/main.js` tag is there, so the release never asks for it. Checked in Chrome: the release makes no requests, has no editor, solo and Versus start; the dev page still opens the editor with `?edit`.
- Still in the build: GameAnalytics stubs that log to the console, `window.game` with `win()`, no Coolmath SDK (STANDARDS: [confirm]).

## 2026-11-11 — Hop card shows the run
- The Hop card's mini schematic (title and mode select) showed the old charge hop (squash, dotted aim arc). It now shows auto-run: the square runs across the floor leaning into the run, hops over a block, lands with a squeeze and runs on, fading in and out at the edges (`hrDrawSchematic` in `ui.js`, 2.2 s loop). Checked in Chrome on the title.

## 2026-11-10 — Versus: mirrored levels test
- Owner: on shared levels the two players can sit on the same spot; a 1.5 u offset start would favor one side. Trying mirrored Versus levels on Hop: P1 starts left, P2 on the mirror spot facing left, the flag in the middle.
- `HR_VERSUS.<world>` (same file as the solo levels) holds a world's Versus levels; `mirror: true` levels list their left half and `hrLoadLevel` adds the mirror copy (a solid touching x = 0 becomes one symmetric solid). `hrLevelsOf(world, versus)` picks the list; menus, Play 2P, `hrFindLevel` and `window.game.start` know about it. Worlds without their own Versus levels race on their solo levels as before.
- Tie: both finishing on the same frame gives no point, "Tie! Again" and a replay of the level (`versus:round:tie`).
- Editor: Versus levels are in the level list ("Hop Versus 1"), the right half is tinted "mirror (P2)", the flag stays at x = 0, play-tests run both players, and Duplicate on a Versus level makes another one. The 3-2-1 no longer shows over the level while editing.
- Three levels, bot-checked, no dead ends: Face Off 1.83 s, Climb the Middle 4.48 s (fastest route has a 2-frame jump), Out and Back 5.75 s. Checked in Chrome: both starts mirrored, a same-frame finish ties, one frame earlier wins, Versus level select shows 3 tiles, no console errors.
- Owner liked the three. Added 4 **Chimney Drop** (owner's idea, drawn in ASCII first): size 32, wall-jump up a chimney between a floating grip pillar and the tower's grip outer face (a thin grip strip, so the shaft inside is plain), then drop down the center shaft to the flag. Bot: 4.05 s, 4 wall jumps, tightest window 12 frames, no dead ends. Checked in Chrome, no console errors.
- Next: play the four with two people. Is the Climb the Middle start bump fun or annoying?

## 2026-11-10 — Hop: auto-run set in stone
- Owner: keep auto-run for good. Removed `HR_HOP.autoRun` and the hold-to-charge hop with it (charge and aim, the lunge and back-lean poses, ice slides, the charge-only tuning). `HR_MODES.hop.step` is the run. Level 1's prompt and the world hint now live in the data (`levels/hop.js`, `HR_WORLDS`), not as overrides in the mode.
- The editor's Check (`tools/hop-bot.js`) now plays auto-run: from each landing or wall grab it tries every press frame over the next 2.5 s with 9 hold lengths and follows the jump. Landings are merged per platform, facing, speed and a 1 u grid; without the grid it missed the routes in 8 and 9. All 10 finish with no dead ends, 3.1 s for the whole world: 2.95, 3.95, 3.45, 3.37, 2.63, 2.12, 3.87, 8.77, 3.53, 3.70 s. The status line shows the tightest timing window in frames.
- Saved Hop best times and ghosts are from the charge hop, so they are cleared once on load (`hopRun` flag in the save). Other worlds' times are untouched.
- GDD §3.2 rewritten as the auto-run rules; §5 elements, §6 level one-liners and bot numbers, the juice list and the summary line updated.
- Checked in Chrome: the save reset, the level 1 prompt, a click starts the run, the editor's Check on 1-8 draws its 7-move route, no console errors.
- 1-6 renamed "Ice Ice Jumpy" (owner; was "Low Ceiling", which no longer fit).
- `mechanic.svg` redrawn for auto-run: press to start, tap over a pit, full hold with a somersault over a wall.
- Editor: Save now says what it saved and when ("Saved hop-04 at 20:45"); a second Save says "Already saved" instead of "Nothing to save", which read like a failure.
- Next: the brief still shows the charge hop. The tightest windows (1-4 at 1 frame, 1-7 and 1-9 at 3) are worth playing; they may be grid artifacts.

## 2026-10-28 — Hop: ice pose and droplets
- Owner: on ice, lean further and squash lower to sell the speed, and add droplets from the contact point for slipperiness. On ice the lean now grows with ice speed past `maxLean` to `iceLean` 0.42 u, and the square squashes up to `iceCrouch` 0.2 flatter (and wider). Both ease out in the air and off the ice, and now also after the finish.
- Droplets: white beads flicked up and back from the trailing foot, more and faster the closer you are to full ice speed, plus a 6-drop splash when landing on ice. They arc under their own gravity (the engine's particle gravity is global and zero here), so they're a small pooled system in `render.js` (`hrDroplet`, `hrSplash`, `hrDropsStep`, `hrDrawDrops`, max 64), gone when they fall back to the ice. The sparkles stay.
- Checked in Chrome on 1-5 Thin Ice with frozen frames at full ice speed: lean, squash and droplet trail show; no console errors.
- Next: owner to judge the amount (`iceLean`, `iceCrouch`, droplet rate in `run()`).

## 2026-10-28 — Hop: press to start the run after GO
- Owner: players should still press to start moving, so Versus starts aren't in perfect sync. After the 3-2-1-GO the runner waits for a fresh press (`run()` in `modes/hop.js`), and that press only starts the run, it doesn't jump. The same after a fall. The solo timer still starts at GO, so a slow start costs time. Level 1's prompt is back to "Press A to run, press again to jump!".
- Checked in Chrome: solo 1-2 stands still 1 s past GO with the clock running, then runs on a press; the starting press leaves you grounded and the next one jumps; 2P, A starts while L stays put until L presses.
- Next: decide if a restart should skip or shorten the countdown (restart under 1 s).

## 2026-10-25 — Hop: countdown, then the run starts by itself
- Owner: no press to start; count 3-2-1 and start running, in 2P too. The Versus countdown moved out of `hrMatch` into shared `hrCountdown` / `hrCountBeep` (`main.js`), set for every Versus round and for solo levels of a mode with `countdown: true` (Hop while `autoRun` is on). Solo starts its timer and ghost at GO. `run()` waits while `hrCountdown > 0`, then runs; after a fall you run again at once. The 3-2-1-GO drawing is now `hrDrawCountdown()` in `ui.js`, used by both HUDs. Level 1's prompt is "Press A to jump!".
- Checked in Chrome: solo 1-2 shows the countdown with the runner still, GO at 2.40 s with the clock at 0, 300 ms on the clock 0.3 s later; 2P both runners start at GO; after a fall on 1-1 the runner sets off again; Rocket solo has no countdown. No console errors.
- Note: every restart now waits through the 2.4 s countdown, against the "restart under 1 s" standard. A shorter or skipped countdown on restart is an option.

## 2026-10-25 — Hop: bigger ice boost
- Owner wanted more speed on ice. `iceSpeed` 11 → 15 u/s, `iceAccel` 5 → 9 u/s², so full speed still comes in 1 s. The lean that grows with speed is capped at `maxLean` 0.26 u.
- Measured on flat ice at 15 u/s: tap 0.8 u high, 5.8 u long; full hold 2.2 u high, 12 u long. Timing search: all 10 levels finish; ice levels 9 and 10 got faster (3.9 s and 3.8 s, were 4.2 s and 4.8 s). Run with the owner's uncommitted 6.

## 2026-10-25 — Hop: wall jumps back in auto-run
- Owner: grip walls stopped working. Auto-run turned you around at every wall, grip walls too. Now a grip wall hit in the air holds you like the charge hop did (`p.cling`, slide at up to `clingSlide` 3 u/s, no riding up, let go if the wall ends) and a press wall-jumps you away from it with the normal run jump (hold for higher, somersault on a full hold). On the ground a grip wall still turns you around. A flip in progress finishes fast on the wall.
- Checked in Chrome with the timing search, now also stopping at wall grabs: every Hop level finishes, 7–10 with 1–2 wall grabs (4.2–4.8 s). Level 6 here is the owner's uncommitted edit (no ceiling, ice floors); the committed 6 with the ceiling still can't be finished.

## 2026-10-25 — Hop: ice speeds up the run, jumps off it dash
- Owner: ice should speed you up, and the extra speed should make a jump a longer forward dash at the cost of height. Built: `p.speed` builds from 6 to 11 u/s on ice (`iceSpeed`, `iceAccel` 5 u/s²) and drops back at `groundBrake` 10 u/s² off it; you keep it in the air. Takeoff is up to 35 % weaker at full speed (`dashCost`). A wall resets you to 6 u/s. The lean grows with speed and ice sparkles show when fast.
- Measured on flat ice: tap 1.8 u high/3.5 u long at 6 u/s, 0.8/4.2 at 11; full hold 4.4/6.2 at 6 u/s, 3.2/7.8 at 8.5, 2.2/8.8 at 11 (still flips). The timing search finishes 1–5 (1-5 Thin Ice in 2.9 s, was 3.7 s) and not 6–10. Frozen frame on 1-5 shows the lean and sparkles at 9.5 u/s.

## 2026-10-25 — Hop: run lean, somersault, landing squeeze
- Owner asked for a forward lean while running, a somersault on a hold of 0.4 s or more, and a squeeze on landing. Built: `runLean` .15 (was .06, and the shared decay in `player.js` cut it to .04; running players now skip that decay), eased to 0 in the air. A full hold starts `p.flipT`: one forward turn in 0.4 s (`flipTime`), clockwise when facing right, finishing 4× faster if you land mid-flip. Landing squeeze `landSquash` 0.2 + 0.015 × fall speed, up to 0.4.
- `hrDrawPlayer` takes `p.spin` (clockwise radians) and turns the body, letter and eye together around the center; other modes never set it. A flip cut off by the finish settles upright (`player.js`).
- Checked in Chrome with frozen frames on 1-4: the lean while running, a 135° roll mid-jump, and a 44 % squeeze on landing (before the cap went from .45 to .4). Timings: a 40-frame hold flips from 0.40 s to 0.80 s and lands at 0.88 s; shorter holds don't flip.

## 2026-10-25 — Hop: softer auto-run jump
- Owner: the jump popped up too fast. Every jump launched at 20 u/s and a tap was made by cutting the speed on release, so every jump had the same hard burst and an abrupt stop. Now it takes off at 12 u/s (`runJump`) and holding lowers gravity to 12 (`holdGravity`) for up to 0.4 s (`holdTime`); `runCut` is gone.
- Measured: tap 1.8 u high and 3.4 u long, 0.27 s to the top; full hold 4.4 u high and 6.1 u long, 0.55 s to the top (was 0.47 s at 20 u/s). The timing search still finishes 1–5 and not 6–10.

## 2026-10-25 — Hop: auto-run with a standard jump
- Owner: charging while running was too tight. Switched to a standard jump: a press jumps at once (20 u/s), holding keeps rising, letting go while rising cuts the upward speed to 6 u/s (`runJump`, `runCut`). Height by hold: 1 frame 0.7 u, 6 frames 2.1 u, 15 frames 4.0 u, 25+ frames 4.6 u. Launch stretch, landing squeeze and dust stay; the charge squash is gone. Hint "Press: jump · Hold: higher", level 1 prompt "Press A to run, press again to jump!". A mid-air wall turns you around at full run speed.
- Checked in Chrome: the per-jump timing search finishes 1–5 (2.9–3.9 s) and not 6–10. In the real game loop, the player leaves the ground 1 frame after the press.
- Next: owner plays 1–5; then decide on 6 (ceiling gap) and on grip walls for 7–10.

## 2026-10-25 — Hop: auto-run keeps the charge hop
- Owner asked to keep the hop's physics and animation in auto-run: hold to squeeze, release to jump with more power. Answers: you keep running while you charge, and the power sets the angle (no aim sweep). Built in `HR_MODES.hop.run()`: power and speed as before (1.1 s, 9–20 u/s), angle 18°–80° with power, squash and a back lean growing with power, charge ticks, the eye looks along the hop. Running off an edge while charging loses the charge after 0.08 s. A mid-air wall bounces at 35 % and turns you around. The world hint is back to "Hold: charge · Release: hop"; level 1's prompt is "Press A to run. Hold, then let go to jump!". Removed `runJump` and `runCut`.
- Checked in Chrome with a search over wait and hold timings per hop: levels 1, 2, 4, 5 and 6 can be finished (6 needs the low flat hops). 3 and 7–10 can't. Hop 3's 3 u steps are too short to charge for its 2.5 u climbs while running. Seen in play: the squash and lean show while running, and a 0.7 s charge already carries you 4 u, to the gap's edge in 1-1.
- Next: owner plays; decide on charging while running vs. slowing down, and what to do with 3 and 7–10.

## 2026-10-25 — Hop: auto-run test
- Owner asked for Hop with automatic running and a tap to jump. Their answers: a switch inside Hop (`HR_HOP.autoRun`, on now; false is the old hold-to-charge hop), hold for a higher jump, every wall turns you around, and the first press only starts the run. Built as `HR_MODES.hop.run()`: 6 u/s run, 20 u/s jump (4.8 u high when held, about 1.5 u on a tap), 0.08 s coyote time. Level 1 has a new prompt and the world hint changed (`HR_MODES.hop.prompt`, used by the prompt drawing in `ui.js`).
- Checked in Chrome with a simple bot (jump when a wall or a drop is ahead, 140 timings): levels 1–5 finish in 3–4 s; 6–10 never do. Hop 6's gap is under a 2.5 u ceiling, and a running jump there carries only about 2 u. 7–10 climb shafts by clinging to grip walls, which turning around rules out. Real keyboard play finished 1-1.
- Not changed: the editor's Check (`tools/hop-bot.js`) still simulates the charge hop, and saved best times and ghosts are from the charge hop.
- Next: owner plays 1–5, then decides what to do with 6–10.

## 2026-10-25 — Title world cards: no blank screen on a finished world
- Owner: clicking a world card on the title gave a blank screen ("Cannot read properties of undefined (reading 'id')"). With every level of a world finished, the card asked for level -1. It now starts the last level played in that world, or its first (`hrCardLevel`). Play 1P/2P already had a fallback, so they worked.
- Checked in Chrome with every level marked finished: all four cards start a level, no console errors.

## 2026-10-25 — Climb: the cup breaks on resistance
- Owner found that tapping (presses under 0.2 s) with the cup stuck on a wall could teleport the body under a platform. Creeping turned the arm into a solid, and the push-out moved the body to the far side, so the cup never let go. Now, if creeping would put the body into a solid or the arm through one, the cup breaks at once (`resisted()`, `hrClimbArmCuts()`). Then the press whips as it does after a hold past 0.2 s.
- Checked headless on every Climb wall face, with taps of 3, 6 and 11 frames from 16,428 starts. Body or arm through a solid with the cup still on: 2,774 before, 0 after. Taps still lift the body more than 1 u in 5,038 starts (6,134 before; the difference is climbs that only worked by clipping).
- Not touched: a whipping arm (cup off) can still cut through a corner, because only the head and the body collide.

## 2026-10-23 — Title shows the worlds
- A cold playtester never realized there were worlds besides Hop: they were behind "Levels". The title now has a row of the four world cards (same as Mode select) under the Play buttons, labeled "or pick a world"; a card starts that world's next level, solo. Play 1P / Play 2P are unchanged, so it's still one click to playing. The Levels button is gone, Settings is a small button top right, the title is a bit smaller and the idle hopping square was removed to make room. GDD §8 updated.
- Checked in Chrome at 1568×762 as a mockup first, which the owner approved.
- Level select and Mode select are now only reached from Pause ▶ Levels, so there's no way from the title to pick a specific level or a Versus level. Next: decide on Versus from the cards, and whether Hop's yellow card (outline only on the yellow title) needs a fill.

## 2026-10-23 — Hop: no bigger eye on high hops
- Owner: the eye growing on the \ was too much. Removed `HR_HOP.eyeGrow`; the eye keeps its size and just looks up along the aim. The eye still stays put on a backward lean, so it doesn't cover the letter.

## 2026-10-23 — Hop: high hops lean back
- Owner asked for a \ for high hops, to mirror the / lunge. Answers to my questions: build it with power × aim height, 0.25 u like the /, no carry into the jump (the launch stretch stays), and a wide, bigger eye. While charging, the lean is now `HR_HOP.lean × lunge − HR_HOP.backLean × power × aim height`, so past full charge the \ turns smoothly into the / through square as the aim drops. The eye grows up to 15 % (`HR_HOP.eyeGrow`, `p.eyeGrow`) and stays put on a backward lean, because sliding back with the top put it over the letter.
- Checked in Chrome on 1-2: the lean builds from 0 to −0.25 u by 1.22 s (full power, aim 80°); frozen there, it reads as a \ with the big eye on the front corner and the letter visible. No console errors.

## 2026-10-23 — Hop: lunge pose carries into the jump
- Owner asked for the / pose to last into the jump and ease back to square. A release with any lunge in it now keeps the pose (`p.lunge`, `HR_MODES.hop.easeLunge`): held for the first 35 % (`HR_HOP.lungeKeep`) of the airtime back to launch height (at least 0.3 s), then eased to square. The launch stretch is scaled down by the lunge, so a full lunge doesn't stretch up. Landing, clinging, respawning and finishing end it.
- Checked in Chrome on 1-2 with a frame-stepped full lunge: 0.44 × 0.64 with the lean until 0.10 s, square by 0.30 s (airtime 0.32 s). No console errors.
- The airtime is to launch height, so a lunge off a ledge is square before it lands lower down.

## 2026-10-23 — Hop: narrower lunge, lower eye
- Owner: the lunge pose should be narrower, height is good, and the eye a little lower. Pinch .47 → .57, so the pose is 0.44 × 0.64 u at the flattest aim. The eye drops up to 0.08 u (`HR_HOP.eyeDrop`, `p.eyeDrop`), still following the lean.
- Checked in Chrome on 1-2, frozen at the flattest aim. No console errors.

## 2026-10-23 — Hop: lunge pose stays low
- Owner asked for the lunge pose to be shorter than the normal square, about 0.64 u tall. Past full charge the squash now eases from 45 % to 20 % (`HR_HOP.lungeCrouch`) instead of to nothing, and the side pinch is 0.47, so the width stays 0.52 u. The pinch no longer makes the player taller (`hrSquashY`).
- Checked in Chrome on 1-2 with a frame-stepped hold: 1.02 × 0.44 u at full charge and highest aim, 0.52 × 0.64 u at the flattest aim, with the / lean and squint. No console errors.

## 2026-10-23 — Hop: lunge leans forward and squints
- Owner asked to flip the lean to a / (forward, into the hop) and make the eye squint a little. The top now slides toward the facing side, and the eye narrows to 65 % open at the flattest aim (`HR_HOP.squint` .35, `p.squint`), easing back when you let go. A blink still closes it fully.
- Checked in Chrome on 1-2, frozen at 2.3 s of hold: a / with a narrowed eye on the leading top corner. No console errors.
- Next: play it and judge both amounts.

## 2026-10-23 — Hop 1-4 marked "needs improvement"
- Owner flagged 1-4 The Wall as needing improvement. Marked in GDD §14 (open question) and with a comment on the level in `levels/hop.js`. No change to the level yet.
- Next: note what's wrong with it, then rework it.

## 2026-10-23 — Hop: lean back into the lunge
- Owner asked for the lunge pose to lean back like a \. With the side squeeze, the top of the player now slides back away from the hop while the bottom stays planted: a parallelogram, up to 0.25 u at the flattest aim (`HR_HOP.lean`, `p.lean`). The letter and the eye follow the lean. The player is drawn with `drawPoly` only while it leans, and with `drawRect` otherwise.
- Checked in Chrome on 1-2, frozen at 2.3 s of hold (flattest aim): it reads as a \ with the eye on the leaning top. No console errors.
- Next: play it and judge the amount; on a grip wall the top leans back toward the wall, which is untested.

## 2026-10-23 — Hop: charge ticks follow the lunge
- Owner asked for the audio ramp to cover the flat lunge too. The charge ticks used to stop at full charge. Now they count charge plus the lunge amount (the same value that drives the side squeeze), so past full charge they keep rising as the aim drops flat, from 2× to 2.6× the base pitch (`HR_HOP.lungePitch`), and step back down when the aim swings up again.
- Checked in Chrome on 1-2 with a frame-stepped 4 s hold: 8 ticks to full charge (1.1 s), a pause while the aim is near the top, 7 rising ticks to the flattest aim (about 2.05 s), then falling ticks as the aim swings back up. The top step is capped so the turn doesn't tick twice. No console errors.
- Next: listen to it. Judge whether the pause at the top of the aim reads as "high hop" or as the sound cutting out.

## 2026-10-23 — Hop: the eye shows the aim
- Owner asked to hint the direction with the eye. While you charge, Hop sets `p.look` to the aim direction and the pupil springs toward it, to the edge of the eye (`hrPlayerStep` in `src/player.js`; other modes don't set it). It follows the sweep, and faces left when you charge on a wall that's on your right.
- Checked in Chrome on 1-2 with frame-stepped holds: the pupil's angle stays within 2° of the aim from 25° to 80° and back. No console errors.
- Next: play it and judge whether the eye is readable at speed in versus, where both players charge at once.

## 2026-10-23 — Hop: no aim arrow, no power bar
- Owner asked to remove both. While you charge, nothing is drawn around the player now (`HR_MODES.hop.draw` is empty); the squash and the side squeeze are the only feedback for power and aim. GDD §3.2, §5 and the palette line updated.
- Next: play 1-1 cold and check a new player can still read when to release.

## 2026-10-23 — Hop: side squeeze for flat hops
- Owner asked for a third part to the charge animation. Holding past full charge sweeps the aim back down toward a long, flat hop, so the squash toward the floor now turns into a squeeze from the sides as the aim drops: at the flattest aim (18°) the player is 35 % narrower and about 17 % taller (`HR_HOP.pinch`, new `p.pinch`). Before full charge nothing changes. GDD §5 juice list updated.
- Checked in Chrome on 1-2 with frame-stepped holds: the player is 1.27 × 0.55 at full charge and highest aim, square at about 50°, and 0.65 × 1.17 at the flattest aim. No console errors.
- Next: play it and judge whether the squeeze reads as "long and flat", and whether 0.35 is the right amount.

## 2026-10-23 — Hop: launch arrow instead of the arc
- Player feedback: the full dotted arc telegraphed where you land and took the thrill away. While you charge, Hop now shows a short ink arrow along the launch direction instead (`HR_MODES.hop.draw`). It is 0.5–0.9 u long, growing with power, and starts 1.3 u from the player's center so it clears the power bar at every aim angle (18°–80°). GDD §3.2 and §5 updated.
- Checked in Chrome on 1-2: the arrow draws and sweeps with the aim, and there are no console errors. The mode-select card's schematic still shows a dotted arc, as an illustration of the hop.
- Next: playtest whether the jumps (especially 1-6 Low Ceiling and the wall levels) are still readable without the arc.

## 2026-10-23 — Climb 4 draft from the editor
- Owner added `climb-04` (draft, "New Level", size 26): a start ledge on the left (top 3), a safe pit floor across the middle (top −3.25), a floating block (x 1…4, y −0.25…3), the flag ledge on the right (top 3.75, flag at x 10.25) and a post on it past the flag (x 11.75…13.5, up to 8.75). Not named yet; not checked with a bot.

## 2026-10-23 — HUD buttons readable over ink
- Owner: the pause and restart buttons must be visible against ink (Rapid Fire's right wall and the Climb 4 draft's post reach the top of the screen under them). They are now ink discs with the icon cut out in the world's background color and a 3 px background-colored rim (`chip: true` on the playing screen's buttons in `hrUiButtons`). Over the background they read as solid ink buttons, like the filled menu buttons; over ink the icon and rim show. Menu icon buttons (back) are unchanged.
- Checked in Chrome on Rocket 2-1 with an ink rectangle drawn under the lower half of both buttons: both halves readable. The timer and level label are still plain ink text, so they would vanish over ink too.

## 2026-10-23 — Rocket draft: Over the Top (from the owner's sketch)
- New hidden draft `rocket-11` "Over the Top" (size 28), drawn from the owner's sketch: start on a pit floor between two steps (left) and a tall tower (right); blast up the steps to a tall left wall, then arc right over the tower to the flag ledge. The left wall stops at y 6.3, under the HUD, so the pause button stays on the background (the sketch runs it to the top edge).
- Random-press bot (presses every 0.1–0.8 s, 150 runs, 30 s cap; it now runs the shared rocket update each frame, which the first try forgot): 2-1 finishes 109, 2-3 66, Over the Top 2–4, slowest ~16–20 s. 134 runs reach the steps, 35 get high on the left wall, 23 pass over the tower. Tower height is the knob: top 4 → 4/150, 3 → 5, 2 → 21, 1 → 39.
- Owner reworked it in the editor and made it live as 2-4 "Rapid Fire" (`draft` flag removed): the steps became one tall left wall (x −14.5…−5, up to y 8), the pit floor is wider (from x −7.25), the tower is x 0…6 up to 4.25, and a wall hangs from the top over the right end of the flag ledge (x 10.5…15.25, down to y −3.25). Flag at x 8.75. Not re-checked with the bot.

## 2026-10-23 — Climb 4-3: lower tooth moved down
- Owner edit: 4-3 The Wall's lower tooth is 0.5 u lower (top y −4.5 → −5). Not re-checked with a bot.

## 2026-10-23 — Climb: soft touch on walls (testing)
- Owner asked: quick presses shouldn't detach the arm from a wall, to reward a soft touch where slow and steady can win. While the cup is stuck to a wall face, a press creeps the arm around the cup at `HR_CLIMB.creep` 2 rad/s, levering the body (on a wall to your right, up and in); only a hold past `HR_CLIMB.peelTime` 0.2 s peels it off and whips at full speed. If creeping would push the body into a solid, the arm holds. `peelTime = 0` brings back peel-on-press.
- Walls only. First tried on every surface: the cup then also held on the floor, so a player who only tapped never moved (0 of 30 tap-only runs left the start).
- Measured on 4-3's wall (cup at y −3): taps creep the body from y −3 to −1.35, where it stands on the lower tooth; a steady hold peels at 0.2 s.
- Bot (random hold/release 0.03–0.63 s, 100 runs): 4-1 100, 4-2 98, 4-3 86 finish (before: 100, 100, 87). Holding alone: finishes 4-1 in 7.9 s, fails 4-2 and the new 7 u 4-3.
- Blind tapping (presses 0.03–0.17 s, 50 runs) got worse, not better: 40 / 20 / 9 finish (before: 50 / 50 / 46). Before, every tap was a small whip, so mashing climbed nearly every time; now blind taps creep until the body meets the wall and then stall until you hold. Bots can't tell whether deliberate creeping feels good: it needs a person.
- Next: play 4-1 to 4-3. Things to judge: is the creep speed right, is 0.2 s a natural line between a tap and a hold, and does the stall when the body meets the wall read clearly.

## 2026-10-23 — Climb 4-3 shorter wall, Grapple 3-3 higher ceiling
- Owner edits in the level editor. 4-3 The Wall: the wall is 7 u (top y 3 → 1), the flag moved from (8, 3) to (12, 1), and the top tooth went with the lost height; the two lower teeth are now plain solids instead of the `hrClimbTeeth(102947, …)` line. 3-3 Let Go: the ceiling past the flag is higher and longer (x 2.5…15 at y 5.9–6.4 → x −5…14.5 at y 7.1–7.9).
- Not re-checked with a bot: the 4-3 numbers logged earlier (holding alone fails, 157 of 200 random runs finish) were for the 9 u wall.

## 2026-10-23 — Rocket 2-1: lower block, flag further right
- Owner edit: Blast Off's middle block is 3 u tall (top y 0 → −1) and the flag moved from x 9 to 10.25. Owner playtest: very easy to clear, as a first Rocket level should be.

## 2026-10-23 — Versus: each round is a random level of the world
- Owner: Versus shouldn't repeat the same level every round. The level you pick starts the match; each next round draws a random level from the same world (`hrNextVersusLevel` in `src/main.js`), with no repeats until every unlocked level of the world has come up, and never the same level twice in a row. Restart (R) keeps the round's level. Rematch starts a new match on a random level too. The editor's play-test stays on its level.
- Checked in Chrome through 24 rounds each: Hop goes through all 10 levels before any repeats; Rocket (3 levels) and Climb (3) cycle with no back-to-back repeat. No console errors.

## 2026-10-23 — First levels saved from the editor
- The owner's first real saves (Chrome file access works): 1-6's ceiling bottom −2 → −1.5 (2.5 u over the gap; its comment updated by hand), 2-1 Blast Off's two low bumps → one block at x −1…1 up to y 0, 2-3 Knock Knock's gate button (−3, 2.5) → (−10.5, 4.5).
- Bot on 1-6: finishes, no dead ends, 5.7 s; the hop under the ceiling now takes 72 of 163 hold lengths (60 before). Rocket has no bot: 2-1 and 2-3 are unchecked until played.

## 2026-10-23 — Level editor
- Owner asked for one; chose in-game and debug only, saving straight into `levels/<world>.js`, all four worlds. New `tools/editor.js`, loaded by `index.html` after `main.js` and left out of `build.json`. Hooks in the game are no-ops without it: `hrEditDef` (the editor's level, played in place of the list), `window.hrEditor?.update()` / `render()` / `fitCamera()`, and a test run's finish saves no time or ghost.
- Editing: select, drag, resize by edges, draw new solids, nudge with arrows, grip/ice/sticky/no-grip keys, floor/floating/hanging, solid ↔ gate (Rocket), duplicate, delete, level size, undo/redo, new and duplicated levels, drafts. The overlay shows a grid, the level box, the HUD's no-go spots, the kill line, the flag's box and the prompt. E plays the level from its start (Shift+E from the mouse), E comes back; finishing comes back with the time.
- Saving uses Chrome's file access (the folder is remembered in IndexedDB). Only the edited levels' entries in the file are rewritten: comments stay on their lines (by each solid's place in the file), new levels go at the end of the list, and Climb's teeth stay one `...hrClimbTeeth(...)` line unless a tooth is edited (`hrClimbTeeth` marks its teeth with a hidden `_teeth`). `hrEditor.selfTest()` rewrites all 26 levels and compares: all match except 2-5 and 5-2, which write `.5` where the editor writes `0.5`.
- Check (Hop) runs `tools/hop-bot.js` on the level as it is, draws the route as numbered hops and dead ends as red crosses. The bot now also returns `routeSpots` and `deadSpots`, and can run on a level that's already loaded.
- Tested in Chrome (1512×806) with simulated mouse drags over several frames and a stand-in folder (the real folder picker is a permission prompt for the owner): move, undo, new solid, ice, edge resize, play-test and return, bot check, saving 1-8 + Climb 3 + a new level (only the edited lines changed; all three files still parse), a second save of the same level, an edited tooth written out as numbers, and a Rocket gate. Fixed along the way: comments kept their original spacing, a failed save of the remembered folder could hang, and an edited tooth's comment repeated on every tooth.
- Not done: deleting a level (remove it from the file by hand), Phase (rejected), a hanging flag toggle.

## 2026-10-23 — Fix: takeoff teleported you onto the wall
- Owner, on 1-9's top ledge: jumping teleported the player back onto the grip wall. Cause: standing on a top at y 1, your center is 1 + 0.4 = 1.4, and 1.4 − 0.4 = 0.9999999999999999, so on the takeoff frame Hop's wall check found your feet inside the floor, pushed you out its left side, and the grip face caught you. Reproduced: every hold from x 7.8 ended at x 6.6, clinging.
- Fix: Hop's wall check uses the slightly short box (`hrOverlapSolid(..., .1)`) that Rocket and Grapple already used "so the floor we rest on doesn't count".
- Checks (Chrome): the same jumps now go forward. A jump from every standable spot in 1-1 to 1-10 (840, every 0.25 u): none is pushed backward on takeoff. Bot, all 10: all finish, no dead ends; 1-9 is 6.1 s (was 6.8, the glitch cost the bot time there); 1-7 to 1-10 still can't be finished with their grip walls turned plain.

## 2026-10-23 — Grip walls: 0.5 u/s slide while charging
- Owner: climbing took too much work (too many wall jumps). Of the options (steep aim on walls, ledge grab, keeping some upward speed, a slower slide, shorter climbs) the owner picked the slower slide: `HR_HOP.clingChargeSlide` 1.5 → 0.5 u/s. Earlier measurement from the 1-7 test cling: 32 of 50 hold lengths climb at 0.5 (26 at 1.5, 39 at 0).
- Bot, 1-7 to 1-10: all finish, no dead ends (6.0, 7.0, 6.8, 6.8 s); with grip walls turned plain none can be finished.
- Still open if climbs feel long: start the aim steep on walls, or a ledge grab near the top.

## 2026-10-23 — No riding up grip walls
- Owner: launching into a grip wall hard enough slid you up the whole wall. The cling kept your upward speed and only slowed it at 12 u/s², so arriving at 15 u/s carried you about 9 u. Now a cling stops you (upward speed 0), as GDD §3.2 already said.
- That alone would trap you at the foot of a grip wall on your right: you always faced right on the ground, so every jump clung straight back on at floor height and dropped. Now landing against a grip wall turns you away from it (plain walls don't, so you can still hop over a bump you slid into).
- Checks (Chrome): the highest cling from one jump off 1-7's shaft floor is y −0.2, under the ledge top (0); after sliding down to the foot of the right wall you face left. Bot, 1-7 to 1-10: all finish, no dead ends (6.4, 7.5, 7.6, 7.0 s); with every grip wall turned plain, none of the four can be finished, so climbing is the only way.
- 1-7 and 1-9 need only one cling: cling to the far wall, then hop onto the top of the hanging grip wall. If they should take a real zigzag, the hanging walls can be made lower than the ledge.

## 2026-10-23 — Grip walls: a slower slide while charging
- Owner: holding still while charging was too easy. Now charging slows the slide to 1.5 u/s (half the normal 3) instead of stopping it: `HR_HOP.clingChargeSlide` (0 = hold still, 3 = no slower) replaces `gripWhileCharging`.
- From a cling in 1-7, 50 hold lengths (0.05–2.5 s), holds that land higher or on top of the wall: 0 u/s 39 (from 0.30 s, best +2.4 u) · 0.5 32 · 1 29 · **1.5 26 (from 0.45 s, best +2.4 u)** · 2 18 (from 0.50 s, best +2.1 u) · 3 7 (from 0.65 s, best +1.1 u). If 1.5 still feels easy, 2 is the next step.
- Bot, 1-7 to 1-10: all finish, no dead ends; 6.2, 7.1, 7.6 and 6.6 s. 1-1 to 1-6 have no grip walls.
- Next: play 1-7 to 1-10 again.

## 2026-10-23 — Grip walls hold you while you charge
- Owner, playing 1-7: "I can't reliably climb the walls fast enough, I slide down before I can climb up." Measured from a cling 3 u across from the other wall (1-7), trying holds of 0.1–2.5 s: sliding while charging (3 u/s), only 0.7–0.9 s gained height (3 of 25, at most +0.9 u); longer holds slid off the wall. The aim starts flat and reaches steep only after about 1 s, so the slide ate the climb. The bot climbed because its timing is exact.
- Now the wall holds you still while you hold the button; you slide only when you let go of it. Same test: 13 of 25 cling higher (+0.1 to +2 u, from 0.3 s), 7 more (0.8–1.4 s) land on top of the wall. Switch: `HR_HOP.gripWhileCharging` (false = the old slide).
- Bot re-run, all 10 Hop levels: all finish, no dead ends. Changed: 1-7 5.8 s (was 6.6), 1-8 6.7 (7.4), 1-9 6.5 (7.6), 1-10 6.5 (6.7); the climbs in 1-7 and 1-8 now take 40–60 of 163 hold lengths.
- Next: play 1-7 to 1-10 again with the grip.

## 2026-10-23 — Hop 4–10 built, with a level bot
- Hop's ice was drawn but did nothing: landing on it stopped you dead. Now it follows GDD §3.2: a landing over 2 u/s keeps 80 % of it, the slide slows at 0.8/s, you can charge while sliding, walls stop a slide, and sliding off an edge drops you (`HR_HOP.slide`).
- New `tools/hop-bot.js` (debug only, not in `index.html`): from every spot you can stand or cling, tries every hold length (0.13–2.8 s, after waits of 0, 0.2, 0.5 and 1 s for slides) and follows each jump. It reports the fastest route (each hop costs a 0.5 s pause so it can't win by tapping), how many hold lengths make each hop, and dead ends.
- Levels 4–10 as in GDD §6. Bot results (s is the bot's play time; "tightest" is the fewest hold lengths of 163 that make a hop on the route):

  | Level | Bot | Hops | Tightest | Dead ends |
  |---|---|---|---|---|
  | 1-4 The Wall | 5.0 | 4 | 17 | 0 |
  | 1-5 Thin Ice | 3.7 | 2 | 87* | 0 |
  | 1-6 Low Ceiling | 5.7 | 5 | 60* | 0 |
  | 1-7 Grip | 6.6 | 6 | 47 | 0 |
  | 1-8 Which Wall? | 7.4 | 7 | 31 | 0 |
  | 1-9 Slide and Climb | 7.6 | 6 | 9 | 0 |
  | 1-10 The Gauntlet | 6.7 | 7 | 29 | 0 |

  \* not counting the last hop: the bot finishes with a long leap at the flag box that only a few hold lengths make, but landing short of the flag and hopping again is easy.
- Design changes found by the bot: Low Ceiling's gap went from 4 to 5.5 u and its ceiling from 2.2 to 2 u, because 88 of 163 hold lengths made it under. Which Wall?'s first version (a plain wall across a shaft from a grip wall) can't be finished: a 35 % bounce off a plain wall never climbs. It is now a cliff with a plain foot and a grip top half, with a grip pillar in front.
- Found and kept: at the foot of a grip wall on your right, every jump goes into the wall and clings higher, because you always face right on the ground. It reads as the way a climb starts (GDD §3.2).
- Checked in Chrome at 1512×750: all seven levels draw cleanly; the top 1.5 u stays clear for the HUD.
- Next: play 1-4 to 1-10 cold. Bot times are not human times; the GDD's 8–20 s first clean run needs a person.

## 2026-10-22 — Launcher, rope and hook in the player's color
- Owner: the launcher disappeared when it pointed into the floor, because it was ink on ink. The barrel (Rocket and Grapple), the rope and the hook ring now use the player's color; the hook keeps its white center, and the barrel still fades while cooling down. Rockets and blasts were already in the owner's color. The dotted sight lines stay ink: they stop at the first solid, so they never sit on ink.
- Checked in Chrome (1512×806): 2-1 Versus with both launchers pointing into the floor (blue and red both show); 3-1 with the hook stuck under the first pillar (rope and hook show). No console errors.
- Next: unchanged (outline Climb 4–10).

## 2026-10-22 — Climb grows into World 4
- Owner decision: Climb is a core world, replacing the rejected Phase. `lab: true` is off its `HR_WORLDS` entry, so the card loses the "LAB" tag and shows "x/10 done" like the other worlds; 4–10 show as not built yet. Its GA id stays `world05`; the HUD already reads "4-x".
- GDD: v1 is four worlds, 40 levels, so the hat thresholds (3 … 40) stand and the rebalance question is closed. New §14 question: Climb shares Rocket's coral; keep it or move it to yellow.
- Next: outline Climb 4–10 (levels that need the release: gaps, overhangs), then build them.

## 2026-10-22 — Phase rejected and hidden
- Owner decision: Phase feels very weak. It is hidden, not deleted: `hidden: true` on its `HR_WORLDS` entry makes `hrLevelsOf()` return no levels, so it has no card on the mode select and Play 1P / 2P and `window.game.start` can't reach it (a save whose `last` is a Phase level falls back to the first unfinished level). `src/modes/phase.js` and `levels/phase.js` stay loaded.
- The HUD's world number now skips hidden worlds (`hrWorldNumber`), so Climb reads "4-1". GA ids are unchanged (Climb is still `world05`).
- GDD: v1 is three worlds, 30 levels; Phase is listed under §13 Rejected modes with §3.5 kept for reference; hat thresholds need a rebalance to 30 (§14).
- Next: play 2-1 to 2-3 and 3-1 to 3-3 with the new clockwise launchers; decide Climb (keep, grow or cut).

## 2026-10-22 — Grapple: the launcher turns clockwise
- Owner decision: Grapple's launcher turns clockwise like Rocket's, and firing doesn't reverse it (`reverseSpin` stays off). It still starts pointing up and forward and freezes while the hook is out.
- Bot check (Chrome, 200 random hold/release runs per level, same seeds both ways), clockwise vs the old counterclockwise: 3-1 81 vs 74 finishes (best 1.1 vs 1.4 s); 3-2 55 vs 41 (best 1.3 vs 1.7 s); 3-3 57 vs 38 (best 1.3 vs 1.5 s). Falls per run about the same or lower. Holding alone fails every level both ways. No errors.
- So clockwise doesn't make 3-2 worse; the GDD §14 question on reversal is closed. Bot times are not human times.
- Next: unchanged (play 4-1 to 4-3), plus a replay of 3-1 to 3-3 to feel the new direction.

## 2026-10-22 — Rocket: the launcher always turns clockwise
- Owner decision: firing no longer reverses the launcher. It always turns clockwise at 3 rad/s (before, it started counterclockwise and flipped on every shot). The mode select schematic already turned clockwise.
- It still starts pointing down and back, so a press right away blasts you up and forward. After a shot you now wait for the launcher to come round again instead of it swinging back toward where it was.
- Rocket 1–3 aren't re-checked with a bot yet: aim windows after a shot change, so play 2-1 to 2-3 to see whether any chain of shots got harder.
- Next: unchanged (play 4-1 to 4-3), plus a quick replay of 2-1 to 2-3.

## 2026-10-22 — Rocket: dotted sight line
- Owner asked: an aim line on the Rocket launcher like Grapple's. Same look (faint ink dots 0.7 u apart, fading with distance, up to about 17 u). It stops at the first solid, gates included, or at an unpressed button, which is where the rocket would explode. Rockets fly straight, so the line is exact. It hides during the 0.1 s cooldown, the same as Grapple hides it while the hook is not ready.
- It doesn't stop at the other player in Versus, so it doesn't point the other player out as a target.
- Headless check (Chrome, 1280×720): 2-1 and 2-3 draw it with no errors; pointing into the floor shows no dots.
- Next: unchanged (play 4-1 to 4-3).

## 2026-10-22 — Stars removed: times only
- Owner decision: no star system; a level is scored only by its time. The target is your own best, which the ghost already replays.
- Level data: `par` and `expert` removed from all levels. Save: each level stores only `bestMs` (an old `stars` field is ignored, so existing saves keep their times).
- Level complete: the time counts up, then the gap to your old best pops in ("-2.0" with "Old best 8.3", or "+1.2" with "Best 6.3"). A first finish shows only the time. The fanfare for a new best plays at 0.9 s instead of after the stars.
- Level select: tiles show the best time; a tile with no time shows its number centered. The highlight and the Play fallback go to the first level not finished yet. World cards show levels finished ("1/10 done") instead of a star total.
- Unlock rule: `'stars'` removed; `'linear'` now means "finish the level before". GA: `level:stars` removed.
- GDD: hats (not built yet) now unlock at 3, 6, 10, 15, 20, 25, 32 and 40 core levels finished. New open question in §14: should any hat reward speed?
- Headless check (Chrome, 1280×720 and 800×450): first finish, new best and slower run on 1-1 all show the right gap and save the right best; Play with no `last` goes to 1-2 after 1-1 is finished. No script errors.
- Next: unchanged (play 4-1 to 4-3).

## 2026-10-22 — Mode select: one schematic per world
- Owner noticed: every world card showed the same hop animation. Each card now loops its own button meaning, drawn with the world's own pieces:
  - Hop: squashes while the aim arc fades in, then hops along it.
  - Rocket: the launcher spins; at the press it points down and back, a blast ring goes off at the feet and throws the square up and over.
  - Grapple: the hook flies to the ceiling, the square swings across the gap on the rope, lets go and lands on the far ledge.
  - Phase: solid square, melts into a puddle, rises as gas rings, condenses at the top and falls back as a square (a seamless loop).
  - Climb: the arm turns clockwise over the top until its head sticks to a step as a suction cup, then levers the body up onto it.
- Checked with a contact sheet of each loop at 8 times, and the mode select at 1280×720 and 800×450.
- Next: unchanged (play 4-1 to 4-3).

## 2026-10-22 — Title: Play 1P and Play 2P
- Owner asked: two Play buttons on the title instead of one, both going to the last level played instead of Hop 1.
- **Play 1P** starts it solo and **Play 2P** starts it as a versus race. The last level started (solo or versus) is saved as `last` in `cm_hop-race_save`. A new player with no `last` still gets the first level under 3 stars. Play 1P has keyboard focus.
- Headless check: a new save goes to hop-01. After phase-02, 1P goes to phase-02 solo and 2P to phase-02 versus. After a versus race on rocket-02, 1P goes to rocket-02, and it still does after a reload. The title fits at 1280×720 and 800×450.
- GDD §8, §12 and changelog updated.
- Next: unchanged (play 4-1 to 4-3).

## 2026-10-22 — Phase: the eye no longer jumps through slabs
- Owner noticed: as gas (or liquid), the eye could jump through a slab. It was drawn at the center of all the drops, so when the drops split around a slab or wrapped around its end, that center landed inside the slab or on its far side.
- The eye now rides one drop (the square's middle one, or the drop nearest the eye if that one is lost) and sits at the center of the drops within 3 drop sizes of it. Drops can't pass through a slab, so the eye can't either. As gas it no longer floats 0.25 u up into the ceiling it presses against.
- Condensing pulls the rings toward the eye, and the square packs at the eye. Before packing, it is pushed out of the level from the eye's side. Before this change, a square that packed under a slab could pop up through it.
- Headless check (4-2, gas wrapping around the middle slab): the old center was inside the slab for 16 and 8 frames in two runs. The new eye was never inside, and squares packed under the slab stayed under it.
- Next: unchanged (play 4-1 to 4-3).

## 2026-10-22 — Phase: World 4 prototype, levels 1–3
- New mode `src/modes/phase.js`, ported from the prototype's Flow with the GDD's press cycle: each press goes solid → liquid → gas → solid. Presses under 0.15 s apart and presses while condensing are ignored. The drop physics (pour, heap, friction) is the prototype's. Gas rises and drifts. Condensing pulls the rings together for 0.5 s, then packs them into a square that falls. Drops below the kill line are lost; under 12 drops, or gas floating off the top, sends you back to the start. Finish: 40 drops touching the flag.
- Drawing: tilted ink slabs; a tilted square with its letter and eye while solid; filled drops while liquid; hollow rings while gas. The eye floats with the drops. Splash on melt, puff on evaporate, a click and a stretch on freeze. New sounds: melt, evaporate, freeze.
- Shared hooks (game folder only): `hrRespawn()` in `player.js`; optional mode hooks `finished(p)`, `drawPlayer(p, nudge)` and `warp(p)` (used by `window.game.win()`).
- Levels: 4-1 Melt (one slope), 4-2 Switchback (three slopes), 4-3 Spill (stop before the edge, hop across the pit, melt again). Headless bot (Chrome): 4-1 3.3 s and 4-2 10.9 s with one press. 4-3: one press always falls in; the hop works when you evaporate up to 1.5 u before the edge or up to 1.7 u past it (0.4–0.6 s); best 6.8 s. No errors in Solo or Versus.
- Finding: the flag box ended at the pole's foot, but on a slope the drops pool below it, so only 17 counted. Phase now counts 1 u lower.
- Par/expert are placeholders from bot times.
- Next: play 4-1 to 4-3. Does a cold player find the double press in 4-3 with only the hint "Press: next state"? (GDD §14.) Then 4-4 first gas.

## 2026-10-22 — Climb: the arm coasts after letting go
- Owner asked: the arm should ease to a stop after release instead of stopping dead, to see if walls get easier to climb without making holding the answer.
- `HR_CLIMB.coastTime` (0.3 s): after release the arm slows evenly from 10 rad/s to 0 in 18 frames, turning about 85° more. A coasting head doesn't lever the body: on touch it stops and the cup sticks, so you can fling it onto a wall. `coastTime = 0` brings back the dead stop. Holding works exactly as before.
- Bot check (new random hold/release bot, 200 runs, so numbers differ from earlier entries; compare rows, not with older logs): 5-2 111 → 181 finishes (falls 2.8 → 1.1); 5-3 7 → 112 (best 8.4 → 4.5 s, falls 3.4 → 1.8). With 0.5 s: 5-2 190, 5-3 134. Holding alone still fails 5-2 and 5-3 at every setting. Head never deeper than 0.02 u in a solid.
- Next: play 5-3 and tune `coastTime` (0.15 is subtler, 0.5 is floatier). If the wall gets too easy, shrink the teeth back.

## 2026-10-22 — Climb: 5-4 Hang Time removed
- Owner played it: ceiling hanging isn't worth it. Level removed; Climb is 3 levels again. The pendulum-hang idea is dropped (GDD §14). The suction cup still sticks to ceilings, and its new look stays.
- Next: unchanged (play 5-1 to 5-3: is the suction cup fun, is the 5-3 pit fair).

## 2026-10-22 — Climb: suction-cup look, 5-4 Hang Time
- Stuck head drawn as a suction cup: an ink half disc whose flat side sits flush on the surface, with a thin white lip so the seal reads against ink, and a quick squash on landing. On a corner it snaps to the face it is more over, so it never sits at a slant. Checked in the browser on a ceiling, a wall face, a tooth top and a corner.
- 5-4 Hang Time (owner request, a level to test ceiling sticking): 9 u pit with a pillar, under a 1 u ceiling slab 4.5 u over the floor (a slab, not a block to the top, so the HUD stays off ink). Random play 183/200, best 3.5 s; holding alone fails.
- Finding: the ceiling is a rest and a steady drop point, not a route. A bot that lets go near the ceiling hangs in most of its wins, but wins as often with suction off; across 16 layouts none needed the ceiling. With the arm frozen while stuck and only clockwise turning, whipping from a ceiling hang levers you backward or drops you. Idea logged in GDD §14: let the body swing like a pendulum under a stuck cup.
- Next: play 5-4; decide whether to try the pendulum hang.

## 2026-10-22 — Climb: suction-cup head, varied teeth, pit at the wall
- Owner asked: when the button is up, the head acts like a plunger that sticks to any surface and holds your weight; bigger, randomized teeth so holding alone can't win.
- Suction (`HR_CLIMB.suction`, on): a stopped head sticks on touch (within 0.05 u) to floors, walls, teeth and ceilings and never peels off; only holding again releases it. Low "thwop" on stick. `suction = false` brings back the earlier grip, which peeled off when pulled away.
- Teeth: `hrClimbTeeth(seed, face, side, from, to)` in `levels/climb.js` makes ledges of varied size (0.5–1.1 u deep, 0.3–0.6 u tall, 2–3.2 u apart) from a fixed seed, so the wall is the same every attempt (best times, ghost, Versus).
- Finding: bigger teeth alone made holding win on 58 of 60 seeds (big ledges give blind strikes more to pop off). A pit at the foot of the wall fixed it: with a 3.5 u pit, holding alone failed on all 40 seeds. Picked seed 102947 (3 teeth): holding alone fails, all 10 single-release runs fail, 71 % of random runs finish.
- Bot check: 5-1 200/200 (holding alone also wins); 5-2 200/200 with about 2 falls per run; 5-3 157/200, best 4.1 s, about 5 falls per run. Holding alone fails 5-2 and 5-3. The random bot finishes 5-3 the same with or without suction (137 vs 136 of 200), so a human has to judge it.
- Next: play 5-3. Is the suction cup fun, and is the pit too punishing?

## 2026-10-22 — Climb 3: teeth on the wall
- Owner: 5-3 far too difficult. Added two teeth to the wall face (0.4 × 0.4 u ledges at heights −2 and 1, 3 u apart) to strike and grip.
- Bot check (300 random runs per layout): no teeth 5 %; 0.4 u teeth at −2 and 1: 61 %, and holding alone fails. Wider (0.6–1 u) or closer teeth went to 85–99 %, but holding alone won again, so they were left out. In the level: 138 of 200 random runs finish, best 4.2 s.
- Next: play 5-3 again. If it's still too hard, deepen the teeth to 0.6 u (holding alone may then win).

## 2026-10-22 — Climb: strikes pop you, letting go stops the arm
- Owner notes: too easy (holding alone reached every flag), and with `letGo` on the arm passed through the ground.
- New model (`src/modes/climb.js`): hold whips the arm clockwise at 10 rad/s; let go and it stops dead at its angle. The arm is always solid: when it would push the head into a solid, the body is pushed instead, and the head doesn't slip on the surface while turning, so a strike levers you. One swing from standing pops you about 4.8 u up and 4 u forward. A stopped head grips what it touches (perch on the arm, hang on a wall, catch a ledge by letting go). It lets go when you hold again or when gravity pulls it off. If the arm is wedged it can't turn, instead of phasing. Removed: the slow stuck lever, the `letGo` switch, the head passing through solids, and the body's wall grip.
- Fixed while testing: the jam fallback made the head grip while the button was held, which could lock you in 5-2's pit.
- 5-2's pit is now 3.5 u, so holding blindly falls in. 5-1 prompt: "Hold to swing. Let go to stop."
- Bot check (200 random hold/release runs per level): 5-1 200 finish (holding alone also wins, 7.9 s); 5-2 198 finish, about 1.8 falls per run; 5-3 10 finish, best 16.1 s, and holding alone stalls at the foot of the wall. Over 450 runs, neither the head nor the body ended a frame inside a solid. Friction tried at 1.2, 3 and 6: the wall can't be climbed below full friction.
- Next: play 5-1 to 5-3. If 5-3 is too hard, add a ledge or lower the wall (GDD §14). Tuning knobs: `spin` and `arm` in `HR_CLIMB`.

## 2026-10-22 — Climb: first Lab world (feel test)
- New mode, inspired by Getting Over It (`src/modes/climb.js`): a 2 u arm with a round head. Hold to turn it clockwise, let go to stop. The head sticks to any solid it hits; turning while it's stuck levers the body around it (a wheel on flat ground, a walk up a wall). Letting go while stuck holds you still. If the body would hit a solid, the head comes loose. In the air the body grips walls and slides down slowly, which is what makes a sheer wall climbable.
- 3 levels in `levels/climb.js`: 5-1 Roll Along, 5-2 Boulders (2.5 u pit, rocks stepping up), 5-3 The Wall (9 u sheer wall).
- Switch to try: `HR_CLIMB.letGo = true` makes release while stuck let go of the head, so you fly on with the lever's speed (a fling).
- Bot check (headless, same frame count as the browser: 5-3 in 8.567 s): holding all the time finishes all three (5.3, 6.5, 8.6 s). 200 random hold/release runs per level: with the default, every run finishes and the only falls are in 5-2's pit; with `letGo`, 100 % / 86 % / 64 % finish, with many more falls. A 3 u pit can't be crossed with the default and can with `letGo`. Takeaway: with the default these levels show the motion but don't test skill yet.
- GDD: §3.7 Climb, §13.1 Lab worlds (pitch → 3-level feel test → keep, grow or cut), open questions in §14. The mode select now fits 5 cards; Lab worlds get a "LAB" tag and a star total out of their own levels.
- Par/expert are placeholders.
- Next: play 5-1 to 5-3 both ways (`letGo` off and on) and decide what release should mean; then keep, grow or cut.

## 2026-10-22 — Grapple: no soft lock past the flag
- Owner found it: land to the right of the flag in 3-1 or 3-3 and nothing to the left is in hook reach (the wall and floor only pull you along them), so you were stuck. Both levels now have a thin ceiling under the HUD from x 2.5 to the right wall. 3-2 doesn't need one: its second pillar is in reach from past the flag.
- Bot check: started past the flag and hooking only the ceiling, it reached the flag in 44 of 108 tries (3-1) and 71 of 108 (3-3); the rest overshot into the pit, which costs time but isn't a lock. First-swing results are unchanged.
- Drawing: ceilings that touch the box edge now stop at the side wall instead of crossing it to the screen edge (also tidies Rocket 2-3's ceiling). Floors still run off screen.
- The 3-1 prompt moved to the center; since the flag moved to x 7 it ran into the flag.

## 2026-10-22 — Side walls are visible
- The level box's left and right walls, which already collided, now draw as ink walls in every world. They are 0.5 u thick (the camera margin): at 16:9 they reach the screen edge, and on wider screens the background shows past them, so the pause and restart buttons stay on the background. Drawn all the way out, the walls hid both buttons.
- Next: unchanged (play Grapple 3-1 to 3-3).

## 2026-10-22 — Grapple: try the launcher without spin reversal
- The launcher keeps spinning the same way after a shot, as in the prototype. The reversal is still there behind `HR_GRAPPLE.reverseSpin` (set it to `true` in `src/modes/grapple.js` to compare).
- Bot check: 3-1 and 3-3 are unchanged (one swing each). 3-2 changes a lot: after the first swing the launcher sweeps backward and the bot never catches the second pillar in mid-air. It finishes 20 of 169 hold pairs (49 with reversal), each with one long fling from the first pillar (hold about 0.53 s) or a second shot fired from standing, so 3-2 plays like 3-3.
- Next: play 3-2 both ways; if no reversal stays, rework 3-2 (pillars closer, or the second one lower) so the second catch is reachable.

## 2026-10-22 — Grapple world: levels 1–3
- Grapple mode ported from the prototype (`src/modes/grapple.js`): press to fire the hook, hold to reel in, release to fly. Same numbers as the prototype (hook 55 u/s, reel 95 u/s² up to 26 u/s, top speed 32 u/s, walls stop you dead).
- Two changes from the prototype: the launcher reverses its spin on each shot, as in Rocket (otherwise it swung backward after a release and you had to wait most of a turn for the next pillar), and the top of the level box is closed (swings went up to 11 u, off the screen). A faint dotted sight line shows the hook's path while it is ready.
- Levels 3-1 Swing By, 3-2 Two Pillars, 3-3 Let Go in `levels/grapple.js`. Pillars hang from the top of the box and stay clear of the HUD timer and buttons.
- Checked with a bot that fires at the first pillar in its sight and holds for a set time. 3-1: any hold over 0.35 s crosses the pit. 3-3: a hold of about 0.5–0.65 s lands on the far side, longer or shorter falls in. 3-2: 49 of 169 hold pairs finish. Same results in the browser engine.
- The 3-1 prompt sits under the pillar (new optional `promptAt` in the level data), because ink text over the ink pillar was unreadable.
- Par/expert are placeholders (the bot's best runs are 1.2–1.5 s).
- Spotted, not fixed: the bottom button hint ("Hold: reel in · Release: fly") is ink on ink wherever a floor runs under the screen center (3-3, also Rocket 2-1).
- Next: play 3-1 to 3-3 and send notes; then Grapple 4–10.

## 2026-10-21 — Slice gate passed, Rocket world built
- Gate: Fafi's partner played the Hop slice cold and had fun, so stage is now `content`. Her note: player-to-player collision might be exciting. Recorded as an open question in GDD §14; no change yet.
- Rocket mode ported from the prototype (`src/modes/rocket.js`): spinning launcher, press to fire, blast pushes only its owner, rockets in the owner's color pass through players. Blast 24 u/s, top speed 22 u/s (−20 % for the smaller levels).
- New level pieces, drawn as GDD §5 says: ice (white hatched top), sticky floor (bumpy top, stops you dead, blasts at 50 %), gates (bars, dotted line to the button) and buttons (white target, check mark when pressed). Gates and buttons live in `src/level.js`, so later worlds can use them.
- 10 Rocket levels in `levels/rocket.js`. A random-press bot finished every level; win rates fall from 90 % (2-1) to 30 % (2-10), and no run got past a gate without its button.
- Par/expert are placeholders (the bot's best times, 1–4 s, are not human times).
- Rocket blasts now push both players, and a rocket explodes on the other player (owner decision; it reverses the GDD cut). Checked in Versus: a direct hit sends the other player sliding at 19 u/s.
- Measured jump heights: Hop's best is 4.45 u, one rocket blast 5.6 u. Chained blasts off the level's side edges can climb 19 u, off the top of the screen; fix proposed (close the top of the level box), not done yet.
- Rocket 4–10 are now hidden drafts (`draft: true` in `levels/rocket.js`, filtered in `hrLevelsOf`). 2-1 to 2-3 are the Rocket slice: tune the mode on them first, then rework 4–10 against the final numbers and remove the flags.
- Next: play 2-1 to 2-3 and send notes; set par/expert from your runs; Hop 4–10.

## 2026-10-21 — Feel loop: landing squeeze, blink, checkered flag
- Landing squeeze: the player holds flat for a moment, then springs back with a small stretch (0.36 s). Harder landings squeeze more. Before, it decayed in about 6 frames and you could hardly see it.
- Eyes blink every 2.5–5 s, sometimes twice, on their own timer per player.
- Flag trigger box runs from the pole base to the pennant tip; no slow-mo on finish (it dropped the frame rate).
- Finish flag is now a waving checkered flag (6 × 4 cells), F1-style, in place of the white pennant. Same footprint, so the trigger box still fits. No outline; every cell waves, white ones included.
- Idle glance: after 5 s standing still, the pupil darts left, right, left, right, then rests in the middle and repeats. Any press or movement stops it.
- Restart icon: the ring is an open arc whose tail ends in a flat cut, instead of a full circle with a background-colored patch over it.
- Next: more feel notes, real par/expert times, then a teammate plays it cold.

## 2026-10-21 — Vertical slice: Hop 1–3 with the full shell
- New structure: classic-script modules in `src/`, Hop levels in `levels/hop.js`. The old `game.js` moved to `prototype/` as the tuning reference.
- Hop ported and checked against the prototype: same inputs give the same positions frame for frame (Wall Jump exact; Classic exact until the first fall, which now goes back to the start as the GDD says). Then the top jump speed was lowered from 25 to 20 u/s for 24–30 u levels.
- Hop 1–3 built (First Hop, Stepping Stones, Up We Go) with placeholder par/expert times.
- Shell: title, mode select (Solo/Versus, Hop live, other worlds "Soon"), level select, HUD with timer and best, pause, restart, level complete with count-up and stars, settings (sound, music, ghost), rotate screen, pause on hidden tab.
- Solo: timer and ghost start at first input, stars, saving, stuck nudge after 8 s. Versus: same spawn, touch halves or A/L, 3-2-1-GO, round and match results, first to 3.
- `window.game` hook and GameAnalytics stubs that log every event to the console (`[GA] ...`).
- Owner notes: the googly eye has no outline; P2 is red instead of white (the eye vanished on white); the Hop 1 prompt reads "Hold A then release to Jump!"; the player squashes toward the floor while charging, deeper with more power.
- Next: play it (feel loop, 2c), set real par/expert times, then a teammate plays it cold.

## 2026-10-21 — GDD approved, vertical slice starts
- GDD set to Approved; the team agreed to skip the peer review. Stage is now `slice`.
- Build plan (2a) agreed: classic-script modules in `src/`, Hop levels 1–3 in `levels/hop.js`, prototype kept in `prototype/` as the tuning reference.
- Next: scaffold the new structure, then port Hop and check it plays the same as the prototype.

## 2026-10-21 — GDD owner review and art direction
- Owner review applied: smaller one-screen levels with a fixed camera, landscape only, falls send you back to the start, ice and sticky floors, one flag trigger box. GDD now names the age range (core 13–24) and tone.
- Art direction settled after trying six looks on the "Hop Race Art Direction" canvas: two-tone minimal (look D). One flat background color per world, solid dark level pieces, players as flat squares with no outline and one big googly eye. The Toybox Flat mockup was too close to an existing game.
- Next: critical review pass (1c); team agrees on the new art family; a teammate reviews the GDD for approval.

## 2026-10-21 — GDD first draft
- Phase 1a questions answered; wrote `GDD.md` (Status: Draft).
- Decisions: 4 modes as worlds of 10 levels (Hop = Classic + Wall Jump, Rocket, Grapple, Sand = Flow + Flow 2); Orbit and Rocket (pits) cut. Solo time trial with stars and a ghost is the main path; 2-player Versus on any level. All levels unlocked behind one switchable rule. No daily. LittleJS kept.
- Next: critical review pass (1c), then a teammate reviews for approval.

## 2026-10-19 — Moved into coolmath-pilot
- Moved from its own repo (onebutton-twoplayer-game) with its git history; added this brief, `mechanic.svg`, devlog and meta for the dashboard.
- Current state: playable LittleJS prototype, 2 players with one key each, six modes in the menu (Classic, Wall Jump, Rocket Jump, Grappling Hook, Flow, Flow 2); keyboard only, no shell, saving or analytics.
- Next: write `GDD.md` for what is built (phase 1) and decide which modes ship and whether there is a solo mode.

## 2026-10-01 — Prototype: hop race and five more modes
- First playable: hold to charge and sweep the aim, release to hop; first to the flag wins. Wall Jump mode clings to walls.
- Rocket Jump: a spinning launcher; blasts push you and open a gate via a ceiling button. Grappling Hook: fire, reel in, cut loose keeping your speed.
- Flow: crumble into sand that pours down slopes and packs back into a square. Flow 2: a fire pit turns you to gas that slides up the ceiling to a hanging flag, then condenses back through liquid.
- Orbit and Rocket Jump (pits) are hidden from the menu.
