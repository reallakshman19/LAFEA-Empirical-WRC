import {assemblyLinks,assemblyMembers} from './assembly-links.js';
import {surfaceFrame} from './surface-frame.js';
/** Untrimmed display-only draft. It never changes the committed document. */
export function assemblyDrafts(doc,values,changedIds){
  const ids=new Set(changedIds),drafts=[];
  for(const l of assemblyLinks(doc.features)){
    if(![...assemblyMembers(l),l.hostSection?.id,l.hostPath?.id].some(id=>ids.has(id)))continue;
    const host=values.get(l.host.id),source=values.get(l.source.id);
    if(!host||!source)continue;
    try{
      const frame=surfaceFrame(host,l.placement.params);
      if((source.kind==='annular-sweep'&&source.path.kind==='line-path')||source.op==='solid-cylinder'||l.rectangle)drafts.push({id:l.trim.id,source,frame,rectangle:l.rectangle});
      if((ids.has(l.hostSection?.id)||ids.has(l.hostPath?.id))&&host.kind==='annular-sweep'&&!drafts.some(x=>x.id===l.host.id))drafts.push({id:l.host.id,source:host,frame:null});
    }catch{/* Analytic diagnostics identify invalid drafts. */}
  }
  return drafts;
}
