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
| `priority` | Higher wins: the engine always plays the highest-priority eligible scene in a pool. Use it to make milestone events beat filler. **A repeatable talk/event with priority above 0 whose trigger never turns off replaces every other scene in that pool forever.** Make one-off news `"once": true`, give the trigger an end (`notFlag`, `varMax`…), or, if it's meant to recur, mark it `"recurring": true` with `"recurringWhy"`. `tools/audit.mjs` checks this. |
| `weight` | Relative chance among equally eligible scenes (default 1) |
| `fx` | Effect applied when the scene starts |
| `script` | The steps |
| `repeat` | `true`: an `auto` scene may play again every time its `when` becomes true |
| `light` | `"day"` or `"night"`: pin the scene's background lighting instead of following the time slot (e.g. a golden-hour walk that plays during the Evening slot). |
| `remote` | `true`: the scene can play while its character is away (a phone call, a letter). Otherwise scenes owned by an away character wait until they're back. |
| `with` | Other character ids who are physically in the scene. While any of them is away, the scene waits. A crossover's `for` scene automatically counts its author (e.g. a Remy scene `"for": "vivienne"` needs Remy). |
| `queueWhen` | For scenes delivered through `queue`: a condition rechecked when the player next meets the character. If it's no longer true, the queued scene is dropped instead of playing out of date. |
| `graceAlso` | List of ending ids that the grace period after this scene's bad ending also blocks |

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
| `witness` | Queued by the character's `onWitness` hook when they see you with someone | `{other}` |
| any custom pool | Played via `queue` (e.g. Ivy's `sabotage`) | whatever `vars` the queue passed |
| `jealous` | Jealousy hit 70 | |
| `exclusive` / `breakup` | Those menu options | |
| `hired` / `promotion` (in `_generic`) | Jobs | `{job} {employer} {title} {pay}`, `$boss` |
| `auto` (in `_story`) | Plays by itself when `when` is true | |
| `bedtime` (in `_story`) | Plays when the player goes to sleep, before the day ends (lying awake, a late text). Don't `move` the player. | |

A character's scenes can be split across several files (e.g. `ivy.json`, `ivy_romance.json`, `ivy_dark.json`); every file just says `"character": "ivy"` and is listed in `data/index.json`. A scene can belong to **another** character's pools with `"for": "wren"`. Use this for crossover scenes that live with the route that needs them; the speaker then defaults to that character.

`auto` scenes can live in any character file (not just `_story`). They play by themselves once the character has been met and `when` is true. Add `"repeat": true` to allow once per day.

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
{ "say": "hey!! 🌸", "who": "ivy", "style": "text" }    // shown as a text message
{ "say": "Hi. Sorry.", "who": "hannah", "style": "call" }   // voice call: shown on a phone screen with their name
{ "say": "Did you get it?", "who": "remy", "style": "video" } // video call: their portrait inside a phone screen
{ "end": true }
```

**Remote conversations.** Anyone who isn't physically there talks through the phone: give their lines `"style": "text"`, `"call"` or `"video"` and don't `show` them. Texts build up a message thread on screen; while a thread is open, a choice that starts with `Text back:` or is a quoted line ("...") appears as the player's own message. A later line from the same person *without* a style means they're there in person again. Narration in between keeps the phone up.

**Scenery backgrounds.** `bg` normally takes a location id. Places you can't visit (like `highway`, the opening drive) are listed under `scenery` in `data/config.json` and need the same day/night art.

A step can mix a visual directive (`show`, `bg`, `cg`) with `say` or `fx`: the visual change happens first, then the line. Never put `show`/`bg`/`cg` in the same step as a `choice` or `check` (the checker rejects it); give the visual its own step.

If every option in a choice is hidden or locked, the game adds a **Continue** option that ends the scene (it never falls into the step after the choice), so the player can never get stuck. The checker warns about choices where every option is conditional; always include one option without `if`/`req`.

Labels can be any name, including `"end"`: if a label exists, `go` jumps to it. `"go": "end"` only finishes the scene when there's no label called `end`.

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
| `polyHealthy` | `true`: two or more partners, **all** have agreed to poly, everyone knows about everyone, nobody is exclusive, a dating Ivy is mending, and every partner is here (not away). Use `"remote"` instead of `true` only for an ending written so an away partner takes part by phone or letter. Required on every group/polycule ending. |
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
| `var`, `varMax` | `{ "ivy.obsession": 50 }`: story counters |
| `pastVar` | `{ "bree.deadline": 0 }`: today is on or after the day stored in that counter (+n). Pair with the `setDay` effect. |
| `unseenDays` | `3`: you haven't interacted with them for 3+ days |
| `away` | `"hannah"`: they're away (hospital, jail…) |
| `giftItem` | `"roses"`: in gift scenes, which item was given |
| `any`, `not`, `chance` | `"any": [{...},{...}]` · `"chance": 0.3` |

A `when` can also be a **list** of condition objects that must all be true. Use this to mix characters: `[{ "tierMin": "crush" }, { "char": "hannah", "tierMin": "close" }]`.

## Effects (`fx`)

| Key | Example |
|---|---|
| `aff`, `jealousy`, `poly` | `3` (this character) or `{ "bree": 2, "$other": -5 }` |
| `harmony` | `{ "ivy\|wren": 5 }`: improves how two characters get along |
| `stat`, `money`, `energy`, `item` | `{ "charm": 1 }` · `-20` · `10` · `{ "roses": 1 }` |
| `flag`, `unflag` | `"ivy.stage_root"` |
| `status` | `"dating"` / `"none"` / `"ex"` |
| `breakup` | `"$char"` or `"$other"` |
| `polyOK` | `true`/`false` for this character, or `{ "bree": true, "jules": true }` for several (a group agreement: each member is told about the others in that group only). Setting it true clears `exclusive`. Agreeing does **not** disclose other partners: add `tell` (below) for anyone the line actually names, e.g. `{"polyOK": true, "tell": "$other"}`. |
| `tell` | `"rox"` or `["rox", "hannah"]`: this character now knows you're seeing them. Use it in any branch where the player names a partner. |
| `forget`, `exclusive` | special relationship toggles |
| `queue` | `"scene_id"` or `{ "char": "rox", "scene": "rox_heist_1" }`: plays next time you meet them |
| `add`, `set` | `{ "ivy.obsession": 5 }` adds to a counter (clamped 0 to 100) · `set` assigns it |
| `atLeast`, `atMost` | `{ "rox.heat": 40 }`: raise to / lower to that value only if it's below / above it (useful in `recover`) |
| `setDay` | `{ "bree.deadline": 21 }` stores today + 21 (a timer; check it with `pastVar`) |
| `away` | `{ "hannah": 6 }`: character unavailable for 6 days. While away they skip daily neglect and rules (unless the rule has `"remote": true`); 365+ days also clears their queued scenes. |
| `ending` | `{ "id": "ivy_perennial", "char": "ivy", "kind": "good\|neutral\|bad", "title": "…", "text": "…" }`: shows the ending screen after the scene. Bad endings give a second chance (see below). |
| `perf`, `time`, `move`, `chance`, `note` | `{ "barista": 5 }` · `1` · `"beach"` · `{ "p": 0.5, "fx": {...} }` · `"Text toast"` |

**Bad endings and second chances:** every scene that can give a bad ending must have a `"recover": {"hint": "…", "fx": {…}}` block. The hint is shown to the player after they choose to try again (say what to change, without spoilers). The `fx` runs on the first recovery only and should move the state a step away from the trigger (e.g. `{"atMost": {"hannah.collapses": 1}}`), so the ending can't fire again the moment the 2-day grace period ends. The checker requires the hint.

## Character data hooks (in `data/characters/<id>.json`)

| Hook | What it does |
|---|---|
| `daily: [{ when, fx, queue }]` | Applied every morning while the rule's `when` is true |
| `onWitness: [{ when, fx, queue, note }]` | Fires when this character is at your location while you talk to, flirt with, or date someone else. The first matching rule wins. Secret partners are discovered automatically. |
| `follows: [{ when, chance }]` | Chance they show up wherever you are (the highest matching chance is used) |
| `meters: [{ var, label, color, hiddenUntil }]` | Shows a counter in their Contacts profile once `hiddenUntil` is true |
| `schedules: [{ when, weekday, weekend }]` | Routine overrides: the first whose `when` is true replaces `schedule` (e.g. long distance after a character moves) Named days (`"Mon"`…) beat `weekday`/`weekend`; a day with all four slots `null` means *out of town* (group endings wait for an in-town day). Add a `note` the planner can show. |
| `approach: { stat, message }` | Stats required before you can talk to them at all |
| `journal: [{ when, deadline, title, goal, help }]` | Shown in Phone → Journal while `when` is true. `deadline` names a `setDay` counter so the journal can show days left; `goal` says what's at stake and `help` hints at what helps (no spoilers). |

Full-screen CGs (`{"cg": "id"}`) need a description in `data/cg.json`. The checker fails if one is missing.

**Text variants:** when a world fact changes one line, write `{"if": X, "go": "w_name"}` … `{"go": "w_name_done"}` `{"label": "w_name"}` … `{"label": "w_name_done"}` and put any `fx` *after* `w_name_done`, so both versions grant the same rewards. The checker fails a variant whose two sides apply different effects.

**Group endings:** every ending that celebrates several partners together must include `{"polyHealthy": true}` in its `when`. Characters can be linked across routes: if one route's outcome changes a fact (a crane falls, someone is disinherited, a shop closes), other routes that mention it should branch on that flag.

## Conventions

- **Flags:** prefix with the character id: `ivy.stage_root`, `rox.joined_crew`. Shared story flags have no prefix.
- **Poses:** use only poses listed in the character's JSON. To add a pose, add it there with a description so the art team gets the request. The art manifest updates automatically.
- **Affection pacing:** a normal talk choice is +1 to +3. A meaningful choice is +4 to +6. Milestone events can go up to +10. Hurtful choices are −1 to −10.
- **Every tier needs its own talk scenes.** Aim for 8+ talk scenes per tier band per character, plus 1 or 2 `event` milestones per tier.
- **Polyamory:** when writing a character's route, include choices that raise `poly` (open-minded answers) and scenes that react when the player is dating specific other characters (use the `dating` condition), guided by the pair notes in `docs/CHARACTERS.md`.
- **Time of day:** pool scenes can play at any slot, so lines like "tonight" or "this morning" need `"light"` or a `when` on `slot`. Dates can now happen at night; a venue with `labelNight` shows that name after dark.
- **Content notes:** if a route adds a heavier theme than those in `data/content_warnings.json`, add a general, spoiler-free line there.
- **Tone:** mature themes are welcome (grief, crime, obsession, addiction, violence in Ivy's route). Intimate moments fade to black: write the lead-up and the morning after, not the scene itself.
