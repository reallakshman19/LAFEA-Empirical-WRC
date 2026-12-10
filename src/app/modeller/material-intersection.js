/** Positive-interior intersection of linear tetrahedra using the separating-axis theorem.
 * Length tolerance is explicit. Touching faces/edges/points are not positive material overlap.
 * AABB hierarchy rejects distant element pairs before the convex narrow phase.
 * Reports first witness, not an overlap volume or a nonlinear element proof. */
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const edges=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
const faces=[[0,1,2],[0,1,3],[0,2,3],[1,2,3]];
const axisExtent=(p,axis)=>{const x=p.map(v=>dot(v,axis));return [Math.min(...x),Math.max(...x)];};
function separates(a,b,axis,tol){
 const n=Math.hypot(...axis);if(!(n>0)||!Number.isFinite(n))return false;
 const unit=axis.map(x=>x/n),[al,ah]=axisExtent(a,unit),[bl,bh]=axisExtent(b,unit);
 return Math.min(ah,bh)-Math.max(al,bl)<=tol;
}
export function positiveTetIntersection(a,b,tol){
 if(!Number.isFinite(tol)||tol<=0)throw Error('Explicit positive overlap tolerance required');
 // Rebase to reduce cancellation with large absolute coordinates.
 const origin=a[0];a=a.map(p=>sub(p,origin));b=b.map(p=>sub(p,origin));
 for(const p of [a,b])for(const [i,j,k] of faces)if(separates(a,b,cross(sub(p[j],p[i]),sub(p[k],p[i])),tol))return false;
 for(const [i,j] of edges)for(const [k,l] of edges)if(separates(a,b,cross(sub(a[j],a[i]),sub(b[l],b[k])),tol))return false;
 return true;
}
function box(points){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const p of points)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i]);}
 return {lo,hi};
}
const intersects=(a,b,tol)=>a.lo.every((x,i)=>Math.min(a.hi[i],b.hi[i])-Math.max(x,b.lo[i])>tol);
function tree(rows){
 const bounds=box(rows.flatMap(r=>[r.lo,r.hi]));
 if(rows.length<=8)return {...bounds,rows,count:rows.length};
 let axis=0;for(let i=1;i<3;i++)if(bounds.hi[i]-bounds.lo[i]>bounds.hi[axis]-bounds.lo[axis])axis=i;
 rows.sort((a,b)=>(a.lo[axis]+a.hi[axis])-(b.lo[axis]+b.hi[axis]));
 const mid=rows.length>>1;
 return {...bounds,left:tree(rows.slice(0,mid)),right:tree(rows.slice(mid)),count:rows.length};
}
export function auditMaterialIntersection(meshes,toleranceMm){
 if(!Number.isFinite(toleranceMm)||toleranceMm<=0)return {state:'unavailable',reason:'Configure explicit positive material-overlap tolerance in mm'};
 const rows=[];
 for(const m of meshes){
  const nodes=new Map(m.nodes.map(([id,...p])=>[id,p]));
  for(const [elementIndex,ids] of m.tetrahedra.entries()){
   const points=ids.map(id=>nodes.get(id));
   if(points.length!==4||points.some(p=>p?.length!==3||!p.every(Number.isFinite)))throw Error('Invalid tetrahedron for overlap check');
   rows.push({bodyId:m.bodyId,elementIndex,points,...box(points),index:rows.length});
  }
 }
 if(!rows.length)return {state:'unavailable',reason:'No audited tetrahedra'};
 const root=tree(rows);let candidates=0,visited=0;
 function pair(a,b){
  visited++;if(!intersects(a,b,toleranceMm))return null;
  if(a.rows&&b.rows){
   for(const x of a.rows)for(const y of b.rows){
    if(x.index===y.index||(a===b&&x.index>y.index)||!intersects(x,y,toleranceMm))continue;
    candidates++;
    if(positiveTetIntersection(x.points,y.points,toleranceMm))return {a:{bodyId:x.bodyId,elementIndex:x.elementIndex},b:{bodyId:y.bodyId,elementIndex:y.elementIndex}};
   }
   return null;
  }
  if(a===b)return pair(a.left,a.left)||pair(a.left,a.right)||pair(a.right,a.right);
  if(!a.rows&&(b.rows||a.count>=b.count))return pair(a.left,b)||pair(a.right,b);
  return pair(a,b.left)||pair(a,b.right);
 }
 const witness=pair(root,root);
 return {state:witness?'overlap-detected':'no-positive-intersection-detected',witness,toleranceMm,elementCount:rows.length,candidatePairs:candidates,visitedBoxes:visited,method:'AABB hierarchy and convex tetrahedral separating axes',limitation:'Linear tetrahedra only; penetration below selected projected length allowance is not resolved; no intersection-volume calculation'};
}
