import {reconcileLoopIds} from './native-shell-joints.js';
import {copyWorkspaceMetadata} from './workspace-metadata-copy.js';
export const ASSEMBLY_WORKSPACE='native-shell-assembly-workspace/1';
export function loadAssemblyWorkspace(parsed){
 if(parsed?.schema!==ASSEMBLY_WORKSPACE||!Array.isArray(parsed.bodies)||!Array.isArray(parsed.joints)||!Array.isArray(parsed.cases))throw Error('Not a native shell assembly workspace');
 if(parsed.bodies.some(e=>e.bundle?.schema!=='local-stress-shell-mesh-handoff/1'||!e.intent||!Array.isArray(e.intent.boundaries)))throw Error('Invalid native shell body or engineering intent');
 if(new Set(parsed.bodies.map(e=>e.bundle.bodyId)).size!==parsed.bodies.length)throw Error('Duplicate assembly body');
 return JSON.parse(JSON.stringify(parsed));
}
/** Source binding must stay exact. Remesh changes node IDs, never semantic body identity.
 * All referenced loops must have a unique geometric witness before the explicit replace action. */
export function remeshAssemblyBody(workspace,replacement,oldObservation,newObservation,toleranceMm){
 const old=workspace.bodies.find(e=>e.bundle.bodyId===replacement.bodyId);
 if(!old||old.bundle.sourceBinding!==replacement.sourceBinding||old.bundle.sourceRevision!==replacement.sourceRevision)throw Error('Replacement is not the same source body/revision');
 if(!oldObservation.review.results[0].bound||!newObservation.review.results[0].bound)throw Error('Both old and new body audits must be current');
 const boundary=reconcileLoopIds(oldObservation.loops,newObservation.loops,toleranceMm);
 const interior=(oldObservation.interiorTraces??[]).map(a=>reconcileLoopIds([a],(newObservation.interiorTraces??[]).filter(b=>b.attachmentBodyId===a.attachmentBodyId),toleranceMm)[0]);
 const proposals=[...boundary,...interior].map(p=>({...p,newId:p.newId&&interior.filter(q=>q.newId===p.newId).length>1?null:p.newId})),map=new Map(proposals.map(x=>[x.oldId,x.newId]));
 const references=new Set(old.intent.boundaries.map(a=>a.loopId));
 for(const j of workspace.joints){if(j.aBody===replacement.bodyId)references.add(j.aLoop);if(j.bBody===replacement.bodyId)references.add(j.bLoop);}
 for(const c of workspace.cases)for(const b of c.bodies??[])if(b.bodyId===replacement.bodyId)for(const a of [...(b.wrenches??[]),...(b.endThrusts??[])])references.add(a.loopId);
 const mapped=[...references].map(id=>map.get(id)).filter(Boolean),counts=new Map();for(const id of mapped)counts.set(id,(counts.get(id)??0)+1);
 const unresolved=[...references].filter(id=>!map.get(id)||counts.get(map.get(id))!==1);
 if(unresolved.length)return {state:'unresolved',proposals,unresolved};
 const next=copyWorkspaceMetadata(workspace),entry=next.bodies.find(e=>e.bundle.bodyId===replacement.bodyId);
 entry.bundle=replacement;entry.intent.boundaries=entry.intent.boundaries.map(a=>({...a,loopId:map.get(a.loopId)}));
 for(const j of next.joints){if(j.aBody===replacement.bodyId)j.aLoop=map.get(j.aLoop);if(j.bBody===replacement.bodyId)j.bLoop=map.get(j.bLoop);}
 for(const c of next.cases)for(const b of c.bodies??[])if(b.bodyId===replacement.bodyId)for(const a of [...(b.wrenches??[]),...(b.endThrusts??[])])a.loopId=map.get(a.loopId);
 return {state:'proposed',proposals,workspace:next,warning:'Pressure regions will be re-associated; joint pairing must be recalculated on the replacement mesh.'};
}

/** Mesh bundles are replaced, never edited in place by the assembly workspace.
 * Keep their identities and compare only engineering metadata on each view action. */
export function workspaceStamp(workspace){
 const {bodies,...metadata}=workspace;
 return {bundles:bodies.map(b=>b.bundle),metadata:JSON.stringify({...metadata,bodies:bodies.map(({bundle:_bundle,...entry})=>entry)})};
}
export function matchesWorkspaceStamp(workspace,stamp){
 if(!stamp||stamp.bundles.length!==workspace.bodies.length||workspace.bodies.some((b,i)=>b.bundle!==stamp.bundles[i]))return false;
 return workspaceStamp(workspace).metadata===stamp.metadata;
}
function currentRemeshObservation(observation,bundle){
 const r=observation?.review;
 return observation?.bodyId===bundle.bodyId&&r?.currentSource===true&&r.sourceBinding===bundle.sourceBinding&&r.currentRevision===bundle.sourceRevision&&r.results?.some(x=>x.id===bundle.bodyId&&x.state==='audited'&&x.bound);
}
export function proposeBatchRemesh(workspace,replacements,oldObserved,newObserved,tolerance){
 if(new Set(replacements.map(b=>b.bodyId)).size!==replacements.length)throw Error('Select unique replacement bodies');
 let next=workspace;const reviews=[];
 for(const replacement of replacements){
  const old=oldObserved.find(b=>b.bodyId===replacement.bodyId),fresh=newObserved.find(b=>b.bodyId===replacement.bodyId);
  const original=next.bodies.find(b=>b.bundle.bodyId===replacement.bodyId)?.bundle;
  if(!original||!currentRemeshObservation(old,original)||!currentRemeshObservation(fresh,replacement))return {state:'unresolved',reviews:[...reviews,{bodyId:replacement.bodyId,state:'unresolved',reason:'Replacement observation belongs to a different or stale source body; existing workspace retained.'}]};
  const p=remeshAssemblyBody(next,replacement,old,fresh,tolerance);
  reviews.push({bodyId:replacement.bodyId,state:p.state,proposals:p.proposals,unresolved:p.unresolved});
  if(p.state!=='proposed')return {state:'unresolved',reviews};
  next=p.workspace;
 }
 return {state:'proposed',workspace:next,reviews};
}
