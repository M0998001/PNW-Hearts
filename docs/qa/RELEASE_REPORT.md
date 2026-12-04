# PNW Hearts v1.0: release report

> **Superseded by Round 2:** see [ROUND3_REPORT.md](ROUND3_REPORT.md) for the current status, test evidence and release decision.

Branch `release/v1.0-qa`. Not merged or deployed; that is waiting for approval. **Second round (Dec 3):** Vivienne's CEO portrait was regenerated, romance pacing and money were slowed, and a Jules dead end was fixed (see below). 
## Completed work

| Brief item | Status | Notes |
|---|---|---|
| 1 Save migration and validation | ✅ | Confirmed the crash on an unknown job id, then fixed it. Every collection is validated and repaired on load. |
| 2 New-game overwrite protection | ✅ | Covers New Game, Continue and Load (title and in game). Options: keep a copy in a slot, export, continue, cancel. Occupied slots always ask. |
| 3 Complete backups | ✅ | Format 2 carries the save, endings, gallery, read history and settings. Import merges and never removes. Old formats still import. |
| 4 Bad-ending recovery | ✅ | Grace now covers every scene that can give the ending. All 12 bad-ending scenes have a hint and a first-recovery effect. Rox and Hannah could re-trigger immediately; fixed. |
| All 47 endings reachable | ✅ | `tools/reach.mjs`: 47/47, and every flag and meter they need is produced somewhere in the game. |
| 5 Gift energy | ✅ | Confirmed, then fixed. |
| 6 Free dates while in debt | ✅ | Confirmed, then fixed. |
| 7 Night dates | ✅ | Confirmed they were blocked, then fixed. Night labels added; 11 date lines reworded so they don't assume a time of day. |
| 8 Route activities count as time together | ✅ | Eight activities now carry `with`. |
| 9 A–E Opening continuity | ✅ | Bedtime light scene, golden-hour timing and location, Wren's callback. |
| 10 Rent wording | ✅ | Automatic Monday payment wording in dialogue, the Journal, Walt's NPC entry and the docs. |
| 11 Poly consent | ✅ | No gain from refusals, a 5-day wait, and openness earned through time together and honesty. |
| 12 Disclosure consistency | ✅ | Agreeing no longer discloses partners. `tell` records each named partner. Group agreements tell only the group. |
| 13 Group-ending integrity | ✅ | Every happy group ending requires `polyHealthy`, which now also requires affection 45+ and no jealousy crisis. Each partner's lines are gated by a check that you're dating them. |
| Route and cross-route audit | ✅ | Static audit is clean. 96 two-route stress runs: no crashes, invariant violations or warnings. |
| Economy review | ✅ | Measured; no tuning needed for v1.0 (see Remaining issues). Every job's top title is reachable. |
| 14 Skip read text | ✅ | |
| 15 Weekly planner | ✅ | In the Journal. |
| 16 CG gallery | ✅ | Title screen and Phone → System. |
| 17 Beginner's guide | ✅ | Danny's voice. |
| 18 Content warnings | ✅ | Spoiler-free. Checked against the dialogue. |
| 19 Full dialogue log | ✅ | 120 lines, one playthrough at a time. |
| 20 Offline artwork | ✅ | Implemented. The download itself is untested (see Testing). |
| 21 Strict art validation | ✅ | Already present; now locked in by a test. 379/379 files pass. |
| 22 Visual consistency report | ✅ | `docs/qa/VISUAL_REVIEW.md` |
| 23 Mobile presentation | ✅ | One real bug fixed: the System tab was off-screen at 320 px. |
| Accessibility | ✅ partial | Automated checks: names, tap targets, overflow, keyboard paths. See Testing. |
| Automated tests, docs, changelog | ✅ | |

## Additional findings (not in the brief)

1. **Talk farming:** repeated Talk gave affection every time. Fixed: once a day.
2. **Endings with two scenes** were only half-covered by grace. Fixed.
3. **Bad-ending loops:** Rox's heat and Hannah's collapse count re-fired the same ending right after recovery. Fixed.
4. **The ending effect modified shared scene data.** Fixed.
5. **Agreeing to an open relationship silently marked every partner as known.** Fixed (item 12).
6. **Remy and Hannah were still physically in town** after leaving. Remy's "home from LA" talk was a video call while he stood in front of you. Fixed.
7. **Small phones:** the System tab was unreachable without sideways scrolling. Fixed.
8. **Jules dead end** (second round): launched or missed, estranged from her parents and Spark above 15 left her story with no ending. Fixed with a recurring reconciliation scene.

