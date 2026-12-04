// Natural-play proof for endings: for each ending, search deterministic bot configurations that start from a fresh
// game (no injected flags, meters or affection) until one reaches it through the real scene selector, choices,
// time, money, schedules and prerequisites. Each hit is a reproducible recipe (target, partners, style, options,
// seed); the run is fully determined by it. tests/traces.test.mjs replays every recipe.
//
//   node tools/traces.mjs [--only id,id] [--budget 400] [--write]      (--write updates tests/fixtures/ending_traces.json)
import fs from 'node:fs';
import { D, G, captureIssues } from '../tests/harness.mjs';
import { playRun } from './autoplay.mjs';

const FIX = 'tests/fixtures/ending_traces.json';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };

/** Candidate play styles for a character, most ordinary first. */
export function strategies(char) {
  const others = D.romanceIds.filter(x => x !== char);
  const flagsFor = { jules: ['jules.game_on'], hannah: ['hannah.diane_moved', 'hannah.letter'], wren: ['wren.light_seen'], remy: ['remy.went'], rox: ['rox.ultimatum'], vivienne: ['vivienne.fighting'], ivy: [], bree: ['bree.eviction'] };
  const out = [{ style: 'romance' }, { style: 'casual' }, { style: 'friend' }];
  for (const p of others) out.push({ style: 'romance', partner: [p] });
  for (let i = 0; i < others.length; i++) out.push({ style: 'romance', partner: [others[i], others[(i + 3) % others.length]] });
  for (const f of [3, 5, 8]) out.push({ style: 'neglect', neglectFrom: f, neglectRate: 0.95 });
  for (const f of flagsFor[char] || []) out.push({ style: 'neglect', neglectAfterFlag: f, neglectRate: 0.95 }, { style: 'neglect', neglectAfterFlag: f, neglectRate: 0.6 });
  out.push({ style: 'neglect', neglectFrom: 6, neglectRate: 0.5 }, { style: 'friend', partner: [others[0]] });
  // a player working toward something: picks the lines that grow the route's main meter (and, as a friend, the
  // friendship option)
  const good = (D.config.pacing?.slowMeters || []).filter(v => v.startsWith(char + '.'));
  out.push({ style: 'romance', aim: good }, { style: 'friend', aim: [...good, `${char}.friend_path`] }, { style: 'casual', aim: good });
  return out;
}

/** Search for one ending. Returns a recipe or null. */
export function findTrace(ending, { budget = 400, days = 200 } = {}) {
  const char = D.endings.find(e => e.id === ending).char, strats = strategies(char);
  for (let n = 0; n < budget; n++) {
    const st = strats[n % strats.length], seed = 1 + Math.floor(n / strats.length) * 7919 + n;
    const { result: r, issues } = captureIssues(() => playRun({ target: char, seed, days, ...st }));
    if (r.ending === ending && !issues.length) { // only a clean run counts: no invalid actions, warnings or guards
      const seen = Object.keys(G.s.seen).filter(k => k.startsWith(char + '_'));
      return { ending, char, seed, days, ...st, day: r.endingDay, dating: r.partners, flags: Object.keys(G.s.flags).filter(f => f.startsWith(char + '.')).sort(), scenes: seen.length, tries: n + 1 };
    }
  }
  return null;
}

/** Replay a recipe: the same run must reach the same ending on the same day, with no invalid action or warning.
 *  Returns the run's log plus `issues` (anything captureIssues recorded). */
export function replay(t) {
  const { ending, char, day, dating, flags, scenes, tries, seed, days, ...st } = t;
  const { result, issues } = captureIssues(() => playRun({ target: char, seed, days, ...st }));
  return { ...result, issues };
}

if (process.argv[1]?.endsWith('traces.mjs')) {
  const only = arg('only', '') ? arg('only').split(',') : null, budget = +arg('budget', 400);
  const prev = fs.existsSync(FIX) ? JSON.parse(fs.readFileSync(FIX, 'utf8')) : { traces: {} };
  const res = { ...prev.traces }, missing = [];
  for (const e of D.endings) {
    if (only && !only.includes(e.id)) continue;
    if (!only && res[e.id]) {
      const r = replay(res[e.id]);
      if (r.ending === e.id && !r.issues.length) { // still reaches it: refresh what the replay shows now (data changes can move the day)
        res[e.id] = { ...res[e.id], day: r.endingDay, dating: r.partners, flags: Object.keys(G.s.flags).filter(f => f.startsWith(e.char + '.')).sort(), scenes: Object.keys(G.s.seen).filter(k => k.startsWith(e.char + '_')).length };
        console.log(`✓ ${e.id} (kept, day ${r.endingDay})`); continue;
      }
    }
    const t = findTrace(e.id, { budget });
    if (t) { res[e.id] = t; console.log(`✓ ${e.id}: ${t.char} seed ${t.seed} ${JSON.stringify(Object.fromEntries(Object.entries(t).filter(([k]) => ['style', 'partner', 'neglectFrom', 'neglectRate', 'neglectAfterFlag', 'aim'].includes(k))))} day ${t.day} (${t.tries} tries)`); }
    else { missing.push(e.id); console.log(`✗ ${e.id}: not reached in ${budget} runs`); }
  }
  const have = D.endings.filter(e => res[e.id]).length;
  console.log(`\n${have}/${D.endings.length} endings have a natural-play trace.${missing.length ? ' Missing: ' + missing.join(', ') : ''}`);
  if (process.argv.includes('--write')) { fs.mkdirSync('tests/fixtures', { recursive: true }); fs.writeFileSync(FIX, JSON.stringify({ about: 'Deterministic fresh-game recipes, one per ending: node tools/traces.mjs --write. Replayed by tests/traces.test.mjs.', traces: res }, null, 1) + '\n'); }
  process.exit(missing.length ? 1 : 0);
}
