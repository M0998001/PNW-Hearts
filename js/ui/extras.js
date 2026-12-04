// Player-facing extras: the beginner's guide, content notes, the CG gallery, the weekly planner and the optional
// offline artwork download.  None of these change game state.
import { D } from '../engine/data.js';
import { G } from '../engine/state.js';
import * as L from '../engine/logic.js';
import { cgsSeen } from '../engine/collection.js';
import { el, esc, sheet, closeSheet, confirmSheet, toast, prefs, setPref, ART, trapFocus, resetMissingArt } from './dom.js';

// ---------- beginner's guide (Danny, by text) ----------
export function openGuide() {
  const body = sheet(`<h3>Danny's survival guide</h3>
    <p class="tiny muted">You can open this any time from Phone → System.</p>
    ${D.guide.map((sec, i) => `<details class="guide" ${i === 0 ? 'open' : ''}><summary><b>${esc(sec.title)}</b></summary>
      <div class="guide-thread">${sec.lines.map(l => `<div class="bub them">${esc(l)}</div>`).join('')}</div></details>`).join('')}
    <button class="btn wide" data-a="close">Got it</button>`, { label: "Beginner's guide" });
  body.querySelector('[data-a="close"]').onclick = () => closeSheet();
}

// ---------- content notes ----------
/** Shows the content notes. With `beforeStart`, resolves true when the player chooses to continue. */
export function openWarnings({ beforeStart = false } = {}) {
  const w = D.warnings || { intro: '', notes: [], outro: '' };
  return new Promise(res => {
    const body = sheet(`<h3>Content notes</h3><p>${esc(w.intro)}</p>
      <ul class="cw-list">${w.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
      <p class="tiny muted">${esc(w.outro)} You can read these again in Phone → System.</p>
      ${beforeStart ? `<div class="row gap"><button class="btn ghost" data-a="no">Back</button><button class="btn" data-a="yes">Continue</button></div>` : `<button class="btn wide" data-a="yes">Close</button>`}`,
      { label: 'Content notes', onClose: () => res(false) });
    body.addEventListener('click', e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      closeSheet();
      if (a === 'yes' && beforeStart) setPref('warningsSeen', true);
      res(a === 'yes');
    });
  });
}
/** Before a new game: show the notes once (until acknowledged). */
export const confirmWarnings = () => (prefs().warningsSeen ? Promise.resolve(true) : openWarnings({ beforeStart: true }));

// ---------- CG gallery ----------
const prettyCG = id => id.replace(/^(intro|ivy|bree|jules|vivienne|rox|wren|hannah|remy)_/, '').replace(/^end_/, '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
function cgGroups() {
  const groups = new Map();
  for (const id of Object.keys(D.cg)) {
    const owner = id.split('_')[0];
    const key = D.chars[owner] ? owner : 'town';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  }
  return groups;
}
export function cgGalleryHTML() {
  const seen = cgsSeen(), all = Object.keys(D.cg), have = all.filter(id => seen[id]).length;
  return `<section class="card"><h3>Gallery ${have}/${all.length}</h3>
    <p class="tiny muted">Illustrations unlock when you see them in a story, in any playthrough.</p>
    ${[...cgGroups()].map(([k, ids]) => {
      const n = ids.filter(id => seen[id]).length;
      return `<details class="gal"><summary><b>${esc(k === 'town' ? 'Echo Bay' : D.chars[k].short)}</b> <span class="muted tiny">${n}/${ids.length}</span></summary>
        <div class="cg-grid">${ids.map(id => seen[id]
          ? `<button class="cg-thumb" data-act="cg" data-id="${esc(id)}" aria-label="View ${esc(prettyCG(id))}" style="background-image:url('${ART.cg(id)}')"></button>`
          : `<div class="cg-thumb locked" aria-label="Locked"><span aria-hidden="true">?</span></div>`).join('')}</div></details>`;
    }).join('')}</section>`;
}
export function viewCG(id) {
  if (!cgsSeen()[id]) return;
  const ov = el(`<div class="cg-view" role="dialog" aria-modal="true" aria-label="${esc(prettyCG(id))}"><img src="${ART.cg(id)}" alt="${esc(prettyCG(id))}"><p class="cg-missing hidden">This illustration isn't saved on this device yet. Connect to the internet to see it, or save all artwork in Phone › System › Artwork for offline play.</p><button class="btn small ghost cg-close">Close</button></div>`);
  ov.querySelector('img').addEventListener('error', e => { e.target.remove(); ov.querySelector('.cg-missing').classList.remove('hidden'); });
  const back = document.activeElement;
  document.getElementById('app').appendChild(ov);
  const untrap = trapFocus(ov);
  const close = () => { untrap(); ov.remove(); document.removeEventListener('keydown', onKey, true); back?.focus?.({ preventScroll: true }); };
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey, true);
  ov.addEventListener('click', close);
  ov.querySelector('.cg-close').focus();
}

