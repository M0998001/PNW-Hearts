// Autoplay: a simple player bot that plays the real engine, the way the game screen does (js/ui/game.js), to see
// which endings an ordinary player reaches and how the economy feels. It is not clever on purpose: it keeps a job,
// pays rent, hangs out with one person it's interested in, does that person's activities, picks dialogue choices
// at random, and goes to bed at night.
//
//   node tools/autoplay.mjs                     8 characters × 12 seeds, 90 days, summary table
//   node tools/autoplay.mjs --char rox --runs 30 --days 120 --style romance|career|casual|friend|neglect
//   friend: never flirts, asks out or dates.  neglect: plays normally for ten days (neglectFrom), then mostly stays away.
import { D, G, L, R, DL, ST, seeded, quiet, report, where } from '../tests/harness.mjs';
import * as A from '../js/engine/actions.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };

// ---------- the game screen's flows, without the UI ----------
// Every fallback is reported (tests/harness.mjs report) instead of passing silently: a choice with no open option,
// a scene that never ends, a runaway chain of story scenes, a run that hits its loop guard.
function playSceneHeadless(sc, ctx, rng) {
  if (!sc) return;
  const prev = where.scene; where.scene = sc.id;
  try {
    const r = new DL.Runner(sc, ctx);
    for (let k = 0; k < 3000; k++) {
      const st = r.next();
      if (st.type === 'end') return;
      if (st.type === 'choice') {
        const open = st.options.filter(o => !o.locked);
        if (!open.length) { report('no-choice', `every option is locked in ${sc.id}`); return; }
        r.choose(pickOption(open, r, rng).index);
      }
    }
    report('loop-limit', `${sc.id} ran 3000 steps without ending`);
  } finally { where.scene = prev; }
}
// Choice policy. Default: random. `aim` (a list of strings such as 'remy.seen', 'remy.friend_path'): a player
// working toward something prefers options whose effects mention them (most matches wins; ties random), the way
// a person who wants Remy to be seen picks the supportive lines. Set per run via playRun({ aim }).
let AIM = null;
function pickOption(open, runner, rng) {
  if (AIM?.length) {
    const score = o => { const raw = JSON.stringify(runner.pendingChoice?.list?.[o.index]?.fx || {}); return AIM.reduce((t, a) => t + (raw.includes(`"${a}"`) && !raw.includes(`"${a}":-`) ? 1 : 0), 0); };
    const scored = open.map(o => ({ o, s: score(o) })), best = Math.max(...scored.map(x => x.s));
    if (best > 0) { const top = scored.filter(x => x.s === best); return top[Math.floor(rng() * top.length)].o; }
  }
  return open[Math.floor(rng() * open.length)];
}
function afterAction(rng) {
  let p, n = 0;
  while (!G.s.pendingEnding && (p = DL.pendingStoryScene())) {
    if (++n > 20) { report('loop-limit', `more than 20 story scenes in a row (last: ${p.sc.id})`); break; }
    DL.markStoryPlayed(p.sc); playSceneHeadless(p.sc, p.ctx, rng);
  }
}
// ---------- actions: only what the game screen would offer, checked at the moment they happen ----------
// Every action goes through js/engine/actions.js, the same rules the game screen uses. The bot decides with those
// checks against the *current* state (after automatic scenes, dates and anything else that moved the clock); the
// check runs again when the action executes, and a failure there is reported as 'invalid-action' (a test failure).
function act(kind, check, fn) {
  if (!check.ok) { report('invalid-action', `${kind}: ${check.why}`); return null; }
  return fn();
}
const can = (check) => check.ok;
/** Go somewhere (free on the map), then let any automatic story scene play, as the game does after travel. */
function travel(loc, rng) {
  if (G.s.location === loc) return true;
  act(`travel ${loc}`, A.canTravel(loc), () => { G.s.location = loc; });
  afterAction(rng);
  return !G.s.pendingEnding;
}
function doActivity(id) { return act(`activity ${id}`, A.canDoActivity(id), () => L.doActivity(id)); }
/** Idle at home the way a player can: nap during the day, go to bed at night. */
function idleAtHome(rng) {
  if (!travel('home', rng)) return;
  if (G.s.slot < 3 && can(A.canDoActivity('nap'))) return doActivity('nap');
  playSceneHeadless(DL.pickScene('_story', 'bedtime', {}), {}, rng);
  if (!G.s.pendingEnding) doActivity('sleep');
}

