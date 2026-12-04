# PNW Hearts v1.0: Round 2 report

> **Superseded by Round 3:** see [ROUND3_REPORT.md](ROUND3_REPORT.md) for the final status, test evidence and release decision.

**Branch:** `release/v1.0-qa` · **PR:** https://github.com/M0998001/PNW-Hearts/pull/22 · not merged or deployed (waiting for approval).

**Starting point:** reviewed commit `3163509`. **Final commit:** stated in the PR description. Every issue was reproduced (in code, a test or a bot run) before it was fixed. Where a regression test was written, it fails on the previous code; this was checked explicitly for item 1.

## 1. Change summary

| # | Item | Status | Commit(s) | What changed and why |
|---|---|---|---|---|
| 1 | Same-playthrough autosave loss | **Implemented** | `fd0766a` | Confirmed: title Load passed only the playthrough id, so a Day 12 save of the same run silently replaced a Day 25 autosave, and "already kept" trusted pid+revision. Saves are now compared by content (`snapshotOf`: state hash ignoring the autosave counter). One `safeLoad()` path is used by title Continue/Load, New Game and in-game Load: validate the target → flush in-game progress → Keep a copy / Export / Continue without keeping / Cancel. A failed copy is reported and nothing is replaced. |
| 2 | Save round-trip integrity | **Implemented** | `fd0766a` | `tests/roundtrip.mjs` deep-diffs a save before and after loading and names the changed field. Real play exposed two lossy spots, fixed at the source: new jobs lacked `lastShiftSlot`, and queued scenes lacked `vars`. Covers exclusive relationships, fractional meters, disclosures, the queue, jobs and backups; the only documented normalization is `pendingEnding` being cleared. |
| 3 | Stress warnings swallowed | **Implemented** | `59c2e1b` | Confirmed: `quiet()` silenced `console.warn` inside every bot run. New `captureIssues()`/`report()` record warnings, errors, choices with no open option, step/chain limits and loop guards, with scene, seed and day; loggers are restored when nested. `stress.mjs` exits 1 on any unexpected issue, and an injected warning is a regression test. |
| 4 | Pair coverage | **Implemented** | `59c2e1b` | All 28 unordered pairs × both orders × 2 seeds, plus 6 three-person groups (Ivy; Bree/Jules + outsider; Hannah/Rox/Remy; two long-distance partners; …). Reports who was actually dating or open at the end, and checks consent, impossible meetings, exact save round trips and group-ending consent every simulated day. |
| 5 | Natural ending evidence | **Implemented** | `59c2e1b`, `2d964c7` | `tools/traces.mjs` finds a deterministic fresh-game recipe for each ending (no injected flags, meters or affection); `tests/traces.test.mjs` replays all 47. Searching for these found the two real defects in the next row. |
| (5) | Talk starvation; Remy's Muse | **Implemented** | `dfb4130` | **New defects.** (a) 16 one-off "after the decision" talks were repeatable at priority 1, so every Talk replayed the same vignette forever (blocking all other conversation, and farming Spark and Self-belief). They now play once; Ivy's mending and spurned talks are deliberately recurring and labeled; `audit.mjs` flags the pattern. (b) The round-1 0.75× meter pace made Remy's show-night "go to LA" check (Seen 50) unreachable for friends, so Muse was unreachable. The threshold is scaled to 40. |
| 6 | Strict art: missing files | **Implemented** | `d4b45e7`, `9c11588` | Confirmed: strict mode skipped missing non-UI files. `strictArt()` requires every path (379 game art + 3 UI) with exact casing, decoding and spec; logo and title background now have specs; missing `sharp` is an error. Tests: a fixture (missing UI file, case mismatch) and a CLI run on a repo copy that must exit 1. `9c11588` fixed that test writing through hard links into generated files. |
| 7 | Offline download reliability | **Implemented** | `1a0a18b`, `2d964c7` | 404s count as failures; cache-open and quota errors are handled; Stop aborts in-flight requests and keeps finished files; per-file hashes spot stale copies; success only when every file is verified; status, storage estimate, Retry and artwork-only Remove. `2d964c7`: the service worker cached `art/manifest.json` like an image, which could hide updated art (found by a flaky test); it's now always fetched. |
| 8 | Art retry after reconnecting | **Implemented** | `1a0a18b` | Remembered art failures clear on `online` and after a download; the screen and the current dialogue portrait redraw (bounded to those events). The CG viewer explains an unavailable illustration. |
| 9 | Planner and rent | **Implemented** | `68a37ee` | `L.routineRow()` is the one schedule resolver (overrides, named days, alternatives); the planner showed Hannah in town on her Portland days. `L.rentInfo()` covers move-in day, paid or bounced this morning, owed and next due. The planner groups each day into Money/Work/Story. Walt's talk stays one-time; later late weeks get their own notice. |
| 10 | Log after rollback | **Implemented** | `7b837c2` | The Log clears on every load and on bad-ending recovery, even within the same playthrough. |
| 11 | Read history | **Implemented** | `94a2994` | Fingerprint of speaker + exact text shown; inserted, edited or differently rendered lines are unread. Legacy step indexes are dropped (they existed only on this unreleased branch). |
| 12 | Import safety | **Implemented** | `94a2994` | Validate everything first → summary → Import save and collection / Collection only / Cancel. Canonical ending metadata, unknown and malformed entries rejected and counted, all-or-nothing merge with rollback, failures never reported as success. |
| 13 | Grace bypasses | **Implemented** (defensive) | `4aa7309` | No current data used `force`, but `queueStatus()` let forced entries skip grace and `resolveScene()` skipped eligibility. Both now honor grace, and the ending effect itself is held during grace. Tests cover every bad-ending scene and its alternates. |
| 14 | Consent defaults; remote groups | **Implemented** | `2db5e54`, `c962139` | Confirmed: `setPolyOK` disclosed everyone by default, and a dialogue `"polyOK": true` used it. The default is now nobody (`tell: [ids]`). Ivy's confrontation agreement tells her only about `$other`. Group endings wait for a day everyone is in town (`L.outOfTown`) unless written as `"remote"`. `reach.mjs` now tries each weekday. |
| 15 | Deferrable walk | **Implemented** | `ced99c6`, `b547c70` | Go now or "Not tonight"; Danny asks again on a later evening; Main Street offers the walk; old saves keep the lighthouse and never replay the walk. Meeting Wren first doesn't start her countdown. |
| 16 | Night-date messaging | **Implemented** | `7e1aee9` | Only away-from-home venues show "Less sleep"; the roll-over note matches where you are. Test: home vs. away sleep recovery, and free dates while in debt. |
| 17 | UI polish | **Implemented** | `7e1aee9`, `68a37ee`, `1a0a18b` | The CG viewer fits 320×568 and explains missing images; the planner has a clear hierarchy. Optional auto-advance: **deferred** (not started). |
| 07 | Route verification and balance | **Measured, not tuned** | `2d964c7`, `b547c70` | See section 2 and the balance table. As the brief asks, no further tuning before human play. |
| 08 | Final verification | **Done except owner checks** | `fd32173` | See section 2. Owner checks: `docs/qa/OWNER_TEST_CHECKLIST.md`. |

