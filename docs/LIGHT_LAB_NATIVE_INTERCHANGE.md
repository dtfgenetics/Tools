# Native Light Lab interchange

The local survey-file workflow below is separate from the connected iPhone
camera lane. Its V2 synchronized capture, reusable profiles and website
replay are documented in [iPhone profiles](LIGHT_LAB_IPHONE_PROFILES.md).
Neither workflow authenticates an instrument calibration or provides bundled
absolute phone coefficients.
The existing Android measured-grid and stationary-dose JSON and iOS measured-grid JSON can be reviewed and explicitly imported into the web Light Lab. The adapter stores a normalized experimental summary in the existing thc-cultivation-record v1 store, not a parallel database. Raw calibration evidence remains in the original file; keep it. Native exports are not authenticated and this is structural validation, not a replay of their calibration. Experimental imported values remain in structured fields and are excluded from canonical trusted metrics. No arbitrary PPFD/ePPFD/lux conversions, assumed physical geometry, projected DLI or complete-day dose claims. Same source record IDs are idempotent for identical records and conflicting snapshots are rejected rather than silently overwritten. Optional GrowLens diary handoff requires an exact matched plant/cycle context and uses the current bridge. Native survey evidence and future profile hashes should be verified in the respective app before relying on any estimate. This is a local file handoff, not cloud synchronization.
