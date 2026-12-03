# Vivienne Ashcroft: Route Map

**Files:** `data/dialogue/vivienne.json` (everyday talk, flirts, gifts) · `vivienne_romance.json` (ask-out, poly, jealousy, confrontation, dates) · `vivienne_story.json` (story arcs, crossovers, endings)

Vivienne's route is about whether anyone could like her without the money, and what it costs her to finally tell her father no. Its three threads: the mask (Paris, NotAnHeiress, the bare face under the lipstick), Ashcroft Shores (her father's resort would clear-cut Echo Ridge and bulldoze the boardwalk), and Edmund himself.

Approaching her still needs **Style 10**.

## Two meters

| Meter | Var | Goes up when… | Goes down when… |
|---|---|---|---|
| **Unguarded** | `vivienne.real` (starts 15) | liking the real her: the gamer, the bad jokes, the corn dog; paying your share; keeping her secrets; refusing her father's money; the birthday; defying him at the gala | flattering the name or the money ("you know useful people", "free dinner", "smart business move"), lying in a confrontation, the bribe, neglect while she's fighting (−2/day after 4 days unseen) |
| **Leverage** | `vivienne.leverage` (starts 10, +15 if she testified at Bree's hearing, +5 if you read the proposal) | **War room with Vivienne** (new activity at Tidewater Bistro, Evening/Night: +4), the murrelet survey (+12), friends' crossovers, turning Edmund's bribe against him (+10), defying him at the gala (+5) | — |

## Flow

```mermaid
flowchart TD
  A[Meet Vivienne: Style 10] --> AN[Saturday night at the Anchor:<br/>darts, 'nobody talks to me']
  AN -->|Friend| GM[NotAnHeiress: the secret raid room]
  GM -->|Close| P[Paris: Julien was paid by her father]
  P --> SH[Ashcroft Shores renderings<br/>council votes in 21 days]
  SH -->|Unguarded 35+| F[She fights it from the inside]
  SH -->|under 35| WAIT[Not yet] -->|reaches 35 before the gala| F
  F --> WR[War room nights + the town:<br/>Murrelets +12 · Hannah +10 · Rox +15 · Wren +8 · Jules +8 · Bree +8 · Remy +4]
  SH --> DIN{Dinner with Edmund:<br/>a $10,000 check to leave}
  DIN -->|Refuse / tear it up, tell her| TRUST[Unguarded +8]
  DIN -->|Take it, tell her, fund the fight| PLAY[Played him: Leverage +10]
  DIN -->|Take it, say nothing| BRIBE[Secret]
  SH -->|vote −4 days| GALA{The gala speech}
  BRIBE --> GALA
  GALA -->|Edmund reveals the check| BET{Hand back the money?}
  BET -->|No| ICEB[Betrayed]
  GALA -->|Fighting + Unguarded 55, or 45 in Remy's dress, or a Confidence nod| DEFY[She tears up the speech]
  GALA -->|Not fighting, or she folds| SPEECH[She reads it]
  DEFY & SPEECH --> VOTE{Council vote}
  VOTE -->|Leverage 70+| BLOCK[Blocked]
  VOTE -->|under 70| PASS[Approved]
  BLOCK -->|Defied + Leverage 85 + Rox's ledger| CEO[Board ousts Edmund:<br/>Vivienne is Interim Chair]
  BLOCK & PASS -->|Defied| DIS[Disinherited]
  BLOCK -->|Didn't defy| Q{Tell him it was her?}
  Q -->|Yes, or Unguarded 60| DIS
  Q -->|No| QUIET[Quiet victory]
  CEO -->|Dating, Soulmate, monogamous, Unguarded 70| HT[[GOOD: Hostile Takeover]]
  DIS -->|Dating, Soulmate, monogamous, Unguarded 70| NW[[GOOD: Net Worth]]
  DEFY & BLOCK -->|Poly, 2+ partners, Devoted, Unguarded 60| MC[[GOOD: The Main Course]]
  DEFY & BLOCK -->|'Best friend' after the vote, Unguarded 70| PO[[GOOD: Plus One]]
  SPEECH & QUIET -->|Dating, Devoted| GI[[NEUTRAL: Gilded]]
  ICEB & PASS -->|Betrayed, or approved without defiance + Unguarded 15 or less| IQ{Groundbreaking}
  IQ -->|Tell her 'No': Confidence+Charm| STAY[She drops the shovel]
  IQ -->|Walk away| ICE[[BAD: Ice Queen]]
```

## Endings (6)

| Ending | Kind | How |
|---|---|---|
| **Hostile Takeover** | Good | Vote done, she's Interim Chair (defied + blocked + Leverage 85 + Rox's ledger), dating, Soulmate, monogamous, Unguarded 70 |
| **Net Worth** | Good | Vote done, disinherited, dating, Soulmate, monogamous, Unguarded 70. Text changes if the resort passed anyway. |
| **The Main Course** | Good (poly) | Vote done + (defied or blocked), dating, poly accepted, 2+ partners, Devoted, Unguarded 60. Custom line for each partner. At the bistro if she still has money, at your place if she doesn't. |
| **Plus One** | Good (friendship) | Chose "best friend" on the town hall steps, (defied or blocked), Close, Unguarded 70 |
| **Gilded** | Neutral | Vote done, never defied him (quiet victory or approved), dating, Devoted. She keeps you, in secret. |
| **Ice Queen** | Bad | Betrayed by the bribe, or approved without her defying him with Unguarded 15 or less. Last chance: tell her "No" and mean it (Confidence + Charm 40). |

