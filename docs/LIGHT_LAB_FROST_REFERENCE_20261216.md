# Independent FROST reference acquisition — 2026-12-16

Publisher: B. G. Heusinkveld, Wageningen University, FROST spectral measurements,
Zenodo DOI 10.5281/zenodo.8197128, version V1, 2023, CC BY 4.0.
Source: https://zenodo.org/records/8197128
Method: https://amt.copernicus.org/articles/16/3767/2023/

Acquire Data_Figures_AMT_FROST_Heusinkveld_et_al.202.xlsx.zip (publisher size
19.3 MB, MD5 30094297a11a809e4b53c385444d52e7). Use the existing bounded
stream checksum routine with the new publisher MD5. Record observed archive
and inner workbook SHA-256; first execution does not yet establish a pinned
SHA-256. No binary dataset is committed. CI uses a disposable directory,
limited compressed/expanded sizes, no filesystem extraction of archive members,
read-only workbook access and a bounded header preview. The next data admission
step must pin observed bytes and map actual worksheet ranges and units to the
publication before interpreting or fitting numeric records.

The publisher describes AS7265x spectral responses, ASD FieldSpec measurements
from March 11 and May 15, 2022, and diffuser/filter spectral data. This is
independent optical research material, not a matching phone calibration corpus.
The published method includes spectral response, diffuser and filter transmission,
and source spectral irradiance. No Gaussian response assumptions, missing
spectral tails, phone coefficients, or transferable diffuser constants are
created by this acquisition stage.

Other public leads:
- Samsung Galaxy A16 workplace illuminance, https://doi.org/10.5281/zenodo.20499311
  (analysis version 20657011, 5814 photographs with lux references, fixed
  manual still-photo method; not PPFD or synchronized iPhone BGRA evidence).
  Paper: https://pmc.ncbi.nlm.nih.gov/articles/PMC13495587/
- AS7341 multispectral PAR software release, https://doi.org/10.5281/zenodo.15479043
  and paper https://www.sciencedirect.com/science/article/pii/S0263224126004434 .
  Verify archive data contents and licenses before acquisition; source identified only.
- Consumer 360-degree camera RAW calibration, https://zenodo.org/records/10278731 .
- Camera spectral sensitivity database, https://zenodo.org/records/3245883 .
  These are research leads, not admitted calibration profiles.

Actual same-plane reference data for the supported phone, camera, processing
path, geometry, diffuser and spectrum remains a physical evidence requirement.
Synthetic tests are allowed for software verification, never as substitute data.


## Executed acquisition and second-stage optical extraction

Run 49785418798, job 153379074469 downloaded 19,257,343 bytes, matched publisher
MD5, opened the sole XLSX and inspected all 17 worksheets. Project-pinned archive
SHA-256 c37885752c2f7105a542313ab6f775ad01f615d5c70bca0643e89d0bc749c25b
and workbook SHA-256 39e57e4bc6b2c3536213f1e044930ae360099637135499c16d8dd8f6fc1ad2d8
are now enforced. These are independently observed fingerprints, not published
SHA-256 claims.

The extraction script preserves original row indices, wavelength values, missing
cells and signed observations from Fig.4 (measured long-pass transmission in
percent), Fig.6 (manufacturer normalized responses and measured bare sensor
responses in separate tables), and Fig.8 (interpolated manufacturer Schott
filter transmission in fractions). It checks observed column headers, reports
missing/negative values and wavelength order without silently clipping,
interpolating or inventing values. Fig.6 measured response is retained on its
source scale until method and normalization are independently reviewed. CI
publishes a versioned JSON research artifact, not a device profile. Fig.9–10
diffusers, Fig.11 FieldSpec spectra, Fig.12 temperature and Fig.13 angular
response require additional mapping/measurement-method review before admission.

## Focused smartphone calibration search

- Buryi 2026, DOI 10.1016/j.dib.2026.113134, Galaxy A16 JPEG/lux dataset
  v3 DOI 10.5281/zenodo.20657011 (5,814 records, fixed ISO 50, 1/50 s, 4000 K,
  45-degree angle, 31 cm). MIT code at
  https://github.com/buryianton/ai-lux-estimation/tree/e0c4d45bf0d630779129844c89b0472e210146a7 ;
  inspected data/README.md, evaluation/grouped_split.py and LICENSE. Companion
  https://github.com/buryianton/ai-lux-app implements per-device calibration
  and reflected-scene lux. No direct incident PPFD calibration is established.
  The pinned Zenodo version was not accessible through the public page lookup.
  Acquire metadata and small CSVs before images, not an inferred calibration.
  Explicitly exclude all lux labels (including central_lux), filename-derived
  fields, identifiers, and metadata from predictors; split by session/point.
- Ohtera et al., Sensors 2021 DOI 10.3390/s21154985: measured camera spectral
  sensitivity for 20 mobile phone cameras (including iPhone 12 Pro Max and
  Galaxy S20). Published Excel/TXT at https://ohlab.kic.ac.jp/ . Relative
  spectral shapes are not absolute incident PPFD scale; verify reuse terms.
- Makabe et al., ICCV 2025 DOI 10.1109/ICCV51701.2025.02530: official source
  https://github.com/lilika-makabe/camera-sensitivity-estimation-with-grating/blob/3316ba9ca3ccd93950444ea87eb07d5ba4a79ea9/data/cam_calib/iphone15promax.txt .
  Actual text inspected, blob ea24d63b765ff7ad3fd4369354211af7e2fa07dc;
  header CAMSS, 76 frequencies, relative RGB sensitivity. Repository LICENSE
  lookup returned 404; redistribution permission unconfirmed. Do not vendor
  this file or claim it matches our synchronized BGRA pipeline.
- Pracki et al. spectral sensitivity study DOI 10.3390/en15165847:
  measured ALS curves for Xiaomi 11T Pro, Samsung J7 and Xiaomi Redmi 4x.
  Useful cross-spectrum mismatch evidence, not an exact-device profile.
- Hegemann et al. DOI 10.48328/tudatalib-653: daylight spectra, 131 training
  and 84 test spectra including calculated and measured spectra; label
  source type and geometry separately. Not a phone/reference capture corpus.

For missing exact-device observations, the legitimate creation path is an
original paired acquisition campaign or licensed data contribution from a
researcher with matched phone/camera/method, diffuser, spectrum, settings,
geometry, time-aligned traceable reference and independent holdout evidence.
No loan, paid service, researcher contact or equipment access has been
arranged. Do not fabricate measurements or substitute proprietary app outputs.
