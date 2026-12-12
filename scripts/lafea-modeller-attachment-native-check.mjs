import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {createAttachmentNativeCheck} from '../src/app/modeller/attachment-native-check.js';

// Deterministic lifecycle witnesses; the Windows browser tests use the actual native worker.
const clients=[];
const createClient=(onResult,onError)=>{
 const c={onResult,onError,requests:[],destroyed:false,submit(req){this.requests.push(req);},destroy(){this.destroyed=true;}};
 clients.push(c);return c;
};
const solids=[['host',{}],['nozzle',{}]],settings=[.1,.1,.01],affected=new Set(['nozzle','weld']);
const receipt={results:[['host',{}],['nozzle',{}]],diagnostics:[]};
const check=createAttachmentNativeCheck({createClient,timeoutMs:45,idleMs:25});
const request=()=>check.check(solids,settings,affected);
let job=request(),a=clients.at(-1);
assert.deepEqual(a.requests[0],{solids,regions:[],tolerance:.1,angularTolerance:.1,volumeTolerance:.01});
await assert.rejects(request(),/still running/);
a.onResult(receipt);await job;
job=request();
assert.equal(clients.length,1);
assert.equal(a.requests.length,2);
a.onResult({results:[['host',{}]],diagnostics:[['nozzle','invalid cut']]});
await assert.rejects(job,/nozzle: invalid cut/);assert.equal(a.destroyed,true);
job=request();const b=clients.at(-1);
let resolved=false;job.then(()=>{resolved=true;},()=>{});
a.onResult(receipt);await Promise.resolve();assert.equal(resolved,false);
check.reset();await assert.rejects(job,/settings changed/);assert.equal(b.destroyed,true);
job=request();const c=clients.at(-1);
c.onResult(receipt);await job;
await wait(60);assert.equal(c.destroyed,true);
job=request();const d=clients.at(-1);
d.onError('Worker stopped');await assert.rejects(job,/Worker stopped/);assert.equal(d.destroyed,true);
job=request();const e=clients.at(-1);
await assert.rejects(job,/timed out/);assert.equal(e.destroyed,true);
await assert.rejects(check.check(solids,[0,.1,.01],affected),/valid geometry tolerances/);
check.reset();
console.log('Native preflight: reused valid worker; rejection, stale reply, reset, idle expiry, worker error and timeout passed.');
