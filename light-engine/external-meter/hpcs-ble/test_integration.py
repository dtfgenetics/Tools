import asyncio
import json
import struct
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from capture import *

def fixture(start=350,end=800,value=1.0):
    frame=bytearray(40+60*4+RESULT_TAIL)
    frame[:2]=bytes([0x8C,0x13])
    struct.pack_into(">H",frame,2,len(frame)-4)
    struct.pack_into("<671f",frame,len(frame)-RESULT_TAIL,*([value]*671))
    struct.pack_into("<2f",frame,len(frame)-8,start,end)
    return bytes(frame)

class Fake:
    def __init__(self,rx,model=b"HPCS310P",fail=False):
        self.rx=rx;self.model=model;self.fail=fail;self.sent=[]
    async def write_gatt_char(self,characteristic,command,response):
        assert characteristic==CHAR_UUID and response is False
        self.sent.append(command)
        if command==CMD_INFO: self.rx.notify(None,bytes([0x8C,0xEE])+self.model.ljust(10,bytes([0])))
        elif command==CMD_INTEG:self.rx.notify(None,bytes([0x8C,0x05])+struct.pack("<I",320000))
        elif command==CMD_START:self.rx.notify(None,bytes([0x8C,0x0E]))
        elif command==CMD_STATE:self.rx.notify(None,bytes([0x8C,0x03,0,1]))
        elif command==CMD_RESULT:
            frame=fixture()
            if self.fail:frame=bytes([0x8C,0x13,0,1])
            self.rx.notify(None,frame[:1])
            for i in range(1,len(frame),20):self.rx.notify(None,frame[i:i+20])
        elif command!=CMD_STOP:raise AssertionError("unexpected command")

class Tests(unittest.IsolatedAsyncioTestCase):
    async def test_capture(self):
        rx=Receiver();client=Fake(rx);result=await acquire(client,rx)
        self.assertEqual(result["instrument"],"HPCS310P")
        self.assertEqual(len(result["samples"]),451)
        self.assertEqual(result["samples"][0]["wattsPerM2PerNm"],.01)
        self.assertEqual(client.sent,[CMD_INFO,CMD_INTEG,CMD_START,CMD_STATE,CMD_RESULT,CMD_STOP])
    async def test_identity(self):
        rx=Receiver();client=Fake(rx,b"OTHER")
        with self.assertRaises(ValueError):await acquire(client,rx)
        self.assertEqual(client.sent,[CMD_INFO])
    async def test_bad_frame_cleanup(self):
        rx=Receiver();client=Fake(rx,fail=True)
        with self.assertRaises(ValueError):await acquire(client,rx)
        self.assertEqual(client.sent[-1],CMD_STOP)
    async def test_overflow(self):
        rx=Receiver()
        for i in range(513):rx.notify(None,b"x")
        with self.assertRaises(ValueError):await rx.read(asyncio.get_running_loop().time()+1)
    async def test_excess_bytes(self):
        rx=Receiver();data=fixture()+b"x"
        for i in range(0,len(data),20):rx.notify(None,data[i:i+20])
        with self.assertRaises(ValueError):await assemble(rx)
    def test_invalid_spectrum(self):
        for frame in (fixture()[:-1],fixture(350.5,800),fixture(350,1100),fixture(value=float("nan")),fixture(value=-1)):
            with self.assertRaises(ValueError):decode_spectrum(frame)
    def test_cross_language(self):
        here=Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as directory:
            frame=Path(directory)/"capture.bin";frame.write_bytes(fixture())
            raw=subprocess.check_output([sys.executable,str(here/"capture.py"),"--frame",str(frame)])
            path=Path(directory)/"spectrum.json";path.write_bytes(raw)
            result=json.loads(subprocess.check_output(["node",str(here/"report.mjs"),str(path)]))
            expected=.01*(700**2-400**2)/2*1e-3/(6.62607015e-34*299792458*6.02214076e23)
            self.assertAlmostEqual(result["ppfd"],expected,places=8)
            self.assertGreater(result["eppfd"],result["ppfd"])
            self.assertFalse(result["calibrationVerified"])
            path.write_text(json.dumps(decode_spectrum(fixture(450,650))))
            result=json.loads(subprocess.check_output(["node",str(here/"report.mjs"),str(path)]))
            self.assertIsNone(result["ppfd"])
            self.assertIsNone(result["eppfd"])

if __name__=="__main__":unittest.main()
