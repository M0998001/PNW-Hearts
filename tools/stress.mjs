// Cross-route stress run: the bot pursues two people at once (both orders), plus everyone it meets, across many
// seeds, and reports engine warnings, invariant violations and crashes.  node tools/stress.mjs [runs]
import { D, G, R, ST } from '../tests/harness.mjs';
import { playRun } from './autoplay.mjs';

const warns = new Map(); const origWarn = console.warn;
const capture = (...a) => { const k = String(a[0]).replace(/\d+/g, '#').slice(0, 120); warns.set(k, (warns.get(k) || 0) + 1); };
const invariants = [];
function checkState(tag) {
  const s = G.s;
  for (const id of D.romanceIds) {
    const c = s.chars[id];
    if (c.polyOK && c.status !== 'dating') invariants.push(`${tag}: ${id} polyOK while ${c.status}`);
    if (c.knows.some(x => x === id || !D.chars[x])) invariants.push(`${tag}: ${id} knows invalid ids`);
    if (c.aff < 0 || c.aff > 100 || !Number.isFinite(c.aff)) invariants.push(`${tag}: ${id} aff ${c.aff}`);
  }
  if (s.exclusive && (s.chars[s.exclusive].status !== 'dating' || s.chars[s.exclusive].polyOK)) invariants.push(`${tag}: exclusive with ${s.exclusive} invalid`);
  for (const [k, v] of Object.entries(s.vars)) if (!Number.isFinite(v)) invariants.push(`${tag}: var ${k}=${v}`);
  try { ST.migrate(JSON.parse(JSON.stringify(s))); } catch (e) { invariants.push(`${tag}: state does not survive a save/load: ${e.message}`); }
}
const runs = +(process.argv[2] || 6), crashes = [], endings = {};
const pairs = [['bree', 'jules'], ['jules', 'bree'], ['jules', 'vivienne'], ['vivienne', 'jules'], ['hannah', 'wren'], ['wren', 'hannah'], ['rox', 'hannah'], ['hannah', 'rox'], ['ivy', 'bree'], ['ivy', 'hannah'], ['remy', 'wren'], ['vivienne', 'rox']];
for (const [a, b] of pairs) for (let i = 1; i <= runs; i++) {
  for (const target of [a, b]) {
    console.warn = capture;
    try {
      const r = playRun({ target, partner: target === a ? b : a, seed: i * 104729 + target.length, days: 120, style: 'romance', onDay: () => checkState(`${a}+${b}#${i}`) });
      endings[r.ending || 'none'] = (endings[r.ending || 'none'] || 0) + 1;
    } catch (e) { crashes.push(`${a}+${b} seed ${i}: ${e.stack.split('\n').slice(0, 3).join(' | ')}`); }
    finally { console.warn = origWarn; }
  }
}
console.log(`runs: ${pairs.length * runs * 2}, crashes: ${crashes.length}, invariant violations: ${invariants.length}`);
crashes.slice(0, 10).forEach(c => console.log('CRASH', c));
[...new Set(invariants)].slice(0, 20).forEach(v => console.log('INVARIANT', v));
console.log('\nengine warnings:'); for (const [k, n] of [...warns].sort((x, y) => y[1] - x[1]).slice(0, 25)) console.log(`  ${n} × ${k}`);
console.log('\nendings:', JSON.stringify(endings));
