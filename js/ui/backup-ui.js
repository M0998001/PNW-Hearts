// Protecting saves: the autosave guard (new game / switching playthroughs), backup export and import.
import { D } from '../engine/data.js';
import { G, saveGame, loadGame, saveMeta, readSave, copySave, migrate, snapshotId, rawSave } from '../engine/state.js';
import { buildBackup, parseBackup, planMerge, applyMerge, sanitizePrefs } from '../engine/collection.js';
import { el, esc, sheet, closeSheet, confirmSheet, toast, prefs, setPref } from './dom.js';

const MANUAL = ['1', '2', '3'];
const slotLabel = s => (s === 'auto' ? 'Autosave' : `Slot ${s}`);
const metaLine = m => (m ? `${esc(m.name)} · Day ${m.day} · $${Number(m.money).toLocaleString()}` : 'Empty');

/** Download a backup file for `state` (defaults to the game in progress). */
export function downloadBackup(state = G.s) {
  const blob = new Blob([JSON.stringify(buildBackup(state), null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `pnw-hearts-${(state?.name || 'collection').replace(/[^\w-]/g, '')}${state ? '-day' + state.day : ''}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  // the browser reports nothing back, so don't claim it landed
  toast('Backup file sent to your downloads (with your endings and gallery). Check it saved, then keep it somewhere safe (Files, iCloud, email).', 'info');
}

/** Pick a manual slot to write into. Empty slots are offered first; overwriting one needs a second, explicit yes. */
/** Choose a manual slot. `exclude`: slots that must not be chosen (shown, but disabled, with the reason). */
export function pickSlot(title, { exclude = [], why = 'the save you are loading' } = {}) {
  return new Promise(res => {
    const b = sheet(`<h2>${esc(title)}</h2>${MANUAL.map(s => { const m = saveMeta(s), off = exclude.includes(s); return `<button class="action" data-s="${s}" ${off ? 'disabled aria-disabled="true"' : ''}><div class="a-main"><div class="a-title">${slotLabel(s)}${off ? ` (${esc(why)})` : m ? ' (in use)' : ''}</div><div class="a-desc">${metaLine(m)}</div></div><span class="a-go">${off ? '' : '›'}</span></button>`; }).join('')}
      <button class="btn wide ghost" data-s="cancel">Cancel</button>`, { onClose: () => res(null), label: title });
    b.addEventListener('click', async e => {
      const s = e.target.closest('[data-s]')?.dataset.s;
      if (!s) return;
      closeSheet();
      if (s === 'cancel') return res(null);
      if (exclude.includes(s)) return res(null); // never hand back an excluded slot, even if the button is forced
      const m = saveMeta(s);
      if (m && !(await confirmSheet(`Replace ${slotLabel(s)} (${m.name}, Day ${m.day})? That save will be gone.`, 'Replace'))) return res(null);
      res(s);
    });
  });
}

/**
 * Before anything that would replace the autosave (a new game, loading any other save, even an older one of the
 * same playthrough), offer to keep it. Resolves true to go ahead, false to cancel.
 *
 * Saves are compared by content (snapshotId), not by playthrough id, day or revision: a Day 12 save of the same
 * playthrough is a different timeline from a Day 25 autosave. The prompt is skipped only when nothing would be
 * lost: the target *is* the autosave, or an identical copy of the autosave already sits in a manual slot.
 *
 * @param {{ target?: string|null, action?: string }} opts  target: the slot about to be loaded (null for New Game)
 */
export function guardAutosave({ target = null, action = 'Starting a new game' } = {}) {
  const m = saveMeta('auto');
  if (!m || target === 'auto') return Promise.resolve(true);
  const autoId = snapshotId('auto');
  if (!autoId) return Promise.resolve(true); // unreadable autosave: nothing recoverable to protect (the load itself is validated)
  if (target && snapshotId(target) === autoId) return Promise.resolve(true);
  if (MANUAL.some(s => snapshotId(s) === autoId)) return Promise.resolve(true); // an exact copy is already kept
  const targetRaw = target ? rawSave(target) : null; // the save being loaded must come through untouched
  return new Promise(res => {
    const draw = (msg = '') => {
      const empty = MANUAL.find(s => !saveMeta(s) && s !== target);
      const b = sheet(`<h2>Keep your current game?</h2>
        <p>${esc(action)} will replace your autosave: <b>${metaLine(m)}</b>.</p>
        ${msg ? `<p class="tiny warn">${esc(msg)}</p>` : ''}
        <div class="stack">
          ${empty ? `<button class="btn wide" data-g="copy">Keep a copy in Slot ${empty}</button>` : '<button class="btn wide" data-g="pick">Keep a copy in a save slot…</button>'}
          <button class="btn wide ghost" data-g="export">Export a backup file</button>
          <button class="btn wide danger ghost" data-g="go">Continue without keeping it</button>
          <button class="btn wide ghost" data-g="no">Cancel</button>
        </div>`, { onClose: () => res(false), label: 'Keep your current game?' });
      b.addEventListener('click', async e => {
        const g = e.target.closest('[data-g]')?.dataset.g;
        if (!g) return;
        if (g === 'export') { const st = readSave('auto'); if (st) downloadBackup(st); else toast("Couldn't read the autosave to export it.", 'bad'); return; }
        closeSheet();
        if (g === 'no') return res(false);
        if (g === 'go') return res(true);
        const slot = g === 'copy' ? empty : await pickSlot('Copy your autosave to…', { exclude: target ? [target] : [] });
        if (!slot || slot === target) return draw();
        if (copySave('auto', slot) && snapshotId(slot) === autoId && (!target || rawSave(target) === targetRaw)) { toast(`Your game is safe in Slot ${slot}.`, 'good'); res(true); }
        else draw("Couldn't copy the save: browser storage is full or blocked, so nothing was replaced. Try exporting a backup, or cancel.");
      });
    };
    draw();
  });
}

/**
 * Load a slot safely: check it can be read *before* anything is replaced, protect the autosave, then load.
 * `inGame`: first write the game in progress to the autosave so unsaved progress is what gets protected.
 * Resolves true if the slot was loaded.
 */
export async function safeLoad(slot, { inGame = false, action } = {}) {
  if (!readSave(slot)) { toast("That save couldn't be read. It may be damaged; nothing was changed.", 'bad'); return false; }
  if (inGame && G.s && !saveGame('auto')) {
    if (!(await confirmSheet("Your current progress couldn't be autosaved (storage is full or blocked). Load anyway and lose it?", 'Load anyway'))) return false;
  }
  if (!(await guardAutosave({ target: slot, action: action || `Loading ${slotLabel(slot).toLowerCase()}` }))) return false;
  if (!loadGame(slot)) { toast("That save couldn't be loaded; nothing was changed.", 'bad'); return false; }
  return true;
}

/** Validate and normalize a *copy* of an imported state. Returns { state } or { error }; never touches the game. */
export function checkImport(raw) {
  try {
    if (!raw) throw new Error("That backup doesn't contain a saved game.");
    const st = migrate(JSON.parse(JSON.stringify(raw)));
    if (!Number.isFinite(raw.day) && !(typeof raw.day === 'string' && Number.isFinite(Number(raw.day)))) throw new Error('This save has no valid day');
    return { state: st };
  } catch (e) { return { error: e.message }; }
}

/**
 * Import a backup file. Nothing is written until the player has seen what the file holds and chosen:
 *   1. read + parse + validate everything (the save via migrate, the collection against game data)
 *   2. a summary sheet: the save (or why it can't be used), what the collection would add, then
 *      "Import save and collection" / "Collection only" / Cancel
 *   3. writes: the save into a slot (occupied slots ask), then the collection (all-or-nothing), then settings if
 *      asked. A failed write is reported as such, never as a success.
 */
export function importBackup({ onDone = () => {} } = {}) {
  const inp = el('<input type="file" accept="application/json,.json" hidden>');
  document.body.appendChild(inp);
  inp.onchange = async () => {
    const f = inp.files[0]; inp.remove();
    if (!f) return;
    if (f.size > 4e6) return toast("That file is too big to be a PNW Hearts backup.", 'bad');
    let parsed;
    try { parsed = parseBackup(JSON.parse(await f.text())); } catch (e) { return toast(e instanceof SyntaxError ? "That file isn't a PNW Hearts backup." : e.message, 'bad'); }
    const choice = await reviewImport(parsed);
    if (choice) await applyImport(parsed, choice);
    onDone();
  };
  inp.click();
}

/** Validate a parsed backup without writing anything. Exported for tests. */
export function planImport(parsed) {
  const save = parsed.state ? checkImport(parsed.state) : { error: "This backup doesn't contain a saved game." };
  const collection = planMerge(parsed.collection, {
    endings: new Map(D.endings.map(e => [e.id, e])), cgs: new Set(Object.keys(D.cg || {})), scenes: new Set(Object.keys(D.scenes)),
  });
  const p = sanitizePrefs(parsed.prefs), cur = prefs();
  const prefsDiffer = Object.keys(p).some(k => p[k] !== cur[k]);
  return { save, collection, prefs: p, prefsDiffer };
}

function plural(n, one, many = one + 's') { return `${n} ${n === 1 ? one : many}`; }
function reviewImport(parsed) {
  const plan = planImport(parsed), c = plan.collection.counts;
  const adds = [c.endings && plural(c.endings, 'new ending'), c.gallery && plural(c.gallery, 'new illustration'), c.read && plural(c.read, 'read line')].filter(Boolean);
  const hasCol = adds.length > 0;
  return new Promise(res => {
    const st = plan.save.state;
    const b = sheet(`<h2>Import this backup?</h2>
      <p><b>Saved game:</b> ${st ? `${esc(st.name)} · Day ${st.day} · $${Number(st.money).toLocaleString()}. It goes into a save slot you choose; your current game isn't changed.` : `none usable (${esc(plan.save.error)}).`}</p>
      <p><b>Collection:</b> ${hasCol ? `adds ${esc(adds.join(', '))}. Nothing you've already found is removed.` : 'nothing new for this device.'}${c.rejected ? ` <span class="tiny muted">(${plural(c.rejected, 'entry', 'entries')} not from this version of the game ignored)</span>` : ''}</p>
      ${plan.prefsDiffer ? '<p class="tiny muted">It also has different settings; you\'ll be asked about those separately.</p>' : ''}
      <div class="stack">
        ${st ? `<button class="btn wide" data-i="all">${hasCol ? 'Import save and collection' : 'Import save'}</button>` : ''}
        ${hasCol ? `<button class="btn wide ${st ? 'ghost' : ''}" data-i="col">${st ? 'Collection only' : 'Add to my collection'}</button>` : ''}
        <button class="btn wide ghost" data-i="no">Cancel</button>
      </div>`, { onClose: () => res(null), label: 'Import this backup?' });
    b.addEventListener('click', e => {
      const i = e.target.closest('[data-i]')?.dataset.i; if (!i) return;
      closeSheet(); res(i === 'no' ? null : { mode: i, plan });
    });
  });
}

async function applyImport(parsed, { mode, plan }) {
  const msgs = [];
  if (mode === 'all') {
    const st = plan.save.state;
    const empty = MANUAL.find(s => !saveMeta(s));
    const slot = empty && await confirmSheet(`Put ${st.name}'s save (Day ${st.day}) in Slot ${empty}?`, 'Import') ? empty
      : empty ? null : await pickSlot(`Import ${st.name}'s save (Day ${st.day}) into…`);
    if (!slot) { toast('Import canceled. Nothing was changed.', 'info'); return; }
    if (!saveGame(slot, st)) { toast("Couldn't write the save: browser storage is full or blocked. Nothing was imported.", 'bad'); return; }
    msgs.push(`Save imported into Slot ${slot}`);
  }
  const c = plan.collection.counts;
  if (c.endings || c.gallery || c.read) {
    const r = applyMerge(plan.collection);
    if (r.ok) msgs.push(`collection updated (${[c.endings && plural(c.endings, 'ending'), c.gallery && plural(c.gallery, 'illustration'), c.read && plural(c.read, 'read line')].filter(Boolean).join(', ')})`);
    else { toast(`${msgs.length ? msgs[0] + ', but ' : ''}${r.error}`, 'bad'); return; }
  }
  toast(msgs.length ? `${msgs.join('; ')}.${mode === 'all' ? ' Load it from the save list.' : ''}` : 'Nothing new to add.', msgs.length ? 'good' : 'info');
  if (plan.prefsDiffer && await confirmSheet('Also use the settings saved in this backup (text size, motion, skipping)?', 'Use them', 'Keep mine'))
    for (const [k, v] of Object.entries(plan.prefs)) setPref(k, v);
}
