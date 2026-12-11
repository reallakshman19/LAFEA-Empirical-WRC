import {workplane} from './workplane.js';
import {restoreDocument} from './document.js';
/** Native interchange. The producer's actual contract is local-stress/1;
 * do not reproject world-space operands into a guessed shell coordinate frame. */
export function openExchange(text){
  const packet=JSON.parse(text);
  if(packet.schema==='local-stress-engineering/1'){
    const u=packet.units;
    if(!u||u.length!=='mm'||u.force!=='N'||u.stress!=='MPa'||u.moment!=='N mm')throw Error('Engineering packet units differ from the native mm/N/MPa contract.');
    if(packet.source?.revision!==packet.revision)throw Error('Engineering packet and editable source revisions differ.');
    return restoreDocument(JSON.stringify(packet.source));
  }
  return restoreDocument(text);
}
const members=['ox','oy','oz','ux','uy','uz','nx','ny','nz'];
const surfaceKeys=['station','azimuth','offset','inclination','roll'];
const originKeys=op=>op==='place-in-frame'?members:surfaceKeys;
const frameParams=f=>Object.fromEntries(members.map(k=>[k,f.params[k]]));
/** Recognize the DXF export's source-backed named chain, not a nearby cutter. */
export function importedNozzleLinks(features){
  const by=new Map(features.map(f=>[f.id,f])),out=[];
  const root=id=>{const seen=new Set();while(by.get(id)?.op==='subtract'&&!seen.has(id)){seen.add(id);id=by.get(id).inputs[0];}return id;};
  for(const trim of features){
    if(trim.op!=='trim-exterior'||!trim.id.endsWith(':saddle'))continue;
    const p=trim.id.slice(0,-7),placed=by.get(trim.inputs[0]),host=by.get(trim.inputs[1]),tube=by.get(placed?.inputs[0]);
    const section=by.get(tube?.inputs[0]),path=by.get(tube?.inputs[1]),cut=by.get(p+':opening'),cutter=by.get(cut?.inputs[1]),bore=by.get(cutter?.inputs[0]),world=by.get(p+':world');
    const src=section?.params.dxFSource,wsrc=world?.params.dxFSource;
    if(!src||src.type!=='NOZZLE'||!src.componentId||src.componentId!==wsrc?.componentId||wsrc.type!=='NOZZLE')continue;
    if(!host||tube?.op!=='sweep-annulus'||section?.op!=='annulus'||path?.op!=='line-path'||cut?.op!=='subtract'||root(cut.id)!==host.id||bore?.op!=='solid-cylinder'||world?.op!=='place-in-frame'||world.inputs[0]!==trim.id||placed.id!==p+':placed'||cutter.id!==p+':cutter'||!['place-in-frame','place-on-surface'].includes(placed.op)||placed.op!==cutter.op)continue;
    if(placed.op==='place-on-surface'&&(placed.inputs[1]!==host.id||cutter.inputs[1]!==host.id))continue;
    if(placed.op==='place-in-frame'&&(placed.inputs.length!==1||cutter.inputs.length!==1))continue;
    const sameFrame=originKeys(placed.op).every(k=>Number.isFinite(placed.params[k])&&placed.params[k]===cutter.params[k]);
    const sameDimensions=path.params.length===bore.params.length&&Math.abs(section.params.outerRadius-section.params.thickness-bore.params.radius)<1e-9;
    const hosts=features.filter(f=>f.op==='place-in-frame'&&f.params.dxFSource?.type==='EQUIPMENT-SHELL'&&root(f.inputs[0])===host.id);
    const hostWorld=hosts.length===1?hosts[0]:null;
    const sameWorld=hostWorld&&members.every(k=>world.params[k]===hostWorld.params[k]);
    out.push({trim,placed,host,tube,section,path,cut,cutter,bore,world,hostWorld,source:src,consistent:sameFrame&&sameDimensions,worldConsistent:!!sameWorld});
  }
  return out;
}
export function patchImportedFrameLinks(doc,prior,feature,patch){
  const links=importedNozzleLinks(doc.features);
  const owner=links.find(l=>l.hostWorld?.id===prior.id||l.world.id===prior.id);
  const hostWorld=owner?.hostWorld??(prior.op==='place-in-frame'&&prior.params.dxFSource?.type==='EQUIPMENT-SHELL'?prior:doc.features.find(f=>f.id===prior.params.assemblyWorldHost&&f.params.dxFSource?.type==='EQUIPMENT-SHELL'));
  if(hostWorld){
    const changed=Object.fromEntries(members.filter(k=>Object.hasOwn(feature.params,k)).map(k=>[k,feature.params[k]]));
    patch(hostWorld,changed);for(const l of links)if(l.hostWorld?.id===hostWorld.id)patch(l.world,changed);
    for(const f of doc.features)if(f.op==='place-in-frame'&&f.params.assemblyWorldHost===hostWorld.id)patch(f,changed);
  }
  for(const l of links){
    // Surface-placed imports use the ordinary linked-assembly writer below.
    if(l.placed.op!=='place-in-frame')continue;
    if(prior.id===l.section.id){
      const p={...prior.params,...feature.params},r=p.outerRadius-p.thickness;
      if(!(r>0&&p.thickness>0))throw Error('Imported nozzle section requires positive bore and wall.');
      patch(l.bore,{radius:r});
    }
    if(prior.id===l.path.id){if(!(feature.params.length>0))throw Error('Positive nozzle length required.');patch(l.bore,{length:feature.params.length});}
    if(prior.id===l.bore.id){
      const p={...prior.params,...feature.params};
      if(!(p.radius>0&&p.radius<l.section.params.outerRadius&&p.length>0))throw Error('Imported bore dimensions are outside nozzle limits.');
      patch(l.section,{thickness:l.section.params.outerRadius-p.radius});patch(l.path,{length:p.length});
    }
    if(prior.id===l.placed.id||prior.id===l.cutter.id){
      const changed=Object.fromEntries(members.filter(k=>Object.hasOwn(feature.params,k)).map(k=>[k,feature.params[k]]));
      patch(l.placed,changed);patch(l.cutter,changed);
    }
  }
}
export function exchangeReport(doc){
  const sourceRecords=doc.features.filter(f=>f.params?.dxFSource).map(f=>({...f.params.dxFSource,feature:f.id}));
  const warnings=[...new Set(doc.features.flatMap(f=>Array.isArray(f.params?.dxFExportWarnings)?f.params.dxFExportWarnings.map(String):[]))];
  const links=importedNozzleLinks(doc.features);
  for(const l of links){if(!l.consistent)warnings.push(l.source.componentId+': imported neck and bore dimensions or frames disagree.');if(!l.worldConsistent)warnings.push(l.source.componentId+': imported host and nozzle world frames disagree or host frame is unresolved.');}
  const linked=new Set(links.flatMap(l=>[l.section.id,l.world.id]));
  for(const r of sourceRecords)if(r.type==='NOZZLE'&&!linked.has(r.feature))warnings.push(r.componentId+': nozzle provenance present but linked native cut unresolved; inspect before modifying.');
  return {sourceRecords,warnings:[...new Set(warnings)],nozzles:links.map(l=>({source:l.source.componentId,attachment:l.trim.id,world:l.world.id,placement:l.placed.op,consistent:l.consistent,worldConsistent:l.worldConsistent})),units:{length:'mm',force:'N',stress:'MPa',moment:'N mm'}};
}

