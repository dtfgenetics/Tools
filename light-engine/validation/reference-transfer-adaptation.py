#!/usr/bin/env python3
"""Research-only transfer qualification; no same-plane assumptions or profile output."""
import argparse
from collections import defaultdict
from itertools import combinations
import json
from pathlib import Path
import runpy
import unittest
import numpy as np
import openpyxl

BENCH = runpy.run_path(str(Path(__file__).with_name("benchmark-expanded-transfer.py")))
AUDIT = BENCH["AUDIT"]
RAW = AUDIT["RAW"]
TARGET = AUDIT["TARGET"]
# Fixed before running this exploratory experiment, not optimized on holdouts.
ADAPTATION_DAYS = 3


def pair_audit(rows):
    """Schedule matches are candidates only, never verified common optical standards."""
    groups = defaultdict(list)
    for r in rows:
        groups[(r["date"], r["treatment"], r["elapsed"])].append(r)
    report = defaultdict(lambda: {"scheduleMatches": 0, "timestampMatches": 0,
        "samePosition": 0, "sameSpectrum": 0, "allMetadataMatch": 0,
        "withinTwoPercentReference": 0, "metadataAndReferenceMatch": 0})
    differences = defaultdict(list)
    for group in groups.values():
        for a, b in combinations(sorted(group, key=lambda r:r["device"]), 2):
            if a["device"] == b["device"]:
                raise ValueError("Ambiguous repeated device in schedule group")
            key = a["device"] + "/" + b["device"]
            p = report[key]
            p["scheduleMatches"] += 1
            clock = a["timestamp"] == b["timestamp"]
            position = a["position"] == b["position"]
            spectrum = a["spectrum"] == b["spectrum"]
            delta = abs(a["reference"]-b["reference"])
            scale = (a["reference"]+b["reference"])/2
            close = delta <= 0.02*scale
            p["timestampMatches"] += int(clock)
            p["samePosition"] += int(position)
            p["sameSpectrum"] += int(spectrum)
            p["allMetadataMatch"] += int(clock and position and spectrum)
            p["withinTwoPercentReference"] += int(close)
            p["metadataAndReferenceMatch"] += int(clock and position and spectrum and close)
            differences[key].append(delta)
    return {"pairs": {key: {**value, "referenceAbsoluteDifferenceMedian": float(np.median(differences[key])),
        "referenceAbsoluteDifferenceP95": float(np.percentile(differences[key],95))}
        for key,value in sorted(report.items())},
        "physicalCommonStandardAttested": False, "directStandardizationEligible": False,
        "reason": "Schedule, labels and similar reference values do not establish common incident spectra or geometry."}


def fit_affine(prediction, reference):
    prediction, reference = np.asarray(prediction,dtype=float), np.asarray(reference,dtype=float)
    if prediction.ndim != 1 or reference.shape != prediction.shape or len(reference)<3:
        raise ValueError("Insufficient target reference observations")
    if not np.all(np.isfinite(prediction)) or not np.all(np.isfinite(reference)) or np.any(reference<0):
        raise ValueError("Invalid transfer observations")
    centered = prediction-prediction.mean()
    denom = float(centered@centered)
    if denom <= 1e-12:
        raise ValueError("Degenerate target response")
    slope = float(centered@(reference-reference.mean())/denom)
    if slope <= 0 or not np.isfinite(slope):
        raise ValueError("Nonpositive target response")
    intercept = float(reference.mean()-slope*prediction.mean())
    return lambda new: np.maximum(0.0,slope*np.asarray(new)+intercept)


