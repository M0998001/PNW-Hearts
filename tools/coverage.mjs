// Which endings does ordinary (random-choice) play reach? node tools/coverage.mjs [runsPerTarget]
import { D } from '../tests/harness.mjs';
import { playRun } from './autoplay.mjs';
const n = +(process.argv[2] || 20), hits = {}, stuck = [];
const others = id => D.romanceIds.filter(x => x !== id && x !== 'ivy');
for (const target of D.romanceIds) for (let i = 1; i <= n; i++) {
  const variants = [{}, { style: 'casual' }, { style: 'friend' }, { style: 'neglect', neglectFrom: 3 + (i % 6) }, { partner: others(target)[i % others(target).length] }];
  for (const v of variants) { const r = playRun({ target, seed: i * 31337 + target.length * 7 + Object.keys(v).length, days: 150, ...v }); if (r.ending) { hits[r.ending] ??= 0; hits[r.ending]++; } else stuck.push(`${target} ${JSON.stringify(v)} seed ${i}`); }
}
const missing = D.endings.filter(e => !hits[e.id]);
console.log(`${D.endings.length - missing.length}/${D.endings.length} endings reached by the bot in ${D.romanceIds.length * n * 5} runs`);
console.log(`${stuck.length} runs had no ending by day 150${stuck.length ? ': ' + stuck.slice(0, 8).join('; ') : ''}`);
for (const e of D.endings) console.log(`${String(hits[e.id] || 0).padStart(4)}  ${e.char.padEnd(9)} ${e.kind.padEnd(8)} ${e.id}`);
