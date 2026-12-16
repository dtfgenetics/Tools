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
