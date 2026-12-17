import assert from 'node:assert/strict';
import {createDocument,createHistory,createEvaluator} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {buildAssembly} from '../src/app/modeller/assembly-recipes.js';
import {assemblyLinks,linkedFeatureChanges,hostCutTip,removeAssemblyChanges} from '../src/app/modeller/assembly-links.js';
const host=[{id:'s',op:'annulus',params:{outerRadius:100,thickness:10},inputs:[]},{id:'p',op:'line-path',params:{length:300},inputs:[]},{id:'h',op:'sweep-annulus',params:{},inputs:['s','p']}];
const engine=createEvaluator(operations);
const history=createHistory(createDocument(host,0),20);
for(let i=0;i<5;i++){
  const r=buildAssembly({kind:'cylinder-nozzle',host:'h',prefix:'N'+i,station:i/5,azimuth:i*90,offset:-15,inclination:0,roll:0,radius:30,length:70,thickness:5,pad:'yes',padOuterRadius:45,padThickness:8},history.current().features,engine.evaluate(history.current()).values);
  assert.deepEqual(r.features.find(f=>f.id==='N'+i+'-opened-host').inputs,[i===0?'h':'N'+(i-1)+'-opened-host','N'+i+'-bore-position']);
  history.apply(r.features.map(feature=>({type:'put',feature})));
}
const get=id=>history.current().features.find(f=>f.id===id);
assert.equal(hostCutTip(history.current().features,'h'),'N4-opened-host');
assert.deepEqual(get('N4-opened-host').inputs,['N3-opened-host','N4-bore-position']);
assert.equal(assemblyLinks(history.current().features).length,5);
const section=get('N2-section');
history.apply(linkedFeatureChanges(history.current(),{...section,params:{outerRadius:35,thickness:6}}));
assert.equal(get('N2-bore-tool').params.radius,29);
assert.equal(get('N2-pad-section').params.thickness,10);
assert.equal(get('N1-bore-tool').params.radius,25);
const p=get('N2-placed');
history.apply(linkedFeatureChanges(history.current(),{...p,params:{...p.params,station:.8,azimuth:17}}));
for(const id of ['N2-placed','N2-bore-position','N2-pad-position']){assert.equal(get(id).params.station,.8);assert.equal(get(id).params.azimuth,17);}
history.undo();assert.equal(get('N2-bore-position').params.station,.4);
history.redo();assert.equal(get('N2-pad-position').params.azimuth,17);
const path=get('p');history.apply(linkedFeatureChanges(history.current(),{...path,params:{length:600}}));
assert.equal(get('N2-bore-position').params.station,.4);
assert.equal(assemblyLinks(JSON.parse(JSON.stringify(history.current())).features)[2].bore.id,'N2-bore-position');
console.log('Linked assembly checks: five-nozzle chain, radius and wall, independent peers, composite placement, undo/redo, length and JSON identity.');

const before=history.current().features;
const removal=removeAssemblyChanges(history.current(),'N2-attachment');
assert.deepEqual(removal.find(c=>c.type==='put'&&c.feature.id==='N3-opened-host')?.feature.inputs,['N1-opened-host','N3-bore-position']);
history.apply(removal);
assert.equal(get('N2-attachment'),undefined);
assert.equal(get('N2-bore-tool'),undefined);
assert.equal(get('N2-opened-host'),undefined);
assert.deepEqual(get('N3-opened-host').inputs,['N1-opened-host','N3-bore-position']);
assert.equal(get('N4-opened-host').inputs[0],'N3-opened-host');
assert.equal(get('N1-bore-tool').params.radius,25);
assert.deepEqual([...engine.evaluate(history.current()).diagnostics],[]);
history.undo();assert.deepEqual(history.current().features,before);
console.log('Middle nozzle removal, surviving cut chain and exact history restoration checked.');
