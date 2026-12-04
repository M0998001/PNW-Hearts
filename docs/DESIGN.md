# Game Design

All numbers live in `data/config.json` and the other data files, so tuning never requires code changes.

## Core loop

Each day has four time slots: **Morning, Afternoon, Evening, Night**. Most actions (a work shift, an activity, a date) use one slot and some energy. Talking, flirting, and giving gifts cost energy but no time. Traveling around town is free.

**Sleeping** (at home, any time) starts the next morning. Energy is restored by `baseSleepEnergy` (70) plus your bed's bonus, and never drops below 60% after a real night's sleep. If you take an action that pushes past Night, you pass out: you wake up at home with only half the usual energy back.

Day 1 is a Monday. Weekends (Sat/Sun) change everyone's schedules.

## Stats

Charm, Fitness, Smarts, Creativity, Style, Confidence, each 0 to 100. Gains above 60 are reduced to 60% (minimum +1). **Style** = base stat + equipped outfit (+2 with a wardrobe).

Stats gate:
- **Jobs:** hiring and promotions
- **Dialogue choices:** locked choices show a 🔒 with the requirement
- **Flirting and dates:** each character has `statAppeal`, the stats they find attractive
- **Approaching some people:** Vivienne won't talk to you until Style 10

## Money

You start with $600. **Rent is $325, taken automatically first thing every Monday morning** (Walt's autopay). If you're short, the rent plus a $40 late fee comes out anyway and you go into debt (negative money). While in debt you can't buy anything, but free activities and free date venues stay open. The Journal and the weekly planner show when rent is due.

## Jobs

7 careers × 4 levels (`data/jobs.json`). You can hold up to **2 jobs** at once. Entry pay is $45–85 a shift and top titles pay $105–190 (v1.0 lowered entry pay about 10% and senior pay about 20%, so rent takes about 5½ shifts a week instead of 4½). Each shift:
- pays `pay` (bartenders also get tips scaled by Charm)
- costs energy and gives small stat gains
- raises **Performance** by `4 + avg(perfStats)/12 + random(0–3)` (+ desk bonus for remote work)

**Promotion** happens automatically at the end of a shift once every requirement for the next level is met: shifts worked at the current level, performance, and stat minimums. Your boss gets a short scene. Performance resets to 25 after a promotion.

## Apartment

14 furniture slots, one item active per slot. You can own several items per slot and swap between them in Phone → Home. Furniture bonuses:
- `sleep`: extra energy when sleeping
- `comfort`: improves home dates; will be used by future home scenes
- `study` / `workout` / `art`: extra stat gain for the matching home activity
- `cooking`: extra energy from home-cooked meals
- `unlock`: enables home activities (workout, paint, video games, movie night)
- `outfitStyle`: wardrobe boosts outfit Style
- `romance`: fairy lights help home dates
- `workPerf`: standing desk boosts remote-job performance

## Relationships

### Affection & tiers
Affection runs 0 to 100. Tiers: Stranger 0 · Acquaintance 10 · Friend 25 · Close Friend 45 · Crush 60 · Devoted 80 · Soulmate 95. **Affection caps at 70 until you're dating.**

**Pacing (v1.0).** Every affection *gain* is multiplied by `affection.gainScale` (0.5); losses are not. The numbers below and in dialogue are written at full value; fractions carry over and the UI rounds. Each person also moves their story forward through at most `pacing.storyEventsPerDay` (1) ordinary event a day; crises, deadlines and endings (priority 7+) are never held back. Growth in each route's main "good" meter (`pacing.slowMeters`: Healing, Self-belief, Spark, Unguarded, Trust, Voice, For Herself, Seen) is multiplied by `pacing.meterGainScale` (0.75); setbacks and danger meters (Obsession, Heat, Strain…) are unchanged. Measured with the player bot: a dedicated player starts dating around day 10–11 (was 5–6), a route resolves in about a month, and the middle-of-the-road endings now come up in ordinary play.

| Action | Requirement | Effect |
|---|---|---|
| Talk | once/day | +2, plus dialogue choices ("Already caught up today" after that) |
| Flirt | Friend+ · once/day | chance = 30% + (Charm+Confidence)/250 + appeal/250 + 6%/tier (+20% if dating). Success +4 / fail −1 |
| Gift | once/day · costs energy | love +8 (+4 more if the gift costs $100+) · like +4 · neutral +1 · dislike −2 · hate −6 |
| Date | Friend+ · once/day · venue must be open (night dates included) · energy · free venues allowed in debt · uses a slot | venue preference + appeal + Style + luck → great +8 / good +5 / meh +2 / bad −3 |
| Ask out | affection ≥ 55 | accepted if affection + (Confidence+Charm)/20 ≥ 60 (70 for an ex). On a no: −3 and a 3-day cooldown |

Gift reactions check, in order: specific hated item → specific loved item → hated tag → loved tag → disliked tag → liked tag → neutral.

Partners you neglect for 6+ days lose 1 affection per day. Activities done *with* someone (`"with": "wren"` in `data/activities.json`) count as seeing them, and are unavailable while that person is away.

### Monogamy
With exactly one partner at Crush+ you can **ask to be exclusive** (+5 affection). Flirting with or dating someone else while exclusive sets the flags `flirted_while_exclusive` / `cheated_on_exclusive` for routes to react to.

### Polyamory
Each character has a **difficulty** (Bree 15, Remy 20, Jules 30, Wren 40, Rox 50, Hannah 75, Vivienne 85, Ivy 95). When you bring it up ("Talk about seeing others") or ask during a confrontation:

```
score = poly + affection × 0.5 + (average affinity with your other partners) × 0.5 − penalty
accepted if score ≥ difficulty
```

- `poly` (0 to 100) is each character's personal openness. Dialogue choices raise it with `"fx": {"poly": n}`. **Openness is earned, not pestered out of them** (v1.0): a refusal adds nothing (`polyFailGain` 0) and costs 2 affection. Instead, every day you spent together (dating, affection 60+, jealousy under 30) adds `polyTrustDaily` (+1), plus `polyHonestyDaily` (+1) if they already know about everyone else you're seeing. Poly is never impossible: even Ivy (95) is reachable in a few weeks of real time together.
- Affinity comes from `data/relationships.json` plus any harmony earned in play (`"harmony": {"ivy|hannah": 5}`).
- Being caught first costs a penalty of 15 (5 for Rox if you're honest when confronted).
- After a refusal you have to wait `polyAttemptCooldownDays` (5) before asking again; the menu says "They asked for time".

Once a partner accepts (`polyOK`), they're open to poly, but agreeing does **not** mean they know who else you're seeing. Each partner they haven't been told about is **undisclosed** until you tell them. Dialogue that names a partner ("And you're with Rox") records that with the `tell` effect. A group agreement (e.g. Bree and Jules's cottage) tells the members about each other and nobody else. Tell them ("Tell X about Y" in their menu). If they find out first it's a softer discovery: some jealousy and a small affection hit, no confrontation.

Your relationship with each person is one of: single, exclusive, dating, open, secret (they don't know and haven't agreed), known (they know but haven't agreed) or undisclosed (they've agreed, but don't know about someone yet). The worst pair decides the label in Phone → People. Asking someone to be exclusive closes it; opening up clears exclusivity.

**Group endings** need every partner to have agreed, to know about everyone else, to still be close (affection 45+) and not in a jealousy crisis (under 70), and to be in town (`polyHealthy`). If you're dating Ivy, she must be on the mending path. They also wait for a day when everyone is actually in Echo Bay (`L.outOfTown`: not away, and not on a day a story override puts them out of town, like Hannah's Portland days or Remy's LA weekdays), unless the scene is written for remote participation (`"polyHealthy": "remote"`).

### Secrets, discovery & jealousy
If you date someone without your other partner's acceptance, that's a **secret pair**.
- **Every night:** each secret pair has a 6% chance of coming out.
- **Public dates:** being seen on a date (public venues) gives each secret partner a 12% chance of finding out.
- **Discovery:** jealousy +30×multiplier, affection −10×multiplier, and a **confrontation** scene waits for the next time you meet them (a red **!** on their portrait). In it you can end the other relationship, ask them to accept poly (with a penalty), lie (Charm+Confidence check), or end things.
- **Jealousy** (0 to 100) grows nightly for partners who know about metamours they dislike (negative affinity), scaled by their `jealousyMultiplier`. It cools by 3 per day. At 70+ a "jealous" scene triggers.

## Scenes & events

- **intro:** plays the first time you tap a character
- **event:** checked every time you tap someone, before their menu. Use `once` + `when` + `priority` for milestone scenes (affection thresholds, flags, days)
- **queue:** confrontations and other scheduled scenes wait in `state.queue` until you next meet that character
- **_story › auto:** town-wide scenes that play by themselves as soon as their `when` is true (prologue, Danny's texts, rent notes)

## Story counters, absences & endings

- **Counters** (`state.vars`, 0 to 100) track route-specific meters like Ivy's Obsession and Healing.
- **Long distance:** a character's `schedules` list can override their routine while a condition holds (after Remy goes to LA he's home only on weekends; after Hannah's Portland residency starts she's away Monday to Wednesday).
- **Away:** characters can be removed for a number of days (hospital, jail, treatment). They don't appear anywhere until they're back, their scenes wait, and they don't count as neglected. The Journal lists who's away and when they're back.
- **Timers:** `setDay` stores a future day in a counter and `pastVar` checks it, for deadlines like Bree's hearing.
- **Endings:** a scene can trigger an ending screen. **Bad** endings offer a second chance: "Load last autosave" restores the checkpoint and starts a 2-day grace period during which *no scene that can give that ending* fires. A bad-ending scene can declare `"recover": {"fx": …, "hint": "…"}`: the fx (e.g. lowering Rox's heat) is applied on the first recovery only, so the same ending can't re-fire the moment grace ends, and the hint appears as a toast and as a "Second chance" card in the Journal. **Good/neutral** endings let you keep playing. Recovery uses a checkpoint taken just before the action that caused the ending, so it always restores the playthrough you were in (each playthrough has its own id; the autosave is only a fallback when it belongs to the same playthrough). Every ending you find is recorded per device and shown in the **Endings gallery** (Phone → System), grouped by character, with unfound endings as ???. A spoiler setting hides titles. No path can bypass the window: forced or directly named queued scenes wait too, and the ending effect itself is held (`_graceEnding.<id>`).

## Phone, accessibility & offline

- **Journal** (first phone tab): second-chance hints, active route deadlines with days left, rent due, work, when you last saw each partner, who's away, a warning if someone doesn't know about another partner, and a **weekly planner** (the next seven days: rent, shifts, deadlines, and the routines of people you've met).
- **Dialogue log:** the last 120 lines of the current playthrough (cleared when another playthrough is loaded), scrollable, from the Log button in any scene.
- **Skip:** the Skip button (or S) fast-forwards lines you've read in any playthrough and stops at new text and at choices (Settings can make it skip new text too). Read lines are stored per device in `pnwh.read` as fingerprints of speaker + the exact text shown, so an inserted or edited line counts as unread; older step-index history is dropped.
- **Gallery:** CG illustrations unlock when shown (per device, `pnwh.gallery`); Phone → System and the title screen.
- **Guide & content notes:** Danny's beginner's guide (`data/guide.json`) and spoiler-free content notes (`data/content_warnings.json`), shown before the first new game, available from the title screen and Phone → System.
- **Accessibility:** pinch zoom is allowed; tap targets are at least 44×44; dialogue and sheets are real buttons with focus management, so VoiceOver and keyboards work (Space/Enter/→ to advance, 1–9 to pick a choice, Escape to close). Settings has larger text and reduced motion.
- **Saves:** failures are reported instead of lost silently; loading a broken save keeps your current game. `migrate()` validates and repairs every loaded save on a copy (out-of-range numbers clamped; unknown jobs, items, outfits, furniture, characters and queued scenes dropped; saves from a newer version refused).
- **Quitting:** Quit to title saves first; if the save fails (storage full or blocked) the player is told and can Try saving again, Export a backup, Cancel, or Quit without saving (confirmed again). `saveGame` only reports success when the save reads back.
- **Overwrite protection:** anything that would replace the autosave (New Game, Continue/Load of any other save, including an older save of the *same* playthrough, in-game Load) offers Keep a copy in a slot (never the slot being loaded) / Export a backup / Continue without keeping it / Cancel. Saves are compared by content (`snapshotOf`: a hash of the state ignoring the autosave counter), so only an exact copy already kept in a slot skips the question. The target save is validated first, in-game progress is flushed to the autosave before it's protected, and a failed copy is reported with nothing replaced. Overwriting an occupied slot always asks.
- **Backups** (format 3) carry the save plus device-wide progress (endings, gallery, read lines) and settings. Importing validates everything first (the save via migrate; the collection against game data, using the game's own ending names), shows a summary, and offers Import save and collection / Collection only / Cancel. Writes happen only after that; the collection merge is all-or-nothing and only ever adds. Formats 2 and older still import.
- **Queued scenes** are rechecked when delivered: a confrontation about a relationship you've since ended is dropped, and a scene whose other character is away waits until they're back.
- **Dates** play at the time you chose: the clock moves on after the date scene and the witness check.
- **Offline:** a service worker (`sw.js`, generated by `tools/check.mjs`) caches the game on first visit so it runs offline from the home screen. Art is cached as you see it, or all at once from Settings → "Artwork for offline play" (each image is downloaded straight from the network, hashed and checked against `art/manifest.json` before it's stored; status reads the cache itself; the last art list is kept so status and Remove work offline) (about the size `art/manifest.json` records in `bytes`; https only).

## Character routes

| Character | Status | Route doc |
|---|---|---|
| Ivy | ✅ complete: 9 endings | [routes/IVY.md](routes/IVY.md) |
| Bree | ✅ complete: 6 endings | [routes/BREE.md](routes/BREE.md) |
| Jules | ✅ complete: 5 endings | [routes/JULES.md](routes/JULES.md) |
| Vivienne | ✅ complete: 6 endings | [routes/VIVIENNE.md](routes/VIVIENNE.md) |
| Rox | ✅ complete: 6 endings | [routes/ROX.md](routes/ROX.md) |
| Hannah | ✅ complete: 5 endings | [routes/HANNAH.md](routes/HANNAH.md) |
| Wren | ✅ complete: 5 endings | [routes/WREN.md](routes/WREN.md) |
| Remy | ✅ complete: 5 endings | [routes/REMY.md](routes/REMY.md) |

## The opening

The drive and prologue play on day 1. Danny's golden-hour invitation (`intro_evening`) waits for any evening: **Go see the town** plays the walk (`intro_walk`) at once and ends at the beach at Night; **Not tonight** keeps your place and time, and Danny asks again on a later evening (`intro_walk_invite`, at most once a day) while Main Street offers *Golden-hour walk* in the evening. The 11:14 light (`intro_night`) plays at bedtime after the walk and never starts Wren's countdown.

## Actions

`js/engine/actions.js` is the one definition of what the player can do right now (travel, approach someone who's here, a menu option, an activity offered here, a shift, applying, buying in this shop). The game screen offers and re-checks exactly these, and the test bot uses the same checks, reporting any failure as an invalid action.

## QA tools

See [qa/ROUTE_AUDIT.md](qa/ROUTE_AUDIT.md) and [qa/ROUND2_REPORT.md](qa/ROUND2_REPORT.md): `tools/audit.mjs` (story logic), `tools/reach.mjs` (all 47 endings from a controlled state), `tools/traces.mjs` (a reproducible fresh-game recipe for every ending, replayed by `tests/traces.test.mjs`), `tools/stress.mjs` (all pairs, both orders, plus groups; fails on any warning), `tools/autoplay.mjs` / `coverage.mjs` / `balance.mjs` (a player bot), plus `tests/` (Node unit tests and Playwright end-to-end checks). Checks that need a real phone, the deployed site or a person: [qa/OWNER_TEST_CHECKLIST.md](qa/OWNER_TEST_CHECKLIST.md). Visual review: [qa/VISUAL_REVIEW.md](qa/VISUAL_REVIEW.md).

## Roadmap

1. ~~**Character routes, one at a time**~~ ✅ All eight done: full dialogue (dozens of talk scenes per tier, events at each milestone, date scenes per venue, gift lines, endings), plus route-specific systems (Ivy's yandere stages, Rox's heists, Jules's game, etc.)
2. Group hangouts for polycules (raise harmony, unlock multi-partner scenes)
3. Random town events, holidays and seasons (fall chanterelles, winter storms)
4. Phone texting between partners
5. Sound & music
