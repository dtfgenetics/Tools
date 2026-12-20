import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../site/public-route-patch/tools/index.html',import.meta.url),'utf8');
for(const token of ['id="toolSearchEmpty"','id="toolSearchReset"','aria-describedby="toolSearchHelp toolSearchStatus"','No tools matched that search.','Try a broader subject','event.key===\'Escape\'','reset?.addEventListener','empty.classList.toggle(\'tool-hidden\',visible.length>0)','empty.classList.toggle(\'tool-hidden\',!selectedCategory()||visible.length>0)']){
 assert.ok(page.includes(token),'Missing tools search usability contract: '+token);
}
const input=page.match(/<input[^>]*id="toolSearch"[^>]*>/);
assert.ok(input,'Tool search input missing');
assert.match(input[0],/type="search"/);
assert.match(page,/<div id="toolSearchEmpty"[^>]*role="status"/);
for(const token of ["event.key==='Enter'","event.key==='/'","window.location.assign(best.href)","event.target?.isContentEditable","Press Enter to open the best match"]){
 assert.ok(page.includes(token),'Missing keyboard search contract: '+token);
}
console.log('Tools search empty-state, keyboard navigation, and reset contract passed.');


// Execute the real inline script against a small deterministic DOM fixture.
// Static string checks alone cannot detect divergent search vs Enter rankings.
import vm from 'node:vm';
const script=page.slice(page.lastIndexOf('<script>')+8,page.lastIndexOf('</script>')).trim();
assert.ok(script.includes('function scoreCard'),'Missing interactive tool search');
new vm.Script(script,{filename:'tools-hub-search.js'});
function classes(){
 const active=new Set();
 return {contains:n=>active.has(n),add:n=>active.add(n),toggle(n,state){if(state===undefined)state=!active.has(n);state?active.add(n):active.delete(n);}};
}
function fixture(spec=[['Root Zone Temperature','/fixture-temperature/'],['Root Zone','/fixture-exact/']]){
 const handlers=new Map(),events=new Map(),visited=[];
 const input={value:'',addEventListener(n,fn){handlers.set('input:'+n,fn);},focus(){this.focused=true;}};
 const status={textContent:''},empty={classList:classes()};
 const category={value:'',addEventListener(n,fn){handlers.set('category:'+n,fn);}};
 const categoryControls={classList:classes()};categoryControls.classList.add('tool-hidden');
 const reset={classList:classes(),addEventListener(n,fn){handlers.set('reset:'+n,fn);}};
 const best={classList:classes(),textContent:'',href:null,setAttribute(name,value){if(name==='href')this.href=value;},removeAttribute(name){if(name==='href')this.href=null;}};
 const card=(title,href)=>({textContent:title,classList:classes(),querySelector(s){
   if(s==='a[href]')return {getAttribute:n=>n==='href'?href:null};
   if(s==='strong')return {textContent:title};
   return null;
 }});
 const cards=spec.map(([title,href])=>card(title,href));
 const groups=[...new Set(spec.map(item=>item[2]||'records'))].map(id=>{
   const members=cards.filter((_,index)=>(spec[index][2]||'records')===id);
   const panel={appendChild(c){const i=members.indexOf(c);if(i>=0)members.splice(i,1);members.push(c);}};
   return {dataset:{toolCategory:id},classList:classes(),open:false,querySelectorAll:s=>s==='.measure-panel article'?members:[],querySelector:s=>s==='.measure-panel'?panel:null};
 });
 const group=groups[0];
 const document={getElementById:id=>({toolSearch:input,toolSearchStatus:status,toolSearchEmpty:empty,toolSearchReset:reset,toolSearchBest:best,toolCategory:category,toolCategoryControls:categoryControls})[id]||null,querySelectorAll:s=>s==='#expanded-tools .tool-group'?groups:[],addEventListener(n,fn){events.set(n,fn);}};
 const window={location:{assign(url){visited.push(url);}}};
 vm.runInNewContext(script,{document,window});
 return {input,status,empty,reset,best,cards,group,groups,category,categoryControls,handlers,events,visited,event(key){return {key,preventDefault(){this.prevented=true;}};}};
}
{
 const t=fixture();
 assert.equal(t.status.textContent,'2 tools available');
 t.input.value='  root   zone  ';
 t.handlers.get('input:input')();
 assert.match(t.status.textContent,/best: Root Zone$/);
 const e=t.event('Enter');t.handlers.get('input:keydown')(e);
 assert.equal(e.prevented,true);
 assert.deepEqual(t.visited,['/fixture-exact/'],'Enter must choose the same top-ranked match as live filtering');
}
{
 const t=fixture();
 t.input.value='unmatched-query-xyz';
 t.handlers.get('input:input')();
 assert.equal(t.status.textContent,'No matching tools');
 assert.equal(t.empty.classList.contains('tool-hidden'),false);
 const noMatchEnter=t.event('Enter');t.handlers.get('input:keydown')(noMatchEnter);
 assert.equal(noMatchEnter.prevented,true,'No-match Enter must not submit or reload the page');
 assert.deepEqual(t.visited,[],'No-match Enter must not navigate');
 t.handlers.get('reset:click')();
 assert.equal(t.input.value,'');
 assert.equal(t.empty.classList.contains('tool-hidden'),true);
 assert.equal(t.status.textContent,'2 tools available');
 t.input.value='root';
 const e=t.event('Escape');t.handlers.get('input:keydown')(e);
 assert.equal(t.input.value,'');
 assert.equal(e.prevented,true);
 const slash={...t.event('/'),target:{tagName:'DIV'},ctrlKey:false,metaKey:false,altKey:false,shiftKey:false};
 t.events.get('keydown')(slash);
 assert.equal(t.input.focused,true);
 assert.equal(slash.prevented,true);
}
console.log('Tools search inline script syntax and DOM interactions passed.');


