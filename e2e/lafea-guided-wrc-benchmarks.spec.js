import { test, expect } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { calculateWrcAttachment, DEFAULT_CASE, EXAMPLE_CASES } from '../src/app/wrc/wrc-calc.js';
import { caseFor, checkVessel, EXAMPLE_VESSELS, normalizeVessel } from '../src/app/wrc/vessel-model.js';

const gamma5=JSON.parse(await readFile(new URL('../validation/emp1/wrc537-2013/gamma5-post-authority-physical-oracle-v1.json',import.meta.url))).semanticPayload;
const gamma48=JSON.parse(await readFile(new URL('../validation/emp1/caux2017-wrc01f/caux-pp24-31-benchmark-v1.json',import.meta.url)));
const caux=gamma48.datums.find(d=>d.quantityId==='P29_SUS_STRESS_INTENSITY').value;
const witnesses=[
 ['blank-starter',DEFAULT_CASE,{wall:6,projection:220,overlap:30}],
 ['gamma5-hand',EXAMPLE_CASES.GAMMA5_ORACLE,{wall:3,projection:75,overlap:25}],
 ['caesar-gamma48',EXAMPLE_CASES.CAESAR_GAMMA48,{wall:12,projection:200,overlap:40}],
];

async function start(page,name,source,g){
 await page.goto('/modeller.html');
 await expect(page.locator('[data-feature]')).toHaveCount(0);
 await page.getByRole('button',{name:'Start guided model'}).click();
 const d=page.getByRole('dialog',{name:'Build a 3D model'});
 await d.getByLabel('Geometry type').selectOption('nozzle-on-pipe');
 await expect(d.getByRole('heading',{name:'Build geometry'})).toBeVisible();
 await expect(d.locator('[name=pressure]')).toHaveCount(0);
 const fill=async map=>{for(const [k,v] of Object.entries(map))await d.locator('input[name="'+k+'"]').fill(String(v));};
 const choose=async map=>{for(const [k,v] of Object.entries(map))await d.locator('select[name="'+k+'"]').selectOption(v);};
 await fill({prefix:name,hostOD:source.shellOutsideDiameter,hostWall:source.shellThickness,hostLength:source.cylinderLength,
   attachmentOD:source.attachmentOutsideDiameter,attachmentWall:g.wall,projection:g.projection,overlap:g.overlap,station:source.attachmentStation,azimuth:0,weldSize:3});
 await choose({weldType:'groove'});
 await d.getByText('Geometry settings (required)',{exact:true}).click();
 await fill({tolerance:.001});await choose({createRegions:'yes'});
 return {d,fill,choose};
}
async function saveAuthoredModel(page,name){
 const output=process.env.GUIDED_WRC_MODELS;
 if(!output)return;
 await mkdir(output,{recursive:true});
 const wait=page.waitForEvent('download');
 await page.getByRole('button',{name:'Save model',exact:true}).click();
 const file=await wait;
 const model=JSON.parse(await readFile(await file.path(),'utf8'));
 expect(model.features.length).toBeGreaterThan(0);
 await file.saveAs(join(output,name+'.local-stress.json'));
}
const press=async(d,name)=>d.getByRole('button',{name,exact:true}).click();
for(const [name,source,g] of witnesses)test('guided fresh modeller benchmark: '+name,async({page,context})=>{
 test.setTimeout(110000);const {d,fill,choose}=await start(page,name,source,g);
 await press(d,'Continue');
 await expect(d.getByRole('heading',{name:'Enter loads & pressure'})).toBeVisible();
 const loads=source.loads;
 await fill({Fx:loads.Vl,Fy:-loads.Vc,Fz:loads.P,Mx:-loads.Mc,My:-loads.Ml,Mz:-loads.Mt,pressure:0,corrosionAllowance:0});
 await choose({thrustBasis:'not-applicable',forceUnit:source.forceUnit,momentUnit:source.momentUnit});
 await d.getByText('WRC method settings and optional allowables',{exact:true}).click();
 await fill({Kn:1,Kb:1});await choose({pressureMethod:'THIN',coordinate:'LINEAR_GAMMA'});
 await press(d,'Continue');await expect(d.getByRole('heading',{name:'Review & create'})).toBeVisible();
 await press(d,'Back');await expect(d.locator('[name=Fx]')).toHaveValue(String(loads.Vl));await press(d,'Continue');
 await press(d,'Create model and WRC inputs');
 await expect(d).not.toBeVisible();
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
 const result=page.locator('[data-wrc-screen="'+name+'-wrc"]');
 await expect(result).toHaveCount(0);
 await page.getByRole('tab',{name:'Model',exact:true}).click();

 await saveAuthoredModel(page,name);
 const saved=page.waitForEvent('download');await page.getByRole('button',{name:'Export WRC case: '+name+'-wrc'}).click();
 const exported=JSON.parse(await readFile(await (await saved).path(),'utf8'));
 expect(exported.case.loads).toEqual(Object.fromEntries(Object.entries(loads).map(([k,v])=>[k,k.startsWith('M')&&source.momentUnit==='N·m'?1000*v:v])));
 for(const key of ['shellOutsideDiameter','shellThickness','attachmentOutsideDiameter','cylinderLength','attachmentStation'])expect(exported.case[key]).toBe(source[key]);
 const direct=calculateWrcAttachment(source),candidate=calculateWrcAttachment(exported.case);
 expect(direct.ok).toBe(true);expect(candidate.ok).toBe(true);
 const base=direct.locations[0].result.rows,after=candidate.locations[0].result.rows;
 const maxDelta=Math.max(...after.flatMap((row,i)=>['circumferential','longitudinal','shear','stressIntensity'].map(k=>Math.abs(row[k]-base[i][k]))));
 expect(maxDelta).toBeLessThan(1e-10);
 let independent=null;
 if(name==='gamma5-hand'){independent=Math.max(...after.map((r,i)=>Math.abs(r.stressIntensity-gamma5.expected.stressIntensity[i])));expect(independent).toBeLessThan(1e-9);}
 if(name==='caesar-gamma48'){independent=Math.max(...after.map((r,i)=>100*Math.abs(r.stressIntensity*1000-caux[i])/caux[i]));expect(independent).toBeLessThan(3);}
 const opened=context.waitForEvent('page');await page.getByRole('button',{name:'Send to WRC 537: '+name+'-wrc'}).click();
 const calculator=await opened;await expect(calculator.locator('.wrc__gov b')).toHaveText(direct.governing.location);
 await expect(calculator.locator('.wrc__gov strong')).toHaveText(direct.governing.stressIntensity.toFixed(2)+' MPa');
 await calculator.getByRole('button',{name:/Send result to model/}).click();
 await expect(result).toHaveAttribute('data-state','calculated');
 expect(Math.abs(Number(await result.getAttribute('data-stress'))-direct.governing.stressIntensity)).toBeLessThan(1e-10);
 if(name==='blank-starter'||name==='gamma5-hand'||name==='caesar-gamma48'){
   const dir=process.env.WRC_BASELINE;
   const frozen=dir?JSON.parse(await readFile(join(dir,name+'.json'),'utf8')):{input:source,result:direct};
   expect(frozen.input).toEqual(source);
   const rows=frozen.result.locations[0].result.rows;
   const frozenDelta=Math.max(...after.flatMap((r,i)=>['circumferential','longitudinal','shear','stressIntensity'].map(k=>Math.abs(r[k]-rows[i][k]))));
   expect(frozenDelta).toBeLessThan(1e-10);
   await expect(page.getByRole('tab',{name:'View Result'})).toHaveAttribute('aria-selected','true');
   await expect(calculator.locator('.wrc__points tbody tr')).toHaveCount(8);
   await expect(result.locator('tbody tr')).toHaveCount(8);
   const texts=table=>table.evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.textContent.trim())));
   const columns=['circumferential','longitudinal','shear','stressIntensity'];
   const viewRows=await texts(result.locator('tbody tr'));
   expect(viewRows).toEqual(rows.map(r=>[r.location,...columns.map(k=>r[k].toFixed(3))]));
   const calcRows=await texts(calculator.locator('.wrc__points tbody tr'));
   expect(calcRows.map(r=>[r[0],...r.slice(1).map(Number)])).toEqual(rows.map(r=>[r.location,...columns.map(k=>+r[k].toFixed(2))]));
   await expect(page.locator('#canvas')).toHaveAttribute('data-highlighted-body',name+'-attachment');
   await expect(page.locator('#canvas')).toHaveAttribute('data-stress-points','4');
   await expect(page.locator('#canvas')).toHaveAttribute('data-stress-triangles','0');
   await expect(page.locator('#canvas [data-stress-point="Au"]')).toContainText('MPa');
   await page.getByRole('combobox',{name:'Shell surface',exact:true}).selectOption('l');
   await expect(page.locator('#canvas [data-stress-point="Al"]')).toContainText('MPa');
   await page.getByRole('combobox',{name:'Shell surface',exact:true}).selectOption('u');
   await page.getByRole('button',{name:'Zoom to stress plot'}).click();
   if(process.env.GUIDED_WRC_MODELS){
     const out=process.env.GUIDED_WRC_MODELS;
     await writeFile(join(out,name+'-roundtrip.json'),JSON.stringify({input:exported.case,result:candidate,frozenDelta,independent,calculatorRows:calcRows,returnedRows:viewRows},null,2));
     await page.screenshot({path:join(out,name+'-result.png')});
   }
 }
 console.log(JSON.stringify({name,points:after.length,maxDelta,independent,governing:direct.governing.stressIntensity,point:direct.governing.location,modelOnly:{wall:g.wall,projection:g.projection,overlap:g.overlap}}));
});
test('guided geometry-only path creates no invented loads or stress result',async({page})=>{
 test.setTimeout(90000);
 const {d}=await start(page,'geometry-only',DEFAULT_CASE,{wall:6,projection:220,overlap:30});
 await d.getByLabel('Build geometry only (no load case or WRC result)').check();
 await press(d,'Continue');await expect(d.getByRole('heading',{name:'Review & create'})).toBeVisible();
 await press(d,'Create geometry');await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
 await expect(page.locator('[data-feature="geometry-only-attachment"]')).toBeVisible();
 await expect(page.locator('[data-feature="geometry-only-load"],[data-wrc-screen]')).toHaveCount(0);
});

