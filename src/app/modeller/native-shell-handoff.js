import {shellBoundaryTopology} from './shell-boundary-topology.js';
import {suggestShellBoundaryRegions,compareShellWallWitness} from './mesh-spatial-correspondence.js';
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const vec=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const positive=x=>Number.isFinite(x)&&x>0;
const key=ids=>[...ids].sort((a,b)=>a-b).join(':');
export function auditNativeShell(bundle,tolerances){
 const {areaRelativeTolerance,referenceRelativeTolerance}=tolerances;
 if(![areaRelativeTolerance,referenceRelativeTolerance].every(positive))throw Error('Explicit positive shell audit tolerances required');
 if(!Array.isArray(bundle.nodes)||!Array.isArray(bundle.nodeProperties)||!Array.isArray(bundle.triangles)||!bundle.triangles.length)throw Error('Missing shell mesh connectivity or wall properties');
 const nodes=new Map(bundle.nodes.map(([id,...p])=>[id,p]));
 if(nodes.size!==bundle.nodes.length||[...nodes].some(([id,p])=>!Number.isSafeInteger(id)||!vec(p)))throw Error('Invalid shell node identity or coordinate');
 const properties=new Map(bundle.nodeProperties.map(r=>[r.nodeId,r]));
 if(properties.size!==bundle.nodeProperties.length||properties.size!==nodes.size)throw Error('Missing or duplicate shell wall properties');
 let minThicknessMm=Infinity,maxThicknessMm=0;
 for(const [id,r] of properties){
  if(!nodes.has(id)||!vec(r.director)||Math.abs(Math.hypot(...r.director)-1)>referenceRelativeTolerance)throw Error('Invalid unit shell director');
  if(!positive(r.outerOffsetMm)||!positive(-r.innerOffsetMm)||!positive(r.thicknessMm)||Math.abs(r.outerOffsetMm-r.innerOffsetMm-r.thicknessMm)>referenceRelativeTolerance*r.thicknessMm)throw Error('Inconsistent signed shell offsets or thickness');
  minThicknessMm=Math.min(minThicknessMm,r.thicknessMm);maxThicknessMm=Math.max(maxThicknessMm,r.thicknessMm);
 }
 let area=0;const seen=new Set(),physical=new Set(),edges=new Map();
 for(const ids of bundle.triangles){
  if(ids.length!==3||new Set(ids).size!==3||ids.some(id=>!nodes.has(id)))throw Error('Invalid shell triangle connectivity');
  const k=key(ids),pts=ids.map(id=>nodes.get(id)),pk=pts.map(p=>p.join(',')).sort().join(';');
  if(seen.has(k)||physical.has(pk))throw Error('Duplicate shell material triangle');seen.add(k);physical.add(pk);
  const [a,b,c]=pts,n=cross(sub(b,a),sub(c,a)),size=Math.hypot(...n)/2;
  const director=[0,1,2].map(i=>ids.reduce((s,id)=>s+properties.get(id).director[i],0));
  if(!positive(size)||dot(n,director)<=0)throw Error('Degenerate shell triangle or reversed director orientation');
  area+=size;
  for(let i=0;i<3;i++){const e=key([ids[i],ids[(i+1)%3]]),count=(edges.get(e)??0)+1;if(count>2)throw Error('Nonmanifold shell edge');edges.set(e,count);}
 }
 if(!positive(bundle.referenceAreaMm2)||Math.abs(area-bundle.referenceAreaMm2)>bundle.referenceAreaMm2*areaRelativeTolerance)throw Error('Shell area differs from exported reference');
 const termination=shellBoundaryTopology(bundle.triangles,nodes,properties);
 return {nodes:nodes.size,triangles:seen.size,boundaryEdges:termination.boundaryEdges,areaMm2:area,minThicknessMm,maxThicknessMm,referenceAreaMm2:bundle.referenceAreaMm2,termination};
}
export function reviewNativeShellHandoff(bundle,current,tolerances){
 if(bundle?.schema!=='local-stress-shell-mesh-handoff/1'||typeof bundle.bodyId!=='string'||bundle.units?.length!=='mm')throw Error('Invalid native shell handoff');
 const currentSource=typeof bundle.sourceBinding==='string'&&bundle.sourceBinding===current.sourceBinding&&bundle.sourceRevision===current.revision;
 const body=current.bodies.find(b=>b.id===bundle.bodyId),warnings=[];
 const sourceBound=currentSource&&!!body&&positive(bundle.referenceVolumeMm3)&&positive(body.volumeMm3)&&Math.abs(bundle.referenceVolumeMm3-body.volumeMm3)<=tolerances.referenceRelativeTolerance*body.volumeMm3;
 if(!sourceBound)warnings.push('Shell source/body reference differs from current document; inspection only.');
 let result;
 try{
  const audit=auditNativeShell(bundle,tolerances),correspondence=compareShellWallWitness(bundle,body,tolerances.spatialToleranceMm);
  if(correspondence.state==='mismatch')warnings.push('Reconstructed shell wall differs from native CAD tessellation.');
  if(correspondence.trimmedBoundaryWitnesses?.length)warnings.push('Normal wall reconstruction crosses a finite CAD cut at '+correspondence.trimmedBoundaryWitnesses.length+' boundary nodes; cut intersection corroborated, exact wall coverage and pressure termination remain unverified.');
  if(correspondence.state==='unavailable')warnings.push('Shell physical correspondence not established: '+correspondence.reason);
  audit.termination.regionCandidates=sourceBound?suggestShellBoundaryRegions(bundle,body,current.regions??[],audit.termination.loops,tolerances.spatialToleranceMm):[];
  result={id:bundle.bodyId,state:'audited',sourceBound,bound:sourceBound&&correspondence.state!=='mismatch',audit,correspondence};
 }catch(error){warnings.push(error.message);result={id:bundle.bodyId,state:'invalid',sourceBound,bound:false,reason:error.message};}
 warnings.push('Shell reference area is supplied by the export; exact current trimmed midsurface and cut-edge treatment are not independently established. No weld/contact formulation inferred.');
 return {sourceRevision:bundle.sourceRevision,currentRevision:current.revision,currentSource,sourceBinding:currentSource?current.sourceBinding:null,bodyIds:[bundle.bodyId],results:[result],warnings,idealization:'shell',solverReady:false,interfaceStatus:'not-verified',interfaceEvidence:null};
}
