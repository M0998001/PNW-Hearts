import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

test('story data audit finds no dead flags, missing labels or impossible triggers', () => {
  const out = execFileSync('node', ['tools/audit.mjs'], { encoding: 'utf8' });
  assert.match(out, /No issues found/);
});
