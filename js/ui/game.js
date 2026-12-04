// Main game screen: HUD, location view, town map, phone, and all player actions.
import { D, who } from '../engine/data.js';
import { G, saveGame, loadGame, saveMeta, deleteSave, SAVE_SLOTS, migrate } from '../engine/state.js';
import * as L from '../engine/logic.js';
import * as R from '../engine/romance.js';
import { pickScene, pickEvent, resolveScene, pendingStoryScene, markStoryPlayed, takeQueued, hasQueued } from '../engine/dialogue.js';
import * as A from '../engine/actions.js';
import { openGuide, openWarnings, cgGalleryHTML, viewCG, plannerHTML, downloadArt, offlineArtSupported } from './extras.js';
import { $, el, esc, portraitHTML, itemIconHTML, setBg, sheet, closeSheet, confirmSheet, bar, toast, prefs, setPref, trapFocus } from './dom.js';
import { playScene, showNotes, dialogueHistory, clearDialogueHistory } from './dialogue-ui.js';
import { endingsFound, recordEnding } from '../engine/collection.js';
import { applyRecovery, activeRecoveries } from '../engine/recovery.js';
import { downloadBackup, importBackup, safeLoad, checkImport } from './backup-ui.js';

let tab = 'here';
let phoneTab = 'journal';
let onQuit = () => {};
let busy = false;
let checkpoint = null;      // JSON snapshot taken before each action: last-resort recovery if the autosave can't be read
let saveWarned = false;

/** Snapshot the state before an action changes it. */
function takeCheckpoint() { try { checkpoint = JSON.stringify(G.s); } catch { checkpoint = null; } }

/** Autosave, and tell the player once if the browser refuses (private mode, storage full). */
/**
 * Leave for the title screen without ever losing progress silently: save first; if that fails, say so and offer
 * Retry / Export a backup / Cancel / Quit without saving (which asks again). Never claims a save that failed.
 */
async function leaveToTitle({ ask = true } = {}) {
  if (ask && !(await confirmSheet('Quit to the title screen? Your game will be saved first.', 'Quit'))) return;
  if (autosave()) return onQuit();
  for (;;) {
    const choice = await new Promise(res => {
      const b = sheet(`<h2>Your progress wasn't saved</h2>
        <p>This browser's storage is full or blocked (private browsing can do this), so the game couldn't save. If you quit now, everything since your last successful save is lost.</p>
        <div class="stack">
          <button class="btn wide" data-q="retry">Try saving again</button>
          <button class="btn wide ghost" data-q="export">Export a backup file</button>
          <button class="btn wide ghost" data-q="cancel">Cancel (keep playing)</button>
          <button class="btn wide ghost danger" data-q="quit">Quit without saving…</button>
        </div>`, { onClose: () => res('cancel'), label: "Your progress wasn't saved" });
      b.addEventListener('click', e => { const q = e.target.closest('[data-q]')?.dataset.q; if (q) { closeSheet(); res(q); } });
    });
    if (choice === 'cancel') return render();
    if (choice === 'retry') { saveWarned = false; if (autosave()) { toast('Saved.', 'good'); return onQuit(); } continue; }
    if (choice === 'export') { downloadBackup(G.s); continue; }
    if (choice === 'quit' && await confirmSheet("Quit without saving? Everything since your last successful save will be lost. This can't be undone.", 'Quit without saving')) return onQuit();
  }
}

/** An action check from engine/actions.js: true if allowed, otherwise explains why and returns false. */
function guard(check) { if (check.ok) return true; toast(check.why || "You can't do that right now.", 'warn'); return false; }

function autosave() {
  const ok = saveGame('auto');
  if (!ok && !saveWarned) { saveWarned = true; toast("Couldn't autosave: this browser's storage is full or blocked (private mode?). Export a backup from Phone → System.", 'bad'); }
  if (ok) saveWarned = false;
  return ok;
}

