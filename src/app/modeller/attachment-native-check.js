import {createKernelClient} from './kernel-client.js';

export function checkAttachmentNative(solids,settings,affected){
 if(settings.some(x=>!Number.isFinite(x)||x<=0))return Promise.reject(Error('Set valid geometry tolerances before applying the edit.'));
 const [tolerance,angularTolerance,volumeTolerance]=settings;
 return new Promise((resolve,reject)=>{
  const finish=error=>{clearTimeout(timer);kernel.destroy();if(error)reject(Error(error));else resolve();};
  const kernel=createKernelClient(({results,diagnostics})=>{
   const found=new Set(results.map(([id])=>id)),errors=new Map(diagnostics);
   const missing=solids.map(([id])=>id).find(id=>affected.has(id)&&!found.has(id));
   finish(missing?missing+': '+(errors.get(missing)??'The new native shape could not be built.'):'');
  },finish);
  const timer=setTimeout(()=>finish('Geometry validation timed out. The previous model remains unchanged.'),30000);
  kernel.submit({solids,regions:[],tolerance,angularTolerance,volumeTolerance});
 });
}
