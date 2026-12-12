import {frameNewAssembly} from './external-exchange.js';
import {rectanglePoints} from './rectangular-attachment.js';
import {hostCutPlan} from './assembly-links.js';
import {padSpec} from './pad-geometry.js';
import {customExternalAssembly} from './custom-attachment.js';
const hostFamilies={'cylinder-nozzle':'pipe','elbow-trunnion':'elbow','pipe-trunnion':'pipe','sphere-nozzle':'sphere','head-trunnion':'ellipsoid','shell-lug':'pipe','rectangular-attachment':'pipe'};
export function assemblyHostMatches(kind,host){
  const family=host?.kind==='sphere-shell'?'sphere':host?.kind==='extended-shell'&&host.family==='ellipsoid'?'ellipsoid':host?.kind==='annular-sweep'?(host.path.kind==='arc-path'?'elbow':'pipe'):null;
  return Boolean(family)&&family===hostFamilies[kind];
}
/** Recipes expand to ordinary editable features, never a parallel geometry store. */
export function buildAssembly(spec,features,values){
  if(spec.kind==='custom-external')return frameNewAssembly(customExternalAssembly(spec,features,values),features,spec.host);
  const kinds=['cylinder-nozzle','elbow-trunnion','pipe-trunnion','sphere-nozzle','head-trunnion','shell-lug','rectangular-attachment'];
  if(!kinds.includes(spec.kind))throw Error('Choose a priority assembly');
  const host=values.get(spec.host);
  if(!assemblyHostMatches(spec.kind,host))throw Error('Select the matching native host family');
  const prefix=String(spec.prefix??'').trim();if(!prefix)throw Error('Enter an assembly feature prefix');
  const existing=new Set(features.map(f=>f.id)),created=[],updates=new Map();
  const add=(suffix,op,params={},inputs=[])=>{const id=prefix+'-'+suffix;if(existing.has(id))throw Error('Assembly feature already exists: '+id);existing.add(id);created.push({id,op,params,inputs});return id;};
  const finite=(name)=>{const v=spec[name];if(!Number.isFinite(v))throw Error('Enter '+name);return v;};
  const positive=name=>{const v=finite(name);if(v<=0)throw Error(name+' must be positive');return v;};
  const station=finite('station'),azimuth=finite('azimuth'),offset=finite('offset'),inclination=finite('inclination'),roll=finite('roll');
  if(station<0||station>1||Math.abs(inclination)>=90)throw Error('Station or inclination out of range');
  if(spec.kind==='elbow-trunnion'&&((azimuth%360)+360)%360!==0)throw Error('Priority elbow trunnion must be on extrados (0 degrees)');
  if(offset>=0)throw Error('Use a negative starting offset to overlap the host before trimming');
  const placement={station,azimuth,offset,inclination,roll};
  let source,bore=null,opened=spec.host,pad=null;
  const nozzle=spec.kind.endsWith('nozzle');
  if(spec.kind==='rectangular-attachment'){
    source=add('rectangle','polygon-extrude',{points:JSON.stringify(rectanglePoints(positive('along'),positive('around'))),depth:positive('height')});
  }else if(spec.kind==='shell-lug'){
    const depth=positive('plateThickness');
    if(typeof spec.points!=='string'||!spec.points.trim())throw Error('Enter the lug profile');
    source=add('plate','polygon-extrude',{points:spec.points,depth});
    if(spec.hole==='yes'){
      const radius=positive('holeRadius'),dx=finite('holeX'),dy=finite('holeY');
      const drill=add('hole-tool','solid-cylinder',{radius,length:depth});
      const move=add('hole-position','translate',{dx,dy,dz:0},[drill]);
      source=add('plate-hole','subtract',{},[source,move]);
    }else if(spec.hole!=='no')throw Error('Choose lifting hole intent');
    // XY sketch becomes XZ plate; extrusion becomes centered transverse thickness.
    source=add('upright','rotate',{ax:1,ay:0,az:0,px:0,py:0,pz:0,angle:90},[source]);
    source=add('centered','translate',{dx:0,dy:depth/2,dz:0},[source]);
  }else{
    const outerRadius=positive('radius'),length=positive('length');
    if(nozzle||spec.section==='hollow'){
      const thickness=positive('thickness');if(thickness>=outerRadius)throw Error('Thickness must be smaller than radius');
      const section=add('section','annulus',{outerRadius,thickness}),path=add('path','line-path',{length});
      source=add('tube','sweep-annulus',{},[section,path]);
      if(nozzle){
        // Bore is explicit; owner supplies overlap and length, not hidden geometry.
        bore=add('bore-tool','solid-cylinder',{radius:outerRadius-thickness,length});
      }
    }else if(spec.section==='solid')source=add('solid','solid-cylinder',{radius:outerRadius,length});
    else throw Error('Choose solid or hollow section');
  }
  const placed=add('placed','place-on-surface',placement,[source,spec.host]);
  const attachment=add('attachment','trim-exterior',{},[placed,spec.host]);
  if(spec.pad==='yes'){
    if(['shell-lug','rectangular-attachment'].includes(spec.kind))throw Error('Circular reinforcement is not appropriate for this attachment.');
    const p=padSpec(positive('radius'),positive('padOuterRadius'),positive('padThickness'));
    const section=add('pad-section','annulus',{outerRadius:p.outerRadius,thickness:p.thickness});
    const path=add('pad-path','line-path',{length:positive('length')});
    const ring=add('pad-ring','sweep-annulus',{},[section,path]);
    const positioned=add('pad-position','place-on-surface',placement,[ring,spec.host]);
    pad=add('reinforcement','curved-pad',{bandThickness:p.bandThickness},[positioned,spec.host]);
  }else if(spec.pad&&spec.pad!=='no')throw Error('Choose reinforcement intent');
  let borePlacement=null;
  if(bore){
    borePlacement=add('bore-position','place-on-surface',placement,[bore,spec.host]);
    const hostPlan=hostCutPlan(features,spec.host),previous=hostPlan.tip;
    for(const f of hostPlan.updates)updates.set(f.id,f);
    opened=add('opened-host','subtract',{},[previous,borePlacement]);
    if(previous!==spec.host)for(const original of features){
      const f=updates.get(original.id)??original;
      if(f.op==='weld-interface'&&f.params.intent==='penetrating'&&f.inputs[1]===previous)updates.set(f.id,{...f,inputs:[f.inputs[0],opened]});
      if(f.op==='bore-inspection'&&f.inputs[0]===previous)updates.set(f.id,{...f,inputs:[opened,f.inputs[1]]});
    }
  }
  created.find(f=>f.id===attachment).params={assemblyLinks:{bore:borePlacement,pad}};
  return frameNewAssembly({features:created,updates:[...updates.values()],attachment,host:opened,intent:nozzle?'penetrating':'external',pad},features,spec.host);
}
