# Route and cross-route audit (v1.0 QA)

Tools (all run the real engine and data in Node):

| Tool | What it checks |
|---|---|
| `node tools/check.mjs --strict` | Data schema: ids, references, effects, pools, art paths |
| `node tools/audit.mjs` | Story logic: flags required but never set, counters required to rise that never rise, deadlines never set, jumps to missing labels, self-contradicting triggers, permanent absences outside endings (also run by `tests/audit.test.mjs`) |
| `node tools/reach.mjs` | Every ending: solves its trigger into a state, then searches the scene's choices; also checks that the game produces every flag and meter the trigger needs. **47/47** |
| `node tools/autoplay.mjs` | A simple player bot. Styles: `romance`, `casual`, `career`, `friend` (never flirts or dates), `neglect` (starts a route, then stays away: `neglectFrom`, `neglectRate`, `neglectAfterFlag`) |
| `node tools/coverage.mjs N` | Which endings ordinary random play reaches (N seeds × 8 characters × 5 play styles) |
| `node tools/stress.mjs N` | Pursues two people at once in 12 pairings, both orders; checks state invariants daily (polyOK only while dating, valid `knows`, finite meters, exclusivity, save round-trip) |

## Results (December 2026)

- `audit.mjs`: no issues (295 flags set, 160 required, 33 counters).
- `stress.mjs 4`: 96 two-route runs, **0 crashes, 0 invariant violations, 0 engine warnings**.
- `coverage.mjs 20` (800 runs): 40 of 47 endings came up in random play. With targeted play (sustained abandonment after a route's crisis begins), the four "neglect" bad endings also appear: Wren's Still Life, Remy's Plain Clothes, Hannah's Burnout and Jules's Game Over.
- Endings that random play does not hit, all shown reachable by `reach.mjs`:
  - `vivienne_hostile_takeover` and `ivy_wildflower_meadow`: need a specific choice in a key scene (taking the CEO seat; Ivy's group path).
  - `remy_muse`: friend path plus going to LA.
  - `rox_night_shift` and `vivienne_gilded`: the "lukewarm" endings. They only fire when the relationship's meter is middling, and an attentive player's meters are already full (see pacing).

## Findings

1. **Pacing was fast. Slowed in v1.0** (see DESIGN.md › Pacing): dating around day 10–11 instead of 5–6 for a dedicated player, and routes take about a month. The original finding: An attentive player meets someone on day 2, reaches the pre-dating cap of 70 affection by day 4–5, is dating by day 6–7, and has every route meter at 100 by about day 8. Story events supply most of the gain, since talk, flirt and gift are each once a day. As a result:
   - Middle-of-the-road endings (night shift, gilded, low tide) are rare for engaged players.
   - Bad endings need the player to start a route and then walk away for weeks; moderate neglect (showing up every other day) still ends well.

   If slower romance is wanted, the levers are event affection values and `capUntilDating`; it is a tuning decision for the designer.
2. **Talk farming (fixed earlier in this branch):** Talk now gives affection once a day.
3. **Bad-ending traps (fixed):** Rox's heat and Hannah's collapse count re-fired the same bad ending after recovery; recovery now lowers them on the first recovery.
4. **Consent and disclosure (fixed):** see the changelog.
5. **Long-distance schedules (fixed):** Remy and Hannah are away on the days they would be away.

## Pacing and economy pass (v1.0, second round)

- **Settings:** `affection.gainScale` 0.5, one ordinary story event per person per day, good route meters grow at 0.75×. Start money is $600 (was $800); entry pay is about 10% lower and senior pay about 20% lower.
- **Bot results:**
  - Dedicated romance: dating around day 10–11, ending around day 30–35 (was day 6 and day 27).
  - Rent costs 5.6 shifts a week (was 4.6).
  - The bot never falls into debt, since it works when it's short.
- **Coverage:** 40/47 endings come up in random play (`coverage.mjs 16`, 640 runs). Middle and bad endings come up far more often than before (600-run baseline → now): Gilded 0 → 5, Doing Time 2 → 12, Afterimage 1 → 8, Stay 1 → 8, Plain Clothes 0 → 3, Early Access 4 → 11. 47/47 are reachable. Two-route stress runs: no crashes or violations.
- **New dead end found and fixed:** Jules, with her game launched or missed, estranged from her parents and Spark above 15, had no ending at all. This also happened before the pacing change. A new recurring scene, `jules_ev_reconcile`, lets her reach out, which leads to Co-op Mode. It returns every 5 days until she does.
- **Known (not a bug):** a player who stays "just friends" but never takes the friendship option at a route's key moment gets no ending. That route stays open as free play. This was the same before these changes.
- **Group endings** are rarer when you split your time between two people. The bot reaches one in about 1 in 6 two-partner runs (was about 2 in 5). This is the intended cost of pacing; players pursuing a polycule should see both people most days.
