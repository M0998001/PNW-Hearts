# Bree Kowalski: Route Map

**Files:** `data/dialogue/bree.json` (everyday talk, flirts, gifts) · `bree_romance.json` (ask-out, poly, jealousy, confrontation, dates) · `bree_story.json` (story arcs, crossovers, endings)

Bree's route is the lightest in the game, but it has real stakes. Its three threads: whether she's allowed to believe she's smart, whether she keeps the one thing she built, and whether her father gets to take it.

## Two meters

| Meter | Var | Goes up when… | Goes down when… |
|---|---|---|---|
| **Self-belief** | `bree.selfworth` (starts 30) | taking her seriously, defending her, encouraging the screening, her diagnosis, standing up to her dad, +1/day after diagnosis | correcting or mocking her, laughing along with others, her dad taking the money |
| **Save the Shack** | `bree.shack` (starts 10 at eviction) | each shift at the new **Help at Bree's Smoothie Shack** activity (+4, $20), the business plan, friends pitching in | her dad taking the café fund (−20) |

Both show in her Contacts profile once revealed. The Shack meter disappears after the hearing.

## Flow

```mermaid
flowchart TD
  A[Meet Bree + Pancake] --> S[Surf lesson]
  S --> M[Menu-board mockery: defend her?]
  M --> BF[Saturday bonfire: Jules watching Bree]
  BF -->|Close| L[She asks you to read a letter:<br/>reading struggle + EVICTION notice<br/>hearing in 21 days]
  L --> P[Save-the-Shack plan<br/>unlocks Help at the Shack activity]
  P --> X[Friends pitch in:<br/>Jules website +12 · Remy branding +10<br/>Rox rebuild +10 · Vivienne parcel map +15/+25]
  L --> SC{Screening idea<br/>from you, Hannah, or her own confidence}
  SC --> DX[Diagnosis: dyslexia<br/>'compensating remarkably']
  L -->|a week later| R[Rick, her father, arrives]
  R --> RM{He asks for her café fund}
  RM -->|Self-belief 65+, or 45+ with you beside her| NO[Bree says no herself]
  RM -->|Confidence check / call Rox| SAVED2[Rick leaves]
  RM -->|Stay out of it| GONE[Money gone, Shack −20]
  X --> H{Town hall hearing, day 21}
  H -->|Shack 70+| WIN[Lease saved: café opening]
  H -->|under 70| LOST[Shack bulldozed]
  WIN --> OP[Name the café; 'what are we?']
  OP -->|Dating, Soulmate, monogamous| SUN[[GOOD: Sunrise Session]]
  OP -->|Poly, 2+ partners| BON[[GOOD: Bonfire]]
  OP -->|Best friends| BUD[[GOOD: Best Buds]]
  JU[Jules confides she loves Bree] -->|Dating both| COT[Movie-night confession] --> CE[[GOOD: The Cottage]]
  LOST -->|Dating, Devoted, Self-belief 50+| LOW[[NEUTRAL: Low Tide]]
  LOST -->|+ money gone + Self-belief under 30| RIP{She's leaving with her dad}
  RIP -->|Ask her to stay: Charm+Confidence| STAY[She stays]
  RIP -->|Let her go| RIPE[[BAD: Riptide]]
```

## Endings (6)

| Ending | Kind | How |
|---|---|---|
| **Sunrise Session** | Good | Shack saved → opening → dating, Soulmate, monogamous, Self-belief 70 |
| **Bonfire** | Good (poly) | Shack saved → opening → dating, poly accepted, 2+ partners, Devoted, Self-belief 60. Custom line for each possible partner. |
| **The Cottage** | Good (triad) | Jules confides in you → you date both Bree and Jules → movie-night confession → Devoted, after the hearing (won or lost) |
| **Best Buds** | Good (friendship) | Choose "best friend" at the café opening, Self-belief 70 |
| **Low Tide** | Neutral | Shack lost, dating, Devoted, Self-belief 50: she starts a smoothie cart |
| **Riptide** | Bad | Shack lost + her dad took the money + Self-belief under 29. One last chance to ask her to stay. |

## How she intersects with everyone

| Character | In Bree's route |
|---|---|
| **Jules** | Website + online orders for the Shack. Confides her 4-year love for Bree → **The Cottage** triad. Her look at Bree during the bonfire is the first hint. |
| **Hannah** | Recognizes the dyslexia signs from nursing school and points you to the free screening. Can come along. |
| **Remy** | Rebrands the Shack (Pancake in aviators). |
| **Rox** | Rebuilds the Shack up to code. Knows Rick's debts and can run him out of town ("call Rox"). |
| **Vivienne** | Reveals the eviction notice was padded. With enough Confidence you can get her to testify against her own father at the hearing. |
| **Wren** | Cemetery date crossover ("vampire princess"); bioluminescence at night beach dates. |
| **Ivy** | If Ivy poisoned Pancake (her dark route), Bree mentions that Pancake growls at Ivy and never at anyone else; if Ivy healed, that she apologized to Pancake first. |

Other hooks: Bree's only jealousy trigger is feeling **left out**. With poly accepted and 3+ days apart she gets a `left_out` scene, not a fight. Being lied to hurts her more than the other person does: in the confrontation, lying ends it.

**For other routes:** react to `bree.shack_saved/lost`, `bree.diagnosed`, `bree.cottage`, `bree.gone`, `bree.viv_testify` (huge for Vivienne's route: she defied her father in public), `bree.rox_warned`, `bree.dad_resolved`.

## Art requests added by this route

- New Bree poses: `reading`, `cafe`, `crying` (until drawn, `crying` shows `sad`)
- New NPC: **Rick Kowalski** (`neutral`, `smile`, `angry`)
- 10 CGs, all described in `docs/ART_MANIFEST.md`
- Backgrounds this route leans on: `beach` (done), `boardwalk`, `cafe`, `bar`, `trail`, `bistro`

## Second chances (v1.0)

After a bad ending the player can load their last checkpoint. For 2 days no scene that can give that ending fires, and on the first recovery the scene's `recover.fx` moves the state one step back from the trigger.

| Ending | Scene | Hint shown | Recovery effect |
|---|---|---|---|
| `bree_riptide` | `bree_end_riptide` | Bree has stopped believing in herself. Remind her what she's good at, and help her find a way back to the water. | `{"atLeast":{"bree.selfworth":34}}` |
