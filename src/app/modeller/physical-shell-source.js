import {importedWorldTransform,importedHostWorld,importedAttachmentWorld,importedNozzleLinks} from './external-exchange.js';
import {localLoadPlan} from './local-loads.js';
import {resolvedMaterialSettings,materialCopyEvidence} from './material-reference.js';
export function analysisOwnership(model,values,hostIds,tubeIds,host,tube){
  const warnings=[],assignments=[];
  const thickness=v=>v?.kind==='annular-sweep'?v.section.outer-v.section.inner:v?.kind==='sphere-shell'?v.outer-v.inner:undefined;
  for(const [part,ids,body] of [['host',hostIds,host],['attachment',tubeIds,tube]]){
    const targets=new Set(ids.filter(Boolean));
    const found=model.features.filter(f=>targets.has(f.inputs[0])&&values.get(f.id)?.kind==='engineering-assignment').map(f=>({id:f.id,target:f.inputs[0],material:values.get(f.id).material,thicknessMm:values.get(f.id).thickness,...(values.get(f.id).properties?{materialId:f.inputs[1],properties:values.get(f.id).properties}:{})}));
    if(found.length>1)warnings.push(part+': multiple explicit assignments; no precedence or solver override');
    const t=thickness(body);
    for(const a of found){assignments.push({part,...a});if(Number.isFinite(t)&&Math.abs(a.thicknessMm-t)>Number.EPSILON*Math.max(1,t,a.thicknessMm)*32)warnings.push(part+': '+a.id+' thickness differs from native '+t+' mm');}
  }
  return {assignments,warnings,materialBasis:'Explicit analysis elastic constants remain authoritative; source material labels are not database-qualified.'};
}

/** Canonical IDs identify analytical operands; exported IDs identify actual positioned solids. */
export function physicalShellBodyIds(weld,trim,hostWorld,attachmentWorld,worldFrame,frameWarning){
  if(!weld||!trim||frameWarning)return null;
  if(!worldFrame)return {host:weld.inputs[1],attachment:trim.id};
  // A stale opened host, or a different wrapper, is not the physical body of this plan.
  if(!hostWorld||!attachmentWorld||hostWorld.inputs[0]!==weld.inputs[1]||attachmentWorld.inputs[0]!==trim.id)return null;
  return {host:hostWorld.id,attachment:attachmentWorld.id};
}
export function physicalShellPlans(model,values){
  const byId=new Map(model.features.map(f=>[f.id,f]));
  const loads=new Map(localLoadPlan(model,values).map(l=>[l.id,l]));
  return model.features.filter(f=>values.get(f.id)?.kind==='physical-shell').map(f=>{
    const lc=byId.get(f.inputs[0]),w=byId.get(lc?.inputs[0]),trim=byId.get(w?.inputs[0]),placed=byId.get(trim?.inputs[0]);
    let worldFrame=null,frameWarning=null;
    try{worldFrame=importedWorldTransform(model.features,trim);}catch(error){frameWarning=error.message;}
    const hostWorld=trim&&importedHostWorld(model.features,trim.inputs[1]);
    const attachmentWorld=trim&&importedAttachmentWorld(model.features,trim,importedNozzleLinks(model.features).find(l=>l.trim.id===trim.id));
    const engineering=analysisOwnership(model,values,[w?.inputs[1],trim?.inputs[1],hostWorld?.id],[trim?.id,placed?.inputs[0],attachmentWorld?.id],values.get(trim?.inputs[1]),values.get(placed?.inputs[0]));
    const copies=materialCopyEvidence(f,values);
    const resolved=resolvedMaterialSettings(values.get(f.id),engineering.assignments,copies);
    engineering.warnings.push(...resolved.warnings);
    if(engineering.assignments.some(a=>a.properties))engineering.materialBasis='Explicit linked material definitions apply to uniquely assigned parts; legacy elastic inputs remain for unassigned or ambiguous parts.';
    if(copies.length){
      engineering.materialCopies=copies;
      engineering.materialBasis='Explicit copied or edited elastic constants take precedence on their own part only; remaining parts follow existing settings.';
      for(const c of copies)if(c.state!=='copied')engineering.warnings.push(c.scope+': copied material was edited or the source changed; explicit elastic inputs retained.');
    }
    return {id:f.id,sourceRevision:model.revision,worldFrame,frameWarning,physicalBodyIds:physicalShellBodyIds(w,trim,hostWorld,attachmentWorld,worldFrame,frameWarning),load:loads.get(f.inputs[0]),settings:resolved.settings,host:values.get(trim?.inputs[1]),tube:values.get(placed?.inputs[0]),placement:placed?.params,intent:w?.params.intent,sourceIds:{host:w?.inputs[1],nativeHost:trim?.inputs[1],attachment:trim?.id,tube:placed?.inputs[0],weld:w?.id,load:lc?.id},engineering};
  });
}