const secondary=[
 {name:'reinforced-36in',source:EXAMPLE_CASES.PAD_36IN,kind:'nozzle-on-pipe',length:12000,station:6000,projection:550,overlap:125,wall:16},
 {name:'trunnion-10in',source:EXAMPLE_CASES.TRUNNION_10IN,kind:'trunnion-on-pipe',length:3800,station:1900,projection:170,overlap:65,wall:9.27},
 {name:'lug-200x100',source:EXAMPLE_CASES.LUG_200X100,kind:'rectangular-lug-on-pipe',length:4000,station:2000,projection:100,overlap:25},
];

for(const item of secondary)test('guided fresh modeller benchmark: '+item.name,async({page,context})=>{
 test.setTimeout(120000);
 const {name,source,kind,length,station,projection,overlap,wall}=item;
 await page.goto('/modeller.html');await expect(page.locator('[data-feature]')).toHaveCount(0);
 const guide=page.getByRole('region',{name:'Guided WRC workflow'});
 if(name==='reinforced-36in'){
   await expect(guide).toHaveAttribute('data-wrc-guide-state','blank');await press(guide,'Build model');
 }else await page.getByRole('button',{name:'Start guided model'}).click();
 const d=page.getByRole('dialog',{name:'Build a 3D model'});
 await d.getByLabel('Geometry type').selectOption(kind);
 const fill=async map=>{for(const [k,v] of Object.entries(map))await d.locator('input[name="'+k+'"]').fill(String(v));};
 const choose=async map=>{for(const [k,v] of Object.entries(map))await d.locator('select[name="'+k+'"]').selectOption(v);};
 await fill({prefix:name,hostOD:source.shellOutsideDiameter,hostWall:source.shellThickness,hostLength:length,projection,overlap,station,azimuth:0,weldSize:6});
 if(kind==='rectangular-lug-on-pipe')await fill({attachmentLength:source.attachmentLength,attachmentWidth:source.attachmentWidth});
 else await fill({attachmentOD:source.attachmentOutsideDiameter,attachmentWall:wall});
 if(kind==='trunnion-on-pipe')await choose({construction:'hollow'});
 if(source.padOutsideDiameter){
   await d.getByText('Reinforcing pad (optional)',{exact:true}).click();
   await fill({padOutsideDiameter:source.padOutsideDiameter,padThickness:source.padThickness});
 }
 await choose({weldType:'fillet'});
 await d.getByText('Geometry settings (required)',{exact:true}).click();await fill({tolerance:.001});await choose({createRegions:'yes'});
 await press(d,'Continue');
 const l=source.loads;
 await fill({Fx:l.Vl,Fy:-l.Vc,Fz:l.P,Mx:-l.Mc,My:-l.Ml,Mz:-l.Mt,pressure:source.designPressure??0,corrosionAllowance:source.corrosionAllowance});
 await choose({thrustBasis:source.designPressure>0?'excluded':'not-applicable',forceUnit:source.forceUnit,momentUnit:source.momentUnit});
 await d.getByText('WRC method settings and optional allowables',{exact:true}).click();
 await fill({Kn:source.Kn??1,Kb:source.Kb??1});await choose({pressureMethod:'THIN',coordinate:'LINEAR_GAMMA'});
 await press(d,'Continue');await press(d,'Create model and WRC inputs');
 await expect(d).not.toBeVisible();await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
 const row=page.locator('[data-wrc-screen="'+name+'-wrc"]');
 await expect(row).toHaveCount(0);
 await saveAuthoredModel(page,name);
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 const w=page.waitForEvent('download');await page.getByRole('button',{name:'Export WRC case: '+name+'-wrc'}).click();
 const data=JSON.parse(await readFile(await (await w).path(),'utf8'));
 for(const key of ['attachmentType','attachmentOutsideDiameter','attachmentLength','attachmentWidth','padOutsideDiameter','padThickness']){
   if(source[key]!=null)expect(data.case[key]).toBe(source[key]);
 }
 const direct=calculateWrcAttachment(source),actual=calculateWrcAttachment(data.case);
 expect(direct.ok).toBe(true);expect(actual.ok).toBe(true);
 expect(actual.locations.map(r=>r.id)).toEqual(direct.locations.map(r=>r.id));
 const expected=direct.locations.flatMap(r=>r.result.rows), got=actual.locations.flatMap(r=>r.result.rows);
 const delta=Math.max(...got.flatMap((r,i)=>['circumferential','longitudinal','shear','stressIntensity'].map(k=>Math.abs(r[k]-expected[i][k]))));
 expect(delta).toBeLessThan(1e-10);
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 const next=context.waitForEvent('page');
 if(name==='reinforced-36in'){
   await expect(guide).toHaveAttribute('data-wrc-guide-state','ready');
   await page.getByRole('tab',{name:'Mesh',exact:true}).click();
   await expect(guide).toContainText('reinforced-36in-attachment');
   await press(guide,'Open selected case in WRC 537');
   await expect(guide).toHaveAttribute('data-wrc-guide-state','sent');
 }else await page.getByRole('button',{name:'Send to WRC 537: '+name+'-wrc'}).click();
 const target=await next;await expect(target.locator('.wrc__gov strong')).toHaveText(direct.governing.stressIntensity.toFixed(2)+' MPa');
 await expect(target.locator('.wrc__gov b')).toHaveText(direct.governing.location);
 await expect(target.locator('.wrc__points tbody tr')).toHaveCount(expected.length);
 if(name==='trunnion-10in'&&process.env.WRC_STRESS_PLOT==='1'){
   const frozen=JSON.parse(await readFile(join(process.env.WRC_BASELINE,name+'.json'),'utf8'));
   expect(frozen.input).toEqual(source);
   const baseRows=frozen.result.locations.flatMap(x=>x.result.rows);
   expect(got.map(r=>r.location)).toEqual(baseRows.map(r=>r.location));
   expect(Math.max(...got.flatMap((r,i)=>['circumferential','longitudinal','shear','stressIntensity'].map(k=>Math.abs(r[k]-baseRows[i][k]))))).toBeLessThan(1e-10);
   const send=target.getByRole('button',{name:/Send result to model/});
   await send.click();
   const canvas=page.locator('#canvas');
   await expect(canvas).toHaveAttribute('data-stress-points','4');
   await expect(canvas).toHaveAttribute('data-stress-triangles','0');
   await target.getByRole('button',{name:'Run shell FE cross-check'}).click();
   await expect(target.locator('.wrc__fetable tbody tr')).toHaveCount(8,{timeout:95000});
   await send.click();
   await expect(page.getByRole('combobox',{name:'Plot',exact:true})).toHaveValue('fe');
   await expect(canvas).toHaveAttribute('data-stress-triangles',/^[1-9][0-9]+$/);
   await expect(canvas).toHaveAttribute('data-stress-surface','u');
   await expect(canvas.locator('[data-stress-point="Au"]')).toContainText('FE');
   const outer=await canvas.getAttribute('data-stress-triangles');
   await page.getByRole('button',{name:'Zoom to stress plot'}).click();
   await page.screenshot({path:join(process.env.GUIDED_WRC_MODELS,name+'-FE-outside.png')});
   await page.getByRole('combobox',{name:'Shell surface',exact:true}).selectOption('l');
   await expect(canvas).toHaveAttribute('data-stress-surface','l');
   await expect(canvas).toHaveAttribute('data-stress-triangles',outer);
   await expect(canvas.locator('[data-stress-point="Al"]')).toContainText('FE');
   await page.screenshot({path:join(process.env.GUIDED_WRC_MODELS,name+'-FE-inside.png')});
   await page.getByRole('tab',{name:'Model',exact:true}).click();
   await expect(canvas).toHaveAttribute('data-stress-triangles','0');
   await page.getByRole('tab',{name:'View Result',exact:true}).click();
   await expect(canvas).toHaveAttribute('data-stress-triangles',outer);
   console.log(JSON.stringify({name,projectedTriangles:Number(outer),surfaces:2,points:8}));
 }
 if(name==='reinforced-36in'){
   const dir=process.env.WRC_BASELINE;
   const frozen=dir?JSON.parse(await readFile(join(dir,name+'.json'),'utf8')):{input:source,result:direct};
   expect(frozen.input).toEqual(source);
   expect(actual.locations.flatMap(x=>x.result.rows)).toEqual(frozen.result.locations.flatMap(x=>x.result.rows));
   const returnButton=target.getByRole('button',{name:/Send result to model/});
   await expect(returnButton).toBeEnabled();
   await returnButton.click();
   await expect(page.getByRole('tab',{name:'View Result'})).toHaveAttribute('aria-selected','true');
   await expect(row).toHaveAttribute('data-stress',String(frozen.result.governing.stressIntensity));
   await expect(row.locator('[data-wrc-location="PAD_EDGE"]')).toBeVisible();
   await expect(row.locator('tr.is-gov td').first()).toHaveText('Cu');
   await expect(guide).toHaveAttribute('data-wrc-guide-state','current');
   await expect(page.getByRole('combobox',{name:'Location',exact:true})).toHaveValue('PAD_EDGE');
   await expect(page.locator('#canvas [data-stress-point="Cu"]')).toBeVisible();
   await page.getByRole('tab',{name:'Mesh',exact:true}).click();
   await press(guide,'Show governing result');
   await expect(page.getByRole('tab',{name:'View Result'})).toHaveAttribute('aria-selected','true');
   const actualShown=await row.locator('tbody tr').evaluateAll(rows=>rows.map(r=>[...r.cells].map(c=>c.textContent)));
   expect(actualShown).toEqual(frozen.result.locations.flatMap(x=>x.result.rows.map(r=>[r.location,...['circumferential','longitudinal','shear','stressIntensity'].map(k=>r[k].toFixed(3))])));
   await expect(page.locator('#canvas')).toHaveAttribute('data-highlighted-body','reinforced-36in-reinforcement');
   if(process.env.GUIDED_WRC_MODELS){
     await writeFile(join(process.env.GUIDED_WRC_MODELS,'reinforced-36in-roundtrip.json'),JSON.stringify({input:data.case,result:actual,returnedRows:actualShown},null,2));
     await page.screenshot({path:join(process.env.GUIDED_WRC_MODELS,'reinforced-36in-result.png')});
   }
   await page.getByRole('tab',{name:'Model',exact:true}).click();
   await page.locator('#drawing-inputs-toggle').click();
   const hostLength=page.getByRole('spinbutton',{name:'Cylinder length (mm)',exact:true});
   await hostLength.fill('12100');
   await hostLength.press('Tab');
   await expect(hostLength).toHaveValue('12100');
   await page.getByRole('tab',{name:'View Result'}).click();
   await expect(row).toHaveAttribute('data-state','stale');
   await expect(guide).toHaveAttribute('data-wrc-guide-state','stale');
   await returnButton.click();
   await expect(target.getByText('Model changed or geometry is unavailable.',{exact:false})).toBeVisible();
   await expect(page.locator('[data-wrc-screen][data-state="calculated"]')).toHaveCount(0);
 }
 console.log(JSON.stringify({name,points:got.length,delta,governing:actual.governing.stressIntensity,point:actual.governing.location,fixtureOnly:{hostLengthWasMissing:source.cylinderLength==='',length,station,projection,overlap,wall}}));
});


