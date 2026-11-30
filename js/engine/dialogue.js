// Dialogue engine. Scenes are arrays of steps (see docs/WRITING_GUIDE.md).
import { D, who } from './data.js';
import { G } from './state.js';
import { check, apply, statVal, rand, resolveId, describeCond, note, isAway } from './logic.js';
import { attemptPoly } from './romance.js';

/** Is a scene playable right now? */
const inGrace = sc => (G.s.vars['_grace.' + sc.id] || 0) > G.s.day;

function eligible(sc, ctx) {
  if (sc.once && G.s.seen[sc.id]) return false;
  if (inGrace(sc)) return false;
  return check(sc.when, ctx);
}

function weightedPick(list) {
  const total = list.reduce((t, s) => t + (s.weight ?? 1), 0);
  let r = rand() * total;
  for (const s of list) { r -= s.weight ?? 1; if (r <= 0) return s; }
  return list[list.length - 1];
}

/**
 * Pick a scene for character `owner` from `pool`.
 * Order: character-specific scenes (highest priority first, unseen preferred), then _generic fallbacks.
 */
export function pickScene(owner, pool, ctx = {}) {
  for (const src of [owner, '_generic']) {
    const list = (D.pools[src]?.[pool] || []).filter(sc => eligible(sc, ctx));
    if (!list.length) continue;
    const top = Math.max(...list.map(s => s.priority ?? 0));
    let cands = list.filter(s => (s.priority ?? 0) === top);
    const unseen = cands.filter(s => !G.s.seen[s.id]);
    if (unseen.length) cands = unseen;
    return weightedPick(cands);
  }
  return null;
}

/** Resolve a queued item / scene reference: a scene id, or a pool name for that character. */
export function resolveScene(ref, owner, ctx) {
  if (D.scenes[ref]) return D.scenes[ref];
  return pickScene(owner, ref, ctx);
}

/** Global story scenes that should auto-play right now (pool "auto" in _story.json). */
export function pendingStoryScene() {
  const list = [];
  for (const [owner, pools] of Object.entries(D.pools)) {
    for (const sc of pools.auto || []) {
      const ctx = owner.startsWith('_') ? {} : { char: owner };
      if (!owner.startsWith('_') && !G.s.chars[owner]?.met && !sc.anytime) continue;
      // characters who are away (hospital, jail, gone for good) can't turn up in person; "remote": true scenes (calls, letters) still play
      if (!owner.startsWith('_') && isAway(owner) && !sc.remote) continue;
      if (!storyPlayed(sc) && !inGrace(sc) && check(sc.when, ctx)) list.push({ sc, ctx });
    }
  }
  if (!list.length) return null;
  list.sort((a, b) => (b.sc.priority ?? 0) - (a.sc.priority ?? 0));
  return list[0];
}

// "repeat": true scenes can play once per day; others once ever.
const storyKey = sc => (sc.repeat ? `${sc.id}@${G.s.day}` : sc.id);
function storyPlayed(sc) { return !!G.s.seen[storyKey(sc)]; }
export function markStoryPlayed(sc) { G.s.seen[storyKey(sc)] = 1; }

export function interpolate(text, ctx) {
  return text.replace(/\{(\w+)\}/g, (m, k) => {
    if (k === 'player') return G.s.name;
    if (k === 'name') return who(ctx.char)?.short ?? '';
    const v = ctx.vars?.[k];
    if (v === undefined) return m;
    return who(v)?.short ?? D.item[v]?.name ?? D.loc[v]?.name ?? String(v);
  });
}

/**
 * Steps through a scene. The UI calls next() to get the next thing to show:
 *   { type:'say', who, pose, text }   speech or narration (who = id | 'mc' | 'narr')
 *   { type:'choice', options:[{ text, locked, why, index }] }
 *   { type:'end' }
 * Visual changes ({show}/{bg}) are reported through onVisual.
 */
export class Runner {
  constructor(scene, ctx = {}, { onVisual } = {}) {
    this.scene = scene;
    this.ctx = { ...ctx, char: ctx.char ?? (scene.owner?.startsWith('_') ? ctx.char : scene.owner) };
    this.steps = scene.script || [];
    this.i = 0;
    this.poses = {};               // current pose per speaker
    this.onVisual = onVisual || (() => {});
    this.labels = {};
    this.steps.forEach((st, i) => { if (st && st.label) this.labels[st.label] = i; });
    this.pendingChoice = null;
    G.s.seen[scene.id] = (G.s.seen[scene.id] || 0) + 1;
    if (scene.fx) this.fx(scene.fx);
  }

