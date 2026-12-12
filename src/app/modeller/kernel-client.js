import { createLatestQueue } from './kernel-protocol.js';
let workerSerial=0;
export function createKernelClient(onResult,onError) {
  const queue=createLatestQueue();
  let worker=null;
  const submitted=new Map();
  function send(request) {
    if (!request) return;
    try {
      if (!worker) {
        worker=new Worker(new URL('./kernel-worker.js',import.meta.url),{type:'module'});
        const activeWorker=worker,namespace=++workerSerial;
        worker.onmessage=({data})=>{
          if(worker!==activeWorker)return;
          const {accepted,next}=queue.finish(data.id),timing=submitted.get(data.id);submitted.delete(data.id);
          if (accepted) {
            if(data.error) onError(data.error);
            else {
              // Different workers can assign the same local generation to different shapes.
              // Bind UI face/edge picks to this worker as well as to that generation.
              for(const [,body] of data.result.results)body.key=namespace+':'+body.key;
              onResult(data.result,timing?{roundTripMs:performance.now()-timing.started}:null);
            }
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
  return {submit(payload){send(queue.submit(payload));},restart,destroy:restart,
    idle:()=>submitted.size===0,
    setHandlers(result,error){if(submitted.size)throw Error('Kernel worker still has an active request');onResult=result;onError=error;}};
}
