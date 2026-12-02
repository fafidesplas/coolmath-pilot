# Hop Race — Backlog

Open decisions and work not scheduled yet. Newest first. Move an item to the GDD and DEVLOG when it is decided or done.

## Open: Coolmath level numbers overlap and shift

*Added 2026-12-02. Needs a decision from the owner, possibly with Coolmath.*

**What it is.** Every level start sends Coolmath a level number (`start` / `replay` through `postMessage`, `hrCmgLevel` in `src/cmg.js`). The number is `(world number − 1) × 10 + position in the list + 1`.

**Problems.**

- **Overlap.** The formula expects 10 levels per world. Hop has 12, so Hop 11 and 12 send 11 and 12, the same numbers as Rocket 1 and 2. Rocket also has 7 visible levels, with 5 drafts waiting.
- **Shifts with the level list.** The number comes from the level's position among visible levels. Inserting, deleting, reordering or un-drafting a level changes the number of every level after it.
- **Shifts with hidden worlds.** The world number counts only visible worlds. Showing Phase or Leap again would change the numbers of every world after it.
- **Versus.** Versus levels use the same formula with their own list, so `hop-vs-01` also sends 1, the same as `hop-01`. Check this against what Coolmath expects.

**Not affected.** GameAnalytics no longer uses this number. Since 2026-12-02 its level ids come from each level's own id (GDD §11).

**Options.**

1. **Number from the level's own id, more room per world.** For example `rocket-11` = (2 − 1) × 100 + 11 = 111, using the world's fixed GA number rather than its visible position. Stable and never overlapping. The numbers are no longer 1, 2, 3 in a row.
2. **Keep 1–N in play order, raise the per-world block.** For example 20 per world. Still shifts when levels are inserted or drafted.
3. **Ask Coolmath what the number is for.** If it only has to be unique and stable, option 1 fits. If they show it to players or report on it in order, option 2 may be required.

**Question for Coolmath.** Does the level number in `start` / `replay` have to be sequential with no gaps, or only unique per level? Does Versus need its own range?
