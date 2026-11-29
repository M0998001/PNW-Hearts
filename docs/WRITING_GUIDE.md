# Writing Guide: Dialogue Scenes

All dialogue lives in `data/dialogue/<character>.json`. Every file looks like this:

```json
{
  "character": "hannah",
  "scenes": [ { "id": "hannah_talk_rain", "pool": "talk", "when": { ... }, "script": [ ... ] } ]
}
```

Run `node tools/check.mjs` after writing; it catches typos in poses, labels, items, and conditions.

## Scene fields

| Field | Meaning |
|---|---|
| `id` | Unique across the whole game. Convention: `<char>_<pool>_<topic>` |
| `pool` | When the scene is used (table below). Can be a list. |
| `when` | Condition that must be true (see Conditions) |
| `once` | `true`: plays only once ever. Use for story beats and reveals. |
| `priority` | Higher wins. Use it to make milestone events beat filler. |
| `weight` | Relative chance among equally eligible scenes (default 1) |
| `fx` | Effect applied when the scene starts |
| `script` | The steps |

Among eligible scenes the game prefers **unseen** ones, so write lots of `talk` scenes per tier and players will cycle through all of them before any repeats.

## Pools

| Pool | When it plays | Context available |
|---|---|---|
| `intro` | First time you tap them | |
| `event` | Every tap, before the menu (use `once`) | |
| `talk` | "Talk" | |
| `flirt_success` / `flirt_fail` | "Flirt" | |
| `gift_love` / `gift_like` / `gift_neutral` / `gift_dislike` / `gift_hate` | "Give a gift" | `{item}` |
| `date` | After a date | `venue`, `result` (great/good/meh/bad), `{venue}` |
| `askout_accept` / `askout_reject` | "Ask to be together" | |
| `poly_talk` | "Talk about seeing others" (must contain a `{"check":{"poly":true}}` step) | |
| `confront` | They discovered a secret partner | `{other}`, `$other` |
| `jealous` | Jealousy hit 70 | |
| `exclusive` / `breakup` | Those menu options | |
| `hired` / `promotion` (in `_generic`) | Jobs | `{job} {employer} {title} {pay}`, `$boss` |
| `auto` (in `_story`) | Plays by itself when `when` is true | |

Anything a character file doesn't provide falls back to `_generic.json`. The goal is for every character to eventually override every pool in their own voice.

## Steps

```jsonc
"Plain string: the character says this, in their current pose."
{ "say": "Line.", "pose": "blush" }                  // speaker = this file's character
{ "say": "Line.", "who": "rox", "pose": "smirk" }    // someone else talks (romanceable or NPC id)
{ "say": "Inner thought.", "who": "mc" }             // the player (shown in sea-glass color)
{ "say": "She looks away.", "who": "narr" }          // narration (italic, no portrait)
{ "say": "...", "who": "$other" }                    // context variable (confront scenes)
{ "choice": [
    { "text": "Option A", "fx": { "aff": 2 }, "go": "a" },
    { "text": "[Charm] Smooth option", "req": { "stat": { "charm": 30 } }, "go": "b" },  // shown locked 🔒 if unmet
    { "text": "Secret option", "if": { "flag": "knows_secret" } }                     // hidden if unmet
]}
{ "label": "a" }                                     // jump target
{ "go": "a" }                                        // jump ("end" ends the scene)
{ "if": { "tierMin": "crush" }, "go": "flirty", "else": "shy" }
{ "check": { "stat": "charm", "dc": 30 }, "pass": "ok", "fail": "bad" }      // stat + random(-10..10) ≥ dc
{ "check": { "stats": ["charm", "confidence"], "dc": 45 }, "pass": "ok", "fail": "bad" }
{ "check": { "poly": true, "penalty": 0 }, "pass": "yes", "fail": "no" }  // poly acceptance roll
{ "fx": { "flag": "ivy.stage_root" } }               // silent effect
{ "show": "pancake", "pose": "happy" }               // put someone on stage; {"show": null} clears
{ "bg": "lighthouse" }                               // change background (location id)
{ "cg": "ivy_shrine" }                               // full-screen CG image (art/cg/<id>.jpg); {"cg": null} hides
{ "end": true }
```

