// Autoplay: a simple player bot that plays the real engine, the way the game screen does (js/ui/game.js), to see
// which endings an ordinary player reaches and how the economy feels. It is not clever on purpose: it keeps a job,
// pays rent, hangs out with one person it's interested in, does that person's activities, picks dialogue choices
// at random, and goes to bed at night.
//
//   node tools/autoplay.mjs                     8 characters × 12 seeds, 90 days, summary table
//   node tools/autoplay.mjs --char rox --runs 30 --days 120 --style romance|career|casual|friend|neglect
//   friend: never flirts, asks out or dates.  neglect: plays normally for ten days (neglectFrom), then mostly stays away.
import { D, G, L, R, DL, ST, seeded, quiet, report, where } from '../tests/harness.mjs';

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
function approach(id, rng) {
  const s = G.s, ch = D.chars[id], c = s.chars[id];
  if (!c.met && ch.approach && !L.check({ stat: ch.approach.stat })) return 'blocked';
  if (!c.met) { R.markInteract(id); playSceneHeadless(DL.pickScene(id, 'intro', { char: id }), { char: id }, rng); return 'intro'; }
  const q = DL.takeQueued(id);
  if (q) { const ctx = { char: id, vars: q.vars || {} }; const sc = DL.resolveScene(q.scene, id, ctx); if (sc) { playSceneHeadless(sc, ctx, rng); return 'queued'; } }
  const ev = DL.pickEvent(id);
  if (ev) { R.markInteract(id); playSceneHeadless(ev, { char: id }, rng); return 'event'; }
  return 'menu';
}
const opt = (id, o) => R.interactions(id).find(x => x.id === o && x.ok);
function interact(id, o, rng, extra) {
  const ctx = { char: id };
  switch (o) {
    case 'talk': if (!R.doTalk(id)) return false; playSceneHeadless(DL.pickScene(id, 'talk', ctx), ctx, rng); R.witness(id); break;
    case 'flirt': { const r = R.doFlirt(id); playSceneHeadless(DL.pickScene(id, 'flirt_' + r, ctx), ctx, rng); R.witness(id); break; }
    case 'gift': { const r = R.doGift(id, extra); const c2 = { char: id, vars: { item: extra } }; playSceneHeadless(DL.pickScene(id, 'gift_' + r, c2), c2, rng); break; }
    case 'askout': { const r = R.doAskOut(id); playSceneHeadless(DL.pickScene(id, 'askout_' + r, ctx), ctx, rng); break; }
    case 'poly': R.markInteract(id); playSceneHeadless(DL.pickScene(id, 'poly_talk', ctx), ctx, rng); break;
    case 'date': {
      const r = R.doDate(id, extra); if (!r.ok) return false;
      const c2 = { char: id, venue: extra, result: r.result, vars: { venue: extra } };
      try { playSceneHeadless(DL.pickScene(id, 'date', c2), c2, rng); R.witness(id, r.present); } finally { R.finishDate(); }
      break;
    }
  }
  return true;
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
      const s = G.s, slot = s.slot;
      // jobs
      if (!Object.keys(s.jobs).length) { const j = pickJob(style); if (j) { s.location = j.location; const r = L.applyJob(j.id); if (r.ok) playSceneHeadless(DL.pickScene('_generic', 'hired', { vars: r.vars }), { vars: r.vars }, rng); } }
      const needMoney = s.money < rentAmt() * (style === 'career' ? 3 : 1.3) || (daysToRent() <= 2 && s.money < rentAmt() + 60);
      const shift = Object.keys(s.jobs).find(j => L.shiftAvailability(j).ok);
      const before = [s.day, s.slot];
      // with partners, days rotate through everyone (target first)
      const cast = [target, ...partners], who = cast[G.s.day % cast.length];
      if (onDay && G.s.slot === 0) onDay();
      const where = L.charLocation(who);
      let acted = false;
      if (shift && (needMoney || style === 'career')) {
        s.location = D.job[shift].location; afterAction(rng);
        if (!G.s.pendingEnding) { const r = L.workShift(shift); if (r.ok) { log.shifts++; acted = true; if (r.promotion) log.promotions++; } }
      } else if (style === 'neglect' && (neglectAfterFlag ? G.s.flags[neglectAfterFlag] : s.day > neglectFrom) && rng() < neglectRate) {
        if (slot < 3) { s.location = 'home'; L.advance(1); } else { s.location = 'home'; playSceneHeadless(DL.pickScene('_story', 'bedtime', {}), {}, rng); L.doActivity('sleep'); }
        acted = true;
      } else if (where && L.isOpen(D.loc[where]) && style !== 'casual' || (where && style === 'casual' && rng() < 0.5)) {
        s.location = where; afterAction(rng);
        if (!G.s.pendingEnding) {
          // say hi to anyone new here too
          for (const o of L.charsAt(where)) if (o !== who && !s.chars[o].met && rng() < 0.5) approach(o, rng);
          const target_ = target; { const target = who;
          const a = approach(target, rng);
          if (a === 'menu' || a === 'event' || a === 'queued' || a === 'intro') {
            if (opt(target, 'talk')) interact(target, 'talk', rng);
            const romantic = style !== 'friend';
            if (romantic && opt(target, 'flirt')) interact(target, 'flirt', rng);
            const loved = R.giftables().find(i => R.giftReaction(target, i) === 'love');
            if (loved && opt(target, 'gift')) interact(target, 'gift', rng, loved);
            if (romantic && opt(target, 'askout') && s.chars[target].status !== 'dating') interact(target, 'askout', rng);
            if (s.chars[target].status === 'dating' && !log.dating) { log.dating = true; log.datingDay = s.day; }
            const v = bestVenue(target);
            if (romantic && v && opt(target, 'date') && rng() < 0.6) acted = interact(target, 'date', rng, v.id);
            if (partners.length && opt(target, 'poly') && rng() < 0.3) interact(target, 'poly', rng);
            const dis = R.interactions(target).find(x => x.id === 'disclose');
            if (dis && rng() < 0.5) R.disclose(target);
          }
          }
        }
      }
      if (!acted && G.s.day === before[0] && G.s.slot === before[1] && !G.s.pendingEnding) {
        // route activity, then a gift run, then a stat activity, then rest
        const ra = D.activities.find(a => activityHelps(a, target) && (!a.showIf || L.check(a.showIf, {})) && L.activityAvailability(a).ok && D.locations.some(l => l.activities?.includes(a.id) && L.isOpen(l)));
        const gift = lovedGift(target);
        if (ra) { s.location = D.locations.find(l => l.activities?.includes(ra.id) && L.isOpen(l)).id; afterAction(rng); if (!G.s.pendingEnding) L.doActivity(ra.id); }
        else if (gift && s.money > rentAmt() + gift.it.price + 50 && !R.giftables().some(i => R.giftReaction(target, i) === 'love') && L.isOpen(gift.loc)) { s.location = gift.loc.id; L.buy(gift.it.id); }
        else if (slot < 3) { const a = statActivity(target); if (a && s.energy > 35) { s.location = D.locations.find(l => l.activities?.includes(a.id) && L.isOpen(l)).id; L.doActivity(a.id); } else if (s.energy < 30 && slot < 3) { s.location = 'home'; L.doActivity('nap'); } else L.advance(1); }
        else { s.location = 'home'; playSceneHeadless(DL.pickScene('_story', 'bedtime', {}), {}, rng); L.doActivity('sleep'); }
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
