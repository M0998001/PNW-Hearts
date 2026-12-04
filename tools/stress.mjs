// Cross-route stress runs (release gate). Pursues every unordered pair of love interests in both orders (28 pairs,
// 56 scenarios) plus representative three-person groups, across deterministic seeds, and checks every simulated
// morning:
//   - consent/disclosure invariants (polyOK only while dating, valid `knows`, valid exclusivity)
//   - no impossible meetings (someone away has no location)
//   - meters and affection are finite and in range
//   - the exact game state survives save -> load (tests/roundtrip.mjs; reports the changed field)
//   - a group ending only fires with informed consent all round (polyHealthy)
// plus every engine warning/error, choice with no open option, and loop-guard hit (tests/harness.mjs captureIssues).
//
//   node tools/stress.mjs [--seeds 2] [--days 120] [--quick] [--json out.json] [--inject-warning]
// Exit code 1 on any crash, invariant failure, unexpected warning/error or exhausted guard.
import fs from 'node:fs';
import { D, G, L, R, captureIssues } from '../tests/harness.mjs';
import { roundTrip } from '../tests/roundtrip.mjs';
import { playRun } from './autoplay.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const flag = k => process.argv.includes('--' + k);

/** Intentional, documented warnings (none at present). Each entry: a regex and why it's expected. */
export const ALLOWED = [];

export const groupEndings = new Set(Object.values(D.scenes)
  .filter(sc => JSON.stringify(sc.when || {}).includes('"polyHealthy":true'))
  .flatMap(sc => (JSON.stringify(sc).match(/"ending":\{"id":"([a-z_]+)"/g) || []).map(m => m.split('"')[5])));

export function allPairs(ids = D.romanceIds) {
  const out = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) out.push([ids[i], ids[j]]);
  return out;
}
export const TRIADS = [
  ['ivy', 'bree', 'hannah'],   // Ivy's sabotage while you see others, and her mending path
  ['bree', 'jules', 'wren'],   // the Bree/Jules crossover plus an outsider
  ['hannah', 'rox', 'remy'],   // Hannah/Rox, with Remy away in LA on weekdays
  ['remy', 'hannah', 'wren'],  // two long-distance partners (Remy weekends, Hannah Mon-Wed)
  ['vivienne', 'jules', 'rox'],
  ['ivy', 'remy', 'jules'],
];

function invariants(tag, out) {
  const s = G.s, push = m => out.push(`${tag} day ${s.day}: ${m}`);
  for (const id of D.romanceIds) {
    const c = s.chars[id];
    if (c.polyOK && c.status !== 'dating') push(`${id} open (polyOK) while ${c.status}`);
    if (c.knows.some(x => x === id || !D.chars[x])) push(`${id} knows invalid ids ${JSON.stringify(c.knows)}`);
    if (!Number.isFinite(c.aff) || c.aff < 0 || c.aff > 100) push(`${id} affection ${c.aff}`);
    if (L.isAway(id) && L.charLocation(id)) push(`${id} is away but placed at ${L.charLocation(id)}`);
  }
  if (s.exclusive && (s.chars[s.exclusive].status !== 'dating' || s.chars[s.exclusive].polyOK)) push(`exclusive with ${s.exclusive} but ${s.chars[s.exclusive].status}/${s.chars[s.exclusive].polyOK ? 'open' : 'closed'}`);
  for (const [k, v] of Object.entries(s.vars)) if (!Number.isFinite(v)) push(`var ${k}=${v}`);
  const d = roundTrip(s);
  if (d.length) push(`save/load changed: ${d.slice(0, 4).join('; ')}`);
}

