// Test harness: loads the real game data and engine in Node (no browser, no dependencies).
// fetch() is served from the repo, localStorage is an in-memory Map.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

globalThis.fetch = async p => {
  try {
    const txt = await readFile(path.join(ROOT, p), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(txt), text: async () => txt };
  } catch { return { ok: false, status: 404 }; }
};
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
  clear: () => store.clear(),
  key: i => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};

// ---- issue capture ----
// quiet(fn) keeps engine warnings out of test output. Inside captureIssues(fn) they are *recorded* instead of
// dropped (with the scene and day they happened in), so the stress tool can fail on them. Both restore whatever
// logger was there before, so they nest correctly.
const sinks = [];
export const where = { scene: null, seed: null }; // set by tools/autoplay.mjs while a scene plays
export function report(kind, msg, extra = {}) {
  const top = sinks[sinks.length - 1];
  if (top) top.push({ kind, msg: String(msg).slice(0, 300), scene: where.scene, seed: where.seed, day: ST?.G?.s?.day ?? null, ...extra });
}
export function captureIssues(fn) {
  const got = []; sinks.push(got);
  const prevW = console.warn, prevE = console.error;
  console.warn = (...a) => report('warning', a.map(String).join(' '));
  console.error = (...a) => report('error', a.map(x => (x instanceof Error ? x.message : String(x))).join(' '));
  try { return { result: fn(), issues: got }; }
  finally { console.warn = prevW; console.error = prevE; sinks.pop(); }
}
export const quiet = fn => {
  const prev = console.warn;
  console.warn = (...a) => { if (sinks.length) report('warning', a.map(String).join(' ')); };
  try { return fn(); } finally { console.warn = prev; }
};

export const { D, loadData } = await import('../js/engine/data.js');
export const ST = await import('../js/engine/state.js');
export const L = await import('../js/engine/logic.js');
export const R = await import('../js/engine/romance.js');
export const DL = await import('../js/engine/dialogue.js');
await loadData('data/');
export const G = ST.G;

/** Fresh game, optionally tweaked. */
export function fresh(name = 'Tess', mut) {
  localStorage.clear();
  G.s = ST.newState(name);
  if (mut) mut(G.s);
  return G.s;
}

/** Deterministic Math.random for a block. */
export function seeded(seed, fn) {
  const orig = Math.random; let x = seed >>> 0 || 1;
  Math.random = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}

/** Play a scene headlessly. pick(options, step) returns the option to take. Returns the transcript. */
export function play(sceneOrId, ctx = {}, pick = o => o.find(x => !x.locked)) {
  const sc = typeof sceneOrId === 'string' ? D.scenes[sceneOrId] : sceneOrId;
  if (!sc) throw new Error('No scene ' + sceneOrId);
  const r = new DL.Runner(sc, ctx), out = [];
  for (let k = 0; k < 2000; k++) {
    const st = r.next();
    if (st.type === 'end') return out;
    if (st.type === 'say') out.push(st.text);
    else { const o = pick(st.options, out); out.push('> ' + o.text); r.choose(o.index); }
  }
  throw new Error('Scene did not end: ' + sc.id);
}
