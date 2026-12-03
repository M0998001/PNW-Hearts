// Device-wide progress that outlives any one playthrough: endings found, CGs seen, dialogue already read.
// Also the backup format (export/import), which can carry this collection along with a save.

const KEYS = { endings: 'pnwh.endings', gallery: 'pnwh.gallery', read: 'pnwh.read', prefs: 'pnwh.prefs' };
const getJ = (k, dflt) => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? v : dflt; } catch { return dflt; } };
const setJ = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

// ---------- endings ----------
export const endingsFound = () => getJ(KEYS.endings, {});
export function recordEnding(e) {
  const found = endingsFound();
  if (!found[e.id]) { found[e.id] = { title: e.title, kind: e.kind, char: e.char, at: Date.now() }; setJ(KEYS.endings, found); }
  return found;
}

// ---------- CG gallery ----------
export const cgsSeen = () => getJ(KEYS.gallery, {});
export function recordCG(id) {
  if (!id) return;
  const g = cgsSeen();
  if (!g[id]) { g[id] = Date.now(); setJ(KEYS.gallery, g); }
}

// ---------- read history (for skipping text you've already seen) ----------
// Stored per scene as a list of step indexes that have been shown, across all playthroughs.
let readCache = null;
const readAll = () => (readCache ??= getJ(KEYS.read, {}));
export const isRead = (sceneId, step) => !!readAll()[sceneId]?.includes(step);
let flushT = null;
export function markRead(sceneId, step) {
  const r = readAll(), list = (r[sceneId] ??= []);
  if (list.includes(step)) return;
  list.push(step);
  clearTimeout(flushT); flushT = setTimeout(() => setJ(KEYS.read, readCache), 400); // batch writes while text flies by
}
export function flushRead() { clearTimeout(flushT); if (readCache) setJ(KEYS.read, readCache); }
export function resetReadCache() { readCache = null; }

// ---------- backups ----------
export const BACKUP_FORMAT = 2;

/** Everything a player would want to carry to a new device. */
export function buildBackup(state) {
  flushRead();
  return {
    app: 'pnw-hearts', format: BACKUP_FORMAT, exported: new Date().toISOString(),
    state,
    collection: { endings: endingsFound(), gallery: cgsSeen(), read: readAll() },
    prefs: getJ(KEYS.prefs, {}),
  };
}

/** Accepts format 2, the original { app, state } export, or a bare state object. */
export function parseBackup(raw) {
  if (!isObj(raw)) throw new Error("That file isn't a PNW Hearts backup.");
  if (raw.format > BACKUP_FORMAT) throw new Error('This backup is from a newer version of PNW Hearts. Reload the page to update, then try again.');
  const state = isObj(raw.state) ? raw.state : (raw.app ? null : raw);
  const col = isObj(raw.collection) ? raw.collection : {};
  return {
    state,
    collection: { endings: isObj(col.endings) ? col.endings : {}, gallery: isObj(col.gallery) ? col.gallery : {}, read: isObj(col.read) ? col.read : {} },
    prefs: isObj(raw.prefs) ? raw.prefs : null,
  };
}

/** Merge collectibles from a backup into this device: discoveries are only ever added, never removed. */
export function mergeCollection(col, { knownEndings = null, knownCGs = null, knownScenes = null } = {}) {
  const added = { endings: 0, gallery: 0 };
  const endings = endingsFound();
  for (const [id, e] of Object.entries(col.endings || {})) {
    if (!isObj(e) || (knownEndings && !knownEndings.has(id))) continue;
    if (!endings[id]) { endings[id] = { title: String(e.title || ''), kind: e.kind, char: e.char, at: Number(e.at) || Date.now() }; added.endings++; }
  }
  setJ(KEYS.endings, endings);
  const g = cgsSeen();
  for (const [id, at] of Object.entries(col.gallery || {})) {
    if (knownCGs && !knownCGs.has(id)) continue;
    if (!g[id]) { g[id] = Number(at) || Date.now(); added.gallery++; }
  }
  setJ(KEYS.gallery, g);
  const r = readAll();
  for (const [sc, steps] of Object.entries(col.read || {})) {
    if (!Array.isArray(steps) || (knownScenes && !knownScenes.has(sc))) continue;
    const set = new Set(r[sc] || []);
    for (const i of steps) if (Number.isInteger(i) && i >= 0) set.add(i);
    r[sc] = [...set];
  }
  flushRead();
  return added;
}

/** Settings from a backup: only known keys, only valid values. */
export function sanitizePrefs(p) {
  const out = {};
  if (!isObj(p)) return out;
  if (['normal', 'large'].includes(p.text)) out.text = p.text;
  for (const k of ['reduceMotion', 'spoilers', 'skipUnread', 'warningsSeen']) if (typeof p[k] === 'boolean') out[k] = p[k];
  if (['off', 'slow', 'normal', 'fast'].includes(p.auto)) out.auto = p.auto;
  return out;
}
