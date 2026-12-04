# Jules Ortega: Route Map

**Files:** `data/dialogue/jules.json` (everyday talk, flirts, gifts) · `jules_romance.json` (ask-out, poly, jealousy, confrontation, dates) · `jules_story.json` (story arcs, crossovers, endings)

Jules's route is about burnout and the fear of wanting things. Its three threads: the lie she's been living (her parents think she graduated), the game she abandoned (Driftwood), and whether she can care about something again without breaking.

## Two meters

| Meter | Var | Goes up when… | Goes down when… |
|---|---|---|---|
| **Spark** | `jules.spark` (starts 25) | treating her effort as worth something, sitting with her on gray days, making her rest, her parents learning the truth, the launch | pressure ("you've wasted enough time"), guilt, asking when it'll be done, covering for her lie, neglect while the game is on (−2/day after 4 days unseen) |
| **Driftwood** | `jules.game` (starts 40, or 15 if Ivy wrecked her laptop and hasn't made amends) | **Dev night with Jules** (new activity at the boardwalk, Evening/Night: +4), Smarts/Creativity help in talks, friends' crossovers, pushing through the crash (+10, but Spark −15) | — |

## Flow

```mermaid
flowchart TD
  A[Meet Jules at Low Tide] --> C[Claw machine: she un-rigs it for you]
  C -->|Friend| D[You see Driftwood on her laptop]
  D --> O[OSU: 'went', past tense]
  O -->|Close| T[The truth: dropped out, the bike crash,<br/>her parents think she graduated]
  T --> G[Cascadia Indie Fest flyer<br/>deadline in 24 days]
  G --> DEV[Dev nights + friends:<br/>Remy +10 · Wren +10 · Rox +8 · Bree +6 · Vivienne +10]
  DEV -->|Driftwood 55| CR{4am crash}
  CR -->|Make her rest| R[Rested: Hannah helps her find counseling]
  CR -->|Push through| PU[+10 game, Spark −15]
  G -->|8 days later| PC[Her parents are coming]
  PC --> PV{Parents at the arcade}
  PV -->|Spark 55+, or 40+ with you beside her| TOLD[She tells them]
  PV -->|Driftwood 45+| SHOW[She shows them the game:<br/>her dad plays the fishing minigame]
  PV -->|Cover for her| LIE[The lie holds... for now]
  LIE --> FO{They find out from OSU}
  FO -->|Help her write the truth| TOLD
  FO -->|'Give it time'| EST[Estranged]
  EST -->|After the deadline: her mom texts the flyer| REC{Reach out?}
  REC -->|Call her / write back| TOLD
  REC -->|'Not today'| EST2[Asks again 5 days later]
  DEV --> L{Deadline}
  L -->|Driftwood 70+| LAUNCH[Featured at the festival: launch party]
  L -->|under 70| MISS[Missed]
  LAUNCH -->|Dating, Soulmate, monogamous, parents told| COOP[[GOOD: Co-op Mode]]
  LAUNCH -->|Poly, 2+ partners| PARTY[[GOOD: Party Mode]]
  LAUNCH -->|'Best friend' in the credits| ST[[GOOD: Special Thanks]]
  MISS -->|Dating, Devoted, Spark 50+| EA[[NEUTRAL: Early Access]]
  EST & MISS -->|Spark 15 or less| GO{She's about to delete Driftwood}
  GO -->|Ask her to stay: Charm+Smarts| STAY[She calls for help]
  GO -->|Let her decide| GOE[[BAD: Game Over]]
```

## Endings (5)

| Ending | Kind | How |
|---|---|---|
| **Co-op Mode** | Good | Launched + parents told + dating, Soulmate, monogamous, Spark 70 |
| **Party Mode** | Good (poly) | Launched + dating, poly accepted, 2+ partners, Devoted, Spark 60. Custom line for each partner. If your only other partner is Bree and you've done the Cottage, Bree's **The Cottage** ending takes over instead. |
| **Special Thanks** | Good (friendship) | Choose "Best Friend" for the credits at the launch, Spark 70 |
| **Early Access** | Neutral | Missed the festival, dating, Devoted, Spark 50: she releases it unfinished, on purpose |
| **Game Over** | Bad | Spark 15 or less + (estranged from her parents, or missed after pushing her through the crash). One last chance to stop her. |

## How she intersects with everyone

| Character | In Jules's route |
|---|---|
| **Bree** | Roommate; Jules has loved her for four years (fridge notes she keeps). Playtests Driftwood and makes Jules eat vegetables. Jules can ask whether loving Bree while dating you is allowed → leads into Bree's **Cottage** triad. |
| **Vivienne** | The twist: Vivienne is **NotAnHeiress**, Jules's raid partner of three years, and her QA tester. Vivienne discovers it; Jules doesn't (until the Party ending). |
| **Wren** | Jules has secretly been mixing Velvet Drowning's demo; Wren pays her back with three songs for the game. |
| **Remy** | Designs the game heroine's wardrobe. |
| **Rox** | "Refurbished" workstation from a bankrupt Bend startup. |
| **Hannah** | After the crash, gets Jules to call the college's counseling line. |
| **Ivy** | If Ivy drowned her laptop (dark route), Driftwood starts at 15; if Ivy made amends (recovered drive), it starts at 40. |

**For other routes:** react to `jules.launched`, `jules.missed`, `jules.parents_told`, `jules.estranged`, `jules.gone`, `jules.viv_reveal` (Vivienne's route should pay this off), and `jules.poly_bree_ok`.

## Art requests added by this route

- New Jules poses: `coding` (falls back to `thinking`), `exhausted` (→ `sleepy`), `proud` (→ `happy`)
- New NPCs: **Marisol Ortega** (`neutral`, `happy`, `disappointed`) and **Héctor Ortega** (`neutral`, `stern`, `proud`)
- 8 CGs, all described in `docs/ART_MANIFEST.md`
- Backgrounds this route leans on: `boardwalk`, `cottage` (both already requested for Bree)

## Second chances (v1.0)

After a bad ending the player can load their last checkpoint. For 2 days no scene that can give that ending fires, and on the first recovery the scene's `recover.fx` moves the state one step back from the trigger.

| Ending | Scene | Hint shown | Recovery effect |
|---|---|---|---|
| `jules_game_over` | `jules_end_gameover` | Jules is about to give up on Driftwood. Play it, ask about it, and help her rest. Pushing harder won't help. | `{"atLeast":{"jules.spark":22}}` |
