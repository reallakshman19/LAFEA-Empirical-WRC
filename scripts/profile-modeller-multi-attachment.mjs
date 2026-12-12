/* global window, document, MutationObserver */
import {chromium} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';

const {values:opts}=parseArgs({options:{url:{type:'string'},model:{type:'string'},out:{type:'string'},revision:{type:'string'},
 pattern:{type:'string',default:'alternate'},channel:{type:'string',default:'chrome'},opens:{type:'string',default:'7'},edits:{type:'string',default:'10'}}});
if(!opts.url||!opts.model||!opts.out||!opts.revision)throw Error('Provide --url --model --out --revision');
const opens=Number(opts.opens),edits=Number(opts.edits);
if(!['alternate','unique'].includes(opts.pattern))throw Error('Use --pattern alternate or unique');
const diameterDelta=i=>opts.pattern==='unique'?(i===edits-1?0:2*(i+1)):(i%2===0?4:0);
if(![opens,edits].every(n=>Number.isSafeInteger(n)&&n>=2&&n<=30))throw Error('Sample counts must be 2–30');
const input=await readFile(opts.model),model=JSON.parse(input);
const attachment=model.features.find(f=>f.id==='N1-attachment'),screen=model.features.find(f=>f.id==='N1-wrc');
const nominal=model.features.find(f=>f.id==='N1-tube-section')??model.features.find(f=>f.id.startsWith('N1')&&f.op==='annulus');
if(!attachment||!screen||!nominal)throw Error('Use the saved two-nozzles-and-lug benchmark');
const baseOD=2*nominal.params.outerRadius;
const nominalFx=model.features.find(f=>f.id===screen.inputs[0])?.params.Fx;
if(!Number.isFinite(nominalFx))throw Error('Missing benchmark signed load');
const b=(p,name)=>p.getByRole('button',{name,exact:true});
const field=(p,name)=>p.getByLabel(name,{exact:true});
const tab=(p,name)=>p.getByRole('tab',{name,exact:true});
const openStatus=p=>p.locator('#model-status');
const ready=async p=>p.locator('#kernel-status[data-state=ready]').waitFor({state:'attached',timeout:60000});
const kernel=p=>p.locator('#kernel-status').innerText();
const openModel=p=>field(p,'Open model').setInputFiles({name:'two-nozzles-and-lug.local-stress.json',mimeType:'application/json',buffer:input});
const nativeStats=lines=>lines.map(line=>line.match(/OCCT: (\d+) constructed\D+(\d+) reused.*?worker round trip ([\d.]+) ms/)).filter(Boolean)
 .map(m=>({constructed:Number(m[1]),reused:Number(m[2]),roundTripMs:Number(m[3])}));
