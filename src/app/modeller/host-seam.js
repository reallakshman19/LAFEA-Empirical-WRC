/** Parametric seam placement only; does not certify clearance or physical geometry. */
const wrap=a=>((a%360)+360)%360;
export function clearanceSeam(bores,innerRadius){
  if(!(innerRadius>0))return null;
  const arcs=bores.filter(b=>Number.isFinite(b.azimuth)&&b.radius>0).map(b=>({a:wrap(b.azimuth),w:Math.asin(Math.min(1,b.radius/innerRadius))*180/Math.PI}));
  if(!arcs.length)return null;
  const edges=arcs.flatMap(b=>[wrap(b.a-b.w),wrap(b.a+b.w)]).sort((a,b)=>a-b);
  let best=null;
  for(let i=0;i<edges.length;i++){
    const next=i===edges.length-1?edges[0]+360:edges[i+1],angle=wrap((edges[i]+next)/2);
    const clearance=Math.min(...arcs.map(b=>Math.abs(wrap(angle-b.a+180)-180)-b.w));
    if(!best||clearance>best.clearance)best={angle,clearance};
  }
  return best;
}
export function hostSeamPlan(document,values){
  const byId=new Map(document.features.map(f=>[f.id,f])),byHost=new Map();
  for(const f of document.features){
    if(f.op!=='subtract')continue;
    const p=byId.get(f.inputs[1]),tool=byId.get(p?.inputs[0]),host=values.get(p?.inputs[1]);
    if(p?.op!=='place-on-surface'||tool?.op!=='solid-cylinder'||host?.kind!=='annular-sweep'||host.path.kind!=='line-path')continue;
    let root=f.inputs[0];while(byId.get(root)?.op==='subtract')root=byId.get(root).inputs[0];
    if(root!==p.inputs[1])continue;
    const items=byHost.get(root)??[];items.push({azimuth:p.params.azimuth,radius:tool.params.radius});byHost.set(root,items);
  }
  return new Map([...byHost].map(([id,bores])=>[id,clearanceSeam(bores,values.get(id).section.inner)]));
}
