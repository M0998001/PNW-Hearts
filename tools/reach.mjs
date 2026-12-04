// Ending reachability.
//   1. Controlled state: for every scene that can award an ending, build a game state that satisfies the scene's
//      trigger ("when"), confirm the engine would actually offer the scene in that state, then search its choices
//      (several random seeds for skill checks) until the ending fires.
//   2. Producers: every flag the trigger needs is set somewhere in the game, and every meter it needs can move
//      in the required direction. This doesn't prove a player can get there, but it catches dead requirements.
// Usage: node tools/reach.mjs [--json]
import { D, G, L, R, DL, ST, seeded, quiet } from '../tests/harness.mjs';

const toArr = v => (Array.isArray(v) ? v : [v]);
const tierMinAff = id => D.config.tiers.find(t => t.id === id)?.min ?? 0;
const slotIdx = v => (typeof v === 'number' ? v : D.config.slots.findIndex(n => n.toLowerCase() === String(v).toLowerCase()));
const dayIdx = v => (typeof v === 'number' ? v : D.config.weekdays.findIndex(n => n.toLowerCase() === String(v).toLowerCase().slice(0, 3)));

// ---------- condition solver: mutate G.s so that `c` holds (best effort, verified afterwards) ----------
function makeDating(id) { const c = G.s.chars[id]; c.met = true; c.status = 'dating'; c.aff = Math.max(c.aff, 60); }
function solve(c, ctx) {
  if (!c) return;
  if (Array.isArray(c)) { c.forEach(x => solve(x, ctx)); return; }
  const s = G.s, id = c.char || ctx.char, cs = id ? s.chars[id] : null;
  for (const [k, v] of Object.entries(c)) {
    switch (k) {
      case 'any': { // first alternative that can be made true
        for (const alt of v) { const snap = JSON.stringify(s); solve(alt, ctx); if (L.check(alt, ctx)) break; G.s = JSON.parse(snap); }
        break;
      }
      case 'not': break; // handled by verification; most are "not seen" style
      case 'met': if (cs) cs.met = v; break;
      case 'tierMin': if (cs) { cs.met = true; cs.aff = Math.max(cs.aff, tierMinAff(v)); } break;
      case 'tierMax': if (cs) cs.aff = Math.min(cs.aff, Math.max(0, (D.config.tiers[L.tierIdx(v) + 1]?.min ?? 101) - 1)); break;
      case 'affMin': if (cs) { cs.met = true; cs.aff = Math.max(cs.aff, v); } break;
      case 'affMax': if (cs) cs.aff = Math.min(cs.aff, v); break;
      case 'status': if (cs) { const st = toArr(v)[0]; cs.met = true; cs.status = st; if (st === 'dating') cs.aff = Math.max(cs.aff, 60); } break;
      case 'statusNot': if (cs && toArr(v).includes(cs.status)) cs.status = ['none', 'dating', 'ex'].find(x => !toArr(v).includes(x)); break;
      case 'jealousyMin': if (cs) cs.jealousy = Math.max(cs.jealousy, v); break;
      case 'polyMin': if (cs) cs.poly = Math.max(cs.poly, v); break;
      case 'polyOK': if (cs) { if (v) makeDating(id); cs.polyOK = v; } break;
      case 'exclusive': if (v) { makeDating(id); s.exclusive = id; cs.polyOK = false; } else if (s.exclusive === id) s.exclusive = null; break;
      case 'knows': if (cs && !cs.knows.includes(v)) cs.knows.push(v); break;
      case 'flag': toArr(v).forEach(f => (s.flags[f] = true)); break;
      case 'notFlag': toArr(v).forEach(f => delete s.flags[f]); break;
      case 'stat': for (const [st, n] of Object.entries(v)) s.stats[st] = Math.max(s.stats[st], n); break;
      case 'statMax': for (const [st, n] of Object.entries(v)) s.stats[st] = Math.min(s.stats[st], n); break;
      case 'moneyMin': s.money = Math.max(s.money, v); break;
      case 'slot': s.slot = slotIdx(toArr(v)[0]); break;
      case 'weekday': { const want = dayIdx(toArr(v)[0]); while (L.weekdayIdx() !== want) s.day++; break; }
      case 'weekend': while (L.isWeekend() !== v) s.day++; break;
      case 'location': s.location = toArr(v)[0]; break;
      case 'dayMin': s.day = Math.max(s.day, v); break;
      case 'dayMax': s.day = Math.min(s.day, v); break;
      case 'item': for (const it of toArr(v)) { const t = D.item[it]?.type; if (t === 'furniture') { s.ownedFurniture.push(it); s.furniture[D.item[it].slot] = it; } else if (t === 'outfit') s.outfits.push(it); else s.inventory[it] = 1; } break;
      case 'outfitTag': { const o = D.items.find(i => i.type === 'outfit' && toArr(v).some(t => i.tags?.includes(t))); if (o) { s.outfits.push(o.id); s.outfit = o.id; } break; }
      case 'unlock': { const f = D.items.find(i => i.bonus?.unlock?.includes(v)); if (f) { s.ownedFurniture.push(f.id); s.furniture[f.slot] = f.id; } break; }
      case 'comfortMin': for (const f of D.items.filter(i => i.type === 'furniture').sort((a, b) => (b.bonus?.comfort || 0) - (a.bonus?.comfort || 0))) { if (L.comfort() >= v) break; if (!s.furniture[f.slot] || (D.item[s.furniture[f.slot]].bonus?.comfort || 0) < (f.bonus?.comfort || 0)) { s.ownedFurniture.push(f.id); s.furniture[f.slot] = f.id; } } break;
      case 'job': s.jobs[toArr(v)[0]] ??= { level: 0, shifts: 0, shiftsAtLevel: 0, perf: 0, lastShiftDay: 0 }; break;
      case 'jobLevel': for (const [j, n] of Object.entries(v)) s.jobs[j] = { level: n, shifts: 0, shiftsAtLevel: 0, perf: 0, lastShiftDay: 0 }; break;
      case 'partnersMin': { const others = D.romanceIds.filter(x => x !== 'ivy' && s.chars[x].status !== 'dating'); while (R.partners().length < v && others.length) makeDating(others.shift()); break; }
      case 'partnersMax': break;
      case 'dating': toArr(v).forEach(makeDating); break;
      case 'notDating': toArr(v).forEach(x => { if (s.chars[x]?.status === 'dating') s.chars[x].status = 'none'; }); break;
      case 'seen': toArr(v).forEach(x => (s.seen[x] = 1)); break;
      case 'notSeen': toArr(v).forEach(x => delete s.seen[x]); break;
      case 'harmonyMin': for (const [pk, n] of Object.entries(v)) { const key = pk.split('|').sort().join('|'); s.pairs[key] = n + 10; } break;
      case 'var': for (const [vk, n] of Object.entries(v)) s.vars[vk] = Math.max(s.vars[vk] || 0, n); break;
      case 'varMax': for (const [vk, n] of Object.entries(v)) s.vars[vk] = Math.min(s.vars[vk] || 0, n); break;
      case 'pastVar': for (const [vk, n] of Object.entries(v)) { s.day = Math.max(s.day, n + 1); s.vars[vk] = s.day - n; } break;
      case 'unseenDays': if (cs) { s.day = Math.max(s.day, v + 1); cs.lastSeen = s.day - v; } break;
      case 'away': for (const x of toArr(v)) s.away[x] = s.day + 5; break;
      case 'polyHealthy': if (v) {
        if (R.partners().length < 2) { const others = D.romanceIds.filter(x => x !== 'ivy' && s.chars[x].status !== 'dating'); while (R.partners().length < 2) makeDating(others.shift()); }
        for (const p of R.partners()) { s.chars[p].polyOK = true; s.chars[p].knows = R.partners().filter(q => q !== p); }
        s.exclusive = null; if (R.partners().includes('ivy')) s.flags['ivy.mending'] = true;
      } break;
      default: break; // char, chance, venue, result, giftItem: context, not state
    }
  }
}

