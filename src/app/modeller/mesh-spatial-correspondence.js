/** Finite tessellated CAD/mesh witness, not exact native trimmed-domain proof. */
import {trimmedWallWitness} from './trimmed-wall-witness.js';
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dist2=(a,b)=>dot(sub(a,b),sub(a,b));
const center=t=>t[0].map((_,i)=>(t[0][i]+t[1][i]+t[2][i])/3);
const finite=p=>p?.length===3&&p.every(Number.isFinite);
function segmentDistance(p,a,b){
 const ab=sub(b,a),n=dot(ab,ab),u=n?Math.max(0,Math.min(1,dot(sub(p,a),ab)/n)):0;
 return dist2(p,a.map((x,i)=>x+u*ab[i]));
}
function triangleDistance(p,t){
 const [a,b,c]=t,ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),n=cross(ab,ac),nn=dot(n,n);
 if(nn>0){const u=dot(cross(ap,ac),n)/nn,v=dot(cross(ab,ap),n)/nn;
  if(u>=0&&v>=0&&u+v<=1)return dot(ap,n)**2/nn;}
 return Math.min(segmentDistance(p,a,b),segmentDistance(p,b,c),segmentDistance(p,c,a));
}
function bounds(tris){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const t of tris)for(const p of t)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i]);}
 return {lo,hi};
}
function boxDistance(p,b){return p.reduce((s,x,i)=>s+Math.max(0,b.lo[i]-x,x-b.hi[i])**2,0);}
function index(tris){
 const box=bounds(tris);
 if(tris.length<=8)return {...box,tris};
 const axis=box.hi.map((x,i)=>x-box.lo[i]).reduce((best,x,i,a)=>x>a[best]?i:best,0);
 tris.sort((a,b)=>center(a)[axis]-center(b)[axis]);
 const mid=tris.length>>1;
 return {...box,left:index(tris.slice(0,mid)),right:index(tris.slice(mid))};
}
function nearest(p,node,best=Infinity){
 if(boxDistance(p,node)>=best)return best;
 if(node.tris){for(const t of node.tris)best=Math.min(best,triangleDistance(p,t));return best;}
 const [a,b]=boxDistance(p,node.left)<=boxDistance(p,node.right)?[node.left,node.right]:[node.right,node.left];
 return nearest(p,b,nearest(p,a,best));
}
function samples(tris){
 const points=new Map();
 for(const t of tris)for(const p of [...t,center(t)])points.set(p.join(','),p);
 return points.values();
}
function compare(a,b,tol){
 if(!a.length||!b.length||!a.every(t=>t.every(finite))||!b.every(t=>t.every(finite)))return {state:'unavailable',reason:'Empty or invalid CAD/mesh boundary'};
 const A=index([...a]),B=index([...b]);let max=0,count=0;
 for(const [from,to] of [[a,B],[b,A]])for(const p of samples(from)){max=Math.max(max,nearest(p,to));count++;}
 const maxDistanceMm=Math.sqrt(max);
 return {state:maxDistanceMm<=tol?'corroborated':'mismatch',maxDistanceMm,sampleCount:count,toleranceMm:tol,method:'bidirectional tessellated boundary vertices and triangle centroids'};
}
function cadTriangles(surface,spans){
 const {vertices,triangles}=surface??{};
 if(!vertices?.length||!triangles?.length||triangles.length%3)return [];
 const ranges=spans??[{triangleStart:0,triangleCount:triangles.length/3}],out=[];
 for(const {triangleStart,triangleCount} of ranges){
  if(!Number.isSafeInteger(triangleStart)||!Number.isSafeInteger(triangleCount)||triangleStart<0||triangleCount<=0||(triangleStart+triangleCount)*3>triangles.length)return [];
  for(let i=triangleStart*3;i<(triangleStart+triangleCount)*3;i+=3){
   const t=[0,1,2].map(j=>Array.from(vertices.slice(triangles[i+j]*3,triangles[i+j]*3+3)));
   if(!t.every(finite))return [];out.push(t);
  }
 }
 return out;
}
export function compareMeshToCad(mesh,body,regions,audit,tol){
 if(!Number.isFinite(tol)||tol<=0)return {state:'unavailable',reason:'Configure positive CAD/mesh spatial tolerance in mm'};
 if(!body?.surface)return {state:'unavailable',reason:'Current native CAD tessellation unavailable'};
 const nodes=new Map(mesh.nodes.map(([id,...p])=>[id,p])),triangles=rows=>rows.map(ids=>ids.map(id=>nodes.get(id)));
 const surface=compare(cadTriangles(body.surface),triangles(mesh.boundaryTriangles),tol);
 const centroidDistanceMm=finite(body.centroidMm)&&finite(audit.centroidMm)?Math.sqrt(dist2(body.centroidMm,audit.centroidMm)):null;
 const regionResults=[];
 for(const r of mesh.regions.filter(r=>r.state==='mapped')){
  const ref=regions.find(x=>x.id===r.id);
  const result=ref?.state==='mapped'&&ref.displayFaces?.length
   ?compare(cadTriangles(body.surface,ref.displayFaces),triangles(r.triangles),tol)
   :{state:'unavailable',reason:'Current native region surface unavailable'};
  regionResults.push({id:r.id,...result});
 }
 const states=[surface.state,...regionResults.map(r=>r.state)];
 if(centroidDistanceMm!==null&&centroidDistanceMm>tol)states.push('mismatch');
 if(centroidDistanceMm===null)states.push('unavailable');
 return {state:states.includes('mismatch')?'mismatch':states.includes('unavailable')?'unavailable':'corroborated',surface,centroidDistanceMm,regions:regionResults,toleranceMm:tol,
  limitation:'Finite tessellation witness; not exact trim identity, general volume occupancy or weld/contact proof'};
}

