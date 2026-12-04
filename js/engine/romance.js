// Affection, dating, gifts, dates, jealousy, secret-discovery and polyamory.
import { D, pairKey } from './data.js';
import { G } from './state.js';
import { clamp, rand, note, statVal, comfort, furnitureBonus, check, tierOf, tierIdx, addEnergy, itemCount, addItem, advance, apply, charsAt, isAway, isNight, outOfTown } from './logic.js';

const cfg = () => D.config;
const C = id => G.s.chars[id];

// ---------- basics ----------
export function partners() { return D.romanceIds.filter(id => C(id).status === 'dating'); }
export const isRomance = id => !!D.chars[id]?.romance;

export function addAff(id, n) {
  const c = C(id);
  if (!c || !n) return;
  const a = cfg().affection;
  const cap = c.status === 'dating' ? a.max : a.capUntilDating;
  const before = c.aff;
  if (n > 0 && before >= cap) { return; }
  if (n > 0) n *= a.gainScale ?? 1; // pacing: every gain is scaled (fractions carry over; the UI rounds)
  c.aff = clamp(before + n, 0, n > 0 ? cap : a.max);
  const oldT = tierOf(before), newT = tierOf(c.aff);
  if (newT.id !== oldT.id && c.aff > before) note(`${D.chars[id].short} now sees you as: ${newT.name} 💗`, 'great');
}

export function affinity(a, b) {
  const base = D.pairs[pairKey(a, b)]?.affinity ?? 0;
  return clamp(base + (G.s.pairs[pairKey(a, b)] || 0), -50, 50);
}

export function setStatus(id, status) {
  const c = C(id);
  if (!c) return;
  c.status = status;
  if (status === 'dating') {
    c.knows = [];
    if (G.s.exclusive && G.s.exclusive !== id) G.s.flags.cheated_on_exclusive = true;
  }
}

export function breakUp(id, { quiet = false } = {}) {
  const c = C(id);
  if (!c || c.status !== 'dating') return;
  c.status = 'ex'; c.polyOK = false; c.jealousy = 0; c.knows = [];
  c.aff = clamp(Math.min(c.aff, 40) - 15, 0, 100);
  if (G.s.exclusive === id) G.s.exclusive = null;
  for (const other of D.romanceIds) C(other).knows = C(other).knows.filter(x => x !== id);
  if (!quiet) note(`You and ${D.chars[id].short} broke up. 💔`, 'bad');
}

// ---------- agreements (single source of truth) ----------
/**
 * How partner p stands toward your relationship with partner q:
 *   'secret'      p hasn't agreed to an open relationship and doesn't know about q
 *   'known'       p knows about q but hasn't agreed (found out, or was told without consenting)
 *   'undisclosed' p agreed to an open relationship but hasn't been told about q
 *   'open'        p agreed and knows
 */
export function pairState(p, q) {
  const c = C(p), knows = c.knows.includes(q);
  if (!c.polyOK) return knows ? 'known' : 'secret';
  return knows ? 'open' : 'undisclosed';
}
const pairsIn = state => { const ps = partners(), out = []; for (const p of ps) for (const q of ps) if (q !== p && pairState(p, q) === state) out.push([p, q]); return out; };
/** p is dating you, hasn't agreed, and doesn't know about q. */
export const secretPairs = () => pairsIn('secret');
/** p knows about q but never agreed to share. */
export const knownPairs = () => pairsIn('known');
/** p agreed to an open relationship but hasn't been told about q yet. Softer than a secret. */
export const undisclosedPairs = () => pairsIn('undisclosed');

/** Overall: 'single' | 'exclusive' | 'dating' | 'secret' | 'known' | 'undisclosed' | 'open' (worst pair wins). */
export function agreement() {
  const ps = partners();
  if (!ps.length) return 'single';
  if (ps.length === 1) return G.s.exclusive === ps[0] ? 'exclusive' : 'dating';
  for (const st of ['secret', 'known', 'undisclosed']) if (pairsIn(st).length) return st;
  return 'open';
}

/** A happy group ending: two or more partners, every pair 'open', nobody in a dark route state (Ivy before
 *  mending), everyone still close (affection 45+) and not in a jealousy crisis, and everyone actually here. `allowAway` is for endings written for remote participation. */
