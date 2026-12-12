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
 const pane=make('section'),scroll=make('div'),table=make('table'),scope=make('p'),status=make('p'),head=table.createTHead().insertRow(),body=table.createTBody();
 const title=make('strong','Compare imported mesh densities');
 pane.setAttribute('aria-label','Compare imported mesh densities');pane.hidden=true;
 scroll.className='wrc-comparison-scroll';scroll.append(table);pane.className='wrc-comparison';
 for(const label of ['Target size','TET4 count','Bodies matched','Support faces / nodes','Pressure faces / nodes','Largest sampled gap','Import status']){
  const th=make('th',label);th.scope='col';head.append(th);
 }
 status.setAttribute('role','status');
 pane.append(title,scope,status,scroll,make('p','Physical correspondence checks only. No loads applied, stress convergence, or solver readiness established.'));
 host.append(pane);
 let key=null;const rows=new Map();
 function clear(){rows.clear();key=null;pane.hidden=true;status.textContent='';delete pane.dataset.auditState;body.replaceChildren();}
 function showState(state,current=null){
  if(!rows.size)return;
  pane.dataset.auditState=state;
  status.textContent={
   current:'Current audit is marked below. Other rows are earlier imports.',
   pending:'Current import or re-audit is pending. All rows below are earlier audits.',
   warning:'Current import or re-audit could not be verified. All rows below are earlier audits.',
   outside:'The current audit is not part of this density comparison. All rows below are earlier audits.',
  }[state];
  for(const tr of body.rows){
   const active=state==='current'&&Number(tr.dataset.meshDensity)===current;
   if(active)tr.setAttribute('aria-current','true');else tr.removeAttribute('aria-current');
   tr.lastElementChild.textContent=active?'Current audit':'Earlier audit';
  }
 }
 function add({bundle,review,tolerances}){
  if(bundle.schema!=='local-stress-mesh-handoff/1'||!review.currentSource||
    !/^[0-9a-f]{64}$/i.test(bundle.sourcePacketSha256??'')||
    !Number.isSafeInteger(bundle.densityIndex)||bundle.densityIndex<0){showState('outside');return;}
  const next=JSON.stringify([bundle.sourcePacketSha256,bundle.assemblyId,review.bodyIds,tolerances]);
  if(key!==next){clear();key=next;}
  rows.set(bundle.densityIndex,summarize(bundle,review));
  scope.textContent='Same recorded source packet, assembly and audit tolerances. Imported densities: '+rows.size+'.';
  body.replaceChildren(...[...rows].sort(([a],[b])=>a-b).map(([index,fields])=>{
   const tr=make('tr');tr.dataset.meshDensity=String(index);for(const value of fields)tr.append(make('td',value));tr.append(make('td'));return tr;
  }));
  pane.hidden=false;
  showState('current',bundle.densityIndex);
 }
 return {clear,add,showState};
}
