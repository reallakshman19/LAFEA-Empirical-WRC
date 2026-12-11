import {candidatePairs,validBounds} from './clash-broadphase.js';
import {measureDistanceBetween,measureShapeVolumeProperties} from 'replicad';
/** Native intersection and separation, on the same BRep session as display/export. */
import {classifyClash} from './clash-classification.js';
export function inspectClashes(request,current){
  if(!request)return undefined;
  const {pairs,bodyIds,volumeToleranceMm3,clearanceMm,contactToleranceMm}=request;
  if((!Array.isArray(pairs)&&!Array.isArray(bodyIds))||![volumeToleranceMm3,clearanceMm,contactToleranceMm].every(v=>Number.isFinite(v)&&v>=0))throw Error('Enter explicit non-negative clash settings.');
  const started=performance.now(),all=Array.isArray(bodyIds),ids=all?[...new Set(bodyIds)]:[],bounds=new Map();
  if(all)for(const id of ids){
    let box;
    try{
      box=current.get(id)?.shape.boundingBox;
      const b=box?.bounds;
      if(validBounds(b))bounds.set(id,b.map(v=>[...v]));
    }catch{/* If native bounds are unavailable, keep exact comparisons. */}
    finally{box?.delete?.();}
  }
  const totalPairs=all?ids.length*(ids.length-1)/2:pairs.length;
  const limit=Math.max(clearanceMm,contactToleranceMm),iter=all?candidatePairs(ids,bounds,limit):pairs;
  let measuredPairs=0,separatedExact=0;
  const results=[];
  for(const [a,b] of iter){
    measuredPairs++;
    const left=current.get(a),right=current.get(b);
    if(!left||!right||a===b){results.push({a,b,state:'unavailable',reason:'Distinct current native solids required.'});continue;}
    let common,props;
    try{
      common=left.shape.intersect(right.shape);
      let overlapMm3=0;
      if(!common.isNull){props=measureShapeVolumeProperties(common);overlapMm3=Math.abs(props.volume);}
      const distanceMm=overlapMm3>0?0:measureDistanceBetween(left.shape,right.shape);
      const state=classifyClash(overlapMm3,distanceMm,request);
      if(all&&state==='separated')separatedExact++;else results.push({a,b,state,overlapMm3,distanceMm});
    }catch(error){results.push({a,b,state:'unavailable',reason:String(error?.message??error)});}
    finally{props?.delete();common?.delete();}
  }
  return {id:request.id,results,settings:{volumeToleranceMm3,clearanceMm,contactToleranceMm},metrics:{totalPairs,measuredPairs,separatedByBounds:totalPairs-measuredPairs,separatedExact,nativeBounds:bounds.size,elapsedMs:performance.now()-started}};
}
