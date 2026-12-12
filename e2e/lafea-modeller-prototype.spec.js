import {expect,test} from '@playwright/test';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {returnWrcCase,sendWrcCase} from './helpers/wrc-roundtrip.js';

test('MP9: six modeller journeys on one freshly built nozzle',async({page},testInfo)=>{
 test.setTimeout(150000);page.setDefaultTimeout(15000);
 await page.setViewportSize({width:1400,height:900});
 const evidence=process.env.MP9_EVIDENCE, timings=[];
 if(evidence)await mkdir(evidence,{recursive:true});
 const ready=()=>expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:45000});
 const tab=name=>page.getByRole('tab',{name,exact:true}).click();
 const button=name=>page.getByRole('button',{name,exact:true});
 const canvas=page.locator('#canvas');
 const row=page.locator('[data-wrc-screen="mp9-wrc"]');
 const sameScreen=async()=>{
   const bounds=await page.evaluate(()=>({scroll:document.documentElement.scrollHeight,height:innerHeight,
    width:document.documentElement.scrollWidth,viewport:innerWidth,top:scrollY}));
   expect(bounds.scroll).toBeLessThanOrEqual(bounds.height+1);
   expect(bounds.width).toBeLessThanOrEqual(bounds.viewport+1);
   expect(bounds.top).toBe(0);
 };
 async function step(name,run){await test.step(name,async()=>{
   const start=performance.now();await run();await sameScreen();timings.push({name,elapsedMs:Math.round(performance.now()-start)});
 });}
 async function save(file){
   const [download]=await Promise.all([page.waitForEvent('download'),button('Save model').click()]);
   if(evidence&&file)await download.saveAs(join(evidence,file));
   return {path:await download.path(),data:JSON.parse(await readFile(await download.path(),'utf8'))};
 }
 await page.goto('/modeller.html');
 let originalStress,originalLength;
 await step('J1 Build a nozzle from blank',async()=>{
   await expect(page.locator('[data-feature]')).toHaveCount(0);
   await button('Start guided model').click();
   const d=page.getByRole('dialog',{name:'Build a 3D model'});
   const fill=async m=>{for(const [id,v] of Object.entries(m))await d.locator('input[name="'+id+'"]').fill(String(v));};
   const choose=async m=>{for(const [id,v] of Object.entries(m))await d.locator('select[name="'+id+'"]').selectOption(v);};
   const click=name=>d.getByRole('button',{name,exact:true}).click();
   await d.getByRole('combobox',{name:'Geometry type',exact:true}).selectOption('nozzle-on-pipe');
   await fill({prefix:'mp9',hostOD:220,hostWall:20,hostLength:300,attachmentOD:60,attachmentWall:5,projection:75,overlap:25,station:150,azimuth:0,weldSize:5});
   await choose({weldType:'groove'});
   await d.getByText('Geometry settings (required)',{exact:true}).click();
   await fill({tolerance:.001});await choose({createRegions:'yes'});
   await click('Continue');
   await fill({Fx:500,Fy:-400,Fz:3000,Mx:-150000,My:-250000,Mz:-80000,pressure:1,corrosionAllowance:0});
   await choose({thrustBasis:'excluded',forceUnit:'N',momentUnit:'N·mm'});
   await d.getByText('WRC method settings and optional allowables',{exact:true}).click();
   await fill({Kn:1,Kb:1});await choose({pressureMethod:'THIN',coordinate:'LINEAR_GAMMA'});
   await click('Continue');await click('Create model and WRC inputs');
   await expect(d).toBeHidden();await ready();
   await expect(page.locator('[data-feature="mp9-attachment"]')).toBeVisible();
 });
 await step('J2 Edit linked drawing and load, then undo',async()=>{
   await returnWrcCase(page,'mp9-wrc');
   originalStress=await row.getAttribute('data-stress');
   await tab('Model');
   await page.locator('#drawing-inputs-toggle').click();
   const length=page.getByRole('spinbutton',{name:'Cylinder length (mm)',exact:true});
   originalLength=await length.inputValue();expect(originalLength).toBe('300');
   const host=page.locator('[data-kernel-feature="mp9-opened-host"]');
   const volume=Number(await host.getAttribute('data-volume'));
   await length.fill('330');await length.press('Tab');
   await expect(row).toHaveAttribute('data-state','stale');
   await ready();
   expect(Number(await host.getAttribute('data-volume'))).toBeGreaterThan(volume);
   await button('Undo').click();await ready();
   const inputs=page.locator('#drawing-inputs-toggle');
   if(await inputs.getAttribute('aria-expanded')==='false')await inputs.click();
   await expect(length).toHaveValue(originalLength);
   await expect(host).toHaveAttribute('data-volume',String(volume));
   await page.locator('#feature-utilities > summary').click();
   await page.getByText('Engineering parameters',{exact:true}).click();
   const force=page.getByLabel('mp9-load · Fz',{exact:true});
   await force.fill('6000');await force.press('Tab');
   await returnWrcCase(page,'mp9-wrc');
   await expect(row).not.toHaveAttribute('data-stress',originalStress);
   await button('Undo').click();
   await returnWrcCase(page,'mp9-wrc');
   expect(Math.abs(Number(await row.getAttribute('data-stress'))-Number(originalStress))).toBeLessThan(1e-10);
 });
 await step('J3 Diagnose a failed feature and isolate the nozzle',async()=>{
   await tab('Model');
   await button('New feature').click();
   await page.getByLabel('Feature name').fill('intentional-invalid');
   await page.getByLabel('Operation').selectOption('solid-box');
   for(const [axis,value] of [['X',0],['Y',10],['Z',10]]) await page.getByLabel(axis+' length (mm)',{exact:true}).fill(String(value));
   await button('Apply feature').click();
   await expect(page.locator('[data-feature-row="intentional-invalid"]')).toHaveAttribute('data-state','failed');
   await expect(page.locator('[data-feature="intentional-invalid"]')).toHaveAttribute('title',/positive/i);
   await button('Undo').click();
   await expect(page.locator('[data-feature="intentional-invalid"]')).toHaveCount(0);
   await page.locator('[data-feature="mp9-attachment"]').click();
   await button('Isolate selected').click();
   await expect(canvas).toHaveAttribute('data-hidden','mp9-opened-host');
   await button('Zoom to selected').click();
   const [image]=await Promise.all([page.waitForEvent('download'),button('Save PNG').click()]);
   expect(image.suggestedFilename()).toMatch(/^local-stress-model-r\d+\.png$/u);
   expect((await readFile(await image.path())).subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
   if(evidence)await image.saveAs(join(evidence,'mp9-isolated.png'));
   await button('Show all').click();
   await expect(canvas).toHaveAttribute('data-hidden','');
 });
 await step('J4 Send, calculate and return immutable WRC result',async()=>{
   const calc=await sendWrcCase(page,'mp9-wrc');
   await expect(calc.locator('.wrc__gov strong')).toHaveText('17.70 MPa');
   await expect(calc.locator('.wrc__gov b')).toHaveText('Al');
   await calc.getByRole('button',{name:/Send result to model/}).click();
   await expect(row).toHaveAttribute('data-state','calculated');
   await expect(row.locator('tbody tr')).toHaveCount(8);
   expect(Math.abs(Number(await row.getAttribute('data-stress'))-Number(originalStress))).toBeLessThan(1e-10);
   const closed=calc.waitForEvent('close');
   await calc.getByRole('button',{name:'Return to modeller',exact:true}).click();await closed;
   await expect(canvas).toHaveAttribute('data-stress-points','4');
 });
 await step('J5 Author support/pressure, check geometry and export a current native mesh packet',async()=>{
   await tab('Mesh');
   const prep=page.locator('#mesh-preparation');
   await prep.locator(':scope > summary').click();
   await prep.getByText('Supports and pressure',{exact:true}).click();
   await prep.getByLabel('Intent type',{exact:true}).selectOption('support-intent');
   await prep.getByLabel('Intent name',{exact:true}).fill('mp9-support');
   await prep.getByLabel('Native region for intent',{exact:true}).selectOption('mp9-host-start');
   for(const axis of ['X','Y','Z'])await prep.getByLabel('Restrain global '+axis+' translation',{exact:true}).selectOption('fixed');
   await prep.getByRole('button',{name:'Add mesh intent'}).click();
   await expect(prep).toContainText('Saved mp9-support');
   await prep.getByLabel('Intent type',{exact:true}).selectOption('pressure-intent');
   await prep.getByLabel('Intent name',{exact:true}).fill('mp9-pressure');
   await prep.getByLabel('Native region for intent',{exact:true}).selectOption('mp9-host-inner');
   await prep.getByLabel('Pressure for mesh (MPa)',{exact:true}).fill('1');
   await prep.getByLabel('Thrust basis for mesh pressure',{exact:true}).selectOption('excluded');
   await prep.getByRole('button',{name:'Add mesh intent'}).click();
   await expect(prep).toContainText('Saved mp9-pressure');
   await expect(prep.locator('#mesh-handoff-summary')).toContainText('Pressure: 1 mapped to CAD');
   await prep.getByRole('button',{name:'Load current native regions'}).click();
   await prep.getByLabel('Local solid mesh region (optional)').selectOption('mp9-host-start');
   await prep.getByText('Suggest mesh sizes from native wall',{exact:true}).click();
   for(const [name,value] of [['Elements through wall','2'],['Far-field/local size ratio','2.4'],['Influence distance / wall thickness','2']])
     await prep.getByLabel(name,{exact:true}).fill(value);
   await prep.getByRole('button',{name:'Apply suggested sizes'}).click();
   await expect(prep.locator('#prepare-size')).toHaveValue('24');
   const health=prep.locator('#geometry-health');await health.locator('summary').click();
   await health.getByRole('button',{name:'Check geometry'}).click();
   await expect(health.locator('[data-health-body]')).toHaveCount(2);
   await expect(health.locator('[data-health-body][data-state="invalid"]')).toHaveCount(0);
   await prep.getByText('Gmsh command and density sweep',{exact:true}).click();
   await prep.getByLabel('STEP distance tolerance (mm)',{exact:true}).fill('.001');
   await prep.getByLabel('STEP measure relative tolerance',{exact:true}).fill('.0001');
   const [download]=await Promise.all([page.waitForEvent('download',{timeout:45000}),prep.getByRole('button',{name:'Prepare and export native geometry'}).click()]);
   const packet=JSON.parse(await readFile(await download.path(),'utf8'));
   expect(packet.bodies.map(b=>b.state)).toEqual(['exported','exported']);
   expect(packet.regions.filter(r=>r.state==='exported').map(r=>r.id)).toEqual(expect.arrayContaining(['mp9-host-start','mp9-host-inner']));
   expect(packet.engineering.solverIntents.map(i=>[i.id,i.mapping,i.applied])).toEqual([
     ['mp9-support','mapped',false],['mp9-pressure','mapped',false]]);
   expect(packet.localSizing).toEqual([{regionId:'mp9-host-start',bodyId:'mp9-opened-host',sizeMm:10,distanceMm:40}]);
   const command=prep.locator('#mesh-handoff-command');
   await expect(command).toContainText('--sizes 24 --distance-tolerance-mm 0.001 --measure-relative-tolerance 0.0001');
   if(evidence){
     await download.saveAs(join(evidence,download.suggestedFilename()));
     await writeFile(join(evidence,'gmsh-command.txt'),await command.textContent());
     const pack=prep.locator('#mesh-handoff-pack-command');
     // MP9 also runs against older checkpoints when collecting baseline evidence.
     if(await pack.count())await writeFile(join(evidence,'gmsh-return-commands.txt'),await pack.textContent());
   }
 });
 await step('J6 Save and reopen exactly the same document',async()=>{
   const before=await save('mp9-nozzle.local-stress.json');
   await page.getByLabel('Open model').setInputFiles(before.path);
   await expect(page.locator('#model-status')).toContainText('Model opened');await ready();
   const after=await save();
   expect(after.data).toEqual(before.data);
   await returnWrcCase(page,'mp9-wrc');
   expect(Math.abs(Number(await row.getAttribute('data-stress'))-Number(originalStress))).toBeLessThan(1e-10);
   await expect(row.locator('tbody tr')).toHaveCount(8);
 });
 const report={timings,stressMPa:Number(originalStress),viewport:'1400x900'};
 console.log(JSON.stringify(report));
 await testInfo.attach('MP9 evidence',{body:JSON.stringify(report,null,2),contentType:'application/json'});
 if(evidence)await writeFile(join(evidence,'mp9-journeys.json'),JSON.stringify(report,null,2));
});
