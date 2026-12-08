# THC iOS diagnostic signal module
Two unmodified, MIT-licensed source files from Canopy, pinned in UPSTREAM.json, are used as an isolated Swift package for processed BGRA diagnostic capture, exposure stepping, and rolling statistics. Preserve LICENSE.canopy and provenance when distributing. The original THC checked wrapper rejects invalid frame dimensions, clipped/black frames, and invalid exposure metadata. It is not a RAW processor or calibrated optical meter; no physical units are emitted. Camera gain may be nonlinear and processed video may have undocumented tone curves. Do not ship as an absolute meter. No calibration data or application assets were imported.

Run: `swift test --package-path light-engine/ios-signal`

Next: collect timestamp-matched camera frames/metadata on actual hardware and compare RAW, processed video and ambient sensing independently. Use a reference instrument; do not infer absolute PPFD from a relative signal.