const curved=[
 {name:'sphere-nozzle',source:EXAMPLE_CASES.SPHERE_NOZZLE,kind:'nozzle-on-sphere',geometry:{attachmentWall:10,projection:220,overlap:60,station:.5}},
 {name:'ellipsoid-trunnion',source:EXAMPLE_CASES.HEAD_TRUNNION,kind:'trunnion-on-ellipsoidal-head',geometry:{projection:180,overlap:40,
   innerRimDiameter:2000,innerDepth:1000**2/1800,outerDepth:1000**2/1800+16}},
];
for(const item of curved)test('guided fresh modeller benchmark: '+item.name,async({page,context})=>{
 test.setTimeout(120000);
 const {name,source,kind,geometry}=item;
 await page.goto('/modeller.html');await expect(page.locator('[data-feature]')).toHaveCount(0);
 await page.getByRole('button',{name:'Start guided model'}).click();
 const d=page.getByRole('dialog',{name:'Build a 3D model'});
 await d.getByLabel('Geometry type').selectOption(kind);
 const fill=async map=>{for(const [k,v] of Object.entries(map))await d.locator('input[name="'+k+'"]').fill(String(v));};
 const choose=async map=>{for(const [k,v] of Object.entries(map))await d.locator('select[name="'+k+'"]').selectOption(v);};
 await fill({prefix:name,hostOD:source.shellOutsideDiameter,hostWall:source.shellThickness,attachmentOD:source.attachmentOutsideDiameter,azimuth:0,weldSize:4,...geometry});
 if(source.attachmentType==='TRUNNION')await choose({construction:'solid'});
 await choose({weldType:'groove'});
 await d.getByText('Geometry settings (required)',{exact:true}).click();await fill({tolerance:.001});await choose({createRegions:'yes'});
 await press(d,'Continue');
 const l=source.loads;
 await fill({P:l.P,V1:l.Vl,V2:l.Vc,M1:l.Mc,M2:l.Ml,MT:l.Mt,pressure:0,corrosionAllowance:source.corrosionAllowance});
 await choose({thrustBasis:'not-applicable',forceUnit:source.forceUnit,momentUnit:source.momentUnit});
 await d.getByText('WRC method settings and optional allowables',{exact:true}).click();
 await fill({Kn:1,Kb:1});await choose({pressureMethod:'THIN',coordinate:'LINEAR_GAMMA'});
 await press(d,'Continue');await press(d,'Create model and WRC inputs');
 await expect(d).not.toBeVisible();await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
 const row=page.locator('[data-wrc-screen="'+name+'-wrc"]');
 await expect(row).toHaveCount(0);
 await saveAuthoredModel(page,name);
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 const w=page.waitForEvent('download');await page.getByRole('button',{name:'Export WRC case: '+name+'-wrc'}).click();
 const data=JSON.parse(await readFile(await (await w).path(),'utf8'));
 for(const key of ['shellType','shellThickness','headInsideRadius','attachmentType','attachmentOutsideDiameter','attachmentThickness']){
   if(typeof source[key]==='number')expect(Math.abs(data.case[key]-source[key])).toBeLessThan(1e-9);
   else if(source[key]!=null)expect(data.case[key]).toBe(source[key]);
 }
 expect(data.case.momentUnit).toBe('N·mm');
 expect(data.case.loads).toEqual(Object.fromEntries(Object.entries(l).map(([k,v])=>[k,k.startsWith('M')&&source.momentUnit==='N·m'?1000*v:v])));
 const direct=calculateWrcAttachment(source),actual=calculateWrcAttachment(data.case);
 expect(direct.ok).toBe(true);expect(actual.ok).toBe(true);
 const expected=direct.locations.flatMap(r=>r.result.rows),got=actual.locations.flatMap(r=>r.result.rows);
 const delta=Math.max(...got.flatMap((r,i)=>['radial','tangential','shear','stressIntensity'].map(k=>Math.abs(r[k]-expected[i][k]))));
 expect(delta).toBeLessThan(1e-10);
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 const next=context.waitForEvent('page');await page.getByRole('button',{name:'Send to WRC 537: '+name+'-wrc'}).click();
 const target=await next;await expect(target.locator('.wrc__gov strong')).toHaveText(direct.governing.stressIntensity.toFixed(2)+' MPa');
 await expect(target.locator('.wrc__gov b')).toHaveText(direct.governing.location);
 console.log(JSON.stringify({name,points:got.length,delta,governing:actual.governing.stressIntensity,point:actual.governing.location,geometryOnlyInputs:geometry}));
});


