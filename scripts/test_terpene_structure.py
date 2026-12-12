import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("validator", Path(__file__).with_name("terpene-structure-validate.py"))
validator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(validator)

# Fixed reference identity for ethanol; synthetic unit-test record, not Atlas data.
REFERENCE = {"id": "test-ethanol", "cid": 702, "status": "candidate-ready", "authority": {
    "smiles": "CCO", "formula": "C2H6O", "inchikey": "LFQSCWFLJHTTHZ-UHFFFAOYSA-N"}}


class StructureTests(unittest.TestCase):
    def check(self, **overrides):
        return validator.validate_record({**REFERENCE, "authority": {**REFERENCE["authority"], **overrides}})

    def test_match(self):
        self.assertEqual(self.check()["status"], "structure-validated")

    def test_wrong_formula(self):
        self.assertEqual(self.check(formula="C2H4O")["reason"], "rdkit-formula-mismatch")

    def test_wrong_connectivity(self):
        self.assertEqual(self.check(smiles="COC")["reason"], "rdkit-inchikey-mismatch")

    def test_invalid_smiles(self):
        self.assertEqual(self.check(smiles="C1")["reason"], "structure-parse-failure")

    def test_missing_smiles(self):
        self.assertEqual(self.check(smiles=None)["reason"], "missing-smiles")

    def test_stereochemical_mismatch(self):
        # A known pair of enantiomers used only as a regression fixture.
        from rdkit import Chem
        from rdkit.Chem import inchi
        key = inchi.MolToInchiKey(Chem.MolFromSmiles("C[C@H](O)C(=O)O"))
        self.assertEqual(self.check(smiles="C[C@@H](O)C(=O)O", formula="C3H6O3", inchikey=key)["reason"], "rdkit-inchikey-mismatch")

    def test_unresolved_retained(self):
        row = {**REFERENCE, "status": "review-required", "reason": "missing-cid"}
        self.assertEqual(validator.validate_record(row)["reason"], "missing-cid")

    def test_duplicate_ids(self):
        with self.assertRaises(ValueError):
            validator.validate_report({"schemaVersion": 1, "records": [REFERENCE, REFERENCE]})

    def test_invalid_schema(self):
        with self.assertRaises(ValueError):
            validator.validate_report({"schemaVersion": 2, "records": []})

    def test_report_count(self):
        report = validator.validate_report({"schemaVersion": 1, "records": [REFERENCE, {"id": "unknown", "status": "review-required"}]})
        self.assertEqual(report["counts"], {"total": 2, "validated": 1, "review": 1})


if __name__ == "__main__":
    unittest.main()
