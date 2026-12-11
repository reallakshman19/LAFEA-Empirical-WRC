import {isSolid} from './solid-operations.js';
import {isSurfaceHost,surfaceFrame} from './surface-frame.js';
/** Place any existing local solid; keep source/host separate and use native exterior trim. */
export function customExternalAssembly(spec,features,values){
  const host=values.get(spec.host),source=values.get(spec.source);
  if(!isSurfaceHost(host)||!isSolid(source)||spec.source===spec.host)throw Error('Choose a distinct existing attachment solid and native shell host');
  const prefix=String(spec.prefix??'').trim();if(!prefix)throw Error('Enter an assembly feature prefix');
  const params=Object.fromEntries(['station','azimuth','offset','inclination','roll'].map(k=>[k,spec[k]]));
  surfaceFrame(host,params);
  if(params.offset>=0)throw Error('Use a negative starting offset to overlap the host before trimming');
  const placed=prefix+'-placed',attachment=prefix+'-attachment',ids=new Set(features.map(f=>f.id));
  if(ids.has(placed)||ids.has(attachment))throw Error('Assembly feature already exists');
  return {features:[{id:placed,op:'place-on-surface',params,inputs:[spec.source,spec.host]},{id:attachment,op:'trim-exterior',params:{},inputs:[placed,spec.host]}],attachment,host:spec.host,intent:'external',pad:null};
}
