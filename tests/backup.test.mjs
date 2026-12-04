import test from 'node:test';
import assert from 'node:assert/strict';
import { D, G, fresh } from './harness.mjs';
const C = await import('../js/engine/collection.js');

const known = () => ({ endings: new Map(D.endings.map(e => [e.id, e])), cgs: new Set(Object.keys(D.cg)), scenes: new Set(Object.keys(D.scenes)) });
const reset = () => { localStorage.clear(); C.resetReadCache(); };

test('backup carries the save, endings, gallery, read text (fingerprints) and settings', () => {
  reset(); fresh('Packer');
  localStorage.setItem('pnwh.prefs', JSON.stringify({ text: 'large' }));
  C.recordEnding({ id: 'bree_sunrise_session', title: 'T', kind: 'good', char: 'bree' });
  const fp = C.readKey('wren', 'Hello.');
  C.recordCG('ivy_greenhouse_kiss'); C.markRead('prologue', fp); C.flushRead();
  const b = C.buildBackup(G.s);
  assert.equal(b.format, 3); assert.equal(b.state.name, 'Packer');
  assert.ok(b.collection.endings.bree_sunrise_session); assert.ok(b.collection.gallery.ivy_greenhouse_kiss);
  assert.deepEqual(b.collection.read.prologue, [fp]); assert.equal(b.prefs.text, 'large');
});

test('old backup formats still parse', () => {
  const st = { name: 'Old', day: 3 };
  assert.equal(C.parseBackup({ app: 'pnw-hearts', state: st }).state.name, 'Old');
  assert.equal(C.parseBackup({ app: 'pnw-hearts', format: 2, state: st, collection: { read: { prologue: [1, 2] } } }).state.name, 'Old');
  assert.equal(C.parseBackup(st).state.name, 'Old');
  assert.throws(() => C.parseBackup([1, 2]));
  assert.throws(() => C.parseBackup({ app: 'pnw-hearts', format: 99, state: st }));
});

// ---- Round 2, item 11: read history keyed by what was shown ----
test('read fingerprints: the same line is read wherever it moves; edited or differently rendered text is not', () => {
  reset();
  C.markRead('remy_talk_pins', C.readKey('remy', 'Pins are a lifestyle.'));
  assert.ok(C.isRead('remy_talk_pins', C.readKey('remy', 'Pins are a lifestyle.')), 'unchanged line: read');
  assert.ok(!C.isRead('remy_talk_pins', C.readKey('remy', 'Pins are a whole lifestyle.')), 'edited line: unread');
  assert.ok(!C.isRead('remy_talk_pins', C.readKey('wren', 'Pins are a lifestyle.')), 'different speaker: unread');
  // generic scenes interpolate context: a different rendered variant is unread
  C.markRead('_generic_hello', C.readKey('narr', 'You wave at Bree.'));
  assert.ok(!C.isRead('_generic_hello', C.readKey('narr', 'You wave at Jules.')));
});

test('legacy step-index read history is dropped, not guessed at', () => {
  reset();
  localStorage.setItem('pnwh.read', JSON.stringify({ prologue: [0, 1, 2], wren_intro: ['deadbeef', 3] }));
  C.resetReadCache();
  assert.ok(!C.isRead('prologue', 0) && !C.isRead('prologue', '00000000'));
  assert.ok(C.isRead('wren_intro', 'deadbeef'), 'valid fingerprints kept');
});

// ---- Round 2, item 12: validate first, write only on apply, all-or-nothing ----
test('planMerge validates against game data and writes nothing', () => {
  reset();
  C.recordEnding({ id: 'ivy_perennial', title: 'Mine', kind: 'good', char: 'ivy' });
  const before = JSON.stringify(localStorage.getItem('pnwh.endings'));
  const plan = C.planMerge({
    endings: { ivy_perennial: { title: 'Theirs', at: 1 }, jules_coop_mode: { title: 'HACKED', kind: 'bad', char: 'ivy', at: 5 }, fake: { title: 'x' }, rox_last_job: 'oops' },
    gallery: { rox_grave: 7, not_a_cg: 1 }, read: { prologue: ['0123abcd', 2, 'x'], nope: ['0123abcd'] },
  }, known());
  assert.equal(JSON.stringify(localStorage.getItem('pnwh.endings')), before, 'planning wrote nothing');
  assert.deepEqual(Object.keys(plan.endings), ['jules_coop_mode']);
  const canon = D.endings.find(e => e.id === 'jules_coop_mode');
  assert.deepEqual([plan.endings.jules_coop_mode.title, plan.endings.jules_coop_mode.kind, plan.endings.jules_coop_mode.char], [canon.title, canon.kind, canon.char], 'canonical metadata, not the file\'s');
  assert.deepEqual(Object.keys(plan.gallery), D.cg.rox_grave ? ['rox_grave'] : []);
  assert.deepEqual(plan.read, { prologue: ['0123abcd'] });
  assert.ok(plan.counts.rejected >= 5);
});

test('applyMerge only ever adds, and keeps existing discoveries', () => {
  reset();
  C.recordEnding({ id: 'ivy_perennial', title: 'Mine', kind: 'good', char: 'ivy' });
  const at = C.endingsFound().ivy_perennial.at;
  const plan = C.planMerge({ endings: { ivy_perennial: { at: 1 }, jules_coop_mode: { at: 5 } } }, known());
  assert.ok(C.applyMerge(plan).ok);
  assert.equal(C.endingsFound().ivy_perennial.at, at);
  assert.ok(C.endingsFound().jules_coop_mode);
});

test('applyMerge: a storage failure part-way rolls back and reports failure', () => {
  reset();
  C.recordEnding({ id: 'ivy_perennial', title: 'Mine', kind: 'good', char: 'ivy' });
  const plan = C.planMerge({ endings: { jules_coop_mode: { at: 5 } }, gallery: { [Object.keys(D.cg)[0]]: 1 } }, known());
  const real = localStorage.setItem;
  localStorage.setItem = (k, v) => { if (k === 'pnwh.gallery') throw new Error('QuotaExceededError'); return real(k, v); };
  try {
    const r = C.applyMerge(plan);
    assert.equal(r.ok, false); assert.match(r.error, /nothing was added/);
  } finally { localStorage.setItem = real; }
  assert.ok(!C.endingsFound().jules_coop_mode, 'the endings write was rolled back');
  assert.ok(C.endingsFound().ivy_perennial, 'existing discoveries intact');
});

test('settings from a backup are sanitized', () => {
  assert.deepEqual(C.sanitizePrefs({ text: 'huge', reduceMotion: true, evil: '<script>', auto: 'fast' }), { reduceMotion: true, auto: 'fast' });
});
