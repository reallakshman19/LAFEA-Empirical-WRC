import {interfaceLineResultants} from './native-shell-line-results.js';
import {recoverInterfaceTraceSamples} from './native-shell-trace-samples.js';
import {recoverInterfaceResultants,recoverInterfaceStress} from './native-shell-interface-results.js';
import {createCanonicalLocalShellModel} from '../../core/local-shell/canonical-model.js';
import {MODEL_SCHEMA,FORMULATION,CANONICAL_UNITS,RESULT_REQUEST,BASE_LIMITATIONS,DOFS} from '../../core/local-shell/constants.js';
import {buildShellElementEvidence} from '../../core/local-shell/element.js';
import {assembleLoadCase,generalizedTotals} from '../../core/local-shell/loads.js';
import {recoverElement} from '../../core/local-shell/recovery.js';
import {buildOffsetTransform,expandOffset,reduceOffset,reduceElement} from '../../core/local-shell/offset-coupling.js';
import {assembleSparseSymmetric,sparseMultiply,factorEnvelopeCholesky,solveEnvelopeCholesky} from '../../core/lafea-linear-solve/index.js';
import {qualificationProfile} from '../lafea/nozzle-shell.js';

const max=a=>a.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const plus=(a,b)=>a.map((v,i)=>v+b[i]);
const minus=(a,b)=>a.map((v,i)=>v-b[i]);
/** External mechanical loads only. Pressure and remote membrane/thrust BCs are separate work. */
export function solvePhysicalShellMechanical(mesh){
  if(mesh.schema!=='physical-shell-preparation/1'||mesh.boundary!=='fixed')throw Error('Mechanical patch solve requires explicitly fixed local cut boundary; free patch has rigid modes');
  const source={schema:MODEL_SCHEMA,modelIdentity:'PHYSICAL_LOCAL_SHELL',modelVersion:'1',sourceAncestry:['physical-shell-preparation/1'],units:{...CANONICAL_UNITS},formulation:FORMULATION,
    nodes:mesh.nodes,elements:mesh.elements,materials:mesh.materials.map(m=>({...m,sourceReference:m.materialId})),
    constraints:mesh.cutNodes.flatMap(nodeId=>DOFS.map(dof=>({constraintId:nodeId+'-'+dof,nodeId,dof,value:0,sourceReference:'fixed local cut'}))),
    loadCases:[{loadCaseId:'mechanical',sourceReference:'local-load',pressureLoads:[],nodalLoads:mesh.freeEndForces.map((f,i)=>({loadId:'F'+i,nodeId:f.nodeId,fx:f.force[0],fy:f.force[1],fz:f.force[2],m1:0,m2:0,sourceReference:'free-end wrench'}))}],
    resultRequests:{...RESULT_REQUEST,stressSurfaces:[...RESULT_REQUEST.stressSurfaces]},qualificationProfile:qualificationProfile(),limitations:[...BASE_LIMITATIONS]};
  return solveOffsetShellCases(createCanonicalLocalShellModel(source),mesh.interfacePairs,mesh.cutNodes,1e-8)[0];
}
/** Existing sparse offset formulation; one factorization for all explicit load cases. */
export function solveOffsetShellCases(model,interfacePairs,fixedIds,tolerance){
  const elements=buildShellElementEvidence(model);
  const dofOrdering=model.nodes.flatMap(n=>DOFS.map(d=>n.nodeId+':'+d)),dofIndex=new Map(dofOrdering.map((d,i)=>[d,i]));
  const assembly={dofOrdering,dofIndex};
  const transform=buildOffsetTransform(model.nodes,interfacePairs,fixedIds,tolerance,model.constraints);
  const contributions=elements.map(e=>reduceElement(transform,e.globalDofOrdering.map(d=>dofIndex.get(d)),e.globalStiffness)).filter(c=>c.indices.length);
  const K=assembleSparseSymmetric(transform.size,contributions);
  const diagonal=K.rows.map((r,i)=>r.get(i)??0);
  if(diagonal.some(v=>!(v>0)))throw Error('Reduced stiffness has nonpositive diagonal');
  // Symmetric diagonal equilibration preserves physical stiffness and avoids mixed force/moment units dominating pivots.
  const scale=diagonal.map(v=>1/Math.sqrt(v));
  const scaled=K.rows.map((r,i)=>new Map([...r].map(([j,v])=>[j,v*scale[i]*scale[j]])));
  const factor=factorEnvelopeCholesky(K.size,scaled,{pivotTolerance:1e-13});
  return model.loadCases.map(loadCase=>{
  const load=assembleLoadCase(model,loadCase,assembly,elements),f=reduceOffset(transform,load.forceVector);
  const q=solveEnvelopeCholesky(factor,f.map((v,i)=>v*scale[i])).map((v,i)=>v*scale[i]);
  const displacement=expandOffset(transform,q);
  const residual=minus(sparseMultiply(K,q),f);
  const full=Array(dofOrdering.length).fill(0);
  for(const e of elements){
    const ids=e.globalDofOrdering.map(d=>dofIndex.get(d));
    for(let a=0;a<ids.length;a++)for(let b=0;b<ids.length;b++)full[ids[a]]+=e.globalStiffness[a][b]*displacement[ids[b]];
  }
  const reaction=minus(full,load.forceVector),fixed=new Set(fixedIds);
  const prescribed=new Map();for(const c of model.constraints){const set=prescribed.get(c.nodeId)??new Set();set.add(c.dof);prescribed.set(c.nodeId,set);}
  const support=reaction.map((v,i)=>{const nodeId=model.nodes[Math.floor(i/5)].nodeId;return fixed.has(nodeId)||prescribed.get(nodeId)?.has(DOFS[i%5])?v:0;});
  const totals=generalizedTotals(model.nodes,support);
  const interfaceResultants=recoverInterfaceResultants(model.nodes,interfacePairs,reaction);
  for(const group of interfaceResultants)group.lineResultants=interfaceLineResultants(model.nodes,group);
  const forceResidual=plus(load.appliedForce,totals.force),momentResidual=plus(load.appliedMomentAboutOrigin,totals.moment);
  const recovered=elements.map(e=>recoverElement(e,assembly,displacement,load));
  const strainEnergy=recovered.reduce((s,e)=>s+e.totalStrainEnergy,0),externalWork=.5*dot(q,f);
  let maximum=null;const facetPeaks=new Map(),byMaterial=new Map(),materialByElement=new Map(model.elements.map(e=>[e.elementId,e.materialId]));
  for(const e of recovered)for(const p of e.integrationPoints)for(const s of p.surfaces){const peak={elementId:e.elementId,point:p.integrationPointId,surface:s.surface,vonMises:s.vonMises},id=materialByElement.get(e.elementId);if(!maximum||s.vonMises>maximum.vonMises)maximum=peak;if(!byMaterial.has(id)||s.vonMises>byMaterial.get(id).vonMises)byMaterial.set(id,peak);if(!facetPeaks.has(e.elementId)||s.vonMises>facetPeaks.get(e.elementId))facetPeaks.set(e.elementId,s.vonMises);}
  return {loadCaseId:loadCase.loadCaseId,schema:'physical-shell-mechanical-result/1',structuralConnectivity:interfacePairs.length?'ideal-rigid-offset':'independent-shell',fullDofs:dofOrdering.length,reducedDofs:transform.size,maximum,interfaceResultants,interfaceStress:recoverInterfaceStress(model,recovered,interfacePairs),interfaceTraceSamples:recoverInterfaceTraceSamples(model,recovered,interfacePairs,elements),facetPeaks:[...facetPeaks],materialPeaks:[...byMaterial].map(([materialId,peak])=>({materialId,...peak})),strainEnergy,externalWork,energyResidual:strainEnergy-externalWork,reducedResidual:max(residual),forceResidual,momentResidual,
    appliedForce:load.appliedForce,appliedMomentAboutOrigin:load.appliedMomentAboutOrigin,solver:factor.evidence,
    limitations:['Ideal rigid offset joint, not resolved weld bead stress','Explicit pressure and end thrust only; no inferred loads','Explicit declared supports; domain and mesh sensitivity not established','Thin shell only; no code acceptance'],pressureApplied:loadCase.pressureLoads.some(p=>p.pressure>0)||loadCase.nodalLoads.some(p=>p.sourceReference==='physical-wall-pressure'&&Math.hypot(p.fx,p.fy,p.fz,p.m1,p.m2)>0)};
  });
}
