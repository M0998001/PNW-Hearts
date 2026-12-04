// Loads every JSON data file and builds lookup tables.
// Everything content-related lives in /data so writers never need to touch code.

export const D = {
  config: null,
  stats: [],
  locations: [], loc: {},
  activities: [], act: {},
  jobs: [], job: {},
  items: [], item: {}, furnitureSlots: [],
  chars: {},          // romanceable characters by id
  romanceIds: [],
  npcs: {},           // non-romanceable characters by id
  pairs: {},          // relationship matrix, key "a|b" (sorted lookup via pairKey)
  scenes: {},         // every dialogue scene by id
  pools: {},          // pools[ownerId][poolName] = [scene, ...]
  endings: [],        // every distinct ending declared anywhere: { id, title, kind, char }
  cg: {},             // CG illustrations by id: description (data/cg.json)
  guide: [],          // beginner's guide sections (data/guide.json)
  warnings: null,     // content notes (data/content_warnings.json)
  endingScenes: {},   // ending id -> scene ids that can trigger it
};

async function getJSON(path, tries = 3) {
  let res;
  for (let i = 0; i < tries; i++) {
    try { res = await fetch(path, { cache: 'no-cache' }); if (res.ok) break; }
    catch (e) { if (i === tries - 1) throw new Error(`Could not reach ${path}. Check your connection and try again.`); }
    await new Promise(r => setTimeout(r, 400 * (i + 1))); // short back-off before retrying a flaky connection
  }
  if (!res?.ok) throw new Error(`Could not load ${path} (${res?.status ?? 'offline'})`);
  try { return await res.json(); }
  catch (e) { throw new Error(`Bad JSON in ${path}: ${e.message}`); }
}

export async function loadData(base = 'data/') {
  const index = await getJSON(base + 'index.json');
  const [config, stats, locations, activities, jobs, items, npcs, rel, cg, guide, warnings] = await Promise.all([
    getJSON(base + 'config.json'), getJSON(base + 'stats.json'), getJSON(base + 'locations.json'),
    getJSON(base + 'activities.json'), getJSON(base + 'jobs.json'), getJSON(base + 'items.json'),
    getJSON(base + 'npcs.json'), getJSON(base + 'relationships.json'), getJSON(base + 'cg.json'),
    getJSON(base + 'guide.json'), getJSON(base + 'content_warnings.json'),
  ]);
  D.guide = guide.sections || [];
  D.warnings = warnings;
  D.cg = cg.cg || {};
  D.config = config;
  D.stats = stats;
  D.locations = locations; locations.forEach(l => (D.loc[l.id] = l));
  D.activities = activities; activities.forEach(a => (D.act[a.id] = a));
  D.jobs = jobs; jobs.forEach(j => (D.job[j.id] = j));
  D.items = items.items; D.furnitureSlots = items.furnitureSlots;
  D.items.forEach(i => (D.item[i.id] = i));
  npcs.forEach(n => (D.npcs[n.id] = { ...n, romance: false, poses: n.poses.map(p => (typeof p === 'string' ? { id: p } : p)) }));

  const chars = await Promise.all(index.characters.map(id => getJSON(`${base}characters/${id}.json`)));
  chars.forEach(c => { D.chars[c.id] = c; });
  D.romanceIds = chars.map(c => c.id);

  for (const [k, v] of Object.entries(rel.pairs)) {
    const [a, b] = k.split('|');
    D.pairs[pairKey(a, b)] = v;
  }

  const dlg = await Promise.all(index.dialogue.map(f => getJSON(`${base}dialogue/${f}.json`)));
  dlg.forEach(file => {
    for (const sc of file.scenes || []) {
      const owner = sc.for || file.character;
      sc.owner = owner;
      // other characters who must be physically present: the author of a crossover ("for"), plus any listed in "with"
      sc.needs = [...new Set([...(sc.for && D.chars[file.character] ? [file.character] : []), ...[].concat(sc.with || [])])].filter(x => x !== owner);
      if (D.scenes[sc.id]) console.warn('Duplicate scene id', sc.id);
      D.scenes[sc.id] = sc;
      const pools = Array.isArray(sc.pool) ? sc.pool : [sc.pool || 'none'];
      for (const p of pools) {
        D.pools[owner] ??= {};
        (D.pools[owner][p] ??= []).push(sc);
      }
    }
  });

  // Collect every ending (they live in fx.ending on steps and choices). Shared endings count once.
  const seenEnd = new Set();
  const scanFx = (fx, sc) => {
    for (const f of [].concat(fx || [])) {
      if (!f?.ending) continue;
      const list = (D.endingScenes[f.ending.id] ??= []); if (!list.includes(sc.id)) list.push(sc.id);
      if (!seenEnd.has(f.ending.id)) { seenEnd.add(f.ending.id); D.endings.push({ id: f.ending.id, title: f.ending.title, kind: f.ending.kind, char: f.ending.char }); }
    }
  };
  for (const sc of Object.values(D.scenes)) {
    scanFx(sc.fx, sc);
    for (const st of sc.script || []) { if (st && typeof st === 'object') { scanFx(st.fx, sc); (st.choice || []).forEach(o => scanFx(o.fx, sc)); } }
  }
  return D;
}

export const pairKey = (a, b) => [a, b].sort().join('|');

// Any character (romance or NPC) by id
export const who = id => D.chars[id] || D.npcs[id] || null;
