import {shellReferencePosition,transferWallPressure} from './native-shell-physical-reference.js';
import {resolveBoundaryIntent} from './boundary-intent.js';
import {supportSourceEvidence} from './support-source.js';
import {materialSourceEvidence} from './material-source.js';
import {distributeBoundaryWrench} from './boundary-wrench.js';
const sub=(a,b)=>a.map((x,i)=>x-b[i]),scale=(a,s)=>a.map(x=>x*s);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const n=Math.hypot(...v);if(!(n>0)||!Number.isFinite(n))throw Error('Invalid shell basis');return scale(v,1/n);};
const positive=x=>Number.isFinite(x)&&x>0;
const dofs=['UX','UY','UZ','R1','R2'];
/** Construct actual shell nodes/elements and conditions, not a second analysis formulation.
 * Single returned shell only. A welded assembly must have an explicit coupling model.
 * The existing thin-shell core uses symmetric constant thickness per facet. */
export function nativeShellAnalysisRecords(bundle,review,intent){
 const result=review.results.find(r=>r.id===bundle.bodyId);
 if(!review.currentSource||!result?.bound||result.state!=='audited'||review.currentRevision!==bundle.sourceRevision)throw Error('Current audited shell source required for analysis; inspection and draft export remain available');
 if(!positive(intent.elasticModulus)||!Number.isFinite(intent.poissonRatio)||intent.poissonRatio<=-1||intent.poissonRatio>=.5||!intent.materialLabel?.trim())throw Error('Enter explicit material label, E and Poisson ratio');
 if(!['none','ALONG_ELEMENT_NORMAL','OPPOSITE_ELEMENT_NORMAL'].includes(intent.pressureSense))throw Error('Explicit pressure direction or none required');
 if(intent.pressureSense!=='none'&&(!Number.isFinite(intent.pressure)||intent.pressure<0))throw Error('Enter nonnegative pressure in MPa');
 const loops=resolveBoundaryIntent(result.audit.termination.loops,intent.boundaries);
 const linkedSupport=supportSourceEvidence(loops,bundle,review),linkedMaterial=materialSourceEvidence(intent,bundle,review);
 if(loops.some(l=>l.condition==='unassigned'))throw Error('Declare each boundary condition, including free');
 if(loops.some(l=>l.role==='weld'))throw Error('Weld boundary retained in draft; no coupling to a second shell is established');
 const props=new Map(bundle.nodeProperties.map(p=>[p.nodeId,p])),points=new Map(bundle.nodes.map(([id,...p])=>[id,p]));
 const used=new Set(bundle.triangles.flat()),nodes=[],analysisPoints=new Map();
 let maxReferenceEccentricityMm=0;
 for(const id of used){
  const p=props.get(id),position=points.get(id);
  if(!p||!position||!positive(p.thicknessMm))throw Error('Native wall properties missing');
  const director=unit(p.director);
  const axis=[0,1,2].reduce((best,i)=>Math.abs(director[i])<Math.abs(director[best])?i:best,0),ref=[0,1,2].map(i=>i===axis?1:0);
  const rotationBasis1=unit(sub(ref,scale(director,dot(ref,director)))),rotationBasis2=unit(cross(director,rotationBasis1));
  maxReferenceEccentricityMm=Math.max(maxReferenceEccentricityMm,Math.abs((p.outerOffsetMm+p.innerOffsetMm)/2));
  const analysisPosition=shellReferencePosition(position,p,intent.referenceMode);analysisPoints.set(id,analysisPosition);
  nodes.push({nodeId:String(id),position:analysisPosition,director,rotationBasis1,rotationBasis2,sourceReference:bundle.bodyId+':native-node:'+id});
 }
 const measuredThickness=[...used].map(id=>props.get(id).thicknessMm),nominal=intent.nominalThicknessMm;
 if(nominal!=null&&!positive(nominal))throw Error('Nominal thickness must be positive or unset');
 const thicknessReconciliation={nominalThicknessMm:nominal??null,minNativeMm:measuredThickness.reduce((a,b)=>Math.min(a,b),Infinity),maxNativeMm:measuredThickness.reduce((a,b)=>Math.max(a,b),0),maxAbsoluteDifferenceMm:nominal==null?null:measuredThickness.reduce((m,v)=>Math.max(m,Math.abs(v-nominal)),0),authority:'native signed wall thickness; nominal is comparison only'};
 const elements=bundle.triangles.map((ids,i)=>({elementId:'facet-'+i,nodeIds:ids.map(String),materialId:'native-shell',thickness:ids.reduce((s,id)=>s+props.get(id).thicknessMm,0)/3,sourceReference:bundle.bodyId+':native-facet:'+i}));
 const constraints=[],nodalLoads=[],wrenches=[],fixed=new Set(),prescribed=new Map();
 const restrain=(id,dof,source)=>{const ds=prescribed.get(id)??new Map();if(!ds.has(dof))ds.set(dof,source);prescribed.set(id,ds);};
 for(const loop of loops){
  if(loop.nodeIds.some(id=>!used.has(id)))throw Error('Boundary references a foreign element node');
  if(loop.condition==='fixed')for(const id of loop.nodeIds){fixed.add(id);for(const dof of dofs)restrain(id,dof,'designer-fixed-boundary');}
  if(loop.condition==='translations')for(const id of loop.nodeIds)for(const a of loop.fixedTranslations)restrain(id,'U'+a.toUpperCase(),'designer-translation-boundary:'+loop.loopId);
 }
 for(const [id,ds] of prescribed)for(const [dof,sourceReference] of ds)constraints.push({constraintId:String(id)+':'+dof,nodeId:String(id),dof,value:0,sourceReference});
 for(const loop of loops)if(loop.condition==='wrench'){
  if(loop.nodeIds.some(id=>fixed.has(id)))throw Error('Wrench boundary overlaps restrained nodes');
  const w=distributeBoundaryWrench(loop.nodeIds.map(id=>({id,position:analysisPoints.get(id)})),loop.reference,loop.force,loop.moment);
  wrenches.push({loopId:loop.loopId,...w});
  for(const [i,n] of w.nodal.entries())nodalLoads.push({loadId:loop.loopId+':'+i,nodeId:String(n.id),fx:n.force[0],fy:n.force[1],fz:n.force[2],m1:0,m2:0,sourceReference:loop.loopId});
 }
 let pressureLoads=intent.pressureSense==='none'?[]:elements.map(e=>({pressureLoadId:'p:'+e.elementId,elementId:e.elementId,pressure:intent.pressure,sense:intent.pressureSense,sourceReference:'designer-uniform-shell-pressure'}));
 let wallPressureEvidence=[];
 if(intent.pressureWallSide&&intent.pressureWallSide!=='reference'){
  const transferred=transferWallPressure(bundle,{nodes,elements},pressureLoads,()=>intent.pressureWallSide);
  pressureLoads=transferred.remaining;nodalLoads.push(...transferred.nodalLoads);wallPressureEvidence=transferred.evidence;
 }
 return {nodes,elements,materials:[{materialId:'native-shell',elasticModulus:intent.elasticModulus,poissonRatio:intent.poissonRatio,sourceReference:intent.materialLabel.trim()}],constraints,loadCases:[{loadCaseId:'designer-case',nodalLoads,pressureLoads,sourceReference:'explicit-native-shell-intent'}],evidence:{loops,linkedMaterialSource:linkedMaterial.source,linkedSupportSources:linkedSupport.sources,wrenches,wallPressureEvidence,referenceMode:intent.referenceMode??'native-reference',thicknessReconciliation,maxReferenceEccentricityMm,thicknessMethod:'three-node average of measured native signed wall thickness',pressureScope:intent.pressureSense==='none'?'none':'all shell facets',warnings:[...linkedMaterial.warnings,...linkedSupport.warnings,...(nominal!=null&&thicknessReconciliation.maxAbsoluteDifferenceMm>Number.EPSILON*Math.max(1,nominal)*32?['Nominal thickness differs from native wall; native thickness retained.']:[]),'Single thin shell; no inferred weld or pressure end thrust.',intent.referenceMode==='wall-centre'?'Symmetric facet section on reconstructed wall-centre coordinates; not exact eccentric shell formulation.':'Constant thickness per facet, symmetric section assumed; native signed offsets retained in source, eccentric stiffness is not represented.',...(result.correspondence?.state!=='corroborated'?['Physical CAD correspondence not corroborated; inspect source warnings.']:[])]}};
}
