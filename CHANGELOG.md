# Changelog

## v1.0.1

- **Hide the text box.** A Hide button (or the H key) during scenes tucks the text box away so you can see the characters and backgrounds. Tap anywhere, or press any key, to bring it back. Doing that never advances a line or makes a choice. Hiding also pauses Skip.
- **Hannah's outfit matches her art.** Her first meeting described her in scrubs while her portrait shows a sundress and cardigan. The text now matches the picture. One "just got off shift" line now uses her scrubs portrait. A test keeps the two in step.

## v1.0.0, Round 3 release corrections (same branch)

Final stability pass. Each issue was reproduced before it was fixed; see `docs/qa/ROUND3_REPORT.md`.
- **Your chosen save stays safe.** When every slot is full, keeping a copy of the autosave can no longer overwrite the save you're loading. That slot is shown but can't be picked.
- **Artwork downloads are verified.** Each downloaded image is checked against the art list before it's used. A stale copy held by the offline cache can't be marked current. If an update doesn't match, the copy you already had is kept.
- **Offline artwork status is honest.** The status checks what's really saved: all saved, out of date, partly saved, none, or can't be checked. It works offline, using the last art list this device downloaded, and you can remove saved artwork without a connection. Your saves and progress are never touched.
- **Quitting never loses progress silently.** Quit saves first. If the save fails, you can try again, export a backup, cancel, or quit without saving (which asks again). It never says progress was saved when it wasn't.
- **Test bot plays by the game's rules.** The test bot now uses the same action rules as the game screen (`js/engine/actions.js`), which also re-checks every tap. All 47 ending recipes were found again and replay under those rules.

## v1.0.0, Round 2 fixes (same branch)

Fixes from the Round 2 brief. Each issue was reproduced before it was fixed; see `docs/qa/ROUND2_REPORT.md`.

### Saves and backups
- **A newer autosave can't be replaced silently.** Loading an older save of the same playthrough used to skip the "keep your game?" question. Saves are now compared by content. The same full choice (keep a copy / export / continue / cancel) appears on the title screen, for New Game and in game, and the save you're loading is checked before anything is replaced.
- **Saves come back exactly as they were.** Two small gaps found by real play are fixed: new job records missed a field, and queued scenes missed theirs.
- **Read history follows the words, not the line number.** Edited or newly inserted lines now count as unread. Older read history can't prove what was read, so it's dropped.
- **Imports explain before writing.** Importing a backup shows a summary first, with Import save and collection / Collection only / Cancel. It checks everything against the game, uses the game's own ending names, and adds nothing if storage fails partway.

### Art and offline
- **Offline artwork download rebuilt.** Missing files (404s) count as failures, and Stop/Retry keep finished files. Outdated copies are spotted and replaced, and it only says "all saved" when every image is verified. You can see what's saved, check the space, and remove saved artwork.
- **Images retry after reconnecting.** An image that failed while offline loads once you're back online, without restarting. The gallery viewer explains when an illustration isn't saved on the device.
- **The art list is never cached.** The service worker no longer caches `art/manifest.json`, which could hide updated images.

### Story and play
- **The golden-hour walk can wait.** Danny's invitation now has "Not tonight". He asks again on a later evening, and Main Street offers the walk until you take it.
- **Conversations no longer get stuck.** After each route's big decision (Remy in LA, Wren's chapbook, Vivienne's vote and others), every Talk used to replay the same scene forever. Those scenes now play once.
- **Remy's Muse is reachable again.** His "go to LA" check now matches the slower pace.
- **Agreeing isn't knowing.** A character who agrees to an open relationship isn't told who else you're seeing unless that person was named.
- **Group endings wait until everyone's in town.** They now wait for a day when everyone is actually in Echo Bay (not Hannah's Portland days or Remy's LA weekdays).
- **Second chances can't be skipped past.** No path can bring a recovered bad ending straight back during its second-chance window.
- **The Log clears on rollback.** It now clears on any load or recovery, so lines from an abandoned timeline don't show.

### Interface
- **Journal and planner.** They now agree with the game on rent: move-in day, paid or bounced this morning, what you owe, and the next payment. They also show where people really are each day, grouped like "Mon–Wed: out of town", and the planner sorts each day into Money / Work / Story.
- **Repeat late rent gets its own notice.** Late rent after the first time now gets its own message.
- **Night dates.** Only dates away from home warn about less sleep.
- **Gallery viewer.** It now fits small phones.

### Tools and tests
- **Stress tool.** It now sees every warning and error, covers all 28 pairs in both orders plus three-person groups, and fails the run on any problem.
- **Ending traces.** Every ending has a reproducible fresh-game recipe (`tools/traces.mjs`).
- **Balance tool.** `tools/balance.mjs` compares play styles.
- **Strict art check.** It fails on any missing or wrongly cased file, including the interface art.
- **Owner checklist.** Real-device, deployed-site and human-play checks are listed in `docs/qa/OWNER_TEST_CHECKLIST.md`.

## v1.0.0 (release candidate, branch `release/v1.0-qa`)

