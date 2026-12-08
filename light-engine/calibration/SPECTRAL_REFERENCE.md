# CIE spectral reference integration

Roadmap system 4. Calculates illuminance, foot-candles, PPFD (400–700 nm), ePPFD (400–750 nm), CIE 1931 XYZ and xy chromaticity from a supplied calibrated absolute spectral irradiance distribution. Does not reconstruct spectra from a phone camera; does not calculate CCT yet. CCT requires a validated Planckian-locus algorithm and a distance-to-locus applicability check.

Data sources: International Commission on Illumination (CIE), Vienna, AT, 2019.
- [Photopic luminous efficiency](https://doi.org/10.25039/CIE.DS.dktna2s3)
- [1931 2-degree observer](https://doi.org/10.25039/CIE.DS.xvudnb9b)

Both official metadata files specify CC BY-SA 4.0 and SHA-256 hashes pinned in spectral-reference.mjs. Data are not bundled; retain original attribution and share-alike terms for redistributed/adapted data. The fetch script verifies bytes before writing. Use a new output directory; it never overwrites existing files. If the CIE host is unavailable, obtain unmodified files directly from the dataset pages and verify via the loader. Do not substitute approximated curves or guessed coefficients.

Run:
`node light-engine/calibration/fetch-cie-data.mjs /path/to/new-cie-dir`
`node light-engine/calibration/spectral-report.mjs spectrum.json /path/to/CIE_sle_photopic.csv /path/to/CIE_xyz_1931_2deg.csv`

Input schema: {"schema":"thc-light-spectral-irradiance@1","units":"W/m2/nm","kind":"absolute-spectral-irradiance","referenceInstrument":"instrument label","referenceCalibrationId":"calibration record ID","samples":[{"nm":360,"wattsPerM2PerNm":0.01}, ...]}.
Require complete 360–830 nm coverage and gaps no greater than 5 nm; the instrument must have appropriate spectral resolution. The supplied reference labels are attestations, not proof of traceability. Narrow spectral features may require much finer sampling. Photopic and XYZ use integration of piecewise-linear samples and 1 nm CIE responses; lux = 683 times the photopic integral. The XYZ scale uses 683 for absolute irradiance inputs; x/y are dimensionless. No claims of certified accuracy, calibration, or phone compatibility. Regression fixtures are synthetic mathematical tests, not physical spectra.
