import {isSolid} from './solid-operations.js';
import {bodyPlaces,placeDependencies} from './display-frames.js';
import {rectangularDimensions} from './rectangular-attachment.js';
/**
 * The bodies an edit changes, before trimming and boring, at their places in the model. Display only: it never changes
 * the saved model. Bodies that only cut others (bore tools) are left out unless nothing else changes.
 * Returns [{id, source, frame, rectangle, tool}]; `id` is the finished attachment or pad the body belongs to, else its own.
 */
export function assemblyDrafts(doc,values,changedIds){
  const ids=new Set(changedIds),drafts=[],features=new Map(doc.features.map(f=>[f.id,f]));
  for(const [id,value] of values){
    if(!isSolid(value)||(value.kind==='solid-recipe'&&features.get(id).inputs.length))continue;
    for(const where of bodyPlaces(doc,values,id)){
      if(![...placeDependencies(doc,values,id,where)].some(id=>ids.has(id)))continue;
      const owner=where.route.find(step=>['trim-exterior','curved-pad'].includes(features.get(step).op));
      drafts.push({id:owner??id,source:padStart(value,where),frame:where.frame,rectangle:rectangularDimensions(value),tool:where.tool});
    }
  }
  const adds=drafts.filter(d=>!d.tool);
  return adds.length?adds:drafts;
}
/** A pad is cut from a long ring; show only the band that stays, not the whole ring. */
function padStart(value,where){
  if(where.padBand===undefined||value.kind!=='annular-sweep'||value.path.kind!=='line-path')return value;
  return {...value,path:{...value.path,length:Math.min(value.path.length,Math.max(0,-(where.offset??0))+where.padBand)}};
}
