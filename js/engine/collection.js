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
// Stored per scene as a list of line fingerprints (who speaks + the exact text shown), across all playthroughs.
// A fingerprint survives lines being inserted or moved, and changes when a line's wording changes or a generic
// scene renders differently, so Skip never treats new or edited text as read. Older builds stored step indexes,
// which can't prove what text was read; those are dropped (conservatively) when first loaded or imported.
const FP = /^[0-9a-f]{8}$/;
const MAX_PER_SCENE = 600;
export function readKey(who, text) {
  const str = `${who ?? ''}|${text ?? ''}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}
function cleanRead(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const [sc, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    const fps = [...new Set(list.filter(x => typeof x === 'string' && FP.test(x)))].slice(0, MAX_PER_SCENE);
    if (fps.length) out[sc] = fps;
  }
  return out;
}
let readCache = null;
const readAll = () => (readCache ??= cleanRead(getJ(KEYS.read, {})));
export const isRead = (sceneId, fp) => !!readAll()[sceneId]?.includes(fp);
let flushT = null;
export function markRead(sceneId, fp) {
  if (!FP.test(fp)) return;
  const r = readAll(), list = (r[sceneId] ??= []);
  if (list.includes(fp) || list.length >= MAX_PER_SCENE) return;
  list.push(fp);
  clearTimeout(flushT); flushT = setTimeout(() => setJ(KEYS.read, readCache), 400); // batch writes while text flies by
}
export function flushRead() { clearTimeout(flushT); return readCache ? setJ(KEYS.read, readCache) : true; }
export function resetReadCache() { readCache = null; }

// ---------- backups ----------
export const BACKUP_FORMAT = 3; // 3: read history as line fingerprints (2: step indexes, still imported)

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

/** Accepts formats 3 and 2, the original { app, state } export, or a bare state object. Pure: touches nothing. */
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

/**
 * Work out what a backup's collection would add, validated against the game's own data, without writing anything.
 * Endings use the game's canonical title/kind/character (never the file's); unknown ids, malformed values and
 * old step-index read entries are rejected. `known`: { endings: Map(id -> ending), cgs: Set, scenes: Set }.
 */
export function planMerge(col, known) {
  const plan = { endings: {}, gallery: {}, read: {}, counts: { endings: 0, gallery: 0, read: 0, rejected: 0 } };
  const have = { endings: endingsFound(), gallery: cgsSeen(), read: readAll() };
  for (const [id, e] of Object.entries(col?.endings || {})) {
    const canon = known.endings.get(id);
    if (!canon || !isObj(e)) { plan.counts.rejected++; continue; }
    if (have.endings[id]) continue;
    const at = Number(e.at); plan.endings[id] = { title: canon.title, kind: canon.kind, char: canon.char, at: Number.isFinite(at) && at > 0 && at <= Date.now() + 864e5 ? at : Date.now() };
    plan.counts.endings++;
  }
  for (const [id, at] of Object.entries(col?.gallery || {})) {
    if (!known.cgs.has(id)) { plan.counts.rejected++; continue; }
    if (have.gallery[id]) continue;
    const t = Number(at); plan.gallery[id] = Number.isFinite(t) && t > 0 ? t : Date.now(); plan.counts.gallery++;
  }
  const incoming = cleanRead(col?.read);
  for (const [sc, list] of Object.entries(col?.read || {})) plan.counts.rejected += Array.isArray(list) ? list.length - (incoming[sc]?.length || 0) : 1;
  for (const [sc, fps] of Object.entries(incoming)) {
    if (!known.scenes.has(sc)) { plan.counts.rejected += fps.length; continue; }
    const cur = new Set(have.read[sc] || []), add = fps.filter(f => !cur.has(f)).slice(0, Math.max(0, MAX_PER_SCENE - cur.size));
    if (add.length) { plan.read[sc] = add; plan.counts.read += add.length; }
  }
  return plan;
}

/** Write a planned merge. All-or-nothing: if any write fails, earlier ones are put back. Returns { ok, error }. */
export function applyMerge(plan) {
  const before = { [KEYS.endings]: localStorage.getItem(KEYS.endings), [KEYS.gallery]: localStorage.getItem(KEYS.gallery), [KEYS.read]: localStorage.getItem(KEYS.read) };
  const endings = { ...endingsFound(), ...plan.endings }, gallery = { ...cgsSeen(), ...plan.gallery };
  const read = { ...readAll() };
  for (const [sc, add] of Object.entries(plan.read)) read[sc] = [...(read[sc] || []), ...add];
  const writes = [[KEYS.endings, endings], [KEYS.gallery, gallery], [KEYS.read, read]];
  for (let i = 0; i < writes.length; i++) {
    if (!setJ(writes[i][0], writes[i][1])) {
      for (let k = 0; k < i; k++) { try { const old = before[writes[k][0]]; if (old === null) localStorage.removeItem(writes[k][0]); else localStorage.setItem(writes[k][0], old); } catch { /* best effort */ } }
      readCache = null;
      return { ok: false, error: 'Browser storage is full or blocked, so nothing was added to your collection.' };
    }
  }
  readCache = read;
  return { ok: true };
}

/** Backwards-compatible wrapper: plan and apply in one step. Returns counts of what was added. */
export function mergeCollection(col, { knownEndings = null, knownCGs = null, knownScenes = null } = {}) {
  const asMap = knownEndings instanceof Map ? knownEndings : new Map([...(knownEndings || [])].map(id => [id, { title: '', kind: '', char: '' }]));
  const plan = planMerge(col, { endings: asMap, cgs: knownCGs || new Set(), scenes: knownScenes || new Set() });
  const r = applyMerge(plan);
  return r.ok ? { endings: plan.counts.endings, gallery: plan.counts.gallery, read: plan.counts.read } : { endings: 0, gallery: 0, read: 0, error: r.error };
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
