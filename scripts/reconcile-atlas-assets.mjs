// reconcile-atlas-assets.mjs — scan asset dirs vs 112-asset target families.
// Families: ATLAS-REF 4, ANA 12, MIC 16, DEV 12, PHY 14, DIA 16, PBR 26, other 12 = 112.
// Generation order: ANA cutaways first; DEV+PHY plates in REF style;
// MIC+DIA real photography/micrographs only (no AI); PBR procedural/baked.
// Usage: node scripts/reconcile-atlas-assets.mjs [--json out.json] [extraDir...]
import { readdirSync, statSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, basename } from 'node:path';
export const FAMILIES = { 'ATLAS-REF':4, ANA:12, MIC:16, DEV:12, PHY:14, DIA:16, PBR:26, OTHER:12 };
export const ALIASES = { 'THC-ENC':'DIA', 'THC-C005':'DIA', 'THC-TOPIC':'OTHER' };
const root = new URL('..', import.meta.url).pathname;
const scanDirs = ['site/public-route-patch/atlas/assets','site/public-route-patch/atlas/data'];
function walk(dir, out=[]) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
export function classify(name) {
  const n = basename(name).toUpperCase();
  for (const [alias, fam] of Object.entries(ALIASES)) if (n.startsWith(alias)) return fam;
  for (const fam of Object.keys(FAMILIES)) if (n.includes(fam)) return fam;
  if (/\.(JPG|JPEG|PNG|WEBP|SVG)$/.test(n)) return 'OTHER';
  return null;
}
export function reconcile(extraFiles = []) {
  const files = [...scanDirs.flatMap(d => walk(join(root, d))), ...extraFiles];
  const manifestPath = join(root, 'site/public-route-patch/atlas/assets/atlas-visual-manifest-v1.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath,'utf8')) : {slots:[]};
  const report = { generatedAt: new Date().toISOString(), target: 112, families: {}, duplicates: [] };
  const seen = new Map();
  for (const [fam, target] of Object.entries(FAMILIES)) {
    const found = files.filter(f => classify(f) === fam && /\.(jpe?g|png|webp|svg|b64)$/i.test(f));
    // REF covered = approved+enabled manifest slots with payload present
    const covered = fam === 'ATLAS-REF'
      ? manifest.slots.filter(s => s.approvalStatus==='approved' && s.enabled).length
      : new Set(found.map(f => basename(f).replace(/\.b64$/i,''))).size;
    report.families[fam] = { target, covered: Math.min(covered, target),
      pending: Math.max(0, target - covered), missing: Math.max(0, target - covered),
      files: found.map(f => f.replace(root,'')) };
    for (const f of found) {
      const key = basename(f).toLowerCase();
      if (seen.has(key)) report.duplicates.push({ file: key, paths: [seen.get(key), f.replace(root,'')] });
      else seen.set(key, f.replace(root,''));
    }
  }
  report.totals = { covered: Object.values(report.families).reduce((a,f)=>a+f.covered,0),
    pending: Object.values(report.families).reduce((a,f)=>a+f.pending,0) };
  report.generationOrder = ['ANA cutaways (await Donald batch pick)','DEV+PHY plates in REF style',
    'MIC+DIA real photography/micrographs only — no AI','PBR 26 procedural/baked into material library (batch08)'];
  return report;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const ji = args.indexOf('--json');
  const extra = args.filter((a,i) => a !== '--json' && i !== ji+1).flatMap(d => walk(d));
  const report = reconcile(extra);
  for (const [fam,f] of Object.entries(report.families))
    console.log(`${fam}: covered ${f.covered}/${f.target} pending ${f.pending}`);
  console.log(`TOTAL covered ${report.totals.covered}/112 pending ${report.totals.pending} duplicates ${report.duplicates.length}`);
  if (ji >= 0) { writeFileSync(args[ji+1], JSON.stringify(report,null,2)); console.log('wrote', args[ji+1]); }
}
