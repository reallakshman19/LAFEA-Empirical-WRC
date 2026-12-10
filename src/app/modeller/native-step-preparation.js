import {preparationRequest,selectedRegionFaces} from './mesh-preparation.js';
import {exportMidwall} from './native-midwall-step.js';
/** Only explicit export writes STEP. Ordinary editing remains incremental. */
async function stepText(shape){
  const text=await shape.blobSTEP().text();
  if(!text.startsWith('ISO-10303-21;')||!text.includes('END-ISO-10303-21;'))throw Error('Native STEP writer returned incomplete geometry');
  return text;
}
export async function exportNativePreparation(input,current,requests,observations,tolerance){
  const request=preparationRequest(input),selected=new Set(request.bodyIds),regions=[],bodies=[],native=new Map(observations);
  for(const id of request.bodyIds){
    const entry=current.get(id);
    const shell=request.idealization==='shell'&&request.format==='packet';
    if(!entry){const reason='Current native body unavailable';bodies.push({id,state:'unresolved',reason,...(shell?{midwall:{state:'unresolved',reason}}:{})});continue;}
    const body={id,volumeMm3:entry.volume,centroidMm:entry.centroid,...(Number.isFinite(entry.value.volume)?{analyticVolumeMm3:entry.value.volume}:{})};
    try{body.step=await stepText(entry.shape);body.state='exported';}
    catch(error){body.state='unresolved';body.reason=String(error?.message??error);}
    if(shell){try{body.midwall=await exportMidwall(entry,tolerance);}catch(error){body.midwall={state:'unresolved',reason:String(error?.message??error)};}}
    bodies.push(body);
  }
  if(request.format==='packet')for(const r of requests){
    if(!selected.has(r.target)||!['engineering-region','box-face-region'].includes(r.kind))continue;
    const record={id:r.id,target:r.target,root:r.root,role:r.role},entry=current.get(r.target),observation=native.get(r.id);
    let faces=[];
    try{
      faces=entry?.shape.faces??[];
      const matches=selectedRegionFaces(r,entry,observation,faces);
      if(!matches)throw Error(observation?.reason??'Exact current native face membership unavailable');
      const parts=[];
      for(const [ordinal,face] of matches.entries())parts.push({ordinal,step:await stepText(face)});
      regions.push({...record,state:'exported',nativeAreaMm2:observation.area,faces:parts});
    }catch(error){regions.push({...record,state:'unresolved',reason:String(error?.message??error),faces:[]});}
    finally{for(const face of faces)face.delete();}
  }
  return {token:request.token,revision:request.revision,bodyIds:request.bodyIds,bodies,regions};
}
