// reference-geometry-generators.mjs v1.0.0 (Batch 002) — zero dependencies.
// Procedural reference geometry for the 20 Batch-002 structures.
// Output contract (glTF/Three.js compatible): { positions:Float32Array,
// indices:Uint32Array, normals:Float32Array, metadata:{semanticName,
// canonicalAnatomyId, canonicalEvidenceId, units:'normalized', evidenceTier,
// limitations} }. Geometry is UNIT-NORMALIZED illustrative reference shape:
// no anatomical dimension is claimed. Callers scale using registry
// measurements (anatomical-reference-fixtures.json) where they exist; null
// measurement means scale is illustrative only. Deterministic: same params
// -> identical arrays. Coordinate system: x right, y up, z toward viewer.
// License: authored in dtfgenetics/Tools, no external asset.
export const VERSION = '1.0.0';

function mesh(positions, indices, metadata) {
  const normals = new Float32Array(positions.length);
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]];
    const A = positions.slice(a * 3, a * 3 + 3), B = positions.slice(b * 3, b * 3 + 3), C = positions.slice(c * 3, c * 3 + 3);
    const u = [B[0]-A[0], B[1]-A[1], B[2]-A[2]], v = [C[0]-A[0], C[1]-A[1], C[2]-A[2]];
    const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    for (const i of [a, b, c]) { normals[i*3] += n[0]; normals[i*3+1] += n[1]; normals[i*3+2] += n[2]; }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(normals[i], normals[i+1], normals[i+2]) || 1;
    normals[i] /= l; normals[i+1] /= l; normals[i+2] /= l;
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices), normals, metadata };
}
// Tapered tube along +Y, radius r0->r1, height 1, optional bend in +X.
function tube({ r0 = 0.08, r1 = 0.03, bend = 0, radial = 10, rings = 8 } = {}) {
  const pos = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, r = r0 + (r1 - r0) * t, cx = bend * t * t;
    for (let i = 0; i < radial; i++) {
      const a = (i / radial) * Math.PI * 2;
      pos.push(cx + Math.cos(a) * r, t, Math.sin(a) * r);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < radial; i++) {
    const a = j * radial + i, b = j * radial + (i + 1) % radial, c = a + radial, d = b + radial;
    idx.push(a, c, b, b, c, d);
  }
  return [pos, idx];
}
// Lathe profile [[radius,y],...] around Y.
function lathe(profile, radial = 14) {
  const pos = [], idx = [];
  for (const [r, y] of profile) for (let i = 0; i < radial; i++) {
    const a = (i / radial) * Math.PI * 2;
    pos.push(Math.cos(a) * Math.max(r, 1e-4), y, Math.sin(a) * Math.max(r, 1e-4));
  }
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < radial; i++) {
    const a = j * radial + i, b = j * radial + (i + 1) % radial, c = a + radial, d = b + radial;
    idx.push(a, c, b, b, c, d);
  }
  return [pos, idx];
}
// Serrated blade in XZ->XY plane: length 1 along Y, width profile, teeth.
function blade({ teeth = 9, width = 0.16, fold = 0.03 } = {}) {
  const pos = [], idx = [], rows = teeth * 2;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, w = width * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (j % 2 ? 0.82 : 1);
    pos.push(-w, t, fold * (1 - Math.abs(0.5 - t) * 2) * 0.2, 0, t, fold, w, t, fold * 0.2);
  }
  for (let j = 0; j < rows; j++) {
    const a = j * 3;
    idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
  }
  return [pos, idx];
}
function merge(parts) {
  const pos = [], idx = [];
  for (const [p, ix] of parts) { const off = pos.length / 3; pos.push(...p); idx.push(...ix.map((i) => i + off)); }
  return [pos, idx];
}
const rotZ = ([p, ix], ang, dx = 0, dy = 0) => {
  const c = Math.cos(ang), s = Math.sin(ang), out = [];
  for (let i = 0; i < p.length; i += 3) out.push(p[i] * c - p[i+1] * s + dx, p[i] * s + p[i+1] * c + dy, p[i+2]);
  return [out, ix];
};

