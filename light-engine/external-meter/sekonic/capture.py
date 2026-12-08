"""Sekonic ambient measurement adapter; instrument reports are not THC calibration."""
import argparse
import datetime
import hashlib
import json
import math
import pathlib
import sys

MODELS = ("C-700", "C-800", "C-800-U", "C-7000")
MAX_FRAME = 2380

def finite_number(value, label, lo, hi):
    try:
        n = float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError("Invalid " + label) from exc
    if not math.isfinite(n) or not lo <= n <= hi:
        raise ValueError("Invalid " + label)
    return n

def optional_number(value, label, lo, hi):
    if value in ("Under", "Over"):
        return None
    return finite_number(value, label, lo, hi)

def normalize(measurement, model, origin, calibration_id, digest=None, firmware=None):
    if model not in MODELS or origin not in ("offline-frame", "live-usb"):
        raise ValueError("Unsupported model or origin")
    if not isinstance(calibration_id, str) or not calibration_id.strip() or len(calibration_id)>200:
        raise ValueError("Reference calibration ID required")
    if measurement.LimFlag != 0:
        raise ValueError("Instrument limit flag set")
    lux = finite_number(measurement.Illuminance.Lux, "lux", 0, 200000)
    ppfd = optional_number(measurement.PPFD, "PPFD", 0, 9999.9)
    cct = optional_number(measurement.ColorTemperature.Tcp, "CCT", 1563, 100000)
    duv = optional_number(measurement.ColorTemperature.Delta_uv, "Duv", -0.1, 0.1)
    samples = measurement.SpectralData_1nm
    if len(samples) != 401:
        raise ValueError("Incomplete 380–780 nm spectrum")
    values = [finite_number(v, "spectral sample", 0, 1e12) for v in samples]
    if not any(v > 0 for v in values):
        raise ValueError("Empty spectrum")
    return {
        "schema": "thc-light-sekonic-reference@1",
        "status": "instrument-reported-not-independently-verified",
        "model": model, "origin": origin, "firmware": firmware,
        "referenceCalibrationId": calibration_id,
        "exportedAtUtc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "frameSha256": digest,
        "reported": {"lux": lux, "ppfd": ppfd, "cctKelvin": cct, "duv": duv},
        "spectrum": {"unit": "instrument-reported-unverified", "samples": [
            {"wavelengthNm": 380+i, "value": v} for i, v in enumerate(values)]},
        "spectralPhotonIntegrationPermitted": False, "physicalDeviceValidated": False
    }

def offline(path, model, calibration_id):
    from vendor.skreader.measurement import MeasurementResult
    with path.open("rb") as file:
        frame = file.read(MAX_FRAME+1)
    if len(frame) != MAX_FRAME:
        raise ValueError("Expected exact 2380-byte measurement frame")
    return normalize(MeasurementResult(frame), model, "offline-frame", calibration_id,
                     digest=hashlib.sha256(frame).hexdigest())

def live(model, calibration_id):
    # Optional pinned upstream package, not needed by offline tools.
    import usb.core
    import usb.util
    import skreader
    devices = list(usb.core.find(find_all=True, idVendor=0x0A41, idProduct=0x7003))
    if len(devices) != 1:
        raise ValueError("Connect exactly one Sekonic instrument before capture")
    meter = skreader.Sekonic()
    try:
        meter.connect()
        if meter.model_name != model or model not in MODELS:
            raise ValueError("Connected model does not match requested instrument")
        # The upstream library uses temporary remote mode/configuration commands.
        result = meter.measure(use_fake_data=False)
        return normalize(result, model, "live-usb", calibration_id, firmware=meter.fw_version)
    finally:
        try:
            meter.close()
        finally:
            # Release the explicitly enumerated USB device even on setup failure.
            usb.util.dispose_resources(devices[0])

def main():
    p = argparse.ArgumentParser()
    group = p.add_mutually_exclusive_group(required=True)
    group.add_argument("--frame", type=pathlib.Path)
    group.add_argument("--live-usb", action="store_true")
    p.add_argument("--model", choices=MODELS, required=True)
    p.add_argument("--reference-calibration-id", required=True)
    a = p.parse_args()
    try:
        data = offline(a.frame, a.model, a.reference_calibration_id) if a.frame else live(a.model, a.reference_calibration_id)
        print(json.dumps(data, allow_nan=False))
    except (Exception, KeyboardInterrupt) as exc:
        print("Capture failed: " + str(exc), file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
