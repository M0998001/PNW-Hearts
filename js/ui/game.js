// Main game screen: HUD, location view, town map, phone, and all player actions.
import { D, who } from '../engine/data.js';
import { G, saveGame, loadGame, saveMeta, deleteSave, SAVE_SLOTS } from '../engine/state.js';
import * as L from '../engine/logic.js';
import * as R from '../engine/romance.js';
import { pickScene, resolveScene, pendingStoryScene, markStoryPlayed } from '../engine/dialogue.js';
import { $, el, esc, portraitHTML, itemIconHTML, setBg, sheet, closeSheet, confirmSheet, bar, toast } from './dom.js';
import { playScene, showNotes } from './dialogue-ui.js';

let tab = 'here';
let phoneTab = 'stats';
let onQuit = () => {};
let busy = false;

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
  if (G.s.pendingEnding) return showEnding(G.s.pendingEnding);
  saveGame('auto'); // autosave after every action: iOS can kill background tabs at any time
  render();
}

async function run(fn) {
  if (busy) return;
  busy = true;
  try { await fn(); } catch (e) { console.error(e); toast('Something went wrong: ' + e.message, 'bad'); }
  finally { busy = false; }
  after();
}

// ---------- endings ----------
const ENDKEY = 'pnwh.endings';
export function endingsFound() { try { return JSON.parse(localStorage.getItem(ENDKEY)) || {}; } catch { return {}; } }

function showEnding(e) {
  const found = endingsFound();
  found[e.id] = { title: e.title, kind: e.kind, char: e.char, at: Date.now() };
  try { localStorage.setItem(ENDKEY, JSON.stringify(found)); } catch {}
  const bad = e.kind === 'bad';
  const ov = el(`<div class="ending ${esc(e.kind)}">
    <div class="ending-card">
      <div class="ending-kind">${bad ? 'BAD ENDING' : e.kind === 'good' ? 'ENDING' : 'ENDING'}</div>
      <h1>${esc(e.title)}</h1>
      <p>${esc(e.text || '')}</p>
      <p class="tiny muted">Endings found: ${Object.keys(found).length}</p>
      ${bad ? '<p class="tiny muted">Loading your autosave gives you two days to change course before this can happen again.</p>' : ''}
      ${bad
        ? '<button class="btn wide" data-e="load">Load last autosave</button><button class="btn wide ghost" data-e="title">Title screen</button>'
        : '<button class="btn wide" data-e="continue">Keep living in Echo Bay</button><button class="btn wide ghost" data-e="title">Title screen</button>'}
    </div></div>`);
  document.getElementById('app').appendChild(ov);
  ov.addEventListener('click', ev => {
    const a = ev.target.closest('[data-e]')?.dataset.e;
    if (!a) return;
    ov.remove();
    if (a === 'title') { if (!bad) { G.s.pendingEnding = null; saveGame('auto'); } return onQuit(); }
    if (a === 'load') {
      loadGame('auto'); G.s.pendingEnding = null; tab = 'here';
      // grace period: the ending that just played can't fire again for 2 in-game days, so the player can change course
      if (e.scene) G.s.vars['_grace.' + e.scene] = G.s.day + 2;
      return after();
    }
    G.s.pendingEnding = null; saveGame('auto'); render();
  });
}

// ---------- rendering ----------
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
      const pend = s.queue.some(q => q.char === id) ? '<span class="dot">!</span>' : '';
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
const PHONE_TABS = [['stats', '📊', 'Stats'], ['contacts', '💌', 'Contacts'], ['jobs', '💼', 'Jobs'], ['bag', '🎒', 'Bag'], ['home', '🛋️', 'Home'], ['saves', '💾', 'System']];

