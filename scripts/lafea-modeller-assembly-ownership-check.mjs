import assert from 'node:assert/strict';
import {createDocument,createHistory,createEvaluator,transact} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {buildAssembly} from '../src/app/modeller/assembly-recipes.js';
import {assemblyLinks,linkedFeatureChanges,assignAssemblyLinks,removeAssemblyChanges,hostCutPlan} from '../src/app/modeller/assembly-links.js';
import {copyRoundAssembly} from '../src/app/modeller/assembly-copy.js';
import {clearanceSeam,hostSeamPlan} from '../src/app/modeller/host-seam.js';
import {assemblyDrafts} from '../src/app/modeller/assembly-preview.js';
const base=[{id:'s',op:'annulus',params:{outerRadius:100,thickness:10},inputs:[]},{id:'p',op:'line-path',params:{length:1000},inputs:[]},{id:'h',op:'sweep-annulus',params:{},inputs:['s','p']}];
const engine=createEvaluator(operations),history=createHistory(createDocument(base,0),40);
const get=id=>history.current().features.find(f=>f.id===id);
for(const [prefix,kind,section,station,azimuth] of [['N','cylinder-nozzle','hollow',.2,0],['T','pipe-trunnion','solid',.4,90],['H','pipe-trunnion','hollow',.6,180]]){
  const doc=history.current(),r=buildAssembly({prefix,kind,section,station,azimuth,host:'h',radius:25,thickness:5,length:80,offset:-25,inclination:0,roll:0,pad:'yes',padOuterRadius:40,padThickness:8},doc.features,engine.evaluate(doc).values);
  history.apply(r.features.map(feature=>({type:'put',feature})));
}
const before=history.current(),legacy=createDocument(before.features.map(f=>f.id==='N-attachment'?{...f,params:{}}:f),0);
assert.equal(assemblyLinks(legacy.features)[0].bore.id,'N-bore-position');
const legacyEdit=transact(legacy,linkedFeatureChanges(legacy,{...get('N-section'),params:{outerRadius:28,thickness:5}}));
assert.equal(legacyEdit.features.find(f=>f.id==='N-attachment').params.assemblyLinks.bore,'N-bore-position');
const bad=transact(before,[{type:'put',feature:{...get('T-attachment'),params:{assemblyLinks:{bore:'N-bore-position',pad:'T-reinforcement'}}}}]);
assert.equal(assemblyLinks(bad.features).filter(l=>l.bore?.id==='N-bore-position').length,0);
assert.ok(assemblyLinks(bad.features).find(l=>l.trim.id==='T-attachment').unresolved);
const repaired=transact(bad,assignAssemblyLinks(bad,'T-attachment',{bore:null,pad:'T-reinforcement'}));
assert.equal(assemblyLinks(repaired.features)[0].bore.id,'N-bore-position');
for(const [radius,length] of [[15,70],[17,75],[19,80],[20,85],[21,90],[22,95]]){
  const prior=get('N-bore-tool');history.apply(linkedFeatureChanges(history.current(),{...prior,params:{radius,length}}));
  assert.equal(get('N-section').params.thickness,25-radius);assert.equal(get('N-path').params.length,length);assert.equal(get('N-pad-path').params.length,length);
}
for(const [id,role] of [['N-section','outerRadius'],['H-section','outerRadius'],['T-solid','radius']]){
  const f=get(id),next=transact(history.current(),linkedFeatureChanges(history.current(),{...f,params:{...f.params,[role]:30}}));
  const preview=assemblyDrafts(next,engine.evaluate(next).values,[id]);
  assert.equal(preview.length,1);assert.equal(preview[0].id,id[0]+'-attachment');assert.equal(get(id).params[role],25);
}
history.apply([{type:'put',feature:{id:'N-inspection',op:'bore-inspection',params:{tolerance:.001,volumeTolerance:.01,probeLength:2},inputs:['N-opened-host','N-attachment']}}]);
const doc=history.current(),copied=copyRoundAssembly(doc,engine.evaluate(doc).values,'N-attachment',{prefix:'N2',station:.8,azimuth:270});
assert.ok(!copied.features.some(f=>f.id==='N-inspection'));
assert.deepEqual(copied.updates.find(f=>f.id==='N-inspection').inputs,['N2-opened-host','N-attachment']);
history.apply([...copied.features,...copied.updates].map(feature=>({type:'put',feature})));
assert.deepEqual(get('N2-opened-host').inputs,['N-opened-host','N2-bore-position']);assert.equal(get('N2-bore-tool').params.radius,22);assert.equal(get('N2-placed').params.azimuth,270);
assert.ok(hostSeamPlan(history.current(),engine.evaluate(history.current()).values).get('h').clearance>0);
const seam=clearanceSeam([{azimuth:0,radius:25},{azimuth:90,radius:25},{azimuth:180,radius:25},{azimuth:270,radius:25}],90);
assert.ok(Math.abs(seam.clearance-(45-Math.asin(25/90)*180/Math.PI))<1e-9);
const branched=transact(history.current(),[{type:'put',feature:{...get('N2-opened-host'),inputs:['h','N2-bore-position']}}]);
const reconciled=hostCutPlan(branched.features,'h');assert.equal(reconciled.tip,'N2-opened-host');assert.deepEqual(reconciled.updates.find(f=>f.id==='N2-opened-host').inputs,['N-opened-host','N2-bore-position']);
const removed=transact(history.current(),removeAssemblyChanges(history.current(),'N-attachment'));
assert.deepEqual(removed.features.find(f=>f.id==='N2-opened-host').inputs,['h','N2-bore-position']);
assert.deepEqual([...engine.evaluate(removed).diagnostics],[]);
console.log('PASS legacy and explicit ownership, conflict isolation, 18 reverse links, three drafts, copy, seam and removal');
