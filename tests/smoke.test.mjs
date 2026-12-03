import test from 'node:test';
import assert from 'node:assert/strict';
import { D, G, fresh, play } from './harness.mjs';

test('data loads', () => {
  assert.equal(D.romanceIds.length, 8);
  assert.ok(Object.keys(D.scenes).length > 700);
  assert.equal(D.endings.length, 47);
});

test('prologue plays headlessly', () => {
  fresh();
  const t = play('prologue');
  assert.ok(t.length > 20);
  assert.ok(G.s.seen.prologue);
});
