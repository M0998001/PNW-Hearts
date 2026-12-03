// Small DOM helpers + art lookup with graceful placeholders while art is missing.
import { D, who } from '../engine/data.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// ---------- art paths (see docs/ART_MANIFEST.md) ----------
export const ART = {
  portrait: (id, pose = 'neutral') => (D.chars[id] ? `art/characters/${id}/${pose}.png` : `art/npcs/${id}/${pose}.png`),
  bg: (loc, night) => `art/backgrounds/${loc}_${night ? 'night' : 'day'}.jpg`,
  item: id => `art/items/${id}.png`,
  ui: name => `art/ui/${name}`,
  cg: id => `art/cg/${id}.jpg`,
};

const missing = new Set();

function initials(name) { return name.replace(/["“”].*?["“”]/g, '').split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join(''); }

/** Portrait <img> that swaps to a labeled placeholder if the file doesn't exist yet. */
/** Pose chain used when art is missing: the pose, its declared fallback(s), then neutral. */
function poseChain(c, pose) {
  const chain = [pose];
  const defs = c.poses || [];
  let cur = pose;
  for (let i = 0; i < 4; i++) {
    const fb = defs.find(p => p.id === cur)?.fallback;
    if (!fb || chain.includes(fb)) break;
    chain.push(fb); cur = fb;
  }
  if (!chain.includes('neutral')) chain.push('neutral');
  return chain;
}

/** Portrait <img> that falls back through related poses, then to a labeled placeholder. */
export function portraitHTML(id, pose = 'neutral', cls = '') {
  const c = who(id);
  if (!c) return '';
  const srcs = poseChain(c, pose).map(p => ART.portrait(id, p)).filter(s => !missing.has(s));
  const ph = `<div class="ph-portrait ${cls}" style="--c:${c.color || '#888'}"><span class="ph-initials">${esc(initials(c.short || c.name))}</span><span class="ph-label">${esc(c.short)} · ${esc(pose)}</span></div>`;
  if (!srcs.length) return ph;
  return `<img class="portrait ${cls}" src="${srcs[0]}" alt="${esc(c.short)} (${esc(pose)})" data-alts="${esc(srcs.slice(1).join('|'))}" data-ph="${esc(ph)}" onerror="window.__artMissing(this)">`;
}

export function itemIconHTML(id) {
  const it = D.item[id];
  const emoji = { furniture: '🛋️', outfit: '👕', consumable: '☕', ingredient: '🧺', gift: '🎁' }[it?.type] || '📦';
  const src = ART.item(id);
  const ph = `<span class="ph-icon">${emoji}</span>`;
  if (missing.has(src)) return ph;
  return `<img class="item-icon" src="${src}" alt="" data-ph="${esc(ph)}" onerror="window.__artMissing(this)">`;
}

/** Forget remembered art failures (they may have been temporary) and let the screen redraw them. Called when the
 *  device comes back online and after artwork is downloaded. Bounded: it only runs on those events, so a file
 *  that's genuinely missing fails once more and settles back on its placeholder. */
export function resetMissingArt() {
  if (!missing.size) return;
  missing.clear();
  window.dispatchEvent(new Event('pnwh:art-retry'));
}
window.addEventListener('online', () => resetMissingArt());

window.__artMissing = img => {
  missing.add(img.getAttribute('src'));
  const alts = (img.dataset.alts || '').split('|').filter(s => s && !missing.has(s));
  if (alts.length) { img.dataset.alts = alts.slice(1).join('|'); img.src = alts[0]; return; }
  const ph = el(img.dataset.ph);
  img.replaceWith(ph);
};

/** Set a background on an element: art if it exists, otherwise a mood gradient tinted per location. */
export function setBg(node, locId, night) {
  const hue = [...(locId || 'x')].reduce((t, ch) => t + ch.charCodeAt(0), 0) % 360;
  const grad = night
    ? `linear-gradient(180deg, hsl(${hue} 35% 14%), hsl(${(hue + 40) % 360} 30% 7%))`
    : `linear-gradient(180deg, hsl(${hue} 30% 62%), hsl(${(hue + 30) % 360} 25% 32%))`;
  node.style.backgroundImage = `url("${ART.bg(locId, night)}"), ${grad}`;
}

// ---------- toasts ----------
export function toast(msg, kind = 'info') {
  let box = $('.toasts');
  if (!box) { box = el('<div class="toasts" role="status" aria-live="polite"></div>'); document.body.appendChild(box); }
  const t = el(`<div class="toast ${kind}">${esc(msg)}</div>`);
  box.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3100);
}

