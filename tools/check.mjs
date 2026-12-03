#!/usr/bin/env node
// Validates all game data and regenerates the art manifest.
//   node tools/check.mjs          → validate + write docs/ART_MANIFEST.md and art/manifest.json
// Exit code 1 if there are errors.
import { imageInfo, specFor, strictCheck, exactCase } from './artqa.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const errors = [], warnings = [];
const err = m => errors.push(m), warn = m => warnings.push(m);

const index = rd('data/index.json');
const config = rd('data/config.json');
const stats = rd('data/stats.json').map(s => s.id);
const locations = rd('data/locations.json');
const loc = Object.fromEntries(locations.map(l => [l.id, l]));
const scenery = Object.fromEntries((config.scenery || []).map(l => [l.id, l])); // backgrounds that aren't places you can visit
const activities = rd('data/activities.json');
const act = Object.fromEntries(activities.map(a => [a.id, a]));
const jobs = rd('data/jobs.json');
const itemsFile = rd('data/items.json');
const item = Object.fromEntries(itemsFile.items.map(i => [i.id, i]));
const npcs = rd('data/npcs.json');
const rel = rd('data/relationships.json');
const chars = Object.fromEntries(index.characters.map(id => [id, rd(`data/characters/${id}.json`)]));
const tiers = config.tiers.map(t => t.id);
const cgDesc = rd('data/cg.json').cg;
{ // beginner's guide and content notes
  const g = rd('data/guide.json'), w = rd('data/content_warnings.json');
  if (!Array.isArray(g.sections) || !g.sections.length) err('data/guide.json: needs a non-empty "sections" list');
  for (const sec of g.sections || []) if (!sec.title || !Array.isArray(sec.lines) || !sec.lines.length) err(`data/guide.json: section "${sec.title || '?'}" needs a title and lines`);
  if (!w.intro || !Array.isArray(w.notes) || !w.notes.length) err('data/content_warnings.json: needs "intro" and a non-empty "notes" list');
}

const posesOf = {};
for (const c of Object.values(chars)) posesOf[c.id] = new Set(c.poses.map(p => p.id));
for (const n of npcs) posesOf[n.id] = new Set(n.poses);
const anyone = new Set([...Object.keys(chars), ...npcs.map(n => n.id)]);

// ---- files listed in index exist and vice versa ----
for (const dir of ['characters', 'dialogue']) {
  const onDisk = fs.readdirSync(path.join(ROOT, 'data', dir)).filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''));
  for (const f of onDisk) if (!index[dir].includes(f)) err(`data/${dir}/${f}.json exists but isn't listed in data/index.json`);
}

// ---- locations / activities / shops ----
for (const l of locations) {
  for (const a of l.activities || []) if (!act[a]) err(`Location ${l.id}: unknown activity ${a}`);
  if (Array.isArray(l.shop)) for (const i of l.shop) if (!item[i]) err(`Location ${l.id}: shop sells unknown item ${i}`);
}
for (const a of activities) for (const st of Object.keys(a.fx?.stat || {})) if (!stats.includes(st)) err(`Activity ${a.id}: unknown stat ${st}`);
for (const j of jobs) {
  if (!loc[j.location]) err(`Job ${j.id}: unknown location ${j.location}`);
  if (!anyone.has(j.boss)) err(`Job ${j.id}: unknown boss ${j.boss}`);
  j.levels.forEach((lv, i) => {
    for (const st of Object.keys(lv.req?.stats || {})) if (!stats.includes(st)) err(`Job ${j.id} L${i}: unknown stat ${st}`);
    for (const st of Object.keys(lv.gain || {})) if (!stats.includes(st)) err(`Job ${j.id} L${i}: unknown stat ${st}`);
  });
}
const slots = new Set(itemsFile.furnitureSlots.map(s => s.id));
for (const i of itemsFile.items) if (i.type === 'furniture' && !slots.has(i.slot)) err(`Item ${i.id}: unknown furniture slot ${i.slot}`);

