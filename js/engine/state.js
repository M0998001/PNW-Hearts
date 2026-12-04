// Game state + save/load. G.s is the single source of truth for a playthrough.
import { D, who } from './data.js';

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
  try {
    const text = JSON.stringify(payload);
    localStorage.setItem(KEY + slot, text);
    return localStorage.getItem(KEY + slot) === text; // only a save we can read back counts
  } catch (e) { console.error('Save failed', e); return false; }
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

/** A migrated copy of a slot's game, without loading it (null if empty or unreadable). */
export function readSave(slot) {
  try { const raw = localStorage.getItem(KEY + slot); return raw ? migrate(JSON.parse(raw).state) : null; }
  catch (e) { console.error('Read failed', e); return null; }
}

/** Copy one slot to another verbatim, and check it actually landed (storage can be full or blocked). */
export function copySave(from, to) {
  try {
    const raw = localStorage.getItem(KEY + from); if (!raw) return false;
    localStorage.setItem(KEY + to, raw);
    return localStorage.getItem(KEY + to) === raw;
  } catch (e) { console.error('Copy failed', e); return false; }
}

// ---- snapshot identity: two saves are "the same" only if their game state is identical ----
// (pid/day/rev can't tell branches apart: loading Day 12 and playing on gives a different Day 25.)
function hash64(str) {
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ str.length;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 0x01000193); h2 = Math.imul(h2 ^ c, 0x5bd1e995); h2 ^= h2 >>> 15; }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}
/** Content fingerprint of a game state, ignoring only the autosave counter `rev` (bumped by every autosave). */
export function snapshotOf(state) { const { rev, ...rest } = state || {}; return hash64(JSON.stringify(rest)); }
/** The stored text of a slot (null if empty or storage is unreadable). */
export function rawSave(slot) { try { return localStorage.getItem(KEY + slot); } catch { return null; } }
/** Fingerprint of what's stored in a slot, or null if empty/unreadable. */
export function snapshotId(slot) {
  try { const raw = localStorage.getItem(KEY + slot); return raw ? snapshotOf(JSON.parse(raw).state) : null; }
  catch { return null; }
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
  const c = D.config;
  const isA = (id, type) => typeof id === 'string' && D.item[id]?.type === type;
  for (const k of Object.keys(fresh)) if (s[k] === undefined || s[k] === null && fresh[k] !== null) s[k] = fresh[k];
  for (const k of ['chars', 'stats', 'inventory', 'jobs', 'pairs', 'flags', 'seen', 'vars', 'away', 'furniture', 'totals'])
    if (!obj(s[k])) s[k] = fresh[k];
  for (const k of ['queue', 'log', 'outfits', 'ownedFurniture']) if (!Array.isArray(s[k])) s[k] = fresh[k];

  // ---- characters: only known ids, every field the right type ----
  for (const id of Object.keys(s.chars)) if (!D.chars[id]) delete s.chars[id];
  for (const id of D.romanceIds) {
    const ch = s.chars[id] = { ...fresh.chars[id], ...(obj(s.chars[id]) ? s.chars[id] : {}) };
    if (!['none', 'dating', 'ex'].includes(ch.status)) ch.status = 'none';
    if (!obj(ch.daily)) ch.daily = {};
    ch.met = !!ch.met || ch.status !== 'none'; ch.polyOK = !!ch.polyOK && ch.status === 'dating';
    ch.aff = num(ch.aff, 0, 100, 0); ch.poly = num(ch.poly, 0, 100, 0); ch.jealousy = num(ch.jealousy, 0, 100, 0);
    for (const k of ['polyCooldown', 'askCooldown', 'lastSeen', 'dates']) ch[k] = int(ch[k], 0, 1e6, 0);
    ch.knows = [...new Set(Array.isArray(ch.knows) ? ch.knows : [])].filter(x => D.chars[x] && x !== id);
  }
  // exclusive means closed: it can't point at an ex, a stranger, or someone who agreed to an open relationship
  if (s.exclusive && (!D.chars[s.exclusive] || s.chars[s.exclusive].status !== 'dating' || s.chars[s.exclusive].polyOK)) s.exclusive = null;

  // ---- player ----
  for (const st of Object.keys(fresh.stats)) s.stats[st] = num(s.stats[st], 0, c.statMax, 0);
  for (const k of Object.keys(s.stats)) if (!(k in fresh.stats)) delete s.stats[k];
  s.money = Math.round(num(s.money, -1e7, 1e9, fresh.money));
  s.energy = num(s.energy, 0, c.maxEnergy, c.maxEnergy);
  if (typeof s.pid !== 'string' || !s.pid) s.pid = fresh.pid;
  s.rev = int(s.rev, 0, 1e9, 0);
  s.day = int(s.day, 1, 1e5, 1);
  s.slot = int(s.slot, 0, 3, 0);
  if (!D.loc[s.location]) s.location = c.startLocation;

  // ---- jobs: drop unknown ids *before* reading their definitions ----
  for (const [id, j] of Object.entries(s.jobs)) {
    if (!D.job[id] || !obj(j)) { delete s.jobs[id]; continue; }
    j.level = int(j.level, 0, D.job[id].levels.length - 1, 0);
    for (const k of ['shifts', 'shiftsAtLevel', 'lastShiftDay', 'since']) j[k] = int(j[k], 0, 1e6, 0);
    j.lastShiftSlot = int(j.lastShiftSlot, -1, 3, -1);
    j.perf = num(j.perf, 0, 100, 0);
  }
  while (Object.keys(s.jobs).length > c.maxJobs) delete s.jobs[Object.keys(s.jobs).pop()];

  // ---- items: inventory holds only stackable items; outfits and furniture are owned lists ----
  for (const [id, n] of Object.entries(s.inventory)) {
    const q = int(n, 0, 999, 0);
    if (q > 0 && D.item[id] && !['outfit', 'furniture'].includes(D.item[id].type)) s.inventory[id] = q; else delete s.inventory[id];
  }
  s.outfits = [...new Set(s.outfits.filter(id => isA(id, 'outfit')))];
  if (!s.outfits.length) s.outfits = fresh.outfits.slice();
  if (!s.outfits.includes(s.outfit)) s.outfit = s.outfits[0];
  s.ownedFurniture = [...new Set(s.ownedFurniture.filter(id => isA(id, 'furniture')))];
  for (const id of fresh.ownedFurniture) if (!s.ownedFurniture.includes(id)) s.ownedFurniture.unshift(id); // the starter futon can't be lost
  const slots = new Set(D.furnitureSlots.map(x => x.id)), placed = {};
  for (const [slot, id] of Object.entries(s.furniture)) if (slots.has(slot) && s.ownedFurniture.includes(id) && D.item[id].slot === slot) placed[slot] = id;
  for (const [slot, id] of Object.entries(fresh.furniture)) placed[slot] ??= id;
  s.furniture = placed;

  // ---- story state ----
  for (const [k, v] of Object.entries(s.vars)) {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    if (Number.isFinite(n)) s.vars[k] = n; else delete s.vars[k];
  }
  for (const k of Object.keys(s.flags)) s.flags[k] = !!s.flags[k];
  for (const [k, v] of Object.entries(s.seen)) s.seen[k] = int(v, 0, 1e6, 1);
  for (const [k, v] of Object.entries(s.away)) { const n = Number(v); if (!D.chars[k] || !Number.isFinite(n)) delete s.away[k]; else s.away[k] = Math.round(n); }
  for (const [k, v] of Object.entries(s.pairs)) { const [a, b] = k.split('|'); if (!Number.isFinite(v) || !who(a) || !who(b)) delete s.pairs[k]; }
  s.queue = s.queue.filter(q => obj(q) && D.chars[q.char] && typeof q.scene === 'string' && (D.scenes[q.scene] || D.pools[q.char]?.[q.scene] || ['confront', 'jealous'].includes(q.scene)))
    .map(q => ({ ...q, vars: obj(q.vars) ? q.vars : {} }));
  s.totals = { ...fresh.totals, ...(obj(s.totals) ? s.totals : {}) };
  for (const k of Object.keys(s.totals)) s.totals[k] = int(s.totals[k], 0, 1e9, 0);
  s.log = s.log.filter(x => typeof x === 'string' || obj(x)).slice(-200);
  s.pendingEnding = null; // a save is never taken mid-ending
  s.v = D.config.saveVersion;
  return s;
}