// Core standalone routes must be discoverable through the primary tool chooser,
// not merely mentioned in the hero/quick links where search cannot see them.
const expanded=page.split('id="expanded-tools">')[1]?.split('</section>')[0] || '';
const coreRoutes=['/growlens/','/atlas/','/ph-meter/','/tds-meter/','/vpd-chart/','/terpene-atlas/','/science-labs/'];
const linkedCards=[...expanded.matchAll(/<article>\s*<strong>[^<]+<\/strong>[\s\S]*?<a[^>]+href="(\/[^"]+\/)"[^>]*>/g)].map(m=>m[1]);
for (const route of coreRoutes) {
 assert.equal(linkedCards.filter(link=>link===route).length,1,
   'Core tool must be searchable exactly once as a standalone card: '+route);
 assert.ok(script.includes("'"+route+"':"), 'Core route is missing searchable task aliases: '+route);
}
assert.equal(linkedCards.length,new Set(linkedCards).size,'Search results must not repeat the same tool route');
assert.doesNotMatch(page, /href="\/shop\/"/, 'Seed purchasing is on hold; tools hub must not advertise Shop');
console.log('Standalone core-tool discovery and sales-hold navigation checks passed.');

// Search should accept how growers actually enter units and combined measurements.
// Keep filtering and Enter navigation in agreement for slash, hyphen and subscript queries.
{
 const t=fixture([['pH Meter','/ph-meter/'],['TDS / EC Meter','/tds-meter/'],['PPFD / DLI Light Lab','/ppfd-chart/'],['Ventilation & CO₂','/co2-ventilation/']]);
 for(const [query,expected] of [['pH/EC','/ph-meter/'],['PPFD/DLI','/ppfd-chart/'],['CO₂','/co2-ventilation/'],['µS/cm','/tds-meter/']]){
   t.input.value=query;
   t.handlers.get('input:input')();
   assert.notEqual(t.status.textContent,'No matching tools','Search should match '+query);
   const before=t.visited.length;
   t.handlers.get('input:keydown')(t.event('Enter'));
   assert.equal(t.visited.length,before+1,'Enter should navigate for '+query);
   assert.equal(t.visited.at(-1),expected,'Wrong search destination for '+query);
 }
}
console.log('Scientific notation and compound-unit tool search checks passed.');


// Protocol-relative URLs start with "/" but navigate to another origin.
// Search Enter must never follow them, even when the unsafe result ranks first.
{
 const t=fixture([['Best Match','//attacker.example/'],['Secondary Match','/safe-tool/']]);
 t.input.value='Best Match';
 t.handlers.get('input:input')();
 t.handlers.get('input:keydown')(t.event('Enter'));
 assert.deepEqual(t.visited,[],'Enter must not navigate to a protocol-relative external URL');
 t.input.value='Secondary Match';
 t.handlers.get('input:input')();
 t.handlers.get('input:keydown')(t.event('Enter'));
 assert.deepEqual(t.visited,['/safe-tool/'],'Valid same-origin route must remain keyboard accessible');
}
console.log('Tools search same-origin keyboard navigation guard passed.');