// ---------- scene search ----------
function ctxFor(sc, extra = {}) {
  const owner = sc.owner;
  return owner?.startsWith('_') ? { ...extra } : { char: owner, ...extra };
}
/** Run scene `sc` with a fixed list of choice picks. Returns { ending, choices: [optionTexts], over } */
function runPath(sc, ctx, picks, seed) {
  return seeded(seed, () => quiet(() => {
    const r = new DL.Runner(sc, ctx); let k = 0, steps = 0;
    while (steps++ < 3000) {
      const st = r.next();
      if (st.type === 'end' || G.s.pendingEnding) return { ending: G.s.pendingEnding, over: false };
      if (st.type === 'choice') {
        const open = st.options.filter(o => !o.locked);
        if (k >= picks.length) return { ending: null, over: true, width: open.length };
        const o = open[picks[k++] % open.length];
        r.choose(o.index);
      }
    }
    return { ending: null, over: false };
  }));
}
function findEnding(sc, ctx, want, snap) {
  // breadth-first over choice prefixes, several seeds for rolls
  const queue = [[]]; let tries = 0;
  while (queue.length && tries < 4000) {
    const picks = queue.shift();
    for (const seed of [1, 7, 42, 99, 1234, 31337]) {
      tries++; G.s = JSON.parse(snap);
      const res = runPath(sc, ctx, picks, seed);
      if (res.ending?.id === want) return { picks, seed };
      if (res.over && seed === 1) for (let i = 0; i < res.width; i++) queue.push([...picks, i]);
    }
  }
  return null;
}

