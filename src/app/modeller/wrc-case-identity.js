import {assemblyLinks} from './assembly-links.js';

// WRC inputs alone omit geometry that the returned result will be drawn on.
export function wrcCaseBases(doc,plans,kernelSettings=[]){
 const byId=new Map(doc.features.map(f=>[f.id,f]));
 const links=new Map(assemblyLinks(doc.features).map(l=>[l.trim.id,l]));
 return new Map(plans.filter(p=>p.state==='ready').map(p=>{
  const seen=new Set(),visit=id=>{
   if(!byId.has(id)||seen.has(id))return;
   seen.add(id);byId.get(id).inputs.forEach(visit);
  };
  visit(p.id);const l=links.get(p.attachment);visit(l?.pad?.id);visit(l?.bore?.id);visit(l?.world?.id);
  const basis=[...seen].sort().map(id=>{
   const f=byId.get(id);if(id!==p.id)return f;
   const {caseName: _name,...params}=f.params;return {...f,params};
  });
  return [p.id,JSON.stringify([basis,p.input,p.thrustBasis,kernelSettings])];
 }));
}

// A changed or deleted case never revives a previously published result on Undo.
export function reconcileCaseVersions(previous,bases){
 return new Map([...bases].map(([id,basis])=>{
  const prior=previous.get(id);
  return [id,prior?.basis===basis?prior:{basis}];
 }));
}