const browser=await chromium.launch({channel:opts.channel,headless:true});
const results={open:[],caseOnly:[],geometry:[],viewSwitch:[],wrcOpen:[],wrcReturn:[]};
let browserVersion,finalChanges=[];
try{
 browserVersion=browser.version();
 for(let i=0;i<opens;i++){
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.addInitScript(()=>{
   const kernelRecords=[],long=[];
   window.lafeaProfile={kernelRecords,long};
   try{new PerformanceObserver(list=>long.push(...list.getEntries().map(e=>({start:e.startTime,duration:e.duration})))).observe({type:'longtask',buffered:true});}catch{/* Observe when supported. */}
   document.addEventListener('DOMContentLoaded',()=>{
    const node=document.querySelector('#kernel-status');if(!node)return;
    new MutationObserver(()=>kernelRecords.push({at:performance.now(),state:node.dataset.state,source:node.dataset.source??null,text:node.textContent}))
     .observe(node,{subtree:true,childList:true,attributes:true,characterData:true});
   });
  });
  const page=await context.newPage();
  const workers=[];
  page.on('worker',worker=>{
   const record={name:new URL(worker.url()).pathname.split('/').at(-1),start:performance.now(),closed:null};
   workers.push(record);worker.on('close',()=>{record.closed=performance.now();});
  });
  const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
  const pageMetrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  const measure=async(list,operation)=>{
   const start=await page.evaluate(()=>({time:performance.now(),kernelIndex:window.lafeaProfile.kernelRecords.length}));
   const before=await pageMetrics(),workerIndex=workers.length,t=performance.now();
   await operation();
   const elapsedMs=performance.now()-t;
   const after=await pageMetrics();
   // Give the long-task observer one delivery turn without adding this wait to operation latency.
   await page.waitForTimeout(60);
   const trace=await page.evaluate(({time,kernelIndex,duration})=>{
    const p=window.lafeaProfile;
    return {kernel:p.kernelRecords.slice(kernelIndex).filter(e=>e.at<=time+duration+20),
     long:p.long.filter(e=>e.start>=time&&e.start<time+duration).map(e=>e.duration)};
   },{...start,duration:elapsedMs});
   list.push({elapsedMs,mainTaskMs:(after.TaskDuration-before.TaskDuration)*1000,
    mainScriptMs:(after.ScriptDuration-before.ScriptDuration)*1000,mainLayoutMs:(after.LayoutDuration-before.LayoutDuration)*1000,
    newWorkers:workers.slice(workerIndex).map(w=>({name:w.name,lifetimeMs:w.closed==null?null:w.closed-w.start})),
    adoptedResults:trace.kernel.filter(e=>e.state==='ready'&&e.source==='validated-edit').length,
    buildPendingEvents:trace.kernel.filter(e=>e.state==='pending').length,
    longTasksMs:trace.long,kernelReadyEvents:nativeStats(trace.kernel.filter(e=>e.state==='ready').map(e=>e.text))});
  };
  try{
   await page.goto(new URL('modeller.html',opts.url).href);
   await measure(results.open,async()=>{
    await openModel(page);await openStatus(page).filter({hasText:'Model opened'}).waitFor({state:'attached',timeout:10000});await ready(page);
   });
   if(!results.open.at(-1).kernelReadyEvents.length)results.open.at(-1).kernelReadyEvents=nativeStats([await kernel(page)]);
   console.log('Open',i+1,JSON.stringify(results.open.at(-1)));
   // Use the last, freshly opened model. Alternate or vary the candidate dimensions
   // to distinguish a repeated geometry cache hit from genuinely new construction.
   if(i!==opens-1)continue;
   for(let j=0;j<edits;j++){
    await tab(page,'Model').click();
    const group=page.locator('[data-case-id="N1-wrc"]'),menu=group.getByText('Manage case',{exact:true});
    if(!await menu.evaluate(node=>node.parentElement.open))await menu.click();
    await b(group,'Edit / rename').click();
    const d=page.getByRole('dialog',{name:'Edit load case'});
    await field(d,'Fx').fill(String(nominalFx+(j%2===0?500:0)));
    await measure(results.caseOnly,async()=>{
     await b(d,'Save load case').click();await d.waitFor({state:'hidden',timeout:7000}).catch(async error=>{throw Error('Case edit did not commit: '+await d.innerText(),{cause:error});});await ready(page);
    });
   }
   for(let j=0;j<edits;j++){
    await page.locator('[data-feature="N1-attachment"]').click();
    await b(page,'Edit attachment').click();
    const d=page.getByRole('dialog',{name:'Edit attachment'});
    await field(d,'Attachment outside diameter (mm)').fill(String(baseOD+diameterDelta(j)));
    await measure(results.geometry,async()=>{
     await b(d,'Apply attachment changes').click();await d.waitFor({state:'hidden',timeout:60000});await ready(page);
    });
    if(!results.geometry.at(-1).kernelReadyEvents.length)throw Error('Expected a recorded native geometry build after changing diameter');
    console.log('Geometry',j+1,JSON.stringify(results.geometry.at(-1)));
   }
   for(let j=0;j<edits;j++)for(const name of ['Mesh','View Result','Model']){
    await measure(results.viewSwitch,async()=>{
     await tab(page,name).click();await page.getByRole('tabpanel',{name,exact:true}).waitFor();
    });
   }
   for(let j=0;j<Math.min(edits,4);j++){
    await tab(page,'Model').click();
    const id=['N1','N2','L1'][j%3]+'-wrc';let wrc;
    await measure(results.wrcOpen,async()=>{
     const opened=context.waitForEvent('page');await b(page,'Send to WRC 537: '+id).click();wrc=await opened;
     await wrc.locator('.wrc__gov strong').waitFor();
    });
    await measure(results.wrcReturn,async()=>{
     await wrc.getByRole('button',{name:/Send result to model/}).click();
     await wrc.getByText(/Result received:/).waitFor();
     await page.locator('[data-wrc-screen="'+id+'"][data-state="calculated"]').waitFor({state:'attached'});
    });
    await wrc.close();await page.bringToFront();
   }
   await tab(page,'Model').click();
   const selected=await page.locator('[data-feature]').count();
   if(selected!==model.features.length)throw Error('Feature count changed unexpectedly: '+selected);
   const file=page.waitForEvent('download');await b(page,'Save model').click();const saved=JSON.parse(await readFile(await (await file).path(),'utf8'));
   const byId=new Map(saved.features.map(f=>[f.id,f]));
   if(model.features.some(f=>!byId.has(f.id)||byId.get(f.id).op!==f.op||JSON.stringify(byId.get(f.id).inputs)!==JSON.stringify(f.inputs)))
    throw Error('Feature graph changed unexpectedly');
   if(byId.get(nominal.id).params.outerRadius!==(baseOD+diameterDelta(edits-1))/2||
      byId.get(screen.inputs[0]).params.Fx!==nominalFx+(edits%2?500:0))throw Error('Timed edits did not apply the intended values');
   finalChanges=model.features.flatMap(f=>{
    const actual=byId.get(f.id).params;
    return [...new Set([...Object.keys(f.params),...Object.keys(actual)])].filter(key=>JSON.stringify(f.params[key])!==JSON.stringify(actual[key]))
     .map(key=>({id:f.id,key,before:f.params[key],after:actual[key]}));
   });
   console.log('Final parameter differences',JSON.stringify(finalChanges));
  }finally{await context.close();}
 }
}finally{await browser.close();}
const summary={revision:opts.revision,fixtureSha256:createHash('sha256').update(input).digest('hex'),
 fixtureFeatures:model.features.length,attachments:model.features.filter(f=>f.op==='trim-exterior').length,
 browser:browserVersion,viewport:'1440x900',pattern:opts.pattern,finalChanges,results};
await writeFile(opts.out,JSON.stringify(summary,null,2)+'\n');