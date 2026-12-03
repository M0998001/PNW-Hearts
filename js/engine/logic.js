// Core rules: time, stats, money, items, apartment, activities, jobs, schedules,
// and the condition/effect language that dialogue and data files use.
import { D, who, pairKey } from './data.js';
import { G } from './state.js';
import * as R from './romance.js';

// ---------- helpers ----------
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const rand = () => Math.random();
export function hash01(...parts) {           // deterministic 0..1 from inputs
  let h = 2166136261;
  const str = parts.join('|');
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
}
const toArr = v => (Array.isArray(v) ? v : [v]);
const notes = [];                              // toast messages for UI
export function note(msg, kind = 'info') { notes.push({ msg, kind }); G.s?.log.unshift(`D${G.s.day}: ${msg}`); if (G.s?.log.length > 60) G.s.log.length = 60; }
export function drainNotes() { return notes.splice(0); }

// ---------- time ----------
export const slotName = (i = G.s.slot) => D.config.slots[i];
export const weekdayIdx = (day = G.s.day) => (day - 1) % 7;
export const weekdayName = (day = G.s.day) => D.config.weekdays[weekdayIdx(day)];
export const isWeekend = (day = G.s.day) => weekdayIdx(day) >= 5;
export const isNight = (slot = G.s.slot) => slot >= 2;

/** Advance time by n slots. Returns true if the day rolled over. */
export function advance(n = 1) {
  const s = G.s;
  s.slot += n;
  if (s.slot > 3) {
    const away = s.location !== 'home';
    note(away ? 'You stayed out too late and crashed hard.' : 'The night winds down and you fall asleep at home.', away ? 'warn' : 'info');
    sleep({ passedOut: away });
    return true;
  }
  return false;
}

export function sleep({ passedOut = false } = {}) {
  const s = G.s, c = D.config;
  const restore = c.baseSleepEnergy + furnitureBonus('sleep');
  s.day += 1; s.slot = 0; s.location = 'home';
  s.energy = clamp(s.energy + (passedOut ? Math.round(restore / 2) : restore), 0, c.maxEnergy);
  if (!passedOut) s.energy = Math.max(s.energy, Math.round(c.maxEnergy * 0.6));
  dailyTick();
}

/**
 * Rent as the player should see it on `day` (shared by the Journal and the weekly planner).
 * Rent is taken automatically first thing on the due weekday, from day 2 on (day 1 is move-in day).
 * { amount, chargedToday, firstDay, lateToday, owed, nextDay, daysUntil }
 */
export function rentInfo(day = G.s.day) {
  const s = G.s, c = D.config.rent, due = weekdayIdx(day) === c.dueWeekday;
  const chargedToday = due && day > 1;
  let daysUntil = (c.dueWeekday - weekdayIdx(day) + 7) % 7;
  if (daysUntil === 0) daysUntil = 7; // today's (if any) is already taken: the next one is a week away
  return { amount: c.amount, lateFee: c.lateFee, chargedToday, firstDay: due && day === 1, lateToday: chargedToday && s.vars['rent.lateDay'] === day,
    owed: Math.max(0, -s.money), nextDay: day + daysUntil, daysUntil };
}

function dailyTick() {
  const s = G.s, c = D.config;
  // rent
  if (s.day > 1 && weekdayIdx() === c.rent.dueWeekday) {
    const amt = c.rent.amount;
    if (s.money >= amt) { s.money -= amt; note(`Rent paid automatically: -$${amt}.`); s.flags.rent_late = false; }
    else {
      const again = !!s.flags.rent_late_once; // Walt's talk (rent_late_warning) plays the first time; later weeks get a notice
      s.money -= amt + c.rent.lateFee; s.flags.rent_late = true; s.flags.rent_late_once = true; s.vars['rent.lateDay'] = s.day;
      note(again
        ? `Rent bounced again: -$${amt + c.rent.lateFee} with the $${c.rent.lateFee} late fee. Walt slid another notice under your door. Your paychecks go toward the debt.`
        : `Couldn't cover rent! -$${amt + c.rent.lateFee} including a $${c.rent.lateFee} late fee. Your next paychecks go toward the debt.`, 'bad');
    }
  }
  R.dailyRomanceTick();
}

