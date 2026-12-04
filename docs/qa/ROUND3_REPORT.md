# PNW Hearts v1.0: Round 3 report (final release corrections)

**Branch:** `release/v1.0-qa` · **PR:** https://github.com/M0998001/PNW-Hearts/pull/22 (open; not merged or deployed)

**Reviewed starting commit:** `85e566c`. **Verified commit:** `18590cd`. Later commits change only documentation and the regenerated service-worker version.

Every finding was reproduced before it was fixed, and each regression test was run against the old code first, where it failed.

## 1. Change summary

| # | Finding | Status | Commit | Reproduction → fix |
|---|---|---|---|---|
| 1 | Preservation could overwrite the slot being loaded | **Fixed** | `3f8d0a7` | **Reproduced:** with slots 1–3 occupied, loading slot 1/2/3 offered all three slots as places to keep the autosave (`test_preserve_full.py` failed on the old code). **Fix:** the slot picker excludes the target (shown disabled with "the save you are loading") and can never return it; the empty-slot shortcut skips it; after copying, the target's stored text must be byte-identical or nothing loads. |
| 2 | Downloads didn't verify image bytes; the worker could serve stale art | **Fixed** | `dfd7786` | **Reproduced:** the service worker answers art cache-first and ignored the download's cache mode. With the network unreachable, the old downloader reported success and marked a stale cached image current. **Fix:** explicit downloads use `?pnwh-dl=<hash>`, which the worker passes to the network; the bytes are SHA-256 hashed and compared with the manifest before they're stored; on a mismatch the existing valid copy and its index entry are kept and the file is reported. |
| 3 | Status trusted the index; management needed a connection | **Fixed** | `dfd7786` | **Reproduced:** deleting a cached image still showed "complete", and the sheet couldn't open offline. **Fix:** status reads the cache's actual entries (complete / outdated / partial / none / unverifiable). The last fetched art list is kept in the art cache, so the sheet opens offline (Download disabled, Remove works). Removal deletes only the art cache; saves and collection progress are untouched (tested). |
| 4 | Quit claimed progress was autosaved | **Fixed** | `e6c0d1c` | **Reproduced:** the Quit confirmation always said "Your progress is autosaved" without saving; returning to the title after an ending ignored a failed save. **Fix:** confirm ("will be saved first") → save → leave. On failure: "Your progress wasn't saved" with Try saving again / Export a backup file / Cancel / Quit without saving (confirmed a second time). `saveGame` now reads the save back, so silently failing storage also counts as a failure. |
| 5 | Simulated actions skipped the interface's availability checks | **Fixed** | `18590cd` | **Reproduced by inspection** (actions the game screen can't do): direct `location` writes; approaching someone using a location computed before automatic scenes ran (those scenes can move the clock); interacting after a date moved time; calling `R.disclose` and `L.advance` directly (the screen has no "wait"); ignoring whether activities, shifts and purchases were allowed. **Fix:** `js/engine/actions.js` holds the shared checks (travel, approach, menu options, activities offered here, shifts, applying, shop purchases), written from the game screen's own Here view. The screen re-checks them on every tap; the bot decides with them against the current state, re-checks after travel, scenes and dates, idles as a player can (nap or sleep), and reports any failure as `invalid-action`, which fails stress runs, traces and tests. |

**Not a defect.** No finding in the brief proved to be a non-issue. One related observation: before the fix, the old bot's results (endings and pacing figures from Rounds 1–2) were measured with those loose actions. The numbers below supersede them.

## 2. Test evidence

All runs used a Linux workspace with Node and headless Chromium (Playwright), on commit `18590cd`. **Gameplay** means the bot playing from a fresh game through the real engine under the strict action rules; **synthetic** means a constructed state; **browser** means the real UI in headless Chromium (not a phone).

| Command | Result | Kind |
|---|---|---|
| `node tools/check.mjs --strict` | All data valid. Strict art QA: 382 required (379 game art + 3 UI), 382 present, 382 decoded and checked. 775 scenes, 47 endings. | data |
| `node tools/audit.mjs` | No issues found. | static |
| `node tools/reach.mjs` | 47/47 endings fire from a state satisfying their trigger, and every requirement is produced in game. | synthetic |
| `node --test tests/*.test.mjs` | **124 tests: 124 pass, 0 fail, 0 skipped.** Includes replaying all 47 ending recipes with zero invalid actions, warnings or guards, plus a test that an action the screen wouldn't offer is reported as invalid. | mixed |
| `node tools/traces.mjs --budget 900 --write` | **47/47** endings have a clean fresh-game recipe under the strict rules (all found again, because the bot's behavior changed). Hard to find: Remy's Muse (377 search tries, day 147, deliberate friend play), Vivienne's Plus One (219 tries, friend play), Rox's Night Shift (94). | gameplay |
| `node tools/stress.mjs --seeds 2 --days 120` | **124 scenarios** (all 28 unordered pairs × both orders × 2 seeds, plus 12 three-person runs). 0 crashes, 0 invariant failures, 0 unexpected warnings, errors, invalid actions or guards. **Exit 0.** Both people of a pair dating at the end: 38/112. Group endings: 28, informed consent checked each time. | gameplay |
| `tests/e2e/*.py` (12 scripts) | All passed: `test_art_verify` (new), `test_extras`, `test_import`, `test_mobile`, `test_offline_art`, `test_opening`, `test_planner`, `test_preserve`, `test_preserve_full` (new), `test_quit` (new), `test_recovery`, `test_saves`. | browser |

`test_art_verify` runs with the service worker active and covers: a genuine replacement of a stale cached image, an unreachable update, a corrupted update (the old copy is kept), a deleted cache entry, and offline inspection and removal. It passed three times in a row. `test_quit` simulates full, unavailable and silently failing storage.

## 3. Remaining limitations and unresolved checks

- **Not performed:** a physical iPhone or Android, VoiceOver/TalkBack, the installed app, offline use on the deployed HTTPS site, service-worker updates on a device, and human gameplay. These are all in `docs/qa/OWNER_TEST_CHECKLIST.md`, which now also covers offline artwork management (A5b) and quitting with storage blocked (A6b). Browser testing here was simulated in headless Chromium.
- **Visual checks:** screenshots were reviewed by Claude, which built the UI. That isn't independent verification.
- **Balance (not tuned, per scope):** under strict rules, Remy's Muse and Vivienne's Plus One are rare even with deliberate friend play. Bree's Riptide rate, rent pressure (the bot never goes into debt) and two-person play remain questions for human playtesting.
- **Optional, not done:** automatic dialogue advancement, friendship epilogues, atmospheric audio.
- **Unreached endings:** none.

## 4. Release decision

**Automated verification has passed; ready for owner testing, not yet for release.** Per the brief, development stops here. The remaining blockers are the owner checks: the iPhone installed-app, offline and update checks (A1–A7), a VoiceOver pass (A8) and at least one human playthrough (D1). Do not merge or deploy without owner approval.
