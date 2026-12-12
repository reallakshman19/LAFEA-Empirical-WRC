import {returnWrcCase} from './helpers/wrc-roundtrip.js';
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { calculateWrcAttachment } from '../src/app/wrc/wrc-calc.js';
import { addAttachment, CASE_SCHEMA, vesselFile, vesselFromFile } from '../src/app/wrc/vessel-model.js';

const loads={P:-161,Vc:-53,Vl:-2109,Mc:121000,Ml:33000,Mt:-775000};
const direct={shellType:'CYLINDER',shellOutsideDiameter:1844,shellThickness:19,corrosionAllowance:0,
 attachmentType:'ROUND',attachmentOutsideDiameter:323.85,attachmentThickness:12,cylinderLength:6000,
 attachmentStation:3300,attachmentAngle:37,axes:{up:'Z',axis:'+Z',zero:'+X'},forceUnit:'N',momentUnit:'N·mm',
 units:'SI',loads,designPressure:.08,pressureStressMethod:'THIN',scfMethod:'TYPED',Kn:1,Kb:1,coordinate:'LINEAR_GAMMA',curveEnd:'REFUSE'};
const stem='pressurized-rotated';
const reference=JSON.parse(await readFile(new URL('../validation/emp1/caux2017-wrc01f/caux-pp24-31-benchmark-v1.json',import.meta.url)));
const expectedDry=reference.datums.find(d=>d.quantityId==='P29_SUS_STRESS_INTENSITY').value;
const max=(arr)=>Math.max(...arr.map(Math.abs));

async function freshTrial(page){
 await page.goto('/modeller.html');
 await expect(page.locator('[data-feature]')).toHaveCount(0);
 await page.getByText('New model from engineering template',{exact:true}).click();
 await page.getByLabel('Engineering template',{exact:true}).selectOption('nozzle-on-pipe');
 const form=page.locator('details').filter({has:page.getByText('New model from engineering template',{exact:true})});
 for(const [k,v] of Object.entries({prefix:stem,hostOD:1844,hostWall:19,hostLength:6000,attachmentOD:323.85,attachmentWall:12,
   projection:200,overlap:50,station:.55,azimuth:37,weldSize:6,tolerance:.001,
   Fx:-2109,Fy:53,Fz:-161,Mx:-121000,My:-33000,Mz:775000,pressure:.08,corrosionAllowance:0,Kn:1,Kb:1,
   allowableS:70,allowableSps:210}))await form.locator('input[name="'+k+'"]').fill(String(v));
 for(const [k,v] of Object.entries({weldType:'groove',createRegions:'yes',pressureMethod:'THIN',coordinate:'LINEAR_GAMMA',thrustBasis:'excluded',bendingClass:'Q'}))await form.locator('select[name="'+k+'"]').selectOption(v);
 page.once('dialog',d=>d.accept());
 await form.getByRole('button',{name:'Create template model',exact:true}).click();
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
 const screen=page.locator('[data-wrc-screen="'+stem+'-wrc"]');
 await expect(screen).toHaveCount(0);
 return screen;
}
async function packet(page){
 const wait=page.waitForEvent('download');
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 await page.getByRole('button',{name:'Export WRC case: '+stem+'-wrc'}).click();
 return JSON.parse(await readFile(await (await wait).path(),'utf8'));
}
async function open(page,context){
 const wait=context.waitForEvent('page');
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 await page.getByRole('button',{name:'Send to WRC 537: '+stem+'-wrc'}).click();
 return await wait;
}
test('fresh 37 degree pressure case agrees with direct WRC, hand pressure arithmetic, and global loads',async({page,context})=>{
 test.setTimeout(130000);
 const screen=await freshTrial(page), p=await packet(page);
 expect(p.modellerSource).toMatchObject({sourceRevision:0,thrustBasis:'excluded'});
 const comparedKeys=['shellOutsideDiameter','shellThickness','attachmentOutsideDiameter','attachmentThickness','cylinderLength',
  'attachmentStation','attachmentAngle','designPressure','pressureStressMethod','coordinate'];
 for(const k of comparedKeys)if(typeof direct[k]==='number')expect(Math.abs(p.case[k]-direct[k])).toBeLessThan(1e-10);else expect(p.case[k]).toBe(direct[k]);
 const loadDelta=max(Object.keys(loads).map(k=>p.case.loads[k]-loads[k]));
 expect(loadDelta).toBeLessThan(1e-8);
 const dry=calculateWrcAttachment({...direct,designPressure:0});
 const baseline=calculateWrcAttachment(direct);
 const transferred=calculateWrcAttachment(p.case);
 for(const r of [dry,baseline,transferred])expect(r.ok,JSON.stringify(r.reasons)).toBe(true);
 const dryRows=dry.locations[0].result.rows, rows=transferred.locations[0].result.rows, baselineRows=baseline.locations[0].result.rows;
 const hoop=.08*(1844/2-19/2)/19, longitudinal=hoop/2;
 const errors=[],pressureErrors=[],trescaErrors=[];
 for(let i=0;i<8;i++){
   const a=rows[i],z=dryRows[i],b=baselineRows[i];
   expect(a.location).toBe(b.location);
   expect(z.location).toBe(reference.locations[i]);
   expect(Math.abs(z.stressIntensity*1000-expectedDry[i])/expectedDry[i]).toBeLessThan(.03);
   const sx=z.circumferential+hoop,sy=z.longitudinal+longitudinal,r=Math.hypot((sx-sy)/2,z.shear);
   const center=(sx+sy)/2;
   pressureErrors.push(a.circumferential-sx,a.longitudinal-sy,a.shear-z.shear);
   trescaErrors.push(a.stressIntensity-Math.max(2*r,Math.abs(center-r),Math.abs(center+r)));
   errors.push(...['circumferential','longitudinal','shear','stressIntensity'].map(k=>a[k]-b[k]));
 }
 expect(max(pressureErrors)).toBeLessThan(1e-10);expect(max(trescaErrors)).toBeLessThan(1e-10);expect(max(errors)).toBeLessThan(1e-10);
 const target=await open(page,context);
 await expect(target.locator('.wrc__gov b')).toHaveText(baseline.governing.location);
 await expect(target.locator('.wrc__gov strong')).toHaveText(baseline.governing.stressIntensity.toFixed(2)+' MPa');
 await target.getByRole('button',{name:/Send result to model/}).click();
 await expect(screen).toHaveAttribute('data-geometry','built');
 const browserResult=transferred;
 expect(Math.abs(Number(await screen.getAttribute('data-stress'))-browserResult.governing.stressIntensity)).toBeLessThan(1e-10);
 const table=target.locator('.wrc__points tbody tr');await expect(table).toHaveCount(8);
 for(let i=0;i<8;i++)await expect(table.nth(i).locator('td').last()).toHaveText(baselineRows[i].stressIntensity.toFixed(2));
 await target.close();await page.bringToFront();await page.getByRole('tab',{name:'Model',exact:true}).click();

 // Independent Cartesian rotation, not a round trip through the application basis.
 const c=Math.cos(37*Math.PI/180),s=Math.sin(37*Math.PI/180);
 const toGlobal=(x,y,z)=>[s*y+c*z,-c*y+s*z,x];
 const force=toGlobal(-2109,53,-161),moment=toGlobal(-121000,-33000,775000);
 await page.locator('[data-feature="'+stem+'-load"]').click();
 const fields=page.locator('#fields');
 await fields.getByLabel('Load coordinate frame',{exact:true}).selectOption('global');
 for(const [i,key] of ['Fx','Fy','Fz','Mx','My','Mz'].entries())await fields.getByLabel(key,{exact:true}).fill(String([...force,...moment][i]));
 await page.getByRole('button',{name:'Apply feature'}).click();
 await expect(screen).toHaveAttribute('data-state','stale');
 const global=await packet(page);
 expect(max(Object.keys(loads).map(k=>global.case.loads[k]-loads[k]))).toBeLessThan(1e-8);
 await returnWrcCase(page,stem+'-wrc');
 expect(Math.abs(Number(await screen.getAttribute('data-stress'))-browserResult.governing.stressIntensity)).toBeLessThan(1e-10);
 await page.getByRole('tab',{name:'Model',exact:true}).click();await page.locator('[data-feature="'+stem+'-wrc"]').click();
 await fields.getByLabel('Entered nozzle pressure thrust',{exact:true}).selectOption('not-applicable');
 await page.getByRole('button',{name:'Apply feature'}).click();
 await expect(page.locator('#wrc-send-cases')).toContainText('Specify whether entered nozzle resultants include pressure thrust');
 await expect(page.locator('[data-wrc-screen][data-state="calculated"]')).toHaveCount(0);
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 await expect(page.getByRole('button',{name:'Send to WRC 537: '+stem+'-wrc'})).toHaveCount(0);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await returnWrcCase(page,stem+'-wrc');
 console.log(JSON.stringify({angle:37,pressure:.08,points:8,hoop,longitudinal,governing:baseline.governing,loadDelta,maxDirectDelta:max(errors),maxPressureDelta:max(pressureErrors),maxTrescaDelta:max(trescaErrors),dryCaesarWorstPercent:100*max(dryRows.map((r,i)=>(r.stressIntensity*1000-expectedDry[i])/expectedDry[i]))}));
});

