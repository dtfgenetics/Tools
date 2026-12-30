// microscopy-scale-validator.mjs v1.0.1 — zero dependencies.
// Validates microscopic specimen scale declarations against the Atlas
// convention (atlas-microscopy-v1.js): each specimen declares umPerUnit and
// a physical size range in micrometers. Input specimen:
// { id, umPerUnit, sizeUm: [min, max], defaultCameraDistance? }
// Output: { valid, errors, warnings, derived: { sizeUnits:[min,max], ... } }
// Also exports scale-bar math (nice steps) mirroring the runtime overlay so
// tests can verify bar labels without a browser.
// Limitations: validates internal consistency of declared scale only; it does
// not verify the declared micrometer sizes against literature.
export const VERSION = '1.0.1';
export const NICE_SCALE_STEPS_UM = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

export function validateMicroscopySpecimen(spec, options = {}) {
  const errors = [], warnings = [];
  const id = spec?.id ?? '(missing id)';
  const { umPerUnit, sizeUm } = spec ?? {};
  if (!Number.isFinite(umPerUnit) || umPerUnit <= 0) errors.push(`${id}: umPerUnit must be a positive finite number`);
  if (!Array.isArray(sizeUm) || sizeUm.length !== 2 || !sizeUm.every(Number.isFinite)) {
    errors.push(`${id}: sizeUm must be [min, max] finite micrometers`);
  } else {
    if (sizeUm[0] <= 0) errors.push(`${id}: sizeUm min must be > 0`);
    if (sizeUm[1] < sizeUm[0]) errors.push(`${id}: sizeUm max < min`);
  }
  const tol = options.relativeTolerance ?? 0.02;
  if (!Number.isFinite(tol) || tol < 0 || tol >= 1) errors.push(`${id}: relativeTolerance must be finite in [0, 1)`);
  const derived = {};
  if (errors.length === 0) {
    derived.sizeUnits = [sizeUm[0] / umPerUnit, sizeUm[1] / umPerUnit];
    if (!derived.sizeUnits.every(Number.isFinite)) errors.push(`${id}: derived sizeUnits overflow/non-finite`);
    const [lo, hi] = derived.sizeUnits;
    // Camera near/far in atlas-microscopy-v1.js: 0.05 / 50, fov 40.
    if (hi > 50) errors.push(`${id}: specimen extent ${hi} units exceeds micro camera far plane (50)`);
    if (lo < 0.05) warnings.push(`${id}: smallest extent ${lo} units is below micro camera near plane (0.05); relies on camera distance`);
    const dist = spec.defaultCameraDistance;
    if (dist != null) {
      if (!Number.isFinite(dist) || dist <= 0) errors.push(`${id}: defaultCameraDistance must be positive`);
      else {
        const visibleHeight = 2 * Math.tan((40 * Math.PI / 180) / 2) * dist;
        derived.visibleHeightUnits = visibleHeight;
        if (hi > visibleHeight) warnings.push(`${id}: specimen max extent ${hi.toFixed(2)} units exceeds visible height ${visibleHeight.toFixed(2)} at default distance ${dist}`);
      }
    }
  }
  return { valid: errors.length === 0, errors, warnings, derived };
}

export function scaleBarChoice({ distance, fovDeg = 40, viewportHeightPx, umPerUnit }) {
  if (![distance, fovDeg, viewportHeightPx, umPerUnit].every(Number.isFinite) ||
      distance <= 0 || viewportHeightPx <= 0 || umPerUnit <= 0 || fovDeg <= 0 || fovDeg >= 180) {
    throw new RangeError('scaleBarChoice needs positive distance, viewportHeightPx, umPerUnit and 0<fovDeg<180');
  }
  const visibleHeightUnits = 2 * Math.tan((fovDeg * Math.PI / 180) / 2) * distance;
  const umPerPx = (visibleHeightUnits / viewportHeightPx) * umPerUnit;
  if (!Number.isFinite(visibleHeightUnits) || !Number.isFinite(umPerPx) || umPerPx <= 0) throw new RangeError('scaleBarChoice arithmetic overflow/non-finite');
  const targetUm = umPerPx * 96;
  const chosenUm = NICE_SCALE_STEPS_UM.reduce((p, c) => (Math.abs(c - targetUm) < Math.abs(p - targetUm) ? c : p));
  const rawBarPx = chosenUm / umPerPx;
  if (!Number.isFinite(rawBarPx)) throw new RangeError('scaleBarChoice bar width overflow');
  const barWidthPx = Math.max(24, Math.min(180, rawBarPx));
  return { chosenUm, barWidthPx, umPerPx,
    label: chosenUm >= 1000 ? `${(chosenUm / 1000).toFixed(1)} mm` : `${chosenUm} µm` };
}

export function validateMicroscopyRegistry(specs) {
  const errors = [], warnings = [], derived = {};
  if (!specs || typeof specs !== 'object') return { valid: false, errors: ['specimen map required'], warnings, derived };
  for (const [id, spec] of Object.entries(specs)) {
    const r = validateMicroscopySpecimen({ id, ...spec });
    errors.push(...r.errors); warnings.push(...r.warnings); derived[id] = r.derived;
  }
  return { valid: errors.length === 0, errors, warnings, derived };
}
export default validateMicroscopyRegistry;
