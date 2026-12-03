# Rox Delgado: Route Map

**Files:** `data/dialogue/rox.json` (everyday talk, flirts, gifts) · `rox_romance.json` (ask-out, poly, jealousy, confrontation, dates) · `rox_story.json` (story arcs, crossovers, endings)

Rox's route is about a woman who has spent her whole life taking the fall for other people: her ex at nineteen, her dead father's debt, and maybe you. Its threads are the debt to Silas Crane, the two ways out of it (crime or the law), and Marco, the ex she went to county for.

## Four meters

| Meter | Var | Goes up when… | Goes down when… |
|---|---|---|---|
| **Trust** | `rox.trust` (starts 10) | keeping her secrets, not pushing, cleaning her knuckles, standing up to Marco, honest work, roses (eventually) | calling the cops on her, pushing about county, "you knew what this was", lying in a confrontation (−20) |
| **Debt ($k)** | `rox.debt` (62 once revealed) | — | **Night job with Rox** (harbor, Night: −5), shifts at the garage (−1), working alone (−1/day) |
| **Heat** | `rox.heat` (15, +15 if Ivy's tip got her arrested) | night jobs (+9), working alone (+2/day), being owned by Crane (+5/day) | **Shift at Delgado's** (harbor, Morning/Afternoon: −5), Jules's camera map (−10). **At 85 she's busted.** |
| **Case** | `rox.case` (10 when opened) | shifts at the garage (+3), Hannah's mom's loan books (+15), Vivienne's wire records (+15) or Crane's ledger page (+15), Wren's cemetery photos (+10), Manny's voicemails via Jules (+10), Gus (+10), Bree's dad (+10) | — |

## Flow

```mermaid
flowchart TD
  A[Meet Rox at Delgado's Garage] -->|Friend| N[Midnight: you catch her boosting a BMW]
  N -->|Close, Trust 25| G[Her dad's grave: $62,000 left to Crane]
  G --> U[Crane's ultimatum: 30 days or the garage]
  U -->|'I'm coming with you'| CREW[The Crew: night jobs<br/>Debt down, Heat up]
  U -->|Trust 45| T[Sheriff Tate: 'I want Crane']
  T -->|Trust 55| CASE[The Case: honest shifts + town crossovers]
  U -->|neither| ALONE[She works alone: Heat +2/day]
  CREW -->|Debt 50 or day 12| BJ[Crane's big job:<br/>Edmund Ashcroft's Aston Martin]
  BJ -->|Didn't find out it's a setup| TRAP{Smarts 35: notice?}
  TRAP -->|No| BUST
  TRAP -->|Yes| ABORT[Abort; debt remains]
  BJ -->|Gus or Vivienne warned you| K{Flip it?}
  K -->|Trust 50| STING[Sting: Crane and Marco arrested]
  CREW -->|Debt 0| PAID[Paid in full]
  CREW & ALONE -->|Heat 85| BUST{Busted}
  BUST -->|Hand Tate evidence, or Confidence+Smarts 40| SAVED[Probation; Crane goes down]
  BUST -->|Respect her silence| DT[[BAD: Doing Time]]
  CASE --> DL{Deadline}
  DL -->|Case 70| COURT[Grand jury: names Marco at Trust 60<br/>or with a Charm nudge]
  DL -->|Paid| FREE
  DL -->|Neither| OWNED[Crane takes the garage:<br/>Heat +5/day until a bust]
  COURT & STING & SAVED -->|Dating, Soulmate, monogamous, Trust 70| CS[[GOOD: Clean Slate]]
  PAID -->|Dating, Soulmate, monogamous, Trust 70, Heat 60 or less| LJ[[GOOD: Last Job]]
  COURT & STING & PAID -->|Poly, 2+ partners, Devoted, Trust 60| WC[[GOOD: The Whole Crew]]
  COURT & STING & PAID -->|'Pit crew' after the deadline, Trust 70| PC[[GOOD: Pit Crew]]
  PAID -->|Dating, Devoted, still in the life| NS[[NEUTRAL: Night Shift]]
```

## Endings (6)

| Ending | Kind | How |
|---|---|---|
| **Clean Slate** | Good | Crane down (court, sting, or bust deal), dating, Soulmate, monogamous, Trust 70 |
| **Last Job** | Good | Paid off with night jobs (Crane still free), dating, Soulmate, monogamous, Trust 70, Heat 60 or less |
| **The Whole Crew** | Good (poly) | Crane down or paid, dating, poly accepted, 2+ partners, Devoted, Trust 60. Custom line for each partner. |
| **Pit Crew** | Good (friendship) | Chose "pit crew" after the deadline, Crane down or paid, Close, Trust 70 |
| **Night Shift** | Neutral | Paid but Crane still free, dating, Devoted, 5 days after the deadline: she still takes Marco's calls |
| **Doing Time** | Bad | Busted (Heat 85, or walked into the Aston setup) and you let her stay silent. Two outs: hand Tate any evidence you have (Diane's books, the ledger page, Wren's photos, the voicemails, or an open case at 35+), or talk her into the deal (Confidence + Smarts 40). |

## Poly

Difficulty 50, moderate. "I don't do rules. I do honesty." Penalties: **+40** if Ivy is a partner and hasn't mended, **+15** if Vivienne is a partner and the Porsche isn't settled. Hannah is family: no penalty, but she's watching you twice as hard. Confrontations take −10 Trust, and lying in one takes −20 more.

## How she intersects with everyone

| Character | In Rox's route |
|---|---|
| **Hannah** | Her cousin. Rox vets you hard. Hannah finds out about the nights and is furious at both of you, then hands over Diane Brooks's copies of Manny's real loan terms (9% weekly). |
| **Vivienne** | The Porsche. Warns you that her father is setting Rox up with the Aston Martin (he asked for extra patrols that night), or forwards Ashcroft Timber's wire records to "SC Holdings" for the case. Pays off `vivienne.porsche_resolved` and `vivienne.rox_ledger`. |
| **Wren** | Two rows apart in the cemetery for four years. Her long-exposure photos caught Crane paying Councilman Pruitt by the mausoleum. Rox taught her to drive stick (Whole Crew). |
| **Jules** | Recovers 41 threatening voicemails from Manny's dead phone. On the crime path she "hypothetically" maps where the new plate cameras aren't (Heat −10). |
| **Bree** | Smoothies every day, like when Rox got out. If Bree's dad is in town, he owes Crane too and will testify. |
| **Remy** | Dresses Rox for court in a charcoal suit with the sleeves rolled to show the koi. |
| **Ivy** | If Ivy's tip got Rox arrested (`ivy.hurt_rox`), Rox starts with +15 Heat and warns you off her. |
| **NPCs** | Silas Crane, Sheriff Tate, Gus (breaks thirty years of neutrality), and new NPC **Marco Reyes**, Crane's driver and Rox's ex. |

**For other routes:** react to `rox.crane_down`, `rox.free`, `rox.owned`, `rox.gone`, `rox.named_marco`, `rox.crew` (Hannah's route: she knows you stole cars with her cousin), and `rox.case_open`.

## Art requests added by this route

- New Rox pose: `vulnerable` (falls back to `sad`)
- New NPC: **Marco Reyes** (`neutral`, `smile`, `cold`)
- 9 CGs, all described in `docs/ART_MANIFEST.md`
- Backgrounds this route leans on: `harbor`, `cemetery`, `bar`, `cliffside`, `mainstreet`

## Second chances (v1.0)

After a bad ending the player can load their last checkpoint. For 2 days no scene that can give that ending fires, and on the first recovery the scene's `recover.fx` moves the state one step back from the trigger.

| Ending | Scene | Hint shown | Recovery effect |
|---|---|---|---|
| `rox_doing_time` | `rox_ev_bust` | The heat is too high. Stop the night jobs and take honest shifts at Delgado's until things cool down. | `{"atMost":{"rox.heat":70}}` |