export function startGame({ quit }) {
  onQuit = quit;
  tab = 'here';
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="game">
      <div class="scene-bg"></div>
      <header class="hud"></header>
      <main class="view"></main>
      <nav class="tabbar">
        <button data-tab="map"><span class="ti">🗺️</span>Town</button>
        <button data-tab="here"><span class="ti">📍</span>Here</button>
        <button data-tab="phone"><span class="ti">📱</span>Phone</button>
      </nav>
    </div>`;
  app.querySelector('.tabbar').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (b) { tab = b.dataset.tab; render(); $('.view').scrollTop = 0; }
  });
  app.querySelector('.view').addEventListener('click', onViewClick);
  takeCheckpoint();
  after();
}

// ---------- the loop: after every action ----------
async function after() {
  if (busy) return;
  busy = true;
  try {
    showNotes();
    let p;
    while (!G.s.pendingEnding && (p = pendingStoryScene())) { markStoryPlayed(p.sc); await playScene(p.sc, p.ctx); }
  } finally { busy = false; }
  if (G.s.pendingEnding) return showEnding(G.s.pendingEnding); // never autosave a half-applied terminal branch
  warnDeadlines();
  autosave(); // autosave after every action: iOS can kill background tabs at any time
  render();
}

async function run(fn) {
  if (busy) return;
  takeCheckpoint();
  busy = true;
  try { await fn(); } catch (e) { console.error(e); toast('Something went wrong: ' + e.message, 'bad'); }
  finally { busy = false; }
  after();
}

// ---------- journal: deadlines and commitments ----------
/** Active route deadlines from each character's "journal" data, soonest first. */
export function activeDeadlines() {
  const s = G.s, out = [];
  for (const id of D.romanceIds) {
    if (!s.chars[id].met) continue;
    for (const j of D.chars[id].journal || []) {
      if (!L.check(j.when, { char: id }) || !(j.deadline in s.vars)) continue;
      out.push({ char: id, ...j, days: s.vars[j.deadline] - s.day });
    }
  }
  return out.sort((a, b) => a.days - b.days);
}
/** One heads-up per day when something is due today or tomorrow. */
function warnDeadlines() {
  const s = G.s;
  for (const d of activeDeadlines()) {
    if (d.days > 1 || d.days < 0) continue;
    const key = `_warned.${d.deadline}`;
    if (s.vars[key] === s.day) continue;
    s.vars[key] = s.day;
    toast(`⏰ ${d.title}: ${d.days === 0 ? 'today' : 'tomorrow'}. See Phone → Journal.`, 'warn');
  }
}

// ---------- endings ----------
export { endingsFound };

const KIND_LABEL = { good: 'GOOD ENDING', neutral: 'NEUTRAL ENDING', bad: 'BAD ENDING' };

/** Restore the state from just before the fatal action. The in-memory checkpoint is taken before every action
 *  of *this* playthrough, so it comes first; the autosave is only a fallback, and only if it belongs to the same
 *  playthrough (loading slot 1 and dying at once must not drop you into whatever the autosave held). */
function recoverFromEnding() {
  const pid = G.s?.pid, current = G.s;
  // the Log belongs to the timeline you're leaving: rolling back must not show what was said after the checkpoint
  if (checkpoint) {
    try { const s = migrate(JSON.parse(checkpoint)); if (!pid || s.pid === pid) { G.s = s; clearDialogueHistory(); return 'checkpoint'; } } catch (e) { console.error(e); }
  }
  if (saveMeta('auto')?.pid === pid && loadGame('auto') && G.s.pid === pid) { clearDialogueHistory(); return 'auto'; }
  G.s = current;
  return null;
}

function showEnding(e) {
  const found = recordEnding(e); // recorded before anything else, so even a bad ending counts toward the collection
  const bad = e.kind === 'bad';
  const ov = el(`<div class="ending ${esc(e.kind)}" role="dialog" aria-modal="true" aria-labelledby="ending-title">
    <div class="ending-card">
      <div class="ending-kind">${KIND_LABEL[e.kind] || 'ENDING'}</div>
      <h1 id="ending-title" tabindex="-1">${esc(e.title)}</h1>
      <p>${esc(e.text || '')}</p>
      <p class="tiny muted">Endings found: ${Object.keys(found).length} of ${D.endings.length}</p>
      ${bad ? '<p class="tiny muted">Loading your autosave gives you two days to change course before this can happen again.</p>' : ''}
      ${bad
        ? '<button class="btn wide" data-e="load">Load last autosave</button><button class="btn wide ghost" data-e="title">Title screen</button>'
        : '<button class="btn wide" data-e="continue">Keep living in Echo Bay</button><button class="btn wide ghost" data-e="title">Title screen</button>'}
    </div></div>`);
  document.getElementById('app').appendChild(ov);
  const release = trapFocus(ov);
  ov.querySelector('h1').focus();
  let handled = false;
  ov.addEventListener('click', ev => {
    const a = ev.target.closest('[data-e]')?.dataset.e;
    if (!a || handled) return;
    handled = true;
    release(); ov.remove();
    if (a === 'title') { if (!bad) { G.s.pendingEnding = null; return leaveToTitle({ ask: false }); } return onQuit(); }
    if (a === 'load') {
      const from = recoverFromEnding();
      if (!from) { toast("Couldn't find a save to go back to. Returning to the title screen; your manual saves are untouched.", 'bad'); return onQuit(); }
      
      G.s.pendingEnding = null; tab = 'here';
      // grace period: no scene that leads to this ending can play for 2 in-game days; the first time, the route
      // also eases back from the brink and leaves a hint (see engine/recovery.js)
      const rec = applyRecovery(e);
      autosave();
      if (rec.hint) toast(`You have ${rec.days} days to change course. ${rec.hint}`, 'warn');
      return after();
    }
    G.s.pendingEnding = null; autosave(); render();
  });
}

// ---------- rendering ----------
// art that failed while offline gets another chance once the connection is back (dom.js resetMissingArt)
window.addEventListener('pnwh:art-retry', () => { if (G.s && document.querySelector('.hud')) render(); });

export function render() {
  const s = G.s;
  setBg($('.scene-bg'), s.location, L.isNight());
  renderHud();
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const v = $('.view');
  v.innerHTML = tab === 'map' ? viewMap() : tab === 'phone' ? viewPhone() : viewHere();
}

function renderHud() {
  const s = G.s;
  const slotIcon = ['🌅', '☀️', '🌇', '🌙'][s.slot];
  $('.hud').innerHTML = `
    <div class="hud-row">
      <div class="hud-time"><b>Day ${s.day}</b> · ${L.weekdayName()} · ${slotIcon} ${L.slotName()}</div>
      <div class="hud-money ${s.money < 0 ? 'neg' : ''}">$${s.money.toLocaleString()}</div>
    </div>
    <div class="hud-row small">
      <div class="hud-energy">⚡ ${s.energy}/${D.config.maxEnergy} ${bar(s.energy, D.config.maxEnergy, 'energy')}</div>
      <div class="hud-loc">${esc(D.loc[s.location].name)}</div>
    </div>`;
}

const chip = (t, cls = '') => `<span class="chip ${cls}">${t}</span>`;

function viewHere() {
  const s = G.s, loc = D.loc[s.location];
  const open = L.isOpen(loc);
  const people = open ? L.charsAt(loc.id) : [];
  let h = `<section class="card loc-card"><h2>${esc(loc.name)}</h2><p class="muted">${esc(loc.desc)}</p>${!open ? `<p class="warn">Closed right now. Open: ${loc.open.map(i => D.config.slots[i]).join(', ')}.</p>` : ''}</section>`;

  if (people.length) {
    h += `<section class="card"><h3>People here</h3><div class="people">${people.map(id => {
      const c = s.chars[id], ch = D.chars[id];
      const label = c.met ? ch.short : '???';
      const t = c.met ? L.tierOf(c.aff).name : 'Stranger';
      const pend = hasQueued(id) ? '<span class="dot">!</span>' : '';
      return `<button class="person" data-act="approach" data-id="${id}" style="--c:${ch.color}">${pend}${portraitHTML(id, 'neutral', 'thumb')}<span class="pname">${esc(label)}</span><span class="ptier">${c.status === 'dating' ? '💗 ' : ''}${esc(t)}</span></button>`;
    }).join('')}</div></section>`;
  }

  // Work
  const jobsHere = Object.keys(s.jobs).filter(j => D.job[j].location === loc.id);
  if (jobsHere.length) {
    h += `<section class="card"><h3>Work</h3>${jobsHere.map(j => {
      const job = D.job[j], js = s.jobs[j], lvl = job.levels[js.level], av = L.shiftAvailability(j);
      return actionBtn('work', j, `Work: ${lvl.title}`, `${job.employer}`, [chip(`+$${lvl.pay}`, 'good'), chip(`⚡${lvl.energy}`), chip('⏱ 1 slot')], av);
    }).join('')}</section>`;
  }

  // Job opening at this location
  const hiring = D.jobs.filter(j => j.location === loc.id && !s.jobs[j.id] && loc.id !== 'home');
  if (hiring.length) {
    h += `<section class="card"><h3>Now hiring</h3>${hiring.map(j => {
      const av = L.canApply(j.id);
      return actionBtn('apply', j.id, `Apply: ${j.levels[0].title}`, j.employer, [chip(`$${j.levels[0].pay}/shift`, 'good')], av);
    }).join('')}</section>`;
  }

  // Activities
  if (open && loc.activities?.length) {
    h += `<section class="card"><h3>Things to do</h3>${loc.activities.map(id => {
      const a = D.act[id];
      if (!a || (a.showIf && !L.check(a.showIf, {}))) return '';
      const av = L.activityAvailability(a);
      const chips = [];
      if (a.cost) chips.push(chip(`$${a.cost}`, 'warn'));
      if (a.energy > 0) chips.push(chip(`⚡${a.energy}`));
      if (a.energy < 0) chips.push(chip(`⚡+${-a.energy}`, 'good'));
      if (a.fx?.stat) for (const [st, n] of Object.entries(a.fx.stat)) chips.push(chip(`${D.stats.find(x => x.id === st).icon}+${n}`, 'stat'));
      if (!a.special) chips.push(chip(`⏱ ${a.time ?? 1}`));
      return actionBtn('activity', id, a.name, a.desc, chips, av);
    }).join('')}</section>`;
  }

  // Shop
  if (open && loc.shop) h += `<section class="card"><button class="btn wide" data-act="shop">🛍️ Browse the shop</button></section>`;
  if (loc.home) h += `<section class="card"><button class="btn wide ghost" data-act="phone" data-id="home">🛋️ Furnish your apartment</button></section>`;
  if (!people.length && !loc.home && open) h += `<p class="muted center">Nobody you know is around right now.</p>`;
  return h;
}

function actionBtn(act, id, title, desc, chips, av) {
  return `<button class="action ${av.ok ? '' : 'disabled'}" data-act="${act}" data-id="${id}" ${av.ok ? '' : 'aria-disabled="true"'}>
    <div class="a-main"><div class="a-title">${esc(title)}</div><div class="a-desc">${esc(desc || '')}</div><div class="chips">${chips.join('')}</div></div>
    ${av.ok ? '<span class="a-go">›</span>' : `<span class="a-why">${esc(av.why || '')}</span>`}
  </button>`;
}

function viewMap() {
  const s = G.s;
  const districts = [...new Set(D.locations.map(l => l.district))];
  return `<section class="card map-head"><h2>Echo Bay</h2><p class="muted">Getting around town is free. ${L.weekdayName()} ${L.slotName()}.</p></section>` +
    districts.map(d => `<section class="card"><h3>${esc(d)}</h3><div class="locs">${D.locations.filter(l => l.district === d && !l.hidden).map(l => {
      const open = L.isOpen(l);
      const ppl = open ? L.charsAt(l.id) : [];
      const faces = ppl.map(id => `<span class="face" style="--c:${D.chars[id].color}" title="${s.chars[id].met ? esc(D.chars[id].short) : '?'}">${s.chars[id].met ? esc(D.chars[id].short[0]) : '?'}</span>`).join('');
      const work = Object.keys(s.jobs).some(j => D.job[j].location === l.id) ? '💼' : '';
      return `<button class="loc ${l.id === s.location ? 'here' : ''} ${open ? '' : 'closed'}" data-act="travel" data-id="${l.id}">
        <span class="loc-name">${esc(l.name)} ${work}</span>
        <span class="loc-sub">${open ? (faces || '<span class="muted">—</span>') : 'Closed'}</span>
      </button>`;
    }).join('')}</div></section>`).join('');
}

// ---------- phone ----------
const PHONE_TABS = [['journal', '📓', 'Journal'], ['stats', '📊', 'Stats'], ['contacts', '💌', 'People'], ['jobs', '💼', 'Jobs'], ['bag', '🎒', 'Bag'], ['home', '🛋️', 'Home'], ['saves', '💾', 'System']];

function viewPhone() {
  const tabs = `<div class="phone-tabs" role="tablist">${PHONE_TABS.map(([id, ic, n]) => `<button role="tab" aria-selected="${phoneTab === id}" class="${phoneTab === id ? 'on' : ''}" data-act="ptab" data-id="${id}"><span aria-hidden="true">${ic}</span>${n}</button>`).join('')}</div>`;
  const body = { journal: phJournal, stats: phStats, contacts: phContacts, jobs: phJobs, bag: phBag, home: phHome, saves: phSaves }[phoneTab]();
  return tabs + body;
}

function phJournal() {
  const s = G.s, cfg = D.config;
  const dl = activeDeadlines();
  let h = activeRecoveries().map(r => `<section class="card recover" style="--c:${D.chars[r.char]?.color || '#888'}"><h3>Second chance</h3><p>${esc(r.hint)}</p><p class="tiny muted">${r.days > 0 ? `${r.days} day${r.days > 1 ? 's' : ''} of breathing room left.` : 'Last day of breathing room.'}</p></section>`).join('');
  h += `<section class="card"><h3>Coming up</h3>`;
  h += dl.length ? dl.map(d => {
    const ch = D.chars[d.char];
    const when = d.days < 0 ? 'any time now' : d.days === 0 ? 'today' : d.days === 1 ? 'tomorrow' : `in ${d.days} days`;
    return `<div class="jr" style="--c:${ch.color}"><div class="jr-top"><b>${esc(d.title)}</b><span class="chip ${d.days <= 3 ? 'bad' : d.days <= 7 ? 'warn' : ''}">${esc(when)}</span></div>
      <div class="tiny muted">${esc(ch.short)} · ${esc(d.goal || '')}</div><div class="tiny">${esc(d.help || '')}</div></div>`;
  }).join('') : '<p class="muted tiny">No deadlines right now. Get to know people; stories will find you.</p>';
  const ri = L.rentInfo(), rd = ri.daysUntil;
  const today = ri.firstDay ? 'No rent today: it starts next week.' : ri.lateToday ? `Rent bounced this morning: -$${ri.amount + ri.lateFee} with the late fee.` : ri.chargedToday ? `Rent of $${ri.amount} was paid this morning.` : '';
  h += `<div class="jr"><div class="jr-top"><b>Next rent: $${cfg.rent.amount}</b><span class="chip ${rd <= 1 && s.money < cfg.rent.amount ? 'bad' : ''}">${rd === 1 ? 'tomorrow' : `in ${rd} days`}</span></div>${today ? `<div class="tiny">${esc(today)}</div>` : ''}${ri.owed ? `<div class="tiny warn">You owe $${ri.owed.toLocaleString()}; your paychecks go toward it first.</div>` : ''}<div class="tiny muted">Taken automatically first thing ${cfg.weekdays[cfg.rent.dueWeekday]} morning ($${cfg.rent.lateFee} late fee if you're short). You have $${s.money.toLocaleString()}.</div></div></section>`;

  // today's work
  const shifts = Object.keys(s.jobs).filter(j => L.shiftAvailability(j).ok);
  if (Object.keys(s.jobs).length) h += `<section class="card"><h3>Work</h3>${Object.keys(s.jobs).map(j => { const job = D.job[j]; return `<div class="kv"><span>${esc(job.employer)}</span><b class="${shifts.includes(j) ? 'good' : 'muted'}">${shifts.includes(j) ? 'Shift open now' : job.days.map(i => cfg.weekdays[i].slice(0, 3)).join(' ') + ' · ' + job.slots.map(i => cfg.slots[i]).join('/')}</b></div>`; }).join('')}</section>`;

  // people: partners, who's away, who hasn't been told
  const ps = R.partners();
  const away = D.romanceIds.filter(id => s.chars[id].met && L.isAway(id));
  const untold = R.undisclosedPairs();
  if (ps.length || away.length) {
    h += `<section class="card"><h3>People</h3>`;
    h += ps.map(p => {
      const ago = s.day - s.chars[p].lastSeen;
      const late = ago > cfg.affection.neglectDaysBeforeDecay;
      return `<div class="kv"><span>💗 ${esc(D.chars[p].short)}</span><b class="${late ? 'warn' : 'muted'}">${ago <= 0 ? 'seen today' : `last seen ${ago} day${ago > 1 ? 's' : ''} ago`}</b></div>`;
    }).join('');
    h += away.map(id => { const back = s.away[id] - s.day; return `<div class="kv"><span>${esc(D.chars[id].short)}</span><b class="muted">${back > 365 ? 'has left Echo Bay' : `away, back in ${back} day${back > 1 ? 's' : ''}`}</b></div>`; }).join('');
    if (untold.length) h += `<p class="tiny warn">${[...new Set(untold.map(x => x[0]))].map(p => D.chars[p].short).join(', ')} agreed to an open relationship but hasn't been told about everyone yet. Tell them yourself (Talk menu) before they hear it from someone else.</p>`;
    h += `</section>`;
  }
  h += plannerHTML(dl);
  return h;
}

function phStats() {
  const s = G.s;
  return `<section class="card"><h3>${esc(s.name)}</h3>${D.stats.map(st => {
    const v = L.statVal(st.id);
    const extra = st.id === 'style' && L.outfitStyle() ? ` <span class="muted">(${s.stats.style} + ${L.outfitStyle()} outfit)</span>` : '';
    return `<div class="stat"><div class="stat-top"><span>${st.icon} ${st.name}</span><b>${v}${extra}</b></div>${bar(v, D.config.statMax, 'stat-' + st.id)}<div class="muted tiny">${esc(st.desc)}</div></div>`;
  }).join('')}</section>
  <section class="card"><h3>Life</h3>
    <div class="kv"><span>Money</span><b>$${s.money.toLocaleString()}</b></div>
    <div class="kv"><span>Total earned</span><b>$${s.totals.earned.toLocaleString()}</b></div>
    <div class="kv"><span>Shifts worked</span><b>${s.totals.shifts}</b></div>
    <div class="kv"><span>Dates</span><b>${s.totals.dates}</b></div>
    <div class="kv"><span>Apartment comfort</span><b>${L.comfort()}</b></div>
    <div class="kv"><span>Next rent</span><b>$${D.config.rent.amount} on ${D.config.weekdays[D.config.rent.dueWeekday]}</b></div>
  </section>
  <section class="card"><h3>Recent</h3><div class="log">${s.log.slice(0, 12).map(l => `<div>${esc(l)}</div>`).join('') || '<span class="muted">Nothing yet.</span>'}</div></section>`;
}

function relSummary() {
  const s = G.s, ps = R.partners();
  if (!ps.length) return '<p class="muted">Single. For now.</p>';
  const names = ps.map(p => D.chars[p].short).join(', ');
  const secrets = R.secretPairs();
  const mode = { exclusive: 'Exclusive 💍', dating: 'Dating', open: 'Polyamorous, everyone knows 💞', secret: 'Seeing multiple people, secretly ⚠️', undisclosed: "Open, but someone hasn't been told yet ⚠️", known: "Someone knows, but hasn't agreed ⚠️" }[R.agreement()];
  return `<p><b>${esc(mode)}</b>: ${esc(names)}</p>${secrets.length ? `<p class="warn tiny">${[...new Set(secrets.map(x => x[0]))].map(p => D.chars[p].short).join(', ')} ${secrets.length > 1 ? "don't" : "doesn't"} know everything. Secrets come out eventually.</p>` : ''}`;
}

function phContacts() {
  const s = G.s;
  const met = D.romanceIds.filter(id => s.chars[id].met);
  return `<section class="card"><h3>Relationships</h3>${relSummary()}</section>
  <section class="card">${met.length ? met.map(id => {
    const c = s.chars[id], ch = D.chars[id], t = L.tierOf(c.aff);
    const status = c.status === 'dating' ? (s.exclusive === id ? chip('💍 Exclusive', 'love') : chip('💗 Dating', 'love')) : c.status === 'ex' ? chip('💔 Ex', 'bad') : '';
    const poly = c.status === 'dating' && c.polyOK ? chip('💞 Poly OK', 'good') : '';
    const jeal = c.status === 'dating' && c.jealousy > 30 ? chip(`😠 Jealous ${Math.round(c.jealousy)}`, 'warn') : '';
    return `<button class="contact" data-act="profile" data-id="${id}" style="--c:${ch.color}">${portraitHTML(id, 'neutral', 'thumb')}
      <div class="c-main"><div class="c-name">${esc(ch.short)} <span class="muted tiny">${esc(ch.trope)}</span></div>
      <div class="c-tier">${esc(t.name)} · ${Math.round(c.aff)}/100</div>${bar(c.aff, 100, 'aff')}<div class="chips">${status}${poly}${jeal}</div></div></button>`;
  }).join('') : '<p class="muted">You haven\'t met anyone yet. Get out there!</p>'}</section>`;
}

function phJobs() {
  const s = G.s;
  const mine = Object.keys(s.jobs);
  let h = `<section class="card"><h3>Your jobs (${mine.length}/${D.config.maxJobs})</h3>`;
  h += mine.length ? mine.map(j => {
    const job = D.job[j], js = s.jobs[j], lvl = job.levels[js.level], next = job.levels[js.level + 1];
    const miss = next ? L.jobReqMet(next.req, js) : [];
    return `<div class="job"><div class="job-top"><b>${esc(lvl.title)}</b><span class="muted">${esc(job.employer)}</span></div>
      <div class="tiny">$${lvl.pay}/shift · ${job.slots.map(i => D.config.slots[i]).join('/')} · ${job.days.map(i => D.config.weekdays[i]).join(' ')} · @ ${esc(D.loc[job.location].name)}</div>
      <div class="tiny">Performance ${Math.floor(js.perf)} ${bar(js.perf, 100, 'perf')}</div>
      ${next ? `<div class="tiny">Next: <b>${esc(next.title)}</b> ($${next.pay}) ${miss.length ? '— needs ' + esc(miss.join(', ')) : '— ready! Work a shift.'}</div>` : '<div class="tiny good">Top of the ladder!</div>'}
      <button class="btn small ghost" data-act="quit" data-id="${j}">Quit</button></div>`;
  }).join('') : '<p class="muted">Unemployed. Rent waits for no one.</p>';
  h += `</section><section class="card"><h3>Job board</h3>${D.jobs.filter(j => !s.jobs[j.id]).map(j => {
    const av = L.canApply(j.id);
    return actionBtn('apply', j.id, `${j.name} — ${j.employer}`, j.desc, [chip(`$${j.levels[0].pay}+/shift`, 'good'), chip(j.slots.map(i => D.config.slots[i]).join('/'))], av);
  }).join('')}</section>`;
  return h;
}

function phBag() {
  const s = G.s;
  const inv = Object.entries(s.inventory).filter(([, n]) => n > 0);
  return `<section class="card"><h3>Outfit</h3><div class="grid">${s.outfits.map(id => {
    const it = D.item[id];
    return `<button class="tile ${s.outfit === id ? 'on' : ''}" data-act="equip" data-id="${id}">${itemIconHTML(id)}<span>${esc(it.name)}</span><span class="tiny">Style +${it.style}</span></button>`;
  }).join('')}</div></section>
  <section class="card"><h3>Items</h3>${inv.length ? `<div class="grid">${inv.map(([id, n]) => {
    const it = D.item[id];
    return `<button class="tile" data-act="item" data-id="${id}">${itemIconHTML(id)}<span>${esc(it.name)}</span><span class="tiny">×${n}${it.use ? ' · tap to use' : ''}</span></button>`;
  }).join('')}</div>` : '<p class="muted">Empty. Gifts you buy show up here.</p>'}</section>`;
}

function phHome() {
  const s = G.s;
  return `<section class="card"><h3>Unit 2B</h3><p class="muted">Comfort ${L.comfort()} · Sleep restores ${D.config.baseSleepEnergy + L.furnitureBonus('sleep')} energy. Buy furniture at Timberline Home Goods downtown.</p></section>
  <section class="card">${D.furnitureSlots.map(slot => {
    const cur = s.furniture[slot.id];
    const owned = s.ownedFurniture.filter(id => D.item[id].slot === slot.id);
    return `<div class="fslot"><div class="fs-name">${esc(slot.name)}</div>
      <div class="fs-items">${owned.length ? owned.map(id => `<button class="tile small ${cur === id ? 'on' : ''}" data-act="place" data-id="${id}">${itemIconHTML(id)}<span>${esc(D.item[id].name)}</span></button>`).join('') : '<span class="muted tiny">Empty</span>'}</div></div>`;
  }).join('')}</section>`;
}

function phSaves() {
  return `<section class="card"><h3>Save game</h3>${SAVE_SLOTS.map(slot => {
    const m = saveMeta(slot);
    const label = slot === 'auto' ? 'Autosave' : `Slot ${slot}`;
    return `<div class="save-row"><div><b>${label}</b><div class="tiny muted">${m ? `${esc(m.name)} · Day ${m.day} · $${m.money} · ${new Date(m.at).toLocaleString()}` : 'Empty'}</div></div>
      <div class="row gap">${slot !== 'auto' ? `<button class="btn small" data-act="save" data-id="${slot}">Save</button>` : ''}${m ? `<button class="btn small ghost" data-act="load" data-id="${slot}">Load</button>` : ''}</div></div>`;
  }).join('')}<p class="tiny muted">The game autosaves after everything you do. Saves live in this browser on this device, so back them up before clearing Safari data or switching phones.</p>
    <div class="row gap"><button class="btn small ghost" data-act="export">Export backup</button><button class="btn small ghost" data-act="import">Import backup</button></div></section>
  <section class="card"><h3>Help</h3><div class="row gap wrap"><button class="btn small ghost" data-act="guide">Beginner's guide</button><button class="btn small ghost" data-act="warnings">Content notes</button></div></section>
  ${galleryHTML()}
  ${cgGalleryHTML()}
  <section class="card"><h3>Settings</h3>
    <div class="kv"><span>Text size</span><button class="btn small ghost" data-act="textsize">${prefs().text === 'large' ? 'Large' : 'Normal'}</button></div>
    <div class="kv"><span>Reduce motion</span><button class="btn small ghost" data-act="motion" aria-pressed="${!!prefs().reduceMotion}">${prefs().reduceMotion ? 'On' : 'Off'}</button></div>
    <div class="kv"><span>Skip also skips new text</span><button class="btn small ghost" data-act="skipunread" aria-pressed="${!!prefs().skipUnread}">${prefs().skipUnread ? 'On' : 'Off'}</button></div>
    ${offlineArtSupported() ? `<div class="kv"><span>Artwork for offline play</span><button class="btn small ghost" data-act="offlineart">Download</button></div>` : ''}
    <p class="tiny muted">Pinch to zoom works anywhere. In dialogue, tap, press Space/Enter, or use the Next button; number keys pick choices. "Log" shows this playthrough's recent lines; "Skip" (or S) fast-forwards lines you've read before and stops at new text and choices; "Hide" (or H) tucks the text box away so you can see the scene, and a tap brings it back.</p></section>
  <section class="card"><button class="btn wide ghost" data-act="quitgame">Quit to title</button></section>`;
}

const KIND_NAME = { good: 'Good', neutral: 'Neutral', bad: 'Bad' };
function galleryHTML() {
  const found = endingsFound(), spoil = !!prefs().spoilers;
  const byChar = {};
  for (const e of D.endings) (byChar[e.char] ??= []).push(e);
  const total = D.endings.length, have = D.endings.filter(e => found[e.id]).length;
  return `<section class="card"><h3>Endings ${have}/${total}</h3>
    <div class="kv"><span class="tiny muted">Show titles of endings you haven't found</span><button class="btn small ghost" data-act="spoilers" aria-pressed="${spoil}">${spoil ? 'Shown' : 'Hidden'}</button></div>
    ${Object.entries(byChar).map(([c, list]) => {
      const n = list.filter(e => found[e.id]).length;
      return `<details class="gal"><summary><b>${esc(D.chars[c]?.short || c)}</b> <span class="muted tiny">${n}/${list.length}</span></summary>${list.map(e => {
        const got = !!found[e.id];
        return `<div class="kv"><span>${got || spoil ? esc(e.title) : '???'}</span><b class="${e.kind === 'bad' ? 'warn' : e.kind === 'good' ? 'good' : 'muted'}">${KIND_NAME[e.kind] || ''}${got ? ' ✓' : ''}</b></div>`;
      }).join('')}</details>`;
    }).join('')}</section>`;
}

export const _test = { checkImport, recoverFromEnding: () => recoverFromEnding(), takeCheckpoint: () => takeCheckpoint() };

// ---------- clicks ----------
function onViewClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b || b.getAttribute('aria-disabled') === 'true') {
    const why = b?.querySelector('.a-why')?.textContent; if (why) toast(why, 'warn');
    return;
  }
  const { act, id } = b.dataset;
  const s = G.s;
  const stateChanging = !['ptab', 'phone', 'profile', 'shop', 'export', 'import', 'textsize', 'motion', 'spoilers', 'skipunread', 'guide', 'warnings', 'cg', 'offlineart'].includes(act);
  if (busy && stateChanging) return; // a scene or action is still resolving: ignore double taps
  switch (act) {
    case 'travel': if (!A.canTravel(id).ok) return; takeCheckpoint(); s.location = id; tab = 'here'; after(); $('.view').scrollTop = 0; break;
    case 'ptab': phoneTab = id; render(); break;
    case 'phone': tab = 'phone'; phoneTab = id; render(); break;
    case 'activity': if (!guard(A.canDoActivity(id))) return; run(async () => {
      // going to bed: a "bedtime" story scene (lying awake, a late text) plays before the day ends
      if (D.act[id]?.special === 'sleep' && L.activityAvailability(D.act[id]).ok) { const b = pickScene('_story', 'bedtime', {}); if (b) await playScene(b, {}); if (G.s.pendingEnding) return; }
      L.doActivity(id);
    }); break;
    case 'work': if (!guard(A.canWork(id))) return; run(async () => {
      const r = L.workShift(id);
      if (r.promotion) await playScene(pickScene('_generic', 'promotion', { vars: r.promotion }), { vars: r.promotion });
    }); break;
    case 'apply': if (!guard(A.canApplyHere(id))) return; run(async () => {
      const r = L.applyJob(id);
      if (!r.ok) return toast(r.why, 'warn');
      await playScene(pickScene('_generic', 'hired', { vars: r.vars }), { vars: r.vars, bg: D.job[id].location });
    }); break;
    case 'quit': confirmSheet(`Quit your job at ${D.job[id].employer}? You'll lose your progress there.`, 'Quit').then(ok => { if (ok && !busy) { takeCheckpoint(); L.quitJob(id); after(); } }); break;
    case 'shop': openShop(); break;
    case 'approach': if (!guard(A.canApproach(id))) return render(); run(() => approach(id)); break;
    case 'profile': openProfile(id); break;
    case 'equip': takeCheckpoint(); L.equipOutfit(id); after(); break;
    case 'place': takeCheckpoint(); L.placeFurniture(id); after(); break;
    case 'item': if (D.item[id].use) { takeCheckpoint(); L.useItem(id); after(); } else toast(D.item[id].desc); break;
    case 'save': (saveMeta(id) ? confirmSheet(`Overwrite slot ${id}?`, 'Overwrite') : Promise.resolve(true)).then(ok => {
      if (!ok) return;
      if (saveGame(id)) toast(`Saved to slot ${id}.`, 'good');
      else toast("Couldn't save: this browser's storage is full or blocked. Try Export backup instead.", 'bad');
      render();
    }); break;
    case 'load': safeLoad(id, { inGame: true }).then(ok => {
      if (!ok) return render();
      clearDialogueHistory(); // even the same playthrough: an earlier save is another timeline
      toast('Loaded.', 'good'); tab = 'here'; takeCheckpoint(); after();
    }); break;
    case 'export': autosave(); downloadBackup(); break;
    case 'import': importBackup({ onDone: render }); break;
    case 'textsize': setPref('text', prefs().text === 'large' ? 'normal' : 'large'); render(); break;
    case 'motion': setPref('reduceMotion', !prefs().reduceMotion); render(); break;
    case 'spoilers': setPref('spoilers', !prefs().spoilers); render(); break;
    case 'skipunread': setPref('skipUnread', !prefs().skipUnread); render(); break;
    case 'guide': openGuide(); break;
    case 'warnings': openWarnings(); break;
    case 'cg': viewCG(id); break;
    case 'offlineart': downloadArt(); break;
    case 'quitgame': leaveToTitle(); break;
  }
}

