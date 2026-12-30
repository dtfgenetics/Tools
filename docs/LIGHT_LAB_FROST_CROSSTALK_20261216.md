# FROST spectral response and crosstalk comparison

This research benchmark consumes the independently downloaded, checksum-pinned FROST
workbook extraction in the same read-only CI job. It compares the bare AS7265x
manufacturer-derived response in Fig.6 against the KG1 and KG3 manufacturer
transmission curves in Fig.8.

Reference: Heusinkveld, Mol and van Heerwaarden (2023),
https://doi.org/10.5194/amt-16-3767-2023, especially sections 3.1 and 3.5.
Data: https://doi.org/10.5281/zenodo.8197128 (CC BY 4.0).

Validate exactly 751 consecutive wavelengths (350–1100 nm), all 18 named response
columns and both transmission curves, complete finite nonnegative values, expected
source rows and units, and pinned archive/workbook identifiers. Reject filter
transmission outside [0,1]. No extrapolation or invented tails. The JSON identifiers
alone do not authenticate arbitrary external files; CI creates the intermediate
extraction directly from the pinned source bytes.

For each channel, integrate response times transmission over the available wavelength
window for a constant incident spectral energy density. Both curves are piecewise
linear; integrate their product exactly on each one-nanometer interval. Compare the
fractions below center minus 30 nm, above center plus 30 nm, from 1000–1100 nm,
and from 400–700 nm. Report total relative response throughput against the bare
curve. These fractions use the **truncated** measured-data window; the manufacturer
response curves are relative, not absolute detector sensitivities. This is an
independent flat-spectrum comparison inspired by the paper's crosstalk method,
not a reproduction of its full instrument or field calibration. Each filter is
applied hypothetically to each channel. No diffuser, actual source spectrum,
factory gain or exposure correction, measured bare response, or physical
instrument validation is included. Real source spectra can change the fractions.
No thresholds, coefficients or recommended physical filter configuration are
automatically activated.

Run:
```sh
python light-engine/validation/benchmark-frost-crosstalk.py --self-test
python light-engine/validation/benchmark-frost-crosstalk.py optical-curves.json --output crosstalk-research.json
```

Five synthetic numerical/contract tests exercise analytic integration, flat-spectrum
band fractions, constant filter scaling, malformed table rejection and provenance
checks. The real-data workflow produces the research comparison alongside the
source-located optical curves. Neither establishes smartphone PPFD accuracy.

Next: audit the Fig.9–10 diffuser transmission and Fig.11 reference irradiance units
and ranges, then reproduce a separately documented source-weighted calculation.
Do not use the truncated relative sensor curves as absolute phone calibration.