export function polyHealthy({ allowAway = false } = {}) {
  const ps = partners();
  if (ps.length < 2) return false;
  if (agreement() !== 'open') return false;
  if (G.s.exclusive) return false;
  if (ps.includes('ivy') && !G.s.flags['ivy.mending']) return false;
  // everyone has to actually be here, unless the scene is written for remote participation ("polyHealthy": "remote")
  if (!allowAway && ps.some(p => outOfTown(p))) return false;
  // everyone in the picture still cares and isn't in a jealousy crisis (a happy ending can't paper over that)
  if (ps.some(p => C(p).aff < 45 || C(p).jealousy >= 70)) return false;
  return true;
}

/** All changes to consent and exclusivity go through these two, so the rules stay consistent.
 *  Agreeing to an open relationship is not the same as being told about everyone: `tell` is for scenes where the
 *  whole group is in the conversation (e.g. a triad agreeing together). A one-on-one "would you be open to it?"
 *  talk passes tell: false, and the player still has to say who else they're seeing. */
/** `id` agrees (or stops agreeing) to an open relationship. Agreeing is not knowing: by default nobody is disclosed;
 *  pass `tell` (a list of partner ids) only when those partners were actually named, or use the tell effect. */
export function setPolyOK(id, on, { tell = [] } = {}) {
  const c = C(id); if (!c) return;
  c.polyOK = !!on;
  if (on) {
    if (Array.isArray(tell) && tell.length) module_tell(id, tell);
    if (G.s.exclusive === id) G.s.exclusive = null;
  }
}
/** The player tells `id` about partners `ids` (named in a conversation). Knowing is not agreeing. */
const module_tell = (id, ids) => tell(id, ids);
export function tell(id, ids) {
  const c = C(id); if (!c) return;
  for (const q of [].concat(ids)) if (q !== id && D.chars[q] && C(q).status === 'dating' && !c.knows.includes(q)) c.knows.push(q);
}
export function setExclusive(id, on = true) {
  if (!on) { if (!id || G.s.exclusive === id) G.s.exclusive = null; return; }
  if (!C(id) || C(id).status !== 'dating') return;
  G.s.exclusive = id;
  C(id).polyOK = false; // exclusive means closed: they'd have to agree to open up again
}

/** Tell a partner who agreed to an open relationship about everyone else you're seeing. */
export function disclose(id) {
  const c = C(id);
  const told = partners().filter(q => q !== id && !c.knows.includes(q));
  c.knows.push(...told);
  markInteract(id);
  if (told.length) note(`You told ${D.chars[id].short} about ${told.map(q => D.chars[q].short).join(' and ')}. They're glad you did.`, 'good');
  return told;
}

// ---------- polyamory ----------
/** The score a character's acceptance roll is compared against their difficulty. Never capped below difficulty. */
export function polyScore(id, penalty = 0) {
  const c = C(id);
  const others = partners().filter(p => p !== id);
  const harm = others.length ? others.reduce((t, o) => t + affinity(id, o), 0) / others.length : 0;
  return Math.round(c.poly + c.aff * 0.5 + harm * 0.5 - penalty);
}
export const polyDifficulty = id => D.chars[id].poly?.difficulty ?? 50;

export function canAskPoly(id) {
  const c = C(id);
  if (c.status !== 'dating') return { ok: false };
  if (c.polyOK) return { ok: false };
  if (c.polyCooldown > G.s.day) return { ok: false, why: `They asked for time. Respect that (${c.polyCooldown - G.s.day} day${c.polyCooldown - G.s.day > 1 ? 's' : ''})` };
  return { ok: true };
}

/** Attempt to get a partner to accept a polyamorous relationship. */
export function attemptPoly(id, penalty = 0) {
  const c = C(id);
  const pass = polyScore(id, penalty) >= polyDifficulty(id);
  if (pass) {
    setPolyOK(id, true); // opening up ends the exclusive promise; it doesn't tell them who else
    const untold = partners().filter(p => p !== id && !c.knows.includes(p));
    note(`${D.chars[id].short} is open to polyamory. 💞${untold.length ? ` Tell them about ${untold.map(p => D.chars[p].short).join(' and ')} yourself (Talk menu).` : ''}`, 'great');
  } else {
    // a "no" is respected: asking again soon, or asking more often, doesn't change their mind. What does is the
    // relationship itself (see dailyRomanceTick: time together, trust, honesty).
    c.poly = clamp(c.poly + (cfg().romance.polyFailGain || 0), 0, 100);
    c.polyCooldown = G.s.day + cfg().romance.polyAttemptCooldownDays;
    addAff(id, -2);
  }
  return pass;
}

