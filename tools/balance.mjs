// Balance measurement for the current pacing and economy (Round 2, section 07). Not a substitute for human play:
// the bot works when money runs low and plays every day. The 'sloppy' style approximates a casual human: it skips
// about a third of its days from the start, picks choices at random and still dates/gifts when it can.
//   node tools/balance.mjs [runsPerRoute=4] [days=120]
import { D, G } from '../tests/harness.mjs';
import { playRun } from './autoplay.mjs';

const runs = +(process.argv[2] || 4), days = +(process.argv[3] || 120);
const STYLES = {
  romance: {},
  casual: { style: 'casual' },
  career: { style: 'career' },
  'two partners': { partner: true },
  sloppy: { style: 'neglect', neglectFrom: 0, neglectRate: 0.33 },
};
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const rows = [];
for (const [name, opts] of Object.entries(STYLES)) {
  const r = { name, n: 0, good: 0, neutral: 0, bad: 0, none: 0, endDay: [], shiftsPerWeek: [], withTarget: [], debtMornings: 0, lateWeeks: 0, perRoute: {} };
  for (const target of D.romanceIds) for (let i = 1; i <= runs; i++) {
    const others = D.romanceIds.filter(x => x !== target);
    let seenDays = 0, lastDay = 0;
    const res = playRun({ target, seed: 7000 + i * 131 + target.length, days, ...opts, partner: opts.partner ? others[i % others.length] : null,
      onDay: () => { if (G.s.day !== lastDay) { lastDay = G.s.day; if (G.s.chars[target].lastSeen >= G.s.day - 1) seenDays++; } } });
    r.n++;
    const kind = res.ending ? res.kind || D.endings.find(e => e.id === res.ending)?.kind : 'none';
    r[kind]++; (r.perRoute[target] ??= { good: 0, neutral: 0, bad: 0, none: 0 })[kind]++;
    if (res.ending) r.endDay.push(res.endingDay);
    const span = Math.max(1, G.s.day - 1);
    r.shiftsPerWeek.push(res.shifts / span * 7);
    r.withTarget.push(seenDays / span);
    r.debtMornings += res.debtDays;
    r.lateWeeks += G.s.flags.rent_late_once ? 1 : 0;
  }
  rows.push(r);
}
console.log(`Balance: ${runs} runs × ${D.romanceIds.length} routes per style, up to ${days} days. config: affection.gainScale ${D.config.affection.gainScale}, meterGainScale ${D.config.pacing.meterGainScale}, start $${D.config.startMoney}, rent $${D.config.rent.amount}/week\n`);
console.log('style          | good | neutral | bad | none | ending day (median) | shifts/week | days with target | runs with debt | runs late on rent');
for (const r of rows) console.log(`${r.name.padEnd(14)} | ${String(r.good).padStart(4)} | ${String(r.neutral).padStart(7)} | ${String(r.bad).padStart(3)} | ${String(r.none).padStart(4)} | ${String(med(r.endDay) ?? '-').padStart(19)} | ${med(r.shiftsPerWeek).toFixed(1).padStart(11)} | ${(100 * med(r.withTarget)).toFixed(0).padStart(15)}% | ${String(r.debtMornings ? r.debtMornings + ' mornings' : 0).padStart(14)} | ${String(r.lateWeeks).padStart(4)}/${r.n}`);
console.log('\nper route, good/neutral/bad/none:');
console.log(`  ${'route'.padEnd(9)} ${rows.map(r => r.name.padEnd(13)).join(' ')}`);
for (const id of D.romanceIds) console.log(`  ${id.padEnd(9)} ${rows.map(r => { const v = r.perRoute[id]; return `${v.good}/${v.neutral}/${v.bad}/${v.none}`.padEnd(13); }).join(' ')}`);
