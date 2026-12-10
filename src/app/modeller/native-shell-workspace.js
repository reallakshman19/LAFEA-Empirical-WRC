import {reconcileLoopIds} from './native-shell-joints.js';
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
 const proposals=reconcileLoopIds(oldObservation.loops,newObservation.loops,toleranceMm),map=new Map(proposals.map(x=>[x.oldId,x.newId]));
 const references=new Set(old.intent.boundaries.map(a=>a.loopId));
 for(const j of workspace.joints){if(j.aBody===replacement.bodyId)references.add(j.aLoop);if(j.bBody===replacement.bodyId)references.add(j.bLoop);}
 for(const c of workspace.cases)for(const b of c.bodies??[])if(b.bodyId===replacement.bodyId)for(const a of [...(b.wrenches??[]),...(b.endThrusts??[])])references.add(a.loopId);
 const unresolved=[...references].filter(id=>!map.get(id));
 if(unresolved.length)return {state:'unresolved',proposals,unresolved};
 const next=JSON.parse(JSON.stringify(workspace)),entry=next.bodies.find(e=>e.bundle.bodyId===replacement.bodyId);
 entry.bundle=replacement;entry.intent.boundaries=entry.intent.boundaries.map(a=>({...a,loopId:map.get(a.loopId)}));
 for(const j of next.joints){if(j.aBody===replacement.bodyId)j.aLoop=map.get(j.aLoop);if(j.bBody===replacement.bodyId)j.bLoop=map.get(j.bLoop);}
 for(const c of next.cases)for(const b of c.bodies??[])if(b.bodyId===replacement.bodyId)for(const a of [...(b.wrenches??[]),...(b.endThrusts??[])])a.loopId=map.get(a.loopId);
 return {state:'proposed',proposals,workspace:next,warning:'Pressure regions will be re-associated; joint pairing must be recalculated on the replacement mesh.'};
}
