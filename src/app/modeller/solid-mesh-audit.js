/** Independent linear tetrahedral connectivity and physical boundary audit.
 * Uses actual mesh nodes/connectivity, not CAD tessellation or mesher quality claims. */
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const faceKey=ids=>[...ids].sort((a,b)=>a-b).join(':');
export function auditSolidMesh(mesh,{volumeRelativeTolerance,areaRelativeTolerance}){
  if(![volumeRelativeTolerance,areaRelativeTolerance].every(x=>Number.isFinite(x)&&x>0))throw Error('Explicit positive audit tolerances required');
  const nodes=new Map(mesh.nodes.map(([id,...p])=>[id,p]));
  if(nodes.size!==mesh.nodes.length||[...nodes].some(([id,p])=>!Number.isSafeInteger(id)||p.length!==3||!p.every(Number.isFinite)))throw Error('Invalid or duplicate mesh node');
  const coords=(ids,n)=>{if(ids.length!==n||new Set(ids).size!==n||ids.some(id=>!nodes.has(id)))throw Error('Invalid element node connectivity');return ids.map(id=>nodes.get(id));};
  const faces=new Map(),tetKeys=new Set(),physicalTetKeys=new Set();let volume=0,minJacobian=Infinity;const firstMoment=[0,0,0];
  if(!mesh.tetrahedra.length)throw Error('No volume elements');
  for(const ids of mesh.tetrahedra){
    const [a,b,c,d]=coords(ids,4),key=faceKey(ids);
    if(tetKeys.has(key))throw Error('Duplicate tetrahedron');tetKeys.add(key);
    const physicalKey=[a,b,c,d].map(p=>p.join(',')).sort().join(';');
    if(physicalTetKeys.has(physicalKey))throw Error('Coincident tetrahedral material with distinct node IDs');physicalTetKeys.add(physicalKey);
    const jac=dot(sub(b,a),cross(sub(c,a),sub(d,a)));
    if(!Number.isFinite(jac)||jac<=0)throw Error('Inverted or degenerate tetrahedron');
    volume+=jac/6;minJacobian=Math.min(minJacobian,jac);
    for(let i=0;i<3;i++)firstMoment[i]+=(a[i]+b[i]+c[i]+d[i])*jac/24;
    for(const omit of [0,1,2,3]){const key=faceKey(ids.filter((_,i)=>i!==omit)),count=(faces.get(key)??0)+1;if(count>2)throw Error('Nonmanifold tetrahedral face');faces.set(key,count);}
  }
  const exterior=new Set([...faces].filter(([,n])=>n===1).map(([k])=>k)),boundary=new Map();
  for(const ids of mesh.boundaryTriangles){
    const [a,b,c]=coords(ids,3),key=faceKey(ids);
    if(!exterior.has(key)||boundary.has(key))throw Error('Boundary triangle is not a unique exterior tetrahedral face');
    const area=Math.hypot(...cross(sub(b,a),sub(c,a)))/2;
    if(!Number.isFinite(area)||area<=0)throw Error('Degenerate boundary triangle');boundary.set(key,area);
  }
  if(boundary.size!==exterior.size)throw Error('Incomplete exterior boundary');
  const relative=(actual,reference)=>{if(!Number.isFinite(reference)||reference<=0)throw Error('Invalid CAD reference measure');return Math.abs(actual-reference)/reference;};
  const volumeError=relative(volume,mesh.referenceVolumeMm3);
  if(volumeError>volumeRelativeTolerance)throw Error('Mesh volume differs from CAD reference');
  const seen=new Set(),regions=[];
  for(const r of mesh.regions){
    if(seen.has(r.id)||r.target!==mesh.bodyId)throw Error('Invalid physical region ownership');seen.add(r.id);
    if(r.state!=='mapped'){regions.push({id:r.id,state:r.state,reason:r.reason});continue;}
    const unique=new Set();let area=0;
    for(const ids of r.triangles){
      coords(ids,3);const key=faceKey(ids);
      if(!boundary.has(key)||unique.has(key))throw Error('Physical region triangle is not a unique body boundary face');
      unique.add(key);area+=boundary.get(key);
    }
    const areaError=relative(area,r.referenceAreaMm2);
    if(!unique.size||areaError>areaRelativeTolerance)throw Error('Mesh region area differs from CAD reference');
    regions.push({id:r.id,state:'mapped',triangles:unique.size,areaMm2:area,relativeAreaError:areaError});
  }
  return {bodyId:mesh.bodyId,meshSizeMm:mesh.meshSizeMm,nodes:nodes.size,tetrahedra:mesh.tetrahedra.length,boundaryTriangles:boundary.size,volumeMm3:volume,centroidMm:firstMoment.map(x=>x/volume),relativeVolumeError:volumeError,minJacobian,regions};
}
