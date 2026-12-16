# Portable evidence review and upstream acquisition audit (2026-12-16)

The new offline envelope builds the platform-specific review from original evidence and
adds RFC 8785 / SHA-256 fingerprints for the parsed study and rebuilt review. Existing
JSON.stringify-based corpus/profile IDs and budget links remain unchanged. This does
not retroactively migrate them or replace native signing. Hashes identify content, not
the origin, authenticity, physical traceability or accuracy of the measurements.

The serializer accepts bounded, already parsed JSON values and rejects nonfinite numbers,
lone surrogates, non-JSON properties, cycles and excessive complexity. Arrays retain order;
object keys sort by UTF-16 code units. Duplicate names in raw JSON must be rejected by the
ingestion parser before parsing; an already parsed object cannot reveal duplicate names.
Do not embed canonical JSON directly in HTML. This is a constrained offline evidence
implementation, not a claim of full cross-language conformance or a native runtime migration.

## Acquired material

`fixtures/jcs-reference-vectors.json` preserves six upstream input/output pairs, their
original text, source paths and Git blob SHA-1 identifiers, plus the original copyright
notice. Upstream: https://github.com/cyberphone/json-canonicalization/tree/32a48195b9b20fe67b1795e39e4509f14d860b45/testdata .
Apache-2.0 full text is included from
https://github.com/erdtman/canonicalize/blob/31fb117afde3ef305b2e1d99bde539bf6300bc62/LICENSE .
Tests reconstruct blob hashes, compare canonical bytes and check SHA-256. The serializer
itself is independently implemented; no upstream executable code is copied.

## Verified next acquisition targets

| Source | Target | Integration decision |
|---|---|---|
| https://github.com/numpy/numpy/blob/main/numpy/random/_generator.pyx | multivariate_normal | Use existing pinned NumPy in research CI for independent covariance/Monte Carlo comparisons; validate positive semidefinite covariance, singular cases and convergence. |
| https://uncertainty.nist.gov/ | FullScriptNUM.R verification workflow | External independent oracle; GitHub root file lookup failed; obtain from official verification-script link and pin exact download/license before using. |
| https://github.com/sandialabs/suncal/blob/main/suncal/uncertainty/model.py | Model, numerical and symbolic propagation | GPL-3.0 repository license inspected; external comparison, no copied runtime. |
| https://github.com/sandialabs/suncal/blob/main/suncal/uncertainty/variables.py | RandomVariable and input distributions | Same external comparison boundary. Exact source blobs inspected: a57934d39e8d9e8ec3c56d9e19c7f7d2a7547a4f and 341c2a39d51a7e1aec839b0e1fe8c9b746837f39. |
| https://github.com/monocle-h2020/camera_calibration | spectacle/dark.py, flat.py, gain.py | Source inspected for dark current fit, vignette fit, gain map. GPL-3.0 repository license inspected; external validation only, not copied into runtime. Blobs ebaf27c807a0352f94c9223c43e95913174ce02e, 00788dfd86ad6f9b479934a346adf440a5b68219, 63a963bd8d1e835542aa8b168d12d0783343426f. |
| https://github.com/erdtman/java-json-canonicalization | Java canonicalization | Candidate for native Android interoperability after pin, licensing and full cross-language tests. |
| https://github.com/android/camera-samples | Camera2RawCaptureController.kt | Compare acquisition and DNG handling; not reference calibration. |

Next stages: independent correlated and nonlinear model comparison; native canonical
serialization parity; capture-bound runtime quality display; physical reference validation
and release qualification. Do not claim coefficients or optical evidence from software.
