#!/usr/bin/env python3
"""Verify an owner-signed experimental APK; never handle private keys."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

APP_ID = "com.dtfgenetics.lightlab.diagnostics"


def verify_metadata(badging, signature, expected_cert):
    if not re.fullmatch(r"[0-9a-f]{64}", expected_cert):
        raise ValueError("Expected a pinned lowercase SHA-256 certificate fingerprint")
    package = re.search(r"^package: name='([^']+)' versionCode='([0-9]+)' versionName='([^']+)'", badging, re.M)
    if not package or package[1] != APP_ID or int(package[2]) <= 0:
        raise ValueError("Wrong application identity or version")
    if re.search(r"^application-debuggable\s*$", badging, re.M):
        raise ValueError("Debuggable APK cannot be a release candidate")
    certs = re.findall(r"^Signer #(\d+) certificate SHA-256 digest: ([0-9a-fA-F]{64})\s*$", signature, re.M)
    if len(certs) != 1 or certs[0][0] != "1" or certs[0][1].lower() != expected_cert:
        raise ValueError("APK signer does not match the single pinned owner certificate")
    if not re.search(r"^Verified using v[23] scheme .*: true\s*$", signature, re.M):
        raise ValueError("APK lacks a verified v2/v3 signature")
    return {"applicationId": package[1], "versionCode": int(package[2]),
            "versionName": package[3], "certificateSha256": expected_cert}


def execute(tool, *args):
    return subprocess.run([str(tool), *map(str,args)], check=True,
                          capture_output=True, text=True, timeout=60).stdout


def verify(apk, tools, revision, expected_cert):
    if not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("Expected full source Git SHA")
    if not apk.is_file() or apk.suffix != ".apk" or apk.stat().st_size == 0:
        raise ValueError("APK missing or empty")
    execute(tools / "zipalign", "-c", "4", apk)
    badging = execute(tools / "aapt", "dump", "badging", apk)
    signature = execute(tools / "apksigner", "verify", "--verbose", "--print-certs", apk)
    metadata = verify_metadata(badging, signature, expected_cert)
    with apk.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    return {"schema": "thc-light-lab-owner-signed-candidate@1", **metadata,
            "sourceCommitClaim": revision, "file": apk.name, "bytes": apk.stat().st_size,
            "sha256": digest, "status": "experimental-signed-candidate-not-certified",
            "physicalAccuracyVerified": False, "publicDistributionApproved": False}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("apk", type=Path)
    p.add_argument("--build-tools", required=True, type=Path)
    p.add_argument("--revision", required=True)
    p.add_argument("--certificate-sha256", required=True)
    args=p.parse_args()
    print(json.dumps(verify(args.apk,args.build_tools,args.revision,args.certificate_sha256),
                     sort_keys=True,indent=2))


if __name__=="__main__":
    main()
