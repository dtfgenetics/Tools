#!/usr/bin/env python3
"""Inspect a locally supplied, pinned research file. Never export curves or profiles."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parent
SOURCE = next(s for s in json.loads((ROOT / "source-manifest.json").read_text())["sources"]
              if s["id"] == "jiang-camspec-2013")
SPEC = SOURCE["files"][0]
CHANNELS = ("r", "g", "b")
SAMPLES = SOURCE["expected"]["samplesPerChannel"]
RECORDS = SOURCE["expected"]["records"]


def verify_bytes(data):
    if len(data) != SPEC["bytes"]:
        raise ValueError("Pinned source byte length mismatch")
    md5 = hashlib.md5(data, usedforsecurity=False).hexdigest()
    sha256 = hashlib.sha256(data).hexdigest()
    if md5 != SPEC["md5"] or sha256 != SPEC["sha256"]:
        raise ValueError("Pinned source checksum mismatch")
    return {"bytes": len(data), "md5": md5, "sha256": sha256}


def inspect_curves(data, expected_records=RECORDS):
    """Strictly inspect the original four-line record structure, not normalized copies."""
    if not data or len(data) > SPEC["maxBytes"]:
        raise ValueError("Empty or oversized input")
    lines = data.decode("utf-8", errors="strict").splitlines()
    if len(lines) != expected_records * 4:
        raise ValueError("Unexpected camera record count or line structure")
    names = set()
    peak_counts = {str(i): 0 for i in range(4)}
    sample_count = 0
    for i in range(0, len(lines), 4):
        name = lines[i].strip()
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 ._+()/-]{0,127}", name):
            raise ValueError("Invalid camera label")
        if name.casefold() in names:
            raise ValueError("Duplicate camera label")
        names.add(name.casefold())
        peaks = []
        for c, line in zip(CHANNELS, lines[i+1:i+4]):
            tokens = line.split()
            if len(tokens) != SAMPLES:
                raise ValueError(f"Unexpected {c} wavelength sample count")
            try:
                values = [float(token) for token in tokens]
            except ValueError as exc:
                raise ValueError(f"Non-numeric {c} sample") from exc
            if any(not math.isfinite(v) or v < 0 or v > 1 for v in values):
                raise ValueError(f"Invalid {c} sensitivity sample")
            peak = max(values)
            if peak <= 0:
                raise ValueError(f"Empty response in {c} channel")
            peaks.append(peak)
            sample_count += len(values)
        peak_counts[str(sum(peak == 1 for peak in peaks))] += 1
    return {"cameraCount": len(names), "sampleCount": sample_count,
            "recordsByChannelsWithUnitPeak": peak_counts,
            "observedNormalization": ("one-unit-peak-per-record" if peak_counts["1"] == len(names)
                                      else "mixed-or-other-unit-peak-pattern")}


def audit(path):
    # Only original bytes; no network, no raw/derived curve exports, no profile wiring.
    with path.open("rb") as stream:
        data = stream.read(SPEC["maxBytes"] + 1)
    integrity = verify_bytes(data)
    result = inspect_curves(data)
    return {"schema": "thc-jiang-camspec-source-audit@1", "sourceId": SOURCE["id"],
            "doi": SOURCE["doi"], "source": SPEC["url"], "license": SOURCE["license"],
            "attribution": SOURCE["attribution"], "integrity": integrity,
            "wavelengthGridNm": {"start": 400, "end": 720, "step": 10}, **result,
            "publisherDescribedNormalization": "independent-channel-normalization",
            "normalizationConventionConfirmed": False, "interChannelGainQualified": False,
            "absoluteResponsivityAvailable": False, "absolutePPFDEligible": False,
            "runtimeEligible": False, "redistributionAuthorizedByAudit": False,
            "status": "checksum-matched-source-inspection-only"}


def fixture(name="Synthetic Camera", values=None):
    # Invented parser fixtures, never measured or imported from the restricted source.
    values = values if values is not None else [0.5] * SAMPLES
    return (name + "\n" + "\n".join(" ".join(map(str, row)) for row in
                                  (values, [1.0] * SAMPLES, [0.25] * SAMPLES)) + "\n").encode()


class AuditTests(unittest.TestCase):
    def test_valid_structure_and_normalization(self):
        result = inspect_curves(fixture(), 1)
        self.assertEqual(result["sampleCount"], 99)
        self.assertEqual(result["recordsByChannelsWithUnitPeak"], {"0": 0, "1": 1, "2": 0, "3": 0})
        self.assertEqual(result["observedNormalization"], "one-unit-peak-per-record")

    def test_do_not_assume_channel_peaks(self):
        self.assertEqual(inspect_curves(fixture(values=[1] * SAMPLES), 1)["recordsByChannelsWithUnitPeak"]["2"], 1)

    def test_duplicate_labels(self):
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            inspect_curves(fixture() + fixture("synthetic camera"), 2)

    def test_wrong_count(self):
        with self.assertRaisesRegex(ValueError, "record count"):
            inspect_curves(fixture())
        with self.assertRaisesRegex(ValueError, "sample count"):
            inspect_curves(fixture(values=[0.5] * (SAMPLES - 1)), 1)

    def test_bad_samples(self):
        for invalid in (float("nan"), float("inf"), -0.01, 1.01, "nonnumeric"):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                inspect_curves(fixture(values=[invalid] + [0.5] * (SAMPLES - 1)), 1)
        with self.assertRaisesRegex(ValueError, "Empty response"):
            inspect_curves(fixture(values=[0] * SAMPLES), 1)

    def test_bad_integrity(self):
        with self.assertRaisesRegex(ValueError, "byte length"):
            verify_bytes(fixture())
        with self.assertRaisesRegex(ValueError, "checksum"):
            verify_bytes(b"x" * SPEC["bytes"])

    def test_bad_label_and_oversize(self):
        with self.assertRaisesRegex(ValueError, "camera label"):
            inspect_curves(fixture("<script>"), 1)
        with self.assertRaisesRegex(ValueError, "oversized"):
            inspect_curves(b"x" * (SPEC["maxBytes"] + 1), 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--input", type=Path, help="Locally supplied original file; no automatic download")
    group.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        return 0 if unittest.main(argv=[sys.argv[0]], exit=False).result.wasSuccessful() else 1
    try:
        print(json.dumps(audit(args.input), indent=2, allow_nan=False))
    except (OSError, ValueError) as exc:
        print(f"Source audit rejected: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