test('guided fresh modeller benchmark: vessel with two nozzles and a lug on the same pipe',async({page,context})=>{
 test.setTimeout(180000);
 const reference=normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG),direct=checkVessel(reference);
 await page.goto('/modeller.html');await expect(page.locator('[data-feature]')).toHaveCount(0);
 for(let i=0;i<3;i++){
   const s=caseFor(reference,i),rect=s.attachmentType==='RECTANGULAR';
   await page.getByRole('button',{name:i===0?'Start guided model':'Add attachment to main pipe',exact:true}).click();
   const d=page.getByRole('dialog',{name:i===0?'Build a 3D model':'Add an attachment'});
   await d.getByLabel('Geometry type').selectOption(rect?'rectangular-lug-on-pipe':'nozzle-on-pipe');
   const fill=async map=>{for(const [k,v] of Object.entries(map))await d.locator('input[name="'+k+'"]').fill(String(v));};
   const choose=async map=>{for(const [k,v] of Object.entries(map))await d.locator('select[name="'+k+'"]').selectOption(v);};
   if(i===0)await fill({hostOD:s.shellOutsideDiameter,hostWall:s.shellThickness,hostLength:s.cylinderLength});
   else await expect(d.locator('[name=hostOD]')).toHaveValue(String(s.shellOutsideDiameter));
   await fill({prefix:s.attachmentName,projection:rect?100:240,overlap:55,station:s.attachmentStation,azimuth:s.attachmentAngle,weldSize:4,
     ...(rect?{attachmentLength:s.attachmentLength,attachmentWidth:s.attachmentWidth}:{attachmentOD:s.attachmentOutsideDiameter,attachmentWall:8})});
   await choose({weldType:rect?'fillet':'groove'});
   await d.getByText('Geometry settings (required)',{exact:true}).click();await fill({tolerance:.001});await choose({createRegions:'yes'});
   await press(d,'Continue');
   const l=s.loadCases[0].loads;
   await fill({Fx:l.Vl,Fy:-l.Vc,Fz:l.P,Mx:-l.Mc,My:-l.Ml,Mz:-l.Mt,pressure:s.designPressure,corrosionAllowance:s.corrosionAllowance});
   await choose({thrustBasis:'not-applicable',forceUnit:s.forceUnit,momentUnit:s.momentUnit});
   await d.getByText('WRC method settings and optional allowables',{exact:true}).click();
   await fill({Kn:1,Kb:1});await choose({pressureMethod:'THIN',coordinate:'LINEAR_GAMMA'});
   await press(d,'Continue');await press(d,'Create model and WRC inputs');
   await expect(d).not.toBeVisible();await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
   await expect(page.getByRole('button',{name:/Send to WRC 537:/})).toHaveCount(i+1);
 }
 await expect(page.locator('[data-feature="pipe"]')).toHaveCount(1);
 for(const n of ['N1','N2','L1']){
   const row=page.locator('[data-wrc-screen="'+n+'-wrc"]');
   await expect(row).toHaveCount(0);
 }
 await saveAuthoredModel(page,'two-nozzles-and-lug');
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 const next=context.waitForEvent('page');await page.getByRole('button',{name:'Send vessel to WRC 537',exact:true}).click();
 const target=await next;
 await expect(target.locator('.wrc__vessel tbody tr')).toHaveCount(3);
 const w=target.waitForEvent('download');await target.locator('[data-act="save"]').click();
 const exported=JSON.parse(await readFile(await (await w).path(),'utf8'));
 const actual=checkVessel(normalizeVessel(exported.vessel));
 expect(actual.governingIndex).toBe(direct.governingIndex);
 const report=[];
 for(let i=0;i<3;i++){
   const a=actual.rows[i],b=direct.rows[i];
   const got=a.batch.cases[0].result.locations[0].result.rows,expected=b.batch.cases[0].result.locations[0].result.rows;
   const maxDelta=Math.max(...got.flatMap((r,j)=>['circumferential','longitudinal','shear','stressIntensity'].map(k=>Math.abs(r[k]-expected[j][k]))));
   expect(maxDelta).toBeLessThan(1e-10);
   expect(a.governing.location).toBe(b.governing.location);
   await target.locator('.wrc__atts [data-attachment="'+i+'"]').click();
   await expect(target.locator('.wrc__gov strong')).toHaveText(b.governing.stressIntensity.toFixed(2)+' MPa');
   await expect(target.locator('.wrc__points tbody tr')).toHaveCount(8);
   await target.getByRole('button',{name:/Send result to model/}).click();
   const returned=page.locator('[data-wrc-screen="'+['N1','N2','L1'][i]+'-wrc"]');
   await expect(returned.locator('tbody tr')).toHaveCount(8);
   expect(Math.abs(Number(await returned.getAttribute('data-stress'))-b.governing.stressIntensity)).toBeLessThan(1e-10);
   report.push({name:a.name,location:a.governing.location,stress:a.governing.stressIntensity,points:got.length,maxDelta});
 }
 await expect(page.locator('[data-wrc-screen][data-state="calculated"]')).toHaveCount(3);
 console.log(JSON.stringify({name:'two-nozzles-and-lug',governingIndex:actual.governingIndex,report}));
});

