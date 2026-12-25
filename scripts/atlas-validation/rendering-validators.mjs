// rendering-validators.mjs v1.0.0 (Batch 003) — zero dependencies.
// Independent rendering validation: mesh integrity (watertight edge count),
// geometry budgets, texture memory estimates, resource disposal tracking,
// clipping-plane math, annotation projection, camera bounds, LOD selection,
// deterministic generation hashing, invalid-asset handling.
// All inputs are plain data / array-likes; no Three.js import required.
// Limitations: texture memory is an estimate (uncompressed + mip chain);
// disposal tracking observes explicit dispose() calls, not GPU state.
export const VERSION = '1.0.0';
import { validateBotanicalGeometry } from './botanical-geometry-validator.mjs';

export function validateMeshIntegrity(geometry, options = {}) {
  const base = validateBotanicalGeometry(geometry, options);
  const errors = [...base.errors], warnings = [...base.warnings];
  const idx = geometry?.indices;
  let boundaryEdges = null, nonManifoldEdges = null, watertight = null;
  if (idx) {
    const edges = new Map();
    for (let t = 0; t + 2 < idx.length; t += 3) {
      for (const [a, b] of [[idx[t], idx[t+1]], [idx[t+1], idx[t+2]], [idx[t+2], idx[t]]]) {
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    boundaryEdges = [...edges.values()].filter((n) => n === 1).length;
    nonManifoldEdges = [...edges.values()].filter((n) => n > 2).length;
    watertight = boundaryEdges === 0 && nonManifoldEdges === 0;
    if (options.requireWatertight && !watertight) {
      errors.push(`mesh not watertight: ${boundaryEdges} boundary edge(s), ${nonManifoldEdges} non-manifold edge(s)`);
    }
  } else warnings.push('non-indexed geometry: watertightness not checked');
  return { valid: errors.length === 0, errors, warnings,
    stats: { ...base.stats, boundaryEdges, nonManifoldEdges, watertight } };
}

export function validateGeometryBudget(stats, budget) {
  const errors = [];
  if (budget?.maxTriangles != null && stats.triangleCount > budget.maxTriangles) {
    errors.push(`triangles ${stats.triangleCount} > budget ${budget.maxTriangles}`);
  }
  if (budget?.maxVertices != null && stats.vertexCount > budget.maxVertices) {
    errors.push(`vertices ${stats.vertexCount} > budget ${budget.maxVertices}`);
  }
  if (budget?.maxDrawCalls != null && stats.drawCalls != null && stats.drawCalls > budget.maxDrawCalls) {
    errors.push(`draw calls ${stats.drawCalls} > budget ${budget.maxDrawCalls}`);
  }
  return { valid: errors.length === 0, errors, warnings: [] };
}

export function estimateTextureMemoryBytes({ width, height, bytesPerPixel = 4, mipmaps = true } = {}) {
  if (![width, height].every((n) => Number.isInteger(n) && n > 0)) throw new RangeError('texture width/height must be positive integers');
  const base = width * height * bytesPerPixel;
  return Math.round(mipmaps ? base * (4 / 3) : base);
}
export function validateTextureBudget(textures, maxBytes) {
  const total = textures.reduce((sum, t) => sum + estimateTextureMemoryBytes(t), 0);
  return { valid: total <= maxBytes, totalBytes: total,
    errors: total <= maxBytes ? [] : [`texture memory estimate ${total} > budget ${maxBytes}`], warnings: [] };
}

export class DisposalTracker {
  #live = new Map();
  register(id, resource) {
    if (this.#live.has(id)) throw new Error(`duplicate resource id: ${id}`);
    this.#live.set(id, resource); return resource;
  }
  dispose(id) {
    const r = this.#live.get(id);
    if (!r) return false;
    r.dispose?.(); this.#live.delete(id); return true;
  }
  disposeAll() { for (const id of [...this.#live.keys()]) this.dispose(id); }
  get liveCount() { return this.#live.size; }
  assertNoLeaks() {
    return { valid: this.#live.size === 0,
      errors: this.#live.size ? [`${this.#live.size} undisposed resource(s): ${[...this.#live.keys()].join(', ')}`] : [],
      warnings: [] };
  }
}

// Plane: { normal:[x,y,z] (unit), constant } with signed distance n·p + c.
export function clippingPlaneDistance(plane, point) {
  return plane.normal[0]*point[0] + plane.normal[1]*point[1] + plane.normal[2]*point[2] + plane.constant;
}
export function validateClippingPlane(plane, options = {}) {
  const errors = [];
  const n = plane?.normal;
  if (!Array.isArray(n) || n.length !== 3 || !n.every(Number.isFinite)) errors.push('plane.normal must be finite [x,y,z]');
  else if (Math.abs(Math.hypot(...n) - 1) > (options.tolerance ?? 1e-6)) errors.push('plane.normal must be unit length');
  if (!Number.isFinite(plane?.constant)) errors.push('plane.constant must be finite');
  return { valid: errors.length === 0, errors, warnings: [] };
}
export function sphereClippedByPlane(plane, center, radius) {
  const d = clippingPlaneDistance(plane, center);
  return d < -radius ? 'fully-clipped' : d > radius ? 'fully-visible' : 'intersecting';
}

// Column-major 4x4 (Three.js Matrix4.elements layout) projection to screen px.
export function projectToScreen(point, viewProjection, viewport) {
  const [x, y, z] = point, m = viewProjection;
  const cx = m[0]*x + m[4]*y + m[8]*z + m[12];
  const cy = m[1]*x + m[5]*y + m[9]*z + m[13];
  const cz = m[2]*x + m[6]*y + m[10]*z + m[14];
  const cw = m[3]*x + m[7]*y + m[11]*z + m[15];
  if (!Number.isFinite(cw) || cw === 0) return { visible: false, reason: 'degenerate-w' };
  const ndc = [cx / cw, cy / cw, cz / cw];
  const behind = cw < 0;
  const visible = !behind && ndc.every((v) => v >= -1 && v <= 1);
  return { visible, behind, ndc,
    screen: [(ndc[0] * 0.5 + 0.5) * viewport.width, (-ndc[1] * 0.5 + 0.5) * viewport.height] };
}

export function validateCameraBounds(camera, targetSphere) {
  const errors = [], warnings = [];
  const { near, far, fovDeg } = camera ?? {};
  if (!(near > 0)) errors.push('camera.near must be > 0');
  if (!(far > near)) errors.push('camera.far must exceed near');
  if (!(fovDeg > 0 && fovDeg < 180)) errors.push('camera.fovDeg must be in (0,180)');
  if (errors.length === 0 && targetSphere) {
    const { distance, radius } = targetSphere;
    if (distance - radius < near) warnings.push('target sphere crosses near plane');
    if (distance + radius > far) errors.push('target sphere beyond far plane');
    const fit = radius / Math.tan((fovDeg * Math.PI / 180) / 2);
    if (distance < fit) warnings.push(`distance ${distance} closer than fit distance ${fit.toFixed(2)}; target may overflow frame`);
  }
  return { valid: errors.length === 0, errors, warnings };
}

export function selectLod(distance, tiers) {
  // tiers: [{name, maxDistance}] ascending; returns first tier covering distance.
  if (!Number.isFinite(distance) || distance < 0) throw new RangeError('distance must be >= 0');
  for (const tier of tiers) if (distance <= tier.maxDistance) return tier.name;
  return tiers[tiers.length - 1]?.name ?? null;
}
export function validateLodTiers(tiers) {
  const errors = [];
  if (!Array.isArray(tiers) || !tiers.length) errors.push('at least one LOD tier required');
  else for (let i = 1; i < tiers.length; i++) {
    if (!(tiers[i].maxDistance > tiers[i-1].maxDistance)) errors.push('LOD maxDistance must strictly increase');
  }
  return { valid: errors.length === 0, errors, warnings: [] };
}

// FNV-1a hash over typed-array bytes: determinism check for generators.
export function hashGeometry(geometry) {
  let h = 0x811c9dc5;
  const mix = (arr) => {
    const bytes = new Uint8Array(arr.buffer ?? new Float32Array(arr).buffer,
      arr.byteOffset ?? 0, arr.byteLength ?? arr.length * 4);
    for (const b of bytes) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  };
  mix(geometry.positions); if (geometry.indices) mix(geometry.indices);
  return h.toString(16).padStart(8, '0');
}

export function validateAssetManifestEntry(entry, options = {}) {
  // Invalid-asset handling: disabled or unlicensed assets must never load.
  const errors = [], warnings = [];
  if (!entry || typeof entry !== 'object') return { valid: false, errors: ['asset entry must be an object'], warnings, loadable: false };
  if (entry.enabled === false) warnings.push('asset disabled in manifest; loader must use fallback');
  if (entry.enabled === true) {
    if (!entry.url) errors.push('enabled asset needs url');
    if (!entry.license || /pending|unknown/i.test(entry.license)) errors.push('enabled asset needs a recorded license');
    if (options.requireHash && !entry.sha256) errors.push('enabled asset needs sha256');
  }
  return { valid: errors.length === 0, errors, warnings,
    loadable: entry.enabled === true && errors.length === 0 };
}
