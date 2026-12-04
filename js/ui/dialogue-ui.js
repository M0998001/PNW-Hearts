// Visual-novel style dialogue overlay.
// Accessible: a real Next button, keyboard controls (Space/Enter/→ to advance, 1–9 to choose, S to skip),
// focus kept inside the overlay, lines announced to screen readers, a Log of this playthrough's recent lines,
// and Skip, which fast-forwards lines you've read before (any playthrough) and stops at new text and choices.
import { D, who } from '../engine/data.js';
import { G } from '../engine/state.js';
import { Runner } from '../engine/dialogue.js';
import { isNight, drainNotes } from '../engine/logic.js';
import { el, esc, portraitHTML, setBg, toast, ART, trapFocus, isolate, prefs } from './dom.js';
import { isRead, markRead, flushRead, recordCG, readKey } from '../engine/collection.js';

export function showNotes() { for (const n of drainNotes()) toast(n.msg, n.kind); }

// Recent dialogue lines across scenes, for the current playthrough only (cleared when another one is loaded;
// not saved).
const history = [];
const HISTORY_MAX = 120;
let historyPid = null;
export const dialogueHistory = () => history.slice();
export function clearDialogueHistory() { history.length = 0; historyPid = G.s?.pid ?? null; }
function remember(name, text, kind) {
  if (G.s?.pid !== historyPid) clearDialogueHistory();
  history.push({ name, text, kind });
  if (history.length > HISTORY_MAX) history.shift();
}

/**
 * Play a scene. Resolves when it ends.
 * ctx: { char, vars, venue, result, bg, night }
 */
