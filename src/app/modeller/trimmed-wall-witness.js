/** A normal reconstruction may leave a solid at a finite midsurface cut.
 * Corroborate the termination against an actual CAD triangle, not a relaxed
 * wall distance. This is a finite cut witness, not exact wall coverage. */
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const finite=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
export function trimmedWallWitness({point,inner,outer,innerDistanceMm,outerDistanceMm,boundary},triangles,toleranceMm){
 if(!boundary||![point,inner,outer].every(finite)||![innerDistanceMm,outerDistanceMm,toleranceMm].every(Number.isFinite)||toleranceMm<=0||innerDistanceMm<0||outerDistanceMm<0)return null;
 const innerMiss=innerDistanceMm>toleranceMm,outerMiss=outerDistanceMm>toleranceMm;
 if(innerMiss===outerMiss)return null;
 const v=sub(outer,inner);
 for(const tri of triangles){
  if(!Array.isArray(tri)||tri.length!==3||!tri.every(finite))continue;
  const [a,b,c]=tri,ab=sub(b,a),ac=sub(c,a),n=cross(ab,ac),nn=dot(n,n),den=dot(v,n);
  if(!(nn>0)||Math.abs(den)<=Number.EPSILON*Math.sqrt(nn)*Math.hypot(...v))continue;
  const t=dot(sub(a,inner),n)/den;
  if(!(t>0&&t<1))continue;
  const q=inner.map((x,i)=>x+t*v[i]),d=Math.hypot(...sub(q,point));
  if(d>toleranceMm)continue;
  const aq=sub(q,a),u=dot(cross(aq,ac),n)/nn,w=dot(cross(ab,aq),n)/nn;
  if(u< -Number.EPSILON*16||w< -Number.EPSILON*16||u+w>1+Number.EPSILON*16)continue;
  return {side:innerMiss?'inner':'outer',intersection:q,referenceDistanceMm:d,triangle:tri.map(p=>[...p])};
 }
 return null;
}