// ---------- interactions ----------
export function interactions(id) {
  const c = C(id), ch = D.chars[id], s = G.s, r = cfg().romance, e = cfg().energyCosts;
  const t = tierIdx(tierOf(c.aff).id);
  const opts = [];
  opts.push({ id: 'talk', label: 'Talk', ok: s.energy >= e.talk && !c.daily.talked, why: c.daily.talked ? 'Already caught up today' : 'Too tired' });
  if (t >= tierIdx(r.flirtMinTier)) opts.push({ id: 'flirt', label: 'Flirt', ok: s.energy >= e.flirt && !c.daily.flirted, why: c.daily.flirted ? 'Already flirted today' : 'Too tired' });
  opts.push({ id: 'gift', label: 'Give a gift', ok: !c.daily.gifted && giftables().length > 0 && s.energy >= e.gift, why: c.daily.gifted ? 'Already gave a gift today' : !giftables().length ? 'No giftable items' : 'Too tired' });
  if (t >= tierIdx(r.dateMinTier)) { const open = dateVenues().length > 0; opts.push({ id: 'date', label: 'Ask on a date', ok: !c.daily.dated && s.energy >= e.date && open, why: c.daily.dated ? 'Already had a date today' : !open ? 'Nowhere is open for a date now' : 'Too tired' }); }
  if (c.status !== 'dating' && c.aff >= r.askOutMinAffection) opts.push({ id: 'askout', label: c.status === 'ex' ? 'Ask for another chance' : 'Ask to be together 💗', ok: c.askCooldown <= s.day, why: 'Give it some time' });
  if (c.status === 'dating') {
    const others = partners().filter(p => p !== id);
    if (!c.polyOK) { const a = canAskPoly(id); opts.push({ id: 'poly', label: 'Talk about seeing others', ok: a.ok, why: a.why }); }
    else {
      const untold = others.filter(q => !c.knows.includes(q));
      if (untold.length) opts.push({ id: 'disclose', label: `Tell ${ch.short} about ${untold.map(q => D.chars[q].short).join(' & ')}`, ok: true });
    }
    if (!others.length && s.exclusive !== id && tierIdx(tierOf(c.aff).id) >= tierIdx('crush')) opts.push({ id: 'exclusive', label: 'Ask to be exclusive', ok: true });
    opts.push({ id: 'breakup', label: 'Break up', ok: true, danger: true });
  }
  return opts;
}

export function markInteract(id) { const c = C(id); c.met = true; c.lastSeen = G.s.day; }

/** Talking: once a day per person (talk scenes carry their own affection and story effects, so repeating them
 *  in one sitting would farm both). Returns false if already talked today or too tired. */
export function doTalk(id) {
  const c = C(id);
  if (c.daily.talked || G.s.energy < cfg().energyCosts.talk) return false;
  addEnergy(-cfg().energyCosts.talk);
  markInteract(id);
  c.daily.talked = true; addAff(id, cfg().affection.talkGainFirstDaily);
  return true;
}

/** Flirting: a roll based on charm, confidence, the character's favorite stats, and affection. */
export function doFlirt(id) {
  const c = C(id), ch = D.chars[id];
  if (c.daily.flirted || G.s.energy < cfg().energyCosts.flirt) return null;
  addEnergy(-cfg().energyCosts.flirt);
  markInteract(id); c.daily.flirted = true;
  const appeal = (ch.statAppeal || []).reduce((t, st) => t + statVal(st), 0) / Math.max(1, (ch.statAppeal || []).length);
  const p = clamp(0.3 + (statVal('charm') + statVal('confidence')) / 250 + appeal / 250 + tierIdx(tierOf(c.aff).id) * 0.06 + (c.status === 'dating' ? 0.2 : 0), 0.1, 0.95);
  const ok = rand() < p;
  addAff(id, ok ? 4 : -1);
  if (G.s.exclusive && G.s.exclusive !== id) G.s.flags.flirted_while_exclusive = true;
  return ok ? 'success' : 'fail';
}

export function giftables() {
  return Object.keys(G.s.inventory).filter(i => ['gift', 'consumable', 'ingredient'].includes(D.item[i]?.type) && itemCount(i) > 0);
}