test('calculator retains the source revision and pressure thrust warning after handoff and reload',async({page,context})=>{
 test.setTimeout(100000);await freshTrial(page);const target=await open(page,context);
 const receipt=target.getByRole('note',{name:'3D modeller source'});
 await expect(receipt).toContainText(stem+'-wrc');
 await expect(receipt).toContainText('revision 0');
 await expect(receipt).toContainText('entered loads exclude pressure thrust');
 await target.reload();
 await expect(receipt).toContainText('entered loads exclude pressure thrust');
 await target.locator('[data-act="example"]').selectOption('GAMMA5_ORACLE');
 await expect(receipt).toHaveCount(0);
});
test('historical modeller provenance follows the original attachment, not copies or unrelated cases',()=>{
 const source={screenId:'source-screen',loadId:'source-load',sourceRevision:3,thrustBasis:'excluded',warning:'<not rendered>'};
 const imported=vesselFromFile({schema:CASE_SCHEMA,case:direct,modellerSource:source});
 const expected={screenId:'source-screen',loadId:'source-load',sourceRevision:3,thrustBasis:'excluded'};
 expect(imported.attachments[0].modellerSource).toEqual(expected);
 const saved=vesselFromFile(JSON.parse(JSON.stringify(vesselFile(imported))));
 expect(saved.attachments[0].modellerSource).toEqual(expected);
 const copied=addAttachment(saved,0);
 expect(copied.attachments[0].modellerSource).toEqual(expected);
 expect(copied.attachments[1].modellerSource).toBeUndefined();
 expect(vesselFromFile({schema:CASE_SCHEMA,case:direct}).attachments[0].modellerSource).toBeUndefined();
 expect(vesselFromFile({schema:CASE_SCHEMA,case:direct,modellerSource:{...source,sourceRevision:-1}}).attachments[0].modellerSource).toBeUndefined();
});