// ---------- player preferences (device-local, not part of a save) ----------
const PREFKEY = 'pnwh.prefs';
export function prefs() { try { return JSON.parse(localStorage.getItem(PREFKEY)) || {}; } catch { return {}; } }
export function setPref(k, v) {
  const p = prefs(); p[k] = v;
  try { localStorage.setItem(PREFKEY, JSON.stringify(p)); } catch {}
  applyPrefs();
}
export function applyPrefs() {
  const p = prefs(), root = document.documentElement;
  root.dataset.text = p.text === 'large' ? 'large' : 'normal';
  root.dataset.motion = p.reduceMotion ? 'reduce' : 'full';
}

// ---------- focus helpers (modal dialogs) ----------
const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
/** Keep Tab / Shift+Tab inside `root` while it is open. Returns a function that removes the trap. */
/** Modal layers (dialogue, ending, sheets) are direct children of #app. Whatever is on top is the only thing
 *  VoiceOver, Tab and taps can reach; everything else is inert. Watching the DOM (rather than pairing open/close
 *  calls) means a layer removed by any code path can never leave the game frozen. */
const LAYERS = '.dlg, .ending, .sheet-wrap';
export function watchModals(app = document.getElementById('app')) {
  const sync = () => {
    const kids = [...app.children];
    const top = kids.filter(n => n.matches(LAYERS)).pop() || null;
    for (const n of kids) {
      const hide = !!top && n !== top;
      if (n.inert !== hide) { n.inert = hide; if (hide) n.setAttribute('aria-hidden', 'true'); else n.removeAttribute('aria-hidden'); }
    }
  };
  new MutationObserver(sync).observe(app, { childList: true });
  sync();
  return sync;
}

/** Make everything except `keep` unreachable (VoiceOver, Tab, taps) while a modal layer is open. Stack-safe:
 *  only the nodes this call made inert are restored. Toasts live on <body> and stay announced. */
export function isolate(keep, scope = document.getElementById('app')) {
  const changed = [...scope.children].filter(n => n !== keep && !n.inert && !n.contains(keep));
  changed.forEach(n => { n.inert = true; n.setAttribute('aria-hidden', 'true'); });
  return () => changed.forEach(n => { n.inert = false; n.removeAttribute('aria-hidden'); });
}

export function trapFocus(root) {
  const onKey = e => {
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  root.addEventListener('keydown', onKey);
  return () => root.removeEventListener('keydown', onKey);
}

// ---------- bottom sheet ----------
let sheetReturnFocus = null, sheetOnClose = null;
export function sheet(html, { onClose, label = 'Menu' } = {}) {
  closeSheet(true);
  sheetReturnFocus = document.activeElement;
  sheetOnClose = onClose || null;
  const s = el(`<div class="sheet-wrap"><div class="sheet-backdrop"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="sheet-grip" aria-hidden="true"></div><button class="sheet-close" aria-label="Close">✕</button><div class="sheet-body">${html}</div></div></div>`);
  document.getElementById('app').appendChild(s);
  requestAnimationFrame(() => s.classList.add('open'));
  const dismiss = () => { const cb = sheetOnClose; closeSheet(); cb?.(); };
  s.querySelector('.sheet-backdrop').addEventListener('click', dismiss);
  s.querySelector('.sheet-close').addEventListener('click', dismiss);
  s.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); dismiss(); } });
  s._untrap = trapFocus(s.querySelector('.sheet'));
  const first = s.querySelector('.sheet-body ' + FOCUSABLE) || s.querySelector('.sheet-close');
  setTimeout(() => first?.focus({ preventScroll: true }), 30);
  return s.querySelector('.sheet-body');
}
export function closeSheet(replacing = false) {
  document.querySelectorAll('.sheet-wrap').forEach(n => { n._untrap?.(); n.remove(); });
  if (!replacing && sheetReturnFocus?.isConnected) sheetReturnFocus.focus({ preventScroll: true });
  if (!replacing) { sheetReturnFocus = null; sheetOnClose = null; }
}

export function confirmSheet(text, yes = 'Yes', no = 'Cancel') {
  return new Promise(res => {
    const b = sheet(`<p class="confirm-text">${esc(text)}</p><div class="row gap"><button class="btn ghost" data-a="no">${esc(no)}</button><button class="btn danger" data-a="yes">${esc(yes)}</button></div>`, { onClose: () => res(false), label: 'Confirm' });
    b.addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; closeSheet(); res(a === 'yes'); });
  });
}

export function bar(v, max = 100, cls = '') {
  return `<div class="bar ${cls}"><div class="bar-fill" style="width:${Math.max(0, Math.min(100, (v / max) * 100))}%"></div></div>`;
}
