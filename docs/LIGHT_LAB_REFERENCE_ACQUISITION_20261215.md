# Light Lab reference acquisition gate — 2026-12-15

Research-only workbook intake. This does not change production measurement code or supply a phone calibration.

## Source
Andri Prima Nugroho and Ardan Wiratmoko, Dataset for Multispectral PPFD and DLI Monitoring under Dynamic Plant-Factory Lighting, v1, August 19, 2026. DOI [10.5281/zenodo.22004997](https://doi.org/10.5281/zenodo.22004997), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Published metadata describes 45,675 paired observations, 315 sessions, 35 date blocks, three AS7265x units, 18 channels and LI-180 reference. Workbook MD5: 6b0833b0efe8c11eeca91ecb4e4bffd0. The exact workbook was acquired and opened in [CI run 49687530093](https://github.com/dtfgenetics/Tools/actions/runs/49687530093): 33,672,643 bytes, DATASET sheet with 45,676 declared rows including the header, 69 columns. Publisher MD5 matched; independently observed SHA-256 is pinned as `1befcdf33532ec36f9f0dd7b7bf18fe929db2c1c3546d2967628d65c611d8868`. Row-level checks are a separate gate.

From repository root (Python 3.9+; workbook inspection and row audit require openpyxl==3.1.5 and defusedxml==0.7.1):
```sh
python3 scripts/acquire-light-reference.py --self-test
python3 scripts/acquire-light-reference.py --download /tmp/light-reference
python3 scripts/acquire-light-reference.py --verify '/tmp/light-reference/Final Dataset_PPFD Monitoring_Dataset_v1.0.xlsx'
python3 light-engine/validation/inspect-expanded-workbook.py '/tmp/light-reference/Final Dataset_PPFD Monitoring_Dataset_v1.0.xlsx'
python3 light-engine/validation/audit-expanded-workbook.py '/tmp/light-reference/Final Dataset_PPFD Monitoring_Dataset_v1.0.xlsx'
```
Do not commit the workbook. The tool bounds file size, requires the publisher's MD5 and the independently observed, pinned SHA-256, rejects off-record redirects and refuses overwrite. A failed download does not publish a partial file. MD5 checks transfer integrity, not cryptographic authenticity. A successful report does not validate workbook rows or authorize any profile.

## Next gate
The expanded workbook inspector and row audit validate the declared structure, date/device/treatment grouping, unique session/elapsed identities, timestamps, reference PPFD, raw channel counts, reference bands and QC flag encoding. QC-failed rows are counted, not silently removed; row-schema validity is not a model acceptance or accuracy decision. Run the exact-head CI workflow before accepting the audit. Before fitting, establish independent device/date holdouts, inspect QC-failure distribution and assess overlap with the older Zenodo 21910738 benchmark. Never use publisher-prediction columns or reference bands as model features. No coefficients may be copied into smartphone profiles. Tools #529 was superseded by #545, merged as 7ab72df4a3810381a5f3f3e736352d8b3e34a832; the earlier dataset's benchmark remains separate.

## Upstream decisions
- [SPECTACLE](https://github.com/monocle-h2020/camera_calibration): relative RAW characterization research; review exact file license and sensor basis before reuse.
- [Android Camera Samples](https://github.com/android/camera-samples): official acquisition reference; existing Android README cites pinned Camera2 RAW sample. Review existing implementation before any import.
- [PhotonCamera](https://github.com/bjzhou/PhotonCamera): Apache-2.0 core; separate third-party notices apply; photography processing is not optical calibration.
- [PAR Light Sensor](https://github.com/ryan-ext/PAR-Light-Sensor): BSD-2-Clause; sensor-specific, not phone calibration.
- [HKA-IES](https://github.com/HKA-IES/Calibration-Multi-Spectral-PAR-Sensor), [SpatialSpectralMonitoring](https://github.com/NMBU-BuildingPhysics/SpatialSpectralMonitoring), [OSpRad](https://github.com/troscianko/OSpRad): GPL-3.0; research references only in this change, no copied code.
- [AVFoundation](https://developer.apple.com/documentation/avfoundation): native API reference, not a reference measurement dataset.

No external source code or workbook bytes are vendored. The local network could not resolve Zenodo; public CI successfully downloaded and inspected the workbook in a temporary directory. Row-level qualification requires the latest exact-head workflow; no dataset bytes are committed. Physical phone calibration remains blocked by Thc #2856. No billing, deployment or existing calibration changes.
