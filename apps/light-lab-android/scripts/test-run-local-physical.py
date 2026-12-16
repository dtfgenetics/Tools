import importlib.util
import json
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("runner", Path(__file__).with_name("run-local-physical.py"))
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


def output(case, evidence, tail="OK (1 test)\nINSTRUMENTATION_CODE: -1\n"):
    return "INSTRUMENTATION_STATUS: " + runner.CASES[case][1] + "=" + json.dumps(evidence) + "\n" + tail


def evidence(case):
    result = {"schema": runner.CASES[case][2], "injectedReadings": False, "ppfdAccuracyVerified": False}
    if case == "standalone":
        result.update(positiveAcquisitionObserved=True, lifecyclePassed=True, steadyOnChangeCaseObserved=True,
                      observations=12, maximumHardwareAgeNs=3000000000, maximumRepeatedHardwareAgeNs=3000000000,
                      unchangedHardwareTimestampAtLeastTwoSecondsObservations=2)
    else:
        result.update(physicalAcquisitionObserved=True, lifecycleChecksPassed=True)
    return result


class Tests(unittest.TestCase):
    def test_success(self):
        for case in runner.CASES:
            report = runner.parse_instrumentation(output(case, evidence(case)), case, 0)
            self.assertTrue(report["passed"])
            self.assertFalse(report["opticalAccuracyVerified"])

    def test_missing_duplicate_or_wrong_evidence(self):
        case = "standalone"
        good = output(case, evidence(case))
        for value in ["OK (1 test)\nINSTRUMENTATION_CODE: -1\n", good+good,
                      output(case, {**evidence(case), "schema":"other"})]:
            self.assertFalse(runner.parse_instrumentation(value, case, 0)["passed"])

    def test_failed_result(self):
        case = "website"
        good = output(case, evidence(case))
        self.assertFalse(runner.parse_instrumentation(good, case, 1)["passed"])
        for suffix in ["\nFAILURES!!!", "\nINSTRUMENTATION_STATUS_CODE: -2", "\nINSTRUMENTATION_FAILED"]:
            self.assertFalse(runner.parse_instrumentation(good+suffix, case, 0)["passed"])
        self.assertFalse(runner.parse_instrumentation(output(case, evidence(case), "OK (2 tests)\nINSTRUMENTATION_CODE: -1"),case,0)["passed"])

    def test_physical_gate(self):
        case = "standalone"
        for patch in [{"injectedReadings":True},{"ppfdAccuracyVerified":True},
                      {"steadyOnChangeCaseObserved":False},{"observations":7},
                      {"maximumRepeatedHardwareAgeNs":1000},{"unchangedHardwareTimestampAtLeastTwoSecondsObservations":0},{"maximumRepeatedHardwareAgeNs":None},{"lifecyclePassed":False}]:
            self.assertFalse(runner.parse_instrumentation(output(case,{**evidence(case),**patch}),case,0)["passed"])


if __name__ == "__main__":
    unittest.main()
