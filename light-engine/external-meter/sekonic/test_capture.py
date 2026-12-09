import hashlib
import pathlib
import struct
import tempfile
import unittest
from capture import offline, normalize
from vendor.skreader.measurement import MeasurementResult

def frame():
    b = bytearray(2380)
    def f(pos, value):
        struct.pack_into(">f", b, pos, value)
    f(50, 5000)
    f(55, 0.003)
    f(271, 1000)
    f(276, 92.9)
    for i in range(81):
        f(428+i*4, 1)
    for i in range(401):
        f(753+i*4, 1+i/400)
    f(2376, 120.5)
    return b

class CaptureTests(unittest.TestCase):
    def test_frame(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = pathlib.Path(tmp)/"sample.bin"
            b = frame()
            p.write_bytes(b)
            x = offline(p, "C-7000", "lab-reference")
            self.assertEqual(x["reported"]["ppfd"], 120.5)
            self.assertEqual(x["reported"]["lux"], 1000)
            self.assertEqual(len(x["spectrum"]["samples"]),401)
            self.assertEqual(x["spectrum"]["samples"][0]["wavelengthNm"],380)
            self.assertEqual(x["spectrum"]["samples"][-1]["wavelengthNm"],780)
            self.assertEqual(x["frameSha256"],hashlib.sha256(b).hexdigest())
            self.assertFalse(x["spectralPhotonIntegrationPermitted"])
            self.assertFalse(x["physicalDeviceValidated"])
            p.write_bytes(b[:-1])
            with self.assertRaises(ValueError): offline(p,"C-7000","ref")
            p.write_bytes(b+b)
            with self.assertRaises(ValueError): offline(p,"C-7000","ref")

    def test_bad_measurements(self):
        for offset,value in [(271,0),(271,500000),(271,float("nan")),(753,-1),(753,float("inf")),(2376,float("nan"))]:
            b=frame()
            struct.pack_into(">f",b,offset,value)
            with self.subTest(offset=offset,value=value):
                with self.assertRaises(ValueError):
                    normalize(MeasurementResult(b),"C-7000","offline-frame","ref")
        m=MeasurementResult(frame())
        with self.assertRaises(ValueError): normalize(m,"unknown","offline-frame","ref")
        with self.assertRaises(ValueError): normalize(m,"C-7000","offline-frame","")
        m.SpectralData_1nm=[0]*401
        with self.assertRaises(ValueError): normalize(m,"C-7000","offline-frame","ref")

if __name__=="__main__":
    unittest.main()
