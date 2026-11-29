// Boot: load data, show the title screen, start or continue a game.
import { D, loadData } from './engine/data.js';
import { G, newState, loadGame, saveMeta, hasAnySave, latestSlot, SAVE_SLOTS } from './engine/state.js';
import { el, esc, ART, toast } from './ui/dom.js';
import { startGame, render } from './ui/game.js';
import * as L from './engine/logic.js';
import * as R from './engine/romance.js';

const app = document.getElementById('app');

async function boot() {
  try {
    await loadData();
  } catch (e) {
    app.innerHTML = `<div class="boot error"><h2>Couldn't load the game data</h2><p>${esc(e.message)}</p><p class="tiny">If you're running locally, use a local web server (see README).</p></div>`;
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
      </div>
      <p class="title-foot tiny">A small-town romance · 18+</p>
    </div>`;
  app.querySelector('.title-menu').addEventListener('click', e => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (t === 'new') nameEntry();
    if (t === 'continue') { if (loadGame(latestSlot())) begin(); }
    if (t === 'load') loadMenu();
  });
}

function loadMenu() {
  app.innerHTML = `<div class="title-screen plain"><div class="panel"><h2>Load game</h2>
    ${SAVE_SLOTS.map(s => { const m = saveMeta(s); return m ? `<button class="btn wide ghost" data-s="${s}">${s === 'auto' ? 'Autosave' : 'Slot ' + s}: ${esc(m.name)} · Day ${m.day}</button>` : ''; }).join('')}
    <button class="btn wide" data-s="back">Back</button></div></div>`;
  app.querySelector('.panel').addEventListener('click', e => {
    const s = e.target.closest('[data-s]')?.dataset.s;
    if (!s) return;
    if (s === 'back') return title();
    if (loadGame(s)) begin();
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
    G.s = newState(n);
    begin();
  };
}

function begin() { startGame({ quit: title }); }

// iOS: prevent double-tap zoom & rubber-banding on the game shell
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });

// Dev/test handle: in Safari's console, PNW.G.s is the live save state. After editing it, call PNW.render().
window.PNW = { G, D, L, R, render };

boot();
