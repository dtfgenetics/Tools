// PubChem authority reconciliation. Candidate output is NOT chemical validation or occurrence evidence.
export function identityPlan(compounds,properties){
  const rows=new Map(),duplicates=new Set();
  for(const p of properties){if(!Number.isSafeInteger(p?.CID)||p.CID<=0)continue;if(rows.has(p.CID))duplicates.add(p.CID);else rows.set(p.CID,p);}
  return compounds.map(x=>{
    const base={id:x.id,cid:x.pubchemCid??null};
    const review=reason=>({...base,status:'review-required',reason});
    if(!Number.isSafeInteger(x.pubchemCid)||x.pubchemCid<=0)return review('missing-cid');
    if(duplicates.has(x.pubchemCid))return review('duplicate-authority-response');
    const p=rows.get(x.pubchemCid);if(!p)return review('missing-authority-response');
    if(p.MolecularFormula!==x.formula)return review('formula-mismatch');
    if(!/^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(p.InChIKey||''))return review('invalid-authority-inchikey');
    if(x.inchikey&&p.InChIKey!==x.inchikey)return review('inchikey-mismatch');
    if(x.identityStatus!=='verified'||!x.inchikey)return review('catalog-identity-not-verified');
    if(typeof p.SMILES!=='string'||!p.SMILES.trim())return review('missing-stereochemical-smiles');
    if(x.canonicalSmiles&&x.canonicalSmiles!==p.SMILES)return review('existing-structure-differs');
    return {...base,status:'candidate-ready',authority:{source:'pubchem',url:`https://pubchem.ncbi.nlm.nih.gov/compound/${p.CID}`,formula:p.MolecularFormula,inchikey:p.InChIKey,smiles:p.SMILES,connectivitySmiles:p.ConnectivitySMILES??null,iupacName:p.IUPACName??null}};
  });
}

export function propertyUrl(cids){
  if(!Array.isArray(cids)||!cids.length||cids.length>20||cids.some(x=>!Number.isSafeInteger(x)||x<=0))throw Error('Expected 1–20 positive integer CIDs');
  return `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cids.join(',')}/property/MolecularFormula,InChIKey,SMILES,ConnectivitySMILES,IUPACName/JSON`;
}
