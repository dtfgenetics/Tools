// botanical-geometry-validator.mjs v1.0.1 — zero dependencies, ES module.
// Input contract: { positions: ArrayLike<number> (xyz triples), indices?: ArrayLike<number>,
//   normals?: ArrayLike<number>, metadata?: { structureId?, units?, declaredBounds?:
//   {min:[x,y,z],max:[x,y,z]}, expectedComponents?: number, maxDimension?: number } }
// Output contract: { valid:boolean, errors:string[], warnings:string[], stats:{...} }
// Three.js-compatible: accepts BufferGeometry attribute arrays directly.
// Limitations: connectivity is topological (shared indices), not anatomical proof;
// degenerate threshold is absolute in input units — pass options.degenerateAreaEpsilon
// scaled to your unit system (e.g. micrometers vs meters).
export const VERSION = '1.0.1';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

export function validateBotanicalGeometry(geometry, options = {}) {
  try { return validateGeometryInner(geometry, options ?? {}); }
  catch (e) { return { valid: false, errors: [`malformed geometry input: ${e?.message ?? e}`], warnings: [], stats: {} }; }
}
function validateGeometryInner(geometry, options) {
  const errors = [], warnings = [];
  const eps = options.degenerateAreaEpsilon ?? 1e-12;
  const normalTol = options.normalLengthTolerance ?? 0.01;
  const g = geometry ?? {};
  const pos = g.positions;
  if (!pos || typeof pos.length !== 'number' || pos.length === 0) {
    return { valid: false, errors: ['positions must be a non-empty array-like of xyz triples'], warnings, stats: {} };
  }
  if (pos.length % 3 !== 0) errors.push(`positions length ${pos.length} is not divisible by 3`);
  const vertexCount = Math.floor(pos.length / 3);
  const verts = [];
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertexCount; i++) {
    const v = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    if (!v.every(Number.isFinite)) { errors.push(`vertex ${i} has non-finite coordinate: ${v.join(',')}`); verts.push(null); continue; }
    verts.push(v);
    for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], v[a]); max[a] = Math.max(max[a], v[a]); }
  }
  // Indices / triangles
  let triangles = [];
  if (g.indices != null && typeof g.indices.length !== 'number') errors.push('indices must be array-like');
  else if (g.indices != null) {
    if (g.indices.length % 3 !== 0) errors.push(`indices length ${g.indices.length} is not divisible by 3`);
    for (let i = 0; i < g.indices.length; i++) {
      const idx = g.indices[i];
      if (!Number.isInteger(idx) || idx < 0 || idx >= vertexCount) errors.push(`index ${i} (${idx}) out of range [0, ${vertexCount})`);
    }
    for (let t = 0; t + 2 < g.indices.length; t += 3) triangles.push([g.indices[t], g.indices[t + 1], g.indices[t + 2]]);
  } else {
    if (vertexCount % 3 !== 0) warnings.push('non-indexed geometry vertex count not divisible by 3; trailing vertices ignored as triangles');
    for (let t = 0; t + 2 < vertexCount; t += 3) triangles.push([t, t + 1, t + 2]);
  }
  let degenerate = 0, totalArea = 0;
  const used = new Set();
  const parent = Array.from({ length: vertexCount }, (_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const union = (a, b) => { parent[find(a)] = find(b); };
  const vr = g.metadata?.vertexRange;
  const vrValid = vr == null || (Array.isArray(vr) && vr.length === 2 && vr.every(Number.isInteger) && vr[0] >= 0 && vr[1] > vr[0] && vr[1] <= vertexCount);
  if (!vrValid) errors.push(`metadata.vertexRange must be [start, end) integers within [0, ${vertexCount}]`);
  for (const [a, b, c] of triangles) {
    // Skip non-integer / out-of-range indices before union-find (v1.0.1).
    if (![a, b, c].every((i) => Number.isInteger(i) && i >= 0 && i < vertexCount && verts[i])) continue;
    if (vrValid && vr != null && ![a, b, c].every((i) => i >= vr[0] && i < vr[1])) continue;
    used.add(a); used.add(b); used.add(c);
    union(a, b); union(b, c);
    if (a === b || b === c || a === c) { degenerate++; continue; }
    const area = 0.5 * len(cross(sub(verts[b], verts[a]), sub(verts[c], verts[a])));
    totalArea += area;
    if (area <= eps) degenerate++;
  }
  if (degenerate > 0) errors.push(`${degenerate} degenerate triangle(s) (area <= ${eps})`);
  if (triangles.length === 0) errors.push('geometry contains no triangles');
  const isolated = vertexCount - used.size;
  if (isolated > 0) warnings.push(`${isolated} isolated vertex/vertices not referenced by any triangle`);
  const components = new Set([...used].map(find)).size;
  const expected = g.metadata?.expectedComponents;
  if (expected != null && components !== expected) {
    errors.push(`connectivity: expected ${expected} component(s), found ${components}`);
  }
  // Normals
  if (g.normals != null) {
    if (g.normals.length !== pos.length) errors.push(`normals length ${g.normals.length} != positions length ${pos.length}`);
    else {
      let bad = 0, nonUnit = 0;
      for (let i = 0; i < vertexCount; i++) {
        const n = [g.normals[i * 3], g.normals[i * 3 + 1], g.normals[i * 3 + 2]];
        if (!n.every(Number.isFinite)) { bad++; continue; }
        if (Math.abs(len(n) - 1) > normalTol) nonUnit++;
      }
      if (bad) errors.push(`${bad} normal(s) non-finite`);
      if (nonUnit) warnings.push(`${nonUnit} normal(s) not unit length (tolerance ${normalTol})`);
    }
  } else warnings.push('no normals supplied; shading correctness not validated');
  // Bounds / scale
  const size = max.map((v, a) => v - min[a]);
  const maxDimension = Math.max(...size);
  if (!(maxDimension > 0)) errors.push('geometry has zero extent on every axis');
  const declared = g.metadata?.declaredBounds;
  if (declared) {
    const tol = options.boundsTolerance ?? 1e-6;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(min[a] - declared.min[a]) > tol || Math.abs(max[a] - declared.max[a]) > tol) {
        errors.push(`bounds axis ${a}: computed [${min[a]}, ${max[a]}] != declared [${declared.min[a]}, ${declared.max[a]}]`);
      }
    }
  }
  if (g.metadata?.maxDimension != null && maxDimension > g.metadata.maxDimension) {
    errors.push(`scale: max dimension ${maxDimension} exceeds declared maximum ${g.metadata.maxDimension} (${g.metadata.units ?? 'units unspecified'})`);
  }
  if (g.metadata && !g.metadata.units) warnings.push('metadata.units missing; scale cannot be interpreted scientifically');
  return {
    valid: errors.length === 0, errors, warnings,
    stats: { vertexCount, triangleCount: triangles.length, degenerateTriangles: degenerate,
      components, isolatedVertices: isolated, bounds: { min, max }, size, maxDimension, totalArea },
  };
}
export default validateBotanicalGeometry;