// ---------- weekly planner ----------
/** The next seven days: rent, work shifts, story deadlines, and where the people you've met usually are. Uses the
 *  engine's own rent and schedule rules (L.rentInfo, L.routineRow), so it can't disagree with the game. */
export function plannerHTML(activeDeadlines = []) {
  const s = G.s, cfg = D.config, today = s.day;
  const deadlines = {};
  for (const x of activeDeadlines) if (x.days >= 0 && x.days < 7) (deadlines[x.days] ??= []).push(x);
  const rows = [];
  for (let k = 0; k < 7; k++) {
    const day = today + k, w = L.weekdayIdx(day), rent = L.rentInfo(day);
    const work = [], money = [], story = [];
    if (k === 0 && rent.chargedToday) money.push(rent.lateToday ? `<span class="chip bad">Rent bounced this morning</span>` : `<span class="chip good">Rent paid this morning</span>`);
    else if (k > 0 && rent.chargedToday) money.push(`<span class="chip ${s.money < rent.amount ? 'bad' : ''}">Rent $${rent.amount} (automatic)</span>`);
    for (const j of Object.keys(s.jobs)) { const job = D.job[j]; if (job.days.includes(w)) work.push(`<span class="chip">${esc(job.employer)} · ${job.slots.map(i => cfg.slots[i]).join('/')}</span>`); }
    for (const d of deadlines[k] || []) story.push(`<span class="chip warn" style="--c:${D.chars[d.char]?.color || '#888'}">${esc(d.title)}</span>`);
    const groups = [['Money', money], ['Work', work], ['Story', story]].filter(([, v]) => v.length);
    rows.push(`<div class="plan-day"><div class="plan-head"><b>${k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : esc(cfg.weekdays[w])}</b><span class="tiny muted">${k > 1 ? '' : esc(cfg.weekdays[w])}</span></div>${groups.length ? groups.map(([label, v]) => `<div class="plan-group"><span class="plan-label">${label}</span><span class="plan-bits">${v.join('')}</span></div>`).join('') : '<div class="tiny muted">Nothing scheduled</div>'}</div>`);
  }
  const known = D.romanceIds.filter(id => s.chars[id].met);
  const rentNow = L.rentInfo();
  const owed = rentNow.owed ? `<p class="tiny warn">You owe $${rentNow.owed.toLocaleString()}. Your paychecks go toward it first.</p>` : '';
  return `<section class="card"><h3>This week</h3>${owed}${rows.join('')}</section>
    ${known.length ? `<section class="card"><h3>Usual haunts</h3>${known.map(id => hauntHTML(id, today)).join('')}<p class="tiny muted">Their routines as you know them. Plans change, and stories can pull people elsewhere.</p></section>` : ''}`;
}

/** One person's next seven days, with runs of identical days grouped ("Mon–Wed: out of town"). */
function hauntHTML(id, today) {
  const ch = D.chars[id], cfg = D.config;
  const dayText = day => {
    if (L.isAway(id, day)) return 'away';
    const row = L.routineRow(id, day);
    const byLoc = new Map();
    row.forEach((v, i) => { for (const loc of [].concat(v ?? [])) if (loc) { if (!byLoc.has(loc)) byLoc.set(loc, []); byLoc.get(loc).push(cfg.slots[i].toLowerCase()); } });
    return byLoc.size ? [...byLoc].map(([loc, when]) => `${D.loc[loc]?.name || loc} (${when.join(', ')})`).join(', ') : 'out of town';
  };
  const runs = [];
  for (let k = 0; k < 7; k++) {
    const day = today + k, t = dayText(day), name = cfg.weekdays[L.weekdayIdx(day)].slice(0, 3);
    const last = runs[runs.length - 1];
    if (last && last.t === t) last.to = name; else runs.push({ t, from: name, to: name });
  }
  const note = L.routineNote(id);
  return `<div class="haunt" style="--c:${ch.color || '#888'}"><b>${esc(ch.short)}</b>${runs.map(r => `<div class="tiny muted">${esc(r.from === r.to ? r.from : `${r.from}–${r.to}`)}: ${esc(r.t === 'away' ? 'away' : r.t)}</div>`).join('')}${note ? `<div class="tiny">${esc(note)}</div>` : ''}</div>`;
}

