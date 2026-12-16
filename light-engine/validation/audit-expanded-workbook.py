#!/usr/bin/env python3
"""Validate expanded UGM research rows before any fitting or profile activation."""
import argparse
from collections import Counter, defaultdict
import datetime as dt
import json
import math
from pathlib import Path
import runpy
import unittest
import openpyxl

ROOT = Path(__file__).resolve().parents[2]
WAVELENGTHS = (410, 435, 460, 485, 510, 535, 560, 585, 610, 645, 680, 705, 730, 760, 810, 860, 900, 940)
RAW = tuple(f"as_raw_{w}nm_count" for w in WAVELENGTHS)
BANDS = tuple(f"ref_band_{w}nm_umol_m2_s" for w in WAVELENGTHS)
TARGET = "reference_ppfd_umol_m2_s"
REQUIRED = ("timestamp", "date", "time", "hst", "treatment", "session_id", "device_id",
            "position_id", "spectrum_id", "sample_interval_s", "elapsed_s", TARGET,
            "sync_offset_ms", "qc_pass") + RAW + BANDS


def number(value):
    return type(value) in (int, float) and math.isfinite(value)


def text_value(value):
    return isinstance(value, str) and bool(value.strip()) and value == value.strip()


def date_value(value):
    if isinstance(value, dt.datetime):
        return value.date() if value.time() == dt.time() else None
    if isinstance(value, dt.date):
        return value
    if isinstance(value, str):
        try:
            return dt.date.fromisoformat(value)
        except ValueError:
            return None
    return None


def time_value(value):
    if isinstance(value, dt.time):
        return value
    if isinstance(value, str):
        try:
            return dt.time.fromisoformat(value)
        except ValueError:
            return None
    return None


def timestamp_value(value):
    if isinstance(value, str):
        try:
            value = dt.datetime.fromisoformat(value)
        except ValueError:
            return None
    return value if isinstance(value, dt.datetime) and value.tzinfo is None else None


def qc_value(value):
    if type(value) is bool:
        return value
    if number(value) and value in (0, 1):
        return bool(value)
    if isinstance(value, str):
        if value.strip().lower() in ("1", "true", "pass"):
            return True
        if value.strip().lower() in ("0", "false", "fail"):
            return False
    return None


def audit_rows(rows, *, days=35, devices=3, sessions=315, samples=145, interval=300, columns=69):
    rows = iter(rows)
    headers = tuple(next(rows, ()))
    if (len(headers) != columns or len(set(headers)) != len(headers)
            or not all(text_value(h) for h in headers) or not set(REQUIRED).issubset(headers)):
        raise ValueError("Unexpected expanded dataset headers")
    idx = {h: headers.index(h) for h in REQUIRED}
    issues = Counter()
    group = defaultdict(dict)
    group_meta = {}
    dates = set()
    units = set()
    treatments = set()
    cells = set()
    qc = Counter()
    qc_types = Counter()
    span = []
    count = 0
    # Keep no source predictions, cumulative doses or reference-band values as model inputs.
    for row in rows:
        count += 1
        if count > sessions * samples:
            raise ValueError("Unexpected excess rows")
        if len(row) != len(headers):
            issues["row-width"] += 1
            continue
        r = {h: row[i] for h, i in idx.items()}
        if not all(text_value(r[k]) for k in ("session_id", "device_id", "treatment", "position_id", "spectrum_id")):
            issues["identity"] += 1
            continue
        date = date_value(r["date"])
        timestamp = timestamp_value(r["timestamp"])
        clock = time_value(r["time"])
        if date is None or timestamp is None or clock is None or timestamp.date() != date or timestamp.time() != clock:
            issues["timestamp-date-time"] += 1
            continue
        if not number(r["hst"]) or int(r["hst"]) != r["hst"]:
            issues["day-index"] += 1
        elapsed = r["elapsed_s"]
        if not number(elapsed) or elapsed not in range(0, samples * interval, interval) or r["sample_interval_s"] != interval:
            issues["elapsed-grid"] += 1
            continue
        sid = r["session_id"]
        meta = (date, r["device_id"], r["treatment"], r["position_id"], r["spectrum_id"], r["hst"])
        # Spectrum can vary within a lighting treatment. Record it as an observation, not session identity.
        stable_meta = meta[:4] + meta[5:]
        if sid in group_meta and group_meta[sid] != stable_meta:
            issues["session-metadata-changed"] += 1
        else:
            group_meta[sid] = stable_meta
        if elapsed in group[sid]:
            issues["duplicate-session-elapsed"] += 1
        else:
            group[sid][elapsed] = timestamp
        dates.add(date)
        units.add(r["device_id"])
        treatments.add(r["treatment"])
        cells.add((date, r["device_id"], r["treatment"]))
        quality = qc_value(r["qc_pass"])
        qc_types[type(r["qc_pass"]).__name__] += 1
        if quality is None:
            issues["unknown-qc"] += 1
        else:
            qc["pass" if quality else "fail"] += 1
        if not number(r[TARGET]) or r[TARGET] < 0:
            issues["reference-ppfd"] += 1
        else:
            span.append(r[TARGET])
        if not all(number(r[c]) and r[c] >= 0 for c in RAW):
            issues["raw-channels"] += 1
        if not all(number(r[c]) for c in BANDS):
            issues["reference-bands"] += 1
        if not number(r["sync_offset_ms"]):
            issues["sync-offset"] += 1
    expected_grid = set(range(0, samples * interval, interval))
    for points in group.values():
        if points.keys() != expected_grid:
            issues["incomplete-session"] += 1
        elif any((points[t] - points[0]).total_seconds() != t for t in expected_grid):
            issues["timestamp-elapsed-mismatch"] += 1
    if count != sessions * samples:
        issues["row-count"] += 1
    if len(group) != sessions:
        issues["session-count"] += 1
    if len(dates) != days:
        issues["date-count"] += 1
    if len(units) != devices:
        issues["device-count"] += 1
    if len(cells) != sessions or len(treatments) * len(dates) * len(units) != sessions:
        issues["incomplete-date-device-treatment-grid"] += 1
    return {"rows": count, "sessions": len(group), "dateBlocks": len(dates),
            "devices": sorted(units), "treatments": sorted(treatments),
            "dateRange": [min(dates).isoformat(), max(dates).isoformat()] if dates else [],
            "samplesPerSession": sorted(set(map(len, group.values()))),
            "intervalSeconds": interval, "qc": dict(qc), "qcTypes": dict(qc_types),
            "referencePPFDRange": [min(span), max(span)] if span else [],
            "issues": dict(issues), "rowSchemaValidated": not issues,
            "modelFitPerformed": False, "deviceProfileEligible": False,
            "physicalDeviceValidated": False}


