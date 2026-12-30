import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from rdkit import Chem
from rdkit.Chem import inchi

spec = importlib.util.spec_from_file_location('assets', Path(__file__).with_name('terpene-structure-assets.py'))
assets = importlib.util.module_from_spec(spec)
spec.loader.exec_module(assets)
FIXTURE = {'id': 'test-ethanol', 'status': 'structure-validated', 'canonicalSmiles': 'CCO', 'formula': 'C2H6O', 'inchikey': 'LFQSCWFLJHTTHZ-UHFFFAOYSA-N'}


class AssetTests(unittest.TestCase):
    def generate(self, rows, directory):
        return assets.generate_assets({'schemaVersion': 1, 'records': rows}, directory)

    def test_diagram_conformer_and_hashes(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'assets'
            report = self.generate([FIXTURE], out)
            row = report['records'][0]
            self.assertEqual(row['status'], 'diagram-and-conformer-ready')
            self.assertIn('<svg', (out / row['diagram']['file']).read_text())
            molecule = Chem.SDMolSupplier(str(out / row['conformer']['file']))[0]
            self.assertTrue(molecule.GetConformer().Is3D())
            self.assertEqual(inchi.MolToInchiKey(molecule), FIXTURE['inchikey'])
            for key in ('diagram', 'conformer'):
                data = (out / row[key]['file']).read_bytes()
                self.assertEqual(hashlib.sha256(data).hexdigest(), row[key]['sha256'])
            self.assertEqual(json.loads((out / 'manifest.json').read_text()), report)

    def test_unresolved_skipped(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'assets'
            row = self.generate([{'id': 'unknown', 'status': 'review-required'}], out)['records'][0]
            self.assertNotIn('diagram', row)
            self.assertEqual(len(list(out.iterdir())), 1)

    def test_identity_rechecked(self):
        with tempfile.TemporaryDirectory() as tmp:
            row = self.generate([{**FIXTURE, 'canonicalSmiles': 'COC'}], Path(tmp) / 'assets')['records'][0]
            self.assertEqual(row['reason'], 'identity-recheck-failed')

    def test_unsafe_id(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'assets'
            with self.assertRaises(ValueError):
                self.generate([{**FIXTURE, 'id': '../escape'}], out)
            self.assertFalse(out.exists())

    def test_duplicate_ids(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                self.generate([FIXTURE, FIXTURE], Path(tmp) / 'assets')

    def test_existing_output_preserved(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(FileExistsError):
                self.generate([FIXTURE], Path(tmp))

    def test_stereochemistry_preserved(self):
        with tempfile.TemporaryDirectory() as tmp:
            smiles = 'C[C@H](O)C(=O)O'
            key = inchi.MolToInchiKey(Chem.MolFromSmiles(smiles))
            out = Path(tmp) / 'assets'
            row = self.generate([{**FIXTURE, 'id': 'test-chiral', 'canonicalSmiles': smiles, 'formula': 'C3H6O3', 'inchikey': key}], out)['records'][0]
            mol = Chem.SDMolSupplier(str(out / row['conformer']['file']))[0]
            self.assertEqual(inchi.MolToInchiKey(mol), key)


if __name__ == '__main__':
    unittest.main()
