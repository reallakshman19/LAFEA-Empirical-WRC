import {classifySupport,hostFamily,regionHostFamily} from './engineering-regions.js';
import {circularFootprint} from './weld-boundary.js';
import {boundaryContact} from './contact-boundary.js';

/** An explicit weld intent, not a solid weld bead or a structural coupling. */
export function weldOperation(p,inputs){
  if(inputs.length!==2||inputs[0]?.op!=='trim-exterior')throw Error('Select an exterior-trimmed attachment and physical host');
  if(!regionHostFamily(inputs[1])&&inputs[1]?.op!=='subtract')throw Error('Select native shell or opened shell');
  if(!['external','penetrating'].includes(p.intent))throw Error('Select attachment intent');
  if(!['fillet','groove'].includes(p.weldType))throw Error('Select weld type');
  if(!Number.isFinite(p.size)||p.size<=0||!Number.isFinite(p.tolerance)||p.tolerance<=0)throw Error('Positive weld size and geometry tolerance required');
  return {kind:'weld-interface',role:'weld',intent:p.intent,weldType:p.weldType,size:p.size,tolerance:p.tolerance};
}
/** Resolve exact trimmed face support. Never treat a proposed seam as FE connectivity. */
export function assessWeld(request,attachment,host,faces,section){
  const unresolved=reason=>({state:'unresolved',reason});
  if(!attachment||!host||attachment.value.op!=='trim-exterior'||attachment.inputIds?.[1]!==host.lineage?.root)return unresolved('Trim host and physical host do not share native root');
  if(host.lineage?.transform)return unresolved('Transformed host interface not supported by native exterior trim');
  const native=host.lineage?.host;
  if(!regionHostFamily(native))return unresolved('Native host unavailable');
  if(request.intent==='external'&&!regionHostFamily(host.value))return unresolved('External weld requires uncut native pressure wall');
  if(request.intent==='penetrating'&&host.value.op!=='subtract')return unresolved('Penetrating weld requires explicit opened host');
  const matches=[];
  for(const face of faces){
    // A revolved analytic circle may be reported as a generic revolution surface.
    // Keep the native torus residual test; do not accept by type label alone.
    const type=hostFamily(native)==='elbow'&&face.type==='REVOLUTION_SURFACE'?'TORUS':face.type;
    const roles=classifySupport(native,type,face.points,request.tolerance);
    if(roles.includes('outer')){
      if(roles.length!==1)return unresolved('Ambiguous host surface support');
      matches.push(face);
    }
  }
  const footprint=section?circularFootprint(matches,section,request.tolerance):boundaryContact(matches,request.tolerance);
  if(!footprint.ok)return {...unresolved(footprint.reason),faceEvidence:faces.map(f=>({type:f.type,area:f.area,edges:f.edges?.length,matched:matches.includes(f)}))};
  const {area,traceLength,innerLength,faceCount,edgeCount}=footprint;
  if(!section)return {state:'candidate',area,traceLength,innerLength,faceCount,edgeCount,loops:footprint.loops,traceKind:footprint.traceKind,structuralConnectivity:'not-verified',reason:'Closed topological contact boundary candidate; independent expected footprint and structural coupling not verified'};
  const state=request.intent==='external'?'footprint':'candidate';
  return {state,area,traceLength,innerLength,faceCount,edgeCount,structuralConnectivity:'not-verified',reason:state==='candidate'?'Opened-host overlap requires independent verification':'Geometric footprint only; structural coupling not verified'};
}
