import unittest
import numpy as np
from inspect_dng import summarize

def fixture():
    return {"raw":np.array([[100,200,100,200],[300,400,300,400],[100,200,100,200],[300,400,300,400]],dtype=np.uint16),
            "width":4,"height":4,"bits_per_sample":12,"compression":1,"samples_per_pixel":1,
            "photometric_interpretation":32803,"cfa_pattern":[0,1,1,2],"cfa_repeat_rows":2,"cfa_repeat_cols":2,
            "cfa_layout":1,"black_level":[64]*4,"white_level":400,"has_active_area":True,"active_area":[1,1,4,4],
            "exposure_time":0.01,"iso_speed":100}

class DNGTests(unittest.TestCase):
    def test_bayer(self):
        r=summarize(fixture())
        self.assertEqual(r["layout"],"bayer-cfa")
        self.assertEqual([p["count"] for p in r["parityStatistics"]],[1,2,2,4])
        self.assertEqual([p["meanRawCounts"] for p in r["parityStatistics"]],[100,200,300,400])
        self.assertEqual(r["parityStatistics"][3]["atOrAboveReportedWhiteFraction"],1)
        self.assertFalse(r["physicalUnitsPermitted"])
        self.assertEqual(r["reportedISO"],100)
        self.assertNotIn("serial_number",r)

    def test_linear_raw(self):
        d=fixture()
        d.update(raw=np.zeros((4,4,3),dtype=np.uint16),samples_per_pixel=3,photometric_interpretation=34892)
        r=summarize(d)
        self.assertEqual(r["layout"],"linear-raw-processed-path-unknown")
        self.assertIsNone(r["parityStatistics"])
        self.assertFalse(r["physicalDeviceValidated"])

    def test_reject(self):
        for k,v in [("width",8),("active_area",[0,0,5,5]),("black_level",[float("nan")]),("cfa_pattern",[1,1,1,1]),("cfa_layout",2),("bits_per_sample",32),("raw",np.ones((4,4),dtype=np.float32))]:
            with self.subTest(field=k):
                d=fixture();d[k]=v
                with self.assertRaises(ValueError):summarize(d)

if __name__=="__main__":unittest.main()
