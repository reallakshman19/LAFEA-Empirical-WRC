import { createLatestQueue } from './kernel-protocol.js';
export function createKernelClient(onResult,onError) {
  const queue=createLatestQueue();
  let worker=null;
  const submitted=new Map();
  function send(request) {
    if (!request) return;
    try {
      if (!worker) {
        worker=new Worker(new URL('./kernel-worker.js',import.meta.url),{type:'module'});
        const activeWorker=worker;
        worker.onmessage=({data})=>{
          if(worker!==activeWorker)return;
          const {accepted,next}=queue.finish(data.id),timing=submitted.get(data.id);submitted.delete(data.id);
          if (accepted) {
            if(data.error) onError(data.error);
            else onResult(data.result,timing?{roundTripMs:performance.now()-timing.started}:null);
          }
          if(worker===activeWorker)send(next);
        };
        worker.onerror=event=>{
          if(worker!==activeWorker)return;
          const message=event.message||'Geometry worker failed';
          restart();onError(message);
        };
        worker.onmessageerror=()=>{if(worker!==activeWorker)return;restart();onError('Geometry worker message could not be decoded');};
      }
      submitted.set(request.id,{started:performance.now()});worker.postMessage(request);
    } catch(error) { restart();onError(String(error?.message??error)); }
  }
  function restart() { worker?.terminate();worker=null;submitted.clear();queue.reset(); }
  return {submit(payload){send(queue.submit(payload));},restart,destroy:restart};
}