/** Reconstruct both wall-side witnesses from returned shell directors and offsets.
 * This is one-way finite correspondence; cut-edge termination and full trim coverage are not implied. */
export function compareShellWallWitness(bundle,body,tol){
 if(!Number.isFinite(tol)||tol<=0)return {state:'unavailable',reason:'Configure positive CAD/mesh spatial tolerance in mm'};
 const cad=cadTriangles(body?.surface);
 if(!cad.length)return {state:'unavailable',reason:'Current native wall tessellation unavailable'};
 const tree=index(cad),nodes=new Map(bundle.nodes.map(([id,...p])=>[id,p]));
 const edges=new Map();
 for(const tri of bundle.triangles??[])for(let i=0;i<3;i++){const k=[tri[i],tri[(i+1)%3]].sort((a,b)=>a-b).join(':');edges.set(k,(edges.get(k)??0)+1);}
 const boundary=new Set([...edges].filter(([,n])=>n===1).flatMap(([k])=>k.split(':').map(Number)));
 let outer=0,inner=0,outerWitness=null,innerWitness=null,unresolved=0;const trimmed=[];
 for(const r of bundle.nodeProperties){
  const p=nodes.get(r.nodeId),q=Object.fromEntries(['inner','outer'].map(side=>[side,p.map((x,i)=>x+r[side+'OffsetMm']*r.director[i])]));
  const di=Math.sqrt(nearest(q.inner,tree)),dO=Math.sqrt(nearest(q.outer,tree));
  if(!outerWitness||dO>outer){outer=dO;outerWitness={nodeId:r.nodeId,point:q.outer,distanceMm:dO};}
  if(!innerWitness||di>inner){inner=di;innerWitness={nodeId:r.nodeId,point:q.inner,distanceMm:di};}
  if(Math.max(di,dO)>tol){
   const proof=trimmedWallWitness({point:p,inner:q.inner,outer:q.outer,innerDistanceMm:di,outerDistanceMm:dO,boundary:boundary.has(r.nodeId)},cad,tol);
   if(proof)trimmed.push({nodeId:r.nodeId,innerDistanceMm:di,outerDistanceMm:dO,...proof});else unresolved++;
  }
 }
 return {state:unresolved?'mismatch':'corroborated',outerDistanceMm:outer,innerDistanceMm:inner,outerWitness,innerWitness,trimmedBoundaryWitnesses:trimmed,unresolvedWallNodes:unresolved,toleranceMm:tol,sampleCount:bundle.nodeProperties.length*2,
 limitation:'One-way reconstructed wall witness; does not verify exact trim coverage, shell coupling or cut-edge termination'};
}

/** Finite shell-edge to existing native region support suggestion, not boundary-condition inference. */
export function suggestShellBoundaryRegions(bundle,body,regions,loops,tol){
 if(!Number.isFinite(tol)||tol<=0||!body?.surface)return [];
 const points=new Map(bundle.nodes.map(([id,...p])=>[id,p])),out=[];
 for(const region of regions){
  if(region.target!==bundle.bodyId||region.state!=='mapped'||!region.displayFaces?.length)continue;
  const tris=cadTriangles(body.surface,region.displayFaces);if(!tris.length)continue;
  const tree=index(tris);
  for(const loop of loops){
   const p=loop.nodeIds.map(id=>points.get(id));if(!p.every(finite))continue;
   let max=0;
   for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length],mid=a.map((x,j)=>(x+b[j])/2);
    max=Math.max(max,nearest(a,tree),nearest(mid,tree));
   }
   const distanceMm=Math.sqrt(max);
   if(distanceMm<=tol)out.push({loopId:loop.id,id:region.id,role:region.role,state:'corroborated',distanceMm,toleranceMm:tol});
  }
 }
 return out;
}

/** Finite facet membership from reconstructed wall-side nodes and centroid.
 * Only current native inner/outer regions; no automatic pressure assumption. */
export function shellPressureRegionFacets(bundle,body,regions,tol){
 if(!Number.isFinite(tol)||tol<=0||!body?.surface)return [];
 const nodes=new Map(bundle.nodes.map(([id,...p])=>[id,p])),props=new Map(bundle.nodeProperties.map(p=>[p.nodeId,p])),out=[];
 for(const region of regions){
  if(region.target!==bundle.bodyId||region.state!=='mapped'||!['inner','outer'].includes(region.role)||!region.displayFaces?.length)continue;
  const tris=cadTriangles(body.surface,region.displayFaces);if(!tris.length)continue;
  const tree=index(tris),ids=[],side=region.role==='inner'?'innerOffsetMm':'outerOffsetMm';
  const points=new Map([...nodes].map(([id,p])=>[id,p.map((x,i)=>x+props.get(id)[side]*props.get(id).director[i])]));
  for(const [i,tri] of bundle.triangles.entries()){
   const ps=tri.map(id=>points.get(id));if([...ps,center(ps)].every(p=>nearest(p,tree)<=tol*tol))ids.push('facet-'+i);
  }
  out.push({id:region.id,role:region.role,facetIds:ids,toleranceMm:tol,method:'finite reconstructed wall-side samples'});
 }
 return out;
}
