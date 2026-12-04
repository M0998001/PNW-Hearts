import test from 'node:test';
import assert from 'node:assert/strict';
const { reachability } = await import('../tools/reach.mjs');
import { G, DL, fresh, play } from './harness.mjs';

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

test('Jules: launched but estranged is not a dead end; reaching out leads to Co-op Mode', () => {
  fresh('Estranged');
  Object.assign(G.s.chars.jules, { met: true, status: 'dating', aff: 100 });
  for (const f of ['jules.game_on', 'jules.launched', 'jules.lied', 'jules.parents_resolved', 'jules.estranged', 'jules.confessed']) G.s.flags[f] = true;
  G.s.vars['jules.spark'] = 80; G.s.vars['jules.deadline'] = G.s.day - 4;
  const sc = DL.pickEvent('jules');
  assert.equal(sc?.id, 'jules_ev_reconcile');
  play(sc, { char: 'jules' }, o => o[0]);
  assert.ok(G.s.flags['jules.parents_told'] && !G.s.flags['jules.estranged']);
  assert.equal(DL.pickScene('jules', 'event', { char: 'jules' })?.id, 'jules_end_coop');
});

test('Jules: "not today" brings the chance back five days later', () => {
  fresh('Later');
  Object.assign(G.s.chars.jules, { met: true, status: 'dating', aff: 100 });
  for (const f of ['jules.game_on', 'jules.launched', 'jules.estranged']) G.s.flags[f] = true;
  G.s.vars['jules.spark'] = 80; G.s.vars['jules.deadline'] = G.s.day - 4;
  play(DL.pickEvent('jules'), { char: 'jules' }, o => o[2]);
  assert.equal(DL.pickScene('jules', 'event', { char: 'jules' })?.id === 'jules_ev_reconcile', false);
  G.s.day += 5;
  assert.equal(DL.pickScene('jules', 'event', { char: 'jules' })?.id, 'jules_ev_reconcile');
});

test('Jules: the reconciliation also follows a missed launch', () => {
  fresh('Missed');
  Object.assign(G.s.chars.jules, { met: true, status: 'dating', aff: 100 });
  for (const f of ['jules.game_on', 'jules.missed', 'jules.estranged']) G.s.flags[f] = true;
  G.s.vars['jules.spark'] = 60; G.s.vars['jules.deadline'] = G.s.day - 4;
  assert.equal(DL.pickEvent('jules')?.id, 'jules_ev_reconcile');
});
