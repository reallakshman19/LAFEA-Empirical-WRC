import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {benchmarkModel,sourceCase} from './fixtures/attachment-edit-model.js';
import {returnWrcCase} from './helpers/wrc-roundtrip.js';
import {calculateWrcAttachment} from '../src/app/wrc/wrc-calc.js';

const id='a1-nozzle-attachment',oldCase='a1-nozzle-wrc',newCase=id+'-wrc';
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const ready=page=>expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
async function load(page,m){
 await page.goto('/modeller.html');
 await page.getByLabel('Open model').setInputFiles({name:'reinforced-nozzle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(m))});
 await expect(page.locator('#model-status')).toContainText('Model opened');
 await ready(page);
}
async function download(page,name){
 const [d]=await Promise.all([page.waitForEvent('download',{timeout:15000}),button(page,name).click()]);
 return JSON.parse(await readFile(await d.path(),'utf8'));
}
async function open(page){
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 await page.locator('[data-feature="'+id+'"]').click();
 await button(page,'Edit attachment').click();
 return page.getByRole('dialog',{name:'Edit attachment'});
}
const field=(d,label)=>d.getByLabel(label,{exact:true});
test('A1 edits reinforced geometry, weld, and case atomically; invalid BRep leaves previous model intact',async({page})=>{
 test.setTimeout(170000);
 const original=benchmarkModel(false);await load(page,original);
 const {result}=await returnWrcCase(page,oldCase);
 const before=await result.getAttribute('data-stress');
 expect(Number(before)).toBeCloseTo(108.779556868,5);
 const d=await open(page);
 await field(d,'Attachment source length (mm)').fill('1');
 await button(d,'Apply attachment changes').click();
 await expect(d.getByRole('status')).toContainText(/trim|attachment|shape|body/i,{timeout:45000});
 await expect(button(d,'Apply attachment changes')).toBeEnabled({timeout:45000});
 await expect(d).toBeVisible();
 await button(d,'Cancel').click();
 expect(await download(page,'Save model')).toEqual(original);
 const e=await open(page);
 const pad=sourceCase.padOutsideDiameter+20,od=sourceCase.attachmentOutsideDiameter+10;
 await field(e,'Attachment outside diameter (mm)').fill(String(od));
 await field(e,'Attachment wall thickness (mm)').fill('17');
 await field(e,'Reinforcing pad outside diameter (mm)').fill(String(pad));
 await field(e,'Weld size (mm)').fill('7');
 await field(e,'Design pressure (MPa)').fill(String(sourceCase.designPressure+.05));
 await button(e,'Apply attachment changes').click();
 await expect(e).toBeHidden({timeout:45000});await ready(page);
 await expect(result).toHaveAttribute('data-state','stale');
 const saved=await download(page,'Save model');
 const byId=new Map(saved.features.map(f=>[f.id,f]));
 expect(saved.revision).toBe(original.revision+1);
 expect(saved.features.map(f=>f.id)).toEqual(original.features.map(f=>f.id));
 expect(byId.get('a1-nozzle-bore-tool').params.radius).toBe(od/2-17);
 expect(byId.get('a1-nozzle-pad-section').params.thickness).toBe((pad-od)/2);
 expect(byId.get('a1-nozzle-weld').params.size).toBe(7);
 const data=await download(page,'Export WRC case: '+oldCase);
 const direct=calculateWrcAttachment(data.case);expect(direct.ok).toBe(true);
 await returnWrcCase(page,oldCase);
 expect(Number(await result.getAttribute('data-stress'))).toBeCloseTo(direct.governing.stressIntensity,8);
 await button(page,'Undo').click();await ready(page);
 expect((await download(page,'Save model')).features).toEqual(original.features);
 await returnWrcCase(page,oldCase);
 await expect(result).toHaveAttribute('data-stress',before);
});


test('native candidate checks reuse one worker, retain exact geometry, and stop on model replacement',async({page})=>{
 test.setTimeout(150000);
 const workerEvents=[];
 page.on('worker',worker=>{
  if(!new URL(worker.url()).pathname.includes('kernel-worker'))return;
  const event={closed:false};workerEvents.push(event);
  worker.on('close',()=>{event.closed=true;});
 });
 const model=benchmarkModel(false);
 await load(page,model);
 const masses=()=>page.locator('#kernel-volumes > *').allTextContents();
 const baseline=await masses();expect(baseline.length).toBeGreaterThan(0);
 const originalOD=sourceCase.attachmentOutsideDiameter;
 for(const [i,od] of [originalOD+4,originalOD,originalOD+4,originalOD].entries()){
  const d=await open(page);
  await field(d,'Attachment outside diameter (mm)').fill(String(od));
  await button(d,'Apply attachment changes').click();
  await expect(d).toBeHidden({timeout:45000});await ready(page);
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-source','validated-edit');
  if(i%2===0)expect(await masses()).not.toEqual(baseline);
  else expect(await masses()).toEqual(baseline);
 }
 // Normal drawing geometry and independent candidate validation each own one worker.
 expect(workerEvents).toHaveLength(2);
 expect(workerEvents.every(e=>!e.closed)).toBe(true);
 expect((await download(page,'Save model')).features).toEqual(model.features);
 const result=await returnWrcCase(page,oldCase);
 expect(Number(await result.result.getAttribute('data-stress'))).toBeCloseTo(108.77955686824245,9);
 await page.getByRole('tab',{name:'Mesh',exact:true}).click();
 await page.getByText('Prepare mesh geometry',{exact:true}).click();
 const packet=await download(page,'Prepare and export native geometry');
 expect(packet.bodies.length).toBeGreaterThan(0);
 expect(packet.bodies.every(item=>item.state==='exported')).toBe(true);
 expect(packet.regions.filter(item=>item.state==='exported').map(item=>item.id)).toContain('a1-nozzle-host-inner');
 await expect(page.locator('#kernel-status')).toContainText('OCCT: 0 constructed');
 expect(workerEvents).toHaveLength(2);
 await page.getByLabel('Open model').setInputFiles({name:'reopened.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))});
 await expect(page.locator('#model-status')).toContainText('Model opened');
 await expect.poll(()=>workerEvents.slice(0,2).every(e=>e.closed)).toBe(true);
 await ready(page);expect(await masses()).toEqual(baseline);
 await expect(page.locator('[data-wrc-screen]')).toHaveCount(0);
});

test('A1 adds the first WRC case to existing geometry, without adding a body',async({page})=>{
 test.setTimeout(120000);
 const model=benchmarkModel(true),existing=benchmarkModel(false);
 const loadCase=existing.features.find(f=>f.op==='local-load').params;
 const screen=existing.features.find(f=>f.op==='wrc-screen').params;
 await load(page,model);
 const d=await open(page);
 await field(d,'Set up first WRC case').check();
 await field(d,'Load coordinate frame').selectOption(loadCase.frame);
 await field(d,'Force unit').selectOption(loadCase.forceUnit);await field(d,'Moment unit').selectOption(loadCase.momentUnit);
 for(const [key,label] of [['Fx','Fx'],['Fy','Fy'],['Fz','Fz'],['Mx','Mx'],['My','My'],['Mz','Mz'],['rx','Application offset local X (mm)'],['ry','Application offset local Y (mm)'],['rz','Application offset local Z (mm)']])
  await field(d,label).fill(String(loadCase[key]));
 for(const [key,label] of [['designPressure','Design pressure (MPa)'],['corrosionAllowance','Shell corrosion allowance (mm)'],['Kn','Membrane SCF Kn'],['Kb','Bending SCF Kb']])
  await field(d,label).fill(String(screen[key]));
 for(const [key,label] of [['pressureStressMethod','Pressure stress method'],['coordinate','Gamma interpolation'],['thrustBasis','Entered nozzle pressure thrust']])
  await field(d,label).selectOption(screen[key]);
 await button(d,'Apply attachment changes').click();await expect(d).toBeHidden();
 const saved=await download(page,'Save model');
 expect(saved.features.slice(0,model.features.length)).toEqual(model.features);
 expect(saved.features.slice(model.features.length).map(f=>f.op)).toEqual(['local-load','wrc-screen']);
 const {result}=await returnWrcCase(page,newCase);
 expect(Number(await result.getAttribute('data-stress'))).toBeCloseTo(108.779556868,5);
 await expect(result.locator('tbody tr')).toHaveCount(16);
});
