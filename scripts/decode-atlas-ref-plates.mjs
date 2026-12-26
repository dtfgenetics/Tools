// Materializes approved plate WebPs from .webp.b64 payloads (snapshot push is UTF-8 only).
// Verifies sha256/bytes/WebP signature against manifest; refuses mismatch.
// Superseded alternates are provenance records and are never materialized.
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
  if (buf.length !== s.bytes) { console.error(`${s.slotId} bytes mismatch ${buf.length} != ${s.bytes}`); process.exitCode = 1; continue; }
  if (buf.toString('ascii',0,4) !== 'RIFF' || buf.toString('ascii',8,12) !== 'WEBP') { console.error(`${s.slotId} payload is not WebP`); process.exitCode = 1; continue; }
  writeFileSync(new URL(s.fileName, dir), buf);
  console.log(`${s.slotId} ${s.fileName} ${buf.length} bytes sha256 OK`); ok++;
}
console.log(`materialized ${ok}/${manifest.slots.length}`);
