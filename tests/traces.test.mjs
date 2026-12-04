// Natural-play evidence: every ending has a recorded fresh-game recipe (tools/traces.mjs --write) and replaying it
// reaches that ending on the same day. Nothing is injected: the bot plays from newState() through the real scene
// selector, choices, time, money and schedules. If data changes alter a run, regenerate with
// `node tools/traces.mjs --write` and review the diff.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { D } from './harness.mjs';
import { replay } from '../tools/traces.mjs';

const { traces } = JSON.parse(fs.readFileSync('tests/fixtures/ending_traces.json', 'utf8'));

test('every ending has a natural-play recipe', () => {
  const missing = D.endings.filter(e => !traces[e.id]).map(e => e.id);
  assert.deepEqual(missing, []);
});

for (const e of D.endings) {
  test(`natural play reaches ${e.id}`, { skip: !traces[e.id] && 'no recipe' }, () => {
    const t = traces[e.id];
    const r = replay(t);
    assert.deepEqual(r.issues, [], 'no invalid simulated action, warning or guard');
    assert.equal(r.ending, e.id, `recipe ${JSON.stringify(t)} now ends in ${r.ending}`);
    assert.equal(r.endingDay, t.day);
  });
}
