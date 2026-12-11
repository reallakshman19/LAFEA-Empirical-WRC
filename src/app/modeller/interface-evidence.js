/** Geometry evidence belongs to exact source operands and current kernel signature.
 * Advisory only: neither a measured bore nor a footprint proves structural coupling. */
export function currentRegionEvidence(record,signature){
  return record&&record.signature===signature?record.regions:[];
}
import {nativeRoot} from './assembly-links.js';
export function interfaceEvidence(document,values,nativeRegions=[]){
  const features=new Map(document.features.map(f=>[f.id,f])),native=new Map(nativeRegions);
  const byAttachment=new Map();
  for(const f of document.features){
    if(!['bore-inspection','pad-inspection'].includes(values.get(f.id)?.kind))continue;
    const refs=byAttachment.get(f.inputs[1])??[];refs.push(f);byAttachment.set(f.inputs[1],refs);
  }
  const observed=f=>({id:f.id,target:f.inputs[0],attachment:f.inputs[1],state:native.get(f.id)?.state??'pending',...(native.get(f.id)?.measurements?{measurements:native.get(f.id).measurements}:{}),reason:native.get(f.id)?.reason??'Current native observation unavailable'});
  return document.features.filter(f=>values.get(f.id)?.kind==='weld-interface').map(f=>{
    const weld=values.get(f.id),[attachment,host]=f.inputs,trim=features.get(attachment),root=trim?.inputs[1],placed=features.get(trim?.inputs[0]),physicalHost=features.get(host);
    const candidates=byAttachment.get(attachment)??[],bore=candidates.filter(x=>x.op==='bore-inspection'&&x.inputs[0]===host).map(observed);
    const pads=candidates.filter(x=>x.op==='pad-inspection'&&features.get(x.inputs[0])?.inputs[1]===root).map(observed);
    const contact=native.get(f.id),warnings=[];
    let wall='unresolved';
    if(trim?.op!=='trim-exterior'||placed?.op!=='place-on-surface'||placed.inputs[1]!==root)warnings.push('Attachment placement and trim source do not match');
    else if(weld.intent==='external'){
      if(host===root)wall='uncut-native-source';else warnings.push('External attachment does not reference the uncut native host');
      if(bore.length)warnings.push('External attachment has bore inspection on the same interface; review intent');
    }else if(weld.intent==='penetrating'){
      if(physicalHost?.op!=='subtract'||nativeRoot(features,host)!==root)warnings.push('Penetration must reference a cut of the same native host');
      else if(!bore.length)warnings.push('No matching native bore inspection for this opened host and attachment');
      else if(bore.every(x=>x.state==='measured'))wall='bore-measured';
      else warnings.push('Matching bore inspection not fully measured');
    }
    if(!['footprint','candidate'].includes(contact?.state))warnings.push('Current native contact footprint unavailable or unresolved');
    if(pads.some(p=>p.state!=='measured'))warnings.push('One or more matching pad inspections are unresolved or warn');
    return {id:f.id,sourceRevision:document.revision,attachment,host,nativeRoot:root??null,intent:weld.intent,hostWall:wall,contact:contact?{state:contact.state,area:contact.area??null,traceLength:contact.traceLength??null,loops:contact.loops??null,reason:contact.reason??''}:null,bore,pads,warnings,structuralConnectivity:'not-verified',pressureApplied:false};
  });
}
