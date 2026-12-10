/** Audit explicit shared global-node topology; never merge independent body-local IDs. */
const key=ids=>[...ids].sort((a,b)=>a-b).join(':');
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function bodyFaces(mesh){
 const nodes=new Map(mesh.nodes.map(([id,...p])=>[id,p])),faces=new Map();
 for(const tet of mesh.tetrahedra)for(let i=0;i<4;i++){
  const ids=tet.filter((_,j)=>j!==i),k=key(ids),old=faces.get(k);
  if(old){old.count++;continue;}
  faces.set(k,{ids,opposite:tet[i],count:1});
 }
 return {nodes,faces:new Map([...faces].filter(([,f])=>f.count===1))};
}
export function auditSharedInterface(bundle,{areaRelativeTolerance,coordinateToleranceMm}){
 if(bundle.nodeIdentity!=='assembly-global'||bundle.meshes.length!==2||!Array.isArray(bundle.interfaces)||bundle.interfaces.length!==1)throw Error('Explicit two-body global-node interface required');
 if(![areaRelativeTolerance,coordinateToleranceMm].every(x=>Number.isFinite(x)&&x>0))throw Error('Explicit interface audit tolerances required');
 const [a,b]=bundle.meshes,rec=bundle.interfaces[0];
 if(a.bodyId===b.bodyId||!Array.isArray(rec.bodyIds)||rec.bodyIds.length!==2||!rec.bodyIds.includes(a.bodyId)||!rec.bodyIds.includes(b.bodyId))throw Error('Interface body ownership differs');
 const A=bodyFaces(a),B=bodyFaces(b),shared=[...A.faces.keys()].filter(k=>B.faces.has(k)),declared=new Set(rec.triangles.map(key));
 if(!shared.length||declared.size!==rec.triangles.length||shared.length!==declared.size||shared.some(k=>!declared.has(k)))throw Error('Declared interface does not equal shared exterior triangle set');
 let area=0;const nodeIds=new Set();
 for(const k of shared){
  const f=A.faces.get(k),g=B.faces.get(k);
  for(const id of f.ids){
   const p=A.nodes.get(id),q=B.nodes.get(id);
   if(!p||!q||Math.hypot(...sub(p,q))>coordinateToleranceMm)throw Error('Global interface node coordinates differ');
   nodeIds.add(id);
  }
  const [p,q,r]=f.ids.map(id=>A.nodes.get(id)),normal=cross(sub(q,p),sub(r,p));
  const da=dot(normal,sub(A.nodes.get(f.opposite),p)),db=dot(normal,sub(B.nodes.get(g.opposite),p));
  if(!Number.isFinite(da*db)||da*db>=0)throw Error('Interface volume elements are not on opposite sides');
  area+=Math.hypot(...normal)/2;
 }
 if(!Number.isFinite(rec.referenceAreaMm2)||rec.referenceAreaMm2<=0||Math.abs(area-rec.referenceAreaMm2)/rec.referenceAreaMm2>areaRelativeTolerance)throw Error('Shared interface area differs from CAD reference');
 return {state:'conformal-geometry',bodyIds:rec.bodyIds,triangles:shared.length,nodes:nodeIds.size,areaMm2:area,referenceAreaMm2:rec.referenceAreaMm2,structuralCoupling:'not-verified'};
}
