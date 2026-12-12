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

# Local diagrams must remain bound to their exact independently validated compound.
import hashlib
import xml.etree.ElementTree as ET
diagram_count = 0
for row in catalog["compounds"]:
    asset = row.get("structureDiagram")
    if not asset:
        continue
    name = row["id"]
    diagram_count += 1
    expected = "molecules/" + name + ".svg"
    if (not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", name)
            or row.get("identityStatus") != "verified" or not row.get("canonicalSmiles")
            or asset.get("inchikey") != row.get("inchikey")
            or asset.get("path") != expected or not isinstance(asset.get("workflowRun"), int)
            or not asset.get("engine") or not re.fullmatch(r"[a-f0-9]{64}", asset.get("sourceSha256") or "")):
        errors.append(f"{name}: invalid diagram identity or provenance")
        continue
    try:
        data = (catalog_path.parent.parent / expected).read_bytes()
        if hashlib.sha256(data).hexdigest() != asset.get("sha256"):
            errors.append(f"{name}: diagram hash mismatch")
        root = ET.fromstring(data)
        allowed = {"svg", "rect", "path"}
        if root.tag != "{http://www.w3.org/2000/svg}svg" or any(e.tag.split("}")[-1] not in allowed or any(k.lower().startswith("on") or k.split("}")[-1].lower() in {"href", "src"} or "url(" in str(v).lower() for k,v in e.attrib.items()) for e in root.iter()):
            errors.append(f"{name}: unexpected active or external diagram content")
    except (OSError, ET.ParseError) as exc:
        errors.append(f"{name}: diagram missing or invalid: {exc}")
if diagram_count < 7:
    errors.append(f"Local diagram coverage regressed: {diagram_count} < 7")

if errors:
    raise SystemExit("\n".join(errors))
print(f"Validated {count} catalog structures and {diagram_count} local diagrams with provenance.")