// ---------- stats ----------
export function addStat(id, n) {
  const s = G.s, max = D.config.statMax;
  if (n > 0 && s.stats[id] >= 60) n = Math.max(1, Math.round(n * 0.6)); // slower at high levels
  const before = s.stats[id];
  s.stats[id] = clamp(before + n, 0, max);
  return s.stats[id] - before;
}
export function statVal(id) {
  if (id === 'style') return G.s.stats.style + outfitStyle();
  return G.s.stats[id] ?? 0;
}
export function outfitStyle() {
  const o = D.item[G.s.outfit];
  return (o?.style || 0) + (o?.style ? furnitureBonus('outfitStyle') : 0);
}

// ---------- money / energy ----------
export function addMoney(n) { G.s.money += n; if (n > 0) G.s.totals.earned += n; }
export function addEnergy(n) { G.s.energy = clamp(G.s.energy + n, 0, D.config.maxEnergy); }

// ---------- items & apartment ----------
export function furnitureBonus(key) {
  let t = 0;
  for (const id of Object.values(G.s.furniture)) { const b = D.item[id]?.bonus?.[key]; if (typeof b === 'number') t += b; }
  return t;
}
export function hasUnlock(u) {
  return Object.values(G.s.furniture).some(id => D.item[id]?.bonus?.unlock?.includes(u));
}
export const comfort = () => furnitureBonus('comfort');
export const itemCount = id => G.s.inventory[id] || 0;
export function addItem(id, n = 1) {
  const inv = G.s.inventory;
  inv[id] = (inv[id] || 0) + n;
  if (inv[id] <= 0) delete inv[id];
}
export function owns(id) {
  const it = D.item[id];
  if (!it) return false;
  if (it.type === 'furniture') return G.s.ownedFurniture.includes(id);
  if (it.type === 'outfit') return G.s.outfits.includes(id);
  return itemCount(id) > 0;
}

export function shopItems(loc) {
  if (!loc.shop) return [];
  if (loc.shop === 'furniture') return D.items.filter(i => i.type === 'furniture' && i.price > 0);
  return loc.shop.map(id => D.item[id]).filter(Boolean);
}

export function buy(id) {
  const it = D.item[id], s = G.s;
  if (!it) return { ok: false, why: 'Unknown item' };
  if (s.money < it.price) return { ok: false, why: "You can't afford that." };
  if (it.type === 'furniture') {
    if (owns(id)) return { ok: false, why: 'You already own this.' };
    s.money -= it.price; s.ownedFurniture.push(id); s.furniture[it.slot] = id;
    note(`Bought ${it.name}. It's set up in your apartment.`, 'good');
  } else if (it.type === 'outfit') {
    if (owns(id)) return { ok: false, why: 'You already own this.' };
    s.money -= it.price; s.outfits.push(id); s.outfit = id;
    note(`Bought and put on: ${it.name}.`, 'good');
  } else {
    s.money -= it.price; addItem(id, 1);
    note(`Bought ${it.name}.`, 'good');
  }
  return { ok: true };
}

export function placeFurniture(id) {
  const it = D.item[id];
  if (it?.type === 'furniture' && owns(id)) G.s.furniture[it.slot] = id;
}
export function equipOutfit(id) { if (owns(id)) G.s.outfit = id; }

export function useItem(id) {
  const it = D.item[id];
  if (!it?.use || !itemCount(id)) return false;
  addItem(id, -1);
  apply(it.use, {});
  note(`Used ${it.name}.`);
  return true;
}

// ---------- locations & schedules ----------
export function isOpen(loc, slot = G.s.slot) { return !loc.open || loc.open.includes(slot); }

/** Where is character `id` right now? Returns a location id or null. */
export function charLocation(id, day = G.s.day, slot = G.s.slot) {
  const c = D.chars[id];
  if (!c) return null;
  const s = G.s;
  if (isAway(id, day)) return null;
  // stalker-style followers (e.g. Ivy at ROOT stage): highest matching chance wins
  if (c.follows && s.location !== 'home' && day === s.day && slot === s.slot) {
    const chance = Math.max(0, ...[].concat(c.follows).filter(f => check(f.when, { char: id })).map(f => f.chance));
    if (chance && hash01('follow', id, day, slot, s.location) < chance) return s.location;
  }
  let v = routineRow(id, day)[slot] ?? null;
  if (Array.isArray(v)) v = v[Math.floor(hash01(id, day, slot) * v.length)];
  return v;
}

