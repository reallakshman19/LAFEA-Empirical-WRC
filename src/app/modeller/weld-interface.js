import {classifySupport,hostFamily} from './engineering-regions.js';

/** An explicit weld intent, not a solid weld bead or a structural coupling. */
export function weldOperation(p,inputs){
  if(inputs.length!==2||inputs[0]?.op!=='trim-exterior')throw Error('Select an exterior-trimmed attachment and physical host');
  if(!hostFamily(inputs[1])&&inputs[1]?.op!=='subtract')throw Error('Select native shell or opened shell');
  if(!['external','penetrating'].includes(p.intent))throw Error('Select attachment intent');
  if(!['fillet','groove'].includes(p.weldType))throw Error('Select weld type');
  if(!Number.isFinite(p.size)||p.size<=0||!Number.isFinite(p.tolerance)||p.tolerance<=0)throw Error('Positive weld size and geometry tolerance required');
  return {kind:'weld-interface',role:'weld',intent:p.intent,weldType:p.weldType,size:p.size,tolerance:p.tolerance};
}
/** Resolve exact trimmed face support. Never treat a proposed seam as FE connectivity. */
export function assessWeld(request,attachment,host,faces){
  const unresolved=reason=>({state:'unresolved',reason});
  if(!attachment||!host||attachment.value.op!=='trim-exterior'||attachment.inputIds?.[1]!==host.lineage?.root)return unresolved('Trim host and physical host do not share native root');
  if(host.lineage?.transform)return unresolved('Transformed host interface not supported by native exterior trim');
  const native=host.lineage?.host;
  if(!hostFamily(native))return unresolved('Native host unavailable');
  if(request.intent==='external'&&!hostFamily(host.value))return unresolved('External weld requires uncut native pressure wall');
  if(request.intent==='penetrating'&&host.value.op!=='subtract')return unresolved('Penetrating weld requires explicit opened host');
  const matches=[];
  for(const face of faces){
    const roles=classifySupport(native,face.type,face.points,request.tolerance);
    if(roles.includes('outer')){
      if(roles.length!==1)return unresolved('Ambiguous host surface support');
      matches.push(face);
    }
  }
  // A split footprint needs boundary union/lineage, not a sum of perimeter fragments.
  if(matches.length!==1)return unresolved('Expected one continuous trimmed host-contact face');
  const {area,outerLength}=matches[0];
  if(!Number.isFinite(area)||area<=0||!Number.isFinite(outerLength)||outerLength<=0)return unresolved('Invalid contact area or outer boundary length');
  const state=request.intent==='external'?'footprint':'candidate';
  return {state,area,traceLength:outerLength,faceCount:1,structuralConnectivity:'not-verified',reason:state==='candidate'?'Opened-host overlap requires independent verification':'Geometric footprint only; structural coupling not verified'};
}
