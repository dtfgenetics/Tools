# Light Lab measurement connection audit — 2026-12-09

Canonical owner: `dtfgenetics/Tools`. Public integration: version-pinned mirror in
`dtfgenetics/Thc`, route `/ppfd-chart/`. This audit starts from Tools `20e30a6`;
the first connection milestone below is source work, not a deployment claim.

## What actually works and what is missing

| Path | Existing behavior | Remaining acceptance work |
| --- | --- | --- |
| Manual PPFD → DLI | Shared numerical core, stable photoperiod and variable schedules, tested at 500 PPFD × 12h = 21.6 | User must supply a real reading; typing a number is not sensor acquisition |
| Browser camera | Session-scoped empirical reference fit and held-out screening; verified reported manual settings, stable windows and range checks | Physical phone/browser/diffuser tests and paired quantum-meter evidence; no universal calibration coefficients exist |
| Ambient light sensor | Optional real lux events; one-point and multipoint reference estimates | Browser/device support and physical reference tests; archived evidence is not automatically restored as a live calibration |
| Bluetooth | Read/notify THC protocol v1; bounded packet, sequence and freshness checks | A physically compatible meter/firmware; this is not a commercial-meter universal driver |
| Telemetry providers | Separate normalized gateway/provider client | Configure an actual provider/device and verify units, sample age, authentication and failure recovery |
| History | Local browser log with basis separation; IndexedDB foundation also exists | Transactional logger cutover, migration/recovery tests and backup integration; the foundation alone does not migrate the application |
| Canopy map | Manual grid plus guided serpentine point capture | Connect a fresh sensor sample to each indicated point with matching setup and no reused sample IDs; one copied reading must not become a measured whole-canopy survey |
| Integrated exposure | Time-series integration over recorded timestamps | Continuous real samples, known coverage and gap handling; background browser timers cannot establish a measured full-day DLI |

## First connection milestone

Before this change, the Bluetooth panel displayed measurements but never handed
them to Meter, DLI or history. Phone transfers changed numerical fields without a
shared source/capture identity. A frozen copied value could be auto-logged as a
series of new measurements. Reloaded logs could incorrectly retain the static
"No readings logged yet" status despite showing saved rows.

The shared `thc-light-lab-reading-v1.mjs` transfer contract now validates source,
PPFD basis, numerical range, capture timestamp, identity and monotonic freshness.
Bluetooth transports expose their remaining age budget including read latency.
An explicit "Use fresh reading in Meter" action transfers an immutable snapshot.
Camera, ambient-sensor and manual-lux estimates attach provenance through the
same path. DLI still uses the shared numerical core.

History retains source, original capture time, reading ID, source label and
verification state. CSV export includes provenance. Repeated saves of the same
snapshot and auto-log of a copied snapshot are rejected. Manual edits clear
connected-source provenance. Reloaded history status reflects the saved records.

This first transfer lane accepts conventional PPFD (400–700 nm) only. The
transport may display lux or ePPFD, but transfer is disabled for those bases.
They must not silently enter a conventional PPFD map or DLI calculation.
No software screening result is promoted to instrument certification.

## Next bounded work

1. Identify physical target phones, browsers, diffuser and reference meter. Run
   paired holdouts across the intended range, spectrum and geometry; publish a
   supported-device matrix based on measured evidence.
2. Implement adapters only for the actual meter models/protocols being used.
   Verify disconnect, reconnect, age and permission failures with those devices.
3. Add a foreground live-reading controller that can explicitly feed a guided
   map point and logger, preserving identity/units and refusing duplicate samples.
4. Integrate durable database storage and calibration evidence backup/restore.
5. Add full-day dose reporting only when measured coverage is sufficient; keep
   stable-light DLI estimates and partial logged exposure distinctly labeled.

## Verification

- `scripts/test-light-lab-reading.mjs`: bounds, freshness, source identity,
  immutable records and spectral-basis rejection.
- Existing transport and UI tests: latency budget, expiry, duplicate sequence,
  disconnect, unavailable browser, explicit transfer and unsupported bases.
- `scripts/test-light-lab-reading-browser.mjs`: actual protocol decoding through
  simulated Bluetooth, fresh transfer, 21.6 DLI, source-preserving history,
  duplicate/auto-log rejection, manual override and persistence after reload.
- Existing camera/ambient calibration browser tests exercise those transfer
  paths with simulated inputs. None establishes physical accuracy.