// ---------- shop ----------
function openShop() {
  const loc = D.loc[G.s.location];
  const draw = () => {
    const items = L.shopItems(loc);
    const isFurn = loc.shop === 'furniture';
    const groups = isFurn ? D.furnitureSlots.map(sl => [sl.name, items.filter(i => i.slot === sl.id)]).filter(g => g[1].length) : [['For sale', items]];
    const body = sheet(`<h2>${esc(loc.name)}</h2><p class="muted">You have $${G.s.money.toLocaleString()}</p>` + groups.map(([g, list]) => `<h3>${esc(g)}</h3>` + list.map(it => {
      const owned = (it.type === 'furniture' || it.type === 'outfit') && L.owns(it.id);
      const bonus = it.bonus ? Object.entries(it.bonus).map(([k, v]) => k === 'unlock' ? `unlocks ${v.join(', ')}` : `${k} +${v}`).join(' · ') : it.style ? `style +${it.style}` : it.use ? `energy +${it.use.energy}` : (it.tags || []).join(', ');
      return `<div class="shop-item">${itemIconHTML(it.id)}<div class="si-main"><b>${esc(it.name)}</b><div class="tiny muted">${esc(it.desc)}</div><div class="tiny">${esc(bonus)}</div></div>
        <button class="btn small" data-buy="${it.id}" ${owned || G.s.money < it.price ? 'disabled' : ''}>${owned ? 'Owned' : '$' + it.price}</button></div>`;
    }).join('')).join(''));
    body.addEventListener('click', e => {
      const id = e.target.closest('[data-buy]')?.dataset.buy;
      if (!id) return;
      if (!guard(A.canBuy(id))) return;
      const r = L.buy(id);
      if (!r.ok) toast(r.why, 'warn');
      showNotes(); autosave(); renderHud(); draw();
    });
  };
  draw();
}

