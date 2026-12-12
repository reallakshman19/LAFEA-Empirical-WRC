import {createKernelClient} from './kernel-client.js';

/** One isolated worker per editor session; only the same native kernel may validate a candidate. */
export function createAttachmentNativeCheck({createClient=createKernelClient,timeoutMs=30000,idleMs=45000}={}){
 let kernel=null,active=null,idle=null,generation=0;
 const clearIdle=()=>{clearTimeout(idle);idle=null;};
 const release=()=>{
  clearIdle();generation++;
  const previous=kernel;kernel=null;previous?.destroy();
 };
 const finish=(error,discard)=>{
  const job=active;if(!job)return;
  active=null;clearTimeout(job.timer);
  if(discard)release();
  else idle=setTimeout(release,idleMs);
  if(error)job.reject(Error(error));else job.resolve();
 };
 function client(){
  if(kernel)return kernel;
  const stamp=++generation;
  kernel=createClient(({results,diagnostics})=>{
   if(stamp!==generation||!active)return;
   const found=new Set(results.map(([id])=>id)),errors=new Map(diagnostics);
   const missing=[...active.required].find(id=>!found.has(id));
   const error=missing?missing+': '+(errors.get(missing)??'The new native shape could not be built.'):'';
   // A rejected candidate does not warm a later accepted one.
   finish(error,Boolean(error));
  },message=>{if(stamp===generation)finish(message||'Geometry validation failed.',true);});
  return kernel;
 }
 return {
  check(solids,settings,affected){
   if(settings.some(x=>!Number.isFinite(x)||x<=0))return Promise.reject(Error('Set valid geometry tolerances before applying the edit.'));
   if(active)return Promise.reject(Error('Another attachment geometry check is still running.'));
   clearIdle();
   const [tolerance,angularTolerance,volumeTolerance]=settings;
   return new Promise((resolve,reject)=>{
    active={resolve,reject,required:new Set(solids.map(([id])=>id).filter(id=>affected.has(id))),
      timer:setTimeout(()=>finish('Geometry validation timed out. The previous model remains unchanged.',true),timeoutMs)};
    try{client().submit({solids,regions:[],tolerance,angularTolerance,volumeTolerance});}
    catch(error){finish(String(error?.message??error),true);}
   });
  },
  reset(message='The model or geometry settings changed. Reopen the attachment editor.'){
   if(active)finish(message,true);else release();
  }
 };
}
