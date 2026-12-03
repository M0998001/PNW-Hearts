import test from 'node:test';
import assert from 'node:assert/strict';
import { D, G, fresh } from './harness.mjs';
const C = await import('../js/engine/collection.js');

test('backup carries the save, endings, gallery, read text and settings', () => {
  fresh('Packer');
  localStorage.setItem('pnwh.prefs', JSON.stringify({ text: 'large' }));
  C.recordEnding({ id: 'bree_end_shack', title: 'T', kind: 'good', char: 'bree' });
  C.recordCG('ivy_greenhouse_kiss'); C.markRead('prologue', 3); C.flushRead();
  const b = C.buildBackup(G.s);
  assert.equal(b.format, 2); assert.equal(b.state.name, 'Packer');
  assert.ok(b.collection.endings.bree_end_shack); assert.ok(b.collection.gallery.ivy_greenhouse_kiss);
  assert.deepEqual(b.collection.read.prologue, [3]); assert.equal(b.prefs.text, 'large');
});

test('old backup formats still parse', () => {
  const st = { name: 'Old', day: 3 };
  assert.equal(C.parseBackup({ app: 'pnw-hearts', state: st }).state.name, 'Old');
  assert.equal(C.parseBackup(st).state.name, 'Old');
  assert.throws(() => C.parseBackup([1, 2]));
  assert.throws(() => C.parseBackup({ app: 'pnw-hearts', format: 99, state: st }));
});

test('importing merges collectibles and never removes discoveries', () => {
  fresh(); C.resetReadCache();
  C.recordEnding({ id: 'ivy_end_mended', title: 'Mine', kind: 'good', char: 'ivy' });
  const before = C.endingsFound().ivy_end_mended.at;
  const added = C.mergeCollection({
    endings: { ivy_end_mended: { title: 'Theirs', at: 1 }, jules_end_coop: { title: 'Co-op', kind: 'good', char: 'jules', at: 5 }, fake: { title: 'x' } },
    gallery: { rox_grave: 7, not_a_cg: 1 }, read: { prologue: [1, 2, 'x'], nope: [1] },
  }, { knownEndings: new Set(D.endings.map(e => e.id).concat('ivy_end_mended')), knownCGs: new Set(Object.keys(D.cg)), knownScenes: new Set(Object.keys(D.scenes)) });
  const e = C.endingsFound();
  assert.equal(e.ivy_end_mended.at, before);       // existing discovery untouched
  assert.ok(!e.fake);
  assert.equal(added.gallery, 1); assert.ok(!C.cgsSeen().not_a_cg);
  assert.ok(C.isRead('prologue', 2)); assert.ok(!C.isRead('nope', 1));
});

test('settings from a backup are sanitized', () => {
  assert.deepEqual(C.sanitizePrefs({ text: 'huge', reduceMotion: true, evil: '<script>', auto: 'fast' }), { reduceMotion: true, auto: 'fast' });
});
