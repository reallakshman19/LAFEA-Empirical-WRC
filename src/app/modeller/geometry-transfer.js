/** Neutral, revision-bound geometry handoff. Method-specific engines own eligibility.
 * No mesh/solver invocation, no inferred pressure or physical weld verification. */
export function geometryTransfers(document,values,loads,connections,regions){
  const byId=new Map(document.features.map(f=>[f.id,f])),byWeld=new Map(connections.map(c=>[c.id,c]));
  const native=new Map(regions);
  const regionByTarget=new Map();
  for(const f of document.features){
    if(!['engineering-region','box-face-region'].includes(values.get(f.id)?.kind))continue;
    const list=regionByTarget.get(f.inputs[0])??[];list.push(f);regionByTarget.set(f.inputs[0],list);
  }
  return loads.map(load=>{
    const weld=byId.get(load.weld),c=byWeld.get(load.weld);
    const ids=[...new Set([c?.host,c?.nativeRoot,c?.attachment].filter(Boolean))];
    const refs=ids.flatMap(id=>(regionByTarget.get(id)??[]).map(f=>({id:f.id,target:id,root:f.inputs[1],role:values.get(f.id).role,state:native.get(f.id)?.state??'pending',area:native.get(f.id)?.area??null})));
    const direct=weld?.inputs?.[0],trim=byId.get(direct),placement=byId.get(trim?.inputs[0]);
    return {id:load.id,sourceRevision:document.revision,state:load.state,sourceIds:{load:load.id,weld:load.weld,host:c?.host??null,nativeHost:c?.nativeRoot??null,attachment:direct??null,attachmentSource:placement?.inputs[0]??null},family:load.family??null,reference:load.reference??null,application:load.application??null,global:load.global??null,hostLocal:load.hostLocal??null,units:load.units??null,regions:refs,connection:c??null,structuralConnectivity:'not-verified',pressureApplied:false,limitations:['Geometry and nominal resultants only; consult existing method-specific adapter for eligibility.','No inferred pressure thrust or FE connectivity.']};
  });
}
