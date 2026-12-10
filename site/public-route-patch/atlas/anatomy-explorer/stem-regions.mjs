import {createAnnotationRegion} from './annotation-region.mjs';
// Conceptual young eudicot stem; six bundles are illustrative, not a species-specific count.
const circle=r=>Array.from({length:32},(_,i)=>[.5+r*Math.cos((i+.17)*Math.PI/16),.5+r*Math.sin((i+.17)*Math.PI/16)]);
const sector=(inner,outer,center,half)=>{const arc=(r,rev=false)=>Array.from({length:5},(_,i)=>{const a=center-half+2*half*(rev?4-i:i)/4;return [.5+r*Math.cos(a),.5+r*Math.sin(a)]});return [...arc(outer),...arc(inner,true)];};
const band=(id,label,description,color,polygons)=>({id,label,description,color,polygons});
const raw=[
 band('epidermis','Epidermis','Outer protective layer of a young stem.','#b8d991',[[circle(.46),circle(.43)]]),
 band('cortex','Cortex','Ground tissues between the epidermis and vascular system. Roles vary with cell type.','#719c65',[[circle(.43),circle(.32)]]),
 band('ground','Interbundle ground tissue','Ground tissue between vascular bundles; bundle number and proportions vary.','#b3a67c',Array.from({length:6},(_,i)=>[sector(.202,.318,(i+.5)*Math.PI/3,.28)])),
 band('pith','Pith','Central ground tissue commonly rich in parenchyma in young eudicot stems.','#dacba2',[[circle(.20)]]),
 ...[['xylem','Xylem','Conducts water and mineral ions; lies toward the center of this vascular bundle.','#4e9bbb',.204,.249],['cambium','Vascular cambium','Meristematic cells between primary xylem and phloem in open vascular bundles.','#e9cc7b',.251,.266],['phloem','Phloem','Translocates sugars and other assimilates; lies outward of xylem here.','#b97b76',.268,.316]].map(([id,label,description,color,inner,outer])=>band(id,label,description,color,Array.from({length:6},(_,i)=>[sector(inner,outer,i*Math.PI/3,.22)])))
];
export const stemRegions=Object.freeze(raw.map(r=>Object.freeze({...r,polygons:Object.freeze(r.polygons.map(rings=>Object.freeze(rings.map(ring=>Object.freeze(ring.map(p=>Object.freeze(p))))))),regions:Object.freeze(r.polygons.map(createAnnotationRegion))})));
export function pickStemRegion(x,y){return stemRegions.findLast(r=>r.regions.some(p=>p.contains(x,y)))||null;}
