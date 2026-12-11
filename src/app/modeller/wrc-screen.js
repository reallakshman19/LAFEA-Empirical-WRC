import {assemblyLinks} from './assembly-links.js';
import {rectangularDimensions,alignedFootprint} from './rectangular-attachment.js';
import {localLoadPlan} from './local-loads.js';

export function wrcAllowableInputs(p) {
  const out={};
  for(const key of ['allowableS','allowableSps']){
    const value=p[key];
    if(value==null||value==='')continue;
    if(!Number.isFinite(value)||value<=0)throw Error(key==='allowableS'?'Allowable S must be positive':'Secondary limit SPS must be positive');
    out[key]=value;
  }
  if(out.allowableSps!=null&&out.allowableS==null)throw Error('Enter allowable S before a secondary limit SPS');
  if(p.bendingClass!=null&&p.bendingClass!==''){
    if(!['Q','PB'].includes(p.bendingClass))throw Error('Select WRC bending classification');
    out.bendingClass=p.bendingClass;
  }
  if(out.allowableS!=null&&!out.bendingClass)throw Error('Choose WRC bending classification when entering allowable S');
  return out;
}

/** Explicit screening inputs; never copy a legacy example/default case. */
export function wrcScreenOperation(p,inputs){
  if(inputs.length!==1||inputs[0]?.kind!=='local-load')throw Error('Select local load case');
  if(!['THIN','LAME'].includes(p.pressureStressMethod)||!['LINEAR_GAMMA','LOG_GAMMA'].includes(p.coordinate)||!['included','excluded','not-applicable'].includes(p.thrustBasis))throw Error('Select pressure, interpolation and thrust conventions');
  if(![p.designPressure,p.corrosionAllowance,p.Kn,p.Kb].every(Number.isFinite)||p.designPressure<0||p.corrosionAllowance<0||p.Kn<=0||p.Kb<=0)throw Error('Enter finite pressure, corrosion and positive SCFs');
  return {kind:'wrc-screen',designPressure:p.designPressure,corrosionAllowance:p.corrosionAllowance,pressureStressMethod:p.pressureStressMethod,coordinate:p.coordinate,thrustBasis:p.thrustBasis,Kn:p.Kn,Kb:p.Kb,...wrcAllowableInputs(p)};
}
/** Only a radial round attachment on a straight cylinder has an established coordinate bridge.
 * Geometry comes from the feature graph. Existing calculator owns chart applicability.
 * Pressure thrust is NEVER inferred or added to the entered force vector.
 */
export function buildWrcScreen(load,host,placement,source,intent,settings){
  const unresolved=reason=>({state:'unavailable',reason});
  if(load?.state!=='mapped'||!load.wrc||host?.kind!=='annular-sweep'||host.path.kind!=='line-path'||placement?.inclination!==0)return unresolved('Existing WRC coordinate bridge is radial cylinder only; retain local loads for other methods');
  let outer,inner;
  const rectangle=alignedFootprint(rectangularDimensions(source),placement);
  if(source?.kind==='annular-sweep'&&source.path.kind==='line-path')({outer,inner}=source.section);
  else if(source?.op==='solid-cylinder'){outer=source.params.radius;inner=0;}
  else if(rectangle&&intent==='external'){outer=inner=0;}
  else return unresolved('Round or axis-aligned radial rectangular attachment required; retain other geometries for appropriate methods');
  if(intent==='penetrating'&&inner<=0)return unresolved('Penetrating nozzle needs a hollow attachment');
  if(settings.corrosionAllowance>=host.section.outer-host.section.inner)return unresolved('Corrosion allowance consumes host wall');
  if(intent==='penetrating'&&settings.designPressure>0&&settings.thrustBasis==='not-applicable')return unresolved('Specify whether entered nozzle resultants include pressure thrust');
  const input={shellType:'CYLINDER',shellOutsideDiameter:2*host.section.outer,shellThickness:host.section.outer-host.section.inner,
    corrosionAllowance:settings.corrosionAllowance,attachmentType:rectangle?'RECTANGULAR':intent==='external'?'TRUNNION':'ROUND',
    trunnionConstruction:inner>0?'HOLLOW':'SOLID',attachmentOutsideDiameter:rectangle?'':2*outer,attachmentThickness:rectangle?'':outer-inner,...(rectangle?{attachmentLength:rectangle.length,attachmentWidth:rectangle.width}:{}),
    cylinderLength:host.path.length,attachmentStation:placement.station*host.path.length,attachmentAngle:placement.azimuth,axes:{up:'Z',axis:'+Z',zero:'+X'},units:'SI',forceUnit:'N',momentUnit:'N·mm',
    loads:{...load.wrc},coordinate:settings.coordinate,curveEnd:'REFUSE',designPressure:settings.designPressure,
    pressureStressMethod:settings.pressureStressMethod,scfMethod:'TYPED',Kn:settings.Kn,Kb:settings.Kb,...wrcAllowableInputs(settings)};
  return {state:'ready',input,thrustBasis:settings.thrustBasis,warning:'Screening at nominal junction; no automatic pressure thrust, no structural weld verification or code acceptance. '+(settings.thrustBasis==='excluded'?'Entered loads exclude pressure thrust; user must assess missing thrust separately. ':'')+'Legacy FE reference is external-load-only, not this BRep mesh.'};
}
export function wrcScreenPlan(document,values){
  const features=new Map(document.features.map(f=>[f.id,f]));
  const links=new Map(assemblyLinks(document.features).map(l=>[l.trim.id,l]));
  const mapped=new Map(localLoadPlan(document,values).map(v=>[v.id,v]));
  return document.features.filter(f=>values.get(f.id)?.kind==='wrc-screen').map(f=>{
    const loadFeature=features.get(f.inputs[0]),weld=features.get(loadFeature?.inputs[0]),trim=features.get(weld?.inputs[0]),placement=features.get(trim?.inputs[0]);
    const result=buildWrcScreen(mapped.get(f.inputs[0]),values.get(trim?.inputs[1]),placement?.params,values.get(placement?.inputs[0]),weld?.params.intent,values.get(f.id));
    const l=links.get(trim?.id);
    if(result.state==='ready'&&l?.padSection&&l.pad){result.input={...result.input,padOutsideDiameter:2*l.padSection.params.outerRadius,padThickness:l.pad.params.bandThickness};}
    return {id:f.id,load:f.inputs[0],attachment:trim?.id,...result};
  });
}