// ---- characters ----
for (const c of Object.values(chars)) {
  for (const key of ['weekday', 'weekend']) {
    const row = c.schedule?.[key];
    if (!row || row.length !== 4) err(`${c.id}: schedule.${key} must have 4 entries`);
    for (const v of row || []) for (const x of [].concat(v ?? [])) if (x && !loc[x]) err(`${c.id}: schedule uses unknown location ${x}`);
  }
  for (const k of ['loves', 'likes', 'dislikes']) for (const v of c.dates?.[k] || []) if (!loc[v]?.date) err(`${c.id}: dates.${k} '${v}' is not a date venue`);
  for (const k of ['itemLoves', 'itemHates']) for (const v of c.gifts?.[k] || []) if (!item[v]) err(`${c.id}: gifts.${k} unknown item ${v}`);
  for (const f of c.facts || []) if (!tiers.includes(f.tier)) err(`${c.id}: fact tier ${f.tier} unknown`);
  if (!posesOf[c.id].has('neutral')) err(`${c.id}: needs a 'neutral' pose`);
  for (const p of c.poses) if (p.fallback && !posesOf[c.id].has(p.fallback)) err(`${c.id}: pose ${p.id} falls back to unknown pose ${p.fallback}`);
}
const ids = Object.keys(chars);
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
  const k1 = `${ids[i]}|${ids[j]}`, k2 = `${ids[j]}|${ids[i]}`;
  if (!rel.pairs[k1] && !rel.pairs[k2]) err(`relationships.json: missing pair ${k1}`);
}

// ---- dialogue ----
const COND = new Set(['char', 'any', 'not', 'met', 'tierMin', 'tierMax', 'affMin', 'affMax', 'status', 'statusNot', 'jealousyMin', 'polyMin', 'polyOK', 'exclusive', 'knows', 'flag', 'notFlag', 'stat', 'statMax', 'moneyMin', 'slot', 'weekday', 'weekend', 'location', 'dayMin', 'dayMax', 'item', 'outfitTag', 'unlock', 'comfortMin', 'job', 'jobLevel', 'partnersMin', 'partnersMax', 'dating', 'notDating', 'seen', 'notSeen', 'venue', 'result', 'harmonyMin', 'chance', 'var', 'varMax', 'unseenDays', 'away', 'giftItem', 'pastVar', 'polyHealthy']);
const FX = new Set(['aff', 'jealousy', 'poly', 'harmony', 'stat', 'money', 'energy', 'flag', 'unflag', 'item', 'met', 'status', 'breakup', 'polyOK', 'forget', 'exclusive', 'queue', 'move', 'time', 'perf', 'chance', 'note', 'add', 'set', 'away', 'ending', 'setDay', 'atLeast', 'atMost', 'tell']);
const POOLS = new Set(['intro', 'talk', 'event', 'flirt_success', 'flirt_fail', 'gift_love', 'gift_like', 'gift_neutral', 'gift_dislike', 'gift_hate', 'date', 'askout_accept', 'askout_reject', 'poly_talk', 'confront', 'jealous', 'exclusive', 'breakup', 'hired', 'promotion', 'auto', 'none', 'witness', 'sabotage', 'left_out', 'bedtime']);
const sceneIds = new Set();
const cgs = {}; const endings = new Set();
const posesUsed = {}; // id -> Set

function checkCond(c, where) {
  if (!c) return;
  if (Array.isArray(c)) return c.forEach(x => checkCond(x, where));
  for (const [k, v] of Object.entries(c)) {
    if (!COND.has(k)) err(`${where}: unknown condition '${k}'`);
    if ((k === 'tierMin' || k === 'tierMax') && !tiers.includes(v)) err(`${where}: unknown tier '${v}'`);
    if (k === 'stat' || k === 'statMax') for (const st of Object.keys(v)) if (!stats.includes(st)) err(`${where}: unknown stat '${st}'`);
    if (k === 'item') for (const i of [].concat(v)) if (!item[i]) err(`${where}: unknown item '${i}'`);
    if (k === 'location' || k === 'venue') for (const l of [].concat(v)) if (!loc[l]) err(`${where}: unknown location '${l}'`);
    if (k === 'any') v.forEach(x => checkCond(x, where));
    if (k === 'not') checkCond(v, where);
  }
}
function checkFx(fx, where) {
  if (!fx) return;
  for (const [k, v] of Object.entries(fx)) {
    if (!FX.has(k)) err(`${where}: unknown effect '${k}'`);
    if (k === 'stat') for (const st of Object.keys(v)) if (!stats.includes(st)) err(`${where}: unknown stat '${st}'`);
    if (k === 'item') for (const i of Object.keys(v)) if (!item[i]) err(`${where}: unknown item '${i}'`);
    if (k === 'chance') checkFx(v.fx, where);
    if (k === 'ending' && (!v.id || !v.title || !['good', 'bad', 'neutral'].includes(v.kind))) err(`${where}: ending needs id, title, kind good|bad|neutral`);
  }
}
const usePose = (id, pose, where) => {
  if (!id || id === 'narr' || id === 'mc' || id.startsWith('$')) return;
  if (!anyone.has(id)) return err(`${where}: unknown speaker '${id}'`);
  if (!posesOf[id].has(pose)) err(`${where}: ${id} has no pose '${pose}' (add it to their pose list or fix the typo)`);
  (posesUsed[id] ??= new Set()).add(pose);
};