/**
 * A character's ordinary routine for `day`: four slots, each a location id, a list of possible locations, or null.
 * Story-dependent overrides (`schedules`, e.g. after moving away for school or work) win when their condition holds,
 * and a named day (Mon, Tue…) beats the weekday/weekend row. Shared by charLocation and the weekly planner; it
 * never includes followers (Ivy's stalking) or away days, which callers handle.
 */
export function routineRow(id, day = G.s.day) {
  const c = D.chars[id];
  if (!c) return [];
  const over = (c.schedules || []).find(o => check(o.when, { char: id }));
  const sched = over || c.schedule || {};
  return sched[weekdayName(day)] || (isWeekend(day) ? sched.weekend : sched.weekday) || [];
}
/** Out of Echo Bay for the whole of `day`: away (hospital, jail, travel) or, under a story override such as
 *  Hannah's Portland residency or Remy's LA term, a day with nowhere in town on their routine. */
export function outOfTown(id, day = G.s.day) {
  if (isAway(id, day)) return true;
  const over = (D.chars[id]?.schedules || []).some(o => check(o.when, { char: id }));
  return over && routineRow(id, day).every(v => v == null || (Array.isArray(v) && !v.length));
}
/** The override note for a character's current routine ("In LA for design school…"), if any. */
export const routineNote = id => (D.chars[id]?.schedules || []).find(o => check(o.when, { char: id }))?.note || null;

export function isAway(id, day = G.s.day) { return (G.s.away[id] || 0) > day; }
export const getVar = k => G.s.vars[k] || 0;

export function charsAt(locId) {
  return D.romanceIds.filter(id => charLocation(id) === locId);
}

// ---------- activities ----------
export function activityAvailability(a) {
  const s = G.s;
  if (a.special) return { ok: true };
  if (a.slots && !a.slots.includes(s.slot)) return { ok: false, why: `Only ${a.slots.map(i => D.config.slots[i]).join('/')}` };
  if (a.weekday && !a.weekday.includes(weekdayIdx())) return { ok: false, why: `Only on ${a.weekday.map(i => D.config.weekdays[i]).join('/')}` };
  if (a.req && !check(a.req, {})) return { ok: false, why: describeCond(a.req) };
  if ((a.energy || 0) > 0 && s.energy < a.energy) return { ok: false, why: 'Too tired' };
  if ((a.cost || 0) > 0 && s.money < a.cost) return { ok: false, why: "Can't afford" };
  if (a.with && isAway(a.with)) return { ok: false, why: `${D.chars[a.with]?.short ?? a.with} is away` };
  return { ok: true };
}

export function doActivity(id) {
  const a = D.act[id];
  const av = activityAvailability(a);
  if (!av.ok) return av;
  if (a.special === 'sleep') { sleep(); note('You sleep. A new day begins.'); return { ok: true, slept: true }; }
  const s = G.s;
  if (a.cost) s.money -= a.cost;
  if (a.energy) addEnergy(-a.energy);
  const before = { ...s.stats };
  if (a.fx) apply(a.fx, {});
  if (a.with) R.markInteract(a.with); // time spent together counts as seeing them (no neglect)
  if (a.bonus) {
    if (a.bonus.stat) { const b = furnitureBonus(a.bonus.key); if (b) addStat(a.bonus.stat, b); }
    if (a.bonus.energy) addEnergy(furnitureBonus(a.bonus.key));
  }
  if (a.earn) { const m = Math.round(a.earn.base + statVal(a.earn.stat) * a.earn.per); addMoney(m); note(`Earned $${m}.`, 'good'); }
  const gains = Object.keys(s.stats).filter(k => s.stats[k] !== before[k]).map(k => `${D.stats.find(x => x.id === k).name} +${s.stats[k] - before[k]}`);
  note(`${a.name}${gains.length ? ': ' + gains.join(', ') : '.'}`, 'good');
  advance(a.time ?? 1);
  return { ok: true };
}

