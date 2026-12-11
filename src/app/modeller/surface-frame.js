/** Analytic surface frames on native straight/curved annular sweeps and spheres.
 * Station is normalized [0,1]; azimuth, inclination and roll are degrees.
 * XYZ frame columns are tangent, transverse, outward normal. No mesh picking approximation.
 */
import {extendedSurface} from './extended-shell.js';
const rad=a=>a*Math.PI/180;
const scale=(a,s)=>a.map(v=>v*s);
const plus=(a,b)=>a.map((v,i)=>v+b[i]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function isSurfaceHost(host){
  return host?.kind==='sphere-shell'||host?.kind==='annular-sweep'||host?.kind==='extended-shell';
}
/** Named elbow clock positions are coordinate conventions, not placement defaults.
 * 0° = extrados (away from bend centre), 180° = intrados, ±90° = sides.
 * Stored numeric azimuth remains authoritative.
 */
export const elbowClockPositions=Object.freeze([
  Object.freeze({label:'Extrados (outer bend)',angle:0}),
  Object.freeze({label:'Side +Z',angle:90}),
  Object.freeze({label:'Intrados (inner bend)',angle:180}),
  Object.freeze({label:'Side −Z',angle:270})
]);
export function elbowClockPosition(azimuth){
  if(!Number.isFinite(azimuth))return null;
  const normalized=((azimuth%360)+360)%360;
  return elbowClockPositions.find(p=>p.angle===normalized)??null;
}
export function isElbowSurfaceHost(host){
  return host?.kind==='annular-sweep'&&host.path?.kind==='arc-path';
}
/** A periodic section seam is a representation choice, not a physical dimension.
 * Put it opposite the attachment azimuth; rotate about -Y in the XZ section.
 */
export function bendSectionSeamRotation(centerRadius,startPoint,attachmentAzimuth){
  if(!Number.isFinite(centerRadius)||!Array.isArray(startPoint)||startPoint.length!==3||!startPoint.every(Number.isFinite)||!Number.isFinite(attachmentAzimuth))throw Error('Invalid bend seam input');
  const start=Math.atan2(startPoint[2],startPoint[0]-centerRadius)*180/Math.PI;
  const target=attachmentAzimuth+180;
  return ((target-start+180)%360+360)%360-180;
}
export function surfaceFrame(host,p){
  if(!isSurfaceHost(host))throw new Error('Select a native shell as host');
  const {station,azimuth,offset,inclination,roll}=p;
  if(![station,azimuth,offset,inclination,roll].every(Number.isFinite)||station<0||station>1||Math.abs(inclination)>=90)throw new Error('Invalid placement: station 0–1 and inclination strictly between -90 and 90 degrees');
  const phi=rad(azimuth),c=Math.cos(phi),s=Math.sin(phi);
  let point,normal,tangent;
  if(host.kind==='extended-shell')({point,normal,tangent}=extendedSurface(host,station,azimuth));
  else if(host.kind==='sphere-shell'){
    const theta=Math.PI*station,a=Math.sin(theta),b=Math.cos(theta);
    normal=[a*c,a*s,b];tangent=[b*c,b*s,-a];point=scale(normal,host.outer);
  }else if(host.path.kind==='line-path'){
    normal=[c,s,0];tangent=[0,0,1];point=plus(scale(normal,host.section.outer),[0,0,station*host.path.length]);
  }else{
    const theta=rad(host.path.angle)*station,ct=Math.cos(theta),st=Math.sin(theta);
    normal=[c*ct,c*st,s];tangent=[-st,ct,0];
    point=plus([host.path.radius*ct,host.path.radius*st,0],scale(normal,host.section.outer));
  }
  const transverse=cross(normal,tangent);
  const origin=plus(point,scale(normal,offset));
  // Local roll about Z, then inclination about Y, then surface frame.
  const a=rad(inclination),b=rad(roll),ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  const tiltedX=plus(scale(tangent,ca),scale(normal,-sa));
  const z=plus(scale(tangent,sa),scale(normal,ca));
  const x=plus(scale(tiltedX,cb),scale(transverse,sb));
  const y=plus(scale(tiltedX,-sb),scale(transverse,cb));
  return {point,origin,normal,tangent,transverse,x,y,z};
}
/** Convert right-handed orthonormal frame to rotation axis/angle, including half turns. */
export function frameRotation({x,y,z}){
  const m00=x[0],m01=y[0],m02=z[0],m10=x[1],m11=y[1],m12=z[1],m20=x[2],m21=y[2],m22=z[2];
  let q;
  const tr=m00+m11+m22;
  if(tr>0){const d=2*Math.sqrt(tr+1);q=[(m21-m12)/d,(m02-m20)/d,(m10-m01)/d,d/4];}
  else if(m00>m11&&m00>m22){const d=2*Math.sqrt(1+m00-m11-m22);q=[d/4,(m01+m10)/d,(m02+m20)/d,(m21-m12)/d];}
  else if(m11>m22){const d=2*Math.sqrt(1+m11-m00-m22);q=[(m01+m10)/d,d/4,(m12+m21)/d,(m02-m20)/d];}
  else{const d=2*Math.sqrt(1+m22-m00-m11);q=[(m02+m20)/d,(m12+m21)/d,d/4,(m10-m01)/d];}
  if(q[3]<0)q=scale(q,-1);
  const length=Math.hypot(q[0],q[1],q[2]);
  return length<1e-12?{axis:[0,0,1],angle:0}:{axis:scale(q.slice(0,3),1/length),angle:2*Math.atan2(length,q[3])*180/Math.PI};
}
export function transformPoint(frame,p){return plus(frame.origin,plus(scale(frame.x,p[0]),plus(scale(frame.y,p[1]),scale(frame.z,p[2]))));}
export function frameHandedness(f){return dot(cross(f.x,f.y),f.z);}
