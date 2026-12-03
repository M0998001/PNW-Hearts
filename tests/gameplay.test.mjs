import test from 'node:test';
import assert from 'node:assert/strict';
import { D, G, L, R, fresh, quiet } from './harness.mjs';

const date = (id, opts = {}) => fresh('Pat', s => { const c = s.chars[id]; c.met = true; c.aff = 50; Object.assign(s, opts); });

test('gifts need energy in the menu and in the engine', () => {
  date('bree', { energy: 1 }); G.s.inventory.roses = 1;
  const g = R.interactions('bree').find(o => o.id === 'gift');
  assert.equal(g.ok, false); assert.equal(g.why, 'Too tired');
  assert.equal(R.doGift('bree', 'roses'), null);
  assert.equal(G.s.inventory.roses, 1);
});

test('flirting and talking enforce their daily limits in the engine', () => {
  date('bree');
  assert.ok(R.doTalk('bree')); assert.equal(R.doTalk('bree'), false);
  assert.ok(R.doFlirt('bree')); assert.equal(R.doFlirt('bree'), null);
});

test('free dates work in debt, paid ones do not', () => {
  date('wren', { money: -150, slot: 1 });
  assert.ok(R.dateVenues().some(v => v.id === 'cemetery' && v.date.cost === 0));
  assert.equal(R.doDate('wren', 'bar').ok, false);           // closed in the afternoon anyway
  const r = quiet(() => R.doDate('wren', 'cemetery'));
  assert.ok(r.ok, r.why);
  assert.equal(G.s.money, -150);
  date('wren', { money: -150, slot: 2 });
  assert.equal(R.doDate('wren', 'bistro').ok, false);       // $90
});

test('night dates are allowed where a venue is open, and end the day', () => {
  date('wren', { slot: 3 });
  const opt = R.interactions('wren').find(o => o.id === 'date');
  assert.ok(opt.ok, opt.why);
  const r = quiet(() => R.doDate('wren', 'cemetery'));
  assert.ok(r.ok);
  assert.equal(G.s.slot, 3, 'clock has not moved during the scene');
  assert.equal(R.doDate('wren', 'beach').ok, false, 'one date a day');
  const day = G.s.day;
  quiet(() => R.finishDate());
  assert.equal(G.s.day, day + 1); assert.equal(G.s.slot, 0);
});

test('activities spent with someone count as seeing them; errands for them do not', () => {
  fresh('Act', s => { s.chars.jules.met = true; s.flags['jules.game_on'] = true; s.slot = 2; s.day = 10; s.chars.jules.lastSeen = 1; });
  quiet(() => L.doActivity('dev_night'));
  assert.equal(G.s.chars.jules.lastSeen, 10);
  fresh('Act', s => { s.chars.hannah.met = true; s.flags['hannah.diane_moved'] = true; s.slot = 1; s.day = 10; s.chars.hannah.lastSeen = 1; });
  quiet(() => L.doActivity('sit_diane'));
  assert.equal(G.s.chars.hannah.lastSeen, 1);
  fresh('Act', s => { s.chars.jules.met = true; s.flags['jules.game_on'] = true; s.slot = 2; s.away.jules = 99; });
  assert.equal(L.activityAvailability(D.act.dev_night).ok, false);
});

test('rent is automatic, with a late fee when short', () => {
  fresh('Rent', s => { s.money = 400; s.day = 7; s.slot = 3; });
  quiet(() => L.sleep());
  assert.equal(L.weekdayIdx(), D.config.rent.dueWeekday);
  assert.equal(G.s.money, 400 - D.config.rent.amount);
  fresh('Rent', s => { s.money = 100; s.day = 7; });
  quiet(() => L.sleep());
  assert.equal(G.s.money, 100 - D.config.rent.amount - D.config.rent.lateFee);
  assert.ok(G.s.flags.rent_late);
});

test('every job can be worked up to its top title with the stats it asks for', () => {
  for (const j of D.jobs) {
    fresh('Career');
    const top = j.levels.at(-1);
    for (const lv of j.levels) for (const [st, n] of Object.entries(lv.req.stats || {})) G.s.stats[st] = Math.max(G.s.stats[st] || 0, n);
    const r = L.applyJob(j.id); assert.ok(r.ok, `${j.id}: hire`);
    let n = 0;
    while (G.s.jobs[j.id].level < j.levels.length - 1 && n++ < 400) {
      const av = L.shiftAvailability(j.id);
      if (av.ok) { G.s.location = j.location; L.workShift(j.id); } else { G.s.energy = 100; L.advance(1); }
      G.s.money = Math.max(G.s.money, 1000);
    }
    assert.equal(G.s.jobs[j.id].level, j.levels.length - 1, `${j.id}: reached ${top.title}`);
  }
});
