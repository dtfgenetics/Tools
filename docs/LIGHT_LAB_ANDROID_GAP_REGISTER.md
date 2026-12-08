# Android measurement gap register
- Android Camera2 RAW capture and LuxMeter ambient sensor patterns: implemented independent Java diagnostic equivalent in apps/light-lab-android; no upstream files copied this session.
- [LibRaw](https://github.com/LibRaw/LibRaw) (LGPL-2.1 or CDDL): RAW/DNG laboratory reference, not needed on the phone for direct RAW_SENSOR frames.
- [SensorScope](https://github.com/v0l/sensorscope): Kotlin Multiplatform sensor and level UI candidate; inspect license and pin before reuse.
- [GAST](https://github.com/gast-lib/gast-lib): Apache-2.0 Android sensor examples, orientation and external sensors; old dependencies, review before porting.
- [OSpRad](https://github.com/troscianko/OSpRad): GPL-3.0 low-cost spectroradiometer candidate, separate laboratory workflow.
- [SciPy](https://github.com/scipy/scipy) and [Colour Science](https://github.com/colour-science/colour): lab fitting and spectral cross-checks, not imported. Need measured device response, diffuser angular/spectral transmission and traceable reference spectra.
- Remaining integration: RAW capture corpus with physical references, black subtraction and gain calibration, live session/frame pacing, trustworthy signal quality, fit/holdout separation by physical unit, native profile serialization, calibrated UI, export-to-GrowLens adapter and physical validation. No free software license substitutes for measured calibration data.
