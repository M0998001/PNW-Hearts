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
  if (!box) { box = el('<div class="toasts" aria-live="polite"></div>'); document.body.appendChild(box); }
  const t = el(`<div class="toast ${kind}">${esc(msg)}</div>`);
  box.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3100);
}

// ---------- bottom sheet ----------
export function sheet(html, { onClose } = {}) {
  closeSheet();
  const s = el(`<div class="sheet-wrap"><div class="sheet-backdrop"></div><div class="sheet" role="dialog"><div class="sheet-grip"></div><div class="sheet-body">${html}</div></div></div>`);
  document.getElementById('app').appendChild(s);
  requestAnimationFrame(() => s.classList.add('open'));
  s.querySelector('.sheet-backdrop').addEventListener('click', () => { closeSheet(); onClose?.(); });
  return s.querySelector('.sheet-body');
}
export function closeSheet() { document.querySelectorAll('.sheet-wrap').forEach(n => n.remove()); }

export function confirmSheet(text, yes = 'Yes', no = 'Cancel') {
  return new Promise(res => {
    const b = sheet(`<p class="confirm-text">${esc(text)}</p><div class="row gap"><button class="btn ghost" data-a="no">${esc(no)}</button><button class="btn danger" data-a="yes">${esc(yes)}</button></div>`, { onClose: () => res(false) });
    b.addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; closeSheet(); res(a === 'yes'); });
  });
}

export function bar(v, max = 100, cls = '') {
  return `<div class="bar ${cls}"><div class="bar-fill" style="width:${Math.max(0, Math.min(100, (v / max) * 100))}%"></div></div>`;
}