for (const f of index.dialogue) {
  const file = rd(`data/dialogue/${f}.json`);
  const fileOwner = file.character;
  if (!anyone.has(fileOwner) && !fileOwner.startsWith('_')) err(`data/dialogue/${f}.json: unknown "character" ${fileOwner}`);
  for (const sc of file.scenes || []) {
    const owner = sc.for || fileOwner;
    if (sc.for && !anyone.has(sc.for)) err(`${f}.json › ${sc.id}: "for" unknown character ${sc.for}`);
    for (const x of [].concat(sc.with || [])) if (!chars[x]) err(`${f}.json › ${sc.id}: "with" unknown character ${x}`);
    if (sc.queueWhen !== undefined) checkCond(sc.queueWhen, `${f}.json › ${sc.id} queueWhen`);
    const where = `${f}.json › ${sc.id}`;
    if (!sc.id) { err(`${f}.json: scene without id`); continue; }
    if (sceneIds.has(sc.id)) err(`${where}: duplicate scene id`);
    sceneIds.add(sc.id);
    for (const p of [].concat(sc.pool || 'none')) if (!POOLS.has(p)) warn(`${where}: custom pool '${p}' (fine if code uses it)`);
    checkCond(sc.when, where); checkFx(sc.fx, where);
    if (sc.recover) { checkFx(sc.recover.fx, where + ' (recover)'); if (typeof sc.recover.hint !== 'string') err(`${where}: recover needs a hint`); }
    const labels = new Set((sc.script || []).filter(s => s && s.label).map(s => s.label));
    const jumpOk = (l, w) => { if (l && l !== 'end' && !labels.has(l)) err(`${w}: jumps to missing label '${l}'`); };
    (sc.script || []).forEach((st, i) => {
      const w = `${where} step ${i + 1}`;
      if (typeof st === 'string') return;
      const known = ['say', 'who', 'pose', 'style', 'fx', 'choice', 'label', 'go', 'if', 'else', 'end', 'check', 'pass', 'fail', 'show', 'bg', 'cg'];
      for (const k of Object.keys(st)) if (!known.includes(k)) err(`${w}: unknown step key '${k}'`);
      if (st.say !== undefined && typeof st.say !== 'string') err(`${w}: "say" must be text`);
      // Visual directives may share a step with text/effects (they run first), but show+say with a pose is ambiguous.
      if (st.show !== undefined && st.say !== undefined && st.pose) warn(`${w}: "show" and "say" in one step: the pose applies to both; split them if you meant different poses`);
      if ((st.bg !== undefined || st.cg !== undefined || st.show !== undefined) && (st.choice || st.check)) err(`${w}: put show/bg/cg in its own step before a choice or check`);
      if (st.choice) {
        const open = st.choice.filter(o => !o.if && !o.req);
        if (!open.length) warn(`${w}: every option is conditional; if none apply the game falls back to a plain "Continue". Add an always-available option.`);
      }
      if (st.choice) st.choice.forEach((o, j) => { if (typeof o.text !== 'string') err(`${w} choice ${j + 1}: "text" must be text`); });
      if (st.say !== undefined) {
        const who = st.who ?? (owner.startsWith('_') ? '$char' : owner);
        if (st.pose) usePose(who, st.pose, w);
        checkFx(st.fx, w);
      }
      if (st.show && st.pose) usePose(st.show, st.pose, w);
      if (st.bg && !loc[st.bg] && !scenery[st.bg]) err(`${w}: unknown background location '${st.bg}'`);
      if (st.cg) (cgs[st.cg] ??= []).push(sc.id);
      if (st.fx?.ending) endings.add(st.fx.ending.id);
      if (st.if !== undefined) { checkCond(st.if, w); jumpOk(st.go, w); jumpOk(st.else, w); }
      else if (st.go !== undefined) jumpOk(st.go, w);
      if (st.check) { jumpOk(st.pass, w); jumpOk(st.fail, w); }
      if (st.fx && st.say === undefined) checkFx(st.fx, w);
      if (st.choice) st.choice.forEach(o => { if (o.fx?.ending) endings.add(o.fx.ending.id); });
      if (st.choice) st.choice.forEach((o, j) => { const cw = `${w} choice ${j + 1}`; checkCond(o.if, cw); checkCond(o.req, cw); checkFx(o.fx, cw); jumpOk(o.go, cw); if (!o.text) err(`${cw}: missing text`); });
    });
    // Text variants ({"if": X, "go": L} … {"go": "L_done"} {"label": L} … {"label": "L_done"}) must apply the same
    // effects on both sides, or one world state silently loses rewards. Put shared effects after L_done.
    const S = sc.script || [], at = l => S.findIndex(x => x && x.label === l);
    S.forEach((st, i) => {
      if (!st || st.if === undefined || !st.go || st.else) return;
      const a = at(st.go), b = at(st.go + '_done');
      if (a < 0 || b < a || S[a - 1]?.go !== st.go + '_done') return;
      const fxOf = arr => JSON.stringify(arr.filter(x => x && x.fx).map(x => x.fx));
      if (fxOf(S.slice(i + 1, a - 1)) !== fxOf(S.slice(a + 1, b))) err(`${where} step ${i + 1}: text variant '${st.go}' applies different effects than the default text; move shared effects after '${st.go}_done'`);
    });
  }
}
// character data hooks
for (const c of Object.values(chars)) {
  for (const r of [].concat(c.daily || [], c.onWitness || [], c.follows || [], c.meters || [], c.journal || [])) { checkCond(r.when || r.hiddenUntil, `${c.id} hooks`); checkFx(r.fx, `${c.id} hooks`); }
}

