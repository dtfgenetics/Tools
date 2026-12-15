"""Package an unprovisioned, exact-source iPhone app for owner-signed testing."""
import argparse
import hashlib
import json
import os
import plistlib
import re
import stat
import struct
import zipfile
from pathlib import Path

APP_ID = "com.dtfgenetics.lightlab.diagnostics"
FIXED_TEST = "PhysicalCameraUITests/testActualFixedSynchronizedRearCamera"


def physical_target(data):
    """Schemes without test plans emit v1; test plans emit v2 (Xcode contract)."""
    version = data.get("__xctestrun_metadata__", {}).get("FormatVersion", 1)
    if version == 1 and "TestConfigurations" not in data:
        targets = [v for k, v in data.items() if not k.startswith("__")]
    elif version == 2:
        configurations = data.get("TestConfigurations", [])
        if len(configurations) != 1:
            raise ValueError("Expected one physical test configuration")
        targets = configurations[0].get("TestTargets", [])
    else:
        raise ValueError("Unsupported xctestrun format")
    if len(targets) != 1 or not isinstance(targets[0], dict):
        raise ValueError("Expected one generated physical UI test target")
    target = targets[0]
    if "THCLightLabPhysicalUITests" not in target.get("TestBundlePath", ""):
        raise ValueError("Unexpected test bundle")
    return target


def select_fixed_test(source: Path, output: Path):
    """Keep the default suite intact; create an explicit one-case lab variant."""
    data = plistlib.loads(source.read_bytes())
    target = physical_target(data)
    if target.get("SkipTestIdentifiers") or target.get("OnlyTestIdentifiers"):
        raise ValueError("Do not overwrite an existing test selection")
    target["OnlyTestIdentifiers"] = [FIXED_TEST]
    with output.open("xb") as dest:
        plistlib.dump(data, dest)


def package(app: Path, output: Path, revision: str):
    if not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("Expected full source SHA")
    if not app.is_dir() or app.is_symlink() or app.suffix != ".app":
        raise ValueError("Expected a physical-device app directory")
    info = plistlib.loads((app / "Info.plist").read_bytes())
    executable = info.get("CFBundleExecutable")
    if (info.get("CFBundleIdentifier") != APP_ID or not isinstance(executable, str)
            or not executable or Path(executable).name != executable
            or "iPhoneOS" not in info.get("CFBundleSupportedPlatforms", [])
            or info.get("DTPlatformName") != "iphoneos"):
        raise ValueError("Wrong application identity or simulator build")
    if (app / "embedded.mobileprovision").exists():
        raise ValueError("Personal provisioning must not be published")
    license_source = Path(__file__).resolve().parents[3] / "light-engine/ios-signal/LICENSE.canopy"
    license_copy = app / "LICENSE.canopy"
    if not license_copy.is_file() or license_copy.is_symlink() or license_copy.read_bytes() != license_source.read_bytes():
        raise ValueError("App must bundle the unchanged Canopy MIT notice")
    binary = app / executable
    if binary.is_symlink() or binary.stat().st_size < 32:
        raise ValueError("Missing native executable")
    with binary.open("rb") as stream:
        magic, cpu = struct.unpack("<II", stream.read(8))
    if magic != 0xFEEDFACF or cpu != 0x0100000C:
        raise ValueError("Expected thin arm64 Mach-O, not a simulator executable")
    root = app.resolve()
    entries = sorted(app.rglob("*"))
    for entry in entries:
        if not entry.resolve().is_relative_to(root):
            raise ValueError("Application contains an escaping symbolic link")
        if entry.suffix in (".xctest", ".xctestrun") or entry.name == "locked-profile.json":
            raise ValueError("Test payload must not be in the installable app")
    output.mkdir(parents=True, exist_ok=True)
    filename = f"thc-light-lab-ios-{revision[:12]}-personal-development.ipa"
    archive = output / filename
    with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_DEFLATED) as dest:
        for entry in entries:
            name = "Payload/" + app.name + "/" + entry.relative_to(app).as_posix()
            mode = entry.lstat().st_mode
            if entry.is_symlink():
                item = zipfile.ZipInfo(name)
                item.create_system = 3
                item.external_attr = (stat.S_IFLNK | 0o777) << 16
                dest.writestr(item, os.readlink(entry))
            else:
                dest.write(entry, name)
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    manifest = dict(schema="thc-light-lab-ios-development-release@1", sourceCommit=revision,
                    status="owner-provisioned-development-not-calibrated", applicationId=APP_ID,
                    version=info.get("CFBundleShortVersionString"), minimumIOS=info.get("MinimumOSVersion"),
                    platform="iphoneos-arm64", file=filename, bytes=archive.stat().st_size, sha256=digest,
                    signing="requires-phone-owner-signing-and-provisioning", referenceCalibrationIncluded=False,
                    ppfdAccuracyVerified=False)
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    (output / "SHA256SUMS").write_text(f"{digest}  {filename}\n", encoding="utf-8")
    return manifest


def attach_cloud_test(archive: Path, output: Path):
    manifest_path = output / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    ipa = output / manifest["file"]
    if hashlib.sha256(ipa.read_bytes()).hexdigest() != manifest["sha256"]:
        raise ValueError("IPA changed after packaging")
    with zipfile.ZipFile(archive) as source:
        runs = [n for n in source.namelist() if n.endswith(".xctestrun")]
        if len(runs) != 1:
            raise ValueError("Expected one explicitly filtered xctestrun")
        data = plistlib.loads(source.read(runs[0]))
        target = physical_target(data)
        if target.get("OnlyTestIdentifiers") != [FIXED_TEST] or target.get("SkipTestIdentifiers"):
            raise ValueError("Cloud candidate must select only the new fixed capture test")
    if archive.parent.resolve() != output.resolve():
        raise ValueError("Cloud archive must be in the release directory")
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    manifest.update(cloudTestFile=archive.name, cloudTestSha256=digest,
                    cloudTestBytes=archive.stat().st_size, testSelection=FIXED_TEST)
    manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    (output / "SHA256SUMS").write_text(
        f"{manifest['sha256']}  {manifest['file']}\n{digest}  {archive.name}\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--revision")
    parser.add_argument("--select-fixed-test", type=Path)
    parser.add_argument("--attach-cloud-test", type=Path)
    args = parser.parse_args()
    if args.select_fixed_test:
        select_fixed_test(args.select_fixed_test, args.output)
    elif args.attach_cloud_test:
        attach_cloud_test(args.attach_cloud_test, args.output)
    else:
        package(args.app, args.output, args.revision)
