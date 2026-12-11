import {patchImportedFrameLinks,importedNozzleLinks,importedAttachmentWorld} from './external-exchange.js';
import {rectangularDimensions} from './rectangular-attachment.js';
import {resolveOwnership,isolateConflicts} from './assembly-ownership.js';
/** Feature graph is authoritative. Explicit recipe IDs survive movement and JSON round trips. */
export function nativeRoot(byId,id){
  const seen=new Set();
  while(byId.get(id)?.op==='subtract'&&!seen.has(id)){seen.add(id);id=byId.get(id).inputs[0];}
  return id;
}
export function hostCutTip(features,host){
  const byId=new Map(features.map(f=>[f.id,f]));
  const cuts=features.filter(f=>f.op==='subtract'&&nativeRoot(byId,f.id)===host);
  const parents=new Set(cuts.map(f=>f.inputs[0]));
  const tips=cuts.filter(f=>!parents.has(f.id));
  if(tips.length>1)throw Error('Several independent physical host cuts: reconcile their branches before adding a penetration.');
  return tips[0]?.id??host;
}
export function assemblyLinks(features){
  const byId=new Map(features.map(f=>[f.id,f]));
  const links=[],imported=new Map(importedNozzleLinks(features).map(l=>[l.trim.id,l]));
  for(const trim of features.filter(f=>f.op==='trim-exterior')){
    const placement=byId.get(trim.inputs[0]),host=byId.get(trim.inputs[1]);
    if(placement?.op!=='place-on-surface'||placement.inputs[1]!==host?.id)continue;
    const source=byId.get(placement.inputs[0]),section=source?.op==='sweep-annulus'?byId.get(source.inputs[0]):null;
    const rectangle=rectangularDimensions(source);
    if(source?.op!=='solid-cylinder'&&section?.op!=='annulus'&&!rectangle)continue;
    const welds=features.filter(f=>f.op==='weld-interface'&&f.inputs[0]===trim.id);
    const loads=features.filter(f=>f.op==='local-load'&&welds.some(w=>w.id===f.inputs[0]));
    const screens=features.filter(f=>f.op==='wrc-screen'&&loads.some(l=>l.id===f.inputs[0]));
    const ownership=rectangle?{bore:null,pad:null,boreCandidates:[],padCandidates:[],warnings:[]}:resolveOwnership(features,byId,trim,placement,host,welds,nativeRoot,imported.get(trim.id));
    const {bore,pad,warnings}=ownership,boreTool=byId.get(bore?.inputs[0]);
    const padPlacement=byId.get(pad?.inputs[0]),padRing=byId.get(padPlacement?.inputs[0]),padSection=byId.get(padRing?.inputs[0]);
    const sourcePath=byId.get(source.inputs[1]),padPath=byId.get(padRing?.inputs[1]);
    const hostSection=byId.get(host.inputs[0]),hostPath=byId.get(host.inputs[1]);
    links.push({trim,placement,host,source,section,sourcePath,rectangle,world:importedAttachmentWorld(features,trim,imported.get(trim.id)),bore,boreTool,pad,padPlacement,padSection,padRing,padPath,hostSection,hostPath,screens,welds,loads,boreCandidates:ownership.boreCandidates,padCandidates:ownership.padCandidates,warnings,unresolved:warnings.length>0});
  }
  return isolateConflicts(links);
}
export function assemblyMembers(link){
  return [link.trim,link.world,link.placement,link.source,link.section,link.sourcePath,link.bore,link.boreTool,link.pad,link.padPlacement,link.padSection,link.padRing,link.padPath,...link.welds,...link.loads,...link.screens].filter(Boolean).map(f=>f.id);
}
/** Catalogue labels only describe an exact, unmodified nominal dimensional row. */
function retainCatalogue(feature){
  const c=feature.params.catalogueSource;if(!c)return feature;
  if(feature.op==='annulus'&&2*feature.params.outerRadius===c.odMm&&feature.params.thickness===c.thicknessMm)return feature;
  const params={...feature.params};delete params.catalogueSource;return {...feature,params};
}
/** Compose complete features once; no lost station/angle or radius/thickness edits. */
export function linkedFeatureChanges(doc,feature){
  const prior=doc.features.find(f=>f.id===feature.id);
  if(!prior||prior.op!==feature.op||JSON.stringify(prior.inputs)!==JSON.stringify(feature.inputs))return [{type:'put',feature:retainCatalogue(feature)}];
  const draft=new Map(),get=f=>draft.get(f.id)??f;
  const patch=(f,params)=>{if(f)draft.set(f.id,{...get(f),params:{...get(f).params,...params}});};
  patch(prior,feature.params);
  patchImportedFrameLinks(doc,prior,feature,patch);
  const changed=k=>feature.params[k]!==prior.params[k];
  for(const l of assemblyLinks(doc.features)){
    const {placement,bore,boreTool,padPlacement,padSection,section,source,hostSection,hostPath}=l;
    const sourcePath=l.sourcePath;
    if(assemblyMembers(l).includes(prior.id)&&!l.unresolved&&!l.trim.params.assemblyLinks)patch(l.trim,{assemblyLinks:{bore:bore?.id??null,pad:l.pad?.id??null}});
    if(prior.id===boreTool?.id&&section&&changed('radius')){
      const r=section.params.outerRadius,inner=feature.params.radius;
      if(!(inner>0&&inner<r))throw Error('Bore radius must be positive and smaller than nozzle outer radius.');
      patch(section,{thickness:r-inner});
    }
    if(prior.id===boreTool?.id&&sourcePath&&changed('length')){
      if(!(feature.params.length>0))throw Error('Bore length must be positive.');
      patch(sourcePath,{length:feature.params.length});if(l.padPath)patch(l.padPath,{length:feature.params.length});
    }
    if(prior.id===sourcePath?.id&&sourcePath.op==='line-path'&&changed('length')){
      if(!(feature.params.length>0))throw Error('Attachment length must be positive.');
      if(boreTool)patch(boreTool,{length:feature.params.length});
      const padRing=doc.features.find(f=>f.id===padPlacement?.inputs[0]),padPath=doc.features.find(f=>f.id===padRing?.inputs[1]);
      if(padPath)patch(padPath,{length:feature.params.length});
    }
    if(prior.id===source.id&&source.op==='solid-cylinder'&&changed('length')){
      const padRing=doc.features.find(f=>f.id===padPlacement?.inputs[0]),padPath=doc.features.find(f=>f.id===padRing?.inputs[1]);
      if(padPath)patch(padPath,{length:feature.params.length});
    }
    if(prior.id===placement.id||prior.id===bore?.id||prior.id===padPlacement?.id){
      for(const f of [placement,bore,padPlacement])patch(f,Object.fromEntries(['station','azimuth','offset','inclination','roll'].filter(changed).map(k=>[k,feature.params[k]])));
    }
    if(!l.rectangle&&prior.id===(section??source).id){
      const p=get(section??source).params,r=section?p.outerRadius:p.radius;
      if(!Number.isFinite(r)||r<=0||(section&&!(p.thickness>0&&p.thickness<r)))throw Error('Attachment dimensions must describe a positive section.');
      if(boreTool&&section)patch(boreTool,{radius:r-p.thickness});
      if(padSection){const outer=get(padSection).params.outerRadius;if(outer<=r)throw Error('Pad must be wider than attachment.');patch(padSection,{thickness:outer-r});}
    }
    if(prior.id===padSection?.id){
      const r=section?get(section).params.outerRadius:get(source).params.radius,outer=get(padSection).params.outerRadius;
      if(!(outer>r))throw Error('Pad must be wider than attachment.');
      patch(padSection,{thickness:outer-r});
    }
    if(prior.id===hostPath?.id&&hostPath.op==='line-path'&&changed('length')){
      const x=placement.params.station*hostPath.params.length,L=feature.params.length;
      if(!(L>0&&x<=L))throw Error('Attachment '+l.trim.id+' would be outside the host.');
      for(const f of [placement,bore,padPlacement])patch(f,{station:x/L});
    }
    if(prior.id===hostSection?.id){
      const p=get(hostSection).params;if(!(p.thickness>0&&p.thickness<p.outerRadius))throw Error('Shell wall must be smaller than radius.');
      if(l.screens.some(s=>s.params.corrosionAllowance>=p.thickness))throw Error('Corrosion allowance would consume shell wall.');
    }
    if(l.screens.some(s=>s.id===prior.id)&&changed('corrosionAllowance')){
      const c=feature.params.corrosionAllowance;
      if(!(c>=0&&c<hostSection?.params.thickness))throw Error('Corrosion allowance would consume shell wall.');
    }
  }
  return [...draft.values()].map(retainCatalogue).filter(f=>JSON.stringify(f)!==JSON.stringify(doc.features.find(p=>p.id===f.id))).map(feature=>({type:'put',feature}));
}

