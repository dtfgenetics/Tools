# Grouped coverage and applicability-domain research

This is an additive research benchmark for the checksum-pinned expanded UGM dataset (DOI 10.5281/zenodo.22004997), not a phone calibration or release gate replacement. The existing row audit checks the actual workbook MD5/SHA-256 and archive bounds before loading model data. No additional dependency or upstream source code is copied.

## Fixed design

Per physical AS7265x unit, use the first nine chronological dates to fit the existing ridge model, the next nineteen to set absolute residual and squared regularized Mahalanobis distance thresholds, and the final seven to evaluate. The last seven dates have already been examined in earlier research; this is not fresh confirmatory evidence.

The conformity score is the maximum absolute residual within a date block. At a nominal 95% target, use rank ceil((n+1)*0.95) of calibration date maxima; if the rank exceeds the number of groups, return unavailable, never replace it with a convenient finite interval. Nineteen calibration blocks are the minimum for a finite rank. No exchangeability or independence of dates is established.

Domain screening uses the fit-only feature means, scales, covariance, fixed 0.10 diagonal shrinkage and per-channel minima/maxima. Reject constant-channel changes, any channel outside the fit range, or distance beyond the calibration threshold. Neither a covariance score nor an in-range result proves optical compatibility. Report both unconditional holdout coverage and selective in-domain row coverage, plus rejected counts. Do not hide failures by conditioning on accepted rows.

The all-pass one-sided binomial lower bound is reported only as a hypothetical independent-group calculation: 0.05^(1/n) at 95% confidence. Fifty-nine independent all-pass groups are necessary for that lower bound to reach 95%; seven dates cannot demonstrate it. Chronological grouping does not itself establish independence. These are proposed research targets, not a metrological certification standard or a substitute for the existing physical holdout requirements.

## Execution

Run the existing expanded-workbook admission workflow, which obtains publisher-pinned bytes, verifies structure and QC, then executes the new grouped benchmark and its synthetic tests. For local execution use:
```sh
python3 light-engine/validation/benchmark-grouped-qualification.py --self-test
python3 light-engine/validation/benchmark-grouped-qualification.py /path/to/pinned-workbook.xlsx
```

No coefficients, uncertainty budget, live acceptance threshold or device profile are exported. Physical reference uncertainty, angular/spectral mismatch, installation-specific calibration, reproducibility and fresh confirmatory evidence remain mandatory for claims.