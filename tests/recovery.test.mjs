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

// ---- Round 2, item 13: no path repeats a recovered ending during its grace window ----
test('grace holds every scene of a recovered ending via pools, forced and direct queue entries, and the ending effect', () => {
  const bad = D.endings.filter(e => e.kind === 'bad');
  let checked = 0;
  for (const e of bad) {
    for (const sid of REC.scenesForEnding(e.id)) {
      fresh('Grace');
      const sc = D.scenes[sid], owner = sid.split('_')[0];
      const rec = REC.applyRecovery({ id: e.id, scene: sid, kind: 'bad', char: e.char });
      assert.equal(rec.days, REC.GRACE_DAYS);
      for (const alt of REC.scenesForEnding(e.id)) {
        // a forced queue entry and a plain one both wait
        G.s.queue = [{ char: D.chars[owner] ? owner : e.char, scene: alt, vars: {}, force: true }];
        assert.equal(DL.queueStatus(G.s.queue[0]), 'wait', `${alt} forced during grace`);
        G.s.queue[0].force = false;
        assert.equal(DL.queueStatus(G.s.queue[0]), 'wait', `${alt} queued during grace`);
        assert.equal(DL.resolveScene(alt, owner, { char: owner }), null, `${alt} resolved directly during grace`);
      }
      // the ending effect itself is held
      quiet(() => L.apply({ ending: { id: e.id, kind: 'bad', char: e.char, title: 'x' } }));
      assert.equal(G.s.pendingEnding, null, `${e.id} effect held during grace`);
      // after the window everything is possible again
      G.s.day += REC.GRACE_DAYS;
      G.s.queue = [{ char: D.chars[owner] ? owner : e.char, scene: sid, vars: {}, force: true }];
      assert.equal(DL.queueStatus(G.s.queue[0]), 'play', `${sid} forced after grace`);
      assert.equal(DL.resolveScene(sid, owner, { char: owner }), sc);
      L.apply({ ending: { id: e.id, kind: 'bad', char: e.char, title: 'x' } });
      assert.equal(G.s.pendingEnding?.id, e.id, `${e.id} can happen after grace`);
      checked++;
    }
  }
  assert.ok(checked >= 12, `checked ${checked} bad-ending scenes`);
});

test('first-recovery relief applies once; repeated recoveries still get grace', () => {
  for (const e of D.endings.filter(x => x.kind === 'bad')) {
    const sid = REC.scenesForEnding(e.id).find(id => D.scenes[id].recover?.fx);
    if (!sid) continue;
    fresh('Twice');
    const r1 = REC.applyRecovery({ id: e.id, scene: sid });
    const after1 = JSON.stringify(G.s.vars);
    G.s.day += 5;
    const r2 = REC.applyRecovery({ id: e.id, scene: sid });
    assert.ok(r1.first && !r2.first, e.id);
    assert.equal(G.s.vars['_grace.' + sid], G.s.day + REC.GRACE_DAYS, `${e.id}: grace again`);
    // relief (recover.fx) didn't run a second time: only grace/recovery bookkeeping changed
    const strip = v => Object.fromEntries(Object.entries(JSON.parse(v)).filter(([k]) => !k.startsWith('_')));
    assert.deepEqual(strip(JSON.stringify(G.s.vars)), strip(after1), `${e.id}: no second relief`);
  }
});
