import assert from 'node:assert/strict';
import {benchmarkModel} from '../e2e/fixtures/attachment-edit-model.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {createEvaluator} from '../src/app/modeller/document.js';
import {wrcScreenPlan} from '../src/app/modeller/wrc-screen.js';
import {wrcCaseBases} from '../src/app/modeller/wrc-case-identity.js';
import {modellerWrcCase} from '../src/app/modeller/wrc-case-export.js';
import {CASE_SCHEMA,checkVessel,vesselFromFile} from '../src/app/wrc/vessel-model.js';
import {readProject,restoreProjectWrc,validProjectSettings,writeProject} from '../src/app/modeller/project-file.js';

const source=benchmarkModel(false),engine=createEvaluator(operations),settings=['0.25','0.15','0.00001'];
const makePlans=model=>wrcScreenPlan(model,engine.evaluate(model).values);
const plans=makePlans(source),first=plans[0],bases=wrcCaseBases(source,plans,settings);
const result=checkVessel(vesselFromFile(modellerWrcCase({...first,sourceRevision:0},CASE_SCHEMA))).rows[0].batch.cases[0].result;
const file=writeProject(source,settings,[{id:first.id,state:'current',revision:0,basis:bases.get(first.id),result}],first.id);
const open=(packet=file)=>{
 const project=readProject(JSON.stringify(packet)),now=makePlans(project.model);
 return restoreProjectWrc(project,now,wrcCaseBases(project.model,now,project.settings??[]));
};
assert.equal(result.locations.flatMap(l=>l.result.rows).length,16);
assert.equal(open().results.get(first.id).result.governing.stressIntensity,result.governing.stressIntensity);
assert.deepEqual(readProject(JSON.stringify(source)),{model:source});
assert.equal(validProjectSettings(settings),true);
assert.throws(()=>writeProject(source,['0.25','2','0.1'],[],null),/geometry settings/);
for(const [label,edit] of [
 ['geometry',p=>{p.model.features.find(f=>f.op==='place-on-surface').params.station=0.55;}],
 ['pressure',p=>{p.model.features.find(f=>f.id===first.id).params.designPressure+=0.1;}],
 ['kernel setting',p=>{p.settings[0]='0.35';}],
 ['invalid settings',p=>{p.settings[0]='';}],
 ['governing value',p=>{p.wrc.cases[0].result.governing.stressIntensity+=0.1;}],
 ['missing point',p=>{p.wrc.cases[0].result.locations[0].result.rows.pop();}],
 ['swapped interface',p=>{p.wrc.cases[0].result.locations.reverse();}],
 ['stale',p=>{p.wrc.cases[0].state='stale';}],
 ['case ownership',p=>{p.wrc.cases[0].id='not-a-real-case';}],
 ['duplicate ownership',p=>{p.wrc.cases.push(p.wrc.cases[0]);}],
 ['wrong WRC format',p=>{p.wrc.format='future-format';}],
 ['future revision',p=>{p.wrc.cases[0].revision=1;}]
]){
 const changed=structuredClone(file);edit(changed);
 assert.equal([...open(changed).results.values()].filter(r=>r.result).length,0,label);
}
const renamed=structuredClone(file);
renamed.model.features.find(f=>f.id===first.id).params.caseName='Renamed case';
renamed.model.revision=1;
assert.equal(open(renamed).results.get(first.id).revision,0);
assert.equal(open(renamed).results.get(first.id).result.governing.stressIntensity,result.governing.stressIntensity);
console.log('WRC project: one 16-point round trip, twelve falsifiers, rename/legacy parity passed.');
