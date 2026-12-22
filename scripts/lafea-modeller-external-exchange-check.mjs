import {assemblyDrafts} from '../src/app/modeller/assembly-preview.js';
import {buildAssembly} from '../src/app/modeller/assembly-recipes.js';
import {worldJunctionFrame} from '../src/app/modeller/external-exchange.js';
import {surfaceFrame} from '../src/app/modeller/surface-frame.js';
import {mapLocalLoad} from '../src/app/modeller/local-loads.js';
import assert from 'node:assert/strict';
import {createDocument,createEvaluator,createHistory,transact} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {linkedFeatureChanges,assemblyLinks} from '../src/app/modeller/assembly-links.js';
import {openExchange,exchangeReport,importedNozzleLinks} from '../src/app/modeller/external-exchange.js';
import {engineeringSnapshot} from '../src/app/modeller/engineering-ownership.js';
const f=(id,op,params={},inputs=[])=>({id,op,params,inputs});
const axes=[{ux:1,uy:0,uz:0,nx:0,ny:0,nz:1},{ux:0,uy:1,uz:0,nx:1,ny:0,nz:0},{ux:0,uy:0,uz:1,nx:0,ny:1,nz:0}];
const engine=createEvaluator(operations);
for(const [i,axesValue] of axes.entries()){
 const frame={ox:100,oy:200,oz:300,...axesValue},hs={componentId:'S',type:'EQUIPMENT-SHELL'},host='shell:S:host';
 const fs=[f('shell:S:section','annulus',{outerRadius:100,thickness:10,dxFSource:hs,dxFExportWarnings:['Original source omitted one unbound route.']}),f('shell:S:axis','line-path',{length:800}),f(host,'sweep-annulus',{},['shell:S:section','shell:S:axis'])];let tip=host;
 for(let j=0;j<4;j++){
  const p='shell:S:nozzle:N'+j,src={componentId:'N'+j,type:'NOZZLE',equipmentId:'E',nozzleTag:'N'+j},az=j*90,station=.2+j*.2;
  const surface={station,azimuth:az,offset:-35,inclination:j===2?20:0,roll:0};
  // Fourth nozzle preserves explicit oblique direction in host-local XYZ.
  const op=j===3?'place-in-frame':'place-on-surface';
  const a=j===3?{ox:0,oy:-65,oz:station*800,ux:0,uy:0,uz:1,nx:.2,ny:-Math.sqrt(.96),nz:0}:surface;
  const refs=id=>op==='place-in-frame'?[id]:[id,host];
  fs.push(f(p+':section','annulus',{outerRadius:20,thickness:5,dxFSource:src}),f(p+':axis','line-path',{length:90}),f(p+':neck','sweep-annulus',{},[p+':section',p+':axis']),f(p+':bore','solid-cylinder',{radius:15,length:90}),f(p+':placed',op,a,refs(p+':neck')),f(p+':cutter',op,a,refs(p+':bore')),f(p+':saddle','trim-exterior',{},[p+':placed',host]),f(p+':opening','subtract',{},[tip,p+':cutter']),f(p+':world','place-in-frame',{...frame,dxFSource:src},[p+':saddle']));tip=p+':opening';
 }
 fs.push(f('shell:S:world','place-in-frame',{...frame,dxFSource:hs},[tip]));
 const doc=createDocument(fs,i),history=createHistory(doc,20),original=JSON.stringify(doc),get=id=>history.current().features.find(f=>f.id===id);
 assert.equal(importedNozzleLinks(doc.features).length,4);
 assert.equal(assemblyLinks(doc.features).length,3);
 assert.equal(assemblyLinks(doc.features)[0].bore.id,'shell:S:nozzle:N0:cutter');
 assert.ok(exchangeReport(doc).nozzles.every(x=>x.consistent&&x.worldConsistent));
 assert.ok(exchangeReport(doc).warnings.includes('Original source omitted one unbound route.'));
 assert.equal(JSON.stringify(openExchange(original)),original);
 for(let j=0;j<4;j++){
  const p='shell:S:nozzle:N'+j,section=get(p+':section'),path=get(p+':axis');
  history.apply(linkedFeatureChanges(history.current(),{...section,params:{...section.params,outerRadius:22}}));
  history.apply(linkedFeatureChanges(history.current(),{...path,params:{length:100}}));
  assert.equal(get(p+':bore').params.radius,17);assert.equal(get(p+':bore').params.length,100);
  assert.equal(get(p+':section').params.dxFSource.componentId,'N'+j);
  history.undo();assert.equal(get(p+':bore').params.length,90);history.redo();
 }
 const placed=get('shell:S:nozzle:N3:placed');history.apply(linkedFeatureChanges(history.current(),{...placed,params:{...placed.params,ox:4,oz:700}}));
 assert.equal(get('shell:S:nozzle:N3:cutter').params.ox,4);assert.equal(get('shell:S:nozzle:N3:cutter').params.oz,700);
 const world=get('shell:S:world');history.apply(linkedFeatureChanges(history.current(),{...world,params:{...world.params,ox:125}}));
 for(let j=0;j<4;j++)assert.equal(get('shell:S:nozzle:N'+j+':world').params.ox,125);
 const beforeAdd=history.current(),recipe=buildAssembly({kind:'cylinder-nozzle',host,prefix:'Added',station:.5,azimuth:45,offset:-35,inclination:0,roll:0,radius:20,thickness:5,length:90,pad:'no'},beforeAdd.features,engine.evaluate(beforeAdd).values);
 assert.equal(recipe.world,'Added-attachment:world');assert.deepEqual(recipe.updates.find(x=>x.id==='shell:S:world').inputs,['Added-opened-host']);
 history.apply([...recipe.features,...recipe.updates].map(feature=>({type:'put',feature})));
 assert.equal(get(recipe.world).params.ox,125);assert.equal(get(recipe.world).params.dxFSource,undefined);
 const afterAdd=history.current(),native=engine.evaluate(afterAdd).values.get(host),trim=get('Added-attachment'),local=surfaceFrame(native,get('Added-placed').params),worldFrame=worldJunctionFrame(afterAdd.features,trim,local);
 const transform=v=>i===0?v:i===1?[v[2],v[0],v[1]]:[v[1],v[2],v[0]];
 const expected=transform(local.point).map((x,k)=>x+[125,200,300][k]);
 for(let k=0;k<3;k++)assert.ok(Math.abs(worldFrame.point[k]-expected[k])<1e-9);
 const radial=transform(local.normal).map(x=>x*100),mapped=mapLocalLoad({frame:'global',force:radial,moment:[0,0,0],offset:[0,0,0]},worldFrame,'pipe',0);
 assert.ok(Math.abs(mapped.hostLocal.Fz-100)<1e-9);
 assert.equal(assemblyLinks(afterAdd.features).find(x=>x.trim.id==='Added-attachment').world.id,recipe.world);
 const evaluated=engine.evaluate(history.current());
 const previews=assemblyDrafts(afterAdd,evaluated.values,['Added-section']);
 assert.equal(previews.length,1);for(let k=0;k<3;k++)assert.ok(Math.abs(previews[0].frame.origin[k]-worldFrame.origin[k])<1e-9);
 const hostDraft=assemblyDrafts(afterAdd,evaluated.values,['shell:S:world']);
 assert.deepEqual(hostDraft.find(x=>x.id===host).frame.origin,[125,200,300]);assert.deepEqual([...evaluated.diagnostics],[]);
 const envelope=engineeringSnapshot(history.current(),evaluated.values);
 assert.equal(envelope.externalSource.nozzles.length,4);
 const reopened=openExchange(JSON.stringify(envelope));assert.deepEqual(reopened,history.current());assert.deepEqual(openExchange(JSON.stringify(reopened)),reopened);
 assert.throws(()=>openExchange(JSON.stringify({...envelope,units:{...envelope.units,length:'in'}})),/units/);
 assert.throws(()=>openExchange(JSON.stringify({...envelope,revision:envelope.revision+1})),/revisions/);
 const invalid=transact(doc,[{type:'put',feature:{...doc.features.find(x=>x.id==='shell:S:nozzle:N0:world'),params:{...frame,dxFSource:{componentId:'other',type:'NOZZLE'}}}}]);
 assert.equal(importedNozzleLinks(invalid.features).length,3);
 assert.ok(exchangeReport(invalid).warnings.some(w=>w.includes('unresolved')));
}
console.log('12 independent source-contract nozzles across three host orientations: graph, dimensions, two roundtrips, shared world frame, provenance, unsupported units and conflicting source identity.');
