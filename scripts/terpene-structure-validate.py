#!/usr/bin/env python3
"""Independently validate PubChem identity candidates; never update the catalog."""
import argparse
import json
from pathlib import Path
from rdkit import Chem, rdBase
from rdkit.Chem import rdMolDescriptors, inchi


def validate_record(record):
    result = {"id": record.get("id"), "cid": record.get("cid")}
    if record.get("status") != "candidate-ready":
        return {**result, "status": "review-required", "reason": record.get("reason", "not-ready")}
    authority = record.get("authority") or {}
    smiles = authority.get("smiles")
    if not isinstance(smiles, str) or not smiles.strip():
        return {**result, "status": "review-required", "reason": "missing-smiles"}
    try:
        mol = Chem.MolFromSmiles(smiles)
        if mol is None:
            raise ValueError("invalid SMILES")
        formula = rdMolDescriptors.CalcMolFormula(mol)
        key = inchi.MolToInchiKey(mol)
        canonical = Chem.MolToSmiles(mol, isomericSmiles=True)
    except (ValueError, RuntimeError):
        return {**result, "status": "review-required", "reason": "structure-parse-failure"}
    if formula != authority.get("formula"):
        return {**result, "status": "review-required", "reason": "rdkit-formula-mismatch", "computedFormula": formula}
    if not key or key != authority.get("inchikey"):
        return {**result, "status": "review-required", "reason": "rdkit-inchikey-mismatch", "computedInChIKey": key}
    return {**result, "status": "structure-validated", "formula": formula, "inchikey": key,
            "canonicalSmiles": canonical, "authority": authority}


def validate_report(report):
    if report.get("schemaVersion") != 1 or not isinstance(report.get("records"), list):
        raise ValueError("Invalid candidate report schema")
    records = report["records"]
    ids = [row.get("id") for row in records]
    if any(not isinstance(i, str) or not i for i in ids) or len(set(ids)) != len(ids):
        raise ValueError("Missing or duplicate record IDs")
    validated = [validate_record(row) for row in records]
    ready = sum(row["status"] == "structure-validated" for row in validated)
    return {"schemaVersion": 1, "rdkitVersion": rdBase.rdkitVersion,
            "retrievedAt": report.get("retrievedAt"), "policy": "Structure agreement only; occurrence and publication review remain separate.",
            "counts": {"total": len(validated), "validated": ready, "review": len(validated)-ready},
            "records": validated}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidates", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.candidates.resolve() == args.output.resolve():
        parser.error("Output must differ from the input")
    report = validate_report(json.loads(args.candidates.read_text(encoding="utf-8")))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report["counts"]))


if __name__ == "__main__":
    main()