{
// Browsers normalize backslashes in special-scheme URLs, so /\\evil.example/
// can become a network-path redirect. Reject these and control characters.
 const unsafe=['/\\\\attacker.example/','/safe\\\\attacker.example/','/safe\npath/','/safe\tpath/'];
 for(const href of unsafe){
   const t=fixture([['Unsafe Match',href]]);
   t.input.value='Unsafe Match';
   t.handlers.get('input:input')();
   t.handlers.get('input:keydown')(t.event('Enter'));
   assert.deepEqual(t.visited,[],'Unsafe URL must never navigate: '+JSON.stringify(href));
 }
 const t=fixture([['Safe Match','/vpd-chart/']]);
 t.input.value='Safe Match';
 t.handlers.get('input:input')();
 t.handlers.get('input:keydown')(t.event('Enter'));
 assert.deepEqual(t.visited,['/vpd-chart/']);
}
console.log('Tools search browser URL normalization and control-character guard passed.');


{
 // A stale or injected card must not reopen commerce routes while seed sales are held.
 for(const href of ['/shop/','/cart/','/checkout/','/my-account/','/CHECKOUT/?redirect=1']){
   const t=fixture([['Purchase Match',href]]);
   t.input.value='Purchase Match';
   t.handlers.get('input:input')();
   t.handlers.get('input:keydown')(t.event('Enter'));
   assert.deepEqual(t.visited,[],'Commerce route must remain inaccessible from search: '+href);
 }
 const t=fixture([['Science Match','/ph-meter/']]);
 t.input.value='Science Match';
 t.handlers.get('input:input')();
 t.handlers.get('input:keydown')(t.event('Enter'));
 assert.deepEqual(t.visited,['/ph-meter/'],'Educational navigation must remain available');
}
console.log('Tools search commerce-hold keyboard guard passed.');

{
 // Search status and visible cards must never recommend an unsafe destination.
 const t=fixture([['External Best','//attacker.example/'],['Local Best','/ph-meter/']]);
 assert.equal(t.status.textContent,'1 tool available');
 t.input.value='External Best';
 t.handlers.get('input:input')();
 assert.equal(t.status.textContent,'No matching tools');
 assert.equal(t.empty.classList.contains('tool-hidden'),false);
 t.handlers.get('input:keydown')(t.event('Enter'));
 assert.deepEqual(t.visited,[]);
 t.input.value='Local Best';
 t.handlers.get('input:input')();
 assert.match(t.status.textContent,/best: Local Best$/);
 t.handlers.get('input:keydown')(t.event('Enter'));
 assert.deepEqual(t.visited,['/ph-meter/']);
}
console.log('Unsafe tool cards excluded from visible results and best-match status.');

// Unsafe cards must not remain visible when excluded from search inventory.
{
 const t=fixture([['External','//attacker.example/'],['Checkout','/checkout/'],['Safe','/vpd-chart/']]);
 assert.equal(t.status.textContent,'1 tool available');
 assert.equal(t.cards[0].classList.contains('tool-hidden'),true);
 assert.equal(t.cards[1].classList.contains('tool-hidden'),true);
 assert.equal(t.cards[2].classList.contains('tool-hidden'),false);
 t.input.value='Safe';t.handlers.get('input:input')();
 assert.equal(t.cards[0].classList.contains('tool-hidden'),true);
 assert.equal(t.cards[1].classList.contains('tool-hidden'),true);
 t.handlers.get('reset:click')();
 assert.equal(t.cards[0].classList.contains('tool-hidden'),true);
 assert.equal(t.cards[1].classList.contains('tool-hidden'),true);
}
console.log('Rejected unsafe cards remain hidden after search and reset.');

{
 // Encoded paths and dot segments can be normalized by browsers into commerce
 // destinations even when the raw href does not begin with /checkout/.
 const unsafe=['/%63art/','/%63heckout/','/shop/../checkout/','/tools/../../cart/','/tools/./../my-account/','/%2f%2fattacker.example/'];
 for(const href of unsafe){
   const t=fixture([['Encoded or Traversal',href]]);
   assert.equal(t.status.textContent,'0 tools available','Unsafe card must not be counted: '+href);
   t.input.value='Encoded or Traversal';
   t.handlers.get('input:input')();
   assert.equal(t.status.textContent,'No matching tools');
   t.handlers.get('input:keydown')(t.event('Enter'));
   assert.deepEqual(t.visited,[],'Browser-normalized unsafe path must not navigate: '+href);
 }
 for(const href of ['/vpd-chart/','/ph-meter/','/ppfd-chart/']){
   const t=fixture([['Valid Education',href]]);
   t.input.value='Valid Education';
   t.handlers.get('input:input')();
   t.handlers.get('input:keydown')(t.event('Enter'));
   assert.deepEqual(t.visited,[href]);
 }
}
console.log('Encoded-path and traversal search navigation regression checks passed.');


