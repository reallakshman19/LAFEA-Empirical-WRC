import {assemblyLinks} from './assembly-links.js';
import {rectangularDimensions,alignedFootprint} from './rectangular-attachment.js';
import {localLoadPlan} from './local-loads.js';
import {FORCE_UNITS,MOMENT_UNITS} from '../wrc/wrc-units.js';

const section3Keys=['P','V1','V2','M1','M2','MT'];
function explicitSection3(p){
  if(!section3Keys.every(k=>Number.isFinite(p[k])))throw Error('Enter all six signed WRC Section 3 loads, including zeros.');
  if(!Object.hasOwn(FORCE_UNITS,p.forceUnit)||!Object.hasOwn(MOMENT_UNITS,p.momentUnit))throw Error('Choose force and moment units.');
  return {P:p.P*FORCE_UNITS[p.forceUnit],Vc:p.V2*FORCE_UNITS[p.forceUnit],Vl:p.V1*FORCE_UNITS[p.forceUnit],
    Mc:p.M1*MOMENT_UNITS[p.momentUnit],Ml:p.M2*MOMENT_UNITS[p.momentUnit],Mt:p.MT*MOMENT_UNITS[p.momentUnit]};
}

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
  const curved=inputs[0]?.kind==='weld-interface';
  if(inputs.length!==1||(!curved&&inputs[0]?.kind!=='local-load'))throw Error('Select a local load case or direct curved-shell weld reference');
  if(!['THIN','LAME'].includes(p.pressureStressMethod)||!['LINEAR_GAMMA','LOG_GAMMA'].includes(p.coordinate)||!['included','excluded','not-applicable'].includes(p.thrustBasis))throw Error('Select pressure, interpolation and thrust conventions');
  if(![p.designPressure,p.corrosionAllowance,p.Kn,p.Kb].every(Number.isFinite)||p.designPressure<0||p.corrosionAllowance<0||p.Kn<=0||p.Kb<=0)throw Error('Enter finite pressure, corrosion and positive SCFs');
  return {kind:'wrc-screen',designPressure:p.designPressure,corrosionAllowance:p.corrosionAllowance,pressureStressMethod:p.pressureStressMethod,coordinate:p.coordinate,thrustBasis:p.thrustBasis,Kn:p.Kn,Kb:p.Kb,...wrcAllowableInputs(p),...(curved?{section3:explicitSection3(p)}:{})};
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
export function curvedWrcScreen(host,placement,source,intent,settings){
  const unavailable=reason=>({state:'unavailable',reason});
  const sphere=host?.kind==='sphere-shell',head=host?.kind==='extended-shell'&&host.family==='ellipsoid';
  if(!settings.section3||placement?.inclination!==0||!(sphere||head))return unavailable('Section 3 requires direct signed loads and a radial attachment on a supported sphere or head.');
  if(head&&placement.station!==1)return unavailable('Only the ellipsoidal crown has a single verified curvature radius in this modeller path.');
  let R,T,insideRadius;
  if(sphere){R=host.outer;T=host.outer-host.inner;}
  else{R=host.R;T=host.H-host.h;insideRadius=host.r**2/host.h;}
  if(!Number.isFinite(T)||T<=settings.corrosionAllowance)return unavailable('Corrosion allowance consumes host wall.');
  const hollow=source?.kind==='annular-sweep'&&source.path.kind==='line-path';
  const solid=source?.op==='solid-cylinder';
  if((!hollow&&!solid)||(intent==='penetrating'&&!hollow))return unavailable('Choose a round attachment with a hollow section for a penetrating nozzle.');
  if(intent==='penetrating'&&settings.designPressure>0&&settings.thrustBasis==='not-applicable')return unavailable('Specify whether entered nozzle resultants include pressure thrust');
  const outer=hollow?source.section.outer:source.params.radius;
  return {state:'ready',thrustBasis:settings.thrustBasis,warning:'WRC Section 3 loads entered directly at the attachment. No pressure thrust was added; no weld or code qualification.',
    input:{shellType:sphere?'SPHERE':'ELLIPSOIDAL_HEAD',shellOutsideDiameter:2*R,shellThickness:T,...(head?{headInsideRadius:insideRadius}:{}),
      corrosionAllowance:settings.corrosionAllowance,attachmentType:intent==='penetrating'?'ROUND':'TRUNNION',
      trunnionConstruction:hollow?'HOLLOW':'SOLID',attachmentOutsideDiameter:2*outer,attachmentThickness:hollow?outer-source.section.inner:'',
      attachmentAngle:placement.azimuth,units:'SI',forceUnit:'N',momentUnit:'N·mm',loads:{...settings.section3},coordinate:settings.coordinate,curveEnd:'REFUSE',
      designPressure:settings.designPressure,pressureStressMethod:settings.pressureStressMethod,scfMethod:'TYPED',Kn:settings.Kn,Kb:settings.Kb,...wrcAllowableInputs(settings)}};
}

export function wrcScreenPlan(document,values){
  const features=new Map(document.features.map(f=>[f.id,f]));
  const links=new Map(assemblyLinks(document.features).map(l=>[l.trim.id,l]));
  const mapped=new Map(localLoadPlan(document,values).map(v=>[v.id,v]));
  return document.features.filter(f=>values.get(f.id)?.kind==='wrc-screen').map(f=>{
    const loadFeature=features.get(f.inputs[0]),settings=values.get(f.id),direct=Boolean(settings.section3);
    const weld=direct?loadFeature:features.get(loadFeature?.inputs[0]),trim=features.get(weld?.inputs[0]),placement=features.get(trim?.inputs[0]);
    const hostId=trim?.inputs[1],host=values.get(hostId),source=values.get(placement?.inputs[0]);
    let physicalHost=features.get(weld?.inputs[1]);
    while(physicalHost?.op==='subtract')physicalHost=features.get(physicalHost.inputs[0]);
    const linked=trim?.op==='trim-exterior'&&placement?.op==='place-on-surface'&&placement.inputs[1]===hostId&&physicalHost?.id===hostId&&
      (weld?.params.intent==='external'?weld.inputs[1]===hostId:features.get(weld?.inputs[1])?.op==='subtract');
    const result=direct?(linked?curvedWrcScreen(host,placement?.params,source,weld?.params.intent,settings):
      {state:'unavailable',reason:'Section 3 geometry and the weld no longer share the same shell.'}):
      buildWrcScreen(mapped.get(f.inputs[0]),host,placement?.params,source,weld?.params.intent,settings);
    const l=links.get(trim?.id);
    if(result.state==='ready'&&l?.padSection&&l.pad){result.input={...result.input,padOutsideDiameter:2*l.padSection.params.outerRadius,padThickness:l.pad.params.bandThickness};}
    return {id:f.id,caseName:typeof f.params.caseName==='string'?f.params.caseName.trim():'',load:f.inputs[0],attachment:trim?.id,padId:l?.pad?.id,hostId,...result};
  });
}