// ---- art manifest ----
const exists = p => fs.existsSync(path.join(ROOT, p));
const tick = p => (exists(p) ? '✅' : '⬜');
const manifest = { characters: {}, npcs: {}, backgrounds: [], items: [], ui: [] };
let md = `# Art Manifest\n\n_Auto-generated by \`node tools/check.mjs\`. Don't edit by hand; edit the data files and re-run._\n\nSee **docs/ART_STYLE.md** for sizes, formats and style rules. ✅ = file exists in the repo, ⬜ = still needed.\n\n`;
let have = 0, total = 0;
const count = p => { total++; if (exists(p)) have++; return tick(p); };

md += `## Romanceable characters\n\nPortraits: \`art/characters/<id>/<pose>.png\`: transparent PNG, 1024×1536, same framing for every pose.\n\n`;
for (const c of Object.values(chars)) {
  manifest.characters[c.id] = c.poses.map(p => `art/characters/${c.id}/${p.id}.png`);
  md += `### ${c.name} (\`${c.id}\`): ${c.trope}\n\n**Look:** ${c.look}\n\n| Pose | File | Description |\n|---|---|---|\n`;
  for (const p of c.poses) { const f = `art/characters/${c.id}/${p.id}.png`; md += `| ${count(f)} ${p.id} | \`${f}\` | ${p.desc}${p.fallback ? ` _(until drawn, the game shows \`${p.fallback}\`)_` : ''} |\n`; }
  md += '\n';
}
md += `## Side characters (NPCs)\n\nPortraits: \`art/npcs/<id>/<pose>.png\`: same specs as main characters.\n\n`;
for (const n of npcs) {
  manifest.npcs[n.id] = n.poses.map(p => `art/npcs/${n.id}/${p}.png`);
  md += `### ${n.name} (\`${n.id}\`): ${n.role}\n\n**Look:** ${n.look}\n\n${n.poses.map(p => { const f = `art/npcs/${n.id}/${p}.png`; return `- ${count(f)} \`${f}\``; }).join('\n')}\n\n`;
}
md += `## Backgrounds\n\n\`art/backgrounds/<location>_<day|night>.jpg\`: 1290×2796 portrait JPG (iPhone Pro Max size; it is cropped to fit smaller phones). Keep the important stuff in the middle 70%. "Night" is used for Evening and Night time slots.\n\n| Location | Day | Night | Description |\n|---|---|---|---|\n`;
for (const l of [...locations, ...Object.values(scenery)]) {
  const d = `art/backgrounds/${l.id}_day.jpg`, n = `art/backgrounds/${l.id}_night.jpg`;
  manifest.backgrounds.push(d, n);
  md += `| **${l.name}** (\`${l.id}\`) | ${count(d)} \`${d}\` | ${count(n)} \`${n}\` | ${l.desc} |\n`;
}
md += `\n## Items\n\n\`art/items/<id>.png\`: 256×256 transparent PNG icon.\n\n| Item | File | Type | Description |\n|---|---|---|---|\n`;
for (const i of itemsFile.items) { const f = `art/items/${i.id}.png`; manifest.items.push(f); md += `| ${count(f)} ${i.name} | \`${f}\` | ${i.type} | ${i.desc} |\n`; }
const ui = [['art/ui/logo.png', 'Game logo "PNW Hearts", transparent PNG, ~1200×600'], ['art/ui/title_bg.jpg', 'Title screen background, 1290×2796 portrait: Echo Bay at dusk, redwoods, sea stacks, lighthouse'], ['art/ui/app_icon.png', 'iOS home-screen icon, 1024×1024, no transparency, no rounded corners (iOS rounds them)']];
md += `\n## UI\n\n${ui.map(([f, d]) => { manifest.ui.push(f); return `- ${count(f)} \`${f}\`: ${d}`; }).join('\n')}\n`;
md += `\n## CG event images\n\n\`art/cg/<id>.jpg\`: full-screen 1290×2796 illustrations for big story moments. The scene they appear in is listed so you can read the context.\n\n| CG | File | Description | Used in scene(s) |\n|---|---|---|---|\n`;
manifest.cg = [];
for (const [id, scs] of Object.entries(cgs)) { const f = `art/cg/${id}.jpg`; manifest.cg.push(f); if (!cgDesc[id]) err(`CG '${id}' has no description in data/cg.json`); md += `| ${count(f)} ${id} | \`${f}\` | ${cgDesc[id] || ''} | ${[...new Set(scs)].join(', ')} |\n`; }
md = md.replace('✅ = file exists', `**Progress: ${have}/${total} files.** ✅ = file exists`);
fs.writeFileSync(path.join(ROOT, 'docs/ART_MANIFEST.md'), md);
{ let bytes = 0; const walk = v => (Array.isArray(v) ? v.forEach(walk) : v && typeof v === 'object' ? Object.values(v).forEach(walk) : typeof v === 'string' && exists(v) && (bytes += fs.statSync(path.join(ROOT, v)).size)); walk(manifest); manifest.bytes = bytes; }
fs.writeFileSync(path.join(ROOT, 'art/manifest.json'), JSON.stringify(manifest, null, 2));

