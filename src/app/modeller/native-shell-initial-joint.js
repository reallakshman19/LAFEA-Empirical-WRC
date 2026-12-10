/** First-mesh native joint discovery is explicit body-pair intent, not a weld assignment. */
export function initialNativeJointJob(job,bodyIds,host,attachment,settings){
 const {segments,witnessSamples,toleranceMm,maxOffsetMm}=settings;
 if(host===attachment||!bodyIds.includes(host)||!bodyIds.includes(attachment))throw Error('Select two distinct current native CAD bodies');
 if(!Number.isSafeInteger(segments)||segments<3||!Number.isSafeInteger(witnessSamples)||witnessSamples<3||![toleranceMm,maxOffsetMm].every(v=>Number.isFinite(v)&&v>0))throw Error('Explicit native segment/sample counts, CAD tolerance and maximum offset required');
 const next={...job,settings:{...job.settings,jointTraces:{...job.settings.jointTraces}}};
 const jointId='initial-native-pair:'+JSON.stringify([host,attachment]);
 for(const id of [host,attachment]){
  const old=next.settings.jointTraces[id]??[];
  if(old.some(r=>r.jointId===jointId))throw Error('Duplicate native body pair');
  next.settings.jointTraces[id]=[...old,{jointId,loopId:null,selection:'native-pair',segments,witnessSamples,toleranceMm,maxOffsetMm}];
 }
 return next;
}
const edge=(a,b)=>a<b?a+':'+b:b+':'+a;
function cycleMatches(trace,loop,bundle,tolerance){
 const ids=trace.nodeIds,points=trace.stations;
 if(!Array.isArray(ids)||!Array.isArray(points)||ids.length!==loop.nodeIds.length||points.length!==ids.length||new Set(ids).size!==ids.length)return false;
 const expected=new Set(loop.nodeIds),nodes=new Map(bundle.nodes.map(([id,...p])=>[id,p]));
 if(ids.some(id=>!expected.has(id)))return false;
 const boundary=new Set(loop.nodeIds.map((id,i)=>edge(id,loop.nodeIds[(i+1)%ids.length])));
 if(ids.some((id,i)=>!boundary.has(edge(id,ids[(i+1)%ids.length]))))return false;
 const byId=new Map(points.map(([id,...p])=>[id,p]));
 return byId.size===ids.length&&ids.every(id=>{const a=nodes.get(id),b=byId.get(id);return a&&b?.length===3&&b.every(Number.isFinite)&&Math.hypot(...a.map((x,i)=>x-b[i]))<=tolerance;});
}
export function nativeReturnedJointCandidates(workspace,observed,tolerance){
 if(!Number.isFinite(tolerance)||tolerance<=0)return [];
 const groups=new Map();
 for(const entry of workspace.bodies){
  const b=entry.bundle,o=observed.find(x=>x.bodyId===b.bodyId);
  if(!o?.review.results[0].bound)continue;
  for(const tr of b.nativeJointTraces??[]){
   if(tr.state!=='native-trace-meshed'||!tr.commonStationPlan||tr.selection!=='native-pair')continue;
   const loops=o.loops.filter(l=>cycleMatches(tr,l,b,tolerance));
   if(loops.length!==1)continue;
   const list=groups.get(tr.jointId)??[];
   list.push({bodyId:b.bodyId,loopId:loops[0].id,trace:tr});groups.set(tr.jointId,list);
  }
 }
 return [...groups].flatMap(([id,rows])=>{
  if(rows.length!==2||rows[0].bodyId===rows[1].bodyId)return [];
  let pair;try{pair=JSON.parse(id.slice('initial-native-pair:'.length));}catch{return [];}
  if(!id.startsWith('initial-native-pair:')||!Array.isArray(pair)||pair.length!==2||pair.some(b=>!rows.some(r=>r.bodyId===b)))return [];
  const a=rows.find(r=>r.bodyId===pair[0]),b=rows.find(r=>r.bodyId===pair[1]);
  if(a.trace.nodeIds.length!==b.trace.nodeIds.length||a.trace.maxOffsetMm!==b.trace.maxOffsetMm)return [];
  return [{id,aBody:a.bodyId,aLoop:a.loopId,bBody:b.bodyId,bLoop:b.loopId,stationCount:a.trace.nodeIds.length,maxOffsetMm:a.trace.maxOffsetMm,meaning:'candidate native trace; structural connection requires explicit designer assignment'}];
 });
}