// ---------- offline artwork ----------
// Saves every image in art/manifest.json into the 'pnwh-art' cache, the same cache the service worker serves art
// from. An index record in that cache remembers which content hash each file was saved at, so a file whose
// manifest hash changed is fetched again (stale) and success is only reported when every required file is saved
// at its current version. Never touches saves (localStorage) or the app-shell caches.
const ART_CACHE = 'pnwh-art';
const INDEX_KEY = '__pnwh_art_index__';       // { files: { path: verified hash } }
const MANIFEST_KEY = '__pnwh_art_manifest__'; // the last art list fetched from the server, for offline use
let downloading = null; // { ctrl: AbortController } while a download runs

function listFrom(m, offline) {
  const out = [], walk = v => (Array.isArray(v) ? v.forEach(walk) : v && typeof v === 'object' ? Object.values(v).forEach(walk) : typeof v === 'string' && out.push(v));
  for (const k of ['characters', 'npcs', 'backgrounds', 'items', 'ui', 'cg']) walk(m[k]);
  return { files: [...new Set(out)], bytes: m.bytes || 0, hashes: m.hashes || {}, version: m.version || '', manifest: m, offline };
}
/** The art list: from the server, or (offline) the last one this device fetched. */
async function artList() {
  try {
    const res = await fetch('art/manifest.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(String(res.status));
    return listFrom(await res.json(), false);
  } catch {
    try { const c = await caches.open(ART_CACHE), r = await c.match(MANIFEST_KEY); if (r) return listFrom(await r.json(), true); } catch { /* fall through */ }
    throw new Error("Couldn't read the art list. Connect to the internet and try again.");
  }
}
async function readIndex(cache) {
  try { const r = await cache.match(INDEX_KEY); return r ? (await r.json()) : { files: {} }; } catch { return { files: {} }; }
}
const writeIndex = (cache, idx) => cache.put(INDEX_KEY, new Response(JSON.stringify(idx), { headers: { 'Content-Type': 'application/json' } }));
export const offlineArtSupported = () => typeof caches !== 'undefined' && window.isSecureContext && !!crypto?.subtle;
/** First 12 hex characters of the SHA-256 of some bytes: the same short hash check.mjs writes to the manifest. */
async function sha12(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  let hex = ''; for (const x of d) hex += x.toString(16).padStart(2, '0');
  return hex.slice(0, 12);
}
const absUrl = f => new URL(f, location.href).href;

/**
 * Status from what's really in the cache, not just the index:
 *   complete      every file cached and verified at the manifest's current version
 *   outdated      every file cached, but some at an older version (an update is waiting or failed)
 *   partial       some files saved, some missing
 *   none          nothing saved
 *   unverifiable  no art list available (offline before any download) or storage unavailable
 * Returns { state, saved, outdated, missing, total, offline }.
 */
export async function artStatus(list) {
  try {
    try { list = list || await artList(); } catch { return { state: (await caches.has(ART_CACHE)) ? 'unverifiable' : 'none', saved: 0, outdated: 0, missing: 0, total: 0, offline: true }; }
    const total = list.files.length;
    if (!(await caches.has(ART_CACHE))) return { state: 'none', saved: 0, outdated: 0, missing: total, total, offline: list.offline };
    const cache = await caches.open(ART_CACHE), idx = await readIndex(cache);
    const have = new Set((await cache.keys()).map(r => r.url.split('?')[0]));
    let saved = 0, outdated = 0, missing = 0;
    for (const f of list.files) {
      if (!have.has(absUrl(f))) { missing++; continue; }
      const want = list.hashes[f];
      if (idx.files[f] && (!want || idx.files[f] === want)) saved++; else outdated++;
    }
    const state = saved === total ? 'complete' : !saved && !outdated ? 'none' : !missing ? 'outdated' : 'partial';
    return { state, saved, outdated, missing, total, offline: list.offline };
  } catch { return { state: 'unverifiable', saved: 0, outdated: 0, missing: 0, total: 0, offline: false }; }
}

const fmtMB = b => `${Math.max(1, Math.round(b / 1e6))} MB`;
/** Run the download. Exported for tests. Resolves { ok, saved, total, failed:[paths], error, canceled }. */
export async function runArtDownload(list, { onProgress = () => {}, ctrl = new AbortController(), concurrency = 4 } = {}) {
  const failed = [], mismatched = [];
  let cache, idx, saved = 0, done = 0, fatal = null, fetched = 0;
  try {
    cache = await caches.open(ART_CACHE);
    idx = await readIndex(cache);
    idx.version = list.version;
  } catch (e) { return { ok: false, saved: 0, total: list.files.length, fetched: 0, failed: list.files.slice(), error: "This browser wouldn't open its offline storage (private browsing, or storage is turned off)." }; }
  const queue = list.files.slice();
  let sinceWrite = 0;
  const one = async f => {
    const want = list.hashes[f] || null;
    if (idx.files[f] && (!want || idx.files[f] === want) && await cache.match(f)) { saved++; return; } // already current
    // straight from the network (the service worker steps aside for ?pnwh-dl), then verified before it's stored
    const res = await fetch(`${f}?pnwh-dl=${encodeURIComponent(want || Date.now())}`, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) { failed.push(f); return; } // 404s count as failures too
    const buf = await res.arrayBuffer();
    const got = await sha12(buf);
    if (want && got !== want) { failed.push(f); mismatched.push(f); return; } // keep whatever valid copy we had
    await cache.put(f, new Response(buf, { headers: { 'Content-Type': res.headers.get('Content-Type') || '' } })); fetched++;
    idx.files[f] = want || got; saved++;
    if (++sinceWrite >= 20) { sinceWrite = 0; await writeIndex(cache, idx); }
  };
  const worker = async () => {
    while (queue.length && !ctrl.signal.aborted && !fatal) {
      const f = queue.shift();
      try { await one(f); }
      catch (e) {
        if (ctrl.signal.aborted || e?.name === 'AbortError') { queue.unshift(f); break; }
        if (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '')) { fatal = 'Your device ran out of space for artwork. What was saved is kept; free up space and tap Retry.'; failed.push(f); break; }
        failed.push(f); // network error for this file
      }
      done++; onProgress({ done, total: list.files.length, saved, failed: failed.length });
    }
  };
  try { await Promise.all(Array.from({ length: concurrency }, worker)); }
  finally {
    try { await writeIndex(cache, idx); } catch { /* the files themselves are still cached */ }
    // keep the art list this run checked against, so status and removal work offline
    if (list.manifest && !list.offline) try { await cache.put(MANIFEST_KEY, new Response(JSON.stringify(list.manifest), { headers: { 'Content-Type': 'application/json' } })); } catch { /* not essential */ }
  }
  const canceled = ctrl.signal.aborted;
  // verify: every required file saved at its current version and really in the cache
  let verified = 0;
  for (const f of list.files) if (idx.files[f] && (!list.hashes[f] || idx.files[f] === list.hashes[f]) && await cache.match(f)) verified++;
  return { ok: !canceled && !fatal && verified === list.files.length, saved: verified, total: list.files.length, fetched, failed: [...new Set(failed)], mismatched, error: fatal, canceled };
}