// ---------- characters ----------
async function approach(id) {
  const s = G.s, ch = D.chars[id], c = s.chars[id];
  if (!c.met && ch.approach && !L.check({ stat: ch.approach.stat })) { toast(ch.approach.message, 'warn'); return; }
  if (!c.met) {
    R.markInteract(id);
    await playScene(pickScene(id, 'intro', { char: id }), { char: id });
    return; // they introduce themselves; tap again to interact
  }
  const q = takeQueued(id); // stale items (a confrontation about someone you've since left) are dropped here
  if (q) {
    const ctx = { char: id, vars: q.vars || {} };
    const sc = resolveScene(q.scene, id, ctx);
    if (sc) { await playScene(sc, ctx); return; }
  }
  const ev = pickEvent(id);
  if (ev) { R.markInteract(id); await playScene(ev, { char: id }); return; }
  openCharMenu(id);
}

function openCharMenu(id) {
  const s = G.s, ch = D.chars[id], c = s.chars[id], t = L.tierOf(c.aff);
  const opts = R.interactions(id);
  const body = sheet(`
    <div class="cm-head" style="--c:${ch.color}">${portraitHTML(id, c.status === 'dating' ? 'happy' : 'neutral', 'mid')}
      <div><h2>${esc(ch.short)}</h2><div class="muted">${esc(t.name)}${c.status === 'dating' ? ' · 💗 Dating' : c.status === 'ex' ? ' · 💔 Ex' : ''}</div>${bar(c.aff, 100, 'aff')}</div></div>
    <div class="cm-opts">${opts.map(o => `<button class="btn wide ${o.danger ? 'danger ghost' : ''}" data-o="${o.id}" ${o.ok ? '' : 'disabled'}>${esc(o.label)}${o.ok ? '' : `<span class="tiny"> — ${esc(o.why || '')}</span>`}</button>`).join('')}</div>`);
  body.addEventListener('click', e => {
    const o = e.target.closest('[data-o]')?.dataset.o;
    if (!o) return;
    closeSheet();
    interact(id, o);
  });
}

