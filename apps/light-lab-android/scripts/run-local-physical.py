#!/usr/bin/env python3
"""Run existing real Android instrumentation on an authorized local USB handset."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
from datetime import datetime, timezone

APP = "com.dtfgenetics.lightlab.diagnostics"
TEST = APP + ".test"
RUNNER = TEST + "/androidx.test.runner.AndroidJUnitRunner"
CASES = {
    "standalone": ("com.dtfgenetics.lightlab.PhysicalStandaloneMeterTest#physicalStandaloneStateAndLifecycle",
                   "light_lab_standalone_evidence", "thc-android-standalone-physical-test@2"),
    "website": ("com.dtfgenetics.lightlab.PhysicalWebsiteMeterTest#physicalSensorUpdatesProductionMeterAndDli",
                "light_lab_evidence", "thc-android-physical-acquisition-test@2"),
}


def run(args, timeout=60):
    return subprocess.run([str(a) for a in args], capture_output=True, text=True,
                          timeout=timeout, check=False)


def checked(args, timeout=60):
    result = run(args, timeout)
    if result.returncode:
        raise RuntimeError("Command failed: " + Path(str(args[0])).name + " (exit " + str(result.returncode) + ")")
    return result.stdout


def verify_apk(apk, expected_hash, tools, package):
    if not apk.is_file() or apk.suffix != ".apk":
        raise ValueError("APK missing")
    if not re.fullmatch(r"[0-9a-f]{64}", expected_hash):
        raise ValueError("Expected lowercase SHA-256")
    with apk.open("rb") as handle:
        actual = hashlib.file_digest(handle, "sha256").hexdigest()
    if actual != expected_hash:
        raise ValueError("APK hash mismatch")
    badging = checked([tools / "aapt", "dump", "badging", apk])
    match = re.search(r"^package: name='([^']+)'", badging, re.M)
    if not match or match[1] != package:
        raise ValueError("Unexpected APK identity")
    signature = checked([tools / "apksigner", "verify", "--print-certs", apk])
    certs = re.findall(r"^Signer #(\d+) certificate SHA-256 digest: ([0-9a-fA-F]{64})\s*$", signature, re.M)
    if len(certs) != 1 or certs[0][0] != "1":
        raise ValueError("Expected a single verified signer")
    return {"package": package, "sha256": actual, "certificateSha256": certs[0][1].lower()}


def parse_instrumentation(output, case, returncode):
    _, key, schema = CASES[case]
    records = []
    for line in output.splitlines():
        prefix = "INSTRUMENTATION_STATUS: " + key + "="
        if line.startswith(prefix):
            try:
                records.append(json.loads(line[len(prefix):]))
            except ValueError:
                pass
    evidence = records[0] if len(records) == 1 and isinstance(records[0], dict) else None
    passed = (returncode == 0
        and bool(re.search(r"^OK \(1 test\)\s*$", output, re.M))
        and bool(re.search(r"^INSTRUMENTATION_CODE: -1\s*$", output, re.M))
        and not bool(re.search(r"^INSTRUMENTATION_STATUS_CODE: -[12]\s*$|^FAILURES!!!|^INSTRUMENTATION_FAILED", output, re.M))
        and evidence is not None and evidence.get("schema") == schema
        and evidence.get("injectedReadings") is False and evidence.get("ppfdAccuracyVerified") is False)
    if passed:
        if case == "standalone":
            passed = (evidence.get("positiveAcquisitionObserved") is True and evidence.get("lifecyclePassed") is True
                and evidence.get("steadyOnChangeCaseObserved") is True
                and isinstance(evidence.get("observations"), int) and evidence["observations"] >= 8
                and type(evidence.get("maximumRepeatedHardwareAgeNs")) is int and evidence["maximumRepeatedHardwareAgeNs"] >= 2_000_000_000
                and type(evidence.get("unchangedHardwareTimestampAtLeastTwoSecondsObservations")) is int
                and evidence["unchangedHardwareTimestampAtLeastTwoSecondsObservations"] >= 1)
        else:
            passed = evidence.get("physicalAcquisitionObserved") is True and evidence.get("lifecycleChecksPassed") is True
    return {"passed": bool(passed), "evidence": evidence, "evidenceCount": len(records),
            "instrumentationExitCode": returncode, "opticalAccuracyVerified": False}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--adb", required=True, type=Path)
    p.add_argument("--build-tools", required=True, type=Path)
    p.add_argument("--serial", required=True, help="Explicit authorized adb device serial")
    p.add_argument("--app", required=True, type=Path)
    p.add_argument("--test", required=True, type=Path)
    p.add_argument("--app-sha256", required=True)
    p.add_argument("--test-sha256", required=True)
    p.add_argument("--revision", required=True, help="Source revision from successful same-run artifact metadata")
    p.add_argument("--case", required=True, choices=CASES)
    p.add_argument("--output", required=True, type=Path)
    p.add_argument("--confirm-install", action="store_true", help="Consent to install/update both test packages on selected device")
    args = p.parse_args()
    if not args.confirm_install:
        p.error("Explicit installation consent required")
    if not re.fullmatch(r"[0-9a-f]{40}", args.revision):
        p.error("Full source revision required")
    if not re.fullmatch(r"[A-Za-z0-9._:-]{1,128}", args.serial) or args.serial.startswith("-"):
        p.error("Invalid device selector")
    if args.output.exists():
        p.error("Use a new evidence directory")
    adb = [args.adb, "-s", args.serial]
    app = verify_apk(args.app, args.app_sha256, args.build_tools, APP)
    test = verify_apk(args.test, args.test_sha256, args.build_tools, TEST)
    if app["certificateSha256"] != test["certificateSha256"]:
        raise ValueError("App and instrumentation signatures differ")
    if checked([*adb, "get-state"]).strip() != "device":
        raise RuntimeError("Selected handset is not authorized and connected")
    qemu = checked([*adb, "shell", "getprop", "ro.kernel.qemu"]).strip()
    if qemu == "1" or args.serial.startswith("emulator-"):
        raise RuntimeError("Emulators cannot provide physical acceptance")
    args.output.mkdir(parents=True)
    report = {"schema": "thc-light-lab-local-android-run@1", "sourceCommitClaim": args.revision,
              "sourceClaimRequiresArtifactProvenance": True, "case": args.case,
              "app": app, "test": test, "startedAt": datetime.now(timezone.utc).isoformat(),
              "passed": False, "opticalAccuracyVerified": False, "status": "not-executed"}
    try:
        # -r preserves installed app data. Never uninstall, clear data, downgrade, or change device settings.
        checked([*adb, "install", "-r", args.app], timeout=120)
        checked([*adb, "install", "-r", "-t", args.test], timeout=120)
        result = run([*adb, "shell", "am", "instrument", "-w", "-r", "-e", "class", CASES[args.case][0], RUNNER], timeout=180)
        (args.output / "instrumentation.txt").write_text(result.stdout, encoding="utf-8")
        report.update(parse_instrumentation(result.stdout, args.case, result.returncode))
        report["status"] = "physical-acquisition-test-passed" if report["passed"] else "failed-or-inconclusive"
    except (RuntimeError, OSError, subprocess.TimeoutExpired) as error:
        report["status"] = "execution-error"
        report["errorType"] = type(error).__name__
    finally:
        (args.output / "report.json").write_text(json.dumps(report, indent=2, sort_keys=True)+"\n", encoding="utf-8")
    print(json.dumps(report, sort_keys=True))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
