#!/usr/bin/env python3
"""Inspect only the checksum-admitted expanded UGM workbook; no normalization."""
import argparse
import io
import json
from pathlib import Path
import runpy
import tempfile
import unittest
from zipfile import ZipFile
import openpyxl

ROOT = Path(__file__).resolve().parents[2]
MAX_EXPANDED = 512 * 1024 * 1024
MAX_MEMBERS = 1024
MAX_SHEETS = 32
MAX_COLUMNS = 256


def bound_archive(path, limit=MAX_EXPANDED):
    with ZipFile(path) as archive:
        members = archive.infolist()
        if not members or len(members) > MAX_MEMBERS:
            raise ValueError("Unexpected workbook archive member count")
        if len({m.filename for m in members}) != len(members):
            raise ValueError("Duplicate workbook archive members")
        if any(m.flag_bits & 1 for m in members):
            raise ValueError("Encrypted workbook members")
        if sum(m.file_size for m in members) > limit:
            raise ValueError("Expanded workbook exceeds limit")


def inspect_workbook(path):
    bound_archive(path)
    book = openpyxl.load_workbook(path, read_only=True, data_only=True, keep_links=False)
    try:
        if not 1 <= len(book.worksheets) <= MAX_SHEETS:
            raise ValueError("Unexpected sheet count")
        sheets = []
        for sheet in book.worksheets:
            if sheet.max_column is not None and sheet.max_column > MAX_COLUMNS:
                raise ValueError("Sheet exceeds header inspection width")
            # Limit preview to header candidates; do not infer record mapping or expose data rows.
            rows = list(sheet.iter_rows(min_row=1, max_row=3,
                       max_col=min(sheet.max_column or MAX_COLUMNS, MAX_COLUMNS), values_only=True))
            candidates = [[str(v)[:256] if isinstance(v, str) else None for v in row] for row in rows]
            sheets.append({"sheet": sheet.title, "declaredRows": sheet.max_row,
                           "declaredColumns": sheet.max_column, "headerCandidates": candidates})
        return sheets
    finally:
        book.close()


class InspectTests(unittest.TestCase):
    def test_synthetic_schema(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "fixture.xlsx"
            book = openpyxl.Workbook()
            book.active.title = "synthetic"
            book.active.append(["session_id", "reference"])
            book.active.append([1, 25])
            book.save(path)
            book.close()
            result = inspect_workbook(path)
            self.assertEqual(result[0]["sheet"], "synthetic")
            self.assertEqual(result[0]["declaredRows"], 2)
            self.assertEqual(result[0]["headerCandidates"][0], ["session_id", "reference"])
            self.assertEqual(result[0]["headerCandidates"][1], [None, None])

    def test_expansion_limit(self):
        stream = io.BytesIO()
        with ZipFile(stream, "w") as archive:
            archive.writestr("payload", b"abc")
        stream.seek(0)
        with self.assertRaisesRegex(ValueError, "exceeds limit"):
            bound_archive(stream, limit=2)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", nargs="?", type=Path)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        if args.workbook is not None:
            parser.error("Choose self-test or workbook")
        return 0 if unittest.TextTestRunner(verbosity=2).run(
            unittest.defaultTestLoader.loadTestsFromTestCase(InspectTests)).wasSuccessful() else 1
    if args.workbook is None:
        parser.error("Workbook required")
    acquisition = runpy.run_path(str(ROOT / "scripts/acquire-light-reference.py"))
    with args.workbook.open("rb") as source:
        info = acquisition["check_stream"](source)
    result = acquisition["report"](info)
    result["status"] = "checksum-matched-schema-preview-research-only"
    result["sheets"] = inspect_workbook(args.workbook)
    print(json.dumps(result, ensure_ascii=True, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
