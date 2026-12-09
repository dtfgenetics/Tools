"""Collect instrument-reported PPFD from an Apogee SQ-522 over Modbus RTU."""

import argparse
from datetime import datetime, timezone
import json
import math
import sys
from time import monotonic_ns

STATUS_REGISTER = 10
PPFD_REGISTER = 0
MAX_STUDY_PPFD = 4000
MAX_READ_WINDOW_NS = 1_000_000_000


def collect(instrument, reference_id, calibration_id, *, clock=monotonic_ns,
            utc=lambda: datetime.now(timezone.utc)):
    started_utc = utc()
    started_ns = clock()

    def read(address):
        return instrument.read_float(
            address, functioncode=3, number_of_registers=2, byteorder=0
        )

    if read(STATUS_REGISTER) != 0:
        raise ValueError("SQ-522 did not report ready before the reading")
    ppfd = read(PPFD_REGISTER)
    if read(STATUS_REGISTER) != 0:
        raise ValueError("SQ-522 did not report ready after the reading")
    elapsed_ns = clock() - started_ns
    if elapsed_ns < 0 or elapsed_ns > MAX_READ_WINDOW_NS:
        raise ValueError("Reference read exceeded the one-second collection window")
    if not math.isfinite(ppfd) or not 0 <= ppfd <= MAX_STUDY_PPFD:
        raise ValueError("Reference PPFD is outside the study range of 0–4000")

    return {
        "schema": "thc-sq522-reference-reading@1",
        "basis": "ppfd",
        "unit": "µmol/m²/s",
        "value": ppfd,
        "referenceId": reference_id,
        "referenceCalibrationId": calibration_id,
        "hostReadStartedUtc": started_utc.isoformat(),
        "hostReadDurationMs": elapsed_ns / 1_000_000,
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port", help="Serial port for the configured SQ-522")
    parser.add_argument("--address", type=int, default=1)
    parser.add_argument("--reference-id", required=True)
    parser.add_argument("--calibration-id", required=True)
    args = parser.parse_args(argv)
    if not 1 <= args.address <= 247:
        parser.error("Modbus address must be between 1 and 247")
    reference_id = args.reference_id.strip()
    calibration_id = args.calibration_id.strip()
    if not reference_id or not calibration_id:
        parser.error("Reference and calibration IDs must both be nonempty")

    try:
        import minimalmodbus
        import serial
    except ImportError:
        parser.exit(1, "Install the pinned dependencies from requirements.txt.\n")

    instrument = None
    try:
        instrument = minimalmodbus.Instrument(args.port, args.address, mode=minimalmodbus.MODE_RTU)
        instrument.serial.baudrate = 19200
        instrument.serial.bytesize = 8
        instrument.serial.parity = serial.PARITY_EVEN
        instrument.serial.stopbits = 1
        instrument.serial.timeout = 0.25
        reading = collect(instrument, reference_id, calibration_id)
    except (OSError, ValueError, minimalmodbus.ModbusException) as exc:
        parser.exit(1, f"Reference read failed: {exc}\n")
    finally:
        if instrument is not None:
            instrument.serial.close()

    print(json.dumps(reading, ensure_ascii=True, allow_nan=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
