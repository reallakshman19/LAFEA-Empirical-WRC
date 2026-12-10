import {makeCylinder,getOC,measureShapeVolumeProperties} from 'replicad';
import {volumeIntegrationBudget} from './connection-evidence.js';
import {hostEnvelope,outerEnvelope} from './host-geometry.js';
import {extendedEnvelope} from './extended-shell-kernel.js';
import {classifySupport,hostFamily,regionHostFamily} from './engineering-regions.js';
import {inspectBoreVolumes,inspectPadVolumes,sameBoreAxis} from './connection-evidence.js';
/** Integrate actual trimmed BRep geometry, not display triangles. Allocate an absolute
 * inspection error budget across conservation operands. OCCT's relative error is
 * an estimate, not a guaranteed bound; the independent balance remains mandatory. */
function volume(shape,tolerance){
 if(shape.isNull)return 0;
 const rough=measureShapeVolumeProperties(shape);
 let scale;try{scale=Math.abs(rough.volume);}finally{rough.delete();}
 if(!Number.isFinite(scale))throw Error('Invalid native volume scale');
 const oc=getOC(),props=new oc.GProp_GProps_1();
 try{
  const eps=volumeIntegrationBudget(scale,tolerance);
  const estimate=oc.BRepGProp.VolumeProperties_2(shape.wrapped,props,eps,true,false);
  const v=Math.abs(props.Mass());
  if(!Number.isFinite(v)||!Number.isFinite(estimate)||estimate<0)throw Error('Adaptive native volume integration unavailable');
  return v;
 }finally{props.delete();}
}
function common(a,b,tolerance){
 const c=a.intersect(b);try{return volume(c,tolerance);}finally{c.delete();}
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
 if(!root||!regionHostFamily(native)||placed?.value.op!=='place-on-surface')return unavailable('Direct placement on supported native pressure shell required');
 const vt=request.volumeTolerance,overlap=(a,b)=>common(a,b,vt);
 const finish=(result,measurements)=>({...result,measurements,reason:result.issues.join(' · ')||'Native geometry measured; pressure and structural coupling not verified',structuralConnectivity:'not-verified'});
 if(request.kind==='pad-inspection'){
  if(target.value.op!=='curved-pad'||target.inputIds[1]!==attachment.inputIds[1])return unavailable('Pad and attachment use different native hosts');
  const contactArea=describeFaces(target.shape,false,request.tolerance).filter(f=>classifySupport(native,hostFamily(native)==='elbow'&&f.type==='REVOLUTION_SURFACE'?'TORUS':f.type,f.points,request.tolerance).includes('outer')).reduce((s,f)=>s+f.area,0);
  const m={hostOverlap:overlap(target.shape,root.shape),attachmentOverlap:overlap(target.shape,attachment.shape),contactArea};
  return finish(inspectPadVolumes(m,request.volumeTolerance),m);
 }
 const tool=current.get(target.inputIds[1]),source=current.get(tool?.inputIds[0]);
 if(target.value.op!=='subtract'||target.inputIds[0]!==attachment.inputIds[1]||tool?.value.op!=='place-on-surface'||tool.inputIds[1]!==attachment.inputIds[1]||source?.value.op!=='solid-cylinder'||tube?.value.kind!=='annular-sweep'||tube.value.path.kind!=='line-path')return unavailable('Opened host and hollow attachment must share actual native root and cylindrical bore tool');
 const {radius,length}=source.value.params,p=tool.value.params;
 if(!sameBoreAxis(axis(radius,length,p),axis(tube.value.section.inner,tube.value.path.length,placed.value.params),request.tolerance))return unavailable('Bore and attachment radius or endpoints disagree');
 if(2*request.probeLength>length)return unavailable('End probes overlap; reduce probe length');
 let inner,outer,start,end;
 try{
  inner=native.kind==='extended-shell'?extendedEnvelope(native,true):hostEnvelope(native,native.kind==='sphere-shell'?native.inner:native.section.inner,p.hostAzimuth);outer=outerEnvelope(native,p.hostAzimuth);
  start=cylinder(radius,request.probeLength,0,p);end=cylinder(radius,request.probeLength,length-request.probeLength,p);
  const m={nativeVolume:volume(root.shape,vt),openedVolume:volume(target.shape,vt),removed:overlap(root.shape,tool.shape),residual:overlap(target.shape,tool.shape),startInside:overlap(start,inner),endInsideOuter:overlap(end,outer),tubeOverlap:overlap(tool.shape,attachment.shape),probeVolume:Math.PI*radius*radius*request.probeLength};
  return finish(inspectBoreVolumes(m,request.volumeTolerance),m);
 }finally{inner?.delete();outer?.delete();start?.delete();end?.delete();}
}
