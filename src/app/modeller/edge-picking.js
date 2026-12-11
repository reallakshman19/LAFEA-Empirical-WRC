/** Native edge groups use vertex offsets; hashes are session-only joins. */
export function nativeEdges(mesh,edges){
  const fail=warning=>({groups:[],lines:[],warning});
  if(!Array.isArray(mesh.lines)||mesh.lines.length%6||!mesh.lines.every(Number.isFinite)||!Array.isArray(mesh.edgeGroups))return fail('Invalid native edge tessellation');
  const byId=new Map();
  for(const e of edges){if(!Number.isSafeInteger(e.edgeId)||byId.has(e.edgeId))return fail('Ambiguous native edge identity');if(!Number.isFinite(e.length)||e.length<0)return fail('Invalid edge length');byId.set(e.edgeId,e);}
  let next=0;const groups=[],seen=new Set();
  for(const g of mesh.edgeGroups){
    if(!Number.isSafeInteger(g.start)||!Number.isSafeInteger(g.count)||g.start!==next||g.count<0||g.count%2||g.start+g.count>mesh.lines.length/3||seen.has(g.edgeId)||!byId.has(g.edgeId))return fail('Invalid native edge ownership');
    next+=g.count;seen.add(g.edgeId);
    const edge=byId.get(g.edgeId);
    if(g.count>0&&edge.length>0)groups.push({...g,type:edge.type,length:edge.length});
  }
  if(next!==mesh.lines.length/3)return fail('Incomplete native edge coverage');
  return {groups,lines:mesh.lines,warning:''};
}

export function currentEdge(pick,key,groups){
  if(!pick||pick.key!==key||!Array.isArray(groups))return null;
  const g=groups.find(e=>e.edgeId===pick.edgeId&&e.start===pick.start&&e.count===pick.count);
  return g?{...g,key}:null;
}
