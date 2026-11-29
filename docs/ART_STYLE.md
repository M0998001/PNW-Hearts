# Art Direction & Specs

The full list of every image needed, with descriptions, is in **[ART_MANIFEST.md](ART_MANIFEST.md)**. It's generated from the game data, so whenever a writer adds a pose or location it shows up there automatically.

Until an image exists, the game shows a colored placeholder (character initials + pose name, or a tinted gradient for backgrounds), so art can land in any order. **Drop a file at the listed path and it appears in the game. No code changes needed.**

## Mood

Pacific Northwest coastal romance: fog, moss, redwoods, gray-green ocean, sea stacks, warm lamplight against cool blue evenings. Cozy, slightly melancholy, a little gothic at the edges. Think golden hour through mist.

Palette anchors (from `css/theme.css`): evergreen `#16201c`, sea glass `#7cc6b8`, sunset coral `#f28c6b`, love pink `#ff7aa8`.

## Character portraits

- **Path:** `art/characters/<id>/<pose>.png` (romanceable), `art/npcs/<id>/<pose>.png` (side characters)
- **Format:** PNG with **transparent background**, **1024 × 1536** (2:3)
- **Framing:** **identical for every pose of a character.** Same scale, same head position, mid-thigh up, centered, a little headroom at the top. The game swaps poses in place, so any shift in framing will make them jump around.
- **Style:** consistent across the whole cast: same line weight, rendering, and proportions. Each character's theme color (in their JSON / CHARACTERS.md) should show up somewhere in their outfit.
- **Default outfit** in every pose unless the pose description says otherwise (`surfboard`, `scrubs`, `heist`, `gamer`, `singing` and similar are special outfits).
- **Ages:** everyone is an adult (21 to 25 for the main cast), and they should look it.
- Poses are described in ART_MANIFEST.md. `neutral` is the most important: it's also used as the thumbnail in menus.

## Backgrounds

- **Path:** `art/backgrounds/<location>_day.jpg` and `_night.jpg`
- **Format:** JPG, **1290 × 2796 portrait** (iPhone Pro Max). The game uses CSS *cover*, so keep key details within the central ~70% horizontally.
- The bottom ~35% sits behind the dialogue box and the top ~10% behind the HUD, so keep the focal point in the middle band.
- No people in backgrounds. "Night" covers both evening and night (warm windows, streetlights, moonlit fog).

## Items

- **Path:** `art/items/<id>.png`, **256 × 256** transparent PNG, a single object with a soft shadow, consistent lighting across all items.

## UI

- `art/ui/logo.png`: "PNW Hearts" logo, transparent (replaces the text title automatically)
- `art/ui/title_bg.jpg`: title screen, 1290 × 2796
- `art/ui/app_icon.png`: 1024 × 1024 iOS icon (square, no transparency)

## CG event images (later)

- `art/cg/<id>.jpg`, 1290 × 2796. Requested per route as story moments are written (e.g., `ivy_shrine`, `wren_lighthouse_kiss`).

## Restyling the interface

Colors, fonts, and corner radii live in `css/theme.css`; layout lives in `css/main.css`. Restyle freely, but please keep:
- the class names (the JavaScript relies on them)
- touch targets at least 44px tall
- `env(safe-area-inset-*)` padding (iPhone notch and home bar)
- input font-size at least 16px (stops iOS zooming in on text fields)

Custom web fonts can go in `css/fonts/` and be referenced from `theme.css`.
