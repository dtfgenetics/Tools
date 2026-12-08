"""Create a reproducible manifest for a tested, explicitly non-production APK."""
import argparse
import hashlib
import json
import re
from pathlib import Path


def package(apk: Path, output: Path, revision: str, version: str, package_id: str) -> dict:
    if not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("Expected full Git commit SHA")
    if not re.fullmatch(r"[0-9A-Za-z][0-9A-Za-z.+-]{0,63}", version):
        raise ValueError("Invalid version")
    if package_id != "com.dtfgenetics.lightlab.diagnostics":
        raise ValueError("Unexpected application ID")
    if not apk.is_file() or apk.suffix != ".apk" or apk.stat().st_size == 0:
        raise ValueError("Missing or empty APK")
    output.mkdir(parents=True, exist_ok=True)
    filename = f"thc-light-lab-{version}-{revision[:12]}-diagnostic.apk"
    target = output / filename
    digest = hashlib.sha256()
    with apk.open("rb") as source, target.open("xb") as dest:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
            dest.write(chunk)
    manifest = {
        "schema": "thc-light-lab-android-diagnostic-release@1",
        "status": "experimental-debug-build-not-certified",
        "sourceCommit": revision,
        "applicationId": package_id,
        "versionName": version,
        "file": filename,
        "bytes": target.stat().st_size,
        "sha256": digest.hexdigest(),
        "limitations": ["Debug signing; not a production release", "No physical measurement accuracy certification"],
    }
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    (output / "SHA256SUMS").write_text(f"{manifest['sha256']}  {filename}\n", encoding="utf-8")
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("revision")
    parser.add_argument("version")
    parser.add_argument("package_id")
    args = parser.parse_args()
    package(args.apk, args.output, args.revision, args.version, args.package_id)