function interact(id, o) {
  const ctx = { char: id };
  if (!guard(A.canInteract(id, o))) return render(); // the same rule the menu used, checked again on the tap
  switch (o) {
    case 'talk': return run(async () => { if (!R.doTalk(id)) return toast(`You've already caught up with ${D.chars[id].short} today.`, 'info'); await playScene(pickScene(id, 'talk', ctx), ctx); R.witness(id); });
    case 'flirt': return run(async () => { const r = R.doFlirt(id); if (!r) return; await playScene(pickScene(id, 'flirt_' + r, ctx), ctx); R.witness(id); });
    case 'gift': return openGiftPicker(id);
    case 'date': return openDatePicker(id);
    case 'askout': return run(async () => { const r = R.doAskOut(id); await playScene(pickScene(id, 'askout_' + r, ctx), ctx); });
    case 'poly': return run(async () => { R.markInteract(id); await playScene(pickScene(id, 'poly_talk', ctx), ctx); });
    case 'exclusive': return run(async () => { R.doExclusive(id); await playScene(pickScene(id, 'exclusive', ctx), ctx); });
    case 'disclose': return run(async () => { R.disclose(id); });
    case 'breakup': return confirmSheet(`Break up with ${D.chars[id].short}?`, 'Break up').then(ok => ok && run(async () => {
      await playScene(pickScene(id, 'breakup', ctx), ctx); R.breakUp(id);
    }));
  }
}

