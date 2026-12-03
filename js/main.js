// Boot: load data, show the title screen, start or continue a game.
import { D, loadData } from './engine/data.js';
import { G, newState, loadGame, saveGame, migrate, saveMeta, hasAnySave, latestSlot, SAVE_SLOTS } from './engine/state.js';
import { el, esc, ART, toast, applyPrefs, watchModals } from './ui/dom.js';
import { guardAutosave } from './ui/backup-ui.js';
import { openGuide, openWarnings, confirmWarnings, cgGalleryHTML, viewCG } from './ui/extras.js';
import { endingsFound } from './engine/collection.js';
import { startGame, render, _test as gameTest } from './ui/game.js';
import { playScene } from './ui/dialogue-ui.js';
import * as L from './engine/logic.js';
import * as R from './engine/romance.js';
import { Runner, queueStatus, takeQueued, pickScene, partnersAway } from './engine/dialogue.js';

const app = document.getElementById('app');

async function boot() {
  applyPrefs();
  watchModals();
  try {
    await loadData();
  } catch (e) {
    const offline = navigator.onLine === false;
    app.innerHTML = `<div class="boot error"><div><h2>Couldn't load the game</h2><p>${esc(e.message)}</p>
      <p class="tiny">${offline ? "You're offline. If you've played before on this device, the game should open once it has finished saving itself for offline use; otherwise connect and try again." : 'Check your connection and try again. Your saves are safe on this device.'}</p>
      <button class="btn wide" id="retry">Try again</button></div></div>`;
    app.querySelector('#retry').onclick = () => location.reload();
    console.error(e);
    return;
  }
  title();
}

function title() {
  const cont = hasAnySave();
  app.innerHTML = `
    <div class="title-screen" style="background-image:url('${ART.ui('title_bg.jpg')}'), linear-gradient(180deg,#2d4a43,#16201c 60%,#0d1311)">
      <div class="title-fog"></div>
      <div class="title-logo">
        <img src="${ART.ui('logo.png')}" alt="" onerror="this.remove()">
        <h1>PNW <span>Hearts</span></h1>
        <p>${esc(D.config.town)}</p>
      </div>
      <div class="title-menu">
        ${cont ? '<button class="btn wide" data-t="continue">Continue</button>' : ''}
        <button class="btn wide ${cont ? 'ghost' : ''}" data-t="new">New Game</button>
        ${cont ? '<button class="btn wide ghost" data-t="load">Load</button>' : ''}
        <div class="row gap title-extras"><button class="btn small ghost" data-t="guide">How to play</button><button class="btn small ghost" data-t="gallery">Gallery</button><button class="btn small ghost" data-t="warnings">Content notes</button></div>
      </div>
      <p class="title-foot tiny">A small-town romance · 18+</p>
    </div>`;
  app.querySelector('.title-menu').addEventListener('click', e => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (t === 'new') confirmWarnings().then(ok => ok && nameEntry());
    if (t === 'guide') openGuide();
    if (t === 'warnings') openWarnings();
    if (t === 'gallery') galleryScreen();
    if (t === 'continue') { const sl = latestSlot(); guardAutosave(saveMeta(sl)?.pid, `Continuing slot ${sl}`).then(ok => { if (!ok) return; if (loadGame(sl)) begin(); else toast("That save couldn't be read. Try Load to pick another slot.", 'bad'); }); }
    if (t === 'load') loadMenu();
  });
}

function galleryScreen() {
  app.innerHTML = `<div class="title-screen plain"><div class="panel wide-panel">${endingsSummary()}${cgGalleryHTML()}<button class="btn wide" data-back>Back</button></div></div>`;
  const p = app.querySelector('.panel');
  p.addEventListener('click', e => {
    if (e.target.closest('[data-back]')) return title();
    const b = e.target.closest('[data-act="cg"]'); if (b) viewCG(b.dataset.id);
  });
}
function endingsSummary() {
  const found = endingsFound(), have = D.endings.filter(e => found[e.id]).length;
  return `<h2>Gallery</h2><p class="muted">Endings found: <b>${have}/${D.endings.length}</b>. The full list is in Phone → System during a game.</p>`;
}

function loadMenu() {
  app.innerHTML = `<div class="title-screen plain"><div class="panel"><h2>Load game</h2>
    ${SAVE_SLOTS.map(s => { const m = saveMeta(s); return m ? `<button class="btn wide ghost" data-s="${s}">${s === 'auto' ? 'Autosave' : 'Slot ' + s}: ${esc(m.name)} · Day ${m.day}</button>` : ''; }).join('')}
    <button class="btn wide" data-s="back">Back</button></div></div>`;
  app.querySelector('.panel').addEventListener('click', e => {
    const s = e.target.closest('[data-s]')?.dataset.s;
    if (!s) return;
    if (s === 'back') return title();
    guardAutosave(saveMeta(s)?.pid, `Loading slot ${s}`).then(ok => { if (!ok) return; if (loadGame(s)) begin(); else toast("That save couldn't be read. It may be damaged; nothing was changed.", 'bad'); });
  });
}

function nameEntry() {
  app.innerHTML = `<div class="title-screen plain"><form class="panel" autocomplete="off">
    <h2>Who are you?</h2>
    <p class="muted">Fresh out of college, everything you own in a hatchback, heading for a little town on the Oregon coast.</p>
    <label class="field"><span>Your first name</span><input name="n" maxlength="16" placeholder="Alex" autocapitalize="words" enterkeyhint="go" required></label>
    <button class="btn wide" type="submit">Drive to Echo Bay</button>
    <button class="btn wide ghost" type="button" data-back>Back</button>
  </form></div>`;
  const f = app.querySelector('form');
  f.querySelector('[data-back]').onclick = title;
  f.onsubmit = e => {
    e.preventDefault();
    const n = f.n.value.trim().replace(/[<>{}]/g, '');
    if (!n) return toast('Enter a name.', 'warn');
    guardAutosave(null, 'Starting a new game').then(ok => { if (!ok) return; G.s = newState(n); begin(); });
  };
}

function begin() { startGame({ quit: title }); }

// Offline play: cache the app once it's loaded (skipped under automation so tests always see fresh files).
if ('serviceWorker' in navigator && (!navigator.webdriver || new URLSearchParams(location.search).has('sw')) && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('A new version of PNW Hearts is ready. It will load next time you open the game.', 'info');
      });
    });
  }).catch(e => console.warn('Offline mode unavailable:', e.message));
}

// Dev/test handle: in Safari's console, PNW.G.s is the live save state. After editing it, call PNW.render().
/** Test helper: play a scene without the UI. pick(options) returns the option to take (default: first selectable). */
function runHeadless(id, ctx = {}, pick = o => o.find(x => !x.locked)) {
  const r = new Runner(D.scenes[id], ctx), out = [];
  for (let k = 0; k < 1000; k++) {
    const st = r.next();
    if (st.type === 'end') break;
    if (st.type === 'say') out.push(st.text);
    else { const o = pick(st.options); out.push('> ' + o.text); r.choose(o.index); }
  }
  return out;
}
window.PNW = { G, D, L, R, render, playScene, T: { ...gameTest, Runner, runHeadless, queueStatus, takeQueued, pickScene, partnersAway }, migrate, saveGame, loadGame };

boot();
