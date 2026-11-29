// Visual-novel style dialogue overlay.
import { D, who } from '../engine/data.js';
import { G } from '../engine/state.js';
import { Runner } from '../engine/dialogue.js';
import { isNight, drainNotes } from '../engine/logic.js';
import { el, esc, portraitHTML, setBg, toast, ART } from './dom.js';

export function showNotes() { for (const n of drainNotes()) toast(n.msg, n.kind); }

/**
 * Play a scene. Resolves when it ends.
 * ctx: { char, vars, venue, result, bg }
 */
export function playScene(scene, ctx = {}) {
  if (!scene) return Promise.resolve();
  return new Promise(resolve => {
    const ov = el(`
      <div class="dlg" role="dialog" aria-label="Dialogue">
        <div class="dlg-bg"></div>
        <div class="dlg-cg hidden"></div>
        <div class="dlg-stage"></div>
        <div class="dlg-box">
          <div class="dlg-name hidden"></div>
          <div class="dlg-text"></div>
          <div class="dlg-choices"></div>
          <div class="dlg-next">▼</div>
        </div>
      </div>`);
    document.getElementById('app').appendChild(ov);
    const bgEl = ov.querySelector('.dlg-bg'), stage = ov.querySelector('.dlg-stage'), cgEl = ov.querySelector('.dlg-cg');
    const nameEl = ov.querySelector('.dlg-name'), textEl = ov.querySelector('.dlg-text');
    const choicesEl = ov.querySelector('.dlg-choices'), nextEl = ov.querySelector('.dlg-next');
    setBg(bgEl, ctx.bg || ctx.venue || G.s.location, isNight());

    let shown = null; // { id, pose } currently on stage
    const runner = new Runner(scene, ctx, {
      onVisual: v => {
        if (v.bg) setBg(bgEl, v.bg, isNight());
        if (v.cg !== undefined) {
          if (v.cg) { cgEl.style.backgroundImage = `url("${ART.cg(v.cg)}"), linear-gradient(160deg, #2a1f2b, #0d0a0e)`; delete cgEl.dataset.label; const probe = new Image(); probe.onerror = () => { cgEl.dataset.label = v.cg; }; probe.src = ART.cg(v.cg); cgEl.classList.remove('hidden'); ov.classList.add('has-cg'); }
          else { cgEl.classList.add('hidden'); ov.classList.remove('has-cg'); }
        }
        if (v.show !== undefined) showPortrait(v.show, v.pose || 'neutral');
      },
    });

    function showPortrait(id, pose) {
      if (!id) { stage.innerHTML = ''; shown = null; return; }
      if (shown && shown.id === id && shown.pose === pose) return;
      stage.innerHTML = `<div class="dlg-portrait ${shown?.id === id ? '' : 'enter'}">${portraitHTML(id, pose, 'big')}</div>`;
      shown = { id, pose };
    }

    let waiting = false;
    function step() {
      showNotes();
      const r = runner.next();
      choicesEl.innerHTML = '';
      if (r.type === 'end') { ov.classList.add('out'); setTimeout(() => { ov.remove(); showNotes(); resolve(); }, 180); return; }
      if (r.type === 'say') {
        const speaker = r.who;
        const isChar = speaker && speaker !== 'narr' && speaker !== 'mc';
        if (isChar) showPortrait(speaker, r.pose);
        const name = speaker === 'mc' ? G.s.name : isChar ? who(speaker)?.short : '';
        nameEl.textContent = name || '';
        nameEl.classList.toggle('hidden', !name);
        nameEl.style.setProperty('--c', isChar ? who(speaker)?.color || '#fff' : 'var(--accent)');
        textEl.className = 'dlg-text ' + (speaker === 'narr' ? 'narr' : speaker === 'mc' ? 'mc' : '') + (r.style === 'text' ? ' sms' : '');
        textEl.innerHTML = esc(r.text);
        textEl.classList.remove('fade'); void textEl.offsetWidth; textEl.classList.add('fade');
        nextEl.classList.remove('hidden');
        waiting = true;
        return;
      }
      if (r.type === 'choice') {
        waiting = false;
        nextEl.classList.add('hidden');
        choicesEl.innerHTML = r.options.map(o =>
          `<button class="choice ${o.locked ? 'locked' : ''}" data-i="${o.index}" ${o.locked ? 'disabled' : ''}>${esc(o.text)}${o.locked ? `<span class="lock">🔒 ${esc(o.why)}</span>` : ''}</button>`).join('');
      }
    }

    ov.addEventListener('click', e => {
      const btn = e.target.closest('.choice');
      if (btn) { if (btn.disabled) return; e.stopPropagation(); runner.choose(+btn.dataset.i); step(); return; }
      if (waiting) { waiting = false; step(); }
    });
    step();
  });
}
