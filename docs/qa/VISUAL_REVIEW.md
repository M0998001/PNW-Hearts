# Visual consistency review (v1.0 QA)

**Method.** Claude built contact sheets of every file in `art/manifest.json` from the repository files and looked at them: 128 character portraits, all NPC portraits, 50 backgrounds and 66 CGs. The suspect images were then checked at a larger size.

**Limits.** These are the image files themselves, not the game on a phone. The in-game checks were screenshots in headless Chromium at 390×844 (iPhone-sized viewport). No physical device was used.

Automated checks run separately: `node tools/check.mjs --strict` decodes every image and checks the file type matches the extension, dimensions, real transparency (portraits and items), size caps and exact file-name casing. Result: 379/379 files pass. `tests/artqa.test.mjs` makes sure these checks still reject bad files.

## Findings

| Severity | File | Issue | Request |
|---|---|---|---|
| Medium | `art/characters/vivienne/ceo.png` | She reads as a different, older woman: silver-gray hair and a visibly older face. Every other Vivienne image, including her CEO-ending CG `viv_end_takeover.jpg`, shows platinum-blonde hair and a 20-something face. The pose is used twice in `vivienne_story.json`. | Regenerate from the existing description, stressing "same platinum-blonde hair (in a low bun), same young face as neutral.png". Until then, the game can fall back to `smug` (that fallback is already declared). |
| Low | `art/characters/vivienne/gala.png` | Hair is a warmer gold than her platinum. This is within the range of evening lighting. | Optional touch-up. |
| Info | Ivy `calm_*`, Jules `coding`/`vulnerable`, Vivienne `gamer`/`vulnerable`, Rox `heist`, Wren `bass`, Hannah `baking`/`scrubs`, Remy `singing`/`barista` | Outfit and lighting changes. | None: these are intentional per the pose descriptions. |

## Consistent

- **Characters.** Every romanceable character keeps the same face, hair, colors and framing across their expression set. Hair color, distinctive features (Wren's white streak, Rox's tattoos and bandana, Ivy's flower crown) and outfit colors match their `look` descriptions.
- **NPCs.** Each NPC is consistent across their poses.
- **Backgrounds.** Each day/night pair shares the same layout, the night versions are clearly darker and lamp-lit, and all are portrait 1290×2796.
- **CGs.** The characters match their portraits. The player is never shown face-on. `remy_end_plain.jpg` deliberately shows Remy with plain brown hair, as its description specifies.
- **In-game screenshots** (title screen, content notes, guide, gallery, Journal planner, dialogue with Skip/Log; 390×844):
  - text is readable
  - controls are at least 44 px
  - nothing overlaps the safe areas