## Files changed

- **Engine:** `js/engine/state.js`, `logic.js`, `romance.js`, `data.js`, plus new `collection.js` and `recovery.js`.
- **UI:** `js/ui/game.js`, `dialogue-ui.js`, `js/main.js`, plus new `backup-ui.js` and `extras.js`; `css/main.css`.
- **Data:**
  - `config.json`, `activities.json`, `locations.json`, `npcs.json`
  - `characters/remy.json`, `characters/hannah.json`
  - dialogue: `_story`, and the Wren, Rox, Hannah, Ivy, Bree, Jules, Remy and Vivienne files
  - new `guide.json` and `content_warnings.json`
- **Tools:**
  - `check.mjs`, `artqa.mjs`
  - new `audit.mjs`, `reach.mjs`, `autoplay.mjs`, `coverage.mjs`, `stress.mjs`
- **Tests:** 10 Node test files (40 tests) and 5 Playwright scripts.
- **Docs:** README, DESIGN, WRITING_GUIDE, all 8 route docs, CHANGELOG, plus `docs/qa/`. `sw.js` and `art/manifest.json` were regenerated.

## Testing results

What was actually run:
- **Data checks:** `node tools/check.mjs --strict` passes: 773 scenes, 47 endings, 382/382 images decoded.
- **Unit tests:** `node --test tests/*.test.mjs`: 44 pass (second round adds pacing, scaling and Jules reconciliation tests).
- **End-to-end:** all five scripts pass in headless Chromium (saves, recovery, opening, extras, mobile at 320×568 and 390×844 with large text).
- **Reachability:** 47/47 endings.
- **Bot play:**
  - First round: 800 single-route runs across five play styles; 40/47 endings came up in random play, and the 4 neglect endings also appear with sustained neglect. 96 two-route stress runs: clean.
  - Second round, after the pacing and economy changes: 640 coverage runs (40/47, middle endings far more common), 72 two-route stress runs (clean), pacing and work-per-week measurements. All five browser checks still pass.
  - 256 economy runs: no debt in any style.
- **Visual review:** contact sheets of all images, plus in-game screenshots at phone sizes.

What was **not** done:
- No physical iPhone or Android device testing, and no iOS Safari or installed-PWA testing.
- No VoiceOver/TalkBack pass.
- No complete human playthrough of any route; "playthroughs" here are the bot's.
- The offline artwork download was not run against a deployed https build.
- No service-worker update test on a real device.

## Remaining issues

1. ~~Pacing is fast~~ **Slowed** (second round, as requested). Dating around day 10–11, routes take about a month, and middle endings appear in ordinary play. All values are in `data/config.json` (`affection.gainScale`, `pacing`) if they need more tuning after a human playtest.
2. ~~The economy is generous~~ **Tightened** (second round). $600 start, lower pay, and about 24% more work for the same lifestyle. Heavy grinders still build savings, with about $15k of furniture, outfits and gifts to spend it on.
3. ~~Vivienne's `ceo` portrait~~ **Regenerated** (second round).
4. **Group endings are harder** when you split your time between two people (bot: about 1 in 6 two-partner runs, was about 2 in 5). This is the intended cost of slower pacing; worth checking in a human playtest.
5. **Staying "just friends"** without taking the friendship option at a route's key moment gives no ending (the route stays open as free play). Same before this round.
6. **Device-level checks** still to do (see Testing).

## Artwork requests

| File | Request |
|---|---|
| `art/characters/vivienne/ceo.png` | **Done:** regenerated in ChatGPT as a direct edit of `neutral.png`, cut out and checked. |
| `art/characters/vivienne/gala.png` | Optional: hair slightly cooler or more platinum. |

## Release recommendation

**Ready as a release candidate, not yet for release.** All P0 and P1 items are done and covered by automated tests, and nothing blocking showed up in automated or bot testing.

Before tagging v1.0:
1. Approve and merge this branch.
2. Do a short hands-on pass on a real iPhone: install to the home screen, play the opening, check a save/load and a backup round trip, and try VoiceOver on a dialogue scene.
3. Playtest the new pacing and economy by hand for a week or two of in-game time, and adjust `gainScale`, `meterGainScale` or pay if it feels too slow.
