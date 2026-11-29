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
};

async function getJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  try { return await res.json(); }
  catch (e) { throw new Error(`Bad JSON in ${path}: ${e.message}`); }
}

export async function loadData(base = 'data/') {
  const index = await getJSON(base + 'index.json');
  const [config, stats, locations, activities, jobs, items, npcs, rel] = await Promise.all([
    getJSON(base + 'config.json'), getJSON(base + 'stats.json'), getJSON(base + 'locations.json'),
    getJSON(base + 'activities.json'), getJSON(base + 'jobs.json'), getJSON(base + 'items.json'),
    getJSON(base + 'npcs.json'), getJSON(base + 'relationships.json'),
  ]);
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
      if (D.scenes[sc.id]) console.warn('Duplicate scene id', sc.id);
      D.scenes[sc.id] = sc;
      const pools = Array.isArray(sc.pool) ? sc.pool : [sc.pool || 'none'];
      for (const p of pools) {
        D.pools[owner] ??= {};
        (D.pools[owner][p] ??= []).push(sc);
      }
    }
  });
  return D;
}

export const pairKey = (a, b) => [a, b].sort().join('|');

// Any character (romance or NPC) by id
export const who = id => D.chars[id] || D.npcs[id] || null;
