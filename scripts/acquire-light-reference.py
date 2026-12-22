#!/usr/bin/env python3
"""Acquire or check the pinned Zenodo workbook; never activate a device profile."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from urllib.parse import urlparse
from urllib.request import HTTPRedirectHandler, build_opener, Request

DOI = "10.5281/zenodo.22004997"
NAME = "Final Dataset_PPFD Monitoring_Dataset_v1.0.xlsx"
URL = "https://zenodo.org/records/22004997/files/Final%20Dataset_PPFD%20Monitoring_Dataset_v1.0.xlsx?download=1"
MD5 = "6b0833b0efe8c11eeca91ecb4e4bffd0"
SHA256 = "1befcdf33532ec36f9f0dd7b7bf18fe929db2c1c3546d2967628d65c611d8868"
MAX_BYTES = 40 * 1024 * 1024


def check_stream(source, expected_md5=MD5, limit=MAX_BYTES, destination=None, expected_sha256=None):
    legacy = hashlib.md5(usedforsecurity=False)  # Publisher's transfer checksum, not authentication.
    strong = hashlib.sha256()
    total = 0
    while chunk := source.read(65536):
        total += len(chunk)
        if total > limit:
            raise ValueError("Workbook exceeds size limit")
        legacy.update(chunk)
        strong.update(chunk)
        if destination is not None:
            destination.write(chunk)
    if total == 0 or legacy.hexdigest() != expected_md5:
        raise ValueError("Empty workbook or publisher checksum mismatch")
    if expected_sha256 is None and expected_md5 == MD5:
        expected_sha256 = SHA256
    if expected_sha256 is not None and strong.hexdigest() != expected_sha256:
        raise ValueError("Pinned SHA-256 mismatch")
    return {"bytes": total, "md5": legacy.hexdigest(), "sha256": strong.hexdigest()}


def allowed_url(url):
    parsed = urlparse(url)
    return (parsed.scheme == "https" and parsed.netloc == "zenodo.org"
            and parsed.path.startswith("/records/22004997/files/"))


class RestrictedRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not allowed_url(newurl):
            raise ValueError("Refusing unapproved download redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download(directory):
    directory.mkdir(parents=True, exist_ok=True)
    target = directory / NAME
    if target.exists() or target.is_symlink():
        raise FileExistsError("Existing workbook: use --verify instead")
    opener = build_opener(RestrictedRedirect())
    with tempfile.TemporaryDirectory(dir=directory) as temp:
        staged = Path(temp) / "download"
        with opener.open(Request(URL, headers={"User-Agent": "THC-reference-audit/1"}), timeout=30) as response:
            if not allowed_url(response.geturl()) or response.status != 200:
                raise ValueError("Unexpected download response")
            with staged.open("xb") as output:
                info = check_stream(response, destination=output)
        os.link(staged, target)  # Atomic publication; never overwrite an existing file.
    return info


def report(info):
    return {"schema": "thc-reference-workbook-integrity@1", "doi": DOI,
            "source": URL, "filename": NAME, "license": "CC-BY-4.0",
            "authors": ["Andri Prima Nugroho", "Ardan Wiratmoko"],
            "sensor": "AS7265x", "reference": "LI-180", **info,
            "status": "checksum-matched-research-only", "rowSchemaValidated": False,
            "deviceProfileEligible": False, "physicalDeviceValidated": False}


class IntegrityTests(unittest.TestCase):
    def test_valid_bytes(self):
        payload = b"synthetic fixture"
        expected = hashlib.md5(payload, usedforsecurity=False).hexdigest()
        copied = io.BytesIO()
        info = check_stream(io.BytesIO(payload), expected, destination=copied)
        self.assertEqual(copied.getvalue(), payload)
        self.assertEqual(info["sha256"], hashlib.sha256(payload).hexdigest())
        self.assertEqual(info["bytes"], len(payload))

    def test_strong_checksum(self):
        payload = b"synthetic fixture"
        expected = hashlib.md5(payload, usedforsecurity=False).hexdigest()
        with self.assertRaisesRegex(ValueError, "SHA-256 mismatch"):
            check_stream(io.BytesIO(payload), expected, expected_sha256="0" * 64)

    def test_changed_bytes(self):
        with self.assertRaisesRegex(ValueError, "checksum mismatch"):
            check_stream(io.BytesIO(b"changed"))

    def test_empty(self):
        with self.assertRaises(ValueError):
            check_stream(io.BytesIO(b""), hashlib.md5(b"", usedforsecurity=False).hexdigest())

    def test_size_limit(self):
        with self.assertRaisesRegex(ValueError, "size limit"):
            check_stream(io.BytesIO(b"abc"), limit=2)

    def test_redirect_scope(self):
        self.assertTrue(allowed_url(URL))
        for bad in ("http://zenodo.org/records/22004997/files/a",
                    "https://zenodo.org.evil.test/records/22004997/files/a",
                    "https://zenodo.org/records/1/files/a"):
            self.assertFalse(allowed_url(bad))

    def test_report_never_activates(self):
        result = report({"bytes": 1})
        for key in ("rowSchemaValidated", "deviceProfileEligible", "physicalDeviceValidated"):
            self.assertIs(result[key], False)

    def test_no_overwrite(self):
        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp) / NAME
            target.write_bytes(b"keep")
            with self.assertRaises(FileExistsError):
                download(Path(temp))
            self.assertEqual(target.read_bytes(), b"keep")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--download", type=Path, metavar="DIRECTORY")
    mode.add_argument("--verify", type=Path, metavar="WORKBOOK")
    mode.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(IntegrityTests)).wasSuccessful() else 1
    if args.download is not None:
        info = download(args.download)
    else:
        with args.verify.open("rb") as source:
            info = check_stream(source)
    print(json.dumps(report(info), indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
