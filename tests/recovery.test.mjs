import test from 'node:test';
import assert from 'node:assert/strict';
import { D, G, L, DL, fresh, play, quiet } from './harness.mjs';
const REC = await import('../js/engine/recovery.js');
const C = await import('../js/engine/collection.js');

const snapshot = () => JSON.stringify(G.s);
const restore = snap => { G.s = JSON.parse(snap); };
function triggerAndRecover(setup) {
  fresh('Rec');
  for (const sc of D.pools._story?.auto || []) G.s.seen[sc.id] = 1; // past the opening
  setup(G.s);
  const snap = snapshot();
  const p = DL.pendingStoryScene();
  assert.ok(p, 'a story scene should be pending');
  DL.markStoryPlayed(p.sc);
  play(p.sc, p.ctx, o => o.find(x => !x.locked));
  const e = G.s.pendingEnding;
  assert.ok(e && e.kind === 'bad', `expected a bad ending from ${p.sc.id}`);
  C.recordEnding(e);
  restore(snap);
  return { e, rec: REC.applyRecovery(e), scene: p.sc.id };
}
const endingScenePending = e => { const p = DL.pendingStoryScene(); return p && REC.scenesForEnding(e.id).includes(p.sc.id) ? p.sc.id : null; };

test('every bad ending has recovery data and is tracked by the gallery', () => {
  const bad = D.endings.filter(e => e.kind === 'bad');
  assert.equal(bad.length, 11);
  for (const e of bad) for (const sid of REC.scenesForEnding(e.id)) assert.ok(D.scenes[sid].recover?.hint, `${sid} has a recovery hint`);
});

test("Rox: recovering from the bust gives a real window to cool the heat", () => {
  const { e, rec } = triggerAndRecover(s => { s.flags['rox.ultimatum'] = true; s.vars['rox.heat'] = 92; s.chars.rox.met = true; });
  assert.equal(e.id, 'rox_doing_time'); assert.ok(rec.first);
  assert.ok(C.endingsFound().rox_doing_time, 'the bad ending is still recorded');
  assert.equal(G.s.vars['rox.heat'], 70);
  for (let d = 0; d < 4; d++) { assert.equal(endingScenePending(e), null, `day +${d}`); quiet(() => L.sleep()); }
  // second time round: no free easing, only the grace period
  G.s.vars['rox.heat'] = 90;
  const r2 = REC.applyRecovery(e);
  assert.equal(r2.first, false); assert.equal(G.s.vars['rox.heat'], 90);
});

test('Ivy: grace covers every scene that leads to the same ending', () => {
  const { e } = triggerAndRecover(s => {
    Object.assign(s.flags, { 'ivy.stage_thorn': true }); s.vars['ivy.obsession'] = 95; s.vars['ivy.stability'] = 10; s.slot = 3; s.chars.ivy.met = true;
  });
  assert.ok(['ivy_the_keeper', 'ivy_restraining_order'].includes(e.id));
  for (const sid of REC.scenesForEnding(e.id)) assert.ok(G.s.vars['_grace.' + sid] > G.s.day, `${sid} is in grace`);
});

test('queued scenes wait out the grace period instead of bypassing it', () => {
  fresh(); G.s.chars.rox.met = true;
  G.s.vars['_grace.rox_ev_bust'] = G.s.day + 2;
  G.s.queue.push({ char: 'rox', scene: 'rox_ev_bust' });
  assert.equal(DL.queueStatus(G.s.queue[0]), 'wait');
  G.s.day += 2;
  assert.notEqual(DL.queueStatus(G.s.queue[0]), 'wait');
});

test('ending objects in the data are never mutated', () => {
  triggerAndRecover(s => { s.flags['rox.ultimatum'] = true; s.vars['rox.heat'] = 92; s.chars.rox.met = true; });
  const raw = JSON.stringify(D.scenes.rox_ev_bust);
  assert.ok(!raw.includes('"scene":"rox_ev_bust"'));
});
