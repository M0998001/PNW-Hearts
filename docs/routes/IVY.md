# Ivy Marlowe: Route Map

**Files:** `data/dialogue/ivy.json` (everyday talk, flirts, gifts) · `ivy_romance.json` (confession, dates, jealousy, poly, breakup) · `ivy_dark.json` (stalking, sabotage, crisis, bad endings) · `ivy_mending.json` (healing arc, good endings)

## Two hidden meters

| Meter | Var | Goes up when… | Goes down when… |
|---|---|---|---|
| **Obsession** | `ivy.obsession` | possessive/flattering choices, every day you're dating her (+1), 3+ days without seeing her (+3/day), dating others (+2/day), her seeing you with someone (+4), being rejected | boundary-setting in some scenes, MENDING (−2/day) |
| **Healing** | `ivy.stability` | asking about her past, gentle boundaries, suggesting help, the allies' scenes | rare (reacting badly to her relapse) |

The player sees Obsession in her Contacts profile once ROOT begins, and Healing once she shows them the journal.

## Flow

```mermaid
flowchart TD
  A[Meet Ivy] --> B[BLOOM: sweet florist<br/>talk scenes, flower meanings]
  B -->|Friend| J1[Sees your name in her journal]
  B -->|Close + Obsession 15| R[ROOT: she knows things<br/>follows you ~20%]
  B -->|Crush| C{She confesses}
  C -->|Yes| D[Dating]
  C -->|Slow down| B
  C -->|No| SP[SPURNED: notes, window, follows 50%]
  R -->|Healing 30| JO[She shows you the journal]
  R -->|Obsession 45| T[THORN: rivals get hurt<br/>follows ~40%]
  T -->|Obsession 55, night| SH{Shrine room}
  SH -->|Help her| JF[journal_found]
  SH -->|Run| SP
  SH -->|Praise it| T
  JO --> JF
  T --> SAB[Sabotage: one scene per rival you're close to]
  SAB -->|Obsession 92 + Hannah/Vivienne hurt & crush| FOX[[BAD: Foxglove]]
  T -->|Obsession 85, Healing under 40| CR{Lighthouse crisis}
  CR -->|Drink tea / fail check| KEEP[[BAD: The Keeper's Wife]]
  CR -->|Call sheriff| RO[[NEUTRAL: Restraining Order]]
  CR -->|Talk her down / bring Wren| JF
  SP -->|Obsession 90, at home| SC{She's in your apartment}
  SC -->|Drink / fail| PF[[BAD: Pressed Flowers]]
  SC -->|Talk her down| SEA[[NEUTRAL: Seasons Change<br/>she goes to treatment, returns MENDING]]
  SC -->|Sheriff| RO
  D -->|Poly talk while Obsession 50+| G[Dark 'Garden' poly]
  G -->|2+ partners, Obsession 85| GE[[BAD: The Garden]]
  JF --> L[Lorraine tells you about Rose]
  JF --> W[Wren offers to help]
  W --> CEM[Ivy & Wren at the cemetery]
  L -->|Healing 45| OP[Ivy opens up]
  CEM --> TR[Gull Point: the truth]
  OP --> TR
  TR --> TH[Therapy + journal bonfire<br/>MENDING]
  TH --> AM[Amends to everyone she hurt]
  TH --> SHOP[Perennial: she inherits the shop]
  SHOP -->|Dating, Soulmate, monogamous| PER[[GOOD: Perennial]]
  SHOP -->|Dating, poly accepted, 2+ partners| MEAD[[GOOD: Wildflower Meadow]]
  SHOP -->|Chose friendship| EVER[[GOOD: Evergreen]]
```

## Endings (9)

