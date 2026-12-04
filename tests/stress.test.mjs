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

test('simulated actions use the game screen\'s rules: an action it would not offer is reported as invalid', async () => {
  const { _actions } = await import('../tools/autoplay.mjs');
  const { fresh, G, L, D } = await import('./harness.mjs');
  const A = await import('../js/engine/actions.js');
  fresh('Strict'); G.s.chars.wren.met = true; G.s.location = 'home';
  const absent = captureIssues(() => _actions.interact('wren', 'talk', Math.random));
  assert.equal(absent.result, false);
  assert.ok(absent.issues.some(i => i.kind === 'invalid-action' && /isn't here/.test(i.msg)), JSON.stringify(absent.issues));
  const wrongPlace = captureIssues(() => _actions.doActivity('home_workout_does_not_exist'));
  assert.ok(wrongPlace.issues.some(i => i.kind === 'invalid-action'));
  // the same rule the game screen uses
  assert.equal(A.canInteract('wren', 'talk').ok, false);
  const loc = D.locations.find(l => L.isOpen(l) && L.charsAt(l.id).includes('wren'));
  if (loc) { G.s.location = loc.id; assert.equal(A.canInteract('wren', 'talk').ok, true); }
});
