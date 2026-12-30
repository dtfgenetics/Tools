# Scientific data V2 — offline foundation

V1 browser and public data remain unchanged. This contract is not a publisher.

- Dataset manifest: stable identity, pinned revision, source type, source URL, artifact digest, redistribution evidence and limitations.
- Sample: exact row locator, reported cultivar label (not genetic identity), matrix, explicit method, basis and reporting convention or null. Measurement rows preserve source field, reported label, controlled unit and original text, result state, numeric value or null, detection limits and identity evidence.
- Compound, unresolved and study-combined analyte identities remain distinct. Smith ocimene and nerolidol aggregate fields have source-local IDs and must not become individual stereoisomers.
- Review decision: separate approval, scope, reviewer ID, UTC timestamp, notes and SHA-256 binding to the exact sample and dataset. Structural eligibility does not authenticate a reviewer or verify the asserted external evidence. Only a future authorized publisher may approve records for the public site.
- Quantitative direct comparison: same pinned dataset, matrix, method, basis, reporting convention, resolved compound and unit. No implicit unit conversion or cross-study pooling. Preprocessed studies can be grouped descriptively by exact source field and dataset revision; reported zeros are not detection claims.

## Next migrations
1. Integrate both review-only adapters with V2 manifests and records; verify full source artifacts and report quarantine counts.
2. Establish reviewer authorization, immutable approved releases, signed release manifests, promotion and rollback. Review artifacts never enter public paths.
3. Build offline statistical summaries with missingness, censored counts, and study-specific methodology; do not pool incompatible studies.
4. Build versioned indexes and bounded sample shards; extend the browser only after scientific acceptance. Preserve backward compatibility.

No real profile, approval or production deployment is created by this change.
