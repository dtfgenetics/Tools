#!/usr/bin/env python3
"""Truncated-window flat-spectrum optical response research, not phone calibration."""
import argparse
import json
import math
from pathlib import Path
import unittest

ARCHIVE_SHA = "c37885752c2f7105a542313ab6f775ad01f615d5c70bca0643e89d0bc749c25b"
WORKBOOK_SHA = "39e57e4bc6b2c3536213f1e044930ae360099637135499c16d8dd8f6fc1ad2d8"
CHANNELS = ("610nm","680nm","730nm","760nm","810nm","860nm","560nm","585nm","645nm",
            "705nm","900nm","940nm","410nm","435nm","460nm","485nm","510nm","535nm")
GRID = tuple(range(350,1101))

def finite_nonnegative(v):
    return type(v) in (int,float) and math.isfinite(v) and v>=0

def load_table(report,key,channels,unit,origin):
    t=report["tables"][key]
    if (t["channelNames"]!=list(channels) or t["sourceValueUnit"]!=unit or t["origin"]!=origin
        or len(t["rows"])!=len(GRID) or t["summary"]["skippedNonWavelengthRows"]):
        raise ValueError("Unexpected table contract: "+key)
    out=[]
    for i,(nm,row) in enumerate(zip(GRID,t["rows"])):
        values=row["values"]
        if row["wavelengthNm"]!=nm or row["sourceRow"]!=i+6 or len(values)!=len(channels) or not all(map(finite_nonnegative,values)):
            raise ValueError("Invalid or missing spectral data: "+key)
        out.append(values)
    return tuple(zip(*out))

def integral(response,transmission,low,high,grid=GRID):
    # Integrate the product of two linearly interpolated curves exactly over each 1nm step.
    # Bounds are integer wavelengths on the tabulated grid. Never extrapolate.
    if not grid[0]<=low<=high<=grid[-1]:
        raise ValueError("Integration outside data range")
    terms=[]
    for i in range(low-grid[0],high-grid[0]):
        a,b=response[i:i+2]
        c,d=transmission[i:i+2]
        terms.append((2*a*c+a*d+b*c+2*b*d)/6)
    return math.fsum(terms)

def summarize(response,transmission,center):
    area=integral(response,transmission,350,1100)
    if not math.isfinite(area) or area<=0:
        raise ValueError("Nonpositive response area")
    lower=integral(response,transmission,350,center-30)
    upper=integral(response,transmission,center+30,1100)
    ir=integral(response,transmission,1000,1100)
    par=integral(response,transmission,400,700)
    return {"responseArea":area,"belowCenterMinus30Fraction":lower/area,
            "aboveCenterPlus30Fraction":upper/area,"outside60nmBandFraction":(lower+upper)/area,
            "1000To1100nmFraction":ir/area,"400To700nmFraction":par/area}

def evaluate(report):
    if (report.get("schema")!="thc-frost-optical-curves@1" or report.get("archiveSha256")!=ARCHIVE_SHA
        or report.get("workbookSha256")!=WORKBOOK_SHA or report.get("deviceProfileEligible") is not False):
        raise ValueError("Unexpected research artifact provenance")
    responses=load_table(report,"manufacturerResponse",CHANNELS,"normalized-response","manufacturer-derived")
    filters=load_table(report,"manufacturerSchottFilters",("KG1","KG3"),"fraction","manufacturer-interpolated")
    if any(v>1 for f in filters for v in f):
        raise ValueError("Filter transmission outside physical bounds")
    rows=[]
    for name,response in zip(CHANNELS,responses):
        center=int(name[:-2])
        bare=summarize(response,(1,)*len(GRID),center)
        scenarios={"bare":{**bare,"relativeThroughput":1}}
        for label,transmission in zip(("KG1","KG3"),filters):
            item=summarize(response,transmission,center)
            scenarios[label]={**item,"relativeThroughput":item["responseArea"]/bare["responseArea"]}
        rows.append({"channel":name,"centerNm":center,"scenarios":scenarios})
    return {"schema":"thc-frost-crosstalk-research@1","status":"manufacturer-curve-flat-spectrum-comparison",
            "doi":"10.5281/zenodo.8197128","paperDoi":"10.5194/amt-16-3767-2023",
            "archiveSha256":ARCHIVE_SHA,"workbookSha256":WORKBOOK_SHA,
            "wavelengthRangeNm":[350,1100],"spectrumAssumption":"constant-energy-density-over-tabulated-window",
            "diffuserIncluded":False,"measuredBareResponseUsed":False,"absoluteScaleKnown":False,
            "outsideWindowResponseKnown":False,"deviceProfileEligible":False,"physicalDeviceValidated":False,
            "channels":rows}

class Tests(unittest.TestCase):
    def test_integral(self):
        self.assertAlmostEqual(integral((0,1),(1,0),0,1,grid=(0,1)),1/6)
        self.assertAlmostEqual(integral((1,1,1),(0.5,0.5,0.5),0,2,grid=(0,1,2)),1)
        with self.assertRaises(ValueError):
            integral((1,1),(1,1),0,2,grid=(0,1))
    def test_flat_curve(self):
        r=summarize((1,)*len(GRID),(1,)*len(GRID),500)
        self.assertAlmostEqual(r["responseArea"],750)
        self.assertAlmostEqual(r["outside60nmBandFraction"],690/750)
        self.assertAlmostEqual(r["1000To1100nmFraction"],100/750)
        self.assertAlmostEqual(r["400To700nmFraction"],300/750)
    def test_filter_scale(self):
        r=summarize((1,)*len(GRID),(.5,)*len(GRID),500)
        self.assertEqual(r["responseArea"],375)
        self.assertAlmostEqual(r["outside60nmBandFraction"],690/750)
    def test_table(self):
        table={"channelNames":["x"],"sourceValueUnit":"fraction","origin":"fixture",
               "rows":[{"wavelengthNm":n,"sourceRow":i+6,"values":[.5]} for i,n in enumerate(GRID)],
               "summary":{"skippedNonWavelengthRows":[]}}
        report={"tables":{"x":table}}
        self.assertEqual(len(load_table(report,"x",("x",),"fraction","fixture")[0]),751)
        for bad in (None,-1,float("nan"),"0.5"):
            table["rows"][0]["values"]=[bad]
            with self.assertRaises(ValueError):
                load_table(report,"x",("x",),"fraction","fixture")
        table["rows"][0]["values"]=[.5]
        table["rows"][0]["wavelengthNm"]=349
        with self.assertRaises(ValueError):
            load_table(report,"x",("x",),"fraction","fixture")
    def test_provenance(self):
        with self.assertRaises(ValueError):
            evaluate({"schema":"thc-frost-optical-curves@1","archiveSha256":"wrong"})

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("curves",nargs="?",type=Path)
    p.add_argument("--output",type=Path)
    p.add_argument("--self-test",action="store_true")
    a=p.parse_args()
    if a.self_test:
        return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Tests)).wasSuccessful() else 1
    if not a.curves or not a.output:
        p.error("Curves and --output required")
    if a.curves.stat().st_size>10*1024*1024:
        raise ValueError("Optical research artifact too large")
    result=evaluate(json.loads(a.curves.read_text(encoding="utf-8")))
    with a.output.open("x",encoding="utf-8") as f:
        json.dump(result,f,allow_nan=False,indent=2)
    print(json.dumps(result,allow_nan=False,separators=(",",":")))
    return 0

if __name__=="__main__":
    raise SystemExit(main())
