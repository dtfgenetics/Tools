// verify-atlas-asset-integrity.mjs — companion verifier.
// Reads reconciliation JSON, checks PNG/JPEG/WebP signatures, manifest
// approval cross-check, 26 PBR texture slots.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
export const PBR_SLOTS = [
  ...['albedo','normal','roughness','ao'].map(m=>`leaf_upper_${m}`),
  ...['albedo','normal','roughness','ao'].map(m=>`leaf_lower_${m}`),
  ...['stem_epidermis','root_surface','floral_bract','stigma','seed_coat','trichome_gland']
    .flatMap(s=>['albedo','normal','roughness'].map(m=>`${s}_${m}`)),
]; // 4+4+18 = 26
export function signature(buf) {
  if (buf.length>=8 && buf[0]===0x89 && buf[1]===0x50 && buf[2]===0x4e && buf[3]===0x47) return 'png';
  if (buf.length>=3 && buf[0]===0xff && buf[1]===0xd8 && buf[2]===0xff) return 'jpeg';
  if (buf.length>=12 && buf.toString('ascii',0,4)==='RIFF' && buf.toString('ascii',8,12)==='WEBP') return 'webp';
  return null;
}
const root = new URL('..', import.meta.url).pathname;
export function verify(reportPath) {
  const errors=[], warnings=[];
  const report = reportPath && existsSync(reportPath) ? JSON.parse(readFileSync(reportPath,'utf8')) : null;
  if (!report) warnings.push('no reconciliation report supplied/found');
  const dir = `${root}site/public-route-patch/atlas/assets/`;
  const manifest = JSON.parse(readFileSync(`${dir}atlas-visual-manifest-v1.json`,'utf8'));
  let approved=0;
  for (const s of manifest.slots) {
    if (s.approvalStatus==='approved' && s.enabled) approved++;
    const buf = Buffer.from(readFileSync(`${dir}${s.payloadFile}`,'utf8'),'base64');
    if (signature(buf)!=='webp') errors.push(`${s.slotId}: payload is not WebP`);
    if (createHash('sha256').update(buf).digest('hex')!==s.sha256) errors.push(`${s.slotId}: sha256 mismatch`);
    if (buf.length!==s.bytes) errors.push(`${s.slotId}: bytes mismatch`);
    if (existsSync(`${dir}${s.fileName}`)) {
      const webp=readFileSync(`${dir}${s.fileName}`);
      if (signature(webp)!=='webp') errors.push(`${s.slotId}: materialized file not WebP`);
      if (createHash('sha256').update(webp).digest('hex')!==s.sha256) errors.push(`${s.slotId}: materialized sha256 mismatch`);
    } else warnings.push(`${s.slotId}: WebP not materialized in repo (payload only; binary push blocked)`);
  }
  // Superseded alternates: provenance only, must stay disabled; verify PNG
  // payload hash when present, warn (not error) when only the record exists.
  let superseded=0;
  for (const a of manifest.supersededAlternates ?? []) {
    superseded++;
    if (a.approvalStatus!=='superseded' || a.enabled!==false) errors.push(`${a.slotId}: alternate ${a.fileName} is not superseded+disabled`);
    if (existsSync(`${dir}${a.payloadFile}`)) {
      const buf = Buffer.from(readFileSync(`${dir}${a.payloadFile}`,'utf8'),'base64');
      if (signature(buf)!=='png') errors.push(`${a.slotId}: alternate payload is not PNG`);
      if (createHash('sha256').update(buf).digest('hex')!==a.sha256) errors.push(`${a.slotId}: alternate sha256 mismatch`);
    } else warnings.push(`${a.slotId}: alternate payload ${a.payloadFile} not in repo (record only)`);
  }
  const pbrPresent = PBR_SLOTS.filter(slot => existsSync(`${dir}pbr/${slot}.png`) || existsSync(`${dir}${slot}.png`));
  const result = { valid: errors.length===0, errors, warnings,
    manifest: { slots: manifest.slots.length, approvedEnabled: approved, supersededAlternates: superseded },
    pbr: { target: 26, present: pbrPresent.length, missing: PBR_SLOTS.filter(s=>!pbrPresent.includes(s)) },
    reconciliationTotals: report?.totals ?? null };
  return result;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const r = verify(process.argv[2]);
  console.log(JSON.stringify(r,null,2));
  if (!r.valid) process.exitCode = 1;
}
