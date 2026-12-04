// Bad-ending recovery: after the player goes back to just before a bad ending, they get a fair, one-time
// chance to change course. The ending (and every other scene that leads to the same ending) is paused for
// a short grace period; the first time only, the scene's "recover" data can ease the meter that triggered it
// back from the brink and leaves a hint in the Journal. Consequences that came from the player's choices
// (flags) are never undone; only the countdown pressure is relieved, once.
import { D } from './data.js';
import { G } from './state.js';
import { apply } from './logic.js';

export const GRACE_DAYS = 2;

/** Every scene that can trigger ending `endingId`. */
export const scenesForEnding = endingId => D.endingScenes[endingId] || [];

/** Call after the game state has been restored. `e` is the ending that played ({ id, scene, ... }). */
export function applyRecovery(e) {
  const s = G.s, src = D.scenes[e.scene];
  const ids = new Set([e.scene, ...scenesForEnding(e.id), ...(src?.graceAlso || [])].filter(Boolean));
  for (const id of ids) s.vars['_grace.' + id] = s.day + GRACE_DAYS;
  s.vars['_graceEnding.' + e.id] = s.day + GRACE_DAYS; // last line of defence: the ending effect itself is held (logic.js)
  const first = !s.vars['_recovered.' + e.id];
  s.vars['_recovered.' + e.id] = (s.vars['_recovered.' + e.id] || 0) + 1;
  const rec = src?.recover;
  if (rec) {
    if (first && rec.fx) apply(rec.fx, { char: src.owner?.startsWith('_') ? undefined : src.owner });
    s.vars['_recovering.' + e.scene] = s.day + GRACE_DAYS;
  }
  return { first, hint: rec?.hint || null, char: src?.owner, days: GRACE_DAYS };
}

/** Hints for bad endings the player is currently recovering from (for the Journal). */
export function activeRecoveries() {
  const s = G.s, out = [];
  for (const [k, until] of Object.entries(s.vars)) {
    if (!k.startsWith('_recovering.') || until < s.day) continue;
    const sc = D.scenes[k.slice(12)];
    if (sc?.recover?.hint) out.push({ char: sc.owner, hint: sc.recover.hint, days: until - s.day });
  }
  return out;
}
