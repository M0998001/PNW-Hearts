import test from 'node:test';
import assert from 'node:assert/strict';
import { D, G, L, R, fresh, play, quiet, seeded } from './harness.mjs';

const dating = (...ids) => fresh('Poly', s => { for (const id of ids) Object.assign(s.chars[id], { met: true, status: 'dating', aff: 90 }); s.day = 10; });

test('a rejection is respected: no openness gained, a longer cooldown', () => {
  dating('vivienne', 'bree');
  const before = G.s.chars.vivienne.poly;
  assert.equal(quiet(() => R.attemptPoly('vivienne')), false);
  assert.equal(G.s.chars.vivienne.poly, before);
  assert.ok(G.s.chars.vivienne.polyCooldown >= G.s.day + 5);
  assert.equal(R.canAskPoly('vivienne').ok, false);
});

test('openness grows from time together, more with honesty', () => {
  dating('vivienne', 'bree');
  const c = G.s.chars.vivienne;
  c.lastSeen = G.s.day; quiet(() => L.sleep()); assert.equal(c.poly, 1, 'time together');
  c.lastSeen = G.s.day; c.knows = ['bree']; quiet(() => L.sleep()); assert.equal(c.poly, 3, 'time together + honesty');
  quiet(() => L.sleep()); assert.equal(c.poly, 3, 'no time together, no growth');
  c.lastSeen = G.s.day; c.jealousy = 60; quiet(() => L.sleep()); assert.equal(c.poly, 3, 'not while jealous');
});

test('agreeing in a one-on-one talk does not mean being told about everyone', () => {
  dating('bree', 'wren', 'remy');
  G.s.chars.bree.poly = 60;
  assert.ok(quiet(() => R.attemptPoly('bree')));
  assert.equal(R.pairState('bree', 'wren'), 'undisclosed');
  assert.equal(R.agreement(), 'secret'); // wren and remy haven't agreed or been told either
  assert.deepEqual(R.disclose('bree').sort(), ['remy', 'wren']);
  assert.equal(R.pairState('bree', 'wren'), 'open');
});

test('naming a partner in the conversation tells them, whatever the answer', () => {
  dating('hannah', 'rox');
  G.s.chars.hannah.poly = 0; G.s.chars.hannah.aff = 10;
  seeded(3, () => quiet(() => play('hannah_poly_talk', { char: 'hannah' })));
  assert.ok(G.s.chars.hannah.knows.includes('rox'));
});

test("a group agreement tells the group about each other, not about anyone else", () => {
  dating('bree', 'jules', 'wren');
  quiet(() => L.apply({ polyOK: { bree: true, jules: true } }, {}));
  assert.ok(G.s.chars.bree.knows.includes('jules') && G.s.chars.jules.knows.includes('bree'));
  assert.ok(!G.s.chars.bree.knows.includes('wren'));
});

test('the hardest characters stay reachable through ordinary time together', () => {
  for (const id of ['ivy', 'vivienne', 'hannah']) {
    dating(id, 'bree'); if (id === 'ivy') G.s.flags['ivy.mending'] = true;
    const c = G.s.chars[id]; c.aff = 100; c.knows = ['bree'];
    let days = 0;
    while (R.polyScore(id) < R.polyDifficulty(id) && days < 120) { c.lastSeen = G.s.day; quiet(() => L.sleep()); c.aff = 100; days++; }
    assert.ok(days <= 40, `${id} needs ${days} days of time together`);
  }
});

test('after moving away, Remy and Hannah follow their story schedules', () => {
  fresh('LD', s => { s.flags['remy.went'] = true; s.flags['hannah.went'] = true; });
  const at = (id, day, slot) => L.charLocation(id, day, slot);
  assert.equal(at('remy', 1, 0), null);            // Monday: in LA
  assert.equal(at('remy', 6, 2), 'bar');           // Saturday evening: home, band night
  assert.equal(at('hannah', 2, 1), null);          // Tuesday: Portland
  assert.equal(at('hannah', 4, 1), 'market');      // Thursday: home
});

test('a happy group needs informed consent from everyone, care and no crisis', () => {
  const setup = () => { fresh('Group'); for (const id of ['bree', 'wren']) Object.assign(G.s.chars[id], { met: true, status: 'dating', aff: 85, polyOK: true }); G.s.chars.bree.knows = ['wren']; G.s.chars.wren.knows = ['bree']; };
  setup(); assert.ok(R.polyHealthy());
  setup(); G.s.chars.wren.knows = []; assert.equal(R.polyHealthy(), false, 'Wren was never told');
  setup(); G.s.chars.wren.aff = 20; assert.equal(R.polyHealthy(), false, 'Wren has drifted away');
  setup(); G.s.chars.bree.jealousy = 80; assert.equal(R.polyHealthy(), false, 'jealousy crisis');
  setup(); G.s.away.wren = G.s.day + 3; assert.equal(R.polyHealthy(), false); assert.ok(R.polyHealthy({ allowAway: true }));
});

// ---- Round 2, item 14 ----
test('agreeing in dialogue (scalar polyOK) discloses nobody; a named group agreement tells only that group', () => {
  fresh('Agree');
  for (const id of ['bree', 'jules', 'wren']) Object.assign(G.s.chars[id], { met: true, status: 'dating', aff: 80 });
  L.apply({ polyOK: true }, { char: 'wren' });
  assert.equal(G.s.chars.wren.polyOK, true); assert.deepEqual(G.s.chars.wren.knows, [], 'agreeing is not being told');
  L.apply({ polyOK: { bree: true, jules: true } }, { char: 'bree' });
  assert.deepEqual(G.s.chars.bree.knows, ['jules']); assert.deepEqual(G.s.chars.jules.knows, ['bree']);
  assert.ok(!G.s.chars.bree.knows.includes('wren'), 'Wren (outside the group) stays undisclosed');
});

test("Ivy's confrontation agreement tells her about the person she found out about, and nobody else", () => {
  fresh('Ivy');
  for (const id of ['ivy', 'bree', 'rox']) Object.assign(G.s.chars[id], { met: true, status: 'dating', aff: 80 });
  L.apply({ polyOK: true, tell: '$other' }, { char: 'ivy', vars: { other: 'bree' } });
  assert.deepEqual(G.s.chars.ivy.knows, ['bree']);
});

test('a happy group needs everyone in town: Hannah on a Portland day or Remy on an LA weekday holds the ending', () => {
  const setup = (extra) => { fresh('Town'); for (const id of ['wren', 'hannah', 'remy']) Object.assign(G.s.chars[id], { met: true, status: 'dating', aff: 85, polyOK: true, knows: ['wren', 'hannah', 'remy'].filter(x => x !== id) }); extra(); };
  const dayOf = name => [...Array(7).keys()].map(k => k + 1).find(d => D.config.weekdays[L.weekdayIdx(d)].startsWith(name));
  setup(() => { G.s.flags['hannah.went'] = true; G.s.flags['remy.went'] = true; });
  G.s.day = dayOf('Tue'); assert.equal(R.polyHealthy(), false, 'Tuesday: Hannah in Portland, Remy in LA');
  assert.ok(R.polyHealthy({ allowAway: true }), 'a scene written for remote participation can still happen');
  G.s.day = dayOf('Sat'); assert.ok(R.polyHealthy(), 'Saturday: everyone home');
  setup(() => {}); G.s.day = dayOf('Tue'); assert.ok(R.polyHealthy(), 'no overrides: ordinary venues do not matter');
});
