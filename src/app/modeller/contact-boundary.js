/** Topological incidence and sampled endpoint closure; not structural connectivity. */
export function boundaryContact(faces,tolerance){
  const fail=reason=>({ok:false,reason});
  if(!Number.isFinite(tolerance)||tolerance<=0||!faces.length)return fail('No valid contact patch or tolerance');
  if(new Set(faces.map(f=>f.id)).size!==faces.length)return fail('Duplicate contact patch');
  const edges=new Map(),dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  let area=0;
  for(const face of faces){
    if(!Number.isFinite(face.area)||face.area<=0||!Array.isArray(face.edges))return fail('Invalid contact patch');
    area+=face.area;const ids=new Set();
    for(const edge of face.edges){
      if(ids.has(edge.id))continue;ids.add(edge.id);
      if(!Number.isFinite(edge.length)||edge.length<=0||!Array.isArray(edge.points)||edge.points.length<3||!edge.points.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))return fail('Invalid contact edge');
      const prior=edges.get(edge.id);
      if(prior){prior.count++;if(prior.count>2||Math.abs(prior.edge.length-edge.length)>tolerance)return fail('Nonmanifold or inconsistent shared edge');}
      else edges.set(edge.id,{edge,count:1});
    }
  }
  const boundary=[...edges.values()].filter(e=>e.count===1).map(e=>e.edge);
  if(!boundary.length)return fail('No exterior boundary edges');
  for(let i=0;i<boundary.length;i++)for(let j=i+1;j<boundary.length;j++){
    const a=boundary[i],b=boundary[j];if(a.points.length!==b.points.length||Math.abs(a.length-b.length)>tolerance)continue;
    if(a.points.every((p,k)=>dist(p,b.points[k])<=tolerance)||a.points.every((p,k)=>dist(p,b.points[b.points.length-1-k])<=tolerance))return fail('Coincident distinct boundary edges');
  }
  const nodes=[];
  const node=p=>{const matches=nodes.map((n,i)=>dist(p,n.p)<=tolerance?i:-1).filter(i=>i>=0);if(matches.length>1)return -1;if(matches.length)return matches[0];nodes.push({p,links:[]});return nodes.length-1;};
  for(const e of boundary){
    const a=node(e.points[0]),b=node(e.points[e.points.length-1]);
    if(a<0||b<0)return fail('Ambiguous boundary vertex association');
    nodes[a].links.push(b);nodes[b].links.push(a);
  }
  if(nodes.some(n=>n.links.length!==2))return fail('Boundary is open or branches');
  let loops=0;const visited=new Set();
  for(let i=0;i<nodes.length;i++){if(visited.has(i))continue;loops++;const queue=[i];visited.add(i);for(let j=0;j<queue.length;j++)for(const next of nodes[queue[j]].links)if(!visited.has(next)){visited.add(next);queue.push(next);}}
  return {ok:true,area,traceLength:boundary.reduce((s,e)=>s+e.length,0),innerLength:null,faceCount:faces.length,edgeCount:boundary.length,loops,traceKind:'boundary-total'};
}
