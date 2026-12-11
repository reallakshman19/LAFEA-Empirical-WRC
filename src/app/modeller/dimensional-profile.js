/** Explicit anchored projection; not a complete CAD constraint solver. */
export function solvePolygonDimensions(points,constraints,tolerance,maxIterations){
  if(!Array.isArray(points)||points.length<3||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))throw Error('Explicit finite seed polygon required');
  if(!Array.isArray(constraints)||!constraints.length||!Number.isFinite(tolerance)||tolerance<=0||!Number.isSafeInteger(maxIterations)||maxIterations<1)throw Error('Explicit constraints, positive tolerance and iteration limit required');
  const q=points.map(p=>p.slice()),anchors=new Map(),pairs=[];
  const index=i=>Number.isSafeInteger(i)&&i>=0&&i<q.length;
  for(const c of constraints){
    if(!c||!index(c.a))throw Error('Invalid constraint vertex index');
    if(c.kind==='fixed'){
      if(![c.x,c.y].every(Number.isFinite)||anchors.has(c.a))throw Error('Each fixed vertex requires unique explicit coordinates');
      anchors.set(c.a,[c.x,c.y]);q[c.a]=[c.x,c.y];continue;
    }
    if(!index(c.b)||c.a===c.b||!['horizontal','vertical','distance','coincident'].includes(c.kind))throw Error('Invalid pair constraint');
    if(c.kind==='distance'&&(!Number.isFinite(c.value)||c.value<=0))throw Error('Positive explicit distance required');
    pairs.push(c);
  }
  if(!anchors.size)throw Error('At least one explicit fixed vertex is needed to control rigid translation');
  const residual=c=>{const a=q[c.a],b=q[c.b],dx=b[0]-a[0],dy=b[1]-a[1];return c.kind==='horizontal'?Math.abs(dy):c.kind==='vertical'?Math.abs(dx):c.kind==='distance'?Math.abs(Math.hypot(dx,dy)-c.value):Math.hypot(dx,dy);};
  let iterations=0,maxResidual=Math.max(0,...pairs.map(residual));
  while(maxResidual>tolerance&&iterations<maxIterations){
    for(const c of pairs){
      const a=q[c.a],b=q[c.b],dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
      let x=0,y=0;
      if(c.kind==='horizontal')y=dy;
      else if(c.kind==='vertical')x=dx;
      else if(c.kind==='coincident'){x=dx;y=dy;}
      else if(d>0){const factor=(d-c.value)/d;x=dx*factor;y=dy*factor;}
      const wa=anchors.has(c.a)?0:1,wb=anchors.has(c.b)?0:1,w=wa+wb;
      if(w){a[0]+=x*wa/w;a[1]+=y*wa/w;b[0]-=x*wb/w;b[1]-=y*wb/w;}
    }
    iterations++;maxResidual=Math.max(0,...pairs.map(residual));
    if(!Number.isFinite(maxResidual))break;
  }
  return {points:q,iterations,maxResidual,converged:Number.isFinite(maxResidual)&&maxResidual<=tolerance};
}