def evaluate(rows):
    x=np.array([r["raw"] for r in rows],dtype=float)
    y=np.array([r["reference"] for r in rows],dtype=float)
    dates=np.array([r["date"] for r in rows])
    units=np.array([r["device"] for r in rows])
    sessions=np.array([r["session"] for r in rows])
    elapsed=np.array([r["elapsed"] for r in rows])
    all_dates=sorted(set(dates))
    if len(all_dates)<10 or len(set(units))<2:
        raise ValueError("Insufficient date or unit groups")
    early=all_dates[:ADAPTATION_DAYS]
    later=all_dates[-max(1,len(all_dates)//5):]
    holdout=np.isin(dates,later)
    results=[]
    for unit in sorted(set(units)):
        source=(units!=unit)&~holdout
        adapt=(units==unit)&np.isin(dates,early)
        test=(units==unit)&holdout
        if np.any(source&adapt) or np.any(source&test) or np.any(adapt&test):
            raise ValueError("Transfer partition leakage")
        if set(sessions[adapt])&set(sessions[test]) or not np.any(adapt) or not np.any(test):
            raise ValueError("Invalid target reference partition")
        base=BENCH["fit_ridge"](x[source],y[source])
        affine=fit_affine(base(x[adapt]),y[adapt])
        own=BENCH["fit_ridge"](x[adapt],y[adapt])
        estimates={"sourceOnly":base(x[test]),"sourcePlusTargetAffine":affine(base(x[test])),
                   "targetOnlyRidge":own(x[test])}
        result={"target":str(unit),"sourceRows":int(source.sum()),"targetReferenceRows":int(adapt.sum()),
            "targetReferenceDates":early,"holdoutDates":later,"holdoutRows":int(test.sum()),
            "holdoutOutsideTargetReferenceRange":int(np.sum((y[test]<y[adapt].min())|(y[test]>y[adapt].max()))),
            "models":{}}
        for key,p in estimates.items():
            result["models"][key]={"ppfd":BENCH["scores"](y[test],p),
                "observedDose":BENCH["dose_scores"](y[test],p,sessions[test],elapsed[test])}
        results.append(result)
    return results


def load(path):
    admission=AUDIT["audit_workbook"](path)
    if not admission["rowSchemaValidated"] or admission["qc"]!={"pass":admission["rows"]}:
        raise ValueError("Workbook failed research admission")
    book=openpyxl.load_workbook(path,read_only=True,data_only=True,keep_links=False)
    try:
        rows=iter(book["DATASET"].iter_rows(values_only=True))
        headers=next(rows)
        required=(*RAW,TARGET,"date","timestamp","device_id","session_id","elapsed_s","treatment","position_id","spectrum_id")
        indexes={name:headers.index(name) for name in required}
        result=[]
        for row in rows:
            r={k:row[i] for k,i in indexes.items()}
            result.append({"raw":[r[k] for k in RAW],"reference":r[TARGET],
                "date":AUDIT["date_value"](r["date"]).isoformat(),"timestamp":AUDIT["timestamp_value"](r["timestamp"]).isoformat(),
                "device":r["device_id"],"session":r["session_id"],"elapsed":r["elapsed_s"],
                "treatment":r["treatment"],"position":r["position_id"],"spectrum":r["spectrum_id"]})
        if len(result)!=admission["rows"]:
            raise ValueError("Unexpected read-back row count")
        return result
    finally:
        book.close()


class Tests(unittest.TestCase):
    def test_affine(self):
        f=fit_affine([1,2,3,4],[4,6,8,10])
        np.testing.assert_allclose(f([5,6]),[12,14])

    def test_degenerate(self):
        for x,y in [([1,1,1],[1,2,3]),([1,2,3],[3,2,1]),([1,2,float("nan")],[1,2,3])]:
            with self.assertRaises(ValueError):
                fit_affine(x,y)

    def test_pair_metadata_not_attestation(self):
        a={"date":"2026-01-01","treatment":"A","elapsed":0,"device":"A","timestamp":"t",
           "position":"P1","spectrum":"S","reference":100}
        b={**a,"device":"B","position":"P2","reference":101}
        r=pair_audit([a,b])
        self.assertEqual(r["pairs"]["A/B"]["scheduleMatches"],1)
        self.assertEqual(r["pairs"]["A/B"]["metadataAndReferenceMatch"],0)
        self.assertFalse(r["directStandardizationEligible"])
        r=pair_audit([a,{**a,"device":"B"}])
        self.assertEqual(r["pairs"]["A/B"]["metadataAndReferenceMatch"],1)
        self.assertFalse(r["directStandardizationEligible"])

    def test_duplicate_device(self):
        a={"date":"d","treatment":"A","elapsed":0,"device":"A"}
        with self.assertRaises(ValueError):
            pair_audit([a,a])


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook",nargs="?",type=Path)
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    if args.self_test:
        return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Tests)).wasSuccessful() else 1
    if args.workbook is None:
        parser.error("Workbook required")
    rows=load(args.workbook)
    result={"status":"research-only-target-reference-adaptation","source":"10.5281/zenodo.22004997",
        "pairAudit":pair_audit(rows),"adaptation":evaluate(rows),
        "previouslyExaminedHoldout":True,"unseenDeviceCalibration":False,
        "deviceProfileEligible":False,"physicalDeviceValidated":False,"fullDayDLIVerified":False}
    print(json.dumps(result,allow_nan=False,sort_keys=True))
    return 0


if __name__=="__main__":
    raise SystemExit(main())