// Query-string commerce mutations must not be reachable through Tools search.
// WooCommerce supports ?add-to-cart=... on otherwise innocuous paths.
{
 const unsafe=['/tools/?add-to-cart=123','/?add-to-cart=123','/vpd-chart/?add-to-cart=123','/ph-meter/#checkout'];
 for(const href of unsafe){
  const t=fixture([['Unsafe query destination',href]]);
  assert.equal(t.status.textContent,'0 tools available','Unsafe query/fragment card must be excluded: '+href);
  t.input.value='Unsafe query destination';
  t.handlers.get('input:input')();
  t.handlers.get('input:keydown')(t.event('Enter'));
  assert.deepEqual(t.visited,[],'Unsafe query/fragment destination must not navigate: '+href);
 }
 const t=fixture([['Safe science route','/vpd-chart/']]);
 t.input.value='Safe science route';
 t.handlers.get('input:input')();
 t.handlers.get('input:keydown')(t.event('Enter'));
 assert.deepEqual(t.visited,['/vpd-chart/']);
}
console.log('Tools search query-string purchase mutation guard passed.');

// Keep direct application access ahead of extended workflow guidance.
assert.ok(page.indexOf('id="expanded-tools"')>=0 && page.indexOf('id="expanded-tools"')<page.indexOf('id="task-workflows"'));
assert.match(page, /href="#expanded-tools">Browse all tools/);
const sharedCss=readFileSync(new URL('../site/public-route-patch/assets/thc-tool-suite-v1.css',import.meta.url),'utf8');
for(const token of ['font-variant-numeric:tabular-nums','overscroll-behavior-inline:contain','.tabs a{display:inline-flex;align-items:center;min-height:44px']) assert.ok(sharedCss.includes(token), 'Shared workbench contract: '+token);

{
 const t=fixture([['THC GrowLens','/growlens/'],['Plant Atlas','/atlas/']]);
 assert.equal(t.group.open,false);
 t.input.value='grow journal';t.handlers.get('input:input')();
 assert.match(t.status.textContent,/best: THC GrowLens$/);
 assert.equal(t.group.open,true);
 t.handlers.get('input:keydown')(t.event('Enter'));
 assert.equal(t.visited.at(-1),'/growlens/');
 t.handlers.get('reset:click')();
 assert.equal(t.group.open,false,'Reset restores pre-search collapsed group');
 t.group.open=true;
 t.input.value='anatomy';t.handlers.get('input:input')();
 assert.match(t.status.textContent,/best: Plant Atlas$/);
 t.handlers.get('input:keydown')(t.event('Enter'));
 assert.equal(t.visited.at(-1),'/atlas/');
 t.handlers.get('reset:click')();
 assert.equal(t.group.open,true,'Reset preserves user-opened group');
}
console.log('GrowLens and Plant Atlas discovery and disclosure state restoration passed.');

// Search must be reached before featured-app descriptions or repeated reference shortcuts.
const directoryStart=page.indexOf('id="expanded-tools"');
const directoryEnd=page.indexOf('</section>',directoryStart);
assert.ok(directoryStart>=0&&directoryEnd>directoryStart);
for(const marker of ['id="choose-tool"','id="reference-tools-title"','Shared cultivation context']){
  assert.ok(page.indexOf(marker)>directoryEnd,'Move supporting content below tool search results: '+marker);
}
assert.ok(page.indexOf('id="toolSearch"')<page.indexOf('id="choose-tool"'));
console.log('Search-first directory and supporting content order passed.');

// Touch actions share the same safe ranking as keyboard navigation, and never keep stale hrefs.
{
 const t=fixture([['Light Lab','/ppfd-chart/'],['Root Zone','/root-zone-temperature/'],['Unsafe','/checkout/']]);
 assert.ok(t.reset.classList.contains('tool-hidden'));
 assert.equal(t.best.href,null);
 t.input.value='light';t.handlers.get('input:input')();
 assert.equal(t.best.href,'/ppfd-chart/');assert.equal(t.best.textContent,'Open Light Lab');
 assert.ok(!t.best.classList.contains('tool-hidden'));assert.ok(!t.reset.classList.contains('tool-hidden'));
 const composing={...t.event('Enter'),isComposing:true};t.handlers.get('input:keydown')(composing);
 assert.deepEqual(t.visited,[]);assert.ok(!composing.prevented);
 t.handlers.get('input:keydown')(t.event('Enter'));assert.equal(t.visited.at(-1),t.best.href);
 t.input.value='unsafe';t.handlers.get('input:input')();assert.equal(t.best.href,null);assert.ok(t.best.classList.contains('tool-hidden'));
 t.handlers.get('reset:click')();assert.equal(t.input.value,'');assert.ok(t.input.focused);assert.ok(t.reset.classList.contains('tool-hidden'));
}
console.log('Touch search actions, stale destination protection, and input composition checks passed.');