export async function downloadArt() {
  if (!offlineArtSupported()) return toast('Offline artwork needs the installed (https) version of the game.', 'warn');
  if (downloading) return toast('Already downloading.', 'info');
  let list = null;
  try { list = await artList(); } catch { /* offline with no saved art list: status is unverifiable, removal still works */ }
  const st = await artStatus(list || undefined);
  if (!list) list = { files: [], bytes: 0, hashes: {}, offline: true };
  let space = '';
  try { const est = await navigator.storage?.estimate?.(); if (est?.quota) { const free = est.quota - (est.usage || 0); space = ` About ${fmtMB(free)} is free for this game${free < list.bytes * 1.1 ? ', which may not be enough' : ''}.`; } } catch { /* not supported */ }
  const statusLine = {
    complete: 'All artwork is saved on this device.',
    outdated: `All artwork is saved, but ${st.outdated} image${st.outdated === 1 ? ' has' : 's have'} a newer version to download.`,
    partial: `${st.saved} of ${st.total} images saved${st.outdated ? `, ${st.outdated} out of date` : ''}, ${st.missing} missing.`,
    none: 'No artwork saved for offline play yet.',
    unverifiable: "Some artwork is saved, but it can't be checked without a connection.",
  }[st.state] || 'Artwork status unknown.';
  const offline = list.offline;
  const body = sheet(`<h3>Artwork for offline play</h3>
    <p class="art-status"><b>${esc(statusLine)}</b></p>
    ${offline ? `<p class="tiny warn">You're offline${list.files.length ? ': this is the art list from your last download' : ''}. Connect to the internet to download; you can still remove saved artwork.</p>` : ''}
    <p>Saving every illustration lets the game look right with no connection.${list.bytes ? ` It's about <b>${fmtMB(list.bytes)}</b>.` : ''}${esc(space)} Use Wi-Fi. Your saves and progress aren't affected.</p>
    <div class="dl-progress hidden"><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="bar-fill" style="width:0%"></div></div><p class="tiny muted dl-status" aria-live="polite"></p></div>
    <div class="stack">
      <button class="btn wide" data-a="go" ${offline ? 'disabled' : ''}>${st.state === 'none' ? 'Download' : st.state === 'complete' ? 'Check for updates' : st.state === 'outdated' ? 'Update artwork' : 'Download the rest'}</button>
      <button class="btn wide ghost hidden" data-a="stop">Stop</button>
      ${st.state !== 'none' ? '<button class="btn wide ghost danger" data-a="clear">Remove saved artwork</button>' : ''}
      <button class="btn wide ghost" data-a="close">Close</button>
    </div>`, { label: 'Artwork for offline play', onClose: () => downloading?.ctrl.abort() });
  const $b = q => body.querySelector(q);
  body.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'close') { downloading?.ctrl.abort(); closeSheet(); return; }
    if (a === 'stop') { downloading?.ctrl.abort(); return; }
    if (a === 'clear') {
      if (downloading) return;
      closeSheet();
      if (!(await confirmSheet('Remove all saved artwork from this device? Your saves and progress stay. Images will load from the internet again.', 'Remove'))) return;
      try { await caches.delete(ART_CACHE); resetMissingArt(); toast('Saved artwork removed.', 'info'); } catch { toast("Couldn't remove the artwork.", 'bad'); }
      return;
    }
    if (a !== 'go' || downloading || offline) return;
    const ctrl = new AbortController(); downloading = { ctrl };
    $b('[data-a="go"]').disabled = true; $b('[data-a="stop"]').classList.remove('hidden'); $b('.dl-progress').classList.remove('hidden');
    const fill = $b('.bar-fill'), bar = $b('.bar'), status = $b('.dl-status');
    let r;
    try {
      r = await runArtDownload(list, { ctrl, onProgress: p => { const pct = Math.round((p.done / p.total) * 100); fill.style.width = pct + '%'; bar.setAttribute('aria-valuenow', pct); status.textContent = `${p.done} of ${p.total} checked · ${p.saved} saved${p.failed ? ` · ${p.failed} failed` : ''}`; } });
    } catch (err) { r = { ok: false, error: `The download stopped: ${err?.message || err}`, saved: 0, total: list.files.length, failed: [] }; }
    finally {
      downloading = null;
      if (body.isConnected) { $b('[data-a="stop"]').classList.add('hidden'); const go = $b('[data-a="go"]'); go.disabled = false; go.textContent = 'Retry'; }
    }
    if (r.saved) resetMissingArt();
    const msg = r.ok ? 'All artwork is saved on this device. The game will look right offline.'
      : r.canceled ? `Stopped. ${r.saved} of ${r.total} images are saved and kept; tap Retry to finish.`
      : r.error ? r.error
      : r.mismatched?.length ? `${r.saved} of ${r.total} images saved. ${r.mismatched.length} downloaded image${r.mismatched.length === 1 ? " didn't" : "s didn't"} match the expected version and ${r.mismatched.length === 1 ? 'was' : 'were'} not used (your existing copy is kept). Tap Retry later.`
      : `${r.saved} of ${r.total} images saved. ${r.failed.length} couldn't be downloaded${r.failed.length <= 3 ? ` (${r.failed.map(f => f.split('/').pop()).join(', ')})` : ''}. Tap Retry when you have a connection.`;
    if (body.isConnected) { status.textContent = msg; $b('.art-status b').textContent = r.ok ? 'All artwork is saved on this device.' : `${r.saved} of ${r.total} images saved.`; }
    toast(r.ok ? 'Artwork saved for offline play.' : r.canceled ? 'Artwork download stopped.' : 'Artwork not fully saved.', r.ok ? 'good' : 'warn');
  });
}
