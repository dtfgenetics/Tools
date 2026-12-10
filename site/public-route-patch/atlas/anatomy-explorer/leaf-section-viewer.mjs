import {leafRegions} from './leaf-regions.mjs';
import {mountSectionViewer} from './section-viewer.mjs';
mountSectionViewer({prefix:'leaf',regions:leafRegions,loadGeometry:()=>import('./leaf-section-geometry.mjs'),colors:Object.fromEntries(leafRegions.map((r,i)=>[r.id,['#bdd6a4','#5f9f68','#80b77a','#b2ce97','#609c73','#182d25'][i]])),label:'Rotatable conceptual leaf tissue section. Use the tissue buttons for keyboard selection.'});
