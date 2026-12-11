import {assemblyLinks} from './assembly-links.js';
import {buildAssembly} from './assembly-recipes.js';
export function copyRoundAssembly(doc,values,id,{prefix,station,azimuth}){
  const l=assemblyLinks(doc.features).find(x=>x.trim.id===id);
  if(!l||l.unresolved)throw Error('Resolve attachment ownership before copying.');
  const kind=l.rectangle?'rectangular-attachment':l.host.op==='sphere-shell'?'sphere-nozzle':l.hostPath?.op==='arc-path'?'elbow-trunnion':l.bore?'cylinder-nozzle':'pipe-trunnion';
  if(kind==='sphere-nozzle'&&!l.bore)throw Error('Sphere trunnion recipe is not available.');
  const p=l.placement.params,section=l.section?.params,solid=l.source.params;
  return buildAssembly({kind,host:l.host.id,prefix,station,azimuth,along:l.rectangle?.length,around:l.rectangle?.width,height:l.rectangle?.height,offset:p.offset,inclination:p.inclination,roll:p.roll,section:section?'hollow':'solid',radius:section?.outerRadius??solid.radius,thickness:section?.thickness,length:l.sourcePath?.params.length??solid.length,pad:l.pad?'yes':'no',padOuterRadius:l.padSection?.params.outerRadius,padThickness:l.pad?.params.bandThickness},doc.features,values);
}
