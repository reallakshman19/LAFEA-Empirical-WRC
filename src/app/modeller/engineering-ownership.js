import {exchangeReport} from './external-exchange.js';
import {solverIntents} from './solver-intent.js';
import {localLoadPlan} from './local-loads.js';
import {interfaceEvidence} from './interface-evidence.js';
import {geometryTransfers} from './geometry-transfer.js';
import {regionPlan} from './engineering-regions.js';
import {regionFaceOwnership} from './region-face-ownership.js';
import {wrcScreenPlan} from './wrc-screen.js';
import {materialCopyEvidence} from './material-reference.js';
import {physicalShellPlans} from './physical-shell-source.js';
/** Explicit engineering intent, not a solver override. */
export function engineeringAssignment(p,inputs){
  if(inputs.length!==1||!['annular-sweep','sphere-shell','extended-shell','solid-recipe','engineering-region'].includes(inputs[0]?.kind))throw Error('Select an engineering body or region');
  const material=typeof p.material==='string'?p.material.trim():'';
  if(!material||!Number.isFinite(p.thickness)||p.thickness<=0)throw Error('Explicit material identifier and positive thickness required');
  return {kind:'engineering-assignment',material,thickness:p.thickness,targetKind:inputs[0].kind};
}

export function engineeringSnapshot(document,values,nativeRegions=[],currentBodies=new Map()){
  const assignments=[],geometry=[],warnings=[],loadReferences=[],regionReferences=[],interfaces=[],materials=[],materialCopies=[];
  const seen=new Map();
  for(const f of document.features){
    const v=values.get(f.id);
    if(!v){warnings.push(f.id+': unresolved feature');continue;}
    for(const copy of materialCopyEvidence(f,values))materialCopies.push({featureId:f.id,...copy});
    if(v.kind==='engineering-assignment'){
      const target=f.inputs[0];
      if(seen.has(target))warnings.push('Multiple assignments for '+target+'; no precedence assumed');
      seen.set(target,f.id);assignments.push({id:f.id,target,material:v.material,thicknessMm:v.thickness,...(v.properties?{materialId:f.inputs[1],properties:v.properties}:{})});
    }else if(v.kind==='material-definition')materials.push({id:f.id,...v});
    else if(['annular-sweep','sphere-shell','extended-shell','solid-recipe'].includes(v.kind))geometry.push({id:f.id,operation:f.op,inputs:f.inputs,definition:v});
    else if(['engineering-region','box-face-region','bore-inspection','pad-inspection'].includes(v.kind))regionReferences.push({id:f.id,inputs:f.inputs,definition:v});
    else if(v.kind==='weld-interface')interfaces.push({id:f.id,inputs:f.inputs,definition:v});
    else if(v.kind==='local-load')loadReferences.push({id:f.id,inputs:f.inputs,definition:v});
  }
  if(materials.length)for(const a of assignments)if(!a.materialId)warnings.push(a.id+': material label has no linked properties. Use Assign referenced material to carry properties.');
  for(const c of materialCopies)if(c.state!=='copied')warnings.push(c.featureId+' / '+c.scope+': copied material was edited or the source changed; explicit analysis values retained.');
  warnings.push(...assignmentConsistency(assignments,values));
  const connections=interfaceEvidence(document,values,nativeRegions),loadMappings=localLoadPlan(document,values);
  const regionOwnership=regionFaceOwnership(document,regionPlan(document,values),nativeRegions,currentBodies),intents=solverIntents(document,values,regionOwnership);
  for(const r of regionOwnership)if(r.code==='display-area-unverified')warnings.push(r.id+': '+r.reason+'; native STEP export is separate.');
  if(intents.length)warnings.push('Support and pressure are exported intent only; downstream application and stability are not verified.');
  return {schema:'local-stress-engineering/1',revision:document.revision,units:{length:'mm',force:'N',stress:'MPa',moment:'N mm'},source:document,...(document.features.some(f=>f.params?.dxFSource||f.params?.dxFExportWarnings)?{externalSource:exchangeReport(document)}:{}),geometry,assignments,...(materials.length?{materials}:{}),...(materialCopies.length?{materialCopies}:{}),regionReferences,regionOwnership,...(intents.length?{solverIntents:intents}:{}),interfaces,connectionEvidence:connections,loadReferences,loadMappings,geometryTransfers:geometryTransfers(document,values,loadMappings,connections,nativeRegions),wrcScreenInputs:wrcScreenPlan(document,values),physicalShellInputs:physicalShellPlans(document,values),warnings,limitations:['Source definitions, native region association and current optional native connection observations; no FE mesh, persistent native face hashes or calculated stresses.','Assignments are persisted intent; existing analysis inputs remain explicit and are not silently overridden.']};
}

export function assignmentConsistency(assignments,values){
  const warnings=[];
  for(const a of assignments){
    const v=values.get(a.target);
    const native=v?.kind==='annular-sweep'&&v.section?v.section.outer-v.section.inner:v?.kind==='sphere-shell'?v.outer-v.inner:v?.kind==='extended-shell'&&v.family!=='ellipsoid'?v.thickness:null;
    if(Number.isFinite(native)&&Math.abs(native-a.thicknessMm)>Number.EPSILON*Math.max(1,native,a.thicknessMm)*32)warnings.push(a.id+': assigned thickness differs from native wall ('+native+' mm); analysis uses native geometry until explicitly reconciled');
  }
  return warnings;
}