  /** Apply effects; if they trigger an ending, remember which scene did it (for the reload grace period). */
  fx(f) {
    apply(f, this.ctx);
    if (G.s.pendingEnding && !G.s.pendingEnding.scene) G.s.pendingEnding.scene = this.scene.id;
  }

  jump(label) {
    const at = this.labels[label];
    if (at === undefined && (label === 'end' || label === undefined)) { this.i = this.steps.length; return; }
    if (at === undefined) { console.warn(`Missing label "${label}" in ${this.scene.id}`); this.i = this.steps.length; return; }
    this.i = at + 1;
  }

  speaker(st) {
    if (st.who === undefined) return this.ctx.char ?? 'narr';
    return resolveId(st.who, this.ctx);
  }

  next() {
    while (this.i < this.steps.length) {
      const st = this.steps[this.i++];
      if (st == null) continue;
      if (typeof st === 'string') {
        const w = this.ctx.char ?? 'narr';
        return { type: 'say', who: w, pose: this.poses[w] || 'neutral', text: interpolate(st, this.ctx) };
      }
      if (st.label !== undefined) continue;
      // Visual directives (show/bg/cg) run first, even when the same step also speaks or applies effects.
      const hasVisual = st.show !== undefined || st.bg !== undefined || st.cg !== undefined;
      if (hasVisual) {
        if (st.show && st.pose) this.poses[resolveId(st.show, this.ctx)] = st.pose;
        this.onVisual({ show: st.show === undefined ? undefined : resolveId(st.show, this.ctx), pose: st.show !== undefined ? st.pose : undefined, bg: st.bg, cg: st.cg });
      }
      if (st.say !== undefined) {
        const w = this.speaker(st);
        if (st.pose) this.poses[w] = st.pose;
        if (st.fx) this.fx(st.fx);
        return { type: 'say', who: w, pose: this.poses[w] || 'neutral', text: interpolate(st.say, this.ctx), style: st.style };
      }
      if (st.choice) {
        const options = st.choice.map((o, index) => {
          if (o.if && !check(o.if, this.ctx)) return null;
          const locked = o.req ? !check(o.req, this.ctx) : false;
          return { text: interpolate(o.text, this.ctx), locked, why: locked ? describeCond(o.req) : '', index };
        }).filter(Boolean);
        this.pendingChoice = st.choice;
        if (!options.some(o => !o.locked)) {
          // Safety net: never strand the player on a choice with nothing selectable.
          console.warn(`No selectable choice in ${this.scene.id} (step ${this.i - 1}); offering Continue.`);
          options.push({ text: 'Continue', locked: false, why: '', index: -1 });
        }
        return { type: 'choice', options };
      }
      if (st.if !== undefined) {
        if (check(st.if, this.ctx)) { if (st.go) this.jump(st.go); }
        else if (st.else) this.jump(st.else);
        continue;
      }
      if (st.go !== undefined) { this.jump(st.go); continue; }
      if (st.end) { this.i = this.steps.length; break; }
      if (st.fx) { this.fx(st.fx); continue; }
      if (st.check) { this.jump(this.roll(st.check) ? st.pass : st.fail); continue; }
      if (hasVisual) continue;
      console.warn('Unknown step', st);
    }
    return { type: 'end' };
  }

  choose(index) {
    const o = this.pendingChoice?.[index];
    this.pendingChoice = null;
    if (!o) return; // the safety-net Continue (index -1) just moves on
    // re-check at the moment of choosing: state may have changed since the options were drawn
    if ((o.if && !check(o.if, this.ctx)) || (o.req && !check(o.req, this.ctx))) return;
    if (o.fx) this.fx(o.fx);
    if (o.go) this.jump(o.go);
  }

  /** Stat checks: {stat:"charm", dc:30} or {stats:["charm","confidence"], dc:40}; {poly:true, penalty:n} for poly acceptance. */
  roll(c) {
    if (c.poly) return attemptPoly(this.ctx.char, c.penalty || 0);
    const stats = c.stats || [c.stat];
    const val = stats.reduce((t, s) => t + statVal(s), 0) / stats.length;
    const roll = val + (rand() * 20 - 10);
    const ok = roll >= c.dc;
    if (!c.silent) note(`${stats.map(s => D.stats.find(x => x.id === s)?.name).join('+')} check ${ok ? 'passed ✓' : 'failed ✗'}`, ok ? 'good' : 'warn');
    return ok;
  }
}