function openGiftPicker(id) {
  const items = R.giftables();
  const body = sheet(`<h2>Give ${esc(D.chars[id].short)} a gift</h2><div class="grid">${items.map(i => `<button class="tile" data-g="${i}">${itemIconHTML(i)}<span>${esc(D.item[i].name)}</span><span class="tiny">×${L.itemCount(i)}</span></button>`).join('')}</div>`);
  body.addEventListener('click', e => {
    const item = e.target.closest('[data-g]')?.dataset.g;
    if (!item) return;
    closeSheet();
    run(async () => {
      const r = R.doGift(id, item);
      if (!r) return toast("You can't give a gift right now.", 'warn');
      const ctx = { char: id, vars: { item } };
      await playScene(pickScene(id, 'gift_' + r, ctx), ctx);
    });
  });
}

function openDatePicker(id) {
  const venues = R.dateVenues();
  const late = G.s.slot === 3;
  const body = sheet(`<h2>Date with ${esc(D.chars[id].short)}</h2><p class="muted">Where to? Pick somewhere they'll love. A date takes one time slot. You have $${G.s.money.toLocaleString()}.</p>
    ${late ? '<p class="tiny warn">It\'s night: a date now ends your day. Somewhere out means less sleep; a night in at home means a normal night\'s sleep.</p>' : ''}
    ${venues.map(v => { const ok = R.canAffordDate(v); return `<button class="action ${ok ? '' : 'disabled'}" data-v="${v.id}" ${ok ? '' : 'aria-disabled="true"'}><div class="a-main"><div class="a-title">${esc(L.isNight() && v.date.labelNight ? v.date.labelNight : v.date.label)}</div><div class="a-desc">${esc(v.name)}</div><div class="chips">${chip(v.date.cost ? '$' + v.date.cost : 'Free', v.date.cost ? 'warn' : 'good')}${late && v.id !== 'home' ? chip('Less sleep', 'warn') : ''}${v.date.tags.map(t => chip(t)).join('')}</div></div>${ok ? '<span class="a-go">›</span>' : '<span class="a-why">Can\'t afford</span>'}</button>`; }).join('') || '<p class="muted">Nowhere is open for a date right now.</p>'}`);
  body.addEventListener('click', e => {
    const btn = e.target.closest('[data-v]'), v = btn?.dataset.v;
    if (!v) return;
    if (btn.getAttribute('aria-disabled') === 'true') return toast("You can't afford that one.", 'warn');
    closeSheet();
    run(async () => {
      const r = R.doDate(id, v);
      if (!r.ok) return toast(r.why, 'warn');
      // the clock hasn't moved yet: the scene, its conditions, lighting and any witnesses all see the date's real time
      const ctx = { char: id, venue: v, result: r.result, vars: { venue: v } };
      try { await playScene(pickScene(id, 'date', ctx), ctx); R.witness(id, r.present); }
      finally { R.finishDate(); }
    });
  });
}

