// Words and pictures agree: if the narration says Hannah is wearing scrubs, every Hannah portrait after that line in
// the scene must be her scrubs pose (her other portraits show a sundress and cardigan).
import test from 'node:test';
import assert from 'node:assert/strict';
import { D } from './harness.mjs';

const WEARING_SCRUBS = /\b(in|wearing|still in) (her )?(own )?(navy )?scrubs\b/i;

test("narration that puts Hannah in scrubs is followed only by her scrubs portrait", () => {
  const bad = [];
  for (const sc of Object.values(D.scenes)) {
    if (!sc.id.startsWith('hannah')) continue;
    let inScrubs = false;
    (sc.script || []).forEach((st, i) => {
      if (!st || typeof st !== 'object') return;
      if (typeof st.say === 'string' && WEARING_SCRUBS.test(st.say)) inScrubs = true;
      const isHannah = st.pose && (!st.who || st.who === 'hannah');
      if (inScrubs && isHannah && st.pose !== 'scrubs') bad.push(`${sc.id}#${i}: says scrubs, shows '${st.pose}'`);
    });
  }
  assert.deepEqual(bad, []);
});

test("Hannah's first meeting describes the outfit her portraits show", () => {
  const first = D.scenes.hannah_intro.script.find(s => s.say);
  assert.match(first.say, /sundress/); assert.doesNotMatch(first.say, /scrubs/);
});
