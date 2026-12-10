/** Advisory explicit dimensions; not a constraint solver. */
export function profileCheck(p,inputs){
  const v=inputs[0];
  if(inputs.length!==1||v?.kind!=='solid-recipe'||!['polygon-extrude','polygon-revolve','sector-extrude'].includes(v.op))throw Error('Select a polygon or sector profile');
  if(!Number.isFinite(p.tolerance)||p.tolerance<=0)throw Error('Explicit positive residual tolerance required');
  let list;try{list=JSON.parse(p.checks);}catch{throw Error('Enter a JSON array of constraint checks');}
  if(!Array.isArray(list)||!list.length)throw Error('Enter at least one constraint check');
  const results=list.map(c=>{
    if(!c||typeof c!=='object')throw Error('Invalid constraint record');
    let residual;
    if(c.kind==='radius'){
      if(v.op!=='sector-extrude'||!Number.isFinite(c.value)||c.value<=0)throw Error('Radius check requires a circular sector and positive radius');
      residual=Math.abs(Math.hypot(...v.params.points[0])-c.value);
    }else{
      if(v.op==='sector-extrude')throw Error('Vertex constraints require a polygon profile');
      const pts=v.params.points;
      if(!Number.isSafeInteger(c.a)||!Number.isSafeInteger(c.b)||c.a<0||c.b<0||c.a>=pts.length||c.b>=pts.length||c.a===c.b)throw Error('Constraint vertex indices must be distinct and in range (zero based)');
      const a=pts[c.a],b=pts[c.b],dx=b[0]-a[0],dy=b[1]-a[1],dist=Math.hypot(dx,dy);
      if(c.kind==='horizontal')residual=Math.abs(dy);
      else if(c.kind==='vertical')residual=Math.abs(dx);
      else if(c.kind==='coincident')residual=dist;
      else if(c.kind==='distance'&&Number.isFinite(c.value)&&c.value>0)residual=Math.abs(dist-c.value);
      else throw Error('Unsupported constraint or invalid target dimension');
    }
    return {kind:c.kind,residual,satisfied:residual<=p.tolerance};
  });
  return {kind:'profile-check',tolerance:p.tolerance,results,satisfied:results.every(r=>r.satisfied)};
}
