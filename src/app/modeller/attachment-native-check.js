import {createKernelClient} from './kernel-client.js';

/** One isolated worker per editor session; only the same native kernel may validate a candidate. */
export function createAttachmentNativeCheck({createClient=createKernelClient,timeoutMs=30000,idleMs=45000}={}){
 let kernel=null,active=null,idle=null,generation=0,ready=null;
 const clearIdle=()=>{clearTimeout(idle);idle=null;};
 const release=()=>{
  clearIdle();generation++;ready=null;
  const previous=kernel;kernel=null;previous?.destroy();
 };
 const finish=(error,discard,receipt)=>{
  const job=active;if(!job)return;
  active=null;clearTimeout(job.timer);
  if(discard)release();
  else {ready=receipt;idle=setTimeout(release,idleMs);}
  if(error)job.reject(Error(error));else job.resolve(receipt);
 };
 function bind(standby){
  const stamp=++generation;
  const result=(data,timing)=>{
   const {results,diagnostics}=data;
   if(stamp!==generation||!active)return;
   const found=new Set(results.map(([id])=>id)),errors=new Map(diagnostics);
   const missing=[...active.required].find(id=>!found.has(id));
   const error=missing?missing+': '+(errors.get(missing)??'The new native shape could not be built.'):'';
   // A rejected candidate does not warm a later accepted one.
   finish(error,Boolean(error),{data,timing});
  };
  const error=message=>{
   if(stamp!==generation)return;
   if(active)finish(message||'Geometry validation failed.',true);
   else release(); // A receipt cannot outlive the worker holding its exact geometry.
  };
  if(standby){standby.setHandlers(result,error);kernel=standby;}
  else kernel=createClient(result,error);
  return kernel;
 }
 return {
  check(solids,settings,affected,regions=[]){
   if(settings.some(x=>!Number.isFinite(x)||x<=0))return Promise.reject(Error('Set valid geometry tolerances before applying the edit.'));
   if(active)return Promise.reject(Error('Another attachment geometry check is still running.'));
   clearIdle();ready=null;
   const [tolerance,angularTolerance,volumeTolerance]=settings;
   return new Promise((resolve,reject)=>{
    active={resolve,reject,required:new Set(solids.map(([id])=>id).filter(id=>affected.has(id))),
      timer:setTimeout(()=>finish('Geometry validation timed out. The previous model remains unchanged.',true),timeoutMs)};
    try{(kernel??bind()).submit({solids,regions,tolerance,angularTolerance,volumeTolerance});}
    catch(error){finish(String(error?.message??error),true);}
   });
  },
  take(receipt,standby){
   if(!receipt||ready!==receipt||active||!kernel?.idle())return null;
   clearIdle();generation++;ready=null;
   const accepted=kernel;kernel=null;
   if(standby?.idle()){
    bind(standby);idle=setTimeout(release,idleMs);
   }else standby?.destroy();
   return accepted;
  },
  reset(message='The model or geometry settings changed. Reopen the attachment editor.'){
   if(active)finish(message,true);else release();
  }
 };
}