// ---- character bible (generated) ----
{
  const pk = (a, b) => rel.pairs[`${a}|${b}`] || rel.pairs[`${b}|${a}`];
  let b = `# Character Bible\n\n_Auto-generated from \`data/characters/*.json\`, \`data/npcs.json\` and \`data/relationships.json\` by \`node tools/check.mjs\`. Edit those files, not this one._\n\n`;
  b += `## Romanceable cast at a glance\n\n| | Trope | Age | Poly difficulty | Jealousy | Where to find them |\n|---|---|---|---|---|---|\n`;
  for (const c of Object.values(chars)) b += `| **${c.short}** | ${c.trope} | ${c.age} | ${c.poly.difficulty}/100 | ×${c.jealousyMultiplier ?? 1} | ${c.schedule.notes || ''} |\n`;
  b += `\n## Polyamory compatibility matrix\n\nAffinity from -50 (enemies) to +50 (inseparable). Low affinity between partners makes poly acceptance harder and jealousy grow faster. Players can raise it through group scenes (the \`harmony\` effect).\n\n| | ${ids.map(i => chars[i].short).join(' | ')} |\n|---|${ids.map(() => '---').join('|')}|\n`;
  for (const a of ids) b += `| **${chars[a].short}** | ${ids.map(x => (x === a ? '—' : (v => (v > 0 ? '+' : '') + v)(pk(a, x).affinity))).join(' | ')} |\n`;
  b += `\n### Every pairing\n\n`;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const p = pk(ids[i], ids[j]);
    b += `**${chars[ids[i]].short} × ${chars[ids[j]].short}** (${p.affinity > 0 ? '+' : ''}${p.affinity}): ${p.summary}\n*As a polycule:* ${p.polyNote}\n\n`;
  }
  for (const c of Object.values(chars)) {
    b += `---\n\n## ${c.name}: ${c.trope}\n\n*${c.tagline}*\n\n- **Age / pronouns:** ${c.age}, ${c.pronouns}\n- **Theme color:** \`${c.color}\`\n\n**Look.** ${c.look}\n\n**Personality.** ${c.personality}\n\n**Background.** ${c.background}\n\n**Story arc.** ${c.arc}\n\n`;
    b += `**Polyamory (difficulty ${c.poly.difficulty}).** ${c.poly.summary} ${c.poly.notes}\n\n`;
    b += `**Gifts.** Loves: ${c.gifts.loves.join(', ')}${c.gifts.itemLoves?.length ? ' + ' + c.gifts.itemLoves.map(i => item[i].name).join(', ') : ''}. Likes: ${c.gifts.likes.join(', ')}. Dislikes: ${c.gifts.dislikes.join(', ') || '—'}. Hates: ${[...c.gifts.hates, ...(c.gifts.itemHates || []).map(i => item[i].name)].join(', ') || '—'}. ${c.gifts.notes || ''}\n\n`;
    b += `**Dates.** Loves ${c.dates.loves.map(v => loc[v].name).join(', ')}; likes ${c.dates.likes.map(v => loc[v].name).join(', ')}; dislikes ${c.dates.dislikes.map(v => loc[v].name).join(', ') || '—'}.\n\n`;
    b += `**Schedule.** Weekdays: ${c.schedule.weekday.map((v, i) => `${config.slots[i]} ${v ? loc[v].name : '—'}`).join(' · ')}. Weekends: ${c.schedule.weekend.map((v, i) => `${config.slots[i]} ${v ? loc[v].name : '—'}`).join(' · ')}.\n\n`;
    b += `**Unlockable facts.**\n${c.facts.map(f => `- *${f.tier}:* ${f.text}`).join('\n')}\n\n**Poses (${c.poses.length}).** ${c.poses.map(p => `\`${p.id}\``).join(', ')}\n\n`;
  }
  b += `---\n\n## Side characters\n\n${npcs.map(n => `**${n.name}** (${n.role}). ${n.personality} *Look:* ${n.look}`).join('\n\n')}\n`;
  fs.writeFileSync(path.join(ROOT, 'docs/CHARACTERS.md'), b);
}

