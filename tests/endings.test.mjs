import test from 'node:test';
import assert from 'node:assert/strict';
const { reachability } = await import('../tools/reach.mjs');

test('all 47 endings fire from a state that satisfies their trigger, and every requirement is produced in-game', () => {
  const res = reachability();
  const byEnding = {};
  for (const r of res) (byEnding[r.ending] ??= []).push(r);
  assert.equal(Object.keys(byEnding).length, 47);
  const counts = {};
  for (const [id, rs] of Object.entries(byEnding)) {
    counts[rs[0].char] = (counts[rs[0].char] || 0) + 1;
    assert.ok(rs.some(r => r.reached && !r.missing.length), `${id}: ${JSON.stringify(rs.map(r => [r.scene, r.blocked, r.missing]))}`);
  }
  assert.deepEqual(counts, { ivy: 9, bree: 6, jules: 5, vivienne: 6, rox: 6, wren: 5, hannah: 5, remy: 5 });
});
