/** Conservative force-only distribution on an arbitrary closed polygon.
 * Tributary lengths weight nonuniform meshes. No inferred drilling moment.
 */
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),scale=(a,s)=>a.map(x=>x*s);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const vector=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const sum=rows=>rows.reduce(add,[0,0,0]);
function solve3(A,b){
 const m=A.map((r,i)=>[...r,b[i]]),size=Math.max(...A.flat().map(Math.abs));
 if(!(size>0))throw Error('Boundary cannot carry a full wrench');
 for(let j=0;j<3;j++){
  let pivot=j;for(let k=j+1;k<3;k++)if(Math.abs(m[k][j])>Math.abs(m[pivot][j]))pivot=k;
  if(Math.abs(m[pivot][j])<=Number.EPSILON*size*32)throw Error('Boundary cannot carry a full wrench');
  [m[j],m[pivot]]=[m[pivot],m[j]];const d=m[j][j];m[j]=m[j].map(x=>x/d);
  for(let k=0;k<3;k++)if(k!==j){const f=m[k][j];m[k]=m[k].map((x,i)=>x-f*m[j][i]);}
 }
 return m.map(r=>r[3]);
}
export function distributeBoundaryWrench(points,reference,force,moment){
 if(!Array.isArray(points)||points.length<3||new Set(points.map(p=>p.id)).size!==points.length||points.some(p=>!vector(p.position))||![reference,force,moment].every(vector))throw Error('Explicit boundary, reference and six finite resultants required');
 const lengths=points.map((p,i)=>Math.hypot(...sub(points[(i+1)%points.length].position,p.position)));
 const perimeter=lengths.reduce((s,x)=>s+x,0);
 if(lengths.some(x=>!(x>0))||!Number.isFinite(perimeter))throw Error('Degenerate boundary edge');
 const weights=lengths.map((x,i)=>(x+lengths[(i+lengths.length-1)%lengths.length])/(2*perimeter));
 const origin=points[0].position,center=add(origin,sum(points.map((p,i)=>scale(sub(p.position,origin),weights[i]))));
 const r=points.map(p=>sub(p.position,center)),L=Math.max(...r.map(p=>Math.hypot(...p)));
 if(!(L>0))throw Error('Degenerate boundary');
 const q=r.map(p=>scale(p,1/L)),J=[0,1,2].map(i=>[0,1,2].map(j=>q.reduce((s,p,k)=>s+weights[k]*((i===j?dot(p,p):0)-p[i]*p[j]),0)));
 const atCenter=sub(moment,cross(sub(center,reference),force)),lambda=solve3(J,scale(atCenter,1/L));
 const nodal=points.map((p,i)=>({id:p.id,force:scale(add(force,cross(lambda,q[i])),weights[i])}));
 const appliedForce=sum(nodal.map(n=>n.force)),appliedMoment=sum(nodal.map((n,i)=>cross(sub(points[i].position,reference),n.force)));
 return {nodal,reference,requestedForce:force,requestedMoment:moment,appliedForce,appliedMoment,forceResidual:sub(appliedForce,force),momentResidual:sub(appliedMoment,moment),method:'tributary-length weighted minimum-norm force couples'};
}
