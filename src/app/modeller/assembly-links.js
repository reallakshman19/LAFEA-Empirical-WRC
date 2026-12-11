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
  const links=[];
  for(const trim of features.filter(f=>f.op==='trim-exterior')){
    const placement=byId.get(trim.inputs[0]),host=byId.get(trim.inputs[1]);
    if(placement?.op!=='place-on-surface'||placement.inputs[1]!==host?.id)continue;
    const source=byId.get(placement.inputs[0]),section=source?.op==='sweep-annulus'?byId.get(source.inputs[0]):null;
    if(source?.op!=='solid-cylinder'&&section?.op!=='annulus')continue;
    const welds=features.filter(f=>f.op==='weld-interface'&&f.inputs[0]===trim.id);
    const loads=features.filter(f=>f.op==='local-load'&&welds.some(w=>w.id===f.inputs[0]));
    const screens=features.filter(f=>f.op==='wrc-screen'&&loads.some(l=>l.id===f.inputs[0]));
    const meta=trim.params.assemblyLinks;
    const prefix=trim.id.endsWith('-attachment')?trim.id.slice(0,-11):trim.id;
    const candidates=features.filter(f=>f.op==='subtract'&&nativeRoot(byId,f.id)===host.id);
    const isBore=f=>{const p=byId.get(f?.inputs[1]);return p?.op==='place-on-surface'&&p.inputs[1]===host.id&&byId.get(p.inputs[0])?.op==='solid-cylinder';};
    const named=candidates.find(f=>f.id===prefix+'-opened-host'&&isBore(f));
    const inspected=features.filter(f=>f.op==='bore-inspection'&&f.inputs[1]===trim.id).map(f=>byId.get(f.inputs[0])).filter(isBore);
    const direct=welds.filter(w=>w.params.intent==='penetrating').map(w=>byId.get(w.inputs[1])).filter(isBore);
    const legacyCut=named??(candidates.length===1?[...inspected,...direct][0]:null);
    const bore=byId.get(meta?meta.bore:legacyCut?.inputs[1]);
    const boreTool=byId.get(bore?.inputs[0]);
    const padInspect=features.filter(f=>f.op==='pad-inspection'&&f.inputs[1]===trim.id);
    const pad=byId.get(meta?meta.pad:(byId.get(prefix+'-reinforcement')?.id??(padInspect.length===1?padInspect[0].inputs[0]:null)));
    const padPlacement=byId.get(pad?.inputs[0]),padRing=byId.get(padPlacement?.inputs[0]),padSection=byId.get(padRing?.inputs[0]);
    const hostSection=byId.get(host.inputs[0]),hostPath=byId.get(host.inputs[1]);
    links.push({trim,placement,host,source,section,bore,boreTool,pad,padPlacement,padSection,hostSection,hostPath,screens,welds,loads,
      unresolved:(!!meta?.bore&&!bore)|| (!!meta?.pad&&!pad)|| (welds.some(w=>w.params.intent==='penetrating')&&!bore)});
  }
  return links;
}
export function assemblyMembers(link){
  return [link.trim,link.placement,link.source,link.section,link.bore,link.boreTool,link.pad,link.padPlacement,link.padSection,...link.welds,...link.loads,...link.screens].filter(Boolean).map(f=>f.id);
}
/** Compose complete features once; no lost station/angle or radius/thickness edits. */
export function linkedFeatureChanges(doc,feature){
  const prior=doc.features.find(f=>f.id===feature.id);
  if(!prior||prior.op!==feature.op||JSON.stringify(prior.inputs)!==JSON.stringify(feature.inputs))return [{type:'put',feature}];
  const draft=new Map(),get=f=>draft.get(f.id)??f;
  const patch=(f,params)=>{if(f)draft.set(f.id,{...get(f),params:{...get(f).params,...params}});};
  patch(prior,feature.params);
  const changed=k=>feature.params[k]!==prior.params[k];
  for(const l of assemblyLinks(doc.features)){
    const {placement,bore,boreTool,padPlacement,padSection,section,source,hostSection,hostPath}=l;
    if(prior.id===placement.id||prior.id===bore?.id||prior.id===padPlacement?.id){
      for(const f of [placement,bore,padPlacement])patch(f,Object.fromEntries(['station','azimuth','offset','inclination','roll'].filter(changed).map(k=>[k,feature.params[k]])));
    }
    if(prior.id===(section??source).id){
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
  return [...draft.values()].filter(f=>JSON.stringify(f)!==JSON.stringify(doc.features.find(p=>p.id===f.id))).map(feature=>({type:'put',feature}));
}
