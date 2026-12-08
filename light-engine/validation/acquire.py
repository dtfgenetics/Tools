#!/usr/bin/env python3
"""Bounded acquisition and schema inspection; public research data, not device profiles."""
import argparse
import hashlib
import json
import pathlib
import tempfile
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
SOURCE = json.loads((ROOT / "source-manifest.json").read_text())["sources"][0]

def verify(path, spec):
    if not path.is_file() or path.stat().st_size > spec["maxBytes"]:
        raise ValueError("Missing or oversized source: " + spec["name"])
    if hashlib.sha256(path.read_bytes()).hexdigest() != spec["sha256"]:
        raise ValueError("Checksum mismatch: " + spec["name"])

def acquire(cache):
    cache.mkdir(parents=True, exist_ok=True)
    for spec in SOURCE["files"]:
        target = cache / spec["name"]
        if target.exists():
            verify(target, spec)
            continue
        with tempfile.NamedTemporaryFile(dir=cache, delete=False) as temporary:
            tmp = pathlib.Path(temporary.name)
            try:
                request = urllib.request.Request(spec["url"], headers={"User-Agent": "THC-Light-Lab-research-validation/1"})
                with urllib.request.urlopen(request, timeout=60) as response:
                    data = response.read(spec["maxBytes"] + 1)
                if len(data) > spec["maxBytes"]:
                    raise ValueError("Download exceeds pinned size limit")
                temporary.write(data)
                temporary.flush()
                verify(tmp, spec)
                tmp.replace(target)
            finally:
                tmp.unlink(missing_ok=True)

def inspect(cache):
    import openpyxl
    for spec in SOURCE["files"]:
        verify(cache / spec["name"], spec)
    workbook = openpyxl.load_workbook(cache / SOURCE["files"][0]["name"], read_only=True, data_only=True, keep_links=False)
    try:
        result = {}
        for sheet in workbook:
            # Inspect labels only; no guessed header mapping, no execution of notebook code.
            rows = list(sheet.iter_rows(min_row=1, max_row=3, max_col=min(sheet.max_column or 128, 128), values_only=True))
            result[sheet.title] = {"declaredRows": sheet.max_row, "declaredColumns": sheet.max_column,
                                   "firstRows": [[str(v) if v is not None else None for v in row] for row in rows]}
        if not {"25d_Sensor", "25d_Reference"}.issubset(result):
            raise ValueError("Expected source sheets missing")
        print(json.dumps({"sourceId": SOURCE["id"], "sha256Verified": True, "sheets": result}, indent=2))
    finally:
        workbook.close()

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["fetch", "inspect"])
    parser.add_argument("--cache", type=pathlib.Path, required=True)
    args = parser.parse_args()
    (acquire if args.action == "fetch" else inspect)(args.cache)