function approach(id, rng) {
  return act(`approach ${id}`, A.canApproach(id), () => {
    const s = G.s, ch = D.chars[id], c = s.chars[id];
    if (!c.met && ch.approach && !L.check({ stat: ch.approach.stat })) return 'blocked';
    if (!c.met) { R.markInteract(id); playSceneHeadless(DL.pickScene(id, 'intro', { char: id }), { char: id }, rng); return 'intro'; }
    const q = DL.takeQueued(id);
    if (q) { const ctx = { char: id, vars: q.vars || {} }; const sc = DL.resolveScene(q.scene, id, ctx); if (sc) { playSceneHeadless(sc, ctx, rng); return 'queued'; } }
    const ev = DL.pickEvent(id);
    if (ev) { R.markInteract(id); playSceneHeadless(ev, { char: id }, rng); return 'event'; }
    return 'menu';
  }) || 'invalid';
}
/** Is a menu option available right now (they're here, met, and the menu would enable it)? */
const opt = (id, o) => can(A.canInteract(id, o));
function interact(id, o, rng, extra) {
  return act(`${o} with ${id}`, A.canInteract(id, o), () => {
    const ctx = { char: id };
    switch (o) {
      case 'talk': if (!R.doTalk(id)) return report('invalid-action', `talk with ${id} refused after the menu allowed it`), false; playSceneHeadless(DL.pickScene(id, 'talk', ctx), ctx, rng); R.witness(id); break;
      case 'flirt': { const r = R.doFlirt(id); if (!r) return report('invalid-action', `flirt with ${id} refused`), false; playSceneHeadless(DL.pickScene(id, 'flirt_' + r, ctx), ctx, rng); R.witness(id); break; }
      case 'gift': { const r = R.doGift(id, extra); if (!r) return report('invalid-action', `gift ${extra} to ${id} refused`), false; const c2 = { char: id, vars: { item: extra } }; playSceneHeadless(DL.pickScene(id, 'gift_' + r, c2), c2, rng); break; }
      case 'askout': { const r = R.doAskOut(id); playSceneHeadless(DL.pickScene(id, 'askout_' + r, ctx), ctx, rng); break; }
      case 'poly': R.markInteract(id); playSceneHeadless(DL.pickScene(id, 'poly_talk', ctx), ctx, rng); break;
      case 'disclose': R.disclose(id); break;
      case 'date': {
        const r = R.doDate(id, extra); if (!r.ok) return report('invalid-action', `date with ${id} at ${extra} refused: ${r.why}`), false;
        const c2 = { char: id, venue: extra, result: r.result, vars: { venue: extra } };
        try { playSceneHeadless(DL.pickScene(id, 'date', c2), c2, rng); R.witness(id, r.present); } finally { R.finishDate(); }
        break;
      }
    }
    afterAction(rng); // dates and scenes can move the clock: story scenes due now play before anything else
    return true;
  }) || false;
}

// ---------- the bot's habits ----------
const rentAmt = () => D.config.rent.amount;
const daysToRent = () => ((D.config.rent.dueWeekday - L.weekdayIdx() + 7) % 7) || 7;
function routeVars(id) { return new Set((D.chars[id].meters || []).map(m => m.var)); }
function activityHelps(a, id) {
  const txt = JSON.stringify(a.fx || {}) + JSON.stringify(a.showIf || {});
  return txt.includes(`"${id}.`) || txt.includes(`"${id}"`);
}
function pickJob(style) {
  const order = style === 'career' ? ['tech', 'office', 'bookseller', 'barista', 'bartender', 'ranger', 'fishing'] : ['bookseller', 'barista', 'office', 'tech', 'bartender', 'ranger', 'fishing'];
  return order.map(j => D.jobs.find(x => x.id === j || x.id.startsWith(j))).filter(Boolean).find(j => L.canApply(j.id).ok);
}
function lovedGift(id) {
  const g = D.chars[id].gifts || {};
  return D.items.filter(it => ['gift', 'consumable', 'ingredient'].includes(it.type) && (g.itemLoves?.includes(it.id) || (it.tags || []).some(t => g.loves?.includes(t))))
    .map(it => ({ it, loc: D.locations.find(l => Array.isArray(l.shop) && l.shop.includes(it.id)) })).filter(x => x.loc).sort((a, b) => a.it.price - b.it.price)[0];
}
function bestVenue(id) {
  const vs = R.dateVenues().filter(v => G.s.money >= v.date.cost + 40 || v.date.cost === 0);
  const score = v => ({ love: 3, like: 1.5, neutral: 0, dislike: -3 }[R.venuePref(id, v.id)]);
  return vs.sort((a, b) => score(b) - score(a))[0];
}
function statActivity(id) {
  const want = D.chars[id].approach?.stat ? Object.keys(D.chars[id].approach.stat) : (D.chars[id].statAppeal || ['charm']);
  for (const st of want) {
    const a = D.activities.find(a => a.fx?.stat?.[st] && L.activityAvailability(a).ok && D.locations.some(l => l.activities?.includes(a.id) && L.isOpen(l)));
    if (a) return a;
  }
  return null;
}

