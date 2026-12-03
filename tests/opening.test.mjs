import test from 'node:test';
import assert from 'node:assert/strict';
import { D, G, L, DL, fresh, play, quiet } from './harness.mjs';

const choicesIn = id => D.scenes[id].script.filter(s => s && s.choice);

test('every origin choice applies its bonus and the prologue finishes normally', () => {
  const pts = choicesIn('prologue');
  pts.forEach((cp, ci) => cp.choice.forEach((opt, oi) => {
    fresh('Origin');
    const before = { ...G.s.stats };
    let seenChoice = -1;
    const t = play('prologue', {}, (opts) => { seenChoice++; return seenChoice === ci ? opts.find(o => o.index === oi) : opts.find(o => !o.locked); });
    assert.ok(t.some(x => x.includes(opt.text)), `choice ${ci}.${oi} offered`);
    for (const [st, n] of Object.entries(opt.fx?.stat || {})) assert.ok(G.s.stats[st] >= before[st] + n, `${opt.text}: ${st} +${n}`);
    assert.ok(G.s.seen.prologue && !G.s.pendingEnding);
  }));
  // total starting bonus stays modest
  const maxTotal = pts.slice(0, 3).reduce((t, cp) => t + Math.max(...cp.choice.map(o => Object.values(o.fx?.stat || {}).reduce((a, b) => a + b, 0))), 0);
  assert.ok(maxTotal <= 9, `origin bonus total ${maxTotal}`);
});

test('the golden-hour walk waits for an evening, never expires, and leaves you where it ends', () => {
  fresh('Walk'); G.s.seen.prologue = 1; G.s.day = 6; G.s.slot = 1; G.s.location = 'gym';
  assert.equal(DL.pendingStoryScene()?.sc.id === 'intro_evening', false, 'not in the afternoon');
  G.s.slot = 2;
  const p = DL.pendingStoryScene();
  assert.equal(p?.sc.id, 'intro_evening', 'plays on a later evening too');
  DL.markStoryPlayed(p.sc); quiet(() => play(p.sc, p.ctx));
  assert.equal(G.s.location, 'beach'); assert.equal(G.s.slot, 3);
});

test('the lighthouse plays at bedtime, without moving you, and does not start Wren\'s countdown', () => {
  fresh('Night'); G.s.seen.prologue = 1; G.s.seen.intro_evening = 1; G.s.day = 4; G.s.slot = 1; G.s.location = 'home';
  assert.equal(DL.pendingStoryScene()?.sc.id === 'intro_night', false, 'not an auto scene any more');
  const b = DL.pickScene('_story', 'bedtime', {});
  assert.equal(b?.id, 'intro_night');
  quiet(() => play(b, {}));
  assert.ok(G.s.flags['intro.saw_light']); assert.ok(!G.s.flags['wren.light_seen']);
  assert.equal(G.s.location, 'home');
  assert.equal(DL.pickScene('_story', 'bedtime', {}), null, 'once');
});