/** Delete one assembly; bypass its host cut and preserve all shared source operands. */
export function removeAssemblyChanges(doc,id){
  const links=assemblyLinks(doc.features),l=links.find(a=>a.trim.id===id);
  if(!l)throw Error('Select a supported attachment assembly.');
  const byId=new Map(doc.features.map(f=>[f.id,f]));
  const drop=new Set([id,...doc.features.filter(f=>f.params.assemblyOwner===id&&f.op==='place-in-frame').map(f=>f.id)]),updates=new Map();
  const cut=l.bore&&doc.features.find(f=>f.op==='subtract'&&f.inputs[1]===l.bore.id&&nativeRoot(byId,f.id)===l.host.id);
  if(cut){drop.add(cut.id);for(const f of doc.features){
    if(f.id===id||!f.inputs.includes(cut.id))continue;
    updates.set(f.id,{...f,inputs:f.inputs.map(input=>input===cut.id?cut.inputs[0]:input)});
  }}
  // Only attachment-owned engineering dependents are removed, not the common host.
  for(let changed=true;changed;){
    changed=false;
    for(const f of doc.features){
      if(drop.has(f.id))continue;
      const current=updates.get(f.id)??f;
      if(current.inputs.some(input=>drop.has(input))){
        drop.add(f.id);updates.delete(f.id);changed=true;
      }
    }
  }
  const candidates=new Set();
  const roots=[l.placement,l.source,l.section,l.bore,l.boreTool,l.pad,l.padPlacement,l.padSection].filter(Boolean);
  const stop=new Set([l.host.id,l.hostPath?.id,l.hostSection?.id]);
  const walk=f=>{if(!f||stop.has(f.id)||candidates.has(f.id))return;candidates.add(f.id);for(const input of f.inputs)walk(byId.get(input));};
  roots.forEach(walk);
  for(let changed=true;changed;){
    changed=false;
    for(const id of candidates){
      if(drop.has(id))continue;
      if(!doc.features.some(f=>!drop.has(f.id)&&(updates.get(f.id)??f).inputs.includes(id))){drop.add(id);changed=true;}
    }
  }
  return [...updates.values()].filter(f=>!drop.has(f.id)).map(feature=>({type:'put',feature})).concat([...drop].map(id=>({type:'remove',id})));
}