export function playRun({ target, partner = null, seed = 1, days = 90, style = 'romance', onDay = null, neglectFrom = 10, neglectRate = 0.85, neglectAfterFlag = null, aim = null }) {
  const partners = (Array.isArray(partner) ? partner : partner ? [partner] : []).filter(p => p && p !== target);
  return seeded(seed, () => quiet(() => {
    where.seed = seed; AIM = aim;
    const rng = Math.random;
    G.s = ST.newState('Bot');
    const log = { target, seed, style, ending: null, endingDay: null, minMoney: G.s.money, debtDays: 0, dating: false, datingDay: null, promotions: 0, shifts: 0, met: 0 };
    afterAction(rng);
    let guard = 0;
    while (G.s.day <= days && !G.s.pendingEnding && guard++ < days * 30) {
      const s = G.s;
      if (onDay && s.slot === 0) onDay();
      const before = [s.day, s.slot];
      // jobs: walk in and apply where they're hiring
      if (!Object.keys(s.jobs).length) {
        const j = pickJob(style);
        if (j && travel(j.location, rng) && can(A.canApplyHere(j.id))) {
          const r = act(`apply ${j.id}`, A.canApplyHere(j.id), () => L.applyJob(j.id));
          if (r?.ok) playSceneHeadless(DL.pickScene('_generic', 'hired', { vars: r.vars }), { vars: r.vars }, rng);
        }
        if (G.s.pendingEnding) break;
      }
      const needMoney = s.money < rentAmt() * (style === 'career' ? 3 : 1.3) || (daysToRent() <= 2 && s.money < rentAmt() + 60);
      const shift = Object.keys(s.jobs).find(j => L.shiftAvailability(j).ok);
      // with partners, days rotate through everyone (target first)
      const cast = [target, ...partners], who = cast[s.day % cast.length];
      let acted = false;
      if (shift && (needMoney || style === 'career')) {
        if (travel(D.job[shift].location, rng) && can(A.canWork(shift))) { // the trip may have triggered a scene that moved the clock
          const r = act(`work ${shift}`, A.canWork(shift), () => L.workShift(shift));
          if (r?.ok) { log.shifts++; acted = true; if (r.promotion) log.promotions++; }
        }
      } else if (style === 'neglect' && (neglectAfterFlag ? s.flags[neglectAfterFlag] : s.day > neglectFrom) && rng() < neglectRate) {
        idleAtHome(rng); acted = true;
      } else {
        const where = L.charLocation(who);
        if (where && L.isOpen(D.loc[where]) && (style !== 'casual' || rng() < 0.5) && travel(where, rng)) {
          // say hi to anyone new here too (only people the screen actually shows)
          for (const o of A.peopleHere()) if (o !== who && !G.s.chars[o].met && rng() < 0.5 && !G.s.pendingEnding && can(A.canApproach(o))) approach(o, rng);
          // arriving can trigger scenes that move the clock: only approach if they're still here
          if (!G.s.pendingEnding && can(A.canApproach(who))) {
            const a = approach(who, rng);
            afterAction(rng);
            if (['menu', 'event', 'queued', 'intro'].includes(a) && !G.s.pendingEnding) {
              const romantic = style !== 'friend';
              if (opt(who, 'talk')) interact(who, 'talk', rng);
              if (romantic && opt(who, 'flirt')) interact(who, 'flirt', rng);
              const loved = R.giftables().find(i => R.giftReaction(who, i) === 'love');
              if (loved && opt(who, 'gift')) interact(who, 'gift', rng, loved);
              if (romantic && G.s.chars[who].status !== 'dating' && opt(who, 'askout')) interact(who, 'askout', rng);
              if (G.s.chars[target].status === 'dating' && !log.dating) { log.dating = true; log.datingDay = G.s.day; }
              const v = bestVenue(who);
              if (romantic && v && opt(who, 'date') && rng() < 0.6) acted = interact(who, 'date', rng, v.id);
              if (partners.length && opt(who, 'poly') && rng() < 0.3) interact(who, 'poly', rng);
              if (opt(who, 'disclose') && rng() < 0.5) interact(who, 'disclose', rng);
            }
          }
        }
      }
      if (!acted && G.s.day === before[0] && G.s.slot === before[1] && !G.s.pendingEnding) {
        // route activity, then a gift run, then a stat activity, then rest
        const offers = id => D.locations.find(l => l.activities?.includes(id) && L.isOpen(l));
        const ra = D.activities.find(a => activityHelps(a, target) && (!a.showIf || L.check(a.showIf, {})) && L.activityAvailability(a).ok && offers(a.id));
        const gift = lovedGift(target);
        if (ra) { if (travel(offers(ra.id).id, rng) && can(A.canDoActivity(ra.id))) doActivity(ra.id); }
        else if (gift && s.money > rentAmt() + gift.it.price + 50 && !R.giftables().some(i => R.giftReaction(target, i) === 'love') && L.isOpen(gift.loc)) {
          if (travel(gift.loc.id, rng) && can(A.canBuy(gift.it.id))) act(`buy ${gift.it.id}`, A.canBuy(gift.it.id), () => L.buy(gift.it.id));
        }
        else if (s.slot < 3) {
          const a = statActivity(target);
          if (a && s.energy > 35) { if (travel(offers(a.id).id, rng) && can(A.canDoActivity(a.id))) doActivity(a.id); }
          else idleAtHome(rng);
        }
        else idleAtHome(rng);
        // nothing at all happened this turn (e.g. a trip whose scene ended the slot is fine; a no-op is not)
        if (G.s.day === before[0] && G.s.slot === before[1] && !G.s.pendingEnding) idleAtHome(rng);
      }
      afterAction(rng);
      if (process.env.TRACE) console.error(`D${G.s.day}.${G.s.slot} @${G.s.location} aff=${G.s.chars[target].aff} ${G.s.chars[target].status} $${G.s.money} e${G.s.energy} seen=${Object.keys(G.s.seen).filter(k=>k.startsWith(target)).slice(-3).join(',')}`);
      log.minMoney = Math.min(log.minMoney, G.s.money);
      if (G.s.money < 0 && G.s.slot === 0) log.debtDays++;
    }
    if (guard > days * 30) report('loop-limit', `run hit its loop guard on day ${G.s.day}`);
    log.met = D.romanceIds.filter(id => G.s.chars[id].met).length;
    // what actually formed (not just who the bot tried for)
    log.partners = D.romanceIds.filter(id => G.s.chars[id].status === 'dating');
    log.openWith = log.partners.filter(id => G.s.chars[id].polyOK);
    log.exclusive = G.s.exclusive;
    if (G.s.pendingEnding) { log.ending = G.s.pendingEnding.id; log.kind = G.s.pendingEnding.kind; log.endingDay = G.s.day; }
    log.finalMoney = G.s.money; log.day = G.s.day; log.aff = Math.round(G.s.chars[target].aff);
    log.vars = Object.fromEntries(Object.entries(G.s.vars).filter(([k]) => k.startsWith(target + '.')));
    return log;
  }));
}

