# Expanded workbook calibration transfer experiment

Source: DOI 10.5281/zenodo.22004997, CC BY 4.0, through the existing checksum-pinned and row-audited pipeline. No new dataset copies.

## Why not simply import Direct Standardization?

The MIT-licensed [Chemotools calibration transfer reference](https://chemotools.org/explore/calibration_transfer.html) explains paired-spectra standardization; its [DirectStandardization API](https://chemotools.org/methods/generated/chemotools.adaptation.DirectStandardization.html) maps target instrument spectra onto source instrument spectra. That approach requires comparable optical standards measured on both instruments. This workbook is not yet established as a same-plane shared-standard experiment. The new pairing audit checks shared date/treatment/elapsed, timestamp, position and spectrum labels and a descriptive 2% reference closeness screen. Even if all match, it does not infer common incident spectrum or geometry, and never enables direct standardization. No upstream source code is vendored.

## Implemented alternative

An independently implemented supervised affine response correction uses the existing source-only ridge model and three preselected early date blocks of real target-instrument reference data. Fit the source-only model on the other two units across the first 28 dates; fit a positive-slope affine correction on the target's first three dates only. Compare the source-only prediction, corrected prediction, and target-only ridge trained on those same three target dates. Evaluate all on the last seven dates of the target. No target holdout reference values enter model fitting. Report PPFD RMSE, MAE, bias and empirical P95 absolute percent error, plus trapezoidal observed 12-hour dose error and count outside the target reference range. The 2% pairing screen and three-date budget are experimental decisions, not calibrated tolerances or optimized choices.

The holdout dates were already examined by the previous benchmark. This is exploratory comparative evidence, not a fresh confirmatory study or zero-shot unseen-device result. It uses target reference data, requires a new independent test for a transferable profile, and does not yield calibrated smartphone coefficients, certified uncertainty or full-day DLI. The PPFD range count is a retrospective diagnostic using true reference values, not a runtime out-of-distribution guard.

## Execute

```sh
python3 light-engine/validation/reference-transfer-adaptation.py --self-test
python3 light-engine/validation/reference-transfer-adaptation.py '/tmp/light-reference/Final Dataset_PPFD Monitoring_Dataset_v1.0.xlsx'
```

The existing expanded workbook CI installs pinned NumPy/openpyxl/defusedxml and invokes both commands. Review exact-head logs before integration. No new dependency, physical tests, signing changes, runtime activation or production deployment.
