// Materializes ATLAS-REF + ANA PNGs from .b64 payloads (snapshot push is UTF-8 only).
// Verifies sha256 against manifest; refuses mismatch.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir = new URL('../site/public-route-patch/atlas/assets/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('atlas-visual-manifest-v1.json', dir), 'utf8'));
let ok = 0;
for (const s of manifest.slots) {
  const b64 = readFileSync(new URL(s.payloadFile, dir), 'utf8');
  const buf = Buffer.from(b64, 'base64');
  const sha = createHash('sha256').update(buf).digest('hex');
  if (sha !== s.sha256) { console.error(`${s.slotId} sha256 mismatch ${sha} != ${s.sha256}`); process.exitCode = 1; continue; }
  writeFileSync(new URL(s.fileName, dir), buf);
  console.log(`${s.slotId} ${s.fileName} ${buf.length} bytes sha256 OK`); ok++;
}
console.log(`materialized ${ok}/${manifest.slots.length}`);
