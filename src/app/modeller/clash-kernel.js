import {measureDistanceBetween,measureShapeVolumeProperties} from 'replicad';
/** Native intersection and separation, on the same BRep session as display/export. */
export function classifyClash(overlapMm3,distanceMm,{volumeToleranceMm3,clearanceMm,contactToleranceMm}){
  if(![overlapMm3,distanceMm,volumeToleranceMm3,clearanceMm,contactToleranceMm].every(v=>Number.isFinite(v)&&v>=0))throw Error('Invalid native clash measurements or advisory limits.');
  if(overlapMm3>volumeToleranceMm3)return 'interference';
  if(overlapMm3>0)return 'below-volume-tolerance';
  if(distanceMm<=contactToleranceMm)return 'contact';
  if(distanceMm<clearanceMm)return 'clearance-warning';
  return 'separated';
}
export function inspectClashes(request,current){
  if(!request)return undefined;
  const {pairs,volumeToleranceMm3,clearanceMm,contactToleranceMm}=request;
  if(!Array.isArray(pairs)||![volumeToleranceMm3,clearanceMm,contactToleranceMm].every(v=>Number.isFinite(v)&&v>=0))throw Error('Enter explicit non-negative clash settings.');
  const results=[];
  for(const [a,b] of pairs){
    const left=current.get(a),right=current.get(b);
    if(!left||!right||a===b){results.push({a,b,state:'unavailable',reason:'Distinct current native solids required.'});continue;}
    let common,props;
    try{
      common=left.shape.intersect(right.shape);
      let overlapMm3=0;
      if(!common.isNull){props=measureShapeVolumeProperties(common);overlapMm3=Math.abs(props.volume);}
      const distanceMm=overlapMm3>0?0:measureDistanceBetween(left.shape,right.shape);
      const state=classifyClash(overlapMm3,distanceMm,request);
      results.push({a,b,state,overlapMm3,distanceMm});
    }catch(error){results.push({a,b,state:'unavailable',reason:String(error?.message??error)});}
    finally{props?.delete();common?.delete();}
  }
  return {id:request.id,results,settings:{volumeToleranceMm3,clearanceMm,contactToleranceMm}};
}