export function playScene(scene, ctx = {}) {
  if (!scene) return Promise.resolve();
  return new Promise(resolve => {
    const returnFocus = document.activeElement;
    const ov = el(`
      <div class="dlg" role="dialog" aria-modal="true" aria-label="Story scene">
        <div class="dlg-bg" aria-hidden="true"></div>
        <div class="dlg-cg hidden" role="img" aria-label="Illustration"></div>
        <div class="dlg-stage" aria-hidden="true"></div>
        <div class="dlg-tools"><button class="dlg-hide-btn" aria-pressed="false" aria-label="Hide the text box to see the scene">Hide</button><button class="dlg-skip-btn" aria-pressed="false" aria-label="Skip lines you've already read">Skip ⏩</button><button class="dlg-log-btn" aria-label="Show recent lines">Log</button></div>
        <div class="dlg-box">
          <div class="dlg-name hidden"></div>
          <div class="dlg-text" aria-live="polite"></div>
          <div class="dlg-choices" role="group" aria-label="Choices"></div>
          <button class="dlg-next" aria-label="Next line">Next ▼</button>
        </div>
        <p class="dlg-hidden-hint" aria-live="polite"></p>
        <div class="dlg-log hidden" role="region" aria-label="Recent lines"><div class="dlg-log-inner"></div><button class="btn small ghost dlg-log-close">Close log</button></div>
      </div>`);
    document.getElementById('app').appendChild(ov);
    const untrap = trapFocus(ov);
    let unisolateLog = null; // the game behind the scene is made inert by watchModals(); the log isolates within the scene
    const bgEl = ov.querySelector('.dlg-bg'), stage = ov.querySelector('.dlg-stage'), cgEl = ov.querySelector('.dlg-cg');
    const nameEl = ov.querySelector('.dlg-name'), textEl = ov.querySelector('.dlg-text');
    const choicesEl = ov.querySelector('.dlg-choices'), nextEl = ov.querySelector('.dlg-next');
    const logEl = ov.querySelector('.dlg-log'), logInner = ov.querySelector('.dlg-log-inner');
    // a scene can pin its lighting ("light": "day" | "night"), e.g. a golden-hour walk during the Evening slot
    const night = ctx.night ?? (scene.light ? scene.light === 'night' : isNight());
    setBg(bgEl, ctx.bg || ctx.venue || G.s.location, night);

    let shown = null; // { id, pose } currently on stage
    const runner = new Runner(scene, ctx, {
      onVisual: v => {
        if (v.bg) setBg(bgEl, v.bg, night);
        if (v.cg !== undefined) {
          if (v.cg) { recordCG(v.cg); cgEl.style.backgroundImage = `url("${ART.cg(v.cg)}"), linear-gradient(160deg, #2a1f2b, #0d0a0e)`; delete cgEl.dataset.label; const probe = new Image(); probe.onerror = () => { cgEl.dataset.label = v.cg; }; probe.src = ART.cg(v.cg); cgEl.classList.remove('hidden'); ov.classList.add('has-cg'); }
          else { cgEl.classList.add('hidden'); ov.classList.remove('has-cg'); }
        }
        if (v.show !== undefined) showPortrait(v.show, v.pose || 'neutral');
      },
    });

    // Remote conversations (texts, calls, video calls) appear on a phone screen instead of in person.
    let phone = null; // { id, mode, el, thread }
    const PHONE_MODES = { text: 'text', call: 'call', video: 'video' };
    function closePhone() { if (phone) { phone = null; stage.innerHTML = ''; } }
    function openPhone(id, mode, pose) {
      if (phone && phone.id === id && phone.mode === mode) { if (mode === 'video') phone.el.querySelector('.phone-video').innerHTML = portraitHTML(id, pose, 'big'); return phone; }
      const c = who(id) || {};
      const label = { text: 'Messages', call: 'Voice call', video: 'Video call' }[mode];
      const body = mode === 'text' ? '<div class="phone-thread"></div>'
        : mode === 'call' ? `<div class="phone-call"><div class="phone-avatar big" style="--c:${c.color || '#888'}">${avatarInner(id)}</div><div class="phone-call-name">${esc(c.short || '')}</div><div class="phone-call-status"><span class="phone-dot"></span>Connected</div></div>`
        : `<div class="phone-video">${portraitHTML(id, pose, 'big')}</div><div class="phone-self" aria-hidden="true"></div>`;
      stage.innerHTML = `<div class="phone phone-${mode} enter" style="--c:${c.color || '#888'}"><div class="phone-screen">
        <div class="phone-head"><div class="phone-avatar" style="--c:${c.color || '#888'}">${avatarInner(id)}</div><div class="phone-who"><b>${esc(c.short || '')}</b><span>${label}</span></div></div>
        ${body}</div></div>`;
      shown = null;
      phone = { id, mode, el: stage.firstElementChild };
      return phone;
    }
    function avatarInner(id) {
      const c = who(id) || {};
      const src = ART.portrait(id, 'neutral');
      return `<span class="phone-initial">${esc((c.short || '?')[0])}</span><span class="phone-face" style="background-image:url('${src}')"></span>`;
    }
    function bubble(text, mine) {
      const t = phone?.el.querySelector('.phone-thread');
      if (!t) return;
      t.insertAdjacentHTML('beforeend', `<div class="bub ${mine ? 'me' : 'them'}">${esc(text)}</div>`);
      t.scrollTop = t.scrollHeight;
    }

    function showPortrait(id, pose) {
      if (!id) { stage.innerHTML = ''; shown = null; phone = null; return; }
      phone = null;
      if (shown && shown.id === id && shown.pose === pose) return;
      stage.innerHTML = `<div class="dlg-portrait ${shown?.id === id ? '' : 'enter'}">${portraitHTML(id, pose, 'big')}</div>`;
      shown = { id, pose };
    }
    // art that failed offline gets another chance when the connection returns (dom.js resetMissingArt)
    const onArtRetry = () => { if (shown && !phone && stage.querySelector('.ph-portrait')) { const cur = shown; shown = { id: cur.id, pose: null }; showPortrait(cur.id, cur.pose); } };
    window.addEventListener('pnwh:art-retry', onArtRetry);

    let waiting = false, done = false;
    // Skip: fast-forward read lines; stops at an unread line (unless the "skip unread too" setting is on) and at choices
    let skipping = false, skipT = null;
    const skipBtn = ov.querySelector('.dlg-skip-btn');
    function setSkip(on) {
      skipping = on; clearTimeout(skipT);
      skipBtn.setAttribute('aria-pressed', String(on)); skipBtn.classList.toggle('on', on);
      if (on && waiting) { waiting = false; step(); }
    }
    function finish() {
      if (done) return; done = true;
      clearTimeout(skipT); flushRead();
      window.removeEventListener('pnwh:art-retry', onArtRetry);
      document.removeEventListener('keydown', onKey, true);
      untrap(); unisolateLog?.();
      ov.classList.add('out');
      setTimeout(() => { ov.remove(); showNotes(); if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true }); resolve(); }, 180);
    }
    function step() {
      showNotes();
      const r = runner.next();
      choicesEl.innerHTML = '';
      if (r.type === 'end') return finish();
      if (r.type === 'say') {
        const speaker = r.who, fp = readKey(speaker, r.text), seenBefore = isRead(scene.id, fp); // the line as shown, not its position
        markRead(scene.id, fp);
        if (skipping && !seenBefore && !prefs().skipUnread) { setSkip(false); toast('New text, skip paused.', 'info'); }
        const isChar = speaker && speaker !== 'narr' && speaker !== 'mc';
        const mode = PHONE_MODES[r.style];
        if (isChar && mode) { openPhone(speaker, mode, r.pose); if (mode === 'text') bubble(r.text, false); }
        else if (speaker === 'mc' && mode === 'text' && phone?.mode === 'text') bubble(r.text, true);
        else if (isChar) { if (phone && phone.id === speaker && phone.mode !== 'text') openPhone(speaker, phone.mode, r.pose); else showPortrait(speaker, r.pose); }
        const name = speaker === 'mc' ? G.s.name : isChar ? who(speaker)?.short : '';
        nameEl.textContent = name || '';
        nameEl.classList.toggle('hidden', !name);
        nameEl.style.setProperty('--c', isChar ? who(speaker)?.color || '#fff' : 'var(--accent)');
        textEl.className = 'dlg-text ' + (speaker === 'narr' ? 'narr' : speaker === 'mc' ? 'mc' : '') + (r.style === 'text' ? ' sms' : '') + (mode === 'call' || mode === 'video' || (isChar && phone && !mode && phone.id === speaker) ? ' remote' : '');
        // the speaker's name is read out first for screen readers
        textEl.innerHTML = (name ? `<span class="sr-only">${esc(name)}: </span>` : '') + esc(r.text);
        textEl.classList.remove('fade'); void textEl.offsetWidth; textEl.classList.add('fade');
        remember(name, r.text, speaker === 'narr' ? 'narr' : speaker === 'mc' ? 'mc' : 'char');
        nextEl.classList.remove('hidden');
        waiting = true;
        if (document.activeElement !== nextEl) nextEl.focus({ preventScroll: true });
        if (skipping) skipT = setTimeout(() => { if (skipping && waiting && logEl.classList.contains('hidden')) { waiting = false; step(); } }, 70);
        return;
      }
      if (r.type === 'choice') {
        waiting = false;
        if (skipping) setSkip(false);
        nextEl.classList.add('hidden');
        choicesEl.innerHTML = r.options.map((o, n) =>
          `<button class="choice ${o.locked ? 'locked' : ''}" data-i="${o.index}" ${o.locked ? 'disabled aria-disabled="true"' : ''}><span class="choice-n" aria-hidden="true">${n + 1}</span><span class="choice-t">${esc(o.text)}</span>${o.locked ? `<span class="lock">🔒 ${esc(o.why)}</span>` : ''}</button>`).join('');
        choicesEl.querySelector('.choice:not([disabled])')?.focus({ preventScroll: true });
      }
    }
    let choosing = false;
    function choose(btn) {
      if (!btn || btn.disabled || choosing || !btn.isConnected) return;
      choosing = true;
      choicesEl.querySelectorAll('.choice').forEach(b => { b.disabled = true; });
      const r = runner.choose(+btn.dataset.i);
      if (r === 'ok') {
        const said = btn.querySelector('.choice-t')?.textContent || '';
        remember(G.s.name, '› ' + said, 'choice');
        // while texting, a reply option ("Text back: ..." or a quoted line) shows up as your own message
        if (phone?.mode === 'text') {
          const m = said.match(/^Text back:\s*(.+)$/i) || said.match(/^["“](.+)["”]$/);
          if (m) bubble(m[1].replace(/^["“]|["”]$/g, ''), true);
        }
      }
      if (r === 'retry') toast('That option is no longer available.', 'warn');
      step();
      choosing = false;
    }
    function openLog() {
      setHidden(false);
      if (skipping) setSkip(false);
      logInner.innerHTML = history.map(h => `<p class="log-${h.kind}">${h.name ? `<b>${esc(h.name)}:</b> ` : ''}${esc(h.text)}</p>`).join('') || '<p class="muted">Nothing yet.</p>';
      logEl.classList.remove('hidden');
      unisolateLog?.(); unisolateLog = isolate(logEl, logEl.parentElement); // the scene behind the log is unreachable
      logInner.scrollTop = logInner.scrollHeight;
      ov.querySelector('.dlg-log-close').focus();
    }
    function closeLog() { logEl.classList.add('hidden'); unisolateLog?.(); unisolateLog = null; (waiting ? nextEl : choicesEl.querySelector('.choice:not([disabled])'))?.focus(); }

    // Hide the text box to look at the scene (background, characters, illustration). While hidden, any tap or key
    // only brings it back; nothing advances or gets chosen by accident.
    let uiHidden = false;
    const hideBtn = ov.querySelector('.dlg-hide-btn'), hintEl = ov.querySelector('.dlg-hidden-hint');
    function setHidden(on) {
      if (on === uiHidden) return;
      uiHidden = on;
      if (on && skipping) setSkip(false);
      ov.classList.toggle('ui-hidden', on);
      hideBtn.setAttribute('aria-pressed', String(on));
      hideBtn.textContent = on ? 'Show text' : 'Hide';
      hideBtn.setAttribute('aria-label', on ? 'Show the text box again' : 'Hide the text box to see the scene');
      hintEl.textContent = on ? 'Text hidden. Tap anywhere to show it again.' : '';
      if (on) hideBtn.focus({ preventScroll: true });
      else (waiting ? nextEl : choicesEl.querySelector('.choice:not([disabled])'))?.focus({ preventScroll: true });
    }

    function onKey(e) {
      if (done || e.repeat) return; // holding a key down must not race through lines or choices
      if (!logEl.classList.contains('hidden')) { if (e.key === 'Escape') { e.preventDefault(); closeLog(); } return; }
      if (e.key === 'h' || e.key === 'H') { e.preventDefault(); setHidden(!uiHidden); return; }
      if (uiHidden) { if (!['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) { e.preventDefault(); setHidden(false); } return; }
      if (e.key === 's' || e.key === 'S') { e.preventDefault(); setSkip(!skipping); return; }
      if (skipping && e.key === 'Escape') { e.preventDefault(); setSkip(false); return; }
      if (waiting && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) {
        e.preventDefault(); waiting = false; step(); return;
      }
      if (!waiting && /^[1-9]$/.test(e.key)) {
        const btn = choicesEl.querySelectorAll('.choice')[+e.key - 1];
        if (btn) { e.preventDefault(); choose(btn); }
      }
    }
    document.addEventListener('keydown', onKey, true);

    ov.addEventListener('click', e => {
      if (e.target.closest('.dlg-hide-btn')) { e.stopPropagation(); return setHidden(!uiHidden); }
      if (uiHidden) { e.stopPropagation(); return setHidden(false); } // a tap while hidden only brings the text back
      if (e.target.closest('.dlg-log-btn')) { e.stopPropagation(); return openLog(); }
      if (e.target.closest('.dlg-skip-btn')) { e.stopPropagation(); return setSkip(!skipping); }
      if (e.target.closest('.dlg-log-close')) { e.stopPropagation(); return closeLog(); }
      if (e.target.closest('.dlg-log')) return;
      const btn = e.target.closest('.choice');
      if (btn) { e.stopPropagation(); return choose(btn); }
      if (skipping) return setSkip(false); // tapping the scene stops skipping
      if (waiting) { waiting = false; step(); }
    });
    step();
  });
}
