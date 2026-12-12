function summarize(bundle,review){
 const bodies=review.bodyIds.map(id=>review.results.find(r=>r.id===id)),meshes=new Map(bundle.meshes.map(m=>[m.bodyId,m]));
 const sizes=review.bodyIds.map(id=>meshes.get(id)?.meshSizeMm);
 const target=sizes.every(n=>Number.isFinite(n)&&n>0)?
  [...new Set(sizes)].map(n=>n+' mm').join(', '):'Not fully recorded';
 const complete=bodies.every(b=>b?.state==='audited');
 const conform=bodies.filter(b=>b?.bound&&b.correspondence?.state==='corroborated');
 const faces={support:new Set(),pressure:new Set()},nodes={support:new Set(),pressure:new Set()};
 for(const b of conform){
  const regions=new Set(b.correspondence.regions.filter(r=>r.state==='corroborated').map(r=>r.id));
  const mesh=meshes.get(b.id);
  if(!Array.isArray(mesh.boundaryConditions))continue;
  const mapped=new Map(mesh.regions.filter(r=>regions.has(r.id)).map(r=>[r.id,new Set(r.triangles.flat())]));
  for(const bc of mesh.boundaryConditions){
   const face=mapped.get(bc?.regionId);if(!face)continue;
   for(const [kind,entries] of [['support',bc.constraints],['pressure',bc.forces]]){
    if(!Array.isArray(entries)||!entries.length||entries.some(item=>!face.has(item?.nodeId)))continue;
    faces[kind].add(JSON.stringify([b.id,bc.regionId]));
    for(const item of entries)nodes[kind].add(JSON.stringify([b.id,item.nodeId]));
   }
  }
 }
 const distances=bodies.flatMap(b=>[b?.correspondence?.surface?.maxDistanceMm,...(b?.correspondence?.regions??[]).map(r=>r.maxDistanceMm)]).filter(Number.isFinite);
 return [target,complete?String(bodies.reduce((sum,b)=>sum+b.audit.tetrahedra,0)):'Incomplete',
  conform.length+'/'+bodies.length,
  faces.support.size+' / '+nodes.support.size,faces.pressure.size+' / '+nodes.pressure.size,
  distances.length?distances.reduce((a,b)=>Math.max(a,b)).toPrecision(5)+' mm'+(bodies.some(b=>!Number.isFinite(b?.correspondence?.surface?.maxDistanceMm))?' (partial)':''):'Not measured'];
}
export function mountMeshDensityComparison(host){
 const make=(tag,label)=>Object.assign(host.ownerDocument.createElement(tag),{textContent:label??''});
 const pane=make('section'),scroll=make('div'),table=make('table'),scope=make('p'),head=table.createTHead().insertRow(),body=table.createTBody();
 const title=make('strong','Compare imported mesh densities');
 pane.setAttribute('aria-label','Compare imported mesh densities');pane.hidden=true;
 scroll.className='wrc-comparison-scroll';scroll.append(table);pane.className='wrc-comparison';
 for(const label of ['Target size','TET4 count','Bodies matched','Support faces / nodes','Pressure faces / nodes','Largest sampled gap']){
  const th=make('th',label);th.scope='col';head.append(th);
 }
 pane.append(title,scope,scroll,make('p','Physical correspondence checks only. No loads applied, stress convergence, or solver readiness established.'));
 host.append(pane);
 let key=null;const rows=new Map();
 function clear(){rows.clear();key=null;pane.hidden=true;body.replaceChildren();}
 function add({bundle,review,tolerances}){
  if(bundle.schema!=='local-stress-mesh-handoff/1'||!review.currentSource||
    !/^[0-9a-f]{64}$/i.test(bundle.sourcePacketSha256??'')||
    !Number.isSafeInteger(bundle.densityIndex)||bundle.densityIndex<0){clear();return;}
  const next=JSON.stringify([bundle.sourcePacketSha256,bundle.assemblyId,review.bodyIds,tolerances]);
  if(key!==next){clear();key=next;}
  rows.set(bundle.densityIndex,summarize(bundle,review));
  scope.textContent='Same recorded source packet, assembly and audit tolerances. Imported densities: '+rows.size+'.';
  body.replaceChildren(...[...rows].sort(([a],[b])=>a-b).map(([index,fields])=>{
   const tr=make('tr');tr.dataset.meshDensity=String(index);for(const value of fields)tr.append(make('td',value));return tr;
  }));
  pane.hidden=false;
 }
 return {clear,add};
}
