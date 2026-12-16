#!/usr/bin/env python3
"""Acquire and inspect publisher-checksummed FROST optical research; no calibration admission."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import runpy
import tempfile
import unittest
from urllib.parse import urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener
from zipfile import ZipFile
import openpyxl

ROOT = Path(__file__).resolve().parents[2]
NAME = "Data_Figures_AMT_FROST_Heusinkveld_et_al.202.xlsx.zip"
URL = "https://zenodo.org/records/8197128/files/" + NAME + "?download=1"
MD5 = "30094297a11a809e4b53c385444d52e7"
SHA256 = "c37885752c2f7105a542313ab6f775ad01f615d5c70bca0643e89d0bc749c25b"
WORKBOOK_SHA256 = "39e57e4bc6b2c3536213f1e044930ae360099637135499c16d8dd8f6fc1ad2d8"
LIMIT = 24 * 1024 * 1024
MAX_WORKBOOK = 64 * 1024 * 1024
MAX_EXPANDED = 512 * 1024 * 1024
check_stream = runpy.run_path(str(ROOT / "scripts/acquire-light-reference.py"))["check_stream"]
bound_workbook = runpy.run_path(str(Path(__file__).with_name("inspect-expanded-workbook.py")))["bound_archive"]

def allowed_url(url):
    p = urlparse(url)
    return p.scheme == "https" and p.netloc == "zenodo.org" and p.path == "/records/8197128/files/" + NAME

class Redirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not allowed_url(newurl):
            raise ValueError("Unexpected redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def inspect_archive(path):
    with ZipFile(path) as archive:
        members = archive.infolist()
        if not members or len(members) > 32 or len({m.filename for m in members}) != len(members):
            raise ValueError("Unexpected outer archive layout")
        if any(m.flag_bits & 1 or m.filename.startswith("/") or "\\" in m.filename or ".." in PurePosixPath(m.filename).parts for m in members):
            raise ValueError("Unsafe outer archive entry")
        if sum(m.file_size for m in members) > MAX_WORKBOOK:
            raise ValueError("Outer archive expansion exceeds limit")
        workbooks = [m for m in members if not m.is_dir() and m.filename.lower().endswith(".xlsx")]
        if len(workbooks) != 1:
            raise ValueError("Expected one XLSX workbook")
        m = workbooks[0]
        with archive.open(m) as source:
            data = source.read(MAX_WORKBOOK + 1)
        if not data or len(data) > MAX_WORKBOOK or len(data) != m.file_size:
            raise ValueError("Invalid workbook length")
    stream = io.BytesIO(data)
    bound_workbook(stream, limit=MAX_EXPANDED)
    stream.seek(0)
    book = openpyxl.load_workbook(stream, read_only=True, data_only=True, keep_links=False)
    try:
        if not 1 <= len(book.worksheets) <= 100:
            raise ValueError("Unexpected workbook sheet count")
        sheets = []
        for s in book.worksheets:
            # Bounded preview only. Wide figure worksheets are not normalized.
            rows = list(s.iter_rows(min_row=1,max_row=5,max_col=min(s.max_column or 64,64),values_only=True))
            sheets.append({"sheet":s.title,"declaredRows":s.max_row,"declaredColumns":s.max_column,
                           "previewColumns":min(s.max_column or 64,64),
                           "headerCandidates":[[v[:160] if isinstance(v,str) else None for v in row] for row in rows]})
        return {"workbook":m.filename,"workbookSha256":hashlib.sha256(data).hexdigest(),
                "archiveEntries":[m.filename for m in members],"sheets":sheets}
    finally:
        book.close()

def acquire(directory):
    directory.mkdir(parents=True,exist_ok=True)
    target=directory/NAME
    if target.exists() or target.is_symlink():
        raise FileExistsError("Existing archive; use --verify")
    with tempfile.TemporaryDirectory(dir=directory) as tmp:
        staged=Path(tmp)/"download"
        with build_opener(Redirect()).open(Request(URL,headers={"User-Agent":"THC-reference-audit/1"}),timeout=60) as response:
            if response.status!=200 or not allowed_url(response.geturl()):
                raise ValueError("Unexpected download response")
            with staged.open("xb") as output:
                info=check_stream(response,expected_md5=MD5,limit=LIMIT,destination=output,expected_sha256=SHA256)
        inspection=inspect_archive(staged)
        if inspection["workbookSha256"] != WORKBOOK_SHA256:
            raise ValueError("Pinned workbook SHA-256 mismatch")
        os.link(staged,target)
    return {**info,**inspection}

def report(info):
    return {"schema":"thc-frost-reference-preview@1","doi":"10.5281/zenodo.8197128",
            "source":URL,"license":"CC-BY-4.0","author":"B. G. Heusinkveld",
            "status":"publisher-md5-matched-structure-preview-research-only",
            "sha256PublisherPinned":False,"sha256ProjectPinned":True,"rowSchemaValidated":False,
            "deviceProfileEligible":False,"physicalDeviceValidated":False,**info}

class Tests(unittest.TestCase):
    def test_url(self):
        self.assertTrue(allowed_url(URL))
        self.assertFalse(allowed_url(URL.replace("https:","http:")))
        self.assertFalse(allowed_url(URL.replace("8197128","123")))
    def test_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            book=openpyxl.Workbook()
            book.active.title="synthetic"
            book.active.append(["wavelength","response"])
            buf=io.BytesIO()
            book.save(buf)
            book.close()
            p=Path(tmp)/"data.zip"
            with ZipFile(p,"w") as z:
                z.writestr("fixture.xlsx",buf.getvalue())
            r=inspect_archive(p)
            self.assertEqual(r["sheets"][0]["headerCandidates"][0],["wavelength","response"])
            with ZipFile(p,"w") as z:
                z.writestr("../fixture.xlsx",buf.getvalue())
            with self.assertRaises(ValueError):
                inspect_archive(p)
    def test_flags(self):
        self.assertFalse(report({})["deviceProfileEligible"])

def main():
    p=argparse.ArgumentParser(description=__doc__)
    g=p.add_mutually_exclusive_group(required=True)
    g.add_argument("--download",type=Path)
    g.add_argument("--verify",type=Path)
    g.add_argument("--self-test",action="store_true")
    a=p.parse_args()
    if a.self_test:
        return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Tests)).wasSuccessful() else 1
    if a.download:
        info=acquire(a.download)
    else:
        with a.verify.open("rb") as source:
            info=check_stream(source,expected_md5=MD5,limit=LIMIT,expected_sha256=SHA256)
        info.update(inspect_archive(a.verify))
        if info["workbookSha256"] != WORKBOOK_SHA256:
            raise ValueError("Pinned workbook SHA-256 mismatch")
    print(json.dumps(report(info),ensure_ascii=True,separators=(",",":")))
    return 0

if __name__=="__main__":
    raise SystemExit(main())
