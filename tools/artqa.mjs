// Art QA used by tools/check.mjs.
//  - imageInfo(): fast header read (dimensions, alpha channel, bytes). Used on every run.
//  - strictCheck(): release mode (`node tools/check.mjs --strict`). Fully decodes pixels with sharp,
//    checks the signature matches the extension, real transparency, byte caps and exact file-name casing.
// Visual framing and likeness stay manual review items.
import fs from 'node:fs';
import path from 'node:path';

export const SPEC = [
  [/^art\/(characters|npcs)\//, { w: 1024, h: 1536, alpha: true, max: 1.5e6, minClear: 0.08 }],
  [/^art\/backgrounds\//, { w: 1290, h: 2796, max: 7e5 }],
  [/^art\/cg\//, { w: 1290, h: 2796, max: 1e6 }],
  [/^art\/items\//, { w: 256, h: 256, alpha: true, max: 2e5, minClear: 0.05 }],
  [/^art\/ui\/app_icon\.png$/, { w: 1024, h: 1024, max: 1.5e6, opaque: true }],
  [/^art\/ui\/logo\.png$/, { w: 1200, h: 600, alpha: true, max: 1.5e6, minClear: 0.05 }],
  [/^art\/ui\/title_bg\.jpg$/, { w: 1290, h: 2796, max: 1.2e6 }],
];
export const specFor = rel => SPEC.find(([re]) => re.test(rel))?.[1] || null;

export function sniff(b) {
  if (b.length > 8 && b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return 'png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (b.length > 12 && b.toString('ascii', 4, 8) === 'ftyp') return 'heic';
  return null;
}

export function imageInfo(file) {
  const b = fs.readFileSync(file);
  const type = sniff(b);
  if (type === 'png' && b.length >= 26) return { type, w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 6 || b[25] === 4 || (b[25] === 3 && b.includes('tRNS')), bytes: b.length }; // palette PNGs carry alpha in a tRNS chunk
  if (type === 'jpg') {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { type, h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), alpha: false, bytes: b.length };
      i += 2 + len;
    }
  }
  return null;
}

/** True if the file exists with exactly this casing (macOS/iOS dev machines are case-insensitive; GitHub Pages is not). */
export function exactCase(root, rel) {
  let dir = root;
  for (const part of rel.split('/')) {
    let names; try { names = fs.readdirSync(dir); } catch { return false; }
    if (!names.includes(part)) return false;
    dir = path.join(dir, part);
  }
  return true;
}

let sharp = null;
export async function loadSharp() {
  if (sharp) return sharp;
  try { sharp = (await import('sharp')).default; } catch {
    try { const { createRequire } = await import('node:module'); sharp = createRequire(import.meta.url)('sharp'); } catch { throw new Error('strict art QA needs the "sharp" package (npm i -g sharp)'); }
  }
  return sharp;
}

/** Full release check of one file. Returns a list of problems (empty = OK). */
export async function strictCheck(file, rel, spec = specFor(rel)) {
  const probs = [];
  const b = fs.readFileSync(file);
  const type = sniff(b);
  const ext = path.extname(rel).slice(1).toLowerCase().replace('jpeg', 'jpg');
  if (!type) return ['not a PNG or JPEG file'];
  if (type !== ext) probs.push(`file is really ${type.toUpperCase()} but named .${ext}`);
  if (!['png', 'jpg'].includes(type)) probs.push(`${type.toUpperCase()} isn't supported by every iOS version: use PNG or JPEG`);
  const S = await loadSharp();
  let raw, info;
  try {
    ({ data: raw, info } = await S(b, { failOn: 'truncated' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }));
  } catch (e) { return [...probs, `can't be decoded (truncated or corrupt): ${String(e.message).split('\n')[0]}`]; }
  if (!spec) return probs;
  if (info.width !== spec.w || info.height !== spec.h) probs.push(`${info.width}×${info.height}, expected ${spec.w}×${spec.h}`);
  if (b.length > spec.max) probs.push(`${(b.length / 1e6).toFixed(2)} MB, max ${(spec.max / 1e6).toFixed(2)} MB`);
  if (spec.alpha || spec.opaque) {
    let clear = 0, partial = 0; const n = info.width * info.height;
    for (let i = 3; i < raw.length; i += 4) { if (raw[i] < 16) clear++; else if (raw[i] < 250) partial++; }
    if (spec.alpha && type !== 'png') probs.push('must be a PNG with a transparent background');
    else if (spec.alpha && clear / n < spec.minClear) probs.push(`background isn't transparent (${(100 * clear / n).toFixed(1)}% clear pixels, need ≥${spec.minClear * 100}%)`);
    if (spec.opaque && clear + partial > 0) probs.push('app icon must be fully opaque (iOS fills transparency with black)');
  }
  return probs;
}

/**
 * Release check of a whole art set: every required file must exist with exact casing, decode, and meet its spec.
 * `required`: manifest paths (game art + UI). Never skips silently: a missing file, a casing mismatch, a file
 * with no spec, or a decode that couldn't run (no sharp) is an error.
 * Returns { errors, required, present, decoded }.
 */
export async function strictArt(root, required) {
  const errors = [], uniq = [...new Set(required)];
  let present = 0, decoded = 0, S = null;
  try { S = await loadSharp(); } catch (e) { errors.push(`decode checks could not run: ${e.message}`); }
  for (const f of uniq) {
    const abs = path.join(root, f);
    if (!fs.existsSync(abs)) { errors.push(`${f}: missing`); continue; }
    if (!exactCase(root, f)) { errors.push(`${f}: file name casing doesn't match exactly (works on a Mac, 404s on GitHub Pages)`); continue; }
    present++;
    if (!specFor(f)) errors.push(`${f}: no size/format spec defined for this path`);
    if (!S) continue;
    const probs = await strictCheck(abs, f);
    if (!probs.some(p => /decoded|not a PNG/.test(p))) decoded++;
    for (const p of probs) errors.push(`${f}: ${p}`);
  }
  // files that differ from a required path only by case
  const want = new Set(uniq.map(f => f.toLowerCase()));
  const walk = d => { try { return fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`])); } catch { return []; } };
  for (const f of walk('art')) if (!uniq.includes(f) && want.has(f.toLowerCase())) errors.push(`${f}: wrong casing; the manifest expects a different spelling`);
  return { errors, required: uniq.length, present, decoded };
}