/** Run one scenario; returns a result row. `inject` emits a warning mid-run (regression test for the sink). */
export function runScenario({ cast, seed, days = 120, inject = false }) {
  const [target, ...partners] = cast, tag = `${cast.join('+')}#${seed}`;
  const inv = [];
  let row;
  const { issues } = captureIssues(() => {
    try {
      const r = playRun({ target, partner: partners, seed, days, style: 'romance', onDay: () => {
        if (inject && G.s.day === 3) console.warn('INJECTED test warning');
        invariants(tag, inv);
      } });
      if (r.ending && groupEndings.has(r.ending) && !R.polyHealthy({ allowAway: true })) inv.push(`${tag}: group ending ${r.ending} without informed consent all round`);
      row = { cast, seed, ending: r.ending, endingDay: r.endingDay, kind: r.kind, attempted: cast, dating: r.partners, open: r.openWith, exclusive: r.exclusive };
    } catch (e) {
      row = { cast, seed, crash: e.stack.split('\n').slice(0, 3).join(' | ') };
    }
  });
  const unexpected = issues.filter(i => !ALLOWED.some(a => a.re.test(i.msg)));
  return { ...row, tag, invariants: inv, issues: unexpected };
}

export function stress({ seeds = 2, days = 120, quick = false, inject = false } = {}) {
  const scen = [];
  const pairs = quick ? allPairs().slice(0, 3) : allPairs();
  for (const [a, b] of pairs) for (const cast of [[a, b], [b, a]]) for (let k = 1; k <= seeds; k++) scen.push({ cast, seed: 1000 * k + cast[0].length * 31 + cast[1].length });
  for (const t of quick ? TRIADS.slice(0, 1) : TRIADS) for (let k = 1; k <= seeds; k++) scen.push({ cast: t, seed: 5000 * k + t.join('').length });
  return scen.map((s, i) => runScenario({ ...s, days, inject: inject && i === 0 }));
}

if (process.argv[1]?.endsWith('stress.mjs')) {
  const rows = stress({ seeds: +arg('seeds', 2), days: +arg('days', 120), quick: flag('quick'), inject: flag('inject-warning') });
  const crashes = rows.filter(r => r.crash), inv = rows.flatMap(r => r.invariants), iss = rows.flatMap(r => r.issues.map(i => ({ ...i, tag: r.tag })));
  console.log(`scenarios: ${rows.length} (${new Set(rows.filter(r => r.cast.length === 2).map(r => [...r.cast].sort().join('+'))).size} unordered pairs × both orders, ${rows.filter(r => r.cast.length === 3).length} three-person runs)`);
  console.log(`crashes: ${crashes.length}, invariant failures: ${inv.length}, unexpected warnings/errors/guards: ${iss.length}\n`);
  crashes.forEach(c => console.log('CRASH', c.tag, c.crash));
  inv.slice(0, 30).forEach(v => console.log('INVARIANT', v));
  iss.slice(0, 30).forEach(i => console.log(`ISSUE [${i.kind}] ${i.tag} day ${i.day} scene ${i.scene ?? '-'}: ${i.msg}`));
  console.log('\nscenario | seed | attempted | dating at end | open with | exclusive | ending (day)');
  for (const r of rows) if (!r.crash) console.log(`${r.cast.join('+').padEnd(24)} ${String(r.seed).padStart(5)} | ${r.cast.join(',').padEnd(22)} | ${(r.dating.join(',') || '-').padEnd(22)} | ${(r.open.join(',') || '-').padEnd(18)} | ${(r.exclusive || '-').padEnd(8)} | ${r.ending ? `${r.ending} (${r.endingDay})${groupEndings.has(r.ending) ? ' [group]' : ''}` : 'none'}`);
  const pairsFormed = rows.filter(r => r.cast.length === 2 && r.cast.every(c => r.dating?.includes(c))).length;
  console.log(`\nboth people of a pair dating at the end: ${pairsFormed}/${rows.filter(r => r.cast.length === 2).length}; group endings: ${rows.filter(r => groupEndings.has(r.ending)).length}`);
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(rows, null, 1));
  process.exit(crashes.length || inv.length || iss.length ? 1 : 0);
}
