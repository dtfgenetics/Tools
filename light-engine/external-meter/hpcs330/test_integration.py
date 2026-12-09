import json
import math
import struct
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from capture import decode_frame, capture
from unittest.mock import patch

HERE = Path(__file__).resolve().parent

def fixture():
    # Synthetic frame in the upstream documented layout, not a real measurement.
    b = bytearray(308 + 451 * 4 + 8)
    b[:2] = bytes([0x8c,0x13])
    struct.pack_into(">H", b, 2, len(b)-4)
    b[4:13] = b"HPCS-330P"
    for off,val in [(44, 100.),(100, 500.),(272,320.)]:
        struct.pack_into("<f", b, off,val)
    struct.pack_into("<451f", b, 308, *([10.0]*451))
    struct.pack_into("<2f", b, len(b)-8,350.,800.)
    return bytes(b)

class Tests(unittest.TestCase):
    def test_units_and_shape(self):
        d=decode_frame(fixture())
        self.assertEqual(len(d["samples"]),451)
        self.assertEqual(d["samples"][0],{"nm":350.0,"wattsPerM2PerNm":.01})
        self.assertEqual(d["reported"]["ppfd"],100)
        self.assertEqual(d["status"],"instrument-reported-not-certified")
    def test_invalid_frames(self):
        frame=fixture()
        for off,value in [(308,float("nan")),(308,-1),(272,0),(len(frame)-4,799)]:
            b=bytearray(frame);struct.pack_into("<f",b,off,value)
            with self.assertRaises(Exception):decode_frame(bytes(b))
        for b in (frame[:-1],b"",b"xx"+frame[2:],frame[:4]+b"HPCS-330C"+frame[13:]):
            with self.assertRaises(Exception):decode_frame(b)
    def test_explicit_identity(self):
        with patch("capture.Meter.open") as open_meter:
            meter=open_meter.return_value.__enter__.return_value
            meter.identify.return_value.model="other"
            with self.assertRaises(ValueError):capture("COM5")
            meter.measure.assert_not_called()
    def test_end_to_end(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"frame.bin";p.write_bytes(fixture())
            result=subprocess.check_output([sys.executable,str(HERE/"capture.py"),"--frame",str(p)])
            output=Path(tmp)/"spectrum.json";output.write_bytes(result)
            report=json.loads(subprocess.check_output(["node",str(HERE/"report.mjs"),str(output)]))
            expected=.01*(700**2-400**2)/2*1e-3/(6.62607015e-34*299792458*6.02214076e23)
            self.assertAlmostEqual(report["ppfd"],expected,places=8)
            self.assertGreater(report["eppfd"],report["ppfd"])
            self.assertFalse(report["calibrationVerified"])
            self.assertIsNone(report["cct"])

if __name__=="__main__":
    unittest.main()