function viewPhone() {
  const tabs = `<div class="phone-tabs">${PHONE_TABS.map(([id, ic, n]) => `<button class="${phoneTab === id ? 'on' : ''}" data-act="ptab" data-id="${id}"><span>${ic}</span>${n}</button>`).join('')}</div>`;
  const body = { stats: phStats, contacts: phContacts, jobs: phJobs, bag: phBag, home: phHome, saves: phSaves }[phoneTab]();
  return tabs + body;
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
  let mode = ps.length === 1 ? (s.exclusive ? 'Exclusive 💍' : 'Dating') : (secrets.length ? 'Seeing multiple people — secretly ⚠️' : 'Polyamorous 💞');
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
  }).join('')}<p class="tiny muted">The game autosaves after everything you do. Saves live in this browser on this device. Add the game to your Home Screen for the best experience.</p></section>
  <section class="card"><h3>Endings found</h3>${Object.values(endingsFound()).map(e => `<div class="kv"><span>${esc(e.title)}</span><b class="${e.kind === 'bad' ? 'warn' : 'good'}">${e.kind === 'bad' ? 'Bad' : 'Ending'}</b></div>`).join('') || '<p class="muted tiny">None yet.</p>'}</section>
  <section class="card"><button class="btn wide ghost" data-act="quitgame">Quit to title</button></section>`;
}

// ---------- clicks ----------
function onViewClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b || b.getAttribute('aria-disabled') === 'true') {
    const why = b?.querySelector('.a-why')?.textContent; if (why) toast(why, 'warn');
    return;
  }
  const { act, id } = b.dataset;
  const s = G.s;
  switch (act) {
    case 'travel': s.location = id; tab = 'here'; after(); $('.view').scrollTop = 0; break;
    case 'ptab': phoneTab = id; render(); break;
    case 'phone': tab = 'phone'; phoneTab = id; render(); break;
    case 'activity': run(async () => { L.doActivity(id); }); break;
    case 'work': run(async () => {
      const r = L.workShift(id);
      if (r.promotion) await playScene(pickScene('_generic', 'promotion', { vars: r.promotion }), { vars: r.promotion });
    }); break;
    case 'apply': run(async () => {
      const r = L.applyJob(id);
      if (!r.ok) return toast(r.why, 'warn');
      await playScene(pickScene('_generic', 'hired', { vars: r.vars }), { vars: r.vars, bg: D.job[id].location });
    }); break;
    case 'quit': confirmSheet(`Quit your job at ${D.job[id].employer}? You'll lose your progress there.`, 'Quit').then(ok => { if (ok) { L.quitJob(id); after(); } }); break;
    case 'shop': openShop(); break;
    case 'approach': run(() => approach(id)); break;
    case 'profile': openProfile(id); break;
    case 'equip': L.equipOutfit(id); after(); break;
    case 'place': L.placeFurniture(id); after(); break;
    case 'item': if (D.item[id].use) { L.useItem(id); after(); } else toast(D.item[id].desc); break;
    case 'save': if (saveGame(id)) toast(`Saved to slot ${id}.`, 'good'); render(); break;
    case 'load': confirmSheet('Load this save? Unsaved progress will be lost.', 'Load').then(ok => { if (ok && loadGame(id)) { toast('Loaded.', 'good'); tab = 'here'; after(); } }); break;
    case 'quitgame': confirmSheet('Quit to the title screen? Your progress is autosaved.', 'Quit').then(ok => ok && onQuit()); break;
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
      const r = L.buy(id);
      if (!r.ok) toast(r.why, 'warn');
      showNotes(); saveGame('auto'); renderHud(); draw();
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
  const qi = s.queue.findIndex(q => q.char === id);
  if (qi >= 0) {
    const q = s.queue.splice(qi, 1)[0];
    const ctx = { char: id, vars: q.vars || {} };
    await playScene(resolveScene(q.scene, id, ctx), ctx);
    return;
  }
  const ev = pickScene(id, 'event', { char: id });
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
  switch (o) {
    case 'talk': return run(async () => { R.doTalk(id); await playScene(pickScene(id, 'talk', ctx), ctx); R.witness(id); });
    case 'flirt': return run(async () => { const r = R.doFlirt(id); await playScene(pickScene(id, 'flirt_' + r, ctx), ctx); R.witness(id); });
    case 'gift': return openGiftPicker(id);
    case 'date': return openDatePicker(id);
    case 'askout': return run(async () => { const r = R.doAskOut(id); await playScene(pickScene(id, 'askout_' + r, ctx), ctx); });
    case 'poly': return run(async () => { R.markInteract(id); await playScene(pickScene(id, 'poly_talk', ctx), ctx); });
    case 'exclusive': return run(async () => { R.doExclusive(id); await playScene(pickScene(id, 'exclusive', ctx), ctx); });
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
      const ctx = { char: id, vars: { item } };
      await playScene(pickScene(id, 'gift_' + r, ctx), ctx);
    });
  });
}

function openDatePicker(id) {
  const venues = R.dateVenues();
  const body = sheet(`<h2>Date with ${esc(D.chars[id].short)}</h2><p class="muted">Where to? Pick somewhere they'll love. A date takes one time slot. You have $${G.s.money}.</p>
    ${venues.map(v => `<button class="action ${G.s.money < v.date.cost ? 'disabled' : ''}" data-v="${v.id}"><div class="a-main"><div class="a-title">${esc(v.date.label)}</div><div class="a-desc">${esc(v.name)}</div><div class="chips">${chip('$' + v.date.cost, 'warn')}${v.date.tags.map(t => chip(t)).join('')}</div></div><span class="a-go">›</span></button>`).join('') || '<p class="muted">Nowhere is open for a date right now.</p>'}`);
  body.addEventListener('click', e => {
    const v = e.target.closest('[data-v]')?.dataset.v;
    if (!v) return;
    closeSheet();
    run(async () => {
      const r = R.doDate(id, v);
      if (!r.ok) return toast(r.why, 'warn');
      const ctx = { char: id, venue: v, result: r.result, vars: { venue: v } };
      await playScene(pickScene(id, 'date', ctx), ctx);
      R.witness(id);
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