// ---------- jobs ----------
export function jobReqMet(req = {}, js = null) {
  const out = [];
  for (const [st, v] of Object.entries(req.stats || {})) if (statVal(st) < v) out.push(`${D.stats.find(x => x.id === st).name} ${v}`);
  if (js) {
    if (req.shifts && js.shiftsAtLevel < req.shifts) out.push(`${req.shifts} shifts (${js.shiftsAtLevel})`);
    if (req.perf && js.perf < req.perf) out.push(`Performance ${req.perf} (${Math.floor(js.perf)})`);
  }
  return out; // empty = met
}

export function canApply(jobId) {
  const j = D.job[jobId], s = G.s;
  if (s.jobs[jobId]) return { ok: false, why: 'Already employed here' };
  if (Object.keys(s.jobs).length >= D.config.maxJobs) return { ok: false, why: `Max ${D.config.maxJobs} jobs` };
  const miss = jobReqMet(j.levels[0].req);
  return miss.length ? { ok: false, why: 'Needs ' + miss.join(', ') } : { ok: true };
}

export function applyJob(jobId) {
  const c = canApply(jobId);
  if (!c.ok) return c;
  G.s.jobs[jobId] = { level: 0, shifts: 0, shiftsAtLevel: 0, perf: 0, lastShiftDay: 0, lastShiftSlot: -1, since: G.s.day };
  return { ok: true, scene: 'hired', vars: jobVars(jobId) };
}

export function quitJob(jobId) { delete G.s.jobs[jobId]; note(`You quit your job at ${D.job[jobId].employer}.`, 'warn'); }

export function jobVars(jobId) {
  const j = D.job[jobId], js = G.s.jobs[jobId];
  const lvl = j.levels[js?.level ?? 0];
  return { job: j.name, employer: j.employer, title: lvl.title, boss: j.boss, pay: lvl.pay, jobId };
}

export function shiftAvailability(jobId) {
  const j = D.job[jobId], js = G.s.jobs[jobId], s = G.s;
  if (!js) return { ok: false, why: 'Not employed' };
  if (!j.days.includes(weekdayIdx())) return { ok: false, why: 'Not scheduled today' };
  if (!j.slots.includes(s.slot)) return { ok: false, why: `Shifts: ${j.slots.map(i => D.config.slots[i]).join('/')}` };
  if (js.lastShiftDay === s.day && js.lastShiftSlot === s.slot) return { ok: false, why: 'Already worked' };
  const lvl = j.levels[js.level];
  if (s.energy < lvl.energy) return { ok: false, why: 'Too tired' };
  return { ok: true };
}

/** Work one shift. Returns { ok, promotion?: vars } */
export function workShift(jobId) {
  const av = shiftAvailability(jobId);
  if (!av.ok) return av;
  const j = D.job[jobId], js = G.s.jobs[jobId], s = G.s, lvl = j.levels[js.level];
  addEnergy(-lvl.energy);
  let pay = lvl.pay;
  if (j.tips) pay += Math.round(statVal(j.tips.stat) * j.tips.per * (0.5 + rand()));  addMoney(pay);
  for (const [st, n] of Object.entries(lvl.gain || {})) addStat(st, n);
  const avg = j.perfStats.reduce((t, st) => t + statVal(st), 0) / j.perfStats.length;
  const perfGain = 4 + avg / 12 + furnitureBonus(j.location === 'home' ? 'workPerf' : '__none') + rand() * 3;
  js.perf = clamp(js.perf + perfGain, 0, 100);
  js.shifts++; js.shiftsAtLevel++; js.lastShiftDay = s.day; js.lastShiftSlot = s.slot;
  s.totals.shifts++;
  note(`Worked a shift as ${lvl.title}: +$${pay}.`, 'good');
  let promotion = null;
  const next = j.levels[js.level + 1];
  if (next && !jobReqMet(next.req, js).length) {
    js.level++; js.shiftsAtLevel = 0; js.perf = 25;
    promotion = jobVars(jobId);
    note(`PROMOTED to ${next.title}!`, 'great');
  }
  advance(1);
  return { ok: true, promotion };
}

