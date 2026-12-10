import {refineCommonTrace} from './common-shell-trace.js';
import {inspectShellAssembly} from './native-shell-assembly.js';
import {remeshAssemblyBody} from './native-shell-workspace.js';
import {nativeLoopPairs} from './native-shell-joints.js';
export function proposeCommonShellTrace(workspace,current,tolerances,settings){
 const j=workspace.joints[settings.jointIndex];
 if(!j)throw Error('Select existing explicit joint');
 if(j.hostTraceKind==='interior')throw Error('Interior trace refinement needs native remeshing to preserve both adjacent host facets; export native mesher job.');
 const observed=inspectShellAssembly(workspace,current,tolerances);
 const a=observed.find(o=>o.bodyId===j.aBody),b=observed.find(o=>o.bodyId===j.bBody);
 if(!a?.review.results[0].bound||!b?.review.results[0].bound)throw Error('Inspect both current shell bodies');
 const al=a.loops.find(l=>l.id===j.aLoop),bl=b.loops.find(l=>l.id===j.bLoop);
 if(!al||!bl)throw Error('Current selected joint loops unavailable');
 const entry=id=>workspace.bodies.find(e=>e.bundle.bodyId===id);
 const refined=refineCommonTrace(entry(j.aBody).bundle,entry(j.bBody).bundle,al,bl,{maxOffsetMm:j.maxOffsetMm,minTriangleQuality:settings.minTriangleQuality});
 let next=workspace;const reviews=[];
 for(const [old,part] of [[a,refined.a],[b,refined.b]]){
  const checked=inspectShellAssembly({...workspace,bodies:[{bundle:part.bundle,intent:{boundaries:[]}}]},current,tolerances)[0];
  if(!checked.review.results[0].bound)throw Error('Refined shell audit failed: '+checked.review.warnings.join(' '));
  const proposal=remeshAssemblyBody(next,part.bundle,old,checked,settings.associationToleranceMm);
  if(proposal.state!=='proposed')throw Error('Boundary associations ambiguous after refinement: '+proposal.unresolved.join(', '));
  next=proposal.workspace;reviews.push({bodyId:old.bodyId,addedNodes:part.addedNodes,addedFacets:part.addedFacets,minimumNewTriangleQuality:part.minimumNewTriangleQuality,proposals:proposal.proposals});
 }
 const final=inspectShellAssembly(next,current,tolerances),joint=next.joints[settings.jointIndex];
 const x=final.find(o=>o.bodyId===joint.aBody).loops.find(l=>l.id===joint.aLoop),y=final.find(o=>o.bodyId===joint.bBody).loops.find(l=>l.id===joint.bLoop);
 const pairs=nativeLoopPairs({bodyId:joint.aBody,nodes:x.nodes},{bodyId:joint.bBody,nodes:y.nodes},joint);
 return {state:'proposed',workspace:next,reviews,pairCount:pairs.length,maxOffsetMm:refined.maxOffsetMm,method:refined.method,limitations:refined.limitations};
}
