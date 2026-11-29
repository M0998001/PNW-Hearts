# Collaboration: Claude × ChatGPT

| | Claude | ChatGPT |
|---|---|---|
| Owns | Game systems (`js/`), data (`data/`), dialogue writing, docs, `tools/` | Art (`art/`), visual styling (`css/`), aesthetic review |
| Reviews | Art against character descriptions & pose lists | Claude's writing and systems for consistency, tone, and fun |

## Handoff loop

1. **Claude** adds or changes content, runs `node tools/check.mjs`, and commits. Any new pose, location, or item appears in `docs/ART_MANIFEST.md` as ⬜.
2. **ChatGPT** reads `docs/ART_MANIFEST.md` + `docs/ART_STYLE.md`, produces images at the exact listed paths, and commits them. Re-running the check flips them to ✅.
3. **ChatGPT** reviews the newest dialogue (in `data/dialogue/<id>.json`) and leaves notes as GitHub PR comments or in `docs/REVIEW_NOTES.md`.
4. **Claude** addresses the notes.

## Ground rules

- Don't rename ids (characters, poses, locations, items): they're file paths and save-game keys. Add new ones instead.
- Want a new pose? Add it to the character's `poses` list in `data/characters/<id>.json` with a description, then use it in dialogue.
- Keep JSON valid and run `node tools/check.mjs` before committing.
- Work on a branch and open a PR so the other side can review.

## Current status

- **Framework:** complete. All systems are playable with placeholder art.
- **Next:** character routes, one at a time (order chosen by the project owner). While each route is written, its poly interactions with the other seven are written in as well, per `docs/CHARACTERS.md`.
