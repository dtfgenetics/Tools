// Plate-derived PBR texture contract: manifest provenance, payload hashes,
// WebP signatures, loader exports, renderer wiring. Honest labelling:
// plates are photorealistic generated imagery, not photographs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PHOTO_TEXTURE_SURFACES, PHOTO_TEXTURE_CHANNELS, PHOTO_TEXTURE_REPEAT, applyPhotoTextures } from '../site/public-route-patch/atlas/atlas-photo-textures-v1.mjs';

const assets = new URL('../site/public-route-patch/atlas/assets/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('atlas-photo-textures-v1.json', assets), 'utf8'));
assert.equal(manifest.kind, 'plate-derived-pbr-textures');
assert.match(manifest.honesty, /not photographs/);
assert.deepEqual(Object.keys(manifest.surfaces).sort(), [...PHOTO_TEXTURE_SURFACES].sort());
for (const surface of PHOTO_TEXTURE_SURFACES) {
  const entry = manifest.surfaces[surface];
  assert.ok(entry.sourcePlate.endsWith('.webp.b64'), `${surface} source plate`);
  assert.ok(PHOTO_TEXTURE_REPEAT[surface].every((n) => n >= 1), `${surface} repeat`);
  for (const channel of PHOTO_TEXTURE_CHANNELS) {
    const rec = entry[channel];
    const raw = Buffer.from(readFileSync(new URL(rec.file, assets), 'utf8').trim(), 'base64');
    assert.equal(raw.length, rec.bytes, `${surface}/${channel} bytes`);
    assert.equal(createHash('sha256').update(raw).digest('hex'), rec.sha256, `${surface}/${channel} sha256`);
    assert.equal(raw.subarray(0, 4).toString(), 'RIFF', `${surface}/${channel} webp riff`);
    assert.equal(raw.subarray(8, 12).toString(), 'WEBP', `${surface}/${channel} webp tag`);
  }
}
// applyPhotoTextures swaps maps + tint, skips missing surfaces.
{
  const mat = { map: null, normalMap: null, roughnessMap: null, userData: { photoTint: 0xffffff },
    color: { hex: null, setHex(h) { this.hex = h; } } };
  const set = { map: 'a', normalMap: 'n', roughnessMap: 'r' };
  assert.equal(applyPhotoTextures({ leaf: set }, { leaf: [mat], flower: [mat] }), 1);
  assert.equal(mat.map, 'a'); assert.equal(mat.color.hex, 0xffffff); assert.equal(mat.needsUpdate, true);
}
// Renderer wiring present, procedural fallback retained.
const renderer = readFileSync(new URL('../site/public-route-patch/atlas/atlas-3d-v4.js', import.meta.url), 'utf8');
assert.match(renderer, /loadPhotoTextures\(THREE/);
assert.match(renderer, /buildProceduralTextures\(isTouch\)/);
console.log('Atlas photo textures: PASS (4 surfaces x albedo/normal/roughness, hashes verified)');
