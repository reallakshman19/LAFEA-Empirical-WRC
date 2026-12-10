import {hostJointTraces} from './native-shell-interior-trace.js';
import {indexedNativePair} from './native-station-identity.js';
/** First-mesh native joint discovery is explicit body-pair intent, not a weld assignment. */
export function initialNativeJointJob(job,bodyIds,host,attachment,settings){
 const {segments,witnessSamples,toleranceMm,maxOffsetMm,hostTraceKind}=settings;
 if(hostTraceKind!==undefined&&!['boundary','interior'].includes(hostTraceKind))throw Error('Select explicit host trace topology');
 if(host===attachment||!bodyIds.includes(host)||!bodyIds.includes(attachment))throw Error('Select two distinct current native CAD bodies');
 if(!Number.isSafeInteger(segments)||segments<3||!Number.isSafeInteger(witnessSamples)||witnessSamples<3||![toleranceMm,maxOffsetMm].every(v=>Number.isFinite(v)&&v>0))throw Error('Explicit native segment/sample counts, CAD tolerance and maximum offset required');
 const next={...job,settings:{...job.settings,jointTraces:{...job.settings.jointTraces}}};
 const jointId='initial-native-pair:'+JSON.stringify([host,attachment]);
 for(const id of [host,attachment]){
  const old=next.settings.jointTraces[id]??[];
  if(old.some(r=>r.jointId===jointId))throw Error('Duplicate native body pair');
  next.settings.jointTraces[id]=[...old,{jointId,loopId:null,selection:'native-pair',segments,witnessSamples,toleranceMm,maxOffsetMm,...(hostTraceKind==='interior'&&id===host?{traceTopology:'interior',attachmentBodyId:attachment}:{})}];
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
 if(points.some(p=>!Array.isArray(p)||p.length!==4||!Number.isSafeInteger(p[0])))return false;
 const byId=new Map(points.map(([id,...p])=>[id,p]));
 return byId.size===ids.length&&ids.every(id=>{const a=nodes.get(id),b=byId.get(id);return a&&b?.length===3&&b.every(Number.isFinite)&&Math.hypot(...a.map((x,i)=>x-b[i]))<=tolerance;});
}
/** Independently corroborate the imported pair, not just each mesh's own loop.
 * A cyclic shift or reversal is a representation change, not a new physical joint.
 * Match the native mesher's unique admissible cyclic correspondence rule. */
function returnedStationPair(a,b,limit){
 if(!Number.isFinite(limit)||limit<=0||a.length!==b.length||a.length<3)return null;
 const n=a.length,distance=(p,q)=>Math.hypot(p[1]-q[1],p[2]-q[2],p[3]-q[3]);
 let matched=null;
 for(let shift=0;shift<n;shift++){
  if(distance(a[0],b[shift])>limit)continue;
  for(const direction of [1,-1]){
   let worst=0,valid=true;
   const order=[];
   for(let i=0;i<n;i++){
    const j=(shift+direction*i+n)%n,d=distance(a[i],b[j]);
    if(!Number.isFinite(d)||d>limit){valid=false;break;}
    order.push(j);worst=Math.max(worst,d);
   }
   if(!valid)continue;
   if(matched)return null;
   matched={maxActualOffsetMm:worst,stationPairs:a.map((p,i)=>[p[0],b[order[i]][0]])};
  }
 }
 return matched;
}
function pairWithIdentity(ra,rb,a,b,limit){
 if('commonStationIdentity' in ra||'commonStationIdentity' in rb)return indexedNativePair(ra,rb,a,b,limit);
 return returnedStationPair(a,b,limit);
}
export function nativeReturnedJointCandidates(workspace,observed,tolerance){
 if(!Number.isFinite(tolerance)||tolerance<=0)return [];
 const groups=new Map();
 for(const entry of workspace.bodies){
  const b=entry.bundle,o=observed.find(x=>x.bodyId===b.bodyId);
  if(!o?.review.results[0].bound)continue;
  for(const tr of b.nativeJointTraces??[]){
   if(tr.state!=='native-trace-meshed'||!tr.commonStationPlan||tr.selection!=='native-pair')continue;
   const loops=hostJointTraces(o).filter(l=>(l.kind??'boundary')===(tr.traceTopology??'boundary')&&cycleMatches(tr,l,b,tolerance));
   if(loops.length!==1)continue;
   const list=groups.get(tr.jointId)??[];
   const stationById=new Map(tr.stations.map(p=>[p[0],p]));
   const stations=tr.nodeIds.map(id=>stationById.get(id));
   if(tr.requestedSegments!==undefined&&tr.requestedSegments!==stations.length)continue;
   if(tr.actualSegments!==undefined&&tr.actualSegments!==stations.length)continue;
   list.push({bodyId:b.bodyId,loopId:loops[0].id,kind:loops[0].kind??'boundary',attachmentBodyId:loops[0].attachmentBodyId,trace:tr,stations,sourceBinding:b.sourceBinding,sourceRevision:b.sourceRevision});groups.set(tr.jointId,list);
  }
 }
 return [...groups].flatMap(([id,rows])=>{
  if(rows.length!==2||rows[0].bodyId===rows[1].bodyId)return [];
  let pair;try{pair=JSON.parse(id.slice('initial-native-pair:'.length));}catch{return [];}
  if(!id.startsWith('initial-native-pair:')||!Array.isArray(pair)||pair.length!==2||pair.some(b=>!rows.some(r=>r.bodyId===b)))return [];
  const a=rows.find(r=>r.bodyId===pair[0]),b=rows.find(r=>r.bodyId===pair[1]);
  if(a.trace.nodeIds.length!==b.trace.nodeIds.length||a.trace.maxOffsetMm!==b.trace.maxOffsetMm)return [];
  if(typeof a.sourceBinding!=='string'||!a.sourceBinding||a.sourceBinding!==b.sourceBinding||a.sourceRevision!==b.sourceRevision)return [];
  if(b.kind!=='boundary'||(a.kind==='interior'&&a.attachmentBodyId!==b.bodyId))return [];
  const correspondence=pairWithIdentity(a.trace,b.trace,a.stations,b.stations,a.trace.maxOffsetMm);
  if(!correspondence)return [];
  const chords=rows.flatMap(r=>r.stations.map((p,i)=>Math.hypot(...p.slice(1).map((v,k)=>v-r.stations[(i+1)%r.stations.length][k+1]))));
  const minStationChordMm=Math.min(...chords),maxStationChordMm=Math.max(...chords);
  return [{id,minStationChordMm,maxStationChordMm,aBody:a.bodyId,aLoop:a.loopId,bBody:b.bodyId,bLoop:b.loopId,hostTraceKind:a.kind,stationCount:a.trace.nodeIds.length,maxOffsetMm:a.trace.maxOffsetMm,...correspondence,meaning:'candidate native trace; structural connection requires explicit designer assignment'}];
 });
}

/** Reuse a common native station plan only for the explicitly selected, currently
 * audited cycles. Works for first native pairs and explicit-loop remesh returns.
 * The joint's engineering limit is still enforced by nativeLoopPairs. */
export function nativeJointStationAuthority(aBundle,bBundle,aLoop,bLoop){
 if(!aBundle||!bBundle||aBundle.bodyId===bBundle.bodyId||typeof aBundle.sourceBinding!=='string'||!aBundle.sourceBinding||aBundle.sourceBinding!==bBundle.sourceBinding||aBundle.sourceRevision!==bBundle.sourceRevision)return null;
 const matching=(bundle,loop)=>(bundle.nativeJointTraces??[]).filter(t=>{
  if(t.state!=='native-trace-meshed'||!t.commonStationPlan||typeof t.jointId!=='string'||!t.jointId||!['native-pair','explicit-loop'].includes(t.selection)||!Number.isFinite(t.toleranceMm)||t.toleranceMm<=0||(t.traceTopology??'boundary')!==(loop.kind??'boundary'))return false;
  if(!Array.isArray(t.nodeIds)||t.requestedSegments!==t.nodeIds.length||t.actualSegments!==t.nodeIds.length)return false;
  return cycleMatches(t,loop,bundle,t.toleranceMm);
 });
 const aa=matching(aBundle,aLoop),bb=matching(bBundle,bLoop);
 const shared=[];
 for(const a of aa)for(const b of bb){
  if(a.jointId!==b.jointId||a.selection!==b.selection)continue;
  if(a.selection==='native-pair'&&a.jointId!=='initial-native-pair:'+JSON.stringify([aBundle.bodyId,bBundle.bodyId]))continue;
  if((a.traceTopology==='interior'&&a.attachmentBodyId!==bBundle.bodyId)||b.traceTopology==='interior')continue;
  if(a.maxOffsetMm!==b.maxOffsetMm)throw Error('Contradictory common native station offset limits');
  const ordered=t=>{const points=new Map(t.stations.map(p=>[p[0],p]));return t.nodeIds.map(id=>points.get(id));};
  const pair=pairWithIdentity(a,b,ordered(a),ordered(b),a.maxOffsetMm);
  if(!pair)throw Error('Current native station cycle is ambiguous or exceeds its source limit');
  shared.push({nativeJointId:a.jointId,selection:a.selection,...pair});
 }
 if(shared.length>1)throw Error('Multiple common native station authorities for the selected joint');
 return shared[0]??null;
}
