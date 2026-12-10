/** Dimensionless triangle mean ratio: 1 equilateral, 0 collapsed. */
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function triangleMeanRatio(a,b,c){
 const ab=sub(b,a),ac=sub(c,a),bc=sub(c,b),den=dot(ab,ab)+dot(ac,ac)+dot(bc,bc);
 return den>0?Math.min(1,2*Math.sqrt(3)*Math.hypot(...cross(ab,ac))/den):0;
}
export function meshTriangleQuality(mesh){
 const nodes=new Map(mesh.nodes.map(([id,...p])=>[id,p]));
 return mesh.boundaryTriangles.map(tri=>tri.length===3&&tri.every(id=>nodes.has(id))?triangleMeanRatio(...tri.map(id=>nodes.get(id))):null);
}