// ---- generated counts (README route row) ----
{
  const perChar = {};
  for (const f of index.dialogue) {
    const key = f.split('_')[0];
    if (!chars[key]) continue;
    const file = rd(`data/dialogue/${f}.json`);
    perChar[key] = (perChar[key] || 0) + (file.scenes || []).length;
  }
  const endBy = {};
  const allEnd = new Map();
  for (const f of index.dialogue) for (const sc of rd(`data/dialogue/${f}.json`).scenes || []) {
    const grab = fx => { for (const x of [].concat(fx || [])) if (x?.ending) allEnd.set(x.ending.id, x.ending.char); };
    grab(sc.fx); for (const st of sc.script || []) if (st && typeof st === 'object') { grab(st.fx); (st.choice || []).forEach(o => grab(o.fx)); }
  }
  for (const [, ch] of allEnd) endBy[ch] = (endBy[ch] || 0) + 1;
  const shared = rd('data/index.json').dialogue.filter(f => f.startsWith('_')).reduce((t, f) => t + (rd(`data/dialogue/${f}.json`).scenes || []).length, 0);
  const row = `| Character routes | ${Object.keys(chars).map(id => `${chars[id].short} ✅ (${perChar[id] || 0} scenes, ${endBy[id] || 0} endings)`).join(' · ')}. Totals: ${sceneIds.size} scenes (${shared} shared), ${allEnd.size} endings. _Counts generated by tools/check.mjs._ |`;
  const readme = path.join(ROOT, 'README.md');
  const txt = fs.readFileSync(readme, 'utf8');
  const next = txt.replace(/^\| Character routes \|.*$/m, row);
  if (next !== txt) fs.writeFileSync(readme, next);
}