export function assignAssemblyLinks(doc,id,{bore,pad}){
  const links=assemblyLinks(doc.features),l=links.find(x=>x.trim.id===id);
  if(!l)throw Error('Select a round assembly.');
  if(bore&&!l.boreCandidates.some(f=>f.id===bore))throw Error('Bore must cut this host.');
  if(pad&&!l.padCandidates.some(f=>f.id===pad))throw Error('Pad must reference this host.');
  if(links.some(x=>x!==l&&((bore&&x.bore?.id===bore)||(pad&&x.pad?.id===pad))))throw Error('Clear the other attachment link before assigning this feature.');
  return [{type:'put',feature:{...l.trim,params:{...l.trim.params,assemblyLinks:{bore:bore||null,pad:pad||null}}}}];
}

/** Reconcile known legacy parallel nozzle cuts without consuming unrelated Boolean branches. */
export function hostCutPlan(features,host){
  const byId=new Map(features.map(f=>[f.id,f])),cuts=features.filter(f=>f.op==='subtract'&&nativeRoot(byId,f.id)===host);
  const parents=new Set(cuts.map(f=>f.inputs[0])),tips=cuts.filter(f=>!parents.has(f.id));
  if(tips.length<=1)return {tip:tips[0]?.id??host,updates:[]};
  const owned=new Set(assemblyLinks(features).filter(l=>l.host.id===host&&l.bore&&!l.unresolved).map(l=>l.bore.id));
  if(cuts.some(f=>!owned.has(f.inputs[1])))throw Error('Independent host Boolean branches include unassigned cuts; choose their attachment ownership before consolidating.');
  const depth=f=>{let n=0,id=f.inputs[0];while(byId.get(id)?.op==='subtract'){n++;id=byId.get(id).inputs[0];}return n;};
  cuts.sort((a,b)=>depth(a)-depth(b));
  let previous=host;const updates=[];
  for(const f of cuts){if(f.inputs[0]!==previous)updates.push({...f,inputs:[previous,f.inputs[1]]});previous=f.id;}
  const ids=new Set(cuts.map(f=>f.id));
  for(const f of features){
    if(f.op==='weld-interface'&&f.params.intent==='penetrating'&&ids.has(f.inputs[1])&&f.inputs[1]!==previous)updates.push({...f,inputs:[f.inputs[0],previous]});
    if(f.op==='bore-inspection'&&ids.has(f.inputs[0])&&f.inputs[0]!==previous)updates.push({...f,inputs:[previous,f.inputs[1]]});
  }
  return {tip:previous,updates};
}