const scenePoolsOf = sc => toArr(sc.pool || 'none');
function engineWouldOffer(sc, ctx) {
  // auto scenes: pendingStoryScene-style eligibility; others: pickScene-style eligibility for that pool
  if (sc.once && G.s.seen[sc.id]) return 'already seen';
  if (DL.partnersAway(sc)) return 'a required character is away';
  if (!L.check(sc.when, { ...ctx, recheck: true })) return 'trigger not satisfied';
  if (!sc.owner.startsWith('_') && !G.s.chars[sc.owner]?.met && !sc.anytime && scenePoolsOf(sc).includes('auto')) return 'owner not met';
  return null;
}

// ---------- producers ----------
function collectProducers() {
  const flags = new Set(), up = new Set(), down = new Set(), setVar = new Set();
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== 'object') return;
    if (o.flag !== undefined && (o.say !== undefined || o.fx === undefined)) { /* step-level flag inside fx handled below */ }
    for (const [k, v] of Object.entries(o)) {
      if (k === 'fx' || k === 'use' || k === 'recover') walkFx(v);
      else walk(v);
    }
  };
  const walkFx = fx => {
    for (const f of toArr(fx)) {
      if (!f || typeof f !== 'object') continue;
      if (f.flag) toArr(f.flag).forEach(x => flags.add(x));
      if (f.add) for (const [k, n] of Object.entries(f.add)) (n > 0 ? up : down).add(k);
      if (f.set) for (const k of Object.keys(f.set)) setVar.add(k);
      if (f.setDay) for (const k of Object.keys(f.setDay)) setVar.add(k);
      if (f.atLeast) for (const k of Object.keys(f.atLeast)) up.add(k);
      if (f.atMost) for (const k of Object.keys(f.atMost)) down.add(k);
      if (f.chance) walkFx(f.chance.fx);
    }
  };
  for (const sc of Object.values(D.scenes)) walk(sc);
  walk(D.activities); walk(D.items);
  for (const id of D.romanceIds) { const ch = D.chars[id]; walk(ch.daily || []); walk(ch.onWitness || []); }
  return { flags, up, down, setVar };
}
function needsOf(c, out = { flags: new Set(), varUp: new Set(), varDown: new Set(), past: new Set() }) {
  if (!c) return out;
  if (Array.isArray(c)) { c.forEach(x => needsOf(x, out)); return out; }
  if (c.any) { /* any branch is enough: only require the first */ needsOf(c.any[0], out); }
  if (c.flag) toArr(c.flag).forEach(f => out.flags.add(f));
  if (c.var) Object.keys(c.var).forEach(k => out.varUp.add(k));
  if (c.varMax) Object.entries(c.varMax).forEach(([k, n]) => { if (n > 0) return; out.varDown.add(k); });
  if (c.pastVar) Object.keys(c.pastVar).forEach(k => out.past.add(k));
  return out;
}

