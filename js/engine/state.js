// Game state + save/load. G.s is the single source of truth for a playthrough.
import { D } from './data.js';

export const G = { s: null };

const KEY = 'pnwh.save.';
export const SAVE_SLOTS = ['auto', '1', '2', '3'];

export function newState(name) {
  const c = D.config;
  const chars = {};
  for (const id of D.romanceIds) {
    chars[id] = {
      met: false, aff: 0, status: 'none', // none | dating | ex
      poly: 0, polyOK: false, polyCooldown: 0,
      jealousy: 0, knows: [],              // partner ids this character knows about
      lastSeen: 0, dates: 0,
      daily: {},                           // talked/flirted/gifted/dated flags, reset every morning
      askCooldown: 0,
    };
  }
  return {
    v: c.saveVersion,
    name,
    day: 1, slot: 0,
    energy: c.maxEnergy,
    money: c.startMoney,
    location: c.startLocation,
    stats: { charm: 5, fitness: 5, smarts: 10, creativity: 5, style: 0, confidence: 5 },
    inventory: {},
    outfit: 'outfit_basic', outfits: ['outfit_basic'],
    furniture: { bed: 'bed_futon' }, ownedFurniture: ['bed_futon'],
    jobs: {},          // jobId -> { level, shifts, shiftsAtLevel, perf, lastShiftDay }
    chars,
    pairs: {},         // harmony bonus per pair key
    flags: {},
    seen: {},          // sceneId -> times seen
    exclusive: null,   // character id if player committed to monogamy
    queue: [],         // pending scenes: { char, scene, vars }
    vars: {},          // story counters, e.g. 'ivy.obsession'
    away: {},          // charId -> day they come back (hospital, jail, out of town…)
    pendingEnding: null,
    log: [],
    totals: { earned: 0, shifts: 0, dates: 0 },
  };
}

export function saveGame(slot = 'auto') {
  if (!G.s) return false;
  const s = G.s;
  const payload = {
    meta: { name: s.name, day: s.day, slot: s.slot, money: s.money, at: Date.now() },
    state: s,
  };
  try { localStorage.setItem(KEY + slot, JSON.stringify(payload)); return true; }
  catch (e) { console.error('Save failed', e); return false; }
}

export function loadGame(slot) {
  try {
    const raw = localStorage.getItem(KEY + slot);
    if (!raw) return false;
    const { state } = JSON.parse(raw);
    G.s = migrate(state);
    return true;
  } catch (e) { console.error('Load failed', e); return false; }
}

export function saveMeta(slot) {
  try {
    const raw = localStorage.getItem(KEY + slot);
    return raw ? JSON.parse(raw).meta : null;
  } catch { return null; }
}

export function deleteSave(slot) { localStorage.removeItem(KEY + slot); }

export function hasAnySave() { return SAVE_SLOTS.some(s => saveMeta(s)); }

export function latestSlot() {
  let best = null;
  for (const s of SAVE_SLOTS) { const m = saveMeta(s); if (m && (!best || m.at > best.at)) best = { ...m, slot: s }; }
  return best?.slot ?? null;
}

// Bring an older (or hand-edited) save up to the current shape. Anything that refers to content that
// no longer exists is dropped rather than left to crash the game later.
export function migrate(s) {
  if (!s || typeof s !== 'object' || typeof s.name !== 'string') throw new Error('Not a PNW Hearts save');
  const fresh = newState(s.name);
  for (const k of Object.keys(fresh)) if (s[k] === undefined || s[k] === null && fresh[k] !== null) s[k] = fresh[k];
  for (const k of ['chars', 'stats', 'inventory', 'jobs', 'pairs', 'flags', 'seen', 'vars', 'away', 'furniture', 'totals'])
    if (typeof s[k] !== 'object' || Array.isArray(s[k])) s[k] = fresh[k];
  for (const k of ['queue', 'log', 'outfits', 'ownedFurniture']) if (!Array.isArray(s[k])) s[k] = fresh[k];
  for (const id of D.romanceIds) {
    s.chars[id] = { ...fresh.chars[id], ...(s.chars[id] || {}) };
    const c = s.chars[id];
    c.knows = (Array.isArray(c.knows) ? c.knows : []).filter(x => D.chars[x]);
    if (!['none', 'dating', 'ex'].includes(c.status)) c.status = 'none';
    if (typeof c.daily !== 'object' || !c.daily) c.daily = {};
  }
  for (const id of Object.keys(s.chars)) if (!D.chars[id]) delete s.chars[id];
  for (const st of Object.keys(fresh.stats)) if (!Number.isFinite(s.stats[st])) s.stats[st] = 0;
  if (!D.loc[s.location]) s.location = D.config.startLocation;
  for (const id of Object.keys(s.inventory)) if (!D.item[id]) delete s.inventory[id];
  for (const id of Object.keys(s.jobs)) if (!D.job[id]) delete s.jobs[id];
  s.outfits = s.outfits.filter(id => D.item[id]); if (!s.outfits.length) s.outfits = fresh.outfits.slice();
  if (!s.outfits.includes(s.outfit)) s.outfit = s.outfits[0];
  s.ownedFurniture = s.ownedFurniture.filter(id => D.item[id]);
  for (const [slot, id] of Object.entries(s.furniture)) if (!D.item[id]) delete s.furniture[slot];
  s.queue = s.queue.filter(q => q && D.chars[q.char]);
  if (s.exclusive && !D.chars[s.exclusive]) s.exclusive = null;
  if (!Number.isFinite(s.day) || s.day < 1) s.day = 1;
  if (![0, 1, 2, 3].includes(s.slot)) s.slot = 0;
  s.pendingEnding = null; // a save is never taken mid-ending
  s.v = D.config.saveVersion;
  return s;
}
