import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { captureIssues, quiet } from './harness.mjs';
import { allPairs, runScenario } from '../tools/stress.mjs';

test('warnings inside quiet() are captured (not swallowed) under captureIssues, and loggers are restored', () => {
  const before = console.warn;
  const { issues } = captureIssues(() => quiet(() => quiet(() => console.warn('nested warning'))));
  assert.equal(issues.length, 1); assert.match(issues[0].msg, /nested warning/);
  assert.equal(console.warn, before, 'logger restored after nesting');
});

test('stress: an injected warning during simulated play is reported with its scenario and day', () => {
  const r = runScenario({ cast: ['bree', 'jules'], seed: 7, days: 8, inject: true });
  assert.ok(r.issues.some(i => /INJECTED/.test(i.msg) && i.day === 3 && i.seed === 7), JSON.stringify(r.issues));
});

test('stress: a healthy short run has no unexpected issues', () => {
  const r = runScenario({ cast: ['wren', 'hannah'], seed: 11, days: 20 });
  assert.deepEqual([r.crash, r.invariants, r.issues], [undefined, [], []]);
});

test('stress: all 28 unordered pairs, both orders', () => {
  const p = allPairs();
  assert.equal(p.length, 28);
  assert.equal(new Set(p.map(x => [...x].sort().join('+'))).size, 28);
});

test('stress CLI exits nonzero when a warning is injected', () => {
  assert.throws(() => execFileSync('node', ['tools/stress.mjs', '--quick', '--seeds', '1', '--days', '10', '--inject-warning'], { stdio: 'pipe' }), e => e.status === 1);
});
