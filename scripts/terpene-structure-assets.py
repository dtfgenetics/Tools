#!/usr/bin/env python3
"""Generate review-only molecular artwork from independently validated structures."""
import argparse
import hashlib
import json
import re
from pathlib import Path
from rdkit import Chem, rdBase
from rdkit.Chem import AllChem, inchi, rdDepictor, rdMolDescriptors
from rdkit.Chem.Draw import rdMolDraw2D


def generate_assets(report, output):
    if report.get('schemaVersion') != 1 or not isinstance(report.get('records'), list):
        raise ValueError('Invalid validated structure report')
    records = report['records']
    ids = [r.get('id') for r in records]
    if any(not isinstance(i, str) or not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', i) for i in ids) or len(ids) != len(set(ids)):
        raise ValueError('Unsafe or duplicate compound ID')
    output = Path(output)
    output.mkdir(parents=True, exist_ok=False)
    manifest = []
    for row in records:
        entry = {'id': row['id'], 'status': 'review-required'}
        manifest.append(entry)
        if row.get('status') != 'structure-validated':
            entry['reason'] = row.get('reason', 'not-validated')
            continue
        smiles = row.get('canonicalSmiles')
        mol = Chem.MolFromSmiles(smiles) if isinstance(smiles, str) and smiles else None
        if mol is None or rdMolDescriptors.CalcMolFormula(mol) != row.get('formula') or inchi.MolToInchiKey(mol) != row.get('inchikey'):
            entry['reason'] = 'identity-recheck-failed'
            continue
        entry['inchikey'] = row['inchikey']
        entry['formula'] = row['formula']
        def save(extension, content):
            filename = row['id'] + extension
            data = content.encode('utf-8')
            (output / filename).write_bytes(data)
            return {'file': filename, 'sha256': hashlib.sha256(data).hexdigest()}
        drawing = Chem.Mol(mol)
        rdDepictor.Compute2DCoords(drawing)
        drawer = rdMolDraw2D.MolDraw2DSVG(480, 320)
        rdMolDraw2D.PrepareAndDrawMolecule(drawer, drawing)
        drawer.FinishDrawing()
        entry['diagram'] = save('.svg', drawer.GetDrawingText())
        entry['status'] = 'diagram-ready'
        # Generated conformers are models, never experimental structures or measured minima.
        model = Chem.AddHs(mol)
        params = AllChem.ETKDGv3()
        params.randomSeed = 420
        params.numThreads = 1
        params.enforceChirality = True
        try:
            embedded = AllChem.EmbedMolecule(model, params)
            if embedded != 0 or inchi.MolToInchiKey(Chem.RemoveHs(model)) != row['inchikey']:
                entry['conformerReason'] = 'embedding-or-identity-check-failed'
                continue
            entry['conformer'] = save('.sdf', Chem.MolToMolBlock(model) + '\n$$$$\n')
            entry['conformerMethod'] = 'RDKit ETKDGv3; generated, not experimental; not energy optimized'
            entry['status'] = 'diagram-and-conformer-ready'
        except (RuntimeError, ValueError):
            entry['conformerReason'] = 'embedding-error'
    result = {'schemaVersion': 1, 'rdkitVersion': rdBase.rdkitVersion,
              'retrievedAt': report.get('retrievedAt'), 'policy': 'Review assets only; no catalog changes or automatic publication.',
              'records': manifest}
    (output / 'manifest.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('validated_report', type=Path)
    parser.add_argument('new_output_directory', type=Path)
    args = parser.parse_args()
    report = json.loads(args.validated_report.read_text(encoding='utf-8'))
    result = generate_assets(report, args.new_output_directory)
    print(json.dumps({'diagrams': sum('diagram' in r for r in result['records']), 'conformers': sum('conformer' in r for r in result['records'])}))


if __name__ == '__main__':
    main()
