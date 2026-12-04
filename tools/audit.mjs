// Static audit of story data: requirements nothing produces, impossible triggers, dead labels, permanent absences.
// Usage: node tools/audit.mjs
import { D } from '../tests/harness.mjs';
const toArr = v => (Array.isArray(v) ? v : [v]);
const set = new Set(), unset = new Set(), up = new Set(), down = new Set(), assigned = new Set(), readFlag = new Map(), readNot = new Map(), readVar = new Map();
const note = (m, k, where) => { if (!m.has(k)) m.set(k, []); m.get(k).push(where); };
function fx(f, where) {
  for (const x of toArr(f)) {
    if (!x || typeof x !== 'object') continue;
    if (x.flag) toArr(x.flag).forEach(v => set.add(v));
    if (x.unflag) toArr(x.unflag).forEach(v => unset.add(v));
    for (const k of ['add']) if (x[k]) for (const [v, n] of Object.entries(x[k])) (n > 0 ? up : down).add(v);
    for (const k of ['set', 'setDay']) if (x[k]) Object.keys(x[k]).forEach(v => assigned.add(v));
    if (x.atLeast) Object.keys(x.atLeast).forEach(v => up.add(v));
    if (x.atMost) Object.keys(x.atMost).forEach(v => down.add(v));
    if (x.chance) fx(x.chance.fx, where);
  }
}
function cond(c, where) {
  if (!c) return;
  if (Array.isArray(c)) return c.forEach(x => cond(x, where));
  if (c.any) c.any.forEach(x => cond(x, where));
  if (c.not) cond(c.not, where);
  if (c.flag) toArr(c.flag).forEach(f => note(readFlag, f, where));
  if (c.notFlag) toArr(c.notFlag).forEach(f => note(readNot, f, where));
  for (const k of ['var', 'varMax', 'pastVar']) if (c[k]) for (const [v, n] of Object.entries(c[k])) note(readVar, `${k}:${v}:${n}`, where);
}
const issues = [];
for (const sc of Object.values(D.scenes)) {
  const w = sc.id;
  cond(sc.when, w); cond(sc.queueWhen, w); fx(sc.fx, w); if (sc.recover) fx(sc.recover.fx, w);
  const labels = new Set((sc.script || []).filter(s => s?.label).map(s => s.label));
  for (const st of sc.script || []) {
    if (!st || typeof st !== 'object') continue;
    fx(st.fx, w); cond(st.if, w);
    for (const tgt of [st.go, st.else, st.pass, st.fail]) if (tgt && tgt !== 'end' && !labels.has(tgt)) issues.push(`${w}: jumps to missing label "${tgt}"`);
    for (const o of st.choice || []) { fx(o.fx, w); cond(o.if, w); cond(o.req, w); if (o.go && o.go !== 'end' && !labels.has(o.go)) issues.push(`${w}: choice jumps to missing label "${o.go}"`); }
    if (st.fx?.away) for (const [who, n] of Object.entries(st.fx.away)) if (n >= 365 && !JSON.stringify(sc).includes('"ending"') && !JSON.stringify(st.fx).includes('.gone')) issues.push(`${w}: ${who} leaves for good outside an ending`);
  }
  // Starvation: pickScene always takes the highest priority eligible scene, so a *repeatable* talk/event with
  // priority > 0 whose trigger can never turn false again blocks every lower-priority scene in that pool forever.
  // Make it "once": true, give it an ending condition, or mark it "recurring": true with a reason.
  if (!sc.once && !sc.recurring && (sc.priority ?? 0) > 0 && ['talk', 'event'].includes(sc.pool) && !sc.id.startsWith('_')) {
    const w = JSON.stringify(sc.when || {});
    const ends = /notFlag|varMax|tierMax|pastVar|statusNot|notSeen|"slot"|"location"|"venue"|"status"|giftItem|"chance"/.test(w);
    if (!ends) issues.push(`${sc.id}: repeatable priority-${sc.priority} ${sc.pool} scene with a trigger that never turns off; it would replace every other ${sc.pool} forever (make it once, or mark recurring)`);
  }
  // self-contradicting triggers (same object requires flag and notFlag)
  for (const c of toArr(sc.when || [])) if (c && typeof c === 'object' && c.flag && c.notFlag) for (const f of toArr(c.flag)) if (toArr(c.notFlag).includes(f)) issues.push(`${w}: trigger requires and forbids ${f}`);
}
for (const a of D.activities) { cond(a.req, 'act:' + a.id); cond(a.showIf, 'act:' + a.id); fx(a.fx, 'act:' + a.id); }
for (const it of D.items) fx(it.use, 'item:' + it.id);
for (const id of D.romanceIds) {
  const ch = D.chars[id];
  for (const r of ch.daily || []) { cond(r.when, `daily:${id}`); fx(r.fx, `daily:${id}`); }
  for (const r of ch.onWitness || []) { cond(r.when, `witness:${id}`); fx(r.fx, `witness:${id}`); }
  for (const r of ch.follows || []) cond(r.when, `follows:${id}`);
  for (const r of ch.schedules || []) cond(r.when, `schedule:${id}`);
  for (const j of ch.journal || []) { cond(j.when, `journal:${id}`); if (j.deadline && !assigned.has(j.deadline)) issues.push(`journal ${id}: deadline ${j.deadline} is never set`); }
  for (const m of ch.meters || []) { cond(m.hiddenUntil, `meter:${id}`); if (!up.has(m.var) && !assigned.has(m.var)) issues.push(`meter ${id}: ${m.var} never rises`); }
}
const engineFlags = new Set(['rent_late', 'cheated_on_exclusive', 'flirted_while_exclusive']);
for (const [f, where] of readFlag) if (!set.has(f) && !engineFlags.has(f)) issues.push(`flag ${f} is required (${[...new Set(where)].slice(0, 3).join(', ')}) but never set`);
for (const [k, where] of readVar) {
  const [kind, v, n] = k.split(':');
  if (kind === 'var' && +n > 0 && !up.has(v) && !assigned.has(v)) issues.push(`${v} >= ${n} required (${where[0]}) but it never rises`);
  if (kind === 'varMax' && +n < 0) issues.push(`${v} <= ${n} can never hold (${where[0]})`);
  if (kind === 'pastVar' && !assigned.has(v)) issues.push(`deadline ${v} (${where[0]}) is never set`);
}
console.log(issues.length ? issues.join('\n') : 'No issues found.');
console.log(`\n${set.size} flags set, ${readFlag.size} flags required, ${new Set([...up, ...down, ...assigned]).size} counters changed.`);
process.exit(issues.length ? 1 : 0);
