#!/usr/bin/env python3
"""Research-only PPFD transfer benchmark; never creates phone/device profiles."""
import argparse
from collections import defaultdict
import datetime as dt
import json
from pathlib import Path
import runpy
import unittest
import numpy as np
import openpyxl

AUDIT = runpy.run_path(str(Path(__file__).with_name("audit-expanded-workbook.py")))
RAW = AUDIT["RAW"]
TARGET = AUDIT["TARGET"]
# Predeclared before evaluating the expanded dataset: no holdout tuning.
ALPHA = 0.01
VISIBLE = tuple(i for i, w in enumerate(AUDIT["WAVELENGTHS"]) if 400 <= w <= 700)


def split_dates_and_units(days, devices):
    unique_days = sorted(set(days))
    unique_units = sorted(set(devices))
    if len(unique_days) < 5 or len(unique_units) < 2:
        raise ValueError("Insufficient independent dates or units")
    cutoff = len(unique_days) - max(1, len(unique_days) // 5)
    development, holdout = set(unique_days[:cutoff]), set(unique_days[cutoff:])
    day_train = np.array([d in development for d in days])
    day_test = np.array([d in holdout for d in days])
    unit_array = np.array(devices)
    yield "future-date", day_train, day_test
    for unit in unique_units:
        yield "future-date-unseen-" + unit, day_train & (unit_array != unit), day_test & (unit_array == unit)


def fit_ridge(x, y, alpha=ALPHA):
    center = x.mean(axis=0)
    scale = x.std(axis=0)
    scale = np.where(scale > 0, scale, 1.0)
    z = (x - center) / scale
    offset = float(y.mean())
    # Objective: mean squared error plus fixed L2 penalty; intercept unpenalized.
    beta = np.linalg.solve(z.T @ z / len(z) + alpha * np.eye(z.shape[1]), z.T @ (y-offset) / len(z))
    return lambda new: np.maximum(0.0, offset + ((new-center)/scale) @ beta)


def fit_baseline(x, y):
    signal = x[:, VISIBLE].sum(axis=1)
    denominator = float(signal @ signal)
    if denominator <= 0:
        raise ValueError("Degenerate visible-band baseline")
    slope = max(0.0, float(signal @ y) / denominator)
    return lambda new: np.maximum(0.0, new[:, VISIBLE].sum(axis=1) * slope)


def scores(reference, predicted):
    if len(reference) == 0 or not np.all(np.isfinite(predicted)):
        raise ValueError("Invalid evaluation predictions")
    error = predicted-reference
    out = {"count": len(error), "rmse": float(np.sqrt(np.mean(error**2))),
           "mae": float(np.mean(np.abs(error))), "bias": float(np.mean(error))}
    positive = reference > 0
    out["p95AbsolutePercentError"] = float(np.percentile(np.abs(error[positive]/reference[positive])*100, 95)) if np.any(positive) else None
    return out


def dose_scores(reference, predicted, session, elapsed, interval=300):
    groups = defaultdict(list)
    for i, key in enumerate(session):
        groups[key].append(i)
    measured, estimated = [], []
    for indices in groups.values():
        indices.sort(key=lambda i: elapsed[i])
        t = np.array([elapsed[i] for i in indices], dtype=float)
        if len(t) < 2 or t[0] != 0 or t[-1] != 43200 or np.any(np.diff(t) != interval):
            raise ValueError("Incomplete observed 12-hour session")
        r, p = reference[indices], predicted[indices]
        measured.append(float(np.sum((r[:-1]+r[1:])/2 * np.diff(t))/1e6))
        estimated.append(float(np.sum((p[:-1]+p[1:])/2 * np.diff(t))/1e6))
    return {"observedSpanSeconds": 43200, "units": "mol/m2/observed-span",
            **scores(np.array(measured), np.array(estimated))}


def evaluate(x, y, days, devices, sessions, elapsed):
    results = []
    for name, train, test in split_dates_and_units(days, devices):
        if np.any(train & test) or not np.any(train) or not np.any(test):
            raise ValueError("Invalid evaluation partition")
        train_days, test_days = set(np.array(days)[train]), set(np.array(days)[test])
        train_units, test_units = set(np.array(devices)[train]), set(np.array(devices)[test])
        if train_days & test_days or (name.startswith("future-date-unseen") and train_units & test_units):
            raise ValueError("Evaluation leakage")
        models = {"visibleSum": fit_baseline(x[train], y[train]), "ridge18": fit_ridge(x[train], y[train])}
        result = {"partition": name, "developmentRows": int(train.sum()), "holdoutRows": int(test.sum()),
                  "developmentDates": sorted(train_days), "holdoutDates": sorted(test_days),
                  "developmentUnits": sorted(train_units), "holdoutUnits": sorted(test_units),
                  "holdoutOutsideDevelopmentPPFDRange": int(np.sum((y[test] < y[train].min()) | (y[test] > y[train].max()))),
                  "models": {}}
        for key, predict in models.items():
            predictions = predict(x[test])
            result["models"][key] = {"ppfd": scores(y[test], predictions),
                                      "observedDose": dose_scores(y[test], predictions, np.array(sessions)[test], np.array(elapsed)[test])}
        results.append(result)
    return results


def load_rows(path):
    admission = AUDIT["audit_workbook"](path)
    if not admission["rowSchemaValidated"] or admission["qc"] != {"pass": admission["rows"]}:
        raise ValueError("Workbook row/QC admission not met; no silent filtering")
    book = openpyxl.load_workbook(path, read_only=True, data_only=True, keep_links=False)
    try:
        rows = iter(book["DATASET"].iter_rows(values_only=True))
        header = next(rows)
        columns = [header.index(c) for c in (*RAW, TARGET, "date", "device_id", "session_id", "elapsed_s")]
        x, y, days, devices, sessions, elapsed = [], [], [], [], [], []
        for row in rows:
            data = [row[i] for i in columns]
            x.append(data[:18]); y.append(data[18]); days.append(AUDIT["date_value"](data[19]).isoformat())
            devices.append(data[20]); sessions.append(data[21]); elapsed.append(data[22])
        if len(y) != admission["rows"]:
            raise ValueError("Read-back row count changed")
        return np.array(x, dtype=float), np.array(y, dtype=float), days, devices, sessions, elapsed
    finally:
        book.close()


class Tests(unittest.TestCase):
    def test_partitions(self):
        days = [str(day) for day in range(5) for _ in range(3)]
        units = ["A", "B", "C"]*5
        partitions = list(split_dates_and_units(days, units))
        self.assertEqual(len(partitions), 4)
        for name, train, test in partitions:
            self.assertFalse(np.any(train & test))
            self.assertEqual(set(np.array(days)[test]), {"4"})
            self.assertNotIn("4", set(np.array(days)[train]))
            if "unseen" in name:
                self.assertFalse(set(np.array(units)[train]) & set(np.array(units)[test]))

    def test_ridge_and_baseline(self):
        x = np.arange(1, 11, dtype=float)[:, None]*np.ones((1, 18))
        y = x[:, 0]*11
        self.assertLess(scores(y, fit_ridge(x,y)(x))["rmse"], 0.1)
        self.assertAlmostEqual(scores(y, fit_baseline(x,y)(x))["rmse"], 0.0)

    def test_dose(self):
        elapsed = list(range(0, 43201, 300))
        r = np.full(len(elapsed), 100.0)
        self.assertAlmostEqual(dose_scores(r, r+10, ["s"]*len(r), elapsed)["bias"], 0.432)
        with self.assertRaises(ValueError):
            dose_scores(r[:-1], r[:-1], ["s"]*(len(r)-1), elapsed[:-1])

    def test_invalid(self):
        with self.assertRaises(ValueError):
            scores(np.array([1.]), np.array([float("nan")]))
        with self.assertRaises(ValueError):
            list(split_dates_and_units(["a"], ["A"]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", nargs="?", type=Path)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Tests)).wasSuccessful() else 1
    if args.workbook is None:
        parser.error("Workbook required")
    result = {"status": "research-only-expanded-transfer-benchmark", "alpha": ALPHA,
              "features": list(RAW), "source": "10.5281/zenodo.22004997",
              "models": evaluate(*load_rows(args.workbook)),
              "deviceProfileEligible": False, "physicalDeviceValidated": False,
              "fullDayDLIVerified": False}
    print(json.dumps(result, allow_nan=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
