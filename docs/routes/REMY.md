# Remy Laurent: Route Map

**Files:** `data/dialogue/remy.json` (everyday talk, flirts, gifts) · `remy_romance.json` (ask-out, poly, jealousy, confrontation, dates) · `remy_story.json` (story arcs, crossovers, endings)

Remy's route asks whether love means asking someone to stay or helping them go. Its threads: a design school in LA he can't afford without a fellowship, a pop-up runway on the boardwalk, his ex-Marine father six blocks away, and his fear of being someone's novelty or someone's secret.

## Two meters

| Meter | Var | Goes up when… | Goes down when… |
|---|---|---|---|
| **Seen** | `remy.seen` (starts 10) | standing up for him out loud, calling his sketches "a collection", asking if he means the flirting, holding his hand on Main Street, his father's note, Vivienne going public, Wren telling him to go, saying "go" | "cool hats are great", "LA's really far", "can we wait, it's a small town" (−8), asking him to stay (−8), hiding him (−1/day while dating and not public), neglect during show prep (−2/day after 4 days) |
| **Collection** | `remy.collection` (10 when the show is set) | **Sewing night with Remy** (Salt & Cedar, Evening: +5), Rox rebuilds his machine (+8), Bree (+6), Hannah's 240 beads (+6), Jules's livestream (+5), Vivienne (+5), Wren (+4), Ivy's flower crowns (+4) | — |

## Flow

```mermaid
flowchart TD
  A[Meet Remy: he guesses your order] -->|Acquaintance, at the café| C[A customer calls him a freak<br/>The walk-in cooler]
  C -->|Friend| S[The sketchbook: 'This is a collection']
  S -->|Close| L[Accepted to the Pacific School of Design<br/>Runway for the fellowship in 21 days]
  A -->|Close, at the café| D[Ray orders a coffee: 'Thank you.']
  D --> DV[Find Ray at Timberline: the burned waistband<br/>Charm 35: invite him]
  L --> M[Sewing nights + models: Bree · Hannah · Rox · Wren · Vivienne<br/>Jules streams · Ivy's crowns]
  A -->|Dating| P{Hold his hand on Main Street?}
  P -->|Yes| PUB[Public]
  P -->|Wait| HID[Hidden: Seen −1/day until you fix it]
  L --> SHOW{The runway}
  SHOW -->|Collection 70| FEL[Fellowship]
  SHOW -->|under 70| NO[Not yet]
  FEL -->|'Go' + Seen 40| WENT[He goes to LA]
  FEL -->|'Go' but Seen under 50| STAY[He's too scared: stays]
  FEL -->|'Stay'| STAY
  NO -->|Vivienne went public + Seen 60: 'Take her bet'| WENT
  NO -->|otherwise| STAY
  WENT -->|Dating, Soulmate, monogamous, Seen 70| FR[[GOOD: Front Row]]
  WENT -->|Poly, 2+ partners, Devoted, Seen 60| EN[[GOOD: Ensemble]]
  WENT -->|'Your front row' after the show, Seen 70| MU[[GOOD: Muse]]
  STAY -->|Dating, Devoted, Seen 16+| HT[[NEUTRAL: Hometown]]
  STAY -->|Seen 15 or less, 3 days later| PC{Plain Clothes}
  PC -->|Wren, or Style+Charm 40: the star clip| SAVED[Lavender again; reapplies] --> WENT
  PC -->|Take your coffee and go| BAD[[BAD: Plain Clothes]]
```

## Endings (5)

| Ending | Kind | How |
|---|---|---|
| **Front Row** | Good | Went to LA, dating, Soulmate, monogamous, Seen 70. His graduate collection, ECHO BAY; you're in the front row, and maybe Ray is too. |
| **Ensemble** | Good (poly) | Went, dating, poly accepted, 2+ partners, Devoted, Seen 60. A summer runway on the pier where every look is named after a partner. |
| **Muse** | Good (friendship) | Went, chose "your front row", Close, Seen 70 |
| **Hometown** | Neutral | Stayed, dating, Devoted, Seen above 15, 5 days after the show |
| **Plain Clothes** | Bad | Stayed with Seen 15 or less, 3 days later. Rescues: Wren (if you've met her) or the star clip (Style + Charm 40). |

## Poly

Difficulty 20, easy: "Enough love to fill a stadium." Penalties: **−10** (easier) with Wren or Bree. The only rule is that nobody is a secret. Confrontations take −12 Seen and carry +15 difficulty; "it's not that serious" ends it.

## How he intersects with everyone

| Character | In Remy's route |
|---|---|
| **Wren** | Walks the closing look, "Gull Point". Tells him to go. If she read on the tenth (`wren.read`), she means it all the way. She also rescues him from Plain Clothes. |
| **Vivienne** | Posts to 400k followers that every famous look of hers was his, and closes the show. If he misses the fellowship, she turns her old offer into an investment with a 10% label stake. |
| **Rox** | Rebuilds his 1987 machine and walks once, in a slip dress under her own leather jacket. |
| **Bree** | "Riptide," with Pancake as Look 4B. |
| **Hannah** | Sews 240 beads overnight and walks in her grandmother's cardigan, remade as a gown. |
| **Jules** | Lookbook site and livestream, "the Jules contingency". She wears the cape. |
| **Ivy** | Mended only: flower crowns of sea thrift and anemones, every stem checked twice. |
| **NPCs** | New NPC **Ray Laurent**, plus Marguerite Vale (offstage juror), Mr. Haskell, and Mrs. Petrakis (who drops her groceries). |

**For other routes:** react to `remy.went`, `remy.stayed`, `remy.gone`, `remy.public`, `remy.ray_came`, `remy.viv_public`.

## Art requests added by this route

- New NPC: **Ray Laurent** (`neutral`, `stern`, `soft`)
- 5 CGs, all described in `docs/ART_MANIFEST.md`
- Backgrounds this route leans on: `cafe`, `boardwalk`, `mainstreet`, `boutique`, `homegoods`

## Second chances (v1.0)

After a bad ending the player can load their last checkpoint. For 2 days no scene that can give that ending fires, and on the first recovery the scene's `recover.fx` moves the state one step back from the trigger.

| Ending | Scene | Hint shown | Recovery effect |
|---|---|---|---|
| `remy_plain_clothes` | `remy_ev_plain_clothes` | Remy feels invisible. Be there for him in public, help with the collection, and tell him what his work means to you. | `{"atLeast":{"remy.seen":22}}` |