def audit_workbook(path):
    inspect = runpy.run_path(str(Path(__file__).with_name("inspect-expanded-workbook.py")))
    inspect["bound_archive"](path)
    acquisition = runpy.run_path(str(ROOT / "scripts/acquire-light-reference.py"))
    with path.open("rb") as source:
        info = acquisition["check_stream"](source)
    book = openpyxl.load_workbook(path, read_only=True, data_only=True, keep_links=False)
    try:
        if book.sheetnames != ["DATASET"]:
            raise ValueError("Unexpected workbook sheet layout")
        sheet = book["DATASET"]
        if (sheet.max_row, sheet.max_column) != (45676, 69):
            raise ValueError("Unexpected worksheet dimensions")
        return {**acquisition["report"](info), **audit_rows(sheet.iter_rows(values_only=True)),
                "status": "research-only-row-audit"}
    finally:
        book.close()


def fixture():
    start = dt.datetime(2026, 1, 1, 6)
    rows = [REQUIRED]
    for elapsed in (0, 300):
        stamp = start + dt.timedelta(seconds=elapsed)
        rows.append((stamp, stamp.date(), stamp.time(), 1, "A", "S1", "D1", "P1", "B",
                     300, elapsed, 12.5, 0, True) + (4,) * 18 + (1.2,) * 18)
    return rows


class AuditTests(unittest.TestCase):
    def run_audit(self, rows):
        return audit_rows(rows, days=1, devices=1, sessions=1, samples=2, columns=len(REQUIRED))

    def test_valid(self):
        result = self.run_audit(fixture())
        self.assertTrue(result["rowSchemaValidated"])
        self.assertEqual(result["qc"], {"pass": 2})
        self.assertFalse(result["deviceProfileEligible"])

    def test_duplicate(self):
        rows = fixture()
        rows[2] = rows[1]
        result = self.run_audit(rows)
        self.assertIn("duplicate-session-elapsed", result["issues"])
        self.assertFalse(result["rowSchemaValidated"])

    def test_invalid_fields(self):
        for name, value, issue in ((TARGET, None, "reference-ppfd"), (RAW[0], -1, "raw-channels"),
                                   ("qc_pass", "?", "unknown-qc"), ("time", "12:00:00", "timestamp-date-time"),
                                   ("elapsed_s", 45, "elapsed-grid")):
            with self.subTest(name=name):
                rows = fixture()
                row = list(rows[1])
                row[REQUIRED.index(name)] = value
                rows[1] = tuple(row)
                self.assertIn(issue, self.run_audit(rows)["issues"])

    def test_bad_timestamp_spacing(self):
        rows = fixture()
        row = list(rows[2])
        row[0] += dt.timedelta(seconds=1)
        row[2] = row[0].time()
        rows[2] = tuple(row)
        self.assertIn("timestamp-elapsed-mismatch", self.run_audit(rows)["issues"])

    def test_qc_fail_not_silently_dropped(self):
        rows = fixture()
        row = list(rows[1])
        row[REQUIRED.index("qc_pass")] = False
        rows[1] = tuple(row)
        result = self.run_audit(rows)
        self.assertEqual(result["qc"], {"fail": 1, "pass": 1})
        self.assertTrue(result["rowSchemaValidated"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", nargs="?", type=Path)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        return 0 if unittest.TextTestRunner(verbosity=2).run(
            unittest.defaultTestLoader.loadTestsFromTestCase(AuditTests)).wasSuccessful() else 1
    if args.workbook is None:
        parser.error("Workbook required")
    result = audit_workbook(args.workbook)
    print(json.dumps(result, allow_nan=False, sort_keys=True))
    return 0 if result["rowSchemaValidated"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
