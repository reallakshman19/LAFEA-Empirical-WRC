import {createDocument,createEvaluator,restoreDocument} from './document.js';
import {operations} from './analytic-operations.js';
import {solidOperationNames} from './solid-operations.js';

const geometry=new Set([...solidOperationNames,'annulus','line-path','arc-path',
 'profile-check','box-face-region','bore-inspection','pad-inspection','engineering-region','weld-interface']);
const analysis=new Set(['local-load','wrc-screen','legacy-fe','physical-shell','pressure-intent','support-intent',
 'engineering-assignment','material-definition','material-assignment']);
const validGeometry=features=>{
 if(!features.some(f=>solidOperationNames.includes(f.op)))throw Error('Build geometry before saving or opening a template.');
 const ids=new Set(features.map(f=>f.id));
 for(const f of features){
  if(!geometry.has(f.op))throw Error('Not a geometry template: '+f.id+' contains '+f.op+'.');
  if(f.inputs.some(id=>!ids.has(id)))throw Error('Geometry depends on an omitted input: '+f.id+'.');
 }
};

/** Reuse the native editable geometry graph, without copying a previous analysis basis. */
export function makeGeometryTemplate(source){
 const kept=[],omitted=[];
 for(const f of source.features){
  if(geometry.has(f.op))kept.push({id:f.id,op:f.op,inputs:f.inputs,params:f.params});
  else if(analysis.has(f.op))omitted.push(f.op);
  else throw Error('Unknown feature '+f.id+' ('+f.op+'). Use Save model to keep the complete source.');
 }
 validGeometry(kept);
 return {model:createDocument(kept,0),omitted};
}

export function openGeometryTemplate(text){
 const model=restoreDocument(text);
 validGeometry(model.features);
 // Normalize to a new model and apply the same feature shape as the exporter.
 const template=makeGeometryTemplate(model).model;
 const {diagnostics}=createEvaluator(operations).evaluate(template);
 if(diagnostics.size){const [id,message]=diagnostics.entries().next().value;throw Error('Invalid geometry feature '+id+': '+message);}
 return template;
}