if (process.argv[1]?.endsWith('autoplay.mjs')) {
  const chars = arg('char') ? [arg('char')] : D.romanceIds;
  const runs = +arg('runs', 12), days = +arg('days', 90), style = arg('style', 'romance');
  const all = [];
  for (const target of chars) {
    const res = []; for (let i = 1; i <= runs; i++) res.push(playRun({ target, seed: i * 7919, days, style }));
    all.push(...res);
    const ends = {}; res.forEach(r => (ends[r.ending || '(none by day ' + days + ')'] = (ends[r.ending || '(none by day ' + days + ')'] || 0) + 1));
    const dated = res.filter(r => r.dating);
    console.log(`\n${target}: dating in ${dated.length}/${runs} (median day ${dated.map(r => r.datingDay).sort((a, b) => a - b)[Math.floor(dated.length / 2)] ?? '-'}), min money ${Math.min(...res.map(r => r.minMoney))}, debt mornings avg ${(res.reduce((t, r) => t + r.debtDays, 0) / runs).toFixed(1)}, promotions avg ${(res.reduce((t, r) => t + r.promotions, 0) / runs).toFixed(1)}`);
    for (const [k, n] of Object.entries(ends).sort((a, b) => b[1] - a[1])) console.log(`   ${String(n).padStart(3)} × ${k}`);
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(all));
}

/** For tests: the bot's action layer (each call is checked with js/engine/actions.js and reports failures). */
export const _actions = { approach, interact, doActivity, travel };