// Category controls are progressive enhancement: all original native groups remain accessible without JS.
assert.match(page, /id="toolCategoryControls" class="tool-category-controls tool-hidden"/);
assert.match(page, /<label for="toolCategory">Browse by category<\/label>/);
const options=[...expanded.matchAll(/<option value="([^"]*)">/g)].map(m=>m[1]).filter(Boolean);
const categories=[...expanded.matchAll(/<details class="tool-group" data-tool-category="([^"]+)"/g)].map(m=>m[1]);
assert.deepEqual(options,categories,'Each category choice must map exactly once to a directory group');
assert.equal(new Set(categories).size,4,'All four original tool groups must remain accessible');
assert.match(page,/\.tool-category-controls select\{[^}]*min-height:46px/);
{
 const t=fixture([['Alpha Archive','/fixture-alpha/','records'],['Alpha Index','/fixture-beta/','environment'],['Gamma Index','/fixture-gamma/','environment']]);
 assert.equal(t.status.textContent,'3 tools available');
 assert.ok(!t.categoryControls.classList.contains('tool-hidden'),'Category controls are revealed after initialization');
 t.groups[0].open=true;
 t.category.value='environment';
 t.handlers.get('category:change')();
 assert.equal(t.status.textContent,'2 tools in selected category');
 assert.ok(t.groups[0].classList.contains('tool-hidden'));
 assert.ok(!t.groups[1].classList.contains('tool-hidden')&&t.groups[1].open);
 assert.equal(t.best.href,null,'Category selection alone must not choose an arbitrary best tool');
 t.input.value='alpha';
 t.handlers.get('input:input')();
 assert.equal(t.best.href,'/fixture-beta/');
 t.handlers.get('input:keydown')(t.event('Enter'));
 assert.equal(t.visited.at(-1),'/fixture-beta/','Enter and touch best match must honor category');
 t.input.value='archive';
 t.handlers.get('input:input')();
 assert.equal(t.status.textContent,'No matching tools');
 assert.ok(!t.empty.classList.contains('tool-hidden'));
 const count=t.visited.length;
 t.handlers.get('input:keydown')(t.event('Enter'));
 assert.equal(t.visited.length,count,'No category match must not navigate elsewhere');
 t.category.value='records';
 t.handlers.get('category:change')();
 assert.equal(t.input.value,'archive','Changing category preserves the search term');
 assert.equal(t.best.href,'/fixture-alpha/');
 t.handlers.get('input:keydown')(t.event('Escape'));
 assert.equal(t.category.value,'records','Escape clears text only, not the category');
 assert.equal(t.status.textContent,'1 tool in selected category');
 t.handlers.get('reset:click')();
 assert.equal(t.category.value,'');
 assert.equal(t.input.value,'');
 assert.equal(t.status.textContent,'3 tools available');
 assert.ok(t.groups[0].open&&!t.groups[1].open,'Reset restores each pre-filter disclosure state');
 assert.ok(t.groups.every(g=>!g.classList.contains('tool-hidden')));
 assert.ok(t.reset.classList.contains('tool-hidden'));
}
console.log('Category browsing, combined search, safe navigation, and complete reset passed.');

// First-time visitors can search by goal without knowing scientific acronyms.
{
 const t=fixture([['Light Lab','/ppfd-chart/','environment'],['pH Meter','/ph-meter/','water'],['Grow Doc','/thc-grow-doc/','health']]);
 const cases=[
  ['How much light?','/ppfd-chart/','environment'],
  ['Check my water pH','/ph-meter/','water'],
  ['Why are my leaves yellow?','/thc-grow-doc/','health'],
 ];
 for(const [query,href,category] of cases){
  t.category.value=category;t.handlers.get('category:change')();
  t.input.value=query;t.handlers.get('input:input')();
  assert.equal(t.best.href,href,`Expected a direct tool match for "${query}"`);
  t.handlers.get('input:keydown')(t.event('Enter'));
  assert.equal(t.visited.at(-1),href);
 }
 t.category.value='environment';t.handlers.get('category:change')();
 assert.equal(t.best.href,null,'Plain-language matches cannot escape the selected category');
}
console.log('Plain-language tool goals route to the relevant tool.');