## Poly

Difficulty 85: very hard. "I am the main course, not a side salad." Pride is the obstacle. The poly talk takes **−25 penalty** (easier) if Hannah is a partner and they've reconciled, and **+25** (harder) if Rox is a partner and the Porsche feud isn't resolved. Confrontations carry +15.

## How she intersects with everyone

| Character | In Vivienne's route |
|---|---|
| **Hannah** | The lost friendship. Vivienne confesses why she vanished at twelve; you can bring her to the Brooks jam stall to apologize. She tries to pay for Diane's care and Hannah says "Don't buy this." Sets `vivienne.hannah_reconciled` (+25 harmony; lowers poly difficulty when both are partners). Rallies the market vendors and the Grange (+10). |
| **Rox** | The Porsche. Rox has a page from Crane's ledger: Ashcroft payments to Councilman Pruitt. She'll only hand it to Vivienne in person. Vivienne apologizes for Crane bleeding the Delgados; truce (`vivienne.porsche_resolved`, `vivienne.rox_ledger`). The ledger brings Sheriff Tate to the vote and makes the board coup possible. |
| **Wren** | Vivienne figures out Wren writes *Grave Goods* from the typewriter font and quotes her own line back to her. Wren's issue #15, "Phase Two," ends up in every bar bathroom in town (+8). |
| **Remy** | Revealed as her secret designer. Makes the gala gown, "something I could say no in": redwood green, no jewelry. Wearing it lowers her defiance threshold. Vivienne offers to fund his LA year (`vivienne.remy_offer`, for Remy's route). |
| **Jules** | Pays off `jules.viv_reveal`: Vivienne confesses she's NotAnHeiress; Jules has known since month two. Jules builds an interactive map of the clear-cut (+8). |
| **Bree** | If Vivienne testified at the hearing (`bree.viv_testify`), she starts with +15 Leverage. Bree's petition: 912 names and a paw print (+8). |
| **Ivy** | If Ivy poisoned her (`ivy.hurt_vivienne`), Vivienne talks about the foxglove card. If Ivy is a partner, she has her own line at the Main Course table (sweet peas, nothing poisonous; Vivienne checks anyway). |
| **NPCs** | Edmund (the dinner, the bribe, the gala, the vote), Ranger Dale (dawn murrelet survey), Sheriff Tate (the vote), Gus (the birthday cake: $11). |

**For other routes:** react to `vivienne.defied`, `vivienne.disinherited`, `vivienne.ceo`, `vivienne.blocked`/`vivienne.passed`, `vivienne.hannah_reconciled` (Hannah's route should build on it), `vivienne.porsche_resolved` and `vivienne.rox_ledger` (Rox's legal path should pay this off), `vivienne.remy_offer` (Remy's LA fork), `vivienne.wren_zine`, `vivienne.gone`.

## Art requests added by this route

- New Vivienne poses: `gala` (falls back to `neutral`), `ceo` (→ `smug`)
- 9 CGs, all described in `docs/ART_MANIFEST.md`
- Backgrounds this route leans on: `cliffside`, `bistro`, `bar`, `market`, `mainstreet`, `trail`, `driftwood`
- Uses existing NPCs Edmund, Dale, Tate: no new characters

## Second chances (v1.0)

After a bad ending the player can load their last checkpoint. For 2 days no scene that can give that ending fires, and on the first recovery the scene's `recover.fx` moves the state one step back from the trigger.

| Ending | Scene | Hint shown | Recovery effect |
|---|---|---|---|
| `vivienne_ice_queen` | `vivienne_end_ice` | Vivienne is about to shut everyone out. Show up for the real her, not the Ashcroft: honest talks, dates she'd actually enjoy, and no games. | `{"atLeast":{"vivienne.real":22}}` |
