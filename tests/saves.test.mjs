import test from 'node:test';
import assert from 'node:assert/strict';
import { D, G, ST, fresh, quiet } from './harness.mjs';

const clone = o => JSON.parse(JSON.stringify(o));

test('migrate: unknown job ids are dropped without crashing', () => {
  const s = clone(fresh());
  s.jobs = { ghost_job: { level: 3, shifts: 9 }, barista: { level: 99, shifts: 'x', perf: 500 } };
  const m = quiet(() => ST.migrate(s));
  assert.deepEqual(Object.keys(m.jobs), ['barista']);
  assert.equal(m.jobs.barista.level, D.job.barista.levels.length - 1);
  assert.equal(m.jobs.barista.perf, 100);
  assert.equal(m.jobs.barista.shifts, 0);
});

test('migrate: non-object entries everywhere are repaired', () => {
  const s = clone(fresh());
  Object.assign(s, { jobs: { barista: 'oops' }, chars: { ivy: 'x', bree: null, nobody: {} }, inventory: { coffee: '3', fake_item: 2, roses: -1 },
    queue: [null, 'x', { char: 'ivy', scene: 'nope' }, { char: 'ghost', scene: 'confront' }, { char: 'bree', scene: 'confront', vars: 'bad' }],
    vars: { a: '5', b: 'x', c: Infinity }, away: { ivy: 'soon', nobody: 3, bree: 9 }, flags: { f: 1 }, seen: { prologue: 'two' } });
  const m = quiet(() => ST.migrate(s));
  assert.deepEqual(Object.keys(m.jobs), []);
  for (const id of D.romanceIds) assert.equal(typeof m.chars[id], 'object');
  assert.ok(!m.chars.nobody);
  assert.deepEqual(m.inventory, { coffee: 3 });
  assert.equal(m.queue.length, 1); assert.deepEqual(m.queue[0].vars, {});
  assert.deepEqual(m.vars, { a: 5 });
  assert.deepEqual(m.away, { bree: 9 });
  assert.equal(m.flags.f, true);
  assert.equal(m.seen.prologue, 1);
});

test('migrate: outfits and furniture must be the right kind and in the right slot', () => {
  const s = clone(fresh());
  s.outfits = ['outfit_basic', 'coffee', 'bed_king', 'outfit_goth', 'outfit_goth'];
  s.outfit = 'bed_king';
  s.ownedFurniture = ['bed_futon', 'coffee', 'tv_big', 'tv_big', 'outfit_goth'];
  s.furniture = { bed: 'tv_big', tv: 'tv_big', desk: 'desk_standing', nonsense: 'bed_futon' };
  const m = ST.migrate(s);
  assert.deepEqual(m.outfits, ['outfit_basic', 'outfit_goth']);
  assert.equal(m.outfit, 'outfit_basic');
  assert.deepEqual(m.ownedFurniture, ['bed_futon', 'tv_big']);
  assert.equal(m.furniture.tv, 'tv_big');
  assert.equal(m.furniture.bed, 'bed_futon');           // tv_big isn't a bed; the starter futon goes back
  assert.ok(!('desk' in m.furniture));                   // not owned
  assert.ok(!('nonsense' in m.furniture));               // not a slot
});

test('migrate: relationship states are consistent', () => {
  const s = clone(fresh());
  s.chars.ivy = { ...s.chars.ivy, status: 'married', aff: 'lots', knows: ['bree', 'ivy', 'ghost', 'bree'] };
  s.chars.bree.status = 'dating'; s.chars.bree.polyOK = true;
  s.exclusive = 'bree';
  const m = ST.migrate(s);
  assert.equal(m.chars.ivy.status, 'none');
  assert.equal(m.chars.ivy.aff, 0);
  assert.deepEqual(m.chars.ivy.knows, ['bree']);
  assert.equal(m.exclusive, null); // exclusive can't be someone who agreed to an open relationship
});

test('migrate: unknown location, unknown items, bad numbers', () => {
  const s = clone(fresh());
  Object.assign(s, { location: 'atlantis', money: '120', day: -4, slot: 9, energy: 'full', stats: { charm: '999', luck: 4 } });
  const m = ST.migrate(s);
  assert.equal(m.location, D.config.startLocation);
  assert.equal(m.money, 120); assert.equal(m.day, 1); assert.equal(m.slot, 3);
  assert.equal(m.energy, D.config.maxEnergy);
  assert.equal(m.stats.charm, D.config.statMax); assert.ok(!('luck' in m.stats));
});

test('migrate: unrecoverable saves are rejected', () => {
  for (const bad of [null, 5, 'x', [], {}, { name: '' }, { name: 'x'.repeat(80) }, { name: 'A', money: 'lots' }, { name: 'A', v: 9999 }])
    assert.throws(() => ST.migrate(clone(bad)));
});