| Ending | Kind | How |
|---|---|---|
| **Perennial** | Good | MENDING → shop scene → dating, Soulmate, Healing 80, only partner |
| **Wildflower Meadow** | Good (poly) | MENDING → healthy poly acceptance (`ivy.meadow`) → 2+ partners, Devoted, Healing 80. Has a custom line for each possible partner. |
| **Evergreen** | Good (friendship) | MENDING → choose "best friends" at the shop scene → Healing 85 |
| **Seasons Change** | Neutral | Talk her down when she's waiting in your apartment (spurned path). She goes to treatment for 3 weeks and comes back in MENDING, so the route continues. |
| **Restraining Order** | Neutral | Call Sheriff Tate at either climax. Ivy leaves town permanently. |
| **Pressed Flowers** | Bad | Drink her tea (or fail to talk her down) when she's waiting in your apartment |
| **The Keeper's Wife** | Bad | Drink the tea / fail at the lighthouse crisis |
| **Foxglove** | Bad | Obsession 92 after she has already hurt Hannah or Vivienne, and you're still at Crush with them |
| **The Garden** | Bad | Accept her dark poly offer, then let Obsession reach 85 with 2+ partners |

Bad endings return you to your last autosave; good and neutral ones let you keep playing.

## How she intersects with each character (poly & rivalry)

| Character | Sabotage (THORN, when you're Close with them) | Amends (MENDING) | Meadow ending |
|---|---|---|---|
| Hannah | Dead lilies → removes stair screws (hospital 6 days). Foxglove target. | Hannah helps find Ivy's therapist; later forgives her | chamomile |
| Vivienne | Foxglove gala centerpieces (hospital 5 days). Foxglove target. | "Don't ever do my flowers again" | white camellias |
| Rox | Anonymous tip gets Rox arrested (7 days) | Ivy recants to Sheriff Tate in writing | red snapdragon |
| Bree | Chocolate "treats" poison Pancake (he recovers, growls at Ivy forever) | Apologizes to Pancake first | sunflowers |
| Jules | Wrecks the "Driftwood" laptop; Jules finds Ivy's hidden camera in your apartment | Pays to recover the game | a cactus |
| Remy | Slashes his show gown, stuffs it with petals | Re-beads it with him for 3 weeks | lilac |
| Wren | Not harmed: pressed forget-me-nots on Felix's memorial (raises Healing) | Wren is her ally and becomes her best friend | black hollyhock |

Other hooks: Ivy seeing you with anyone (`onWitness`) queues a reaction scene; if you're secretly dating that person, she discovers it on the spot. Her confrontation can open the dark Garden offer (Obsession 50+) or, in MENDING, a healthy conversation.

**For other routes:** when writing each other character, add scenes that react to `ivy.hurt_<id>`, `ivy.mending`, `ivy.gone`, and `dating: "ivy"` (for example, Rox refusing to be in a polycule with an un-mended Ivy, or Wren and Ivy's Tuesday coffee).

## Art requests added by this route

- 2 new Ivy poses: `journal`, `calm` (mending-era, hair down)
- New NPC: **Lorraine Thornbury** (`neutral`, `happy`, `worried`)
- 10 CGs: see the CG section of `docs/ART_MANIFEST.md`

## Second chances (v1.0)

After a bad ending the player can load their last checkpoint. For 2 days no scene that can give that ending fires, and on the first recovery the scene's `recover.fx` moves the state one step back from the trigger.

| Ending | Scene | Hint shown | Recovery effect |
|---|---|---|---|
| `ivy_the_keeper` | `ivy_crisis` | Ivy is at a breaking point. Spend calm, honest time with her, and don't feed the fear that you're slipping away. | `{"atMost":{"ivy.obsession":78},"atLeast":{"ivy.stability":42}}` |
| `ivy_seasons_change` | `ivy_spurned_climax` | Ivy can't let go. Keep your distance, stay around other people, and don't be home alone at night for a while. | `{"atMost":{"ivy.obsession":82}}` |
| `ivy_foxglove` | `ivy_end_foxglove_hannah` | Ivy sees Hannah as a threat. Ease Ivy's fears and keep Hannah out of her way. | `{"atMost":{"ivy.obsession":84}}` |
| `ivy_foxglove` | `ivy_end_foxglove_vivienne` | Ivy sees Vivienne as a threat. Ease Ivy's fears and keep Vivienne out of her way. | `{"atMost":{"ivy.obsession":84}}` |
| `ivy_the_garden` | `ivy_end_garden` | Ivy wants you all to herself. Spend calm time with her and be honest about where this is going. | `{"atMost":{"ivy.obsession":78}}` |
