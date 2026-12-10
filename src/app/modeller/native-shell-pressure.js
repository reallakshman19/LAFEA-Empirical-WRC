import {distributeBoundaryWrench} from './boundary-wrench.js';
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export function explicitPressureZones(elements,zones,regionFacets){
 const out=[],seen=new Map(),byId=new Map(elements.map(e=>[e.elementId,e]));
 for(const z of zones){
  if(!['ALONG_ELEMENT_NORMAL','OPPOSITE_ELEMENT_NORMAL'].includes(z.sense)||!Number.isFinite(z.pressure)||z.pressure<0)throw Error('Explicit pressure magnitude and sense required');
  // Physical inner and outer tractions can act on the same facet.
  const side=z.wallSide??'reference';
  if(!['reference','inner','outer'].includes(side))throw Error('Explicit pressure wall side required');
  const ids=z.regionId==='whole-body'?elements.map(e=>e.elementId):regionFacets.get(z.regionId);
  if(!ids?.length)throw Error('Selected native pressure region has no corroborated facets: '+z.regionId);
  for(const id of ids){
   const sides=seen.get(id)??new Set();
   if(!byId.has(id)||sides.has(side)||sides.has('reference')||(side==='reference'&&sides.size))throw Error('Overlapping or foreign pressure zone facet '+id+' ('+side+')');
   sides.add(side);seen.set(id,sides);
   out.push({pressureLoadId:'pressure:'+id+(side==='reference'?'':':'+side),elementId:id,pressure:z.pressure,sense:z.sense,sourceReference:'native-region:'+z.regionId,...(side==='reference'?{}:{wallSide:side})});
  }
 }
 return out;
}
/** Closed-end pressure thrust from explicitly declared effective bore area and direction.
 * Direction and reference are input; no pressure or area guessed from wall thickness. */
export function endThrust(points,definition){
 const {pressure,areaMm2,direction,reference,thrustBasis}=definition;
 if(thrustBasis!=='excluded')throw Error('Additional pressure thrust requires explicit excluded-thrust basis');
 if(!Number.isFinite(pressure)||pressure<0||!Number.isFinite(areaMm2)||areaMm2<=0||!vec(direction)||!vec(reference))throw Error('Explicit pressure, effective area, direction and reference required');
 const norm=Math.hypot(...direction);
 if(!(norm>0))throw Error('Pressure thrust direction must be nonzero');
 const force=direction.map(x=>x/norm*pressure*areaMm2);
 return {...distributeBoundaryWrench(points,reference,force,[0,0,0]),pressure,areaMm2,thrustBasis,direction:direction.map(x=>x/norm)};
}