function openProfile(id) {
  const s = G.s, ch = D.chars[id], c = s.chars[id];
  const ti = L.tierIdx(L.tierOf(c.aff).id);
  const facts = ch.facts.map(f => L.tierIdx(f.tier) <= ti ? `<li>${esc(f.text)}</li>` : `<li class="muted">🔒 Get closer to learn more (${esc(D.config.tiers[L.tierIdx(f.tier)].name)})</li>`).join('');
  const where = L.charLocation(id);
  sheet(`<div class="cm-head" style="--c:${ch.color}">${portraitHTML(id, 'happy', 'mid')}<div><h2>${esc(ch.name)}</h2><div class="muted">${esc(ch.trope)} · ${ch.age} · ${esc(ch.pronouns)}</div></div></div>
    <p><i>${esc(ch.tagline)}</i></p>
    <h3>What you know</h3><ul class="facts">${facts}</ul>
    <div class="kv"><span>Right now</span><b>${where ? esc(D.loc[where].name) : 'Unknown'}</b></div>
    ${(ch.meters || []).filter(m => L.check(m.hiddenUntil, { char: id })).map(m => `<div class="stat"><div class="stat-top"><span>${esc(m.label)}</span><b>${Math.round(L.getVar(m.var))}</b></div><div class="bar"><div class="bar-fill" style="width:${L.getVar(m.var)}%;background:${m.color}"></div></div></div>`).join('')}
    ${c.status === 'dating' ? `<div class="kv"><span>Poly</span><b>${c.polyOK ? 'Open 💞' : 'Not discussed'}</b></div><div class="kv"><span>Jealousy</span><b>${Math.round(c.jealousy)}</b></div>` : ''}`);
}
