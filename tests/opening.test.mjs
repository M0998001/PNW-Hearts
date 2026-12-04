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

// ---- Round 2, item 15: the walk can be taken or deferred ----
const pick = text => opts => opts.find(o => o.text.startsWith(text)) || opts.find(o => !o.locked);
function evening(day = 6) {
  fresh('Walk'); G.s.day = day; G.s.slot = 2; G.s.location = 'gym';
  for (const sc of D.pools._story.auto) if (!sc.id.startsWith('intro_')) G.s.seen[sc.id] = 1; // only the opening is in play
}
function playPending() { let p = DL.pendingStoryScene(); while (p && !p.sc.id.startsWith('intro_')) { DL.markStoryPlayed(p.sc); p = DL.pendingStoryScene(); } if (!p) return null; DL.markStoryPlayed(p.sc); quiet(() => play(p.sc, p.ctx, pick(globalThis.__choice || 'Go'))); return p.sc.id; }

test('Danny\'s invitation waits for an evening and never expires', () => {
  evening(); G.s.slot = 1;
  assert.equal(DL.pendingStoryScene()?.sc.id === 'intro_evening', false, 'not in the afternoon');
  G.s.slot = 2; assert.equal(DL.pendingStoryScene()?.sc.id, 'intro_evening', 'plays on a later evening too');
});

test('accepting: the walk plays at once and ends at the beach at Night, with the CG and all eight glimpses', () => {
  evening(); globalThis.__choice = 'Go see';
  assert.equal(playPending(), 'intro_evening');
  assert.equal(DL.pendingStoryScene()?.sc.id, 'intro_walk', 'the walk starts straight away');
  const walk = D.scenes.intro_walk.script;
  assert.ok(walk.some(st => st.cg === 'intro_golden_hour'), 'golden-hour CG kept');
  for (const who of ['lavender hair', 'pastel dress', 'platinum hair', 'beanie', 'freckled surfer', 'undercut', 'white streak', 'Sheriff Tate']) assert.ok(JSON.stringify(walk).includes(who), who);
  assert.equal(playPending(), 'intro_walk');
  assert.equal(G.s.location, 'beach'); assert.equal(G.s.slot, 3); assert.ok(G.s.flags['intro.walk_done']);
  assert.equal(DL.pickScene('_story', 'bedtime', {})?.id, 'intro_night', 'the lighthouse at bedtime after the walk');
});

test('deferring keeps your evening, offers the walk later (not again tonight), and the walk can be started on Main Street', () => {
  evening(); globalThis.__choice = 'Not tonight';
  assert.equal(playPending(), 'intro_evening');
  assert.equal(G.s.location, 'gym'); assert.equal(G.s.slot, 2); assert.equal(G.s.day, 6);
  assert.ok(!G.s.flags['intro.walk_done'] && !G.s.flags['intro.walk_yes']);
  assert.ok(!DL.pendingStoryScene()?.sc.id.startsWith('intro_'), 'nothing retriggers in the same slot');
  assert.equal(DL.pickScene('_story', 'bedtime', {})?.id === 'intro_night', false, 'no lighthouse before the walk');
  // the explicit way: Main Street, in the evening
  G.s.location = 'mainstreet';
  assert.ok(L.activityAvailability(D.act.golden_walk).ok, 'Main Street offers the walk');
  // next evening Danny asks again
  G.s.location = 'gym'; G.s.day = 7; G.s.slot = 2;
  assert.equal(DL.pendingStoryScene()?.sc.id, 'intro_walk_invite');
  globalThis.__choice = 'Not tonight either'; playPending();
  assert.ok(!DL.pendingStoryScene()?.sc.id.startsWith('intro_'), 'asked at most once a day');
  G.s.day = 8; globalThis.__choice = 'Go see';
  assert.equal(playPending(), 'intro_walk_invite'); assert.equal(playPending(), 'intro_walk');
  assert.equal(G.s.location, 'beach'); assert.ok(G.s.flags['intro.walk_done']);
  assert.ok(!L.activityAvailability(D.act.golden_walk).ok, 'the activity disappears once walked');
});

test('a save from before the walk was deferrable still gets the lighthouse', () => {
  fresh('Old'); G.s.seen.prologue = 1; G.s.seen.intro_evening = 1;
  assert.equal(DL.pickScene('_story', 'bedtime', {})?.id, 'intro_night');
  assert.equal(DL.pendingStoryScene()?.sc.id === 'intro_walk', false, 'the walk does not replay');
});

test('the lighthouse plays at bedtime, without moving you, and does not start Wren\'s countdown', () => {
  fresh('Night'); G.s.seen.prologue = 1; G.s.seen.intro_evening = 1; G.s.flags['intro.walk_done'] = true; G.s.day = 4; G.s.slot = 1; G.s.location = 'home';
  assert.equal(DL.pendingStoryScene()?.sc.id === 'intro_night', false, 'not an auto scene any more');
  const b = DL.pickScene('_story', 'bedtime', {});
  assert.equal(b?.id, 'intro_night');
  quiet(() => play(b, {}));
  assert.ok(G.s.flags['intro.saw_light']); assert.ok(!G.s.flags['wren.light_seen']);
  assert.equal(G.s.location, 'home');
  assert.equal(DL.pickScene('_story', 'bedtime', {}), null, 'once');
});

test("meeting Wren before the opening lighthouse: her countdown only starts in her own story, and the callback works", () => {
  fresh('WrenFirst');
  for (const sc of D.pools._story.auto) if (!sc.id.startsWith('intro_')) G.s.seen[sc.id] = 1;
  G.s.chars.wren.met = true; G.s.day = 3;
  // the walk and the 11:14 light happen after meeting her
  G.s.seen.intro_evening = 1; G.s.flags['intro.walk_yes'] = true; G.s.slot = 2;
  const w = DL.pendingStoryScene(); assert.equal(w?.sc.id, 'intro_walk'); DL.markStoryPlayed(w.sc); quiet(() => play(w.sc, w.ctx));
  quiet(() => play(DL.pickScene('_story', 'bedtime', {}), {}));
  assert.ok(G.s.flags['intro.saw_light']);
  assert.ok(!G.s.flags['wren.light_seen'] && !('wren.tenth' in G.s.vars), 'the intro never starts the tenth countdown');
  // her own light scene (when she opens up) starts it, and it reads the intro flag for its callback
  const light = D.scenes.wren_ev_light;
  assert.ok(JSON.stringify(D.scenes).includes('"notFlag":"intro.saw_light"') || JSON.stringify(light).includes('intro.saw_light'));
  Object.assign(G.s.chars.wren, { aff: 50, status: 'none' }); G.s.flags['wren.opened'] = true;
  quiet(() => play(light, { char: 'wren' }));
  assert.ok(G.s.flags['wren.light_seen'] && G.s.vars['wren.tenth'] === G.s.day + 21);
});
