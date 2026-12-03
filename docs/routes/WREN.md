# Wren Castellano: Route Map

**Files:** `data/dialogue/wren.json` (everyday talk, flirts, gifts) · `wren_romance.json` (ask-out, poly, jealousy, confrontation, dates) · `wren_story.json` (story arcs, crossovers, endings)

Wren's route is about grief that has never been said out loud. Its threads: her twin Felix, who drowned off Gull Point ten years ago; a decommissioned lighthouse that has started flashing their childhood signal at 11:14; and whether she can read her own poems on a stage.

The supernatural stays ambiguous on purpose: there is always a human explanation, and the light still turns when it shouldn't.

## Two meters

| Meter | Var | Goes up when… | Goes down when… |
|---|---|---|---|
| **Voice** | `wren.voice` (starts 5) | real talk, asking about Felix, sitting in silence, the darkroom, reading her poem without praising it, **Write with Wren** (Hollow Moon, Evening/Night: +4), Bree's Felix story, Remy's song, Ivy's flowers, meeting Albers | small talk, "ghosts aren't real", "it wasn't your fault" said for her, breakups, leaving her alone on the tenth (−10), neglect while the light is active (−2/day after 4 days) |
| **The Light** | `wren.light` (5 when you first see it) | **Night watch at Gull Point** (Lighthouse, Night: +6), Agnes's ten-year-old Gazette (+15), Ranger Dale and the missing key (+12), the logbook (+20), Hannah (+15), Rox (+10), Jules's trail cam (+8), Ivy (+5) | — |

## Flow

```mermaid
flowchart TD
  A[Meet Wren at Hollow Moon: the raccoon] -->|Acquaintance| N[Nonna's tarot: 'a light lit for the living']
  A -->|Acquaintance, Sat evening at the Anchor| G[Velvet Drowning gig]
  N -->|Friend| S[Felix's stone, facing the sea]
  S -->|Close| L[11:14: long, short, short<br/>The tenth is in 21 days]
  L --> I[Investigate: Agnes · Dale · night watches<br/>Rox · Jules · Hannah · Ivy]
  I -->|Light 40 + a clue| LB[The logbook: 'Lit for the boy. W.A.']
  LB -->|Hannah never met Mr. Albers| AL[Meet Walter Albers: they light it together]
  LB -->|Mr. Albers died on Hannah's rotation| DEAD[He's dead. The light still turns.]
  L --> V[Voice: darkroom · poem · Nonna · Bree's story · Remy's song]
  L --> T{The tenth, at the Anchor}
  T -->|Voice 60, or 45 + Creativity 35 nudge| READ[She reads. Everyone walks to Gull Point.<br/>The light turns anyway.]
  T -->|otherwise| W[She goes to the lighthouse. It stays dark.]
  READ -->|Dating, Soulmate, monogamous, Voice 70| OM[[GOOD: Open Mic]]
  READ -->|Poly, 2+ partners, Devoted, Voice 60| EN[[GOOD: Encore]]
  READ -->|'Two rows over', Voice 70| TR[[GOOD: Two Rows Over]]
  W -->|Dating, Devoted, Voice 21+| AF[[NEUTRAL: Afterimage]]
  W -->|Voice 20 or less, 3 days later| SL{Still Life}
  SL -->|Nonna, if she talked to you<br/>or recite her poem: Creativity+Smarts 40| SAVED[She reads at the next open mic]
  SL -->|Leave her be| BAD[[BAD: Still Life]]
  SAVED --> OM & EN & TR
```

## Endings (5)

| Ending | Kind | How |
|---|---|---|
| **Open Mic** | Good | Read on the tenth (or after a rescue), dating, Soulmate, monogamous, Voice 70. A year later the whole town answers her signal. |
| **Encore** | Good (poly) | Read, dating, poly accepted, 2+ partners, Devoted, Voice 60. Velvet Drowning's anniversary show; custom line for each partner. |
| **Two Rows Over** | Good (friendship) | Read, chose "two rows over", Close, Voice 70 |
| **Afterimage** | Neutral | Went to the lighthouse, dating, Devoted, Voice above 20, 5 days after the tenth |
| **Still Life** | Bad | Went to the lighthouse with Voice 20 or less, 3 days later. Rescues: Nonna (if she talked to you) or reciting Wren's poem back to her (Creativity + Smarts 40). |

## Poly

Difficulty 40, moderate-easy: "Monogamy is a social construct. So is Tuesday." She needs honesty and the freedom to disappear sometimes. Penalties: **−15** (easier) with Ivy, who fascinates rather than threatens her, and **−10** with Remy, her best friend. Jealousy shows up as distance (×0.8).

## How she intersects with everyone

| Character | In Wren's route |
|---|---|
| **Hannah** | If Hannah's hallway scene happened (`hannah.opened`), her patient Mr. Albers *was* the keeper. His last words were about the light. That makes the logbook branch a ghost story: he's dead, and the light still turns. |
| **Ivy** | If Ivy is on the mending path or allied with Wren, she brings forget-me-nots for the tenth and admits she's watched the light from her mother's grave. |
| **Rox** | Two rows apart at the cemetery for years. Fixes Albers's truck. If he's dead, someone moved it ten feet with the keys locked away. |
| **Jules** | Trail cam: the light turns, and nobody walks the path. "Probably the service road. Probably." |
| **Bree** | Felix taught her to bodyboard. She tells the seagull-and-hot-dog-towel story Wren never heard. |
| **Remy** | Writes "Long, Short, Short" for the tenth and leaves the second verse blank for her. Sets `wren.remy_song` for Remy's route. |
| **Vivienne** | Offers a letterpress chapbook. "No name." "Then I'll wait." |
| **NPCs** | Nonna (tarot and the rescue), Agnes (the Gazette archive), Ranger Dale (the keys), Gus (starts the applause), and new NPC **Walter Albers**. |

**For other routes:** react to `wren.read`, `wren.waited`, `wren.gone`, `wren.albers_met` / `wren.albers_dead`, `wren.remy_song` (Remy's route should pay this off), and `wren.viv_chapbook`.

## Art requests added by this route

- New NPC: **Walter Albers** (`neutral`, `sad`, `kind`)
- 7 CGs, all described in `docs/ART_MANIFEST.md`
- Backgrounds this route leans on: `curios`, `cemetery`, `lighthouse`, `bar`, `books`

## Second chances (v1.0)

After a bad ending the player can load their last checkpoint. For 2 days no scene that can give that ending fires, and on the first recovery the scene's `recover.fx` moves the state one step back from the trigger.

| Ending | Scene | Hint shown | Recovery effect |
|---|---|---|---|
| `wren_still_life` | `wren_ev_still_life` | Wren is going quiet. Spend real time with her: talk, take her somewhere she loves, and help her finish what she's been writing. | `{"atLeast":{"wren.voice":26}}` |
