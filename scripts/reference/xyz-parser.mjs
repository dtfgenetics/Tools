// Adapted from 3Dmol.js XYZ.ts, blob 08b879efa48bac888f8bfbb37d6e5a0104c09b73. See LICENSE.3dmol.txt.
// Single-frame molecular coordinates only; no inferred bonds or crystal lattice.
const elements=new Set("H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og".split(" "));
function coordinate(token){
  if(typeof token!=="string"||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(token)||!Number.isFinite(Number(token))) throw new Error("Invalid coordinate");
  return Number(token);
}
export function parseXYZ(str) {
  if(typeof str!=='string') throw new TypeError('XYZ text required');
  const lines=str.trimStart().split(/\r?\n|\r/);
  if(!/^\d+$/.test(lines[0].trim())) throw new Error('Invalid atom count');
  const count=Number(lines[0]);
  if(count<1||count>10000||lines.length<count+2) throw new Error('Invalid atom count');
  const atoms=[];
  let offset=2;
  for(let i=0;i<count;i++){
      var line = lines[offset++];
      var tokens = line.trim().split(/\s+/);
      var atom = {};
      atom.serial = i;
      var elem = tokens[0];
      if(!/^[A-Za-z]{1,2}$/.test(elem)||![4,7].includes(tokens.length)) throw new Error('Invalid atom record');
      atom.atom = atom.elem =
        elem[0].toUpperCase() + elem.substring(1, 2).toLowerCase();
      atom.x = coordinate(tokens[1]);
      atom.y = coordinate(tokens[2]);
      atom.z = coordinate(tokens[3]);
      atom.hetflag = true;
      atom.bonds = [];
      atom.bondOrder = [];
      atom.properties = {};
      atoms[i] = atom;
      if (tokens.length >= 7) {
        atom.dx = coordinate(tokens[4]);
        atom.dy = coordinate(tokens[5]);
        atom.dz = coordinate(tokens[6]);
      }
    if(!elements.has(atom.elem)||![atom.x,atom.y,atom.z].every(Number.isFinite)) throw new Error('Invalid atom');
  }
  if(lines.slice(offset).some(line=>line.trim())) throw new Error('Unexpected additional frame');
  return atoms;
}