test('sample solid trunnion puts the calculator FE field on the 3D shell',async({page,context})=>{
 test.skip(process.env.WRC_STRESS_PLOT!=='1','Compiled WRC stress plot replay');
 test.setTimeout(120000);
 await page.goto('/modeller.html');
 await page.getByRole('button',{name:'Sample: solid trunnion on a pipe'}).click();
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:45000});
 const opened=context.waitForEvent('page');
 await page.getByRole('button',{name:'Send to WRC 537: trunnion-wrc'}).click();
 const calc=await opened;
 await expect(calc.locator('.wrc__gov strong')).toHaveText('32.08 MPa');
 await calc.getByRole('button',{name:'Run shell FE cross-check'}).click();
 const fe=calc.locator('.wrc__fetable tbody tr');
 await expect(fe).toHaveCount(8,{timeout:95000});
 await expect(calc.locator('.wrc__fetable tr.is-gov')).toContainText('29.82');
 await calc.getByRole('button',{name:/Send result to model/}).click();
 await expect(page.getByRole('combobox',{name:'Plot',exact:true})).toHaveValue('fe');
 const canvas=page.locator('#canvas');
 await expect(canvas).toHaveAttribute('data-stress-triangles',/^[1-9][0-9]+$/);
 await page.getByRole('button',{name:'Zoom to stress plot'}).click();
 await expect(canvas.locator('[data-stress-point="Cu"]')).toBeVisible();
 await expect(canvas.locator('[data-stress-point="Cu"]')).toHaveText('Cu · FE 29.82 MPa');
 await expect(page.getByText('Peak shell element: 42.00 MPa.',{exact:false})).toBeVisible();
 const out=process.env.GUIDED_WRC_MODELS;
 if(out)await page.screenshot({path:join(out,'screenshot-case-FE-outside.png')});
 await page.getByRole('combobox',{name:'Shell surface',exact:true}).selectOption('l');
 await expect(canvas.locator('[data-stress-point="Cl"]')).toBeVisible();
 await expect(page.getByText('Peak shell element: 38.29 MPa.',{exact:false})).toBeVisible();
 if(out)await page.screenshot({path:join(out,'screenshot-case-FE-inside.png')});
 const triangleCount=await canvas.getAttribute('data-stress-triangles');
 await page.reload();
 await expect(page.getByRole('combobox',{name:'Plot',exact:true})).toHaveValue('fe');
 await expect(canvas).toHaveAttribute('data-stress-triangles',triangleCount);
 await expect(page.getByText('Peak shell element: 42.00 MPa.',{exact:false})).toBeVisible();
 console.log(JSON.stringify({sample:'solid trunnion',triangles:Number(triangleCount),feAtCu:29.82}));
});

