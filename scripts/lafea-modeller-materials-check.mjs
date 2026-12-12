import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createDocument,createEvaluator} from '../src/app/modeller/document.js';
import {operations} from '../src/app/modeller/analytic-operations.js';
import {sampleFeatures} from '../src/app/modeller/samples.js';
import {engineeringSnapshot} from '../src/app/modeller/engineering-ownership.js';
import {materialDefinition,materialCopy,materialCopyEvidence,resolvedMaterialSettings} from '../src/app/modeller/material-reference.js';

const grade={grade:'Test A',source:'Test fixture / 20 C',elasticModulus:200000,poissonRatio:.3};
for(const [patch,expected] of [
 [{grade:''},/material name/],[{source:' '},/property source/],[{elasticModulus:0},/more than 0/],
 [{poissonRatio:.5},/less than 0.5/],[{poissonRatio:-1},/greater than -1/],[{density:0},/positive density/],
])assert.throws(()=>materialDefinition({...grade,...patch},[]),expected);
const m=materialDefinition(grade,[]);
assert.equal(m.densityKgM3,null);
assert.equal(materialDefinition({...grade,density:7850},[]).densityKgM3,7850);
const snapshot=(features,revision=0)=>{
 const doc=createDocument(features,revision);
 return engineeringSnapshot(doc,createEvaluator(operations).evaluate(doc).values);
};
const nozzle=sampleFeatures('nozzle-on-pipe'),base=snapshot(nozzle);
assert.equal('materials' in base,false);assert.equal('materialCopies' in base,false);
const hex=createHash('sha256').update(JSON.stringify(base)).digest('hex');
if(process.env.MP12_BASELINE_SHA)assert.equal(hex,process.env.MP12_BASELINE_SHA);
console.log('Material-free nozzle engineering snapshot SHA-256: '+hex);
const material={id:'mat-a',op:'material-definition',inputs:[],params:grade};
const linked={id:'body-material',op:'material-assignment',inputs:['pipe','mat-a'],params:{thickness:20}};
const unlinked={id:'label-only',op:'engineering-assignment',inputs:['pipe'],params:{thickness:20,material:grade.grade}};
const applied=snapshot([...nozzle,material,linked,unlinked],1);
assert.equal(applied.assignments[0].properties.elasticModulus,200000);
assert.equal(applied.assignments[0].properties.source,grade.source);
assert.equal('properties' in applied.assignments[1],false);
assert.match(applied.warnings.join('\n'),/label-only: material label has no linked properties/);
const copy=materialCopy('mat-a',m,1);
const f={op:'physical-shell',params:{hostE:200000,hostNu:.3,tubeE:195000,tubeNu:.30,materialCopies:{host:copy}}};
const props=new Map([['mat-a',m]]);
assert.equal(materialCopyEvidence(f,props)[0].state,'copied');
f.params.hostE=199000;
assert.equal(materialCopyEvidence(f,props)[0].state,'overridden');
props.delete('mat-a');
assert.equal(materialCopyEvidence(f,props)[0].state,'source-changed-and-overridden');
const assign=[{part:'host',properties:m}];
assert.equal(resolvedMaterialSettings(f.params,assign).settings.hostE,200000);
assert.equal(resolvedMaterialSettings(f.params,assign,materialCopyEvidence(f,props)).settings.hostE,199000);
assert.equal(resolvedMaterialSettings(f.params,assign,materialCopyEvidence(f,props)).settings.tubeE,195000);
console.log('Material validation, explicit reference identity and scope, stale copies and overrides passed.');
