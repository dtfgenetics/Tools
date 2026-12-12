import test from 'node:test';
import assert from 'node:assert/strict';
import {identityPlan,propertyUrl} from './terpene-identity-core.mjs';
const x={"id":"fixture","pubchemCid":1,"formula":"C10H16","inchikey":"ABCDEFGHIJKLMN-ABCDEFGHIJ-A","identityStatus":"verified"};
const p={"CID":1,"MolecularFormula":"C10H16","InChIKey":"ABCDEFGHIJKLMN-ABCDEFGHIJ-A","SMILES":"fixture-only","ConnectivitySMILES":"fixture-only"};
const tests=[
["matching verified identity",()=>identityPlan([x],[p])[0].status==='candidate-ready'],
["missing CID",()=>identityPlan([{...x,pubchemCid:null}],[p])[0].reason==='missing-cid'],
["missing result",()=>identityPlan([x],[])[0].reason==='missing-authority-response'],
["duplicate authority",()=>identityPlan([x],[p,p])[0].reason==='duplicate-authority-response'],
["formula mismatch",()=>identityPlan([x],[{...p,MolecularFormula:'C10H18O'}])[0].reason==='formula-mismatch'],
["key mismatch",()=>identityPlan([x],[{...p,InChIKey:'ABCDEFGHIJKLMN-ABCDEFGHIJ-B'}])[0].reason==='inchikey-mismatch'],
["malformed key",()=>identityPlan([x],[{...p,InChIKey:'bad'}])[0].reason==='invalid-authority-inchikey'],
["partial identity",()=>identityPlan([{...x,identityStatus:'partially-resolved'}],[p])[0].reason==='catalog-identity-not-verified'],
["no inferred identity",()=>identityPlan([{...x,inchikey:null}],[p])[0].reason==='catalog-identity-not-verified'],
["no connectivity fallback",()=>identityPlan([x],[{...p,SMILES:null}])[0].reason==='missing-stereochemical-smiles'],
["existing conflict",()=>identityPlan([{...x,canonicalSmiles:'different'}],[p])[0].reason==='existing-structure-differs'],
["input unchanged",()=>{const before=JSON.stringify(x);identityPlan([x],[p]);return before===JSON.stringify(x)}],
["URL uses current property names",()=>propertyUrl([1,2]).includes('/1,2/property/MolecularFormula,InChIKey,SMILES,ConnectivitySMILES,IUPACName/JSON')],
["invalid CID rejected",()=>{try{propertyUrl(['1']);return false}catch{return true}}],
["batch cap",()=>{try{propertyUrl(Array(21).fill(1));return false}catch{return true}}]
];
for(const [name,check] of tests)test(name,()=>assert.ok(check()));
