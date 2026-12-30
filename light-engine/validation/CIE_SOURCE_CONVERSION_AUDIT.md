# Source-specific PPFD conversion verification

This research audit compares the existing lux conversion presets with the publisher-checksummed CIE spectra:

| Dataset | DOI | Grid |
|---|---|---|
| CIE D65 | 10.25039/CIE.DS.hjfjmt59 | 300–830 nm, 1 nm |
| CIE A | 10.25039/CIE.DS.8jsxjrsn | 300–830 nm, 1 nm |
| CIE representative LED illuminants | 10.25039/CIE.DS.vgssnyfg | 380–780 nm, 5 nm |
| CIE photopic luminous efficiency | 10.25039/CIE.DS.dktna2s3 | 360–830 nm, 1 nm |

All files are acquired from https://files.cie.co.at/Publications-datasets/ and verified by SHA-256 before evaluation. The nine 5 nm LED illuminants independently check the earlier 1 nm preset table; they do not silently replace it. CIE 2018/2019, International Commission on Illumination, Vienna, AT; derived ratios retain CC BY-SA 4.0 attribution (https://creativecommons.org/licenses/by-sa/4.0/). Source metadata: https://cie.co.at/data-tables . The 1 nm LED metadata URL could not be reverified in this research pass; the existing checksum and prior source provenance remain unchanged.

The calculation divides integrated 400–700 nm photon flux by photopic lux (683 lm/W times the irradiance-weighted V(lambda) integral). For the CIE LED table, zero extrapolation is specified in its metadata: lux integration uses only 380–780 nm, without creating interpolation ramps outside the table. The ratio is amplitude-independent. At 10,000 lux, each representative spectrum yields its own calculated PPFD. These are model values, not phone measurements.

The audit also computes lux and PPFD for the original measured FROST FieldSpec spectra from DOI 10.5281/zenodo.8197128 (CC BY 4.0). It checks the entire 360–830 nm band for completeness, rejects negative/missing data and compares two photopic integration implementations. The existing daylight factor 0.0185 is compared against these observations and D65; this is spectral conversion error, not sensor error. FROST values are not phone calibration pairs.

Public smartphone relative sensitivity data: https://ohlab.kic.ac.jp/index/mobilespec_database (Tominaga, Nishi and Ohtera, Sensors 2021, DOI 10.3390/s21154985) lists Excel/TXT records for 20 devices including iPhone 12 Pro Max, Galaxy S20 and Pixel 4. The data characterize relative RGB response; they do not supply absolute incident PPFD gain, exact current firmware/processed BGRA transfer or matching diffuser calibration. Redistribution terms for the individual data files are not yet confirmed; do not import them into runtime. Jiang's dataset at https://www.gujinwei.org/research/camspec/db.html is CC BY-NC-SA 4.0, so keep separate from commercial runtime use without appropriate permission. Exact device optical scale remains unverified.

Run the self-test and real-data workflow in light-lab-frost-reference.yml. No new runtime presets, inferred sensitivity, reference certification or physical validation are authorized by this audit. Existing physical gates remain unchanged.
