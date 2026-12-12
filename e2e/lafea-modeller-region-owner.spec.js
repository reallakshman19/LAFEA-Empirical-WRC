import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {benchmarkModel,benchmarkInputs} from './fixtures/attachment-edit-model.js';
import {engineeringTemplate} from '../src/app/modeller/engineering-template.js';

const parts=['inner','outer','start','end'].map(role=>'a1-nozzle-host-'+role);
async function openModel(page,model){
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 await page.getByLabel('Open model').setInputFiles({name:'ownership.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))});
 await expect(page.locator('#model-status')).toContainText('Model opened');
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
}
async function prepare(page){
 const [dl]=await Promise.all([page.waitForEvent('download',{timeout:45000}),page.getByRole('button',{name:'Prepare and export native geometry',exact:true}).click()]);
 return JSON.parse(await readFile(await dl.path(),'utf8'));
}

test('native worker identity refuses 20 foreign region observations with matching local IDs and keeps 20 same-worker STEP witnesses',async({page})=>{
 test.setTimeout(230000);
 await page.addInitScript(()=>{
  const RealWorker=window.Worker;
  const audit=window.__regionWorkerAudit={first:null,seen:[],injected:[],arm:false};
  window.Worker=class extends RealWorker{
   constructor(url,...args){
    super(url,...args);
    if(!String(url).includes('kernel-worker'))return;
    this.addEventListener('message',event=>{
     const r=event.data?.result;
     if(!Array.isArray(r?.regions))return;
     const body=new Map(r.results).get('a1-nozzle-opened-host');
     if(!body)return;
     const ids=new Set(body.mesh.faceGroups.map(f=>f.faceId));
     audit.first??=body.nativeSession;
     audit.seen.push(body.nativeSession);
     if(!audit.arm||body.nativeSession===audit.first)return;
     for(const [id,observation] of r.regions){
      if(observation.state!=='resolved'||observation.target!=='a1-nozzle-opened-host')continue;
      // Keep the actual local generation, IDs, area and source fields. Change
      // only the origin to that of a different, real browser CAD worker.
      audit.injected.push({id,owner:body.nativeSession,foreign:audit.first,
       localMatch:body.generation===observation.nativeGeneration&&observation.nativeFaceIds.every(f=>ids.has(f))});
      observation.nativeSession=audit.first;
     }
    });
   }
  };
 });
 await page.goto('/modeller.html');await openModel(page,benchmarkModel(false));
 const foreign=await page.evaluate(()=>window.__regionWorkerAudit.first);
 expect(foreign).toMatch(/^[a-f0-9]{32}$/);
 let refused=0,same=0,injected=0;
 const sessions=new Set([foreign]);
 for(let i=1;i<=5;i++){
  await page.goto('/modeller.html');
  await page.evaluate(foreign=>{Object.assign(window.__regionWorkerAudit,{first:foreign,arm:true});},foreign);
  await openModel(page,engineeringTemplate('nozzle-on-pipe',{...benchmarkInputs,attachmentOD:benchmarkInputs.attachmentOD+i,geometryOnly:false}));
  for(const id of parts){
   const row=page.locator('#region-status [data-region="'+id+'"]');
   await expect(row).toHaveAttribute('data-state','unresolved');
   await expect(row).toContainText('different or unknown worker session');refused++;
  }
  await page.getByRole('tab',{name:'Mesh',exact:true}).click();
  const panel=page.locator('#mesh-preparation');
  if(await panel.getAttribute('open')===null)await panel.locator(':scope > summary').click();
  const mixed=await prepare(page);
  for(const id of parts){
   expect(mixed.engineering.regionOwnership.find(x=>x.id===id)).toMatchObject({state:'unresolved',displayFaces:[]});
   // The separate native writer saw its own, unmodified geometry and faces.
   expect(mixed.regions.find(x=>x.id===id)?.state).toBe('exported');
  }
  await page.evaluate(()=>{window.__regionWorkerAudit.arm=false;});
  const clean=await prepare(page);
  for(const id of parts){
   const owned=clean.engineering.regionOwnership.find(x=>x.id===id),region=clean.regions.find(x=>x.id===id);
   expect(owned?.state).toBe('mapped');expect(owned.displayFaces.length).toBeGreaterThan(0);
   expect(region?.state).toBe('exported');expect(region.faces.length).toBeGreaterThan(0);
   expect(region.faces.every(x=>x.step.startsWith('ISO-10303-21;'))).toBe(true);
   same++;
  }
  expect(JSON.stringify(clean)).not.toContain('nativeSession');
  const record=await page.evaluate(()=>window.__regionWorkerAudit);
  expect(record.injected.length).toBeGreaterThanOrEqual(4);
  expect(record.injected.every(x=>x.localMatch&&x.owner!==x.foreign)).toBe(true);
  record.seen.forEach(id=>sessions.add(id));injected+=record.injected.length;
 }
 expect([refused,same]).toEqual([20,20]);
 expect(sessions.size).toBeGreaterThanOrEqual(6);
 console.log(JSON.stringify({foreignRejected:refused,sameWorkerExported:same,distinctSessions:sessions.size,injected}));
});

test('same-worker display area mismatch is advisory and preserves all native STEP regions',async({page})=>{
 test.setTimeout(100000);
 await page.addInitScript(()=>{
  const RealWorker=window.Worker;
  const fault=window.__nativeDisplayAreaFault={armed:true,count:0};
  window.Worker=class extends RealWorker{
   constructor(url,...args){
    super(url,...args);
    if(!String(url).includes('kernel-worker'))return;
    this.addEventListener('message',event=>{
     const result=event.data?.result;
     if(!fault.armed||!result?.preparation)return;
     const observation=new Map(result.regions).get('a1-nozzle-host-inner');
     const body=new Map(result.results).get(observation?.target);
     const group=body?.mesh?.faceGroups.find(g=>g.faceId===observation?.nativeFaceIds?.[0]);
     if(!group||observation.nativeSession!==body.nativeSession||observation.nativeGeneration!==body.generation)return;
     group.area*=2;fault.count++;
    });
   }
  };
 });
 await page.goto('/modeller.html');await openModel(page,benchmarkModel(false));
 await page.getByRole('tab',{name:'Mesh',exact:true}).click();
 await page.getByText('Prepare mesh geometry',{exact:true}).click();
 const damaged=await prepare(page);
 expect(await page.evaluate(()=>window.__nativeDisplayAreaFault.count)).toBe(1);
 expect(damaged.engineering.regionOwnership.find(x=>x.id===parts[0])).toMatchObject({state:'unresolved',code:'display-area-unverified',displayFaces:[]});
 expect(damaged.warnings.some(s=>s.includes(parts[0]+': Native face area disagrees'))).toBe(true);
 expect(damaged.regions).toHaveLength(4);
 expect(damaged.regions.every(r=>r.state==='exported'&&r.faces.length>0)).toBe(true);
 expect(damaged.bodies.every(b=>b.state==='exported')).toBe(true);
 for(const id of parts.slice(1))expect(damaged.engineering.regionOwnership.find(x=>x.id===id)?.state).toBe('mapped');
 await page.evaluate(()=>{window.__nativeDisplayAreaFault.armed=false;});
 const clean=await prepare(page);
 expect(clean.engineering.regionOwnership.filter(r=>parts.includes(r.id)).every(r=>r.state==='mapped')).toBe(true);
 expect(clean.engineering.regionOwnership.filter(r=>parts.includes(r.id))).toHaveLength(4);
 expect(clean.warnings.some(s=>s.includes('Native face area disagrees'))).toBe(false);
 for(const r of clean.regions){
  const prior=damaged.regions.find(x=>x.id===r.id);
  expect(r.nativeAreaMm2).toBe(prior.nativeAreaMm2);
  // OCCT assigns a sequence label to the product on every export, including in DATA.
  const data=face=>face.step.slice(face.step.indexOf('DATA;')).replace(/'Open CASCADE STEP translator ([\d.]+) \d+'/g,"'Open CASCADE STEP translator $1'");
  expect(r.faces.map(data)).toEqual(prior.faces.map(data));
 }
});
