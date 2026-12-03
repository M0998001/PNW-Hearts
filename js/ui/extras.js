// Player-facing extras: the beginner's guide, content notes, the CG gallery, the weekly planner and the optional
// offline artwork download.  None of these change game state.
import { D } from '../engine/data.js';
import { G } from '../engine/state.js';
import * as L from '../engine/logic.js';
import { cgsSeen } from '../engine/collection.js';
import { el, esc, sheet, closeSheet, toast, prefs, setPref, ART, trapFocus } from './dom.js';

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
  const ov = el(`<div class="cg-view" role="dialog" aria-modal="true" aria-label="${esc(prettyCG(id))}"><img src="${ART.cg(id)}" alt="${esc(prettyCG(id))}"><button class="btn small ghost cg-close">Close</button></div>`);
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
/** The next seven days: rent, work shifts, deadlines and where the people you know usually are. */
export function plannerHTML(activeDeadlines = []) {
  const s = G.s, cfg = D.config, today = s.day;
  const wd = d => L.weekdayIdx(d);
  const deadlines = {};
  for (const x of activeDeadlines) if (x.days >= 0 && x.days < 7) (deadlines[x.days] ??= []).push(x);
  const known = D.romanceIds.filter(id => s.chars[id].met);
  const rows = [];
  for (let k = 0; k < 7; k++) {
    const w = wd(today + k), wname = cfg.weekdays[w];
    const bits = [];
    if (w === cfg.rent.dueWeekday) bits.push(`<span class="chip ${s.money < cfg.rent.amount ? 'bad' : ''}">Rent $${cfg.rent.amount}</span>`);
    for (const j of Object.keys(s.jobs)) { const job = D.job[j]; if (job.days.includes(w)) bits.push(`<span class="chip">${esc(job.employer)} · ${job.slots.map(i => cfg.slots[i]).join('/')}</span>`); }
    for (const d of deadlines[k] || []) bits.push(`<span class="chip warn" style="--c:${D.chars[d.char]?.color || '#888'}">${esc(d.title)}</span>`);
    rows.push(`<div class="plan-day"><div class="plan-head"><b>${k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : esc(wname)}</b><span class="tiny muted">${k > 1 ? '' : esc(wname)}</span></div>${bits.length ? `<div class="plan-bits">${bits.join('')}</div>` : '<div class="tiny muted">Nothing scheduled</div>'}</div>`);
  }
  // where people usually are this week (their routine, not a promise)
  const where = known.map(id => {
    const ch = D.chars[id];
    if (L.isAway(id)) return `<div class="haunt" style="--c:${ch.color || '#888'}"><b>${esc(ch.short)}</b><div class="tiny muted">Away right now</div></div>`;
    const spots = usualSpots(id);
    return `<div class="haunt" style="--c:${ch.color || '#888'}"><b>${esc(ch.short)}</b>${spots.length ? spots.map(x => `<div class="tiny muted">${esc(x)}</div>`).join('') : '<div class="tiny muted">No fixed routine</div>'}</div>`;
  }).join('');
  return `<section class="card"><h3>This week</h3>${rows.join('')}</section>
    ${known.length ? `<section class="card"><h3>Usual haunts</h3>${where}<p class="tiny muted">Everyone's routine as you've seen it. Plans change, and stories can pull people elsewhere.</p></section>` : ''}`;
}
function usualSpots(id) {
  const c = D.chars[id], over = (c.schedules || []).find(o => L.check(o.when, { char: id })), sch = over || c.schedule || {};
  const out = [];
  for (const [part, label] of [['weekday', 'Weekdays'], ['weekend', 'Weekends']]) {
    const slots = sch[part] || [];
    // group by place: "Echo Bay Beach (morning, afternoon), The Boardwalk (evening)"
    const byLoc = new Map();
    slots.forEach((loc, i) => { if (loc) { if (!byLoc.has(loc)) byLoc.set(loc, []); byLoc.get(loc).push(D.config.slots[i].toLowerCase()); } });
    if (byLoc.size) out.push(`${label}: ${[...byLoc].map(([loc, when]) => `${D.loc[loc]?.name || loc} (${when.join(', ')})`).join(', ')}`);
  }
  return out;
}

// ---------- offline artwork ----------
const ART_CACHE = 'pnwh-art';
let downloading = null;
async function artList() {
  const res = await fetch('art/manifest.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('Could not read the art list.');
  const m = await res.json(), out = [];
  const walk = v => (Array.isArray(v) ? v.forEach(walk) : v && typeof v === 'object' ? Object.values(v).forEach(walk) : typeof v === 'string' && out.push(v));
  for (const k of ['characters', 'npcs', 'backgrounds', 'items', 'ui', 'cg']) walk(m[k]);
  return { files: [...new Set(out)], bytes: m.bytes || 0 };
}
export const offlineArtSupported = () => typeof caches !== 'undefined' && window.isSecureContext;
export async function downloadArt() {
  if (!offlineArtSupported()) return toast('Offline artwork needs the installed (https) version of the game.', 'warn');
  if (downloading) return toast('Already downloading.', 'info');
  let list;
  try { list = await artList(); } catch (e) { return toast(e.message, 'bad'); }
  const mb = list.bytes ? Math.round(list.bytes / 1e6) : null;
  const body = sheet(`<h3>Download artwork</h3>
    <p>Saves every illustration on this device so the game looks right with no connection. ${mb ? `It's about <b>${mb} MB</b>.` : ''} Use Wi-Fi.</p>
    <div class="dl-progress hidden">${'<div class="bar"><div class="bar-fill" style="width:0%"></div></div>'}<p class="tiny muted dl-status" aria-live="polite"></p></div>
    <div class="row gap"><button class="btn ghost" data-a="cancel">Not now</button><button class="btn" data-a="go">Download</button></div>`, { label: 'Download artwork', onClose: () => { if (downloading) downloading.cancel = true; } });
  body.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'cancel') { if (downloading) downloading.cancel = true; closeSheet(); return; }
    if (a !== 'go' || downloading) return;
    e.target.closest('[data-a]').disabled = true;
    body.querySelector('.dl-progress').classList.remove('hidden');
    const fill = body.querySelector('.bar-fill'), status = body.querySelector('.dl-status');
    const job = downloading = { cancel: false };
    const cache = await caches.open(ART_CACHE);
    let done = 0, failed = 0;
    const queue = list.files.slice();
    const worker = async () => {
      while (queue.length && !job.cancel) {
        const f = queue.shift();
        try { if (!(await cache.match(f, { ignoreSearch: true }))) { const r = await fetch(f, { cache: 'no-cache' }); if (r.ok) await cache.put(f, r); else if (r.status !== 404) failed++; } }
        catch { failed++; }
        done++;
        fill.style.width = `${Math.round((done / list.files.length) * 100)}%`;
        status.textContent = `${done} of ${list.files.length}`;
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    downloading = null;
    if (job.cancel) { toast('Download stopped. What finished is kept.', 'info'); return; }
    status.textContent = failed ? `Done, but ${failed} file${failed > 1 ? 's' : ''} couldn't be downloaded. Try again later.` : 'All artwork is saved on this device.';
    toast(failed ? 'Artwork partly downloaded.' : 'Artwork saved for offline play.', failed ? 'warn' : 'good');
  });
}
