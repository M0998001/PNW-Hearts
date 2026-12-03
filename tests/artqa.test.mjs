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
