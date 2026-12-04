// What the player can do *right now*, in one place. The game screen offers exactly these actions (viewHere,
// the character menu) and checks them again when a button is pressed; the test bot (tools/autoplay.mjs) uses the
// same checks before every simulated action, and reports any action that fails them.
// Each check returns { ok: true } or { ok: false, why }.
import { D } from './data.js';
import { G } from './state.js';
import * as L from './logic.js';
import * as R from './romance.js';

const yes = { ok: true }, no = why => ({ ok: false, why });
const here = () => D.loc[G.s.location];

/** Travel is free between any two places on the map (closed places can be visited, just not used). */
export const canTravel = loc => (D.loc[loc] ? yes : no(`Unknown place ${loc}`));

/** People the game shows at your location (nobody is shown while it's closed). */
export function peopleHere() { const l = here(); return l && L.isOpen(l) ? L.charsAt(l.id) : []; }

/** Tapping someone in "People here". */
export function canApproach(id) {
  if (!D.chars[id]) return no(`Unknown character ${id}`);
  if (!peopleHere().includes(id)) return no(`${D.chars[id].short} isn't here`);
  return yes;
}

/** An option in someone's menu (talk, flirt, gift, date, ask out, poly talk, tell, exclusive, break up). */
export function canInteract(id, option) {
  const a = canApproach(id); if (!a.ok) return a;
  if (!G.s.chars[id].met) return no(`You haven't met ${D.chars[id].short} yet`);
  const o = R.interactions(id).find(x => x.id === option);
  if (!o) return no(`${option} isn't offered for ${D.chars[id].short}`);
  return o.ok ? yes : no(o.why || `${option} isn't available`);
}

/** An activity listed under "Things to do" here. */
export function canDoActivity(id) {
  const a = D.act[id], l = here();
  if (!a) return no(`Unknown activity ${id}`);
  if (!l || !L.isOpen(l) || !l.activities?.includes(id)) return no(`${a.name} isn't offered here`);
  if (a.showIf && !L.check(a.showIf, {})) return no(`${a.name} isn't available`);
  return L.activityAvailability(a);
}

/** A shift button under "Work" here. */
export function canWork(jobId) {
  const j = D.job[jobId];
  if (!j || !G.s.jobs[jobId]) return no(`You don't work at ${jobId}`);
  if (j.location !== G.s.location) return no(`${j.employer} is somewhere else`);
  return L.shiftAvailability(jobId);
}

/** "Apply" under "Now hiring" here. */
export function canApplyHere(jobId) {
  const j = D.job[jobId];
  if (!j || j.location !== G.s.location || G.s.location === 'home') return no('Not hiring here');
  return L.canApply(jobId);
}

/** Buying an item in this place's shop. */
export function canBuy(itemId) {
  const l = here(), it = D.item[itemId];
  if (!it) return no(`Unknown item ${itemId}`);
  if (!l || !L.isOpen(l) || !l.shop) return no('No shop open here');
  if (!L.shopItems(l).some(x => x.id === itemId)) return no(`${it.name} isn't sold here`);
  if (G.s.money < it.price) return no("You can't afford that");
  return yes;
}
