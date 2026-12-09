import unittest
from capture import run_capture

class Fake:
    model="USB2000"
    integration_time_micros_limits=(1000,100000)
    max_intensity=1000
    def __init__(self):
        self.closed=False
        self.calls=0
        self.condition="dark"
        self.grid=[400,500,600,700]
        self.light=[15,100,200,300]
    def wavelengths(self):return self.grid
    def integration_time_micros(self,value):self.integration=value
    def intensities(self,**kw):
        assert kw=={"correct_dark_counts":False,"correct_nonlinearity":False}
        self.calls+=1
        return [20,10,10,10] if self.condition=="dark" else self.light
    def close(self):self.closed=True

class Tests(unittest.TestCase):
    def go(self,s,model="USB2000",time=20000,n=3,confirm=None):
        def ready(kind):
            s.condition=kind
            return True
        return run_capture(lambda:s,model,time,n,confirm or ready,"test-setup")
    def test_capture(self):
        s=Fake();r=self.go(s)
        self.assertTrue(s.closed)
        self.assertEqual(s.calls,8)
        self.assertEqual(s.integration,20000)
        self.assertEqual(r["samples"][0]["differenceAU"],-5)
        self.assertEqual(r["samples"][2]["differenceAU"],190)
        self.assertEqual(r["samples"][2]["lightFramesAU"],[200]*3)
        self.assertFalse(r["physicalUnitsPermitted"])
        self.assertFalse(r["physicalDeviceValidated"])
        self.assertNotIn("serialNumber",r)
    def test_validation(self):
        for field,value in [("light",[0,980,0,0]),("light",[0,float("nan"),0,0]),("light",[1,2]),("grid",[400,400,600,700]),("light",[0,0,0,0]),("light",[-1,5,6,7])]:
            with self.subTest(field=field,value=value):
                s=Fake();setattr(s,field,value)
                with self.assertRaises(ValueError):self.go(s)
                self.assertTrue(s.closed)
    def test_bounds_and_cancel(self):
        for kw in [{"model":"other"},{"time":999},{"n":2},{"n":11},{"confirm":lambda _:False}]:
            with self.subTest(kw=kw):
                s=Fake()
                with self.assertRaises(ValueError):self.go(s,**kw)
                self.assertTrue(s.closed)
if __name__=="__main__":unittest.main()
