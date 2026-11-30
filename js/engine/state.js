// Game state + save/load. G.s is the single source of truth for a playthrough.
import { D } from './data.js';

export const G = { s: null };

const KEY = 'pnwh.save.';
export const SAVE_SLOTS = ['auto', '1', '2', '3'];

export const newPid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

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
    pid: newPid(),     // playthrough id: recovery never restores a different playthrough
    rev: 0,            // autosave revision for this playthrough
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

export function saveGame(slot = 'auto', s = G.s) {
  if (!s) return false;
  if (slot === 'auto') s.rev = (s.rev || 0) + 1;
  const payload = {
    meta: { name: s.name, day: s.day, slot: s.slot, money: s.money, at: Date.now(), pid: s.pid, rev: s.rev },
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
const num = (v, lo, hi, dflt = lo) => { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
const int = (v, lo, hi, dflt = lo) => Math.round(num(v, lo, hi, dflt));
const obj = v => v && typeof v === 'object' && !Array.isArray(v);

export function migrate(s) {
  if (!obj(s) || typeof s.name !== 'string' || !s.name.trim() || s.name.length > 40) throw new Error('Not a PNW Hearts save');
  if (Number.isFinite(s.v) && s.v > D.config.saveVersion) throw new Error('This save is from a newer version of PNW Hearts. Reload the page to update, then try again.');
  if (s.money !== undefined && !Number.isFinite(typeof s.money === 'string' ? Number(s.money) : s.money)) throw new Error('This save has an invalid amount of money');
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
  const c = D.config;
  for (const st of Object.keys(fresh.stats)) s.stats[st] = num(s.stats[st], 0, c.statMax, 0);
  for (const k of Object.keys(s.stats)) if (!(k in fresh.stats)) delete s.stats[k];
  s.money = Math.round(num(s.money, -1e7, 1e9, fresh.money));
  s.energy = num(s.energy, 0, c.maxEnergy, c.maxEnergy);
  if (typeof s.pid !== 'string' || !s.pid) s.pid = fresh.pid;
  s.rev = int(s.rev, 0, 1e9, 0);
  for (const id of D.romanceIds) {
    const ch = s.chars[id];
    ch.met = !!ch.met; ch.polyOK = !!ch.polyOK;
    ch.aff = num(ch.aff, 0, 100, 0); ch.poly = num(ch.poly, 0, 100, 0); ch.jealousy = num(ch.jealousy, 0, 100, 0);
    for (const k of ['polyCooldown', 'askCooldown', 'lastSeen', 'dates']) ch[k] = int(ch[k], 0, 1e6, 0);
    ch.knows = [...new Set(ch.knows)].filter(x => x !== id);
  }
  for (const [id, j] of Object.entries(s.jobs)) {
    if (!obj(j)) { delete s.jobs[id]; continue; }
    j.level = int(j.level, 0, D.job[id].levels.length - 1, 0);
    for (const k of ['shifts', 'shiftsAtLevel', 'lastShiftDay']) j[k] = int(j[k], 0, 1e6, 0);
    j.perf = num(j.perf, 0, 100, 0);
  }
  for (const [id, n] of Object.entries(s.inventory)) { const q = int(n, 0, 999, 0); if (q > 0) s.inventory[id] = q; else delete s.inventory[id]; }
  for (const [k, v] of Object.entries(s.vars)) { if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) s.vars[k] = Number(v); else if (!Number.isFinite(v)) delete s.vars[k]; }
  for (const k of Object.keys(s.flags)) s.flags[k] = !!s.flags[k];
  for (const [k, v] of Object.entries(s.seen)) s.seen[k] = int(v, 0, 1e6, 1);
  for (const [k, v] of Object.entries(s.away)) if (!D.chars[k] || !Number.isFinite(v)) delete s.away[k];
  for (const [k, v] of Object.entries(s.pairs)) if (!Number.isFinite(v)) delete s.pairs[k];
  s.totals = { ...fresh.totals, ...s.totals };
  for (const k of Object.keys(s.totals)) s.totals[k] = int(s.totals[k], 0, 1e9, 0);
  s.log = s.log.filter(x => typeof x === 'string' || obj(x)).slice(-200);
  if (!D.loc[s.location]) s.location = D.config.startLocation;
  for (const id of Object.keys(s.inventory)) if (!D.item[id]) delete s.inventory[id];
  for (const id of Object.keys(s.jobs)) if (!D.job[id]) delete s.jobs[id];
  s.outfits = s.outfits.filter(id => D.item[id]); if (!s.outfits.length) s.outfits = fresh.outfits.slice();
  if (!s.outfits.includes(s.outfit)) s.outfit = s.outfits[0];
  s.ownedFurniture = s.ownedFurniture.filter(id => D.item[id]);
  for (const [slot, id] of Object.entries(s.furniture)) if (!D.item[id]) delete s.furniture[slot];
  s.queue = s.queue.filter(q => obj(q) && D.chars[q.char] && typeof q.scene === 'string' && (D.scenes[q.scene] || D.pools[q.char]?.[q.scene]));
  // exclusive means closed: it can't point at an ex, a stranger, or someone who agreed to an open relationship
  if (s.exclusive && (!D.chars[s.exclusive] || s.chars[s.exclusive].status !== 'dating' || s.chars[s.exclusive].polyOK)) s.exclusive = null;
  s.day = int(s.day, 1, 1e5, 1);
  s.slot = int(s.slot, 0, 3, 0);
  s.pendingEnding = null; // a save is never taken mid-ending
  s.v = D.config.saveVersion;
  return s;
}
