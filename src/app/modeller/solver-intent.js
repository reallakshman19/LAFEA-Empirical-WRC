/** Explicit persisted boundary intent. This module does not claim that a solver applies it. */
function region(inputs){
  if(inputs.length!==1||!['engineering-region','box-face-region'].includes(inputs[0]?.kind))throw Error('Select a persistent physical region');
  return inputs[0];
}
export function supportIntent(p,inputs){
  region(inputs);
  const axes=['x','y','z'];
  if(!axes.every(k=>['fixed','free'].includes(p[k])))throw Error('Choose restraint for every global translation');
  return {kind:'support-intent',frame:'global',fixed:axes.filter(k=>p[k]==='fixed')};
}
export function pressureIntent(p,inputs){
  const target=region(inputs);
  if(target.kind!=='engineering-region'||target.role!=='inner')throw Error('Internal pressure requires an inner native shell region');
  if(!Number.isFinite(p.pressure)||p.pressure<0||!['included','excluded','not-applicable'].includes(p.thrustBasis))throw Error('Enter nonnegative pressure and explicit thrust basis');
  return {kind:'pressure-intent',pressureMPa:p.pressure,thrustBasis:p.thrustBasis};
}
export function solverIntents(document,values,regionOwnership){
  const byRegion=new Map(regionOwnership.map(r=>[r.id,r]));
  return document.features.flatMap(f=>{
    const v=values.get(f.id);if(!['support-intent','pressure-intent'].includes(v?.kind))return [];
    const mapping=byRegion.get(f.inputs[0]);
    return [{id:f.id,regionId:f.inputs[0],...v,mapping:mapping?.state??'unresolved',applied:false,...(v.kind==='support-intent'?{restrained:v.fixed.length>0}:{})}];
  });
}