/** The actual external shell's world wrapper is its sole placement authority. */
export function importedHostWorldCandidates(features,hostId){
  const by=new Map(features.map(f=>[f.id,f]));
  const root=id=>{const seen=new Set();while(by.get(id)?.op==='subtract'&&!seen.has(id)){seen.add(id);id=by.get(id).inputs[0];}return id;};
  return features.filter(f=>f.op==='place-in-frame'&&f.params?.dxFSource?.type==='EQUIPMENT-SHELL'&&root(f.inputs[0])===hostId);
}
export function importedHostWorld(features,hostId){
  const hits=importedHostWorldCandidates(features,hostId);
  return hits.length===1?hits[0]:null;
}
export function importedAttachmentWorld(features,trim,known){
  const source=known?.world??null;
  const explicit=features.filter(f=>f.op==='place-in-frame'&&f.inputs[0]===trim.id&&f.params.assemblyOwner===trim.id&&typeof f.params.assemblyWorldHost==='string');
  return source??(explicit.length===1?explicit[0]:null);
}
/** New local recipes on an imported host follow that host's explicit frame.
 * Source IDs are NOT copied; the new feature has native ownership instead. */
export function frameNewAssembly(recipe,features,hostId){
  const hostWorld=importedHostWorld(features,hostId);
  if(!hostWorld)return recipe;
  const ids=new Set(features.concat(recipe.features).map(f=>f.id));
  const makeWorld=(id,body)=>{
    if(ids.has(id))throw Error('Assembly world feature already exists: '+id);
    ids.add(id);
    return {id,op:'place-in-frame',params:{...frameParams(hostWorld),assemblyOwner:recipe.attachment,assemblyWorldHost:hostWorld.id},inputs:[body]};
  };
  const world=recipe.attachment+':world',created=[...recipe.features,makeWorld(world,recipe.attachment)];
  if(recipe.pad)created.push(makeWorld(recipe.pad+':world',recipe.pad));
  const updates=new Map((recipe.updates??[]).map(f=>[f.id,f]));
  if(recipe.host!==hostId)updates.set(hostWorld.id,{...hostWorld,inputs:[recipe.host]});
  return {...recipe,features:created,updates:[...updates.values()],world};
}
/** Convert the existing analytic host-local junction into the actual displayed world frame.
 * No translation is applied to a direction, and no rotation to a scalar station. */
export function importedWorldTransform(features,trim){
  if(!trim)return null;
  const hosts=importedHostWorldCandidates(features,trim.inputs[1]);
  if(hosts.length>1)throw Error('Multiple imported world host frames; choose an unambiguous assembly for analysis.');
  const hostWorld=hosts[0];
  if(!hostWorld)return null;
  const known=importedNozzleLinks(features).find(l=>l.trim.id===trim.id),world=importedAttachmentWorld(features,trim,known);
  if(!world||!members.every(k=>world.params[k]===hostWorld.params[k]))throw Error('Imported attachment and shell world frames disagree; local loads retained, world mapping unavailable.');
  return workplane(hostWorld.params);
}
export function worldJunctionFrame(features,trim,local){
  const w=importedWorldTransform(features,trim);
  if(!w)return local;
  const rotate=v=>[0,1,2].map(i=>v[0]*w.x[i]+v[1]*w.y[i]+v[2]*w.z[i]);
  const result={};
  for(const key of ['point','origin','normal','tangent','transverse','x','y','z']){
    const v=rotate(local[key]);result[key]=['point','origin'].includes(key)?v.map((x,i)=>x+w.origin[i]):v;
  }
  return result;
}
