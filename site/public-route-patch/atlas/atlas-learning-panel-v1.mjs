const groups=[
{ids:['root-system','root-crown','lateral-root','fine-roots','root-tip'],fact:'Root hairs are extensions of individual epidermal cells.',copy:'Roots anchor the plant and absorb water and dissolved mineral ions. The root tip contains dividing cells and a protective root cap.',image:'THC-ENC-041_Root_Tip_Development_and_Functional_Zones.jpg',alt:'Illustration of root tip development and functional zones'},
{ids:['nodes-branching','stem-vascular'],fact:'A node is a location where leaves or branches attach to a stem.',copy:'Stems support organs and contain vascular tissues. Xylem conducts water and minerals; phloem distributes sugars and other organic solutes.',image:'THC-ENC-001_VIS-03_Nodes_Internodes_Branching_v3.0.0.jpg',alt:'Illustration of nodes, internodes and branching'},
{ids:['leaf-module','leaflet','leaf-margin','leaf-blade','leaf-venation','petiole','stomatal-surface'],fact:'Guard cells regulate the opening of stomatal pores.',copy:'Leaves capture light for photosynthesis. Stomata regulate gas exchange and water loss, while veins transport water and photosynthetic products.',image:'THC-ENC-068_Stomata_Guard_Cells_and_Gas_Exchange.jpg',alt:'Illustration of stomata, guard cells and gas exchange'},
{ids:['flower-anatomy','reproductive-biology','preflower-site','pistillate-flower','bract','stigma','ovary-ovule'],fact:'A stigma receives pollen during sexual reproduction.',copy:'Flowers contain reproductive structures. In pistillate flowers, the ovary encloses an ovule, which can develop into a seed following fertilization.',image:'THC-ENC-001_VIS-05_Reproductive_Structures_v3.0.0.jpg',alt:'Illustration of reproductive structures'},
{ids:['trichomes-resin','capitate-stalked-trichome','trichome-gland-head','trichome-stalk'],fact:'Glandular and non-glandular trichomes have different biological roles.',copy:'Trichomes are epidermal outgrowths. Glandular types produce and accumulate specialized metabolites; non-glandular types can provide physical protection.',image:'THC-ENC-001_VIS-07_Trichomes_on_Cannabis_Surfaces_v3.0.0.jpg',alt:'Illustration of trichomes on cannabis surfaces'}
];
export function getLearningContext(id){return groups.find(g=>g.ids.includes(id))??null;}
export function mountLearningPanel(panel,target=globalThis.window){
 if(!panel||!target)return false;
 const fact=panel.querySelector('[data-learning-fact]'),copy=panel.querySelector('[data-learning-copy]'),img=panel.querySelector('img'),close=panel.querySelector('button');
 if(!fact||!copy||!img||!close)return false;
 close.addEventListener('click',()=>{panel.hidden=true;});
 img.addEventListener('error',()=>{img.hidden=true;});
 target.addEventListener('plant-atlas:selection',event=>{
 const context=getLearningContext(event.detail?.id);
 panel.hidden=!context;
 if(!context){img.removeAttribute('src');return;}
 fact.textContent=context.fact;
 copy.textContent=context.copy;
 img.alt=context.alt;
 img.hidden=false;
 img.src=new URL('./assets/'+context.image,import.meta.url).href;
 });
 return true;
}