**Intermediate commits.** `ced99c6`–`7e1aee9` were committed while the ending-trace fixture was stale (the opening change moved trace days). It was regenerated in `2d964c7`, and all later commits pass.

## 2. Test evidence

Everything below ran in a Linux workspace with Node and headless Chromium (Playwright). **Synthetic** means a constructed state; **gameplay** means the bot playing from a fresh game through the real engine.

| Command | Result | Kind |
|---|---|---|
| `node tools/check.mjs --strict` | All data valid. Strict art: 382 required (379 game + 3 UI), 382 present, 382 decoded and checked. | data |
| `node tools/audit.mjs` | No issues (includes the new starvation rule; it catches the Remy case when `once` is removed). | static |
| `node tools/reach.mjs` | 47/47 endings fire from a state that satisfies their trigger, and every requirement is produced in game. | synthetic |
| `node --test tests/*.test.mjs` | **123 tests: 123 pass, 0 fail, 0 skipped** (final run on `fd32173`). | mixed |
| `tests/traces.test.mjs` (inside the run above) | **47/47** endings replay from fresh-game recipes, on the recorded day. Ordinary styles reach 45; Ivy's Evergreen and Remy's Muse need the deliberate "aim" player. | gameplay |
| `node tools/stress.mjs --seeds 2 --days 120` | 124 scenarios (28 pairs × 2 orders × 2 seeds + 12 three-person runs; seeds `1000k+31·len(a)+len(b)` and `5000k+len`). **0 crashes, 0 invariant failures, 0 unexpected warnings/errors/guards, exit 0.** Both people of a pair dating at the end: 45/112; group endings: 28 (consent checked each time). | gameplay |
| `node tools/coverage.mjs 16` | Random play (640 runs, 5 styles) reached 42/47. Not hit at random: Bree's Cottage, Vivienne's Hostile Takeover, Rox's Night Shift, Wren's Still Life, Remy's Muse. All five have traces. 41 runs had no ending by day 150, almost all "friend" or "neglect" bots that never take the friendship option, which leaves that route open as free play. | gameplay |
| `node tools/balance.mjs 4 120` | See the table below. | gameplay |
| `tests/e2e/*.py` (9 scripts) | `test_extras`, `test_import`, `test_mobile`, `test_offline_art`, `test_opening`, `test_planner`, `test_preserve`, `test_recovery`, `test_saves`: all passed in the final run on `fd32173`. `test_offline_art` failed once before the service-worker fix, then passed 3/3. | browser |

