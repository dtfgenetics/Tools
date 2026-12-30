#!/usr/bin/env python3
"""Package a CI-built, aligned unsigned APK for offline owner signing."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import zipfile

APP_ID = "com.dtfgenetics.lightlab.diagnostics"
MAX_BYTES = 64 * 1024 * 1024


def inspect_badging(badging):
    match = re.search(r"^package: name='([^']+)' versionCode='([0-9]+)' versionName='([^']+)'", badging, re.M)
    if not match or match[1] != APP_ID or int(match[2]) <= 0:
        raise ValueError("Wrong release application identity or version")
    if re.search(r"^application-debuggable\s*$", badging, re.M):
        raise ValueError("Debuggable APK cannot be an unsigned release candidate")
    return {"applicationId": match[1], "versionCode": int(match[2]), "versionName": match[3]}


def inspect_unsigned(apk):
    if not apk.is_file() or apk.suffix != ".apk" or not 0 < apk.stat().st_size <= MAX_BYTES:
        raise ValueError("Missing, empty or oversized APK")
    # This is a guard for the known Gradle unsigned build, not a general APK security verifier.
    with zipfile.ZipFile(apk) as archive:
        names = archive.namelist()
        if "AndroidManifest.xml" not in names or "classes.dex" not in names:
            raise ValueError("Missing required APK entries")
        for name in names:
            if re.match(r"^META-INF/(?:[^/]+\.(?:SF|RSA|DSA|EC)|SIG-[^/]+)$", name, re.I):
                raise ValueError("Unexpected v1 signature entry")
        if archive.start_dir >= 16:
            with apk.open("rb") as source:
                source.seek(archive.start_dir - 16)
                if source.read(16) == b"APK Sig Block 42":
                    raise ValueError("Unexpected APK signing block")


def fingerprint(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def package(apk, output, revision, badging):
    if not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("Expected full source commit")
    metadata = inspect_badging(badging)
    inspect_unsigned(apk)
    digest = fingerprint(apk)
    output.mkdir(parents=True, exist_ok=False)
    filename = "thc-light-lab-unsigned-" + revision[:12] + ".apk"
    target = output / filename
    shutil.copyfile(apk, target)
    if fingerprint(target) != digest:
        raise ValueError("APK changed during packaging")
    manifest = {"schema": "thc-light-lab-unsigned-release-handoff@1",
        "status": "unsigned-candidate-not-installable", **metadata,
        "sourceCommit": revision, "file": filename, "bytes": target.stat().st_size,
        "sha256": digest, "ownerSigningRequired": True,
        "physicalAccuracyVerified": False, "publicDistributionApproved": False}
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    (output / "SHA256SUMS").write_text(f"{digest}  {filename}\n", encoding="utf-8")
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("revision")
    parser.add_argument("badging", type=Path)
    args = parser.parse_args()
    print(json.dumps(package(args.apk, args.output, args.revision,
                             args.badging.read_text(encoding="utf-8")), sort_keys=True))


if __name__ == "__main__":
    main()