// ---------- condition language ----------
export function tierIdx(id) { return D.config.tiers.findIndex(t => t.id === id); }
export function tierOf(aff) { let t = D.config.tiers[0]; for (const x of D.config.tiers) if (aff >= x.min) t = x; return t; }

function cmpSlot(v) { return toArr(v).map(x => (typeof x === 'number' ? x : D.config.slots.findIndex(n => n.toLowerCase() === String(x).toLowerCase()))); }
function cmpDay(v) { return toArr(v).map(x => (typeof x === 'number' ? x : D.config.weekdays.findIndex(n => n.toLowerCase() === String(x).toLowerCase().slice(0, 3)))); }
const flagOn = f => !!G.s.flags[f];

/** Evaluate a condition object. ctx.char is the default character. */
export function check(c, ctx = {}) {
  if (!c) return true;
  if (Array.isArray(c)) return c.every(x => check(x, ctx));
  const s = G.s;
  const id = c.char || ctx.char;
  const cs = id ? s.chars[id] : null;
  for (const [k, v] of Object.entries(c)) {
    switch (k) {
      case 'char': break;
      case 'any': if (!v.some(x => check(x, ctx))) return false; break;
      case 'not': if (check(v, ctx)) return false; break;
      case 'met': if (!!cs?.met !== v) return false; break;
      case 'tierMin': if (tierIdx(tierOf(cs?.aff ?? 0).id) < tierIdx(v)) return false; break;
      case 'tierMax': if (tierIdx(tierOf(cs?.aff ?? 0).id) > tierIdx(v)) return false; break;
      case 'affMin': if ((cs?.aff ?? 0) < v) return false; break;
      case 'affMax': if ((cs?.aff ?? 0) > v) return false; break;
      case 'status': if (!toArr(v).includes(cs?.status)) return false; break;
      case 'statusNot': if (toArr(v).includes(cs?.status)) return false; break;
      case 'jealousyMin': if ((cs?.jealousy ?? 0) < v) return false; break;
      case 'polyMin': if ((cs?.poly ?? 0) < v) return false; break;
      case 'polyOK': if (!!cs?.polyOK !== v) return false; break;
      case 'exclusive': if ((s.exclusive === id) !== v) return false; break;
      case 'knows': if (!cs?.knows.includes(v)) return false; break;
      case 'flag': if (!toArr(v).every(flagOn)) return false; break;
      case 'notFlag': if (toArr(v).some(flagOn)) return false; break;
      case 'stat': for (const [st, n] of Object.entries(v)) if (statVal(st) < n) return false; break;
      case 'statMax': for (const [st, n] of Object.entries(v)) if (statVal(st) > n) return false; break;
      case 'moneyMin': if (s.money < v) return false; break;
      case 'slot': if (!cmpSlot(v).includes(s.slot)) return false; break;
      case 'weekday': if (!cmpDay(v).includes(weekdayIdx())) return false; break;
      case 'weekend': if (isWeekend() !== v) return false; break;
      case 'location': if (!toArr(v).includes(s.location)) return false; break;
      case 'dayMin': if (s.day < v) return false; break;
      case 'dayMax': if (s.day > v) return false; break;
      case 'item': if (!toArr(v).every(owns)) return false; break;
      case 'outfitTag': if (!toArr(v).some(t => D.item[s.outfit]?.tags?.includes(t))) return false; break;
      case 'unlock': if (!hasUnlock(v)) return false; break;
      case 'comfortMin': if (comfort() < v) return false; break;
      case 'job': if (!toArr(v).some(j => s.jobs[j])) return false; break;
      case 'jobLevel': for (const [j, n] of Object.entries(v)) if ((s.jobs[j]?.level ?? -1) < n) return false; break;
      case 'partnersMin': if (R.partners().length < v) return false; break;
      case 'partnersMax': if (R.partners().length > v) return false; break;
      case 'dating': if (!toArr(v).every(x => s.chars[x]?.status === 'dating')) return false; break;
      case 'notDating': if (toArr(v).some(x => s.chars[x]?.status === 'dating')) return false; break;
      case 'seen': if (!toArr(v).every(x => s.seen[x])) return false; break;
      case 'notSeen': if (toArr(v).some(x => s.seen[x])) return false; break;
      case 'venue': if (!toArr(v).includes(ctx.venue)) return false; break;
      case 'result': if (!toArr(v).includes(ctx.result)) return false; break;
      case 'harmonyMin': for (const [pk, n] of Object.entries(v)) { const [a, b] = pk.split('|'); if (R.affinity(a, b) < n) return false; } break;
      case 'chance': if (!ctx.recheck && rand() >= v) return false; break; // decided once, when a choice is offered
      case 'giftItem': if (!toArr(v).includes(ctx.vars?.item)) return false; break;
      case 'var': for (const [vk, n] of Object.entries(v)) if (getVar(vk) < n) return false; break;
      case 'varMax': for (const [vk, n] of Object.entries(v)) if (getVar(vk) > n) return false; break;
      case 'pastVar': for (const [vk, n] of Object.entries(v)) if (!(vk in s.vars) || s.day < s.vars[vk] + n) return false; break;
      case 'unseenDays': if (s.day - (cs?.lastSeen ?? 0) < v) return false; break;
      case 'away': if (toArr(v).some(x => !isAway(x)) ) return false; break;
      // Every current partner has agreed to an open relationship and knows about everyone else (no secrets),
      // and no partner is in a route state that makes a happy group impossible (an un-mended Ivy).
      case 'polyHealthy': if (R.polyHealthy({ allowAway: v === 'remote' }) !== !!v) return false; break;
      default: console.warn('Unknown condition key', k);
    }
  }
  return true;
}

