# Turn Ball Pixel — art credits

- **Sprites:** *Basketball Asset Pack - Hoops in Pixel* by Josee (n3cloud), https://n3cloud.itch.io/basketball-hoops-in-pixel. Bought on itch.io by Fafi Desplas.
  - Allowed (per the itch.io page; the pack's `license.txt` is empty): edit, alter and use the assets in a commercial or non-commercial video game.
  - Not allowed: resell, redistribute, sublicense or share the raw assets, sprite sheets or source files, even modified; use them, in whole or in part, to train AI/ML models, datasets or algorithms.
- **Font:** "Press Start 2P" via `@fontsource/press-start-2p`, SIL Open Font License 1.1.
- **Code, rules, sound:** original. Sound is synthesized with Web Audio.

## Why no art or build is in this folder

coolmath-pilot is a public repo that publishes everything under `games/` to GitHub Pages as plain files. Putting the pack, the atlas cut from it, or a build that contains it in git would be redistributing the raw assets. The source repo (coolmath-turn-ball) keeps the atlas encrypted and unseals it only inside its own Pages build with a repository secret; see its `tools/pixel-art/README.md`. `index.html` here only opens that published build.