// ---------- run ----------
export function reachability() {
  const prod = collectProducers(), results = [];
  for (const e of D.endings) {
    for (const sid of D.endingScenes[e.id] || []) {
      const sc = D.scenes[sid];
      const ctx = ctxFor(sc, { venue: scenePoolsOf(sc).includes('date') ? 'beach' : undefined, result: 'great' });
      ST.G.s = ST.newState('Reach');
      for (const s2 of D.pools._story?.auto || []) G.s.seen[s2.id] = 1;
      G.s.day = 30; G.s.slot = 1;
      if (ctx.char) { G.s.chars[ctx.char].met = true; }
      solve(sc.when, ctx); solve(sc.when, ctx); // twice: later keys can depend on earlier ones
      let blocked = engineWouldOffer(sc, ctx);
      // weekly routines matter (e.g. a group ending waits for a day everyone is in town): try the other weekdays
      for (let k = 1; blocked === 'trigger not satisfied' && k < 7; k++) { G.s.day += 1; blocked = engineWouldOffer(sc, ctx); }
      const snap = JSON.stringify(G.s);
      let path = blocked ? null : findEnding(sc, ctx, e.id, snap), note = '';
      if (!path && !blocked) { // in-scene checks may need a well-developed player
        const st = JSON.parse(snap); for (const k of Object.keys(st.stats)) st.stats[k] = Math.max(st.stats[k], 70);
        path = findEnding(sc, ctx, e.id, JSON.stringify(st)); if (path) note = 'needs stats ~70 for an in-scene check';
      }
      const need = needsOf(sc.when);
      const missing = [
        ...[...need.flags].filter(f => !prod.flags.has(f)).map(f => `flag ${f} is never set`),
        ...[...need.varUp].filter(v => !prod.up.has(v) && !prod.setVar.has(v)).map(v => `${v} never increases`),
        ...[...need.past].filter(v => !prod.setVar.has(v)).map(v => `${v} deadline is never set`),
      ];
      results.push({ ending: e.id, kind: e.kind, char: e.char, scene: sid, offered: !blocked, blocked, reached: !!path, path, note, missing });
    }
  }
  return results;
}

if (process.argv[1]?.endsWith('reach.mjs')) {
  const res = reachability();
  if (process.argv.includes('--json')) console.log(JSON.stringify(res, null, 1));
  else {
    const byEnding = {};
    for (const r of res) (byEnding[r.ending] ??= []).push(r);
    let ok = 0;
    for (const [id, rs] of Object.entries(byEnding)) {
      const good = rs.some(r => r.reached && !r.missing.length);
      if (good) ok++;
      console.log(`${good ? '✅' : '❌'} ${id.padEnd(30)} ${rs.map(r => `${r.scene}${r.note ? ` (${r.note})` : ''}${r.reached ? '' : ` (${r.blocked || 'ending not reached in scene'})`}${r.missing.length ? ' [' + r.missing.join('; ') + ']' : ''}`).join(' | ')}`);
    }
    console.log(`\n${ok}/${Object.keys(byEnding).length} endings reachable from a controlled state with all requirements produced somewhere in the game.`);
    process.exit(ok === Object.keys(byEnding).length ? 0 : 1);
  }
}
