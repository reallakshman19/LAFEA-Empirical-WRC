/** A semantic region references current native faces, not persistent kernel hashes.
 * Native IDs exist only in worker observations. Exported display spans are generation-scoped
 * diagnostics, never finite elements or durable CAD topology references. */
export function resolvedFaceSet(matches){
  const ids=matches.map(f=>f.faceId);
  const result={state:'resolved',faceCount:matches.length,area:matches.reduce((sum,f)=>sum+f.area,0)};
  return ids.every(Number.isSafeInteger)&&new Set(ids).size===ids.length
    ?{...result,nativeFaceIds:ids,nativeDisplayFaceAreas:matches.map(f=>f.displayArea)}:result;
}
export function sameNativeSession(body,observation){
  return typeof body?.nativeSession==='string'&&body.nativeSession.length>0&&body.nativeSession===observation?.nativeSession;
}

export function currentSessionRegions(regions,bodies){
  return regions.map(([id,observation])=>{
    if(observation.state!=='resolved')return [id,observation];
    const body=bodies.get(observation.target);
    if(!sameNativeSession(body,observation))return [id,{state:'unresolved',reason:'Native region belongs to a different or unknown worker session'}];
    if(!Number.isSafeInteger(body.generation)||body.generation!==observation.nativeGeneration)
      return [id,{state:'unresolved',reason:'Native region belongs to an older or unknown geometry generation'}];
    return [id,observation];
  });
}

export function tagNativeRegion(request,entry,observation){
  if(observation.state!=='resolved')return observation;
  return {...observation,target:request.target,root:request.root,role:request.role,nativeSession:entry.nativeSession,nativeGeneration:entry.generation};
}
export function regionFaceOwnership(document,requests,nativeRegions,currentBodies){
  const observations=new Map(nativeRegions);
  return requests.filter(r=>['engineering-region','box-face-region'].includes(r.kind)).map(request=>{
    const observation=observations.get(request.id),body=currentBodies.get(request.target);
    const record={id:request.id,sourceRevision:document.revision,target:request.target,root:request.root,role:request.role};
    const fail=(state,reason)=>({...record,state,reason,displayFaces:[]});
    if(!observation)return fail('pending','Current native observation unavailable');
    if(observation.state!=='resolved')return fail(observation.state,observation.reason??'Native region unresolved');
    if(observation.target!==request.target||observation.root!==request.root||observation.role!==request.role)return fail('unresolved','Observation does not belong to requested native region');
    if(!sameNativeSession(body,observation))return fail('unresolved','Native region belongs to a different or unknown worker session');
    if(!body||!Number.isSafeInteger(body.generation)||body.generation!==observation.nativeGeneration)return fail('unresolved','Current native body generation unavailable or changed');
    const ids=observation.nativeFaceIds;
    if(!Array.isArray(ids)||!ids.length||ids.length!==observation.faceCount||new Set(ids).size!==ids.length)return fail('unresolved','Native face membership missing or ambiguous');
    const groups=body.mesh?.faceGroups,triangleIndexCount=body.mesh?.triangles?.length;
    if(typeof body.key!=='string'||!Array.isArray(groups)||!Number.isSafeInteger(triangleIndexCount)||triangleIndexCount<=0)return fail('unresolved','Current display face groups unavailable');
    const byId=new Map();let next=0;
    for(const [faceIndex,g] of groups.entries()){
      if(!Number.isSafeInteger(g.faceId)||byId.has(g.faceId)||g.start!==next||!Number.isSafeInteger(g.count)||g.count<=0||g.count%3!==0||g.start+g.count>triangleIndexCount||!Number.isFinite(g.area)||g.area<=0)return fail('unresolved','Ambiguous or invalid native display mapping');
      byId.set(g.faceId,{faceIndex,surface:g.type,areaMm2:g.area,triangleStart:g.start/3,triangleCount:g.count/3});
      next+=g.count;
    }
    if(next!==triangleIndexCount)return fail('unresolved','Incomplete native display mapping');
    if(!ids.every(id=>byId.has(id)))return fail('unresolved','A native region face has no current display association');
    // Compare the same per-face BRep measure that populates picking metadata,
    // not adaptive physical totals or approximate tessellated triangle areas.
    const reference=observation.nativeDisplayFaceAreas;
    const areaMatches=Array.isArray(reference)&&reference.length===ids.length&&ids.every((id,i)=>{
      const expected=reference[i],actual=byId.get(id).areaMm2;
      return Number.isFinite(expected)&&expected>0&&Math.abs(expected-actual)<=64*Number.EPSILON*Math.max(expected,actual);
    });
    if(!areaMatches)return {...fail('unresolved','Native face area disagrees with display mapping or its area evidence is missing'),code:'display-area-unverified'};
    return {...record,state:'mapped',bodyKey:body.key,nativeAreaMm2:observation.area,nativeFaceCount:observation.faceCount,displayFaces:ids.map(id=>byId.get(id)).sort((a,b)=>a.faceIndex-b.faceIndex),representation:'display-tessellation-association',reason:'Native region membership; display triangle spans are not FE connectivity'};
  });
}
