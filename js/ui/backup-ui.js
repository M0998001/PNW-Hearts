// Protecting saves: the autosave guard (new game / switching playthroughs), backup export and import.
import { D } from '../engine/data.js';
import { G, saveGame, saveMeta, readSave, copySave, migrate } from '../engine/state.js';
import { buildBackup, parseBackup, mergeCollection, sanitizePrefs } from '../engine/collection.js';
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
  toast('Backup exported, including your endings and gallery. Keep it somewhere safe (Files, iCloud, email).', 'good');
}

/** Pick a manual slot to write into. Empty slots are offered first; overwriting one needs a second, explicit yes. */
export function pickSlot(title) {
  return new Promise(res => {
    const b = sheet(`<h2>${esc(title)}</h2>${MANUAL.map(s => { const m = saveMeta(s); return `<button class="action" data-s="${s}"><div class="a-main"><div class="a-title">${slotLabel(s)}${m ? ' (in use)' : ''}</div><div class="a-desc">${metaLine(m)}</div></div><span class="a-go">›</span></button>`; }).join('')}
      <button class="btn wide ghost" data-s="cancel">Cancel</button>`, { onClose: () => res(null), label: title });
    b.addEventListener('click', async e => {
      const s = e.target.closest('[data-s]')?.dataset.s;
      if (!s) return;
      closeSheet();
      if (s === 'cancel') return res(null);
      const m = saveMeta(s);
      if (m && !(await confirmSheet(`Replace ${slotLabel(s)} (${m.name}, Day ${m.day})? That save will be gone.`, 'Replace'))) return res(null);
      res(s);
    });
  });
}

/**
 * Before anything that would replace the autosave with a different playthrough (a new game, loading another
 * save), offer to keep it. Resolves true to go ahead, false to cancel.
 */
export function guardAutosave(nextPid, action = 'Starting a new game') {
  const m = saveMeta('auto');
  if (!m || (nextPid && m.pid === nextPid)) return Promise.resolve(true);
  // already kept? (a manual slot holds the same playthrough at the same point)
  if (MANUAL.some(s => { const x = saveMeta(s); return x && x.pid === m.pid && x.rev === m.rev; })) return Promise.resolve(true);
  return new Promise(res => {
    const empty = MANUAL.find(s => !saveMeta(s));
    const draw = (msg = '') => {
      const b = sheet(`<h2>Keep your current game?</h2>
        <p>${esc(action)} will replace your autosave: <b>${metaLine(m)}</b>.</p>
        ${msg ? `<p class="tiny good">${esc(msg)}</p>` : ''}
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
        const slot = g === 'copy' ? empty : await pickSlot('Copy your autosave to…');
        if (!slot) return draw();
        if (copySave('auto', slot)) { toast(`Your game is safe in Slot ${slot}.`, 'good'); res(true); }
        else { toast("Couldn't copy the save: browser storage is full or blocked. Try exporting a backup instead.", 'bad'); draw(); }
      });
    };
    draw();
  });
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

/** Import a backup file: the save goes into a slot you pick; endings, gallery and read text are merged in. */
export function importBackup({ onDone = () => {} } = {}) {
  const inp = el('<input type="file" accept="application/json,.json" hidden>');
  document.body.appendChild(inp);
  inp.onchange = async () => {
    const f = inp.files[0]; inp.remove();
    if (!f) return;
    if (f.size > 4e6) return toast("That file is too big to be a PNW Hearts backup.", 'bad');
    let parsed;
    try { parsed = parseBackup(JSON.parse(await f.text())); } catch (e) { return toast(e instanceof SyntaxError ? "That file isn't a PNW Hearts backup." : e.message, 'bad'); }
    // collectibles are only ever added, so they merge without asking
    const added = mergeCollection(parsed.collection, {
      knownEndings: new Set(D.endings.map(e => e.id)), knownCGs: new Set(Object.keys(D.cg || {})), knownScenes: new Set(Object.keys(D.scenes)),
    });
    const got = [added.endings && `${added.endings} ending${added.endings > 1 ? 's' : ''}`, added.gallery && `${added.gallery} illustration${added.gallery > 1 ? 's' : ''}`].filter(Boolean).join(' and ');
    if (parsed.state) {
      const { state: st, error } = checkImport(parsed.state);
      if (error) { toast(`Couldn't import the save: ${error}${got ? `. Added ${got} to your collection.` : ''}`, 'bad'); return onDone(); }
      const empty = MANUAL.find(s => !saveMeta(s));
      const slot = empty && await confirmSheet(`Import ${st.name}'s save (Day ${st.day}) into Slot ${empty}?`, 'Import') ? empty
        : empty ? null : await pickSlot(`Import ${st.name}'s save (Day ${st.day}) into…`);
      if (slot) {
        if (!saveGame(slot, st)) toast("Couldn't write the save: browser storage is full or blocked.", 'bad');
        else toast(`Imported into Slot ${slot}${got ? `, and added ${got} to your collection` : ''}. Load it from the save list.`, 'good');
      } else if (got) toast(`Save not imported. Added ${got} to your collection.`, 'info');
    } else toast(got ? `Added ${got} to your collection.` : 'Nothing new in that backup.', got ? 'good' : 'info');
    // settings only change if the player says so
    const p = sanitizePrefs(parsed.prefs);
    const cur = prefs();
    if (Object.keys(p).some(k => p[k] !== cur[k]) && await confirmSheet('Also use the settings saved in this backup (text size, motion, skipping)?', 'Use them', 'Keep mine'))
      for (const [k, v] of Object.entries(p)) setPref(k, v);
    onDone();
  };
  inp.click();
}
