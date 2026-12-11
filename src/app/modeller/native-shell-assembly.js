import {inspectInteriorTraces,hostJointTraces,validateJointTraceKinds} from './native-shell-interior-trace.js';
import {meshTriangleQuality} from './mesh-triangle-quality.js';
import {transferWallPressure} from './native-shell-physical-reference.js';
import {reviewNativeShellHandoff} from './native-shell-handoff.js';
import {nativeShellAnalysisRecords} from './native-shell-analysis-records.js';
import {shellPressureRegionFacets} from './mesh-spatial-correspondence.js';
import {bodyNodeId,nativeLoopPairs} from './native-shell-joints.js';
import {nativeJointStationAuthority} from './native-shell-initial-joint.js';
import {explicitPressureZones,endThrust} from './native-shell-pressure.js';
import {pressureSourceEvidence} from './native-shell-intent-transfer.js';
import {pressureRegionCoverage} from './pressure-region-coverage.js';
import {createCanonicalLocalShellModel} from '../../core/local-shell/canonical-model.js';
import {MODEL_SCHEMA,FORMULATION,CANONICAL_UNITS,RESULT_REQUEST,BASE_LIMITATIONS} from '../../core/local-shell/constants.js';
import {qualificationProfile} from '../lafea/nozzle-shell.js';
const scope=(body,id)=>JSON.stringify([body,id]);
export function inspectShellAssembly(workspace,current,tolerances){
 if(workspace.schema!=='native-shell-assembly-workspace/1'||!Array.isArray(workspace.bodies)||!workspace.bodies.length)throw Error('Select native shell assembly workspace');
 const ids=new Set(),bodies=[];
 for(const entry of workspace.bodies){
  const b=entry.bundle;
  if(ids.has(b.bodyId))throw Error('Duplicate shell body '+b.bodyId);
  ids.add(b.bodyId);
  const review=reviewNativeShellHandoff(b,current,tolerances),r=review.results[0];
  const pts=new Map(b.nodes.map(([id,...position])=>[id,position]));
  const dirs=new Map(b.nodeProperties.map(p=>[p.nodeId,p.director]));
  const loops=(r.audit?.termination?.loops??[]).map(l=>({...l,points:l.nodeIds.map(id=>pts.get(id)),nodes:l.nodeIds.map(id=>({id,position:pts.get(id),director:dirs.get(id)}))}));
  const regions=r.bound?shellPressureRegionFacets(b,current.bodies.find(x=>x.id===b.bodyId),current.regions??[],tolerances.spatialToleranceMm):[];
  const quality=r.state==='audited'?Float32Array.from(meshTriangleQuality({nodes:b.nodes,boundaryTriangles:b.triangles}),x=>x??NaN):null;
  const interiorTraces=r.bound?inspectInteriorTraces(b):[];
  bodies.push({bodyId:b.bodyId,review,loops,interiorTraces,regions,quality});
 }
 return bodies;
}
function caseOverrides(workspace){
 const cases=workspace.cases;
 if(!Array.isArray(cases)||!cases.length||new Set(cases.map(c=>c.id)).size!==cases.length||cases.some(c=>typeof c.id!=='string'||!c.id.trim()))throw Error('Declare unique load case names');
 return cases;
}
export function buildNativeShellAssembly(workspace,current,tolerances,observed=inspectShellAssembly(workspace,current,tolerances)){
 const observedById=new Map(observed.map(b=>[b.bodyId,b])),jointNodes=new Set(),jointLoops=new Set(),pairs=[],jointEvidence=[],pairLimits=new Map();
 const cases=caseOverrides(workspace),byBody=new Map(workspace.bodies.map(e=>[e.bundle.bodyId,e]));
 for(const [jointIndex,j] of (workspace.joints??[]).entries()){
  const a=observedById.get(j.aBody),b=observedById.get(j.bBody);
  const al=hostJointTraces(a).find(l=>l.id===j.aLoop),bl=b?.loops.find(l=>l.id===j.bLoop);
  if(!al||!bl||!a.review.results[0].bound||!b.review.results[0].bound)throw Error('Joint requires current audited host trace and attachment boundary');
  const hostTraceKind=validateJointTraceKinds(j,al,bl);
  const boundarySides=hostTraceKind==='interior'?[[j.bBody,j.bLoop]]:[[j.aBody,j.aLoop],[j.bBody,j.bLoop]];
  for(const [body,loop] of boundarySides){
   const key=scope(body,loop),assignment=byBody.get(body).intent.boundaries.find(x=>x.loopId===loop);
   if(jointLoops.has(key)||assignment?.role!=='weld'||assignment?.condition!=='free')throw Error('Explicit weld role/free condition and unique joint loop required: '+key);
   jointLoops.add(key);
  }
  const authority=nativeJointStationAuthority(byBody.get(j.aBody).bundle,byBody.get(j.bBody).bundle,al,bl);
  const matched=nativeLoopPairs({bodyId:j.aBody,nodes:al.nodes},{bodyId:j.bBody,nodes:bl.nodes},j,authority?.stationPairs??null);
  for(const p of matched){if(jointNodes.has(p.hostNode)||jointNodes.has(p.attachmentNode))throw Error('Repeated joint node');jointNodes.add(p.hostNode);jointNodes.add(p.attachmentNode);pairs.push({...p,jointId:'joint-'+jointIndex,resultReference:j.resultReference??null});pairLimits.set(p.hostNode,j.maxOffsetMm);}
  jointEvidence.push({...j,jointId:'joint-'+jointIndex,pairs:matched.length,hostNodes:matched.map(p=>p.hostNode),maxActualOffsetMm:Math.max(...matched.map(p=>Math.hypot(...p.offset))),hostTraceKind,pairingAuthority:authority?{method:'source-bound common native cycle',stationMethod:authority.pairingMethod??'legacy unique geometric phase',nativeJointId:authority.nativeJointId,selection:authority.selection,maxNativeStationGapMm:authority.maxActualOffsetMm}:{method:'explicit selected loop mutual-nearest correspondence'},method:hostTraceKind==='interior'?'intact two-sided host trace; ideal rigid offset':'explicit matching boundary loops; ideal rigid offset'});
 }
 const nodes=[],elements=[],materials=[],constraints=[],evidence=[],loads=cases.map(c=>({loadCaseId:c.id,nodalLoads:[],pressureLoads:[],sourceReference:'assembly-case:'+c.id}));
 const scopeRecords=(body,records,caseIndex)=>{
  const load=records.loadCases[0];
  loads[caseIndex].nodalLoads.push(...load.nodalLoads.map(n=>({...n,nodeId:bodyNodeId(body,n.nodeId),loadId:scope(body,n.loadId)})));
  loads[caseIndex].pressureLoads.push(...load.pressureLoads.map(p=>({...p,elementId:scope(body,p.elementId),pressureLoadId:scope(body,p.pressureLoadId)})));
 };
 for(const e of workspace.bodies){
  const body=e.bundle.bodyId,obs=observedById.get(body);
  if(!obs?.review.results[0].bound)throw Error('Current audited source required: '+body);
  const base=e.intent;
  for(const a of base.boundaries)if(a.role==='weld'&&!jointLoops.has(scope(body,a.loopId)))throw Error('Weld boundary not coupled: '+body+'/'+a.loopId);
  for(const [i,c] of cases.entries()){
   const override=c.bodies?.find(x=>x.bodyId===body)??{};
   if(c.bodies?.some(x=>!byBody.has(x.bodyId))||new Set(c.bodies?.map(x=>x.bodyId)??[]).size!==(c.bodies?.length??0))throw Error('Foreign or duplicate case body');
   const overrides=new Map((override.wrenches??[]).map(w=>[w.loopId,w]));
   if(overrides.size!==(override.wrenches?.length??0)||[...overrides.keys()].some(id=>!base.boundaries.some(a=>a.loopId===id&&a.condition==='wrench')))throw Error('Case wrench must reference declared wrench boundary');
   const boundaries=base.boundaries.map(a=>a.role==='weld'?{...a,role:'other'}:{...a,...(overrides.has(a.loopId)?Object.fromEntries(['reference','force','moment'].map(k=>[k,overrides.get(a.loopId)[k]])):{} )});
   const zones=override.pressureZones;
   const records=nativeShellAnalysisRecords(e.bundle,obs.review,{...base,boundaries,...(zones!==undefined?{pressureSense:'none'}:{})});
   if(zones!==undefined){
    records.loadCases[0].pressureLoads=explicitPressureZones(records.elements,zones,new Map(obs.regions.map(r=>[r.id,r.facetIds])));
    const regionSide=new Map(obs.regions.map(r=>[r.id,r.role]));
    const transferred=transferWallPressure(e.bundle,records,records.loadCases[0].pressureLoads,p=>{
      const id=p.sourceReference.slice('native-region:'.length),side=p.wallSide??'reference';
      if(side==='reference')return null;
      if(id!=='whole-body'&&regionSide.get(id)!==side)throw Error('Pressure wall side conflicts with selected native region');
      return side;
    });
    records.loadCases[0].pressureLoads=transferred.remaining;
    records.loadCases[0].nodalLoads.push(...transferred.nodalLoads);
    records.evidence.wallPressureEvidence=transferred.evidence;
    const coverage=pressureRegionCoverage(zones,current.regions,transferred.evidence,tolerances.areaRelativeTolerance,body);
    records.evidence.pressureRegionCoverage=coverage.rows;records.evidence.warnings.push(...coverage.warnings);
   }
   const thrusts=[];
   for(const [k,t] of (override.endThrusts??[]).entries()){
    const loop=obs.loops.find(l=>l.id===t.loopId),assignment=base.boundaries.find(a=>a.loopId===t.loopId);
    if(!loop||!assignment||!['free','wrench'].includes(assignment.condition)||!['free-end','remote-cut'].includes(assignment.role))throw Error('Thrust requires declared free/wrench end boundary');
    if(thrusts.some(x=>x.loopId===t.loopId))throw Error('Duplicate end thrust on same loop');
    const analysisNodes=new Map(records.nodes.map(n=>[n.nodeId,n.position]));
    const w=endThrust(loop.nodes.map(n=>({...n,position:analysisNodes.get(String(n.id))})),t);thrusts.push({loopId:t.loopId,...w});
    for(const [j,n] of w.nodal.entries())records.loadCases[0].nodalLoads.push({loadId:'thrust:'+k+':'+j,nodeId:String(n.id),fx:n.force[0],fy:n.force[1],fz:n.force[2],m1:0,m2:0,sourceReference:'explicit-end-thrust:'+t.loopId});
   }
   if(i===0){
    nodes.push(...records.nodes.map(n=>({...n,nodeId:bodyNodeId(body,n.nodeId)})));
    elements.push(...records.elements.map(n=>({...n,elementId:scope(body,n.elementId),nodeIds:n.nodeIds.map(id=>bodyNodeId(body,id)),materialId:scope(body,n.materialId)})));
    materials.push(...records.materials.map(n=>({...n,materialId:scope(body,n.materialId)})));
    constraints.push(...records.constraints.map(n=>({...n,constraintId:scope(body,n.constraintId),nodeId:bodyNodeId(body,n.nodeId)})));
   }
   const sourcePressure=pressureSourceEvidence(override,current.revision,current.sourceBinding);records.evidence.warnings.push(...sourcePressure.warnings);
   scopeRecords(body,records,i);evidence.push({bodyId:body,caseId:c.id,...records.evidence,linkedPressureSources:sourcePressure.sources,thrusts,pressureFacetCount:records.loadCases[0].pressureLoads.length+(records.evidence.wallPressureEvidence?.length??0)});
  }
 }
 const model=createCanonicalLocalShellModel({schema:MODEL_SCHEMA,modelIdentity:'native-shell-assembly',modelVersion:'1',sourceAncestry:['native-shell-assembly-workspace/1','revision:'+current.revision],units:{...CANONICAL_UNITS},formulation:FORMULATION,nodes,elements,materials,constraints,loadCases:loads,resultRequests:{...RESULT_REQUEST,stressSurfaces:[...RESULT_REQUEST.stressSurfaces]},qualificationProfile:qualificationProfile(),limitations:[...BASE_LIMITATIONS]});
 const byNode=new Map(nodes.map(n=>[n.nodeId,n.position]));
 for(const p of pairs){
  const a=byNode.get(p.hostNode),b=byNode.get(p.attachmentNode);
  p.offset=b.map((x,i)=>x-a[i]);
  if(Math.hypot(...p.offset)>pairLimits.get(p.hostNode))throw Error('Wall-centre joint offset exceeds declared limit');
 }
 const pairByHost=new Map(pairs.map(p=>[p.hostNode,p]));
 for(const j of jointEvidence){j.maxAnalysisOffsetMm=Math.max(...j.hostNodes.map(id=>Math.hypot(...pairByHost.get(id).offset)));delete j.hostNodes;}
 const constrained=new Map();for(const c of constraints){const ds=constrained.get(c.nodeId)??new Set();ds.add(c.dof);constrained.set(c.nodeId,ds);}
 const fixedIds=[...constrained].filter(([,ds])=>ds.size===5).map(([id])=>id);
 if([...constrained.keys()].some(id=>jointNodes.has(id)))throw Error('Joint node also restrained');
 const tolerance=pairs.length?Math.min(...workspace.joints.map(j=>j.directorSinTolerance)):null;
 return {model,pairs,fixedIds,tolerance,jointEvidence,evidence,limitations:['Explicit ideal rigid-offset matching shell traces; interior host trace preserves host facets, not weld bead stress, contact or nonmatching interpolation.','Native pressure zone membership is finite tessellation corroboration, not exact trimmed CAD proof.','Closed-end thrust only when explicitly requested; symmetric facet thickness idealization.']};
}
