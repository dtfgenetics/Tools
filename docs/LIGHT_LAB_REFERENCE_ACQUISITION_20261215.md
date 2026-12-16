# Light Lab reference acquisition gate — 2026-12-15

Research-only workbook intake. This does not change production measurement code or supply a phone calibration.

## Source
Andri Prima Nugroho and Ardan Wiratmoko, Dataset for Multispectral PPFD and DLI Monitoring under Dynamic Plant-Factory Lighting, v1, August 19, 2026. DOI [10.5281/zenodo.22004997](https://doi.org/10.5281/zenodo.22004997), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Published metadata describes 45,675 paired observations, 315 sessions, 35 date blocks, three AS7265x units, 18 channels and LI-180 reference. Workbook MD5: 6b0833b0efe8c11eeca91ecb4e4bffd0. These counts are publisher-reported, not inspected rows.

From repository root (Python 3.9+):
```sh
python3 scripts/acquire-light-reference.py --self-test
python3 scripts/acquire-light-reference.py --download /tmp/light-reference
python3 scripts/acquire-light-reference.py --verify '/tmp/light-reference/Final Dataset_PPFD Monitoring_Dataset_v1.0.xlsx'
```
Do not commit the workbook. The tool bounds file size, requires the publisher's MD5, records SHA-256, rejects off-record redirects and refuses overwrite. A failed download does not publish a partial file. MD5 checks transfer integrity, not cryptographic authenticity. A successful report does not validate workbook rows or authorize any profile.

## Next gate
After actual bytes are acquired, inspect workbook sheet names, headers, units, timestamp and missing-value conventions before choosing a parser. Record exact SHA-256 and source attribution, inspect session/device/date grouping and overlap with the existing public-data benchmark, and reject malformed or duplicate observations. Keep evaluation groups independent. Do not copy coefficients into smartphone profiles. Existing Tools #529 is an open model-comparison PR; avoid duplicating it.

## Upstream decisions
- [SPECTACLE](https://github.com/monocle-h2020/camera_calibration): relative RAW characterization research; review exact file license and sensor basis before reuse.
- [Android Camera Samples](https://github.com/android/camera-samples): official acquisition reference; existing Android README cites pinned Camera2 RAW sample. Review existing implementation before any import.
- [PhotonCamera](https://github.com/bjzhou/PhotonCamera): Apache-2.0 core; separate third-party notices apply; photography processing is not optical calibration.
- [PAR Light Sensor](https://github.com/ryan-ext/PAR-Light-Sensor): BSD-2-Clause; sensor-specific, not phone calibration.
- [HKA-IES](https://github.com/HKA-IES/Calibration-Multi-Spectral-PAR-Sensor), [SpatialSpectralMonitoring](https://github.com/NMBU-BuildingPhysics/SpatialSpectralMonitoring), [OSpRad](https://github.com/troscianko/OSpRad): GPL-3.0; research references only in this change, no copied code.
- [AVFoundation](https://developer.apple.com/documentation/avfoundation): native API reference, not a reference measurement dataset.

No external source code or workbook bytes are vendored. The local network could not resolve Zenodo; download and row-level validation remain unexecuted. Physical phone calibration remains blocked by Thc #2856. No billing, deployment or existing calibration changes.
