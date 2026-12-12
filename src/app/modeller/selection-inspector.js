import {assemblyLinks,assemblyMembers,nativeRoot} from './assembly-links.js';
import {caseFor} from './vessel-drawing.js';

const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:3});
const mm=n=>Number.isFinite(n)?number.format(n)+' mm':null;
const degrees=n=>Number.isFinite(n)?number.format(n)+'°':null;
function node(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}

export function inspectSelection(features,id,values){
 const feature=features.find(f=>f.id===id);
 if(!feature)return null;
 const root=nativeRoot(new Map(features.map(f=>[f.id,f])),id), links=assemblyLinks(features);
 const host=links.find(l=>[l.host.id,l.hostSection?.id,l.hostPath?.id].includes(root)&&l.hostPath?.op==='line-path');
 const pipe=values.get(root);
 if(host||pipe?.kind==='annular-sweep'&&pipe.path.kind==='line-path'){
  const v=host?caseFor(host,'SI'):{shellOutsideDiameter:2*pipe.section.outer,shellThickness:pipe.section.outer-pipe.section.inner,cylinderLength:pipe.path.length};
  return {title:'Main pipe',id:host?.host.id??root,drawing:Boolean(host),rows:[['Outside diameter',mm(v.shellOutsideDiameter)],['Wall thickness',mm(v.shellThickness)],['Length',mm(v.cylinderLength)]]};
 }
 if(pipe?.kind==='sphere-shell')return {title:'Spherical shell',id:root,drawing:false,rows:[['Outside diameter',mm(2*pipe.outer)],['Wall thickness',mm(pipe.outer-pipe.inner)]]};
 if(pipe?.kind==='extended-shell'&&pipe.family==='ellipsoid')return {title:'Ellipsoidal head',id:root,drawing:false,rows:[['Outside rim diameter',mm(2*pipe.R)],['Outside depth',mm(pipe.H)],['Wall thickness at crown',mm(pipe.H-pipe.h)]]};
 const a=links.find(l=>assemblyMembers(l).includes(id));
 if(!a)return null;
 const straight=a.hostPath?.op==='line-path';
 if(!straight)return {title:a.bore?'Nozzle':'Trunnion',id:a.trim.id,drawing:false,rows:[
   ['Outside diameter',mm(2*(a.section?.params.outerRadius??a.source.params.radius))],
   ['Wall thickness',mm(a.section?.params.thickness)],['Angle around shell',degrees(a.placement.params.azimuth)]
 ]};
 const v=caseFor(a,'SI');
 return {title:v.attachmentType==='RECTANGULAR'?'Rectangular attachment':v.attachmentType==='ROUND'?'Nozzle':'Trunnion',
  id:a.trim.id,drawing:true,attachmentEditor:!a.rectangle&&a.placement.params.inclination===0,selectId:a.world?.id??a.trim.id,rows:[
   ['Outside diameter',mm(v.attachmentOutsideDiameter)],['Wall thickness',mm(v.attachmentThickness)],
   ['Footprint along pipe',mm(v.attachmentLength)],['Footprint around pipe',mm(v.attachmentWidth)],
   ['Distance from pipe start',mm(v.attachmentStation)],['Angle around pipe',degrees(v.attachmentAngle)],
   ['Reinforcing pad diameter',mm(v.padOutsideDiameter)],['Reinforcing pad thickness',mm(v.padThickness)],
  ]};
}
export function renderInspector(host,item,feature,operation,openDrawing,openAttachment){
 host.replaceChildren();
 if(!feature){host.append(node('p','Select a pipe or attachment in the 3D view, drawing, or feature list to see its properties.'));return;}
 host.append(node('h3',item?.title??operation),node('p',item?.id??feature.id));
 if(!item)return;
 const list=node('dl','');
 for(const [k,v] of item.rows)if(v!=null){const row=node('div','');row.append(node('dt',k),node('dd',v));list.append(row);}
 host.append(list);
 if(item.attachmentEditor&&openAttachment){const b=node('button','Edit attachment');b.type='button';b.onclick=()=>openAttachment(item.id);host.append(b);}
 if(item.drawing){const b=node('button','Edit linked dimensions');b.type='button';b.onclick=()=>openDrawing(item);host.append(b);}
}