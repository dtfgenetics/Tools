#!/usr/bin/env python3
"""Exploratory grouped interval and applicability-domain audit; no live activation."""
import argparse
from collections import defaultdict
import json
import math
from pathlib import Path
import runpy
import unittest
import numpy as np

BENCH = runpy.run_path(str(Path(__file__).with_name("benchmark-expanded-transfer.py")))
# Proposed stricter research design, not a replacement for physical acceptance.
NOMINAL = 0.95
CONFIDENCE = 0.95
SHRINKAGE = 0.10


def finite_rank(n, coverage=NOMINAL):
    if not isinstance(n,int) or n<1 or not 0<coverage<1:
        raise ValueError("Invalid group count or coverage")
    rank=math.ceil((n+1)*coverage)
    return rank if rank<=n else None


def group_maximum(values, groups):
    values=np.asarray(values,dtype=float)
    if values.ndim!=1 or len(values)!=len(groups) or len(values)==0 or not np.all(np.isfinite(values)) or np.any(values<0):
        raise ValueError("Invalid grouped scores")
    maxima=defaultdict(float)
    for value,group in zip(values,groups):
        maxima[group]=max(maxima[group],float(value))
    return np.array([maxima[k] for k in sorted(maxima)])


def group_threshold(values, groups, coverage=NOMINAL):
    scores=group_maximum(values,groups)
    rank=finite_rank(len(scores),coverage)
    return {"groups":len(scores),"rank":rank,
            "threshold":None if rank is None else float(np.sort(scores)[rank-1])}


def domain_model(x):
    """Fixed shrinkage in standardized feature space; not Ledoit-Wolf fitting."""
    x=np.asarray(x,dtype=float)
    if x.ndim!=2 or len(x)<2 or not np.all(np.isfinite(x)):
        raise ValueError("Invalid training features")
    center=x.mean(axis=0)
    scale=x.std(axis=0)
    variable=scale>0
    if not np.any(variable):
        raise ValueError("No variable training features")
    z=(x[:,variable]-center[variable])/scale[variable]
    covariance=(z.T@z)/len(z)
    covariance=(1-SHRINKAGE)*covariance+SHRINKAGE*np.eye(z.shape[1])
    lower,upper=x.min(axis=0),x.max(axis=0)
    def score(new):
        new=np.asarray(new,dtype=float)
        if new.ndim!=2 or new.shape[1]!=x.shape[1] or not np.all(np.isfinite(new)):
            raise ValueError("Invalid measurement features")
        zz=(new[:,variable]-center[variable])/scale[variable]
        distance=np.sum(zz*np.linalg.solve(covariance,zz.T).T,axis=1)
        # Constant-channel changes and range extrapolation cannot hide in covariance.
        outside=np.any((new<lower)|(new>upper),axis=1)
        return np.maximum(distance,0),outside
    return score


def grouped_coverage(errors,groups,threshold):
    if threshold is None:
        return None
    values=np.asarray(errors,dtype=float)
    scores=group_maximum(values,groups)
    successes=int(np.sum(scores<=threshold))
    count=len(scores)
    # Only the zero-failure case has this elementary exact one-sided binomial bound.
    # Independence is NOT established by chronological grouping.
    optimistic_lower=(1-CONFIDENCE)**(1/count) if successes==count else None
    return {"rows":len(values),"rowCoverage":float(np.mean(values<=threshold)),
            "dateBlocks":count,"fullyCoveredDateBlocks":successes,
            "allPassLowerBoundIfIndependent":optimistic_lower,
            "independenceAttested":False}


