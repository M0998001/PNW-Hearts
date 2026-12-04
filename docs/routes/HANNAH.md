# Hannah Brooks: Route Map

**Files:** `data/dialogue/hannah.json` (everyday talk, flirts, gifts) · `hannah_romance.json` (ask-out, poly, jealousy, confrontation, dates) · `hannah_story.json` (story arcs, crossovers, endings)

Hannah's route is about the girl who carries everyone learning she's allowed to want something for herself. Its threads: nursing school, her mother Diane's MS, and a NICU residency in Portland she's planning to turn down.

## Two meters

| Meter | Var | Goes up when… | Goes down when… |
|---|---|---|---|
| **For Herself** | `hannah.self` (starts 10) | telling her she's allowed (the yellow block in her planner, the last cinnamon roll, the first "no"), dates where she ignores her phone, Grandma Ruth's pie, saying the residency out loud, friends stepping up | leaning on her ("add me to the pink"), "you're amazing, I don't know how you do it", "your mom needs you here", breakups and lies |
| **Strain** | `hannah.strain` (45 after Diane's fall, +4/day) | every day Diane lives in 2C | **Sit with Diane** (Driftwood, Afternoon to Night: −8), **Cover Hannah's market shift** (Market: −6, For Herself +2), friends' help. **At 100 she collapses.** A second collapse leads to Burnout. |

Hidden counters: `hannah.diane` (times you've sat with Diane; 3+ unlocks Diane's blessing and her rescue), `hannah.net` (friends helping with Diane), `hannah.collapses`.

## Flow

```mermaid
flowchart TD
  A[Meet Hannah: cookies across the hall] -->|Acquaintance, evening| H[Hallway: her first patient death]
  H -->|Friend| D[Meet Diane: cribbage, Grandma Ruth's recipe box]
  D -->|Close| F[3am: Diane's fall. She moves into 2C<br/>Strain starts]
  F --> L[Diane shows you the letter:<br/>Doernbecher NICU residency, 21 days to answer]
  L -->|For Herself 40| T[Hannah says it out loud: 'I want it']
  F --> HELP[Rox's ramp · Vivienne's aide · Bree's beach Thursdays<br/>Jules's tablet · Wren's Tuesdays · Remy's coat]
  F -->|Strain 100| C[Collapse at clinicals] -->|twice| BO
  L --> DEC{Deadline}
  DEC -->|For Herself 60, or 45 + 3 helpers,<br/>or Charm 40 nudge with 2 helpers| WENT[She accepts: 3 twelves in Portland, 4 days home]
  DEC -->|otherwise| STAY[She declines]
  STAY -->|For Herself 20 or less, 3 days later| BO{Burnout}
  BO -->|Diane, if you sat with her 3 times| SAVED[Re-enrolls, Portland next cycle]
  BO -->|Charm + Smarts 40| SAVED
  BO -->|Leave her be| BAD[[BAD: Burnout]]
  WENT & SAVED -->|Dating, Soulmate, monogamous, For Herself 70| PL[[GOOD: Porch Light]]
  WENT & SAVED -->|Poly, 2+ partners, Devoted, For Herself 60| OH[[GOOD: Open House]]
  WENT & SAVED -->|'3 am call' after the decision, For Herself 70| ND[[GOOD: Next Door]]
  STAY -->|Dating, Devoted, For Herself 21+| ST[[NEUTRAL: Stay]]
```

## Endings (5)

| Ending | Kind | How |
|---|---|---|
| **Porch Light** | Good | Went to Portland, dating, Soulmate, monogamous, For Herself 70 |
| **Open House** | Good (poly) | Went, dating, poly accepted, 2+ partners, Devoted, For Herself 60. Sunday dinner in Diane's old house; custom line for each partner. |
| **Next Door** | Good (friendship) | Went, chose "your 3 am call", Close, For Herself 70 |
| **Stay** | Neutral | Declined, dating, Devoted, For Herself above 20, 5 days later |
| **Burnout** | Bad | Two collapses, or declined with For Herself 20 or less. Two rescues: Diane (if you sat with her 3+ times) or Charm + Smarts 40. Either one sends her back to school and to Portland next cycle. |

## Poly

Difficulty 75, hard: "I always pictured two people." Her fear is being the backup. Penalties: **−20** (easier) if Rox, her cousin, is also dating you, or if Vivienne is and they've reconciled. **+45** if Ivy is a partner and hasn't mended: Ivy sees Hannah as her rival. Confrontations carry +10.

## How she intersects with everyone

| Character | In Hannah's route |
|---|---|
| **Rox** | Builds a ramp to code for Diane, with Walt paying half without knowing it yet. "If she stays for me, I'm driving her car to Portland myself." |
| **Vivienne** | If they've reconciled (`vivienne.hannah_reconciled`), she *asks*, not buys, to pay for a home aide. Hannah says yes. If not, Hannah tells you about the jar of jam she saved all summer. |
| **Bree** | Gets a beach wheelchair and takes Diane into the surf every Thursday so Hannah gets a day off. |
| **Jules** | Smart speakers, a fall sensor, and a "Call Hannah" tablet: Portland becomes one tap away. |
| **Wren** | Takes Tuesdays with Diane. They plan Diane's deeply inappropriate funeral. Diane adores her. |
| **Remy** | Spa day in 2C, and a camel coat lined in green for Portland. |
| **Ivy** | If Ivy hurt her (`ivy.hurt_hannah`), Hannah knows she didn't just fall, and refuses to stop living. In poly, Ivy is the hardest pairing in the game. |
| **NPCs** | New NPC **Diane Brooks**, plus Walt (always at the window), Doug the market manager and Mr. Haskell (both offstage). |

**For other routes:** react to `hannah.went`, `hannah.stayed`, `hannah.gone`, `hannah.diane_moved` (Diane lives in 2C), `hannah.recipe`, and the helper flags (`hannah.rox_ramp`, `hannah.viv_aide`, `hannah.bree_beach`, `hannah.jules_tablet`, `hannah.wren_tuesdays`, `hannah.remy_coat`).

## Art requests added by this route

- New NPC: **Diane Brooks** (`neutral`, `laughing`, `tired`)
- 5 CGs, all described in `docs/ART_MANIFEST.md`
- Backgrounds this route leans on: `driftwood`, `market`, `beach`, `home`

## Second chances (v1.0)

After a bad ending the player can load their last checkpoint. For 2 days no scene that can give that ending fires, and on the first recovery the scene's `recover.fx` moves the state one step back from the trigger.

| Ending | Scene | Hint shown | Recovery effect |
|---|---|---|---|
| `hannah_burnout` | `hannah_ev_burnout` | Hannah is running on empty. Sit with Diane or cover her market shifts so Hannah can rest, and remind her that her own future matters too. | `{"atMost":{"hannah.collapses":1},"atLeast":{"hannah.self":26}}` |