**Balance** (bot; it works whenever money runs low, so it never goes into debt):

| style | good | neutral | bad | none | ending day (median) | shifts/week | days with the target |
|---|---|---|---|---|---|---|---|
| romance | 19 | 8 | 5 | 0 | 32 | 5.7 | 91% |
| casual | 24 | 7 | 1 | 0 | 34 | 5.4 | 79% |
| career | 7 | 0 | 4 | 21 | 43 | 20.9 | 29% |
| two partners | 22 | 7 | 3 | 0 | 42 | 5.5 | 58% |
| sloppy (skips about a third) | 19 | 7 | 5 | 1 | 32 | 5.8 | 84% |

**Route notes from the evidence:**
- **Ivy:** mending endings reached naturally (Perennial, Meadow, Evergreen).
- **Bree:** Riptide, her bad ending, comes up in about a third of bot runs (the bot rarely helps at the shack). It's the same rate as before pacing.
- **Jules:** reconciliation after both a launch and a miss is tested.
- **Vivienne:** all six endings have traces.
- **Rox:** the bad-ending recovery is tested.
- **Wren:** meeting her before the lighthouse is tested.
- **Hannah:** Mon–Wed away is tested in the engine and the UI.
- **Remy:** Seen keeps growing after LA (starvation fix), and his group participation waits for weekends.

## 3. Unresolved checks

- **Not run (need a real device, the deployed site or a person):** every item in `docs/qa/OWNER_TEST_CHECKLIST.md`. That covers iPhone Safari as an installed app, Android Chrome, VoiceOver/TalkBack, offline art on the deployed HTTPS build, service-worker updates on a device, and human playthroughs of the pacing and economy.
- **Visual checks:** screenshots at 320×568 and 390×844 (headless Chromium) of the planner, Journal, artwork sheet and CG viewer were looked at by Claude, the same agent that built them. That isn't independent visual verification.
- **Balance questions for human play:**
  - Bree's Riptide rate.
  - Whether rent ever feels tight; no bot style ever went into debt.
  - How hard it is to juggle two people; the bot ends up dating both in about 40% of pair runs.
  - Friend-only runs that end with no ending.
- **Deferred:** optional auto-advance (item 17, marked optional).
- **Unreached endings:** none. All 47 have natural-play traces. Five are rare in random play (listed above).

## 4. Release decision

**Not ready to release yet, but ready for owner testing.** The code-side blockers from the brief are fixed and covered by automated tests. The remaining blockers are the owner checks:
1. The installed-app, offline and update checks on a real iPhone (checklist A1–A7).
2. A VoiceOver pass (A8).
3. At least one human playthrough of the new pacing (D1).

If those pass, the branch can be approved and merged.
