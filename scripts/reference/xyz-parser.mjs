// Adapted from 3Dmol.js XYZ.ts, blob 08b879efa48bac888f8bfbb37d6e5a0104c09b73. See LICENSE.3dmol.txt.
// Single-frame molecular coordinates only; no inferred bonds or crystal lattice.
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
      atom.atom = atom.elem =
        elem[0].toUpperCase() + elem.substring(1, 2).toLowerCase();
      atom.x = parseFloat(tokens[1]);
      atom.y = parseFloat(tokens[2]);
      atom.z = parseFloat(tokens[3]);
      atom.hetflag = true;
      atom.bonds = [];
      atom.bondOrder = [];
      atom.properties = {};
      atoms[i] = atom;
      if (tokens.length >= 7) {
        atom.dx = parseFloat(tokens[4]);
        atom.dy = parseFloat(tokens[5]);
        atom.dz = parseFloat(tokens[6]);
      }
    if(!/^[A-Z][a-z]?$/.test(atom.elem)||![atom.x,atom.y,atom.z].every(Number.isFinite)) throw new Error('Invalid atom');
  }
  if(lines.slice(offset).some(line=>line.trim())) throw new Error('Unexpected additional frame');
  return atoms;
}
