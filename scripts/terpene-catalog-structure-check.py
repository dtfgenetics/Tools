#!/usr/bin/env python3
"""Validate every published-candidate catalog SMILES without fetching the network."""
import json
import re
from pathlib import Path
from rdkit import Chem
from rdkit.Chem import inchi, rdMolDescriptors

catalog_path = Path(__file__).resolve().parent.parent / "site/public-route-patch/terpene-atlas/data/terpene-catalog-v1.json"
catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
count = 0
errors = []
for row in catalog["compounds"]:
    if not row.get("canonicalSmiles"):
        continue
    name = row["id"]
    count += 1
    mol = Chem.MolFromSmiles(row["canonicalSmiles"])
    provenance = row.get("structureValidation") or {}
    if (row.get("identityStatus") != "verified" or not isinstance(row.get("pubchemCid"), int)
            or row["pubchemCid"] <= 0 or provenance.get("source") != "pubchem"
            or not isinstance(provenance.get("retrievedAt"), str)
            or not provenance.get("engine")
            or not isinstance(provenance.get("workflowRun"), int)
            or not re.fullmatch(r"[a-f0-9]{64}", provenance.get("reportSha256") or "")):
        errors.append(f"{name}: missing verified authority or provenance")
    if mol is None or rdMolDescriptors.CalcMolFormula(mol) != row.get("formula") or inchi.MolToInchiKey(mol) != row.get("inchikey"):
        errors.append(f"{name}: structure mismatch")
if count < 26:
    errors.append(f"Validated structure coverage regressed: {count} < 26")
if errors:
    raise SystemExit("\n".join(errors))
print(f"Validated {count} catalog structures and provenance.")
