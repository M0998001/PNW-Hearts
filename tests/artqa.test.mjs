import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { strictCheck, loadSharp } from '../tools/artqa.mjs';

let sharp; try { sharp = await loadSharp(); } catch { /* no sharp: skipped below */ }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'artqa-'));
const write = async (name, img) => { const f = path.join(tmp, name); await img.toFile(f); return f; };
const solid = (w, h, alpha) => sharp({ create: { width: w, height: h, channels: alpha ? 4 : 3, background: alpha ? { r: 200, g: 100, b: 50, alpha: 1 } : { r: 200, g: 100, b: 50 } } });

test('strict art QA rejects wrong sizes, opaque portraits, truncated files and mislabeled formats', { skip: !sharp && 'sharp is not installed' }, async () => {
  // a portrait with the right size and a clear background passes
  const clearBg = sharp({ create: { width: 1024, height: 1536, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await solid(500, 1200, true).png().toBuffer(), left: 262, top: 336 }]);
  const good = await write('good.png', clearBg.png());
  assert.deepEqual(await strictCheck(good, 'art/characters/x/neutral.png'), []);

  const small = await write('small.png', solid(512, 768, true).png());
  assert.ok((await strictCheck(small, 'art/characters/x/neutral.png')).some(p => p.includes('expected 1024×1536')));

  const opaque = await write('opaque.png', solid(1024, 1536, true).png());
  assert.ok((await strictCheck(opaque, 'art/characters/x/neutral.png')).some(p => p.includes("isn't transparent")));

  const trunc = path.join(tmp, 'trunc.png'); fs.writeFileSync(trunc, fs.readFileSync(good).subarray(0, 400));
  assert.ok((await strictCheck(trunc, 'art/characters/x/neutral.png')).some(p => /decoded|truncated|corrupt/.test(p)));

  const fake = await write('fake.jpg', solid(1290, 2796, false).png());
  assert.ok((await strictCheck(fake, 'art/backgrounds/x_day.jpg')).length > 0, 'a PNG named .jpg is flagged');
});

// ---- Round 2, item 6: missing and mis-cased required files fail strict validation ----
import { strictArt } from '../tools/artqa.mjs';
import { execFileSync, spawnSync } from 'node:child_process';

async function fixture(dir) {
  const mk = async (rel, img) => { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); await img.toFile(f); };
  const clear = (w, h) => sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  const body = async (w, h) => solid(w, h, true).png().toBuffer();
  await mk('art/characters/x/neutral.png', clear(1024, 1536).composite([{ input: await body(500, 1200), left: 262, top: 336 }]).png());
  await mk('art/backgrounds/x_day.jpg', solid(1290, 2796, false).jpeg({ quality: 60 }));
  await mk('art/ui/logo.png', clear(1200, 600).composite([{ input: await body(600, 300), left: 300, top: 150 }]).png());
  await mk('art/ui/title_bg.jpg', solid(1290, 2796, false).jpeg({ quality: 60 }));
  await mk('art/ui/app_icon.png', solid(1024, 1024, false).png());
  return ['art/characters/x/neutral.png', 'art/backgrounds/x_day.jpg', 'art/ui/logo.png', 'art/ui/title_bg.jpg', 'art/ui/app_icon.png'];
}

test('strictArt: a complete set passes with accurate counts', { skip: !sharp && 'sharp is not installed' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'artset-'));
  const req = await fixture(dir);
  const r = await strictArt(dir, req);
  assert.deepEqual(r.errors, []);
  assert.deepEqual([r.required, r.present, r.decoded], [5, 5, 5]);
});

test('strictArt: a missing required file (including UI art) and a casing mismatch are errors', { skip: !sharp && 'sharp is not installed' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'artset-'));
  const req = await fixture(dir);
  fs.rmSync(path.join(dir, 'art/ui/logo.png'));
  fs.renameSync(path.join(dir, 'art/backgrounds/x_day.jpg'), path.join(dir, 'art/backgrounds/X_day.jpg'));
  const r = await strictArt(dir, req);
  assert.ok(r.errors.some(e => e.startsWith('art/ui/logo.png: missing')), r.errors.join('\n'));
  assert.ok(r.errors.some(e => e.startsWith('art/backgrounds/x_day.jpg: missing') || e.includes('casing')), r.errors.join('\n'));
  assert.ok(r.errors.some(e => e.startsWith('art/backgrounds/X_day.jpg: wrong casing')), r.errors.join('\n'));
  assert.equal(r.present, 3);
});

test('check.mjs --strict exits nonzero when a required file is missing (on a copy of the repo)', { skip: (!sharp || process.env.SKIP_SLOW) && 'slow or no sharp' }, () => {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-'));
  // Real copies of everything check.mjs may write (README, docs, sw.js, art/manifest.json): writing through a
  // hard link would change the working tree. Only the image folders are hard-linked (fast, read-only here; removing
  // a link in the copy never touches the original).
  for (const e of fs.readdirSync('.')) if (!['.git', 'node_modules', 'art'].includes(e)) execFileSync('cp', ['-r', e, copy]);
  fs.mkdirSync(path.join(copy, 'art'));
  for (const e of fs.readdirSync('art', { withFileTypes: true })) {
    const src = path.join('art', e.name), dst = path.join(copy, 'art', e.name);
    if (e.isDirectory()) { const r = spawnSync('cp', ['-al', src, dst]); if (r.status !== 0) execFileSync('cp', ['-r', src, dst]); }
    else fs.copyFileSync(src, dst);
  }
  const guard = ['README.md', 'docs/ART_MANIFEST.md', 'docs/CHARACTERS.md', 'art/manifest.json', 'sw.js'].map(f => [f, fs.readFileSync(f, 'utf8')]);
  fs.rmSync(path.join(copy, 'art/ui/title_bg.jpg'));
  const r = spawnSync('node', ['tools/check.mjs', '--strict'], { cwd: copy, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout.slice(-500));
  assert.match(r.stdout + r.stderr, /art\/ui\/title_bg\.jpg: missing/);
  assert.match(r.stdout, /381 present/);
  assert.ok(fs.existsSync('art/ui/title_bg.jpg'), 'working tree untouched');
  for (const [f, before] of guard) assert.equal(fs.readFileSync(f, 'utf8'), before, `${f} untouched`);
});
