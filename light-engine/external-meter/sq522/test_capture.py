from datetime import datetime, timezone
import io
import json
import unittest
from contextlib import redirect_stdout
from unittest.mock import call, Mock, patch

from capture import collect, main


class ReferenceReadingTest(unittest.TestCase):
    def capture(self, values, elapsed=90_000_000):
        instrument = Mock()
        instrument.read_float.side_effect = values
        clock = iter([100, 100 + elapsed]).__next__
        reading = collect(instrument, "reference-1", "certificate-2", clock=clock,
                          utc=lambda: datetime(2026, 1, 1, tzinfo=timezone.utc))
        return instrument, reading

    def test_ready_reading_preserves_units_and_host_timing(self):
        instrument, reading = self.capture([0, 578.25, 0])
        self.assertEqual(instrument.read_float.call_args_list, [
            call(address, functioncode=3, number_of_registers=2, byteorder=0)
            for address in [10, 0, 10]
        ])
        self.assertEqual(reading, {
            "schema": "thc-sq522-reference-reading@1",
            "basis": "ppfd",
            "unit": "µmol/m²/s",
            "value": 578.25,
            "referenceId": "reference-1",
            "referenceCalibrationId": "certificate-2",
            "hostReadStartedUtc": "2026-01-01T00:00:00+00:00",
            "hostReadDurationMs": 90.0,
        })

    def test_accepts_study_boundaries(self):
        for value in [0, 4000]:
            self.assertEqual(self.capture([0, value, 0])[1]["value"], value)

    def test_busy_sensor_never_emits(self):
        for values in [[1], [0, 200, 1], [float("nan")]]:
            with self.subTest(values=values), self.assertRaisesRegex(ValueError, "ready"):
                self.capture(values)

    def test_rejects_out_of_range_and_nonfinite_values(self):
        for value in [-0.1, 4000.1, float("inf"), float("nan")]:
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, "study range"):
                self.capture([0, value, 0])

    def test_rejects_slow_or_invalid_timing(self):
        for elapsed in [-1, 1_000_000_001]:
            with self.subTest(elapsed=elapsed), self.assertRaisesRegex(ValueError, "collection window"):
                self.capture([0, 200, 0], elapsed=elapsed)

    def test_cli_uses_documented_serial_defaults_and_closes_port(self):
        meter = Mock()
        meter.read_float.side_effect = [0, 650.5, 0]
        modbus = Mock(MODE_RTU="rtu", ModbusException=OSError)
        modbus.Instrument.return_value = meter
        output = io.StringIO()
        with patch.dict("sys.modules", {"minimalmodbus": modbus, "serial": Mock(PARITY_EVEN="E")}), redirect_stdout(output):
            self.assertEqual(main(["COM4", "--reference-id", "meter", "--calibration-id", "cert"]), 0)
        modbus.Instrument.assert_called_once_with("COM4", 1, mode="rtu")
        self.assertEqual((meter.serial.baudrate, meter.serial.bytesize, meter.serial.parity,
                          meter.serial.stopbits, meter.serial.timeout), (19200, 8, "E", 1, 0.25))
        meter.serial.close.assert_called_once_with()
        self.assertEqual(json.loads(output.getvalue())["value"], 650.5)

    def test_transport_errors_propagate_without_a_reading(self):
        with self.assertRaises(TimeoutError):
            self.capture([0, TimeoutError("timed out")])


if __name__ == "__main__":
    unittest.main()
