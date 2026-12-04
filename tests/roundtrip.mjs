// Shared by tests and tools/stress.mjs: does a valid game survive save -> load unchanged?
import { ST } from './harness.mjs';

/** Fields migrate() may legitimately change on a valid save (documented normalization). */
export const NORMALIZED = new Set(['pendingEnding']); // a save is never taken mid-ending

/** First paths where a and b differ (deep), e.g. ["chars.bree.knows[1]: \"wren\" -> undefined"]. */
export function diffPaths(a, b, path = '', out = [], max = 12) {
  if (out.length >= max) return out;
  if (Object.is(a, b)) return out;
  const ta = Array.isArray(a) ? 'array' : typeof a, tb = Array.isArray(b) ? 'array' : typeof b;
  if (ta !== tb || a === null || b === null || ta !== 'object' && ta !== 'array') {
    out.push(`${path || '(root)'}: ${JSON.stringify(a)?.slice(0, 60)} -> ${JSON.stringify(b)?.slice(0, 60)}`); return out;
  }
  if (ta === 'array') { for (let i = 0; i < Math.max(a.length, b.length); i++) diffPaths(a[i], b[i], `${path}[${i}]`, out, max); return out; }
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!path && NORMALIZED.has(k)) continue;
    diffPaths(a[k], b[k], path ? `${path}.${k}` : k, out, max);
  }
  return out;
}

/** Save -> JSON -> load (migrate). Returns the list of changed paths (empty = equivalent). */
export function roundTrip(state) {
  const before = JSON.parse(JSON.stringify(state));
  const after = ST.migrate(JSON.parse(JSON.stringify(state)));
  return diffPaths(before, JSON.parse(JSON.stringify(after)));
}
