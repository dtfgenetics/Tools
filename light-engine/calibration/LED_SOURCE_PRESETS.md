# LED source presets

White LED presets use CIE LED-B2 (warm), LED-B3 (neutral), and LED-B5 (cool) representative spectral distributions. These are spectrum models, not phone calibration or proof of a particular fixture spectrum. Red/blue horticultural blends are not equivalent to the CIE RGB lamp and remain reference-calibration-only. No generic red/blue coefficient is supplied.

Data: CIE 2018, Relative spectral power distributions of illuminants representing typical LED lamps, 1 nm spacing. International Commission on Illumination, Vienna, AT. DOI https://doi.org/10.25039/CIE.DS.dhcw57sd
Dataset: https://files.cie.co.at/Publications-datasets/CIE_illum_LEDs_1nm.csv
Metadata: https://files.cie.co.at/Publications-datasets/CIE_illum_LEDs_1nm.csv_metadata.json
License for the derived preset data: Creative Commons Attribution-ShareAlike 4.0, https://creativecommons.org/licenses/by-sa/4.0/ . Changes: integrated relative spectra into conventional 400–700 nm photon flux divided by CIE photopic illuminance. CIE attribution must accompany redistributed/adapted preset data. No endorsement implied.

LED SHA-256: 2a065526e1502f138d5b96aa8c9b337320e08667aac028ab5ad428bf1179a4b7.
Photopic data and attribution: SPECTRAL_REFERENCE.md. Both official byte streams are checksum verified before preset generation. CIE metadata specifies zero extrapolation outside 380–780 nm; only this representative dataset is padded with zero to the integration domain. No missing fixture spectrum is silently padded.

Reproduce:
node light-engine/calibration/build-led-presets.mjs CIE_illum_LEDs_1nm.csv CIE_sle_photopic.csv

Custom source models require complete 360–830 nm relative spectral power, <=5 nm gaps, fixture/setting and source attribution. Run build-led-spectrum-profile.mjs with that JSON and official photopic CSV. The result supplies ppfdPerLux only. It cannot establish an absolute camera signal-to-lux scale or validate phone angular response. Scaling the relative SPD leaves the coefficient unchanged; this is explicitly tested.

Android reads actual hardware lux; the source menu needs no numerical reading input. Warm, neutral and cool LED options are approximate spectrum selections. Photoperiod remains a schedule choice rather than a light measurement. Stable-light DLI remains estimated, not measured full-day exposure. The native-to-website calibrated camera bridge remains separate from this optional hardware-lux estimator.
