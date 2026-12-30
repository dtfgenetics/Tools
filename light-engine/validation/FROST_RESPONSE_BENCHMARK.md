# Optical sensitivity and independent PPFD integration benchmark

Uses the pinned CC BY 4.0 FROST archive (DOI 10.5281/zenodo.8197128) and source-located
Fig.6 manufacturer-derived normalized AS7265x response curves. Fig.11 ASD FieldSpec
spectral irradiance columns retain the two published UTC observation labels and W/m²/nm
units. Neither the measured bare response counts nor manufacturer normalized responses
establish absolute phone sensitivity.

Run benchmark-frost-response.mjs on the generated optical-curves.json. The existing
spectralPhotonFlux calculation is compared to an independently written analytical
integral of wavelength times piecewise-linear irradiance, with no extrapolation over
missing or negative data. A mismatch greater than 1e-9 relative (with absolute floor
1e-9) fails the benchmark. This tests numerical PPFD/ePPFD computation, not independent
physical accuracy: the two calculations use the same measured spectrum and SI constants.
An incomplete source band is explicitly rejected rather than repaired.

A forward model integrates each tabulated manufacturer response against assumed
piecewise-linear spectral irradiance. The response product is integrated exactly on
the 1 nm source grid. The flat-spectrum fractions outside PAR and outside the nominal
center ±30 nm are modeled quantities over 350–1100 nm only. A synthetic equal-PAR pair,
with and without added 750–1100 nm radiation, tests infrared interference: true
calculated PPFD remains the same even when the modeled channel signal changes.
No measured absolute scale, diffuser, angular response or beyond-grid contribution
is inferred. This is not a deployed correction, a FROST instrument reproduction,
or a camera calibration.

Relevant upstream source:
- https://github.com/s-bear/camera-spectral-calibration/blob/921c2fad00801debb5aa5f5c33c1e6194db366e2/scripts/camera_response.py
  BSD-3-Clause method already adapted in calibration/narrowband-response.mjs.
- https://github.com/monocle-h2020/camera_calibration — SPECTACLE radiometric and spectral
  characterization; use as external scientific comparator, not copied coefficients.
- https://github.com/lilika-makabe/camera-sensitivity-estimation-with-grating — relative
  spectral sensitivity from known incident spectrum and direct/diffracted observations.
  Redistribution permission not established; no code/data copied.
- https://amt.copernicus.org/articles/16/3767/2023/ — published FROST method.

Actual phone optical accuracy requires paired same-plane reference measurements, exact
phone/lens/firmware/processing path, diffuser and spectrum, independent holdout
and uncertainty evidence. No new physical validation or runtime activation is permitted.