def evaluate(x,y,days,devices):
    x=np.asarray(x,dtype=float);y=np.asarray(y,dtype=float)
    days=np.asarray(days);devices=np.asarray(devices)
    dates=sorted(set(days))
    if len(dates)!=35:
        raise ValueError("Protocol requires exact 35 date blocks")
    # Final seven dates are already examined; this is exploratory, never confirmatory.
    fit_dates,cal_dates,test_dates=dates[:9],dates[9:28],dates[28:]
    results=[]
    for unit in sorted(set(devices)):
        target=devices==unit
        fit=target&np.isin(days,fit_dates)
        cal=target&np.isin(days,cal_dates)
        test=target&np.isin(days,test_dates)
        if not np.any(fit) or not np.any(cal) or not np.any(test) or np.any(fit&cal) or np.any(fit&test) or np.any(cal&test):
            raise ValueError("Invalid chronological unit partition")
        predictor=BENCH["fit_ridge"](x[fit],y[fit])
        cal_errors=np.abs(predictor(x[cal])-y[cal])
        test_errors=np.abs(predictor(x[test])-y[test])
        interval=group_threshold(cal_errors,days[cal])
        domain=domain_model(x[fit])
        cal_distance,_=domain(x[cal])
        distance,outside=domain(x[test])
        domain_limit=group_threshold(cal_distance,days[cal])
        accepted=(~outside)&(distance<=domain_limit["threshold"]) if domain_limit["threshold"] is not None else np.zeros(len(distance),dtype=bool)
        # Coverage on all held-out rows remains visible; selective coverage never replaces it.
        coverage=grouped_coverage(test_errors,days[test],interval["threshold"])
        results.append({"device":str(unit),"fitDates":fit_dates,"calibrationDates":cal_dates,
            "holdoutDates":test_dates,"fitRows":int(fit.sum()),"calibrationRows":int(cal.sum()),
            "holdoutRows":int(test.sum()),"absoluteResidualInterval":interval,
            "coverage":coverage,"domainDistanceThreshold":domain_limit,
            "outsideTrainingChannelRangeRows":int(outside.sum()),
            "outsideDistanceThresholdRows":int(np.sum(distance>domain_limit["threshold"])) if domain_limit["threshold"] is not None else None,
            "inDomainRows":int(accepted.sum()),
            "inDomainEmpiricalRowCoverage":float(np.mean(test_errors[accepted]<=interval["threshold"])) if np.any(accepted) and interval["threshold"] is not None else None,
            "deviceProfileEligible":False})
    return results


class Tests(unittest.TestCase):
    def test_finite_rank(self):
        self.assertIsNone(finite_rank(18))
        self.assertEqual(finite_rank(19),19)

    def test_group_max(self):
        self.assertEqual(group_threshold([1,3,2],["A","A","B"],.5)["threshold"],3)
        self.assertIsNone(group_threshold([1]*100,["A"]*100)["threshold"])

    def test_domain(self):
        score=domain_model([[0,1,5],[1,2,5],[2,3,5]])
        d,out=score([[1,2,5],[1,2,6],[100,101,5]])
        self.assertAlmostEqual(d[0],0)
        self.assertEqual(out.tolist(),[False,True,True])
        self.assertGreater(d[2],100)

    def test_all_pass_not_enough(self):
        result=grouped_coverage([1]*7,list(range(7)),1)
        self.assertEqual(result["fullyCoveredDateBlocks"],7)
        self.assertLess(result["allPassLowerBoundIfIndependent"],NOMINAL)
        self.assertFalse(result["independenceAttested"])
        self.assertIsNone(grouped_coverage([1],["a"],None))
        self.assertIsNone(grouped_coverage([2],["a"],1)["allPassLowerBoundIfIndependent"])


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("workbook",nargs="?",type=Path)
    p.add_argument("--self-test",action="store_true")
    args=p.parse_args()
    if args.self_test:
        return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Tests)).wasSuccessful() else 1
    if args.workbook is None:
        p.error("Workbook required")
    x,y,days,devices,_,_=BENCH["load_rows"](args.workbook)
    report={"schema":"thc-light-lab-grouped-qualification-research@1",
        "source":"10.5281/zenodo.22004997","nominalTarget":NOMINAL,"confidenceTarget":CONFIDENCE,
        "minimumCalibrationGroupsForFiniteRank":math.ceil(NOMINAL/(1-NOMINAL)-1e-12),
        "minimumIndependentAllPassTestGroupsForTargetLowerBound":math.ceil(math.log(1-CONFIDENCE)/math.log(NOMINAL)),
        "fixedDomainShrinkage":SHRINKAGE,"previouslyExaminedHoldout":True,
        "exchangeabilityOrIndependenceVerified":False,"coverageGuarantee":False,
        "measurementUncertaintyCertified":False,"deviceProfileEligible":False,
        "physicalDeviceValidated":False,"devices":evaluate(x,y,days,devices)}
    print(json.dumps(report,allow_nan=False,sort_keys=True))
    return 0


if __name__=="__main__":
    raise SystemExit(main())
