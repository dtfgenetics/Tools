# Light Lab release requirements • 17 December 2026

The web tool and the automatic phone meter have separate acceptance criteria. Keep the manual calculator, local history and map available when a sensor is unsupported. Keep phone estimates experimental until the specific device and optical setup pass physical testing.

## What the website serves

A read-only comparison of the 31 static dependencies in the Light Lab inventory against the camera candidate (0451ce1a) found 28 matches. The HTML entry point is counted separately. The site returned HTTP 200 for each dependency. Hashes below are SHA-256 prefixes. Recheck after publication, since this is a dated observation.

| Module | Served | Candidate | Required behavior |
| --- | --- | --- | --- |
| Reading | 08f61c30d824d3bc | acaa0b540c803f00 | Distinguish repeated display values from physical observations in the log. |
| Browser calibration | 4df6bebe51e5e36c | Recompute from the final commit | Limit estimates to independent validation coverage and require fresh events when collecting evidence. |
| Camera optics | 9ea7ff1340956a2a | ac2baff77a6d5755 | Reject stable image signals outside the independently checked interval. |

## Software acceptance

1. Review [the sensor event change](https://github.com/dtfgenetics/Tools/pull/571) and [the camera range change](https://github.com/dtfgenetics/Tools/pull/572) together. Both touch the same HTML file. Preserve both sets of handlers and retest the combined commit. Repeated Android on-change state may describe the display. A repeated timestamp cannot add another calibration sample.
2. Run the full deterministic suite with Node 20 or later, the experience audit, Light Lab camera and calibration browser workflows, and the offline inventory build. Check permission denial, timeouts, backgrounding, restart, camera changes and stale transfers. A static inventory alone does not establish offline operation.
3. Use a synthetic 50–150 brightness fit and 60–140 independent check. Block 55 and 145, retain 60 and 140, recover at 100, confirm 500 PPFD at 12 hours gives 21.6 mol/m²/day and save one labeled snapshot. These numbers test the software only.
4. Sync the tested canonical merge into dtfgenetics/Thc through its pinned mirror workflow. Require matching source bytes, the protected publication workflow and a rollback target. Run npm run verify:live against the published version. Compare the normal and cache-busted /ppfd-chart/ responses and verify the imports actually used by a mobile browser. A successful build or HTTP 200 alone cannot close the release.

## Physical acceptance still open

Track paired measurements in [Thc issue 2856](https://github.com/dtfgenetics/Thc/issues/2856). The hardware evidence must be reproducible without copying an unrelated app's calibration.

- Record physical device and camera or sensor identity, software versions, actual acquisition settings and processing mode, diffuser, geometry, source spectrum, intensity, timestamps, reference meter identity and calibration record. Use synchronized measurements in the same plane with a 400–700 nm quantum reference. Keep raw observations, provenance and reuse permission.
- Collect separated fit and validation readings across the intended operating range. For browser camera screening use at least three distinct fit intensities and five independent validation captures at three or more distinct signals. Current screening limits are mean absolute percentage error at most 10% and 95th percentile absolute percentage error at most 15%. These are engineering thresholds, not a general accuracy claim. Report individual errors, drift and uncertainty. Do not extend the limits to another device, sensor, lighting spectrum or diffuser.
- On Android and iPhone verify physical PPFD, DLI handoff, pause and recovery, invalidation after a setup change and the distribution path to a visitor's phone. Keep manual entry available. Reject incompatible public data, synthetic replay and relative camera brightness as evidence of absolute accuracy.
