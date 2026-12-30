# Free iPhone calibration and reference audit — December 14, 2026

No compatible measured iPhone camera calibration was found in this bounded
search. No coefficient was invented or imported into a supported-device registry.
The existing iPhone17,1 rear capture pass is relative acquisition only.

## New sources checked

- [Readout DeviceCalibration.swift](https://github.com/leeyenkai/Readout/blob/fed7d7d27fc7858eafe43e6abd0a4957f017dca8/Readout/Model/DeviceCalibration.swift)
  mentions iPhone17,1 in an example comment, but its `lightMultipliers` dictionary
  is empty. An example multiplier is not a measured calibration dataset.
- [Apple SensorKit requirements](https://developer.apple.com/documentation/SensorKit/configuring-your-project-for-sensor-reading)
  require Apple's approved-research entitlement and a matching signed provisioning
  profile. A Flutter SensorKit wrapper does not grant that entitlement. This is
  not an available live consumer light-sensor route for the present application.
- [Samsung Galaxy A16 image/lux dataset](https://pmc.ncbi.nlm.nih.gov/articles/PMC13495587/)
  provides reference lux for fixed Galaxy A16 photographs, not our iPhone,
  processed-video method, diffuser or geometry. Its reference values cannot be
  paired with unrelated frames from the cloud rack.
- [Consumer camera calibration paper](https://dspace.stir.ac.uk/bitstream/1893/29782/1/oe-27-14-19075.pdf)
  describes relative RAW radiometry; it does not provide the absolute
  transmission/quantum efficiency needed to establish our incident PPFD scale.
- Generic camera exposure constants, camera format/identity tables, manufacturer
  fixture maps and public solar irradiance estimates do not supply a same-plane
  reference reading for a particular cloud-phone capture.

## A real free reference-instrument route

[PG&E's free tool lending program](https://www.pge.com/en/business-resources/business-education-and-tools.html?vnt=pec)
lists equipment for eligible customers and professionals. Its
[LI-COR LI-250 inventory entry](https://pge.myturn.com/library/inventory/show/167310)
explicitly says to reserve the matching sensor separately and lists the
**LI-190R Quantum PAR Sensor**. The photometric LI-210SA and pyranometer LI-200SA
are different instruments/bases and must not be substituted as PPFD references.

This is a possible no-purchase route, not an instrument obtained by this project.
Eligibility, current availability, pickup/shipping charges, loan conditions and
the sensor's current calibration record must be checked before arranging a loan.
No reservation, contact, account creation, agreement or charge was made.

The borrowed sensor and actual iPhone must be in the same controlled light field.
A remote device rack and a remotely located reference instrument do not provide
paired calibration measurements. No software-only method found in this search
removes that physical requirement.

## Evidence needed before a supported calibration can ship

Use the exact phone, camera, OS, processing/exposure basis, diffuser, spectrum and
measurement geometry intended for delivery. Record time-aligned accepted phone
windows and calibrated reference PPFD at several intensities; collect a separate
holdout session. Preserve the raw evidence, instrument calibration and identities.
Existing reference fitting requires at least three monotonic fit points and five
independent holdout windows. Do not extrapolate beyond the validated range.

The current native reference corpus accepts fixed-setting frame-EXIF captures;
automatic capture uses the separate synchronized-device-lock basis. They remain
intentionally incompatible. Automatic exposure/gain delivery needs its own
matched evidence and validation; renaming the schema or reusing a generic lux
coefficient would not establish that calibration.

## Repairs justified by the actual Android run

The Pixel Fold result reported 27.1 lux and estimated PPFD 0.389, but the main
meter rounded the positive PPFD to zero and DLI to 0.0. Display formatting now
keeps small positive values visible without changing the underlying calculation
or its unverified spectrum-estimate label. The shared DLI presentation is used
in Meter, phone output, schedules, map ranges and reports.

Backgrounding's exact native pause message is now presented as a pause with a
fresh-start action. Unknown sensor failures retain their error fallback. The
existing session, freshness, zero-light, saturation and calibration gates remain.
Simulated regression checks cover these changes; only a new physical execution
can verify the deployed phone behavior. These repairs do not create iPhone PPFD
calibration or turn calculated DLI into measured full-day exposure.
