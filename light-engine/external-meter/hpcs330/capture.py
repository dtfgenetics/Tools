"""Explicit HPCS-330P capture or offline decode; instrument-reported data only."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent / "vendor"))
from hpcs330 import Meter, protocol as p

MAX_FRAME = 65539

def decode_frame(raw):
    if not isinstance(raw, bytes) or not 316 <= len(raw) <= MAX_FRAME:
        raise ValueError("Invalid HPCS-330 frame length")
    if raw[0] not in (p.DEFAULT_ADDRESS, p.ALT_ADDRESS) or raw[1] != p.CMD_FETCH:
        raise ValueError("Invalid HPCS-330 response header")
    if raw[4:14].split(b"\0", 1)[0] != b"HPCS-330P":
        raise ValueError("Only HPCS-330P layout is supported")
    reading = p.parse_measurement(raw, raw[0])
    if (len(reading.spectrum) != 451 or reading.wavelengths_nm[0] != 350
            or reading.wavelengths_nm[-1] != 800
            or any(not math.isfinite(v) or v < 0 for v in reading.spectrum)):
        raise ValueError("Unsupported or invalid 350–800 nm irradiance spectrum")
    if not all(math.isfinite(v) and v >= 0 for v in (reading.ppfd, reading.illuminance_lx, reading.integration_ms)):
        raise ValueError("Invalid reported instrument metadata")
    if reading.integration_ms <= 0:
        raise ValueError("Missing integration time")
    return {"schema": "thc-light-external-spectrum@1", "status": "instrument-reported-not-certified",
            "instrument": reading.model, "source": "hpcs330-usb-frame",
            "frameSha256": hashlib.sha256(raw).hexdigest(), "units": "W/m2/nm",
            "integrationMs": reading.integration_ms,
            "reported": {"ppfd": reading.ppfd, "lux": reading.illuminance_lx},
            "samples": [{"nm": nm, "wattsPerM2PerNm": value / 1000}
                        for nm, value in zip(reading.wavelengths_nm, reading.spectrum)]}

def capture(port):
    # Explicit user-selected port only; identify before issuing measurement commands.
    with Meter.open(device=port, timeout=2.0) as meter:
        if meter.identify().model != "HPCS-330P":
            raise ValueError("Selected port is not an HPCS-330P")
        return decode_frame(meter.measure(timeout=10.0).raw)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--frame", type=Path, help="Decode a saved binary USB FETCH response")
    group.add_argument("--port", help="Explicit HPCS-330P COM-mode serial port")
    args = parser.parse_args()
    try:
        if args.frame:
            with args.frame.open("rb") as f:
                result = decode_frame(f.read(MAX_FRAME + 1))
        else:
            result = capture(args.port)
        print(json.dumps(result, allow_nan=False))
    except Exception as exc:
        print("HPCS-330P capture rejected: " + str(exc), file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