// ---- art QA: real image dimensions, alpha and file size ----
const STRICT = process.argv.includes('--strict');
let artIssues = 0;
const artFiles = [...Object.values(manifest.characters).flat(), ...Object.values(manifest.npcs).flat(), ...manifest.backgrounds, ...manifest.items, ...manifest.cg];
for (const f of artFiles) {
  if (!exists(f)) continue;
  const spec = specFor(f); if (!spec) continue;
  const info = imageInfo(path.join(ROOT, f));
  const probs = [];
  if (!info) probs.push('unreadable image');
  else {
    if (info.w !== spec.w || info.h !== spec.h) probs.push(`${info.w}×${info.h}, expected ${spec.w}×${spec.h}`);
    if (spec.alpha && !info.alpha) probs.push('no transparency');
    if (info.bytes > spec.max) probs.push(`${(info.bytes / 1e6).toFixed(2)} MB, max ${(spec.max / 1e6).toFixed(2)} MB`);
  }
  if (probs.length) { artIssues++; warn(`art ${f}: ${probs.join('; ')}`); }
}
// Release mode: decode every pixel, check signatures, transparency, casing and the UI assets the app shell links to.
if (STRICT) {
  const ui = ['art/ui/app_icon.png'];
  for (const f of [...artFiles, ...ui]) {
    const abs = path.join(ROOT, f);
    if (!fs.existsSync(abs)) { if (ui.includes(f)) err(`art ${f}: missing (needed by index.html and manifest.webmanifest)`); continue; }
    if (!exactCase(ROOT, f)) { err(`art ${f}: file name casing doesn't match exactly (works on a Mac, 404s on GitHub Pages)`); continue; }
    for (const p of await strictCheck(abs, f)) err(`art ${f}: ${p}`);
  }
  // files that differ from a manifest path only by case, or by extension
  const want = new Set(artFiles.map(f => f.toLowerCase()));
  const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
  for (const f of walk('art')) {
    if (f.endsWith('.json') || f.endsWith('.md') || f.startsWith('art/ui/')) continue;
    if (!artFiles.includes(f) && want.has(f.toLowerCase())) err(`art ${f}: wrong casing; the manifest expects a different spelling`);
  }
  console.log(`Strict art QA: ${artFiles.filter(exists).length} files decoded.`);
}

// ---- offline cache manifest: list the app shell + data and stamp a version from their contents ----
{
  const crypto = await import('node:crypto');
  const core = ['./', 'index.html', 'manifest.webmanifest', 'css/theme.css', 'css/main.css',
    ...fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => `js/${f}`),
    ...['engine', 'ui'].flatMap(d => fs.readdirSync(path.join(ROOT, 'js', d)).filter(f => f.endsWith('.js')).map(f => `js/${d}/${f}`)),
    ...fs.readdirSync(path.join(ROOT, 'data')).filter(f => f.endsWith('.json')).map(f => `data/${f}`),
    ...index.characters.map(id => `data/characters/${id}.json`), ...index.dialogue.map(f => `data/dialogue/${f}.json`)];
  const h = crypto.createHash('sha256');
  for (const f of core) if (f !== './') h.update(fs.readFileSync(path.join(ROOT, f)));
  const version = h.digest('hex').slice(0, 12);
  const swPath = path.join(ROOT, 'sw.js');
  if (fs.existsSync(swPath)) {
    const sw = fs.readFileSync(swPath, 'utf8');
    const next = sw.replace(/const VERSION = '.*?';/, `const VERSION = '${version}';`).replace(/const CORE = \[[\s\S]*?\];/, `const CORE = ${JSON.stringify(core, null, 2)};`);
    if (next !== sw) fs.writeFileSync(swPath, next);
  }
}

// ---- report ----
for (const [id, set] of Object.entries(posesUsed)) for (const p of posesOf[id]) if (!set.has(p)) {/* unused poses are fine */}
console.log(`Scenes: ${sceneIds.size} · Endings: ${endings.size} · Art: ${have}/${total} files present (${artIssues} with size/format issues)`);
warnings.forEach(w => console.log('⚠️  ' + w));
errors.forEach(e => console.log('❌ ' + e));
console.log(errors.length ? `\n${errors.length} error(s).` : '\nAll data valid ✓');
process.exit(errors.length ? 1 : 0);