export function giftReaction(id, itemId) {
  const g = D.chars[id].gifts || {}, it = D.item[itemId], tags = it.tags || [];
  if (g.itemHates?.includes(itemId)) return 'hate';
  if (g.itemLoves?.includes(itemId)) return 'love';
  if (tags.some(t => g.hates?.includes(t))) return 'hate';
  if (tags.some(t => g.loves?.includes(t))) return 'love';
  if (tags.some(t => g.dislikes?.includes(t))) return 'dislike';
  if (tags.some(t => g.likes?.includes(t))) return 'like';
  return 'neutral';
}
const GIFT_AFF = { love: 8, like: 4, neutral: 1, dislike: -2, hate: -6 };

export function doGift(id, itemId) {
  const c = C(id);
  if (c.daily.gifted || G.s.energy < cfg().energyCosts.gift || itemCount(itemId) < 1 || !giftables().includes(itemId)) return null;
  addEnergy(-cfg().energyCosts.gift);
  markInteract(id); c.daily.gifted = true;
  addItem(itemId, -1);
  const r = giftReaction(id, itemId);
  addAff(id, GIFT_AFF[r] + (r === 'love' && D.item[itemId].price >= 100 ? 4 : 0));
  return r;
}

export function dateVenues() {
  return D.locations.filter(l => l.date && (!l.open || l.open.includes(G.s.slot)));
}
/** A free date is always affordable, even in debt. */
export const canAffordDate = v => v.date.cost <= 0 || G.s.money >= v.date.cost;
export function venuePref(id, venue) {
  const d = D.chars[id].dates || {};
  if (d.loves?.includes(venue)) return 'love';
  if (d.likes?.includes(venue)) return 'like';
  if (d.dislikes?.includes(venue)) return 'dislike';
  return 'neutral';
}

/** Go on a date. Returns { ok, result: great|good|meh|bad, venue } */
export function doDate(id, venueId) {
  const s = G.s, c = C(id), ch = D.chars[id], v = D.loc[venueId];
  if (!v?.date || !dateVenues().includes(v)) return { ok: false, why: "That's not open for a date right now." };
  if (c.daily.dated) return { ok: false, why: 'You already had a date today.' };
  if (s.energy < cfg().energyCosts.date) return { ok: false, why: "You're too tired for a date." };
  if (!canAffordDate(v)) return { ok: false, why: "You can't afford it." };
  s.money -= v.date.cost;
  addEnergy(-cfg().energyCosts.date);
  markInteract(id); c.daily.dated = true; c.dates++; s.totals.dates++;
  const prefScore = { love: 3, like: 1.5, neutral: 0, dislike: -2.5 }[venuePref(id, venueId)];
  const appeal = (ch.statAppeal || []).reduce((t, st) => t + statVal(st), 0) / Math.max(1, (ch.statAppeal || []).length);
  let score = prefScore + appeal / 25 + statVal('style') / 30 + (rand() * 2 - 1);
  if (venueId === 'home') score += comfort() / 3 + furnitureBonus('romance') - 1;
  const result = score >= 4 ? 'great' : score >= 1.5 ? 'good' : score >= 0 ? 'meh' : 'bad';
  addAff(id, { great: 8, good: 5, meh: 2, bad: -3 }[result]);
  s.location = venueId;
  // who could see you is fixed at the moment you arrive; time only moves on in finishDate(), after the scene
  const present = charsAt(venueId);
  if (v.public) publicSighting(id, cfg().romance.secretDiscoveryPerPublicDate);
  return { ok: true, result, venue: venueId, present };
}
/** The date took one time slot. Call after the date scene and witness checks. */
export function finishDate() { advance(1); }

/** Ask someone to be your partner. Returns 'accept' | 'reject'. */
export function doAskOut(id) {
  const c = C(id), ch = D.chars[id];
  markInteract(id);
  const need = (ch.askOutAffection ?? 60) + (c.status === 'ex' ? 10 : 0);
  const bonus = (statVal('confidence') + statVal('charm')) / 20;
  if (c.aff + bonus >= need) { setStatus(id, 'dating'); note(`You're dating ${ch.short}! 💗`, 'great'); return 'accept'; }
  c.askCooldown = G.s.day + 3; addAff(id, -3);
  return 'reject';
}

export function doExclusive(id) {
  setExclusive(id, true);
  addAff(id, cfg().romance.exclusiveAffectionBonus);
  note(`You and ${D.chars[id].short} are exclusive.`, 'great');
}