const DEFS = {
  'root-system':        ['root-system','root_system','supported_representation', () => merge([rotZ(tube({r0:.05,r1:.01}), Math.PI), rotZ(tube({r0:.03,r1:.008,bend:.2}), Math.PI-.6), rotZ(tube({r0:.03,r1:.008,bend:-.2}), Math.PI+.6)])],
  'root-hairs':         [null,'root_hairs','supported_representation', () => merge(Array.from({length:7},(_,i)=>rotZ(tube({r0:.012,r1:.004,radial:6,rings:4}), (i-3)*.35)))],
  'root-tips':          ['root-tip','root_system','supported_representation', () => lathe([[.001,0],[.05,.12],[.07,.3],[.05,.6],[.04,1]])],
  'stem-anatomy':       ['stem-vascular','stem_anatomy','supported_representation', () => tube({r0:.09,r1:.06})],
  'nodes-and-internodes':['nodes-branching','branches','illustrative_approximation', () => merge([tube({r0:.07,r1:.07}), rotZ(tube({r0:.035,r1:.02}), -.8, 0, .55), rotZ(tube({r0:.035,r1:.02}), .8, 0, .55)])],
  'branches':           ['nodes-branching','branches','illustrative_approximation', () => merge([tube({r0:.06,r1:.03}), rotZ(tube({r0:.04,r1:.015,bend:.15}), -.7, 0, .4)])],
  'petioles':           ['petiole','petioles','supported_representation', () => tube({r0:.025,r1:.018,bend:.12})],
  'stipules':           [null,'stipules','supported_representation', () => merge([rotZ(blade({teeth:4,width:.05}), -.4), rotZ(blade({teeth:4,width:.05}), .4)])],
  'compound-leaves':    ['leaf-module','leaves','supported_representation', () => merge(Array.from({length:7},(_,i)=>rotZ(blade({}), (i-3)*.38)))],
  'leaflets':           ['leaflet','leaves','supported_representation', () => blade({})],
  'leaf-serration':     ['leaf-margin','leaf_serration','illustrative_approximation', () => blade({teeth:14})],
  'leaf-venation':      ['leaf-venation','leaf_venation','supported_representation', () => merge([blade({teeth:7}), tube({r0:.012,r1:.004,radial:6})])],
  'stomata':            ['stomatal-surface','stomata','supported_representation', () => merge([rotZ(lathe([[.001,0],[.09,.25],[.1,.5],[.09,.75],[.001,1]]), .25, -.07), rotZ(lathe([[.001,0],[.09,.25],[.1,.5],[.09,.75],[.001,1]]), -.25, .07)])],
  'vascular-tissues':   ['xylem-pathway','vascular_system','supported_representation', () => merge(Array.from({length:6},(_,i)=>{const a=i/6*Math.PI*2; return rotZ(tube({r0:.02,r1:.02,radial:6}),0,Math.cos(a)*.07,0);}))],
  'male-flowers':       [null,'flower_male','supported_representation', () => merge([lathe([[.001,0],[.12,.2],[.14,.45],[.05,.7],[.001,.75]]), tube({r0:.015,r1:.01})])],
  'female-flowers':     ['pistillate-flower','flower_female','supported_representation', () => merge([lathe([[.001,0],[.1,.25],[.13,.55],[.06,.85],[.02,1]]), rotZ(tube({r0:.012,r1:.006,bend:.1}), -.3, 0, .8), rotZ(tube({r0:.012,r1:.006,bend:-.1}), .3, 0, .8)])],
  'bracts':             ['bract','flower_female','supported_representation', () => lathe([[.001,0],[.11,.3],[.13,.6],[.05,.9],[.01,1]])],
  'stigmas':            ['stigma','flower_female','supported_representation', () => merge([rotZ(tube({r0:.014,r1:.007,bend:.18}), -.25), rotZ(tube({r0:.014,r1:.007,bend:-.18}), .25)])],
  'trichomes':          ['trichomes-resin','trichomes','supported_representation', () => merge([tube({r0:.03,r1:.025,radial:8}), (()=>{const [p,ix]=lathe([[.001,.62],[.09,.72],[.1,.85],[.05,.97],[.001,1]]);return[p,ix];})()])],
  'internal-tissue-cross-sections':[null,null,'illustrative_approximation', () => lathe([[.3,0],[.3,.02],[.22,.02],[.22,.04],[.12,.04],[.12,.06],[.001,.06]], 24)],
};
export const REFERENCE_STRUCTURES = Object.keys(DEFS);
export function generateReferenceGeometry(semanticName) {
  const def = DEFS[semanticName];
  if (!def) throw new RangeError(`unknown reference structure: ${semanticName}. Known: ${REFERENCE_STRUCTURES.join(', ')}`);
  const [canonicalAnatomyId, canonicalEvidenceId, evidenceTier, build] = def;
  const [pos, idx] = build();
  return mesh(pos, idx, {
    semanticName, canonicalAnatomyId, canonicalEvidenceId, evidenceTier,
    units: 'normalized (unit height; scale from registry measurements where available)',
    coordinateSystem: 'x right, y up, z toward viewer',
    license: 'Procedural, authored in dtfgenetics/Tools; no external asset',
    limitations: 'Illustrative reference shape only; proportions are not morphometric measurements.',
  });
}
export default generateReferenceGeometry;