/** Human-readable description of a condition (for locked choices). */
export function describeCond(c) {
  if (!c) return '';
  const parts = [];
  if (c.stat) for (const [st, n] of Object.entries(c.stat)) parts.push(`${D.stats.find(x => x.id === st)?.name ?? st} ${n}`);
  if (c.moneyMin) parts.push(`$${c.moneyMin}`);
  if (c.tierMin) parts.push(D.config.tiers[tierIdx(c.tierMin)]?.name);
  if (c.affMin) parts.push(`Affection ${c.affMin}`);
  if (c.item) parts.push(toArr(c.item).map(i => D.item[i]?.name ?? i).join(', '));
  if (c.unlock) parts.push(`Needs furniture (${c.unlock})`);
  if (c.comfortMin) parts.push(`Comfort ${c.comfortMin}`);
  if (c.outfitTag) parts.push(`${toArr(c.outfitTag).join('/')} outfit`);
  return parts.join(' · ') || 'Locked';
}

// ---------- effect language ----------
/** Apply an effect object. Unknown keys are reported. */
export function apply(fx, ctx = {}) {
  if (!fx) return;
  if (Array.isArray(fx)) return fx.forEach(f => apply(f, ctx));
  const s = G.s;
  const perChar = (v, fn) => {
    if (typeof v === 'number') { if (ctx.char) fn(ctx.char, v); }
    else for (const [id, n] of Object.entries(v)) fn(resolveId(id, ctx), n);
  };
  for (const [k, v] of Object.entries(fx)) {
    switch (k) {
      case 'aff': perChar(v, (id, n) => R.addAff(id, n)); break;
      case 'jealousy': perChar(v, (id, n) => { const c = s.chars[id]; if (c) c.jealousy = clamp(c.jealousy + n, 0, 100); }); break;
      case 'poly': perChar(v, (id, n) => { const c = s.chars[id]; if (c) c.poly = clamp(c.poly + n, 0, 100); }); break;
      case 'harmony': for (const [pk, n] of Object.entries(v)) { const [a, b] = pk.split('|').map(x => resolveId(x, ctx)); const key = pairKey(a, b); s.pairs[key] = clamp((s.pairs[key] || 0) + n, -50, 50); } break;
      case 'stat': for (const [st, n] of Object.entries(v)) addStat(st, n); break;
      case 'money': addMoney(v); if (v) note(`${v > 0 ? '+' : '-'}$${Math.abs(v)}`, v > 0 ? 'good' : 'warn'); break;
      case 'energy': addEnergy(v); break;
      case 'flag': toArr(v).forEach(f => (s.flags[f] = true)); break;
      case 'unflag': toArr(v).forEach(f => delete s.flags[f]); break;
      case 'item': for (const [id, n] of Object.entries(v)) { addItem(id, n); if (n > 0) note(`Got ${D.item[id]?.name ?? id}${n > 1 ? ' ×' + n : ''}.`, 'good'); } break;
      case 'met': if (ctx.char) s.chars[ctx.char].met = !!v; break;
      case 'status': R.setStatus(ctx.char, v); break;
      case 'breakup': R.breakUp(resolveId(v, ctx), { quiet: false }); break;
      case 'polyOK': {
        // true/false for this scene's character, or { id: true, ... } when several people agree at once (e.g. a triad)
        // A group agreeing together: each of them knows about the others in the group (not about anyone else).
        if (typeof v === 'object') {
          const group = Object.entries(v).map(([id, on]) => [resolveId(id, ctx), on]);
          for (const [id, on] of group) R.setPolyOK(id, on, { tell: on ? group.filter(([o]) => o !== id).map(([o]) => o) : [] });
        } else if (ctx.char) R.setPolyOK(ctx.char, v);
      } break;
      case 'tell': if (ctx.char) R.tell(ctx.char, toArr(v).map(x => resolveId(x, ctx))); break;
      case 'forget': if (ctx.char) { const c = s.chars[ctx.char]; c.knows = c.knows.filter(x => x !== resolveId(v, ctx)); } break;
      case 'exclusive': R.setExclusive(ctx.char, !!v); break;
      case 'queue': toArr(v).forEach(q => {
        const item = typeof q === 'string' ? { char: ctx.char, scene: q, vars: {} } : { vars: {}, ...q }; // complete record: survives save/load unchanged
        if (!s.queue.some(x => x.char === item.char && x.scene === item.scene)) s.queue.push(item);
      }); break;
      case 'move': s.location = v; break;
      case 'time': advance(v); break;
      case 'perf': for (const [j, n] of Object.entries(v)) if (s.jobs[j]) s.jobs[j].perf = clamp(s.jobs[j].perf + n, 0, 100); break;
      case 'chance': if (rand() < v.p) apply(v.fx, ctx); break;
      case 'note': note(v); break;
      case 'add': for (const [vk, n0] of Object.entries(v)) {
        // pacing: growth in the route meters listed in config.pacing.slowMeters is scaled (setbacks are not)
        const pc = D.config.pacing || {}, n = n0 > 0 && pc.slowMeters?.includes(vk) ? n0 * (pc.meterGainScale ?? 1) : n0;
        s.vars[vk] = clamp((s.vars[vk] || 0) + n, 0, 100);
      } break;
      case 'set': for (const [vk, n] of Object.entries(v)) s.vars[vk] = n; break;
      case 'atLeast': for (const [vk, n] of Object.entries(v)) s.vars[vk] = Math.max(s.vars[vk] || 0, n); break;
      case 'atMost': for (const [vk, n] of Object.entries(v)) s.vars[vk] = Math.min(s.vars[vk] || 0, n); break;
      case 'setDay': for (const [vk, n] of Object.entries(v)) s.vars[vk] = s.day + n; break;
      case 'away': for (const [id, n] of Object.entries(v)) {
        const who_ = resolveId(id, ctx); s.away[who_] = s.day + n;
        // leaving for good: drop anything still queued for them so they don't reappear
        if (n >= 365) s.queue = s.queue.filter(q => q.char !== who_);
      } break;
      case 'ending':
        // a recovered bad ending can't be awarded again during its grace window, whatever path reaches it
        if ((s.vars['_graceEnding.' + v.id] || 0) > s.day) { console.warn(`Ending ${v.id} held: recovery grace until day ${s.vars['_graceEnding.' + v.id]}`); break; }
        s.pendingEnding = { ...v }; break; // a copy: the scene id is attached to it later
      default: console.warn('Unknown effect key', k);
    }
  }
}

export function resolveId(id, ctx) {
  if (typeof id !== 'string') return id;
  if (id === '$char' || id === '$this') return ctx.char;
  if (id.startsWith('$')) return ctx.vars?.[id.slice(1)] ?? id;
  return id;
}

export { who };