// ---------- witnesses ----------
/** Someone present at your location sees you being close with `target`. Data: "onWitness": { when, fx, queue }. */
export function witness(target, present = charsAt(G.s.location)) {
  const s = G.s;
  for (const y of present) {
    if (y === target || !C(y).met || C(y).daily.witnessed) continue;
    const ctx = { char: y, vars: { other: target } };
    const rule = [].concat(D.chars[y].onWitness || []).find(r => check(r.when, ctx));
    if (C(y).status === 'dating' && C(target).status === 'dating' && !C(y).knows.includes(target)) { C(y).daily.witnessed = true; discover(y, target); continue; }
    if (!rule) continue;
    C(y).daily.witnessed = true;
    apply(rule.fx, ctx);
    if (rule.queue) s.queue.push({ char: y, scene: rule.queue, vars: { other: target } });
    if (rule.note) note(rule.note.replace('{other}', D.chars[target].short), 'warn');
  }
}

// ---------- discovery & jealousy ----------
/** Being seen on a public date with `id` can tip off secret partners. */
function publicSighting(id, p) {
  for (const [pp, q] of secretPairs()) if (q === id && rand() < p) discover(pp, q);
}

export function discover(p, q) {
  const c = C(p), mult = D.chars[p].jealousyMultiplier ?? 1;
  if (c.knows.includes(q)) return;
  c.knows.push(q);
  if (c.polyOK) {
    // they agreed to an open relationship, they just weren't told: it stings, but it isn't a betrayal
    c.jealousy = clamp(c.jealousy + 10 * mult, 0, 100);
    addAff(p, -3);
    note(`${D.chars[p].short} found out about ${D.chars[q].short} from someone else. They wish you'd told them.`, 'warn');
    return;
  }
  c.jealousy = clamp(c.jealousy + 30 * mult, 0, 100);
  addAff(p, -Math.round(10 * mult));
  G.s.queue.push({ char: p, scene: 'confront', vars: { other: q } });
  note(`${D.chars[p].short} found out about you and ${D.chars[q].short}...`, 'bad');
}

export function dailyRomanceTick() {
  const s = G.s, a = cfg().affection, r = cfg().romance;
  for (const id of D.romanceIds) {
    const c = C(id);
    c.daily = {};
    if (isAway(id)) { c.lastSeen = Math.max(c.lastSeen, s.day - 1); continue; } // away: no neglect, no jealousy build-up
    // neglect
    if (c.status === 'dating' && s.day - c.lastSeen > a.neglectDaysBeforeDecay) addAff(id, -a.neglectDecayPerDay);
    // openness to an open relationship grows from the relationship, not from being asked: a day spent together,
    // with real affection and no simmering jealousy, builds trust; being honest about everyone else builds more
    if (c.status === 'dating' && !c.polyOK && c.lastSeen >= s.day - 1 && c.aff >= 60 && c.jealousy < 30) {
      const others = partners().filter(o => o !== id);
      const honest = others.length > 0 && others.every(o => c.knows.includes(o));
      c.poly = clamp(c.poly + (r.polyTrustDaily ?? 1) + (honest ? (r.polyHonestyDaily ?? 1) : 0), 0, 100);
    }
    // jealousy: partners who know about others and clash with them get jealous; everyone cools off over time
    if (c.status === 'dating') {
      const others = partners().filter(o => o !== id && c.knows.includes(o));
      let growth = 0;
      for (const o of others) growth += Math.max(0, -affinity(id, o)) / 10;
      if (s.exclusive && s.exclusive !== id) growth += 0;
      c.jealousy = clamp(c.jealousy + growth * (D.chars[id].jealousyMultiplier ?? 1) - r.jealousyDecayPerDay, 0, 100);
      if (c.jealousy >= 70 && !s.queue.some(q => q.char === id && q.scene === 'jealous')) s.queue.push({ char: id, scene: 'jealous', vars: {} });
    } else c.jealousy = Math.max(0, c.jealousy - r.jealousyDecayPerDay);
  }
  // per-character daily rules (data: "daily": [{ when, fx, queue }])
  for (const id of D.romanceIds) {
    if (!C(id).met) continue;
    for (const rule of D.chars[id].daily || []) {
      if (isAway(id) && !rule.remote) continue;
      if (!check(rule.when, { char: id })) continue;
      apply(rule.fx, { char: id });
      if (rule.queue && !s.queue.some(q => q.char === id && q.scene === rule.queue)) s.queue.push({ char: id, scene: rule.queue, vars: {} });
    }
  }
  // background chance of secrets (and undisclosed partners) coming out
  for (const [p, q] of [...secretPairs(), ...undisclosedPairs()]) if (!isAway(p) && rand() < r.secretDiscoveryBase) discover(p, q);
}