test('a corrupt slot never replaces the current game', () => {
  fresh('Current');
  localStorage.setItem('pnwh.save.1', '{"meta":{},"state":{"name":""}}');
  localStorage.setItem('pnwh.save.2', 'not json');
  const before = G.s;
  assert.equal(quiet(() => ST.loadGame('1')), false);
  assert.equal(quiet(() => ST.loadGame('2')), false);
  assert.equal(G.s, before);
});

test('every slot round-trips', () => {
  const s = fresh('Round');
  s.money = 1234; s.day = 9; s.flags.x = true;
  for (const slot of ST.SAVE_SLOTS) {
    assert.ok(ST.saveGame(slot));
    G.s = null;
    assert.ok(ST.loadGame(slot));
    assert.equal(G.s.money, 1234); assert.equal(G.s.day, 9); assert.ok(G.s.flags.x);
    assert.equal(ST.saveMeta(slot).name, 'Round');
  }
});

// ---- Round 2, item 2: valid games survive save/load and backup round trips unchanged ----
import { roundTrip, diffPaths } from './roundtrip.mjs';
import { playRun } from '../tools/autoplay.mjs';
import { buildBackup, parseBackup } from '../js/engine/collection.js';

function richState() {
  const s = fresh('Round Trip');
  Object.assign(s, { day: 23, slot: 2, money: 412, location: 'bistro', exclusive: null, outfit: 'outfit_basic' });
  s.chars.bree = { ...s.chars.bree, met: true, status: 'dating', aff: 63.5, poly: 41.25, polyOK: true, knows: ['jules'], jealousy: 12.5, lastSeen: 22, daily: { talk: true, events: 1 } };
  s.chars.jules = { ...s.chars.jules, met: true, status: 'dating', aff: 71.75, polyOK: true, knows: ['bree'] };
  s.chars.wren = { ...s.chars.wren, met: true, status: 'none', aff: 33.333 };
  s.flags['bree.eviction'] = true; s.flags['jules.game_on'] = true;
  s.vars['bree.selfworth'] = 37.5; s.vars['jules.deadline'] = 30; s.vars['rox.heat'] = 12;
  s.jobs = { barista: { level: 1, perf: 42, shifts: 9, shiftsAtLevel: 3, lastShiftDay: 21, lastShiftSlot: 1, since: 4 } };
  s.inventory = { coffee: 2 }; s.ownedFurniture = ['bed_futon']; s.furniture = { bed: 'bed_futon' };
  s.queue = [{ char: 'bree', scene: 'confront', vars: { other: 'wren' } }];
  s.away = { remy: 26 }; s.seen = { prologue: 1, intro_evening: 1 };
  return s;
}

test('round trip: a rich valid save loads back unchanged (fractions, partners, disclosures, queue, jobs, flags)', () => {
  const s = richState();
  assert.deepEqual(roundTrip(s), []);
});

test('round trip: an exclusive relationship keeps its partner and consent status', () => {
  const s = richState();
  for (const id of ['bree', 'jules']) Object.assign(s.chars[id], { polyOK: false, knows: [] });
  s.chars.jules.status = 'ex';
  s.exclusive = 'bree';
  assert.deepEqual(roundTrip(s), []);
  const back = ST.migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(back.exclusive, 'bree'); assert.equal(back.chars.bree.polyOK, false); assert.equal(back.chars.bree.status, 'dating');
});

test('round trip: only documented normalization (pendingEnding is cleared)', () => {
  const s = richState(); s.pendingEnding = { id: 'bree_riptide', kind: 'bad' };
  assert.deepEqual(roundTrip(s), []);
  assert.equal(ST.migrate(JSON.parse(JSON.stringify(s))).pendingEnding, null);
});

test('round trip: the diff names the exact field that changed', () => {
  assert.deepEqual(diffPaths({ a: { b: [1, 2] } }, { a: { b: [1, 3] } }), ['a.b[1]: 2 -> 3']);
});

test('round trip: backup export/import keeps the game identical', () => {
  const s = richState();
  const parsed = parseBackup(JSON.parse(JSON.stringify(buildBackup(s))));
  const back = ST.migrate(parsed.state);
  assert.deepEqual(diffPaths(JSON.parse(JSON.stringify(s)), JSON.parse(JSON.stringify(back))).filter(p => !p.startsWith('pendingEnding')), []);
});

test('round trip: states from real play (several routes and days) survive save/load', () => {
  for (const [target, partner] of [['bree', 'jules'], ['rox', null], ['hannah', 'wren'], ['vivienne', null]]) {
    let bad = null;
    playRun({ target, partner, seed: 4242 + target.length, days: 40, onDay: () => { if (!bad) { const d = roundTrip(G.s); if (d.length) bad = `day ${G.s.day}: ${d.join('; ')}`; } } });
    assert.equal(bad, null, `${target}: ${bad}`);
  }
});