A choice without `go` continues to the step after the choice block. Remember to `{"end": true}` (or `go`) before the next label, or the scene falls through into it.

**Text variables:** `{player}` (player's name), `{name}` (this character), `{other}`, `{item}`, `{venue}`, `{title}`, `{pay}`, `{employer}`.

## Conditions (`when`, `if`, `req`)

All keys must be true. They check the scene's character unless `"char": "<id>"` is given.

| Key | Example |
|---|---|
| `met`, `status`, `statusNot` | `"status": "dating"` · `["none","ex"]` |
| `tierMin`, `tierMax` | `"tierMin": "friend"` (stranger, acquaintance, friend, close, crush, devoted, soulmate) |
| `affMin`, `affMax`, `jealousyMin`, `polyMin` | numbers |
| `polyOK`, `exclusive` | `true`/`false` |
| `knows` | `"knows": "bree"`: they know you're dating Bree |
| `flag`, `notFlag` | string or list |
| `seen`, `notSeen` | scene ids |
| `stat`, `statMax` | `{ "charm": 30 }` |
| `moneyMin`, `item`, `outfitTag`, `unlock`, `comfortMin` | `"outfitTag": "formal"` · `"unlock": "games"` |
| `slot`, `weekday`, `weekend`, `location`, `dayMin`, `dayMax` | `"slot": ["Evening","Night"]` · `"weekday": "Sat"` |
| `job`, `jobLevel` | `"job": "barista"` · `{ "barista": 2 }` |
| `partnersMin`, `partnersMax`, `dating`, `notDating` | `"dating": ["bree","jules"]` |
| `harmonyMin` | `{ "vivienne\|hannah": 20 }` |
| `venue`, `result` | date scenes only |
| `any`, `not`, `chance` | `"any": [{...},{...}]` · `"chance": 0.3` |

## Effects (`fx`)

| Key | Example |
|---|---|
| `aff`, `jealousy`, `poly` | `3` (this character) or `{ "bree": 2, "$other": -5 }` |
| `harmony` | `{ "ivy\|wren": 5 }`: improves how two characters get along |
| `stat`, `money`, `energy`, `item` | `{ "charm": 1 }` · `-20` · `10` · `{ "roses": 1 }` |
| `flag`, `unflag` | `"ivy.stage_root"` |
| `status` | `"dating"` / `"none"` / `"ex"` |
| `breakup` | `"$char"` or `"$other"` |
| `polyOK`, `forget`, `exclusive` | special relationship toggles |
| `queue` | `"scene_id"` or `{ "char": "rox", "scene": "rox_heist_1" }`: plays next time you meet them |
| `perf`, `time`, `move`, `chance`, `note` | `{ "barista": 5 }` · `1` · `"beach"` · `{ "p": 0.5, "fx": {...} }` · `"Text toast"` |

## Conventions

- **Flags:** prefix with the character id: `ivy.stage_root`, `rox.joined_crew`. Shared story flags have no prefix.
- **Poses:** use only poses listed in the character's JSON. To add a pose, add it there with a description so the art team gets the request. The art manifest updates automatically.
- **Affection pacing:** a normal talk choice is +1 to +3. A meaningful choice is +4 to +6. Milestone events can go up to +10. Hurtful choices are −1 to −10.
- **Every tier needs its own talk scenes.** Aim for 8+ talk scenes per tier band per character, plus 1 or 2 `event` milestones per tier.
- **Polyamory:** when writing a character's route, include choices that raise `poly` (open-minded answers) and scenes that react when the player is dating specific other characters (use the `dating` condition), guided by the pair notes in `docs/CHARACTERS.md`.
- **Tone:** mature themes are welcome (grief, crime, obsession, addiction, violence in Ivy's route). Intimate moments fade to black: write the lead-up and the morning after, not the scene itself.
