import {importedHostWorld,worldJunctionFrame} from './external-exchange.js';
import {workplane} from './workplane.js';
import {assemblyLinks,assemblyMembers} from './assembly-links.js';
import {surfaceFrame} from './surface-frame.js';
/** Untrimmed display-only draft. It never changes the committed document. */
export function assemblyDrafts(doc,values,changedIds){
  const ids=new Set(changedIds),drafts=[];
  for(const l of assemblyLinks(doc.features)){
    const wrapper=importedHostWorld(doc.features,l.host.id);
    if(![...assemblyMembers(l),l.hostSection?.id,l.hostPath?.id,wrapper?.id].some(id=>ids.has(id)))continue;
    const host=values.get(l.host.id),source=values.get(l.source.id);
    if(!host||!source)continue;
    try{
      const frame=worldJunctionFrame(doc.features,l.trim,surfaceFrame(host,l.placement.params));
      if((source.kind==='annular-sweep'&&source.path.kind==='line-path')||source.op==='solid-cylinder'||l.rectangle)drafts.push({id:l.trim.id,source,frame,rectangle:l.rectangle});
      if((ids.has(l.hostSection?.id)||ids.has(l.hostPath?.id)||ids.has(wrapper?.id))&&host.kind==='annular-sweep'&&!drafts.some(x=>x.id===l.host.id))drafts.push({id:l.host.id,source:host,frame:wrapper?workplane(wrapper.params):null});
    }catch{/* Analytic diagnostics identify invalid drafts. */}
  }
  return drafts;
}