Takes the content-complete game to a reliable v1.0, following the implementation brief. Characters, endings, architecture and save compatibility are unchanged: saves from earlier versions load and are repaired if needed.

### Saves and backups
- **Safe loading.** Every save is validated and repaired on load. Unknown jobs, items, outfits, furniture, characters and queued scenes are dropped, values are clamped, and job counts are capped. A save with an unknown job id used to crash on load.
- **Overwrite protection.** Starting a new game, continuing or loading a different playthrough while the autosave holds unsaved progress now offers to keep a copy in a slot, export a backup, continue anyway or cancel. Overwriting an occupied slot always asks first.
- **Complete backups.** Exports (format 2) now include found endings, unlocked gallery images, read-text history and settings.
  - Imports merge that progress (they only ever add), let you choose the slot, and ask before applying settings.
  - Older backup files still import.

### Bad endings
- **A fair second chance.** After a bad ending, no scene that can give that ending fires for 2 days; previously only one of the two scenes behind some endings was covered.
  - Each bad ending now has a recovery hint, shown as a toast and as a "Second chance" card in the Journal.
  - On the first recovery, the state moves one step away from the trigger. This fixes Rox's heat and Hannah's collapse count re-triggering the same ending as soon as grace ended.
- The ending effect no longer modifies shared scene data.
- All 47 endings are proven reachable (`tools/reach.mjs`).

### Gameplay
- **Gifts cost energy** and need enough of it.
- **Free date venues work while you're in debt.**
- **Night dates** at any open venue, with night names for locations that have them.
- **Time together counts.** Activities done with someone (helping at the surf shack, writing with Wren, …) count as seeing them, so partners don't drift while you spend time with them. These activities are unavailable while that person is away.
- **Talk is once a day per person.** A bot found that repeated talking farmed affection.
- **Rent wording:** rent is described everywhere as Walt's automatic Monday-morning payment.

### Opening
- The 11:14 light now plays as you lie awake at bedtime. It no longer moves you home or expires.
- The golden-hour walk plays on the first evening and leaves you at the beach where it ends.
- Lines that assumed a time of day or "your very first night" were reworded.

### Relationships
- **Consent is earned, not worn down.** Asking someone to open the relationship and being told no no longer raises their openness. It costs a little affection, and you wait 5 days before asking again. Openness grows from time spent together (+1 a day) and from honesty (+1 more if they know about everyone else).
- **Disclosure is explicit.** Agreeing to an open relationship no longer tells someone about every partner. Naming a partner in conversation records that you told them. A group agreement tells only that group.
- **Group endings** also require every partner to still be close and not in a jealousy crisis.
- **Long distance.** After Remy moves to LA he's home only on weekends. After Hannah's Portland residency starts she's away Monday to Wednesday. Remy's first "back from LA" talk is now in person, not a video call.

### Pacing and economy
- **Slower romance.** Affection gains are halved (`affection.gainScale` 0.5). Each person moves their story forward at most once a day through ordinary events; crises, deadlines and endings are never held back. Each route's main "good" meter grows at 0.75×.
  - A dedicated player now starts dating around days 10–11 instead of 5–6, and a route takes about a month.
  - Middle-of-the-road endings come up in ordinary play.
- **Tighter money.** You start with $600 (was $800). Entry-level pay is about 10% lower and senior pay about 20% lower, so rent costs about 5½ shifts a week instead of 4½.
- **Jules dead end fixed.** A launched (or missed) Jules who stayed estranged from her parents had no ending. Her mother now reaches out after the festival, and helping Jules answer leads to Co-op Mode.

### Art
- Vivienne's CEO portrait was regenerated to match her other poses (it had shown an older, silver-haired woman).

### Quality of life
- **Skip** (button or S): fast-forwards text you've read in any playthrough and stops at new text and choices. A setting makes it skip new text too.
- **Dialogue log** shows the whole retained history (120 lines) and starts fresh for each playthrough.
- **CG gallery:** illustrations unlock as you see them, on the title screen and in Phone → System.
- **Weekly planner** in the Journal: the next seven days (rent, shifts, deadlines) and the routines of people you've met.
- **Beginner's guide** from Danny, and **spoiler-free content notes** shown before your first new game. Both are available any time.
- **Offline artwork download** (Settings): saves all 382 images on the device with progress and cancel.
- **Small phones:** at 320–359 px the Phone tabs wrap to two rows, so System is no longer off-screen.

### Tools and tests (developers)
- Node unit tests: `node --test tests/*.test.mjs`. Playwright end-to-end checks: `tests/e2e/`.
- `tools/audit.mjs`: story-logic audit.
- `tools/reach.mjs`: ending reachability.
- `tools/autoplay.mjs`, `coverage.mjs` and `stress.mjs`: a player bot for pacing, economy and two-route stress testing.
- `check.mjs` validates `recover` blocks, the guide and content notes, and records the total art size. Strict art QA is now covered by a test.
- Docs: `docs/qa/ROUTE_AUDIT.md` and `docs/qa/VISUAL_REVIEW.md`; `DESIGN.md`, `WRITING_GUIDE.md`, the route docs and the README are updated.