test('calculator edits cannot be returned as though they matched the 3D model',async({page,context})=>{
 await page.goto('/modeller.html');
 await page.getByRole('button',{name:'Sample: solid trunnion on a pipe'}).click();
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:45000});
 const opened=context.waitForEvent('page');
 await page.getByRole('button',{name:'Send to WRC 537: trunnion-wrc'}).click();
 const calc=await opened,send=calc.getByRole('button',{name:/Send result to model/});
 await expect(send).toBeEnabled();
 const pressure=calc.locator('[data-k="designPressure"]');
 const original=await pressure.inputValue();
 await pressure.fill('0.1');
 await pressure.press('Tab');
 await expect(send).toBeDisabled();
 await expect(calc.getByText('Calculator inputs changed.',{exact:false})).toBeVisible();
 await expect(page.locator('[data-wrc-screen="trunnion-wrc"]')).toHaveCount(0);
 await pressure.fill(original);
 await pressure.press('Tab');
 await expect(send).toBeEnabled();
 await send.click();
 await expect(page.locator('[data-wrc-screen="trunnion-wrc"]')).toHaveAttribute('data-state','calculated');
});

test('View Result shows how to calculate after reopening an editable model',async({page,context})=>{
 test.setTimeout(90000);
 await page.goto('/modeller.html');
 await page.getByRole('tab',{name:'View Result',exact:true}).click();
 const viewer=page.getByRole('tabpanel',{name:'View Result',exact:true});
 const launcher=viewer.getByRole('button',{name:'Open WRC 537 calculator',exact:true});
 await expect(viewer.getByText('No WRC case is ready.',{exact:false})).toBeVisible();
 await expect(launcher).toBeHidden();
 const model=process.env.WRC_REOPEN_MODEL;
 const id=model?'blank-starter-wrc':'trunnion-wrc';
 if(model)await page.locator('#open').setInputFiles(model);
 else await page.getByRole('button',{name:'Sample: solid trunnion on a pipe'}).click();
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:45000});
 await expect(viewer.getByRole('combobox',{name:'Result case',exact:true})).toBeHidden();
 await expect(launcher).toBeVisible();
 const output=process.env.GUIDED_WRC_MODELS;
 if(output)await page.screenshot({path:join(output,'view-result-before-calculation.png')});
 const opened=context.waitForEvent('page');
 await launcher.click();
 const calc=await opened;
 await expect(viewer.getByText('Calculator opened in another tab.',{exact:false})).toBeVisible();
 await expect(calc.locator('.wrc__gov strong')).toHaveText(model?'62.70 MPa':'32.08 MPa');
 await calc.getByRole('button',{name:/Send result to model/}).click();
 await expect(viewer.getByRole('combobox',{name:'Result case',exact:true})).toHaveValue(id);
 await expect(launcher).toBeHidden();
 await expect(page.locator('#canvas')).toHaveAttribute('data-stress-points','4');
 await expect(calc.getByText(/Result received:/)).toContainText(model?'62.70 MPa':'32.08 MPa');
 await expect(page).toHaveTitle(/3D Model\/Mesh\/View Result • [0-9a-f]{8}/);
 const closed=calc.waitForEvent('close');
 await calc.getByRole('button',{name:'Return to modeller',exact:true}).click();
 await closed;
 await page.reload();
 await expect(viewer.getByRole('combobox',{name:'Result case',exact:true})).toHaveValue(id);
 await expect(page.locator('#canvas')).toHaveAttribute('data-stress-points','4');
 if(output)await page.screenshot({path:join(output,'view-result-after-calculation.png')});
 if(model){
   await page.locator('#open').setInputFiles(model);
   await expect(viewer.getByText('No calculated results yet')).toBeVisible();
   await page.reload();
   await page.getByRole('tab',{name:'View Result',exact:true}).click();
   await expect(viewer.getByText('No calculated results yet')).toBeVisible();
 }
});
