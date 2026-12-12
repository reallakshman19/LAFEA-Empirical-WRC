import assert from 'node:assert/strict';
import {benchmarkModel} from '../e2e/fixtures/attachment-edit-model.js';
import {makeGeometryTemplate,openGeometryTemplate} from '../src/app/modeller/geometry-template.js';
const source=benchmarkModel(false);
const {model,omitted}=makeGeometryTemplate(source);
assert.deepEqual(model,benchmarkModel(true));
assert.deepEqual(omitted,['local-load','wrc-screen']);
assert.deepEqual(openGeometryTemplate(JSON.stringify(model)),model);
assert.throws(()=>openGeometryTemplate(JSON.stringify(source)),/contains local-load/);
function mutated(edit){
 const modified=structuredClone(model);edit(modified);return modified;
}
assert.throws(()=>openGeometryTemplate(JSON.stringify(mutated(doc=>{doc.features[0].params.outerRadius=-1;}))),/Invalid geometry feature/);
const unknown=mutated(doc=>{doc.features.push({id:'custom',op:'unknown',params:{},inputs:[]});});
assert.throws(()=>makeGeometryTemplate(unknown),/Unknown feature/);
const dependent=structuredClone(source);dependent.features[0].inputs.push('a1-nozzle-wrc');
assert.throws(()=>makeGeometryTemplate(dependent),/depends on an omitted input/);
assert.throws(()=>makeGeometryTemplate({...source,features:[]}),/Build geometry/);
console.log('Template graph fidelity, no analysis setup, explicit dependency/unknown/invalid cases verified.');
