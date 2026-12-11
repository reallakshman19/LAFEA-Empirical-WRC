import {importedNozzleLinks} from './external-exchange.js';
/** Explicit links, or legacy graph evidence. Position is never the sole ownership proof. */
const unique=items=>[...new Map(items.filter(Boolean).map(f=>[f.id,f])).values()];
const same=(a,b)=>['station','azimuth','offset','inclination','roll'].every(k=>a?.params[k]===b?.params[k]);
export function resolveOwnership(features,byId,trim,placement,host,welds,nativeRoot){
  const meta=trim.params.assemblyLinks,prefix=trim.id.endsWith('-attachment')?trim.id.slice(0,-11):trim.id;
  const cuts=features.filter(f=>f.op==='subtract'&&nativeRoot(byId,f.id)===host.id);
  const boreOf=f=>{const p=byId.get(f?.inputs[1]);return p?.op==='place-on-surface'&&p.inputs[1]===host.id&&byId.get(p.inputs[0])?.op==='solid-cylinder'?p:null;};
  const padOf=f=>{const p=byId.get(f?.inputs[0]),ring=byId.get(p?.inputs[0]),sec=byId.get(ring?.inputs[0]);return f?.op==='curved-pad'&&f.inputs[1]===host.id&&p?.op==='place-on-surface'&&p.inputs[1]===host.id&&ring?.op==='sweep-annulus'&&sec?.op==='annulus'?f:null;};
  const boreCandidates=unique(cuts.map(boreOf)),padCandidates=unique(features.map(padOf));
  const trace=id=>{const found=[];while(byId.get(id)?.op==='subtract'){const f=byId.get(id);found.push(f);id=f.inputs[0];}return found;};
  const refs=features.filter(f=>f.op==='bore-inspection'&&f.inputs[1]===trim.id).map(f=>f.inputs[0]);
  const weldRefs=welds.filter(w=>w.params.intent==='penetrating').map(w=>w.inputs[1]);
  const observed=unique([...refs,...weldRefs].flatMap(trace).map(boreOf)).filter(f=>boreCandidates.some(b=>b.id===f.id));
  const direct=observed.length===1?observed[0]:null,matching=observed.filter(p=>same(p,placement)),named=boreCandidates.find(f=>f.id===prefix+'-bore-position')??boreOf(cuts.find(f=>f.id===prefix+'-opened-host'));
  const imported=importedNozzleLinks(features).find(l=>l.trim.id===trim.id);
  const external=imported?boreCandidates.find(f=>f.id===imported.cutter.id):null;
  const padRefs=unique(features.filter(f=>f.op==='pad-inspection'&&f.inputs[1]===trim.id).map(f=>padOf(byId.get(f.inputs[0]))));
  const namedPad=padOf(byId.get(prefix+'-reinforcement')),warnings=[];
  let bore=null,pad=null;
  if(meta){
    bore=boreCandidates.find(f=>f.id===meta.bore)??null;pad=padCandidates.find(f=>f.id===meta.pad)??null;
    if(meta.bore&&!bore)warnings.push('Stored bore is not a valid cut on this host.');
    if(meta.pad&&!pad)warnings.push('Stored pad is not a valid reinforcement on this host.');
  }else{
    if(direct&&named&&direct.id!==named.id)warnings.push('Legacy bore references disagree.');
    else bore=named??external??direct??(matching.length===1?matching[0]:null);
    if(padRefs.length>1||(namedPad&&padRefs.length===1&&namedPad.id!==padRefs[0].id))warnings.push('Legacy pad references disagree.');
    else pad=namedPad??padRefs[0]??null;
    if(!bore&&boreCandidates.some(f=>same(f,placement)))warnings.push('Unassigned possible bore; choose its owner.');
    if(!pad&&padCandidates.some(f=>same(byId.get(f.inputs[0]),placement)))warnings.push('Unassigned possible pad; choose its owner.');
  }
  if(imported&&!imported.consistent)warnings.push('Imported neck and bore geometry disagree; inspect dimensions and frames.');
  if(!bore&&weldRefs.length)warnings.push('Penetrating weld has no resolved bore.');
  return {bore,pad,boreCandidates,padCandidates,warnings};
}
export function isolateConflicts(links){
  for(const role of ['bore','pad']){
    const counts=new Map();
    for(const l of links)if(l[role])counts.set(l[role].id,(counts.get(l[role].id)??0)+1);
    for(const l of links)if(l[role]&&counts.get(l[role].id)>1){
      l.warnings.push('Shared '+role+' ownership is ambiguous.');l[role]=null;l.unresolved=true;
      if(role==='bore')l.boreTool=null;else{l.padPlacement=null;l.padSection=null;l.padRing=null;l.padPath=null;}
    }
  }
  return links;
}
