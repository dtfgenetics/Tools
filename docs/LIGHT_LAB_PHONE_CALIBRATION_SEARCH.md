# Online phone calibration search — December 10, 2026

No compatible, measured absolute PPFD calibration profile was found in the inspected public sources below. This is a bounded search result, not a claim that no such data exists. The app's Android TYPE_LIGHT path continues to use hardware lux and labeled spectrum estimates; the iPhone processed-video path remains gated on matching measured reference evidence.

| Source inspected | Evidence | Compatibility decision |
| --- | --- | --- |
| [Canopy calibration.json](https://github.com/waleedrizwan/canopy/blob/a6a76c87ceb9bc958130f87dceebc43d6aa7b316/Core/Sources/CanopyCore/Resources/calibration.json) | MIT; phoneModel and signalMethod are null; kBase and lightTypes are empty | No coefficients to import. Existing signal-code reuse does not supply physical calibration. |
| [SPECTACLE camera calibration](https://github.com/monocle-h2020/camera_calibration) and [paper](https://arxiv.org/abs/1906.04155) | Published smartphone linearity, bias, gain, flat-field and spectral-response work, including older iPhones and Galaxy devices; methodology uses RAW data and relative radiometric units | Useful correction research, not a drop-in absolute PPFD scale for our processed iPhone BGRA stream or Android ALS. No GPL source was imported into the app for this audit. |
| [SPECTACLE database repository](https://github.com/monocle-h2020/spectacle_db/tree/564817d1cc42acb06972ea057c4e4581e2103503) | The inspected SMG950F metadata JSON contains MongoDB collection/index metadata, not measured response coefficients. A direct HTTPS request later recovered the published data host; see the inspected export inventory below. | Filenames identifying phone models are not calibration datasets. Do not generate runtime profiles from these indexes. |
| [Smartphone above-water radiometry study](https://www.frontiersin.org/journals/remote-sensing/articles/10.3389/frsen.2022.940096/full) | Real iPhone SE/Galaxy S8 RAW work with reference radiometers; authors explicitly state their regression is not a general absolute iPhone calibration due to exposure choices | Evidence for the method; unrelated geometry/processing and ratios do not establish our incident PPFD calibration. Linked Zenodo archive was not acquired; API returned 403 during inspection. |
| [Photone support](https://growlightmeter.com/support/) and [white paper](https://growlightmeter.com/assets/static/photone-whitepaper.pdf) | Describes device-specific camera calibration and diffuser requirements, with ALS fallback on unsupported Android models | Performance reports for Photone are not reusable coefficients for our camera pipeline. No downloadable coefficient table or redistribution permission was identified in inspected materials. |

Calibration acceptance remains model/setup/algorithm matched measured evidence plus held-out reference checks. Physical cloud test bundles are documented in [LIGHT_LAB_PHYSICAL_DEVICE_TESTING.md](LIGHT_LAB_PHYSICAL_DEVICE_TESTING.md); their execution and optical accuracy are distinct gates.


## Published database exports actually acquired

The initial web-reader access to the host failed, but direct HTTPS succeeded. These newline-delimited JSON exports were downloaded and parsed from the links on [the author's data index](https://spectacle.ddq.nl/data/). Public device/location identifiers were not imported into the repository or runtime.

| Export | Records | SHA-256 | Inspected content |
| --- | ---: | --- | --- |
| exp_dev_android_cameraCharacteristics.json | 38 | 4ea64dbb851d4e01ae4ccf55a4190a59f667b9290c99d8c4e349659de68ab47c | Android camera capability, geometry, sensor ranges and black/white levels. No lux/PPFD calibration observations. |
| exp_dev_SMG950F.json | 15 | 63217a8f337af723e9ba4b207e61fd9677ba87c0978ae78680b4afd41128b113 | Galaxy S8 camera-characteristics records; lens intrinsic calibration describes geometry, not an absolute photon scale. |
| exp_dev_spectacledata.json | 263 | 200bf008667ad11aa4b9f8f7fca230ebbf200570de4e92d6c3293d60539d844e | iOS platform/device survey records; no measured response, lux, PPFD or reference-pair fields in the inspected schema. |

The files do not supply the missing absolute calibration. Their model identifiers must not be interpreted as evidence that Light Lab is calibrated for those models. The physical tests remain necessary, and their acquisition results still need matched reference observations for an optical accuracy claim.

## Follow-up search — December 12, 2026

- [Canopy's current public calibration file](https://raw.githubusercontent.com/waleedrizwan/canopy/main/Core/Sources/CanopyCore/Resources/calibration.json) still contains null phone/signal identifiers and empty `kBase`/`lightTypes` arrays. Its MIT capture implementation does not supply missing coefficients.
- [LumenLeaf's public README](https://github.com/Lapnito/lumenleaf/blob/main/README.md) describes a similar camera/ALS, diffuser and spectrum flow but explicitly says its implementation and calibration tables are not open source. No calibration tables were acquired or copied. Its advertised accuracy is not Light Lab validation.
- [Lucassen et al., Smartphone-based measurement of the melanopic daylight efficacy ratio](https://library.imaging.org/admin/apis/public/api/ist/website/downloadArticle/cic/27/1/art00062) provides an illuminance regression for RAW measurements of two selected color patches, tested on three phone models around150–3250lx. The patch geometry, RAW processing and tested models do not match our front-camera BGRA stream. Its fitted constants cannot be enabled as a generic phone calibration.

Next physical runs preserve bounded numeric acquisition diagnostics and test front/rear cameras separately. An accepted window is still only acquisition evidence; absolute calibration requires matching paired references and independent validation.
