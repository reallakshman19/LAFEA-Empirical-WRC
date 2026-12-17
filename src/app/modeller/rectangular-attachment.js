/** Centered orthogonal rectangle, local X along shell and Y transverse before roll.
 * No fit of arbitrary polygons or inferred rectangular WRC footprint. */
export function rectanglePoints(length,width){
  if(![length,width].every(v=>Number.isFinite(v)&&v>0))throw Error('Enter positive rectangular dimensions.');
  return [[-length/2,-width/2],[length/2,-width/2],[length/2,width/2],[-length/2,width/2]];
}
export function rectangularDimensions(source){
  if(source?.op!=='polygon-extrude')return null;
  let pts=source.params.points;
  try{if(typeof pts==='string')pts=JSON.parse(pts);}catch{return null;}
  if(!Array.isArray(pts)||pts.length!==4||!pts.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))return null;
  const length=2*Math.max(...pts.map(p=>Math.abs(p[0]))),width=2*Math.max(...pts.map(p=>Math.abs(p[1])));
  if(!(length>0&&width>0&&source.params.depth>0))return null;
  const canonical=rectanglePoints(length,width),key=p=>p.join(',');
  if(new Set(pts.map(key)).size!==4||!canonical.every(p=>pts.some(q=>key(q)===key(p))))return null;
  if(!pts.every((p,i)=>{const q=pts[(i+1)%4];return (p[0]===q[0])!==(p[1]===q[1]);}))return null;
  return {length,width,height:source.params.depth};
}
export function alignedFootprint(rect,placement){
  if(!rect||placement.inclination!==0||!Number.isFinite(placement.roll))return null;
  const quarter=((placement.roll%360)+360)%360/90;
  if(!Number.isInteger(quarter))return null;
  return quarter%2?{length:rect.width,width:rect.length}:{length:rect.length,width:rect.width};
}
