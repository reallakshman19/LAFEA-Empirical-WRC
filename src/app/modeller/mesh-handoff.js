import {auditMaterialIntersection} from './material-intersection.js';
import {compareMeshToCad} from './mesh-spatial-correspondence.js';
import {auditSolidMesh} from './solid-mesh-audit.js';
import {auditSharedInterface} from './shared-interface-audit.js';
/** Exact document binding and separate body-local node identity; no structural coupling inference. */
export function reviewMeshHandoff(bundle,current,tolerances){
  if(bundle?.schema!=='local-stress-mesh-handoff/1'||!Array.isArray(bundle.bodyIds)||!bundle.bodyIds.length||!Array.isArray(bundle.meshes)||bundle.units?.length!=='mm')throw Error('Invalid millimetre solid mesh handoff');
  const ids=new Set(bundle.bodyIds),meshIds=new Set(bundle.meshes.map(m=>m.bodyId));
  if(ids.size!==bundle.bodyIds.length||meshIds.size!==bundle.meshes.length||[...meshIds].some(id=>!ids.has(id)))throw Error('Ambiguous or foreign mesh body');
  const warnings=[],results=[],expected=new Map(current.bodies.map(b=>[b.id,b])),regions=new Map(current.regions.map(r=>[r.id,r]));
  const currentSource=typeof bundle.sourceBinding==='string'&&bundle.sourceBinding===current.sourceBinding&&bundle.sourceRevision===current.revision;
  if(!currentSource)warnings.push('Mesh source differs from current document; inspection only.');
  const sameMeasure=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&a>0&&b>0&&Math.abs(a-b)<=tolerances.referenceRelativeTolerance*b;
  if(!Number.isFinite(tolerances.referenceRelativeTolerance)||tolerances.referenceRelativeTolerance<=0)throw Error('Explicit positive reference tolerance required');
  for(const id of ids){
    const mesh=bundle.meshes.find(m=>m.bodyId===id),body=expected.get(id);
    if(!mesh){warnings.push(id+': mesh unavailable');continue;}
    let bound=currentSource&&!!body&&sameMeasure(mesh.referenceVolumeMm3,body.volumeMm3);
    if(!bound)warnings.push(id+': native body reference differs or is unavailable');
    const expectedRegions=current.regions.filter(r=>r.target===id);
    if(!Array.isArray(mesh.regions))throw Error('Missing mesh region records');
    for(const r of mesh.regions){
      const ref=regions.get(r.id);
      if(!ref||ref.target!==id||r.target!==id||ref.root!==r.root||ref.role!==r.role||ref.state!=='mapped'||r.state!=='mapped'||!sameMeasure(r.referenceAreaMm2,ref.nativeAreaMm2)){bound=false;warnings.push(id+': unresolved or mismatched region '+r.id);}
    }
    if(expectedRegions.some(r=>!mesh.regions.some(m=>m.id===r.id))){bound=false;warnings.push(id+': missing expected physical region');}
    for(const r of mesh.regions)if(r.warning)warnings.push(id+': '+r.id+': '+r.warning);
    try{
      const audit=auditSolidMesh(mesh,tolerances),sourceBound=bound;
      const correspondence=compareMeshToCad(mesh,body,expectedRegions,audit,tolerances.spatialToleranceMm);
      if(correspondence.state==='mismatch'){bound=false;warnings.push(id+': physical CAD/mesh correspondence differs');}
      if(correspondence.state==='unavailable')warnings.push(id+': physical correspondence not established — '+(correspondence.reason??'incomplete spatial evidence'));
      results.push({id,state:'audited',bound,sourceBound,audit,correspondence});
    }
    catch(error){warnings.push(id+': '+error.message);results.push({id,state:'invalid',bound:false,reason:error.message});}
  }
  let materialIntersection={state:'unavailable',reason:'No complete internally audited mesh set'};
  if(results.length===ids.size&&results.every(r=>r.state==='audited')){
    try{materialIntersection=auditMaterialIntersection(bundle.meshes,tolerances.overlapToleranceMm);}
    catch(error){materialIntersection={state:'unavailable',reason:String(error.message??error)};}
  }
  if(materialIntersection.state==='overlap-detected'){
    const {a,b}=materialIntersection.witness;
    for(const r of results)if(r.id===a.bodyId||r.id===b.bodyId)r.bound=false;
    warnings.push('Positive material intersection: '+a.bodyId+' tetra '+a.elementIndex+' / '+b.bodyId+' tetra '+b.elementIndex);
  }else if(materialIntersection.state==='unavailable')warnings.push('Material intersection not established: '+materialIntersection.reason);
  let interfaceEvidence=null;
  if(bundle.nodeIdentity==='assembly-global'){
    try{if(!currentSource||results.length!==ids.size||results.some(r=>r.state!=='audited'||!r.bound))throw Error('Current body/region audit incomplete');
      interfaceEvidence=auditSharedInterface(bundle,{areaRelativeTolerance:tolerances.areaRelativeTolerance,coordinateToleranceMm:tolerances.coordinateToleranceMm});
    }catch(error){warnings.push('Interface: '+error.message);}
  }
  if(ids.size>1&&!interfaceEvidence)warnings.push('Common interface nodes and weld/contact coupling are not established.');
  if(interfaceEvidence)warnings.push('Shared mesh topology verified internally; structural coupling and weld/contact formulation not established.');
  return {sourceRevision:bundle.sourceRevision,currentRevision:current.revision,currentSource,bodyIds:[...ids],results,warnings,materialIntersection,solverReady:false,interfaceStatus:interfaceEvidence?'conformal-geometry':'not-verified',interfaceEvidence};
}
