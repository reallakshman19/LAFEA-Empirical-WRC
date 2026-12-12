import {test,expect} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {benchmarkModel,sourceCase} from './fixtures/attachment-edit-model.js';

const id='a1-nozzle-attachment';
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const kernel=page=>page.locator('#kernel-status');
const ready=page=>expect(kernel(page)).toHaveAttribute('data-state','ready',{timeout:90000});
const tab=(page,name)=>page.getByRole('tab',{name,exact:true}).click();
async function download(page,name){
 const [d]=await Promise.all([page.waitForEvent('download',{timeout:40000}),button(page,name).click()]);
 return JSON.parse(await readFile(await d.path(),'utf8'));
}
async function load(page,original){
 await page.addInitScript(()=>{
  const RealWorker=window.Worker;
  let serial=0,retired=null;
  const audit=window.__workerFaultAudit={mode:null,events:[],replay(){
   if(!retired)throw Error('No retired reply saved');
   retired();
  }};
  window.Worker=class extends RealWorker{
   constructor(url,...args){
    super(url,...args);
    if(!String(url).includes('kernel-worker'))return;
    const worker=++serial;
    // Observe a real worker reply; inject only at the browser transport boundary.
    this.addEventListener('message',event=>{
     if(!event.data?.result?.results?.some(([id])=>id==='a1-nozzle-attachment'))return;
     const mode=audit.mode;
     audit.events.push({worker,mode});
     if(!mode)return;
     audit.mode=null;
     const receiver=this.onmessage,error=this.onerror;
     const late=structuredClone(event.data);
     retired=()=>receiver.call(this,new MessageEvent('message',{data:late}));
     event.stopImmediatePropagation();
     if(mode==='after-result')receiver.call(this,event);
     // Synchronous by design for the after-result case: force the narrow interval
     // before the awaiting editor gets its promise continuation. This is not
     // evidence that browser-scheduled error events naturally interleave here.
     error.call(this,new ErrorEvent('error',{message:'Controlled native worker failure'}));
    });
   }
  };
 });
 await page.goto('/modeller.html');
 await page.getByLabel('Open model').setInputFiles({name:'reinforced-nozzle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});
 await expect(page.locator('#model-status')).toContainText('Model opened');
 await ready(page);
}
async function edit(page,od,mode){
 await tab(page,'Model');
 await page.locator('[data-feature="'+id+'"]').click();
 await button(page,'Edit attachment').click();
 const d=page.getByRole('dialog',{name:'Edit attachment'});
 await d.getByLabel('Attachment outside diameter (mm)',{exact:true}).fill(String(od));
 if(mode)await page.evaluate(mode=>{window.__workerFaultAudit.mode=mode;},mode);
 await button(d,'Apply attachment changes').click();
 return d;
}
const replay=(page)=>page.evaluate(()=>window.__workerFaultAudit.replay());
async function exportVerified(page,original,od){
 const m=await download(page,'Save model');
 expect(m.revision).toBe(original.revision+1);
 expect(m.features.find(f=>f.id==='a1-nozzle-section').params.outerRadius).toBe(od/2);
 await tab(page,'Mesh');
 await page.getByText('Prepare mesh geometry',{exact:true}).click();
 const p=await download(page,'Prepare and export native geometry');
 expect(p.revision).toBe(m.revision);
 expect(p.bodies).toHaveLength(3);
 for(const b of p.bodies){
  expect(b.state).toBe('exported');
  expect(b.step).toMatch(/^ISO-10303-21;/);
  expect(b.step.trimEnd()).toMatch(/END-ISO-10303-21;$/);
 }
 const inner=p.regions.find(r=>r.id==='a1-nozzle-host-inner');
 expect(inner?.state).toBe('exported');
 expect(inner?.faces.length).toBeGreaterThan(0);
 if(process.env.LAFEA_WORKER_FAULT_EVIDENCE)await writeFile(join(process.env.LAFEA_WORKER_FAULT_EVIDENCE,'retry-'+od+'.json'),JSON.stringify(p));
 return p;
}

test('worker error before delivery rejects edit; retired reply cannot replace retry or its STEP regions',async({page})=>{
 test.setTimeout(130000);
 const original=benchmarkModel(false),baseOD=sourceCase.attachmentOutsideDiameter;
 await load(page,original);
 const d=await edit(page,baseOD+2,'before-result');
 await expect(d.getByRole('status')).toContainText('Controlled native worker failure');
 await expect(d).toBeVisible();
 await button(d,'Cancel').click();
 expect(await download(page,'Save model')).toEqual(original);
 await replay(page);
 expect(await download(page,'Save model')).toEqual(original);
 const retry=await edit(page,baseOD+4);await expect(retry).toBeHidden({timeout:90000});await ready(page);
 await replay(page);
 const p=await exportVerified(page,original,baseOD+4);
 expect(p.engineering.regionOwnership.find(r=>r.id==='a1-nozzle-host-inner')?.state).toBe('mapped');
 const events=await page.evaluate(()=>window.__workerFaultAudit.events);
 expect(new Set(events.map(e=>e.worker)).size).toBeGreaterThanOrEqual(3);
});

test('a worker lost after delivering validation is not promoted; ordinary rebuild retains STEP regions',async({page})=>{
 test.setTimeout(130000);
 const original=benchmarkModel(false),od=sourceCase.attachmentOutsideDiameter+6;
 await load(page,original);
 const d=await edit(page,od,'after-result');
 await expect(d).toBeHidden({timeout:90000});await ready(page);
 await expect(kernel(page)).toHaveAttribute('data-source','fresh-request');
 await replay(page);
 await expect(kernel(page)).toHaveAttribute('data-source','fresh-request');
 await exportVerified(page,original,od);
});
