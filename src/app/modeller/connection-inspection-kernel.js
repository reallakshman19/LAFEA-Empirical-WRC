import {makeCylinder,measureShapeVolumeProperties} from 'replicad';
import {hostEnvelope,outerEnvelope} from './host-geometry.js';
import {classifySupport,hostFamily} from './engineering-regions.js';
import {inspectBoreVolumes,inspectPadVolumes,sameBoreAxis} from './connection-evidence.js';
function common(a,b){
 const c=a.intersect(b);try{if(c.isNull)return 0;const p=measureShapeVolumeProperties(c);try{return Math.abs(p.volume);}finally{p.delete();}}finally{c.delete();}
}
function cylinder(radius,length,offset,p){
 let shape=makeCylinder(radius,length,[0,0,offset],[0,0,1]);
 if(p.angle!==0)shape=shape.rotate(p.angle,[0,0,0],p.axis);
 return shape.translate(p.origin);
}
function axis(radius,length,p){
 const [a,b,c]=p.axis,t=p.angle*Math.PI/180,co=Math.cos(t),si=Math.sin(t),dir=[b*si+a*c*(1-co),-a*si+b*c*(1-co),co+c*c*(1-co)];
 return {radius,start:p.origin,end:p.origin.map((x,i)=>x+length*dir[i])};
}
export function inspectConnection(request,current,describeFaces){
 const unavailable=reason=>({state:'unresolved',reason,structuralConnectivity:'not-verified'});
 const target=current.get(request.target),attachment=current.get(request.attachment);
 if(!target||!attachment||attachment.value.op!=='trim-exterior')return unavailable('Current native operands unavailable');
 const root=current.get(attachment.inputIds[1]),placed=current.get(attachment.inputIds[0]),tube=current.get(placed?.inputIds[0]),native=root?.value;
 if(!root||!hostFamily(native)||placed?.value.op!=='place-on-surface')return unavailable('Direct placement on supported native pressure shell required');
 const finish=(result,measurements)=>({...result,measurements,reason:result.issues.join(' · ')||'Native geometry measured; pressure and structural coupling not verified',structuralConnectivity:'not-verified'});
 if(request.kind==='pad-inspection'){
  if(target.value.op!=='curved-pad'||target.inputIds[1]!==attachment.inputIds[1])return unavailable('Pad and attachment use different native hosts');
  const contactArea=describeFaces(target.shape,false,request.tolerance).filter(f=>classifySupport(native,hostFamily(native)==='elbow'&&f.type==='REVOLUTION_SURFACE'?'TORUS':f.type,f.points,request.tolerance).includes('outer')).reduce((s,f)=>s+f.area,0);
  const m={hostOverlap:common(target.shape,root.shape),attachmentOverlap:common(target.shape,attachment.shape),contactArea};
  return finish(inspectPadVolumes(m,request.volumeTolerance),m);
 }
 const tool=current.get(target.inputIds[1]),source=current.get(tool?.inputIds[0]);
 if(target.value.op!=='subtract'||target.inputIds[0]!==attachment.inputIds[1]||tool?.value.op!=='place-on-surface'||tool.inputIds[1]!==attachment.inputIds[1]||source?.value.op!=='solid-cylinder'||tube?.value.kind!=='annular-sweep'||tube.value.path.kind!=='line-path')return unavailable('Opened host and hollow attachment must share actual native root and cylindrical bore tool');
 const {radius,length}=source.value.params,p=tool.value.params;
 if(!sameBoreAxis(axis(radius,length,p),axis(tube.value.section.inner,tube.value.path.length,placed.value.params),request.tolerance))return unavailable('Bore and attachment radius or endpoints disagree');
 if(2*request.probeLength>length)return unavailable('End probes overlap; reduce probe length');
 let inner,outer,start,end;
 try{
  inner=hostEnvelope(native,native.kind==='sphere-shell'?native.inner:native.section.inner,p.hostAzimuth);outer=outerEnvelope(native,p.hostAzimuth);
  start=cylinder(radius,request.probeLength,0,p);end=cylinder(radius,request.probeLength,length-request.probeLength,p);
  const m={nativeVolume:root.volume,openedVolume:target.volume,removed:common(root.shape,tool.shape),residual:common(target.shape,tool.shape),startInside:common(start,inner),endInsideOuter:common(end,outer),tubeOverlap:common(tool.shape,attachment.shape),probeVolume:Math.PI*radius*radius*request.probeLength};
  return finish(inspectBoreVolumes(m,request.volumeTolerance),m);
 }finally{inner?.delete();outer?.delete();start?.delete();end?.delete();}
}
