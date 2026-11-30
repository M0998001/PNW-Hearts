# PNW Hearts 🌲💗🌊

A dating sim set in **Echo Bay, Oregon**, a foggy little town between the redwoods and the Pacific. You're a 20-something college grad starting over with $800, a lumpy futon, and rent due every Monday.

Work your way up through seven careers, furnish your apartment, raise your stats, and fall for one of eight locals. You can commit to one person or build a polycule, but secrets don't stay secret for long in a small town.

**Platform:** iPhone-first web game (vanilla HTML/CSS/JS, no build step). It runs on GitHub Pages and can be added to the iOS Home Screen as an app.

---

## Play it

**On GitHub Pages:** go to *Settings → Pages* in the repo, set *Source: Deploy from a branch*, pick *Branch: `main` / root*, and save. The game will be at `https://<user>.github.io/PNW-Hearts/`. On iPhone, open it in Safari, tap **Share → Add to Home Screen**, and it plays full-screen like an app.

**Locally:** the game loads JSON files, so it needs a web server (opening `index.html` directly won't work):

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

---

## What's in the game (framework v0.1)

| System | Status |
|---|---|
| 4 time slots per day, weekday/weekend schedules, energy | ✅ |
| 6 stats: Charm, Fitness, Smarts, Creativity, Style, Confidence | ✅ |
| Money, weekly rent with late fees and debt | ✅ |
| 21 locations across 4 districts, 39 activities | ✅ |
| 7 jobs × 4 promotion levels (barista, bookseller, park ranger, fishing crew, bartender, remote tech, office) | ✅ |
| Apartment: 14 furniture slots, 29 furniture pieces with real bonuses (sleep, comfort, unlocks) | ✅ |
| Shops, gifts, outfits (Style), consumables | ✅ |
| 8 romanceable characters + 23 side characters | ✅ profiles, schedules, likes, poses |
| Affection tiers (Stranger → Soulmate), talk / flirt / gift / date / ask out | ✅ |
| Monogamy (exclusive) and polyamory (per-character difficulty, never impossible) | ✅ |
| Secret relationships, discovery, confrontations, jealousy | ✅ |
| Data-driven dialogue engine: branching, stat checks, locked choices, flags | ✅ |
| Saves: 3 slots + continuous autosave | ✅ |
| Character routes | Ivy ✅ (132 scenes, 9 endings) · Bree ✅ (97 scenes, 6 endings) · Jules ✅ (93 scenes, 5 endings) · Vivienne ✅ (99 scenes, 6 endings) · Rox ✅ (87 scenes, 6 endings) · Hannah ✅ (77 scenes, 5 endings) · Wren ✅ (82 scenes, 5 endings) · Remy ✅ (71 scenes, 5 endings). All 8 routes complete: 770 scenes, ~74k words, 47 endings |
| Art | 🚧 placeholders shown until files land; see `docs/ART_MANIFEST.md` |

---

## Repo map

```
index.html, manifest.webmanifest   app shell (iOS standalone-ready)
css/theme.css                      colors, fonts, radii: restyle here
css/main.css                       layout & components
js/engine/                         rules: state, time, stats, jobs, romance, dialogue
js/ui/                             screens: game, dialogue overlay, helpers
data/                              ALL content: edit JSON, not code
  config.json                      tuning knobs (rent, energy costs, poly settings…)
  characters/<id>.json             each romanceable character
  dialogue/<id>.json               each character's scenes; _generic + _story
  locations / activities / jobs / items / npcs / relationships .json
art/                               images (see docs/ART_MANIFEST.md)
docs/                              design docs, character bible, writing & art guides
tools/check.mjs                    validates data + regenerates manifest & bible
```

## Docs

- **[docs/DESIGN.md](docs/DESIGN.md)**: how every system works, with the formulas
- **[docs/CHARACTERS.md](docs/CHARACTERS.md)**: character bible and poly compatibility matrix (generated)
- **[docs/WRITING_GUIDE.md](docs/WRITING_GUIDE.md)**: how to write dialogue scenes
- **[docs/ART_STYLE.md](docs/ART_STYLE.md)**: art direction, sizes, and file naming
- **[docs/ART_MANIFEST.md](docs/ART_MANIFEST.md)**: every image the game needs, with ✅/⬜ progress (generated)
- **[docs/COLLABORATION.md](docs/COLLABORATION.md)**: how Claude (systems & writing) and ChatGPT (art & aesthetics) split the work

## Before every commit

```bash
node tools/check.mjs
```

This catches typos in poses, labels, items, conditions, and effects, then regenerates the art manifest and the character bible.

## Debugging

In the browser console, `PNW.G.s` is the live game state. Edit it, then call `PNW.render()`. For example: `PNW.G.s.money = 5000; PNW.render()`.
