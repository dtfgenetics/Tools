# Public research validation (laboratory only)

First source: Nugroho, Wiratmoko and Fawwaz Dzaky (2026), DOI [10.5281/zenodo.21910738](https://doi.org/10.5281/zenodo.21910738), CC BY 4.0. The published SHA-256 manifest is linked in source-manifest.json. Files are acquired into an explicit external cache, never committed. No source workbook or upstream executable notebook is bundled.

```sh
python -m pip install openpyxl==3.1.5
python light-engine/validation/acquire.py fetch --cache /tmp/thc-light-validation
python light-engine/validation/acquire.py inspect --cache /tmp/thc-light-validation
node light-engine/validation/benchmark.test.mjs
node light-engine/validation/run-benchmark.mjs normalized-observations.json
```

The first two steps are independently exercised by GitHub Actions. The first acquisition CI run (48121606523, head d32df0b28bf9c8f17184778f083fd5b63df9244e) passed SHA-256 verification and confirmed the workbook schema. The new adapter joins by record ID and cross-checks timestamps, date, day, scenario, lamp status, 10-minute cadence and the duplicated reference PPFD. Only eleven raw spectral channels and the independent reference PPFD are used; published prediction columns are ignored. Real-data results are emitted by the updated CI workflow.

Normalized JSON is an array of 3,600 paired rows with cycle (1–25), elapsedSeconds (0, 600, ... 85800 within cycle), lampOn (boolean), referencePPFD (nonnegative), channels (11 finite numbers in ascending wavelength order: 410, 435, 460, 485, 510, 535, 560, 585, 610, 645, 680 nm). Reject missing/duplicate/irregular cycles, invalid values and degenerate fits. The engine independently implements the published development-only median dark correction, wavelength-weighted empirical index, affine calibration, transition exclusion and frozen holdout PPFD and observed-span DLI evaluation. It does not import legacy prediction columns. The 144 samples span 85,800 seconds; no extrapolation for the final 600 seconds. No confidence interval or complete manuscript reproduction is claimed. Compare actual endpoint counts to published 1,108 development and 520 holdout only once the pinned workbook is mapped.

The benchmark is configuration-specific AS7265x versus LI-COR LI-180, not a universal phone calibration. No generated coefficients may enter a native device profile. No public application changes. Other sources are tracked for later acquisition; use the existing CIE downloader rather than duplicate it.

## AS7341 calibration sweep integrity

The HKA repository is pinned at 8c17ed346ef995e40cb1d68ea60b06ed35151d88. Four raw CSV files are read externally, with exact byte lengths and Git blob SHA-1 checks in CI. The separate inspector reports coverage, repeated wavelength counts, power range as recorded and maximum raw channel counts, without fitting any coefficients or inferring irradiance. No upstream GPL code or raw data is redistributed. The checked-in source-inspection summary is based on the full source content retrieved through GitHub (matching reported blob IDs and lengths); CI independently checks downloaded bytes. Run:

```sh
node light-engine/validation/inspect-as7341.test.mjs
node light-engine/validation/fetch-inspect-as7341.mjs
```

## Normalize and evaluate the verified workbook

```sh
python light-engine/validation/normalize_ugm_test.py
python light-engine/validation/normalize_ugm.py --cache /tmp/thc-light-validation --output /tmp/thc-light-observations.json
node light-engine/validation/run-benchmark.mjs /tmp/thc-light-observations.json
```

The output remains a separate research benchmark, not a downloadable phone profile. The full 25-day join and benchmark must pass on the checksum-pinned workbook; no real-data error metric is claimed until then.

## Prespecified multichannel comparison

The first real-data baseline run [48122739639](https://github.com/dtfgenetics/Tools/actions/runs/48122739639) joined all 3,600 rows and reproduced the eligible endpoint counts (1,108 development, 520 holdout). Baseline holdout MAE 1.8165, RMSE 2.2130 and bias -0.4825 µmol/m²/s; maximum absolute observed-span dose percentage error 2.8013%. These are dataset results only.

The new ridge regression uses eleven dark-corrected, standardized channels, with a prespecified penalty grid (0.001, 0.01, 0.1, 1, 10), an unpenalized intercept, and leave-one-development-cycle-out selection by mean cycle RMSE. Dark offsets and scaling are refit inside every development fold. The same eight previously examined holdout cycles are used for comparison only; they are not a fresh external confirmation. No final product calibration or superiority claim. Raw predictions are used for PPFD errors; nonnegative predictions for trapezoidal dose over 85,800 seconds, matching the baseline. No omitted boundary extrapolation.

Run `node light-engine/validation/compare-models.test.mjs` and `node light-engine/validation/run-model-comparison.mjs normalized-observations.json`. Real comparison results require the new exact-head CI run.

## Cross-unit spectral response transfer

The diagnostic compares the four pinned raw sweeps. Each wavelength uses the median of five raw-count/recorded-power ratios, without inferred irradiance units or dark correction. Actual in-band coverage is 402–700 nm (101 wavelengths); no extrapolation to 400 nm. Fit a scalar per channel on 51 alternating wavelengths and evaluate the other 50. Report unscaled and scaled RMSE normalized by held-out target RMS for all 12 ordered unit pairs and all 10 channels. This is a conditional response-shape diagnostic, not a calibration transfer: recorded power, gain, integration, optics, dark offsets and other setup differences may confound comparisons. Held wavelengths are interleaved within the same sweep, not an independent physical experiment. No profile transfer or calibration permission. CI downloads each source once, validates Git blobs and emits metrics. Run `node light-engine/validation/as7341-transfer.test.mjs` and `node light-engine/validation/fetch-inspect-as7341.mjs`.

## Jiang 2013 camera spectral sensitivity integrity audit (restricted source)

The original `camspec_database.txt` was retrieved from the Zenodo version record
[10.5281/zenodo.3245883](https://doi.org/10.5281/zenodo.3245883) and inspected
locally (24,473 bytes; MD5 and observed SHA-256 pinned in `source-manifest.json`).
[The publisher's database page](https://www.gujinwei.org/research/camspec/db.html)
identifies the copyright holder and CC BY-NC-SA 4.0 terms. A free application is
not necessarily noncommercial; no license clearance for public or commercial
runtime was established. No raw data, converted curves or fitted coefficients
are included here. The offline inspector accepts only a locally supplied original
file; no automatic download in CI or runtime. Obtain and use the file only where
permitted by its terms or separate permission.

The complete file has 28 unique camera labels, each with three 33-value channels
on the original 400–720 nm (10 nm) grid, for 2,772 finite, nonnegative values.
All 28 records have **exactly one channel with a unit peak**; none has three
unit peaks. The source description says channels are normalized separately;
this observed discrepancy must not be resolved by silently renormalizing curves
or measuring inter-channel gain from peak ratios. The file alone does not
establish the original response scaling, units of absolute responsivity, or
compatibility with a particular phone, camera, OS, processing path or diffuser.
The Nokia N900 is an older mobile camera example, not a match for current models.
Coverage ending at 720 nm also cannot establish all out-of-band response.

```sh
python3 light-engine/validation/audit-jiang-camspec.py --self-test
python3 light-engine/validation/audit-jiang-camspec.py --input /path/to/camspec_database.txt
```

The inspector checks both pinned checksums and exact length before parsing,
then validates record count, camera labels, wavelength sample counts and finite
values. Its output contains only aggregate audit metadata, not curves or a
calibration record. All runtime, absolute PPFD and redistribution eligibility
flags are false. The deterministic suite exercises synthetic parser fixtures;
this is source integrity/schema inspection, not sensor or optical validation.
