import {sendWrcCase} from './helpers/wrc-roundtrip.js';
import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {calculateWrcAttachment} from '../src/app/wrc/wrc-calc.js';
import {wrcAllowableInputs} from '../src/app/modeller/wrc-screen.js';

const oracle=JSON.parse(await readFile(new URL('../validation/emp1/wrc537-2013/gamma5-post-authority-physical-oracle-v1.json',import.meta.url))).semanticPayload;
const values={prefix:'fresh-proof',hostOD:'220',hostWall:'20',hostLength:'300',attachmentOD:String(2*17.714285714285715),attachmentWall:'3',projection:'75',overlap:'25',station:String(80/300),azimuth:'0',weldSize:'3',tolerance:'.001',Fx:'-400',Fy:'-250',Fz:'-1000',Mx:'-500000',My:'600000',Mz:'-700000',pressure:'0',corrosionAllowance:'0',Kn:'1',Kb:'1'};
const options={weldType:'groove',createRegions:'yes',pressureMethod:'THIN',coordinate:'LINEAR_GAMMA',thrustBasis:'not-applicable'};
async function template(page){
 await page.goto('/modeller.html');
 await expect(page.locator('[data-feature]')).toHaveCount(0);
 await page.getByText('New model from engineering template',{exact:true}).click();
 await page.getByLabel('Engineering template',{exact:true}).selectOption('nozzle-on-pipe');
 const form=page.locator('details').filter({has:page.getByText('New model from engineering template',{exact:true})});
 for(const [k,v] of Object.entries(values))await form.locator('input[name="'+k+'"]').fill(v);
 for(const [k,v] of Object.entries(options))await form.locator('select[name="'+k+'"]').selectOption(v);
 return form;
}
async function create(page,form){
 page.once('dialog',d=>d.accept());
 await form.getByRole('button',{name:'Create template model',exact:true}).click();
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
 const screen=page.locator('[data-wrc-screen="fresh-proof-wrc"]');
 await expect(screen).toHaveCount(0);
 return screen;
}
async function calc(page,context,screen){
 const opened=context.waitForEvent('page');
 await page.getByRole('button',{name:'Send to WRC 537: fresh-proof-wrc'}).click();
 const target=await opened;
 const d=page.waitForEvent('download');await page.getByRole('button',{name:'Export WRC case: fresh-proof-wrc'}).click();
 const packet=JSON.parse(await readFile(await (await d).path(),'utf8'));
 expect(packet.case.loads).toEqual({P:-1000,Vc:250,Vl:-400,Mc:500000,Ml:-600000,Mt:700000});
 expect(packet.case.shellOutsideDiameter).toBe(220);expect(packet.case.attachmentStation).toBe(80);
 expect(packet.modellerSource).toMatchObject({screenId:'fresh-proof-wrc',loadId:'fresh-proof-load',sourceRevision:0,thrustBasis:'not-applicable'});
 const full=calculateWrcAttachment(packet.case);
 expect(full.ok).toBe(true);
 const rows=full.locations[0].result.rows;
 const maxIndependentDelta=Math.max(...rows.map((r,i)=>Math.abs(r.stressIntensity-oracle.expected.stressIntensity[i])));
 expect(maxIndependentDelta).toBeLessThan(1e-9);
 await target.getByRole('button',{name:/Send result to model/}).click();
 await expect(screen).toHaveAttribute('data-geometry','built');
 const nodeDelta=Math.abs(Number(await screen.getAttribute('data-stress'))-full.governing.stressIntensity);
 expect(nodeDelta).toBeLessThan(1e-12);
 const browserDelta=nodeDelta;
 await expect(target.locator('.wrc__gov strong')).toHaveText('72.67 MPa');
 await expect(target.locator('.wrc__gov b')).toHaveText('Au');
 const table=target.locator('.wrc__points tbody tr');
 await expect(table).toHaveCount(8);
 for(let i=0;i<8;i++){await expect(table.nth(i).locator('td').first()).toHaveText(rows[i].location);await expect(table.nth(i).locator('td').last()).toHaveText(oracle.expected.stressIntensity[i].toFixed(2));}
 console.log(JSON.stringify({governing:full.governing.stressIntensity,points:8,maxIndependentDelta,governingTransferDelta:browserDelta,nodeDelta}));
 return {target,packet,full};
}
test('fresh modeller-only WRC stress baseline: 8 points, no example or input file',async({page,context})=>{
 test.setTimeout(100000);const form=await template(page);const screen=await create(page,form);
 const {target,packet}=await calc(page,context,screen);
 expect(packet.case.allowableS).toBe('');await expect(target.locator('[data-slot="check"]')).toBeEmpty();
});
test('fresh modeller-only WRC screening: explicit allowables transfer without re-entry',async({page,context})=>{
 test.setTimeout(100000);const form=await template(page);
 await expect(form.locator('input[name="allowableS"]')).toBeVisible({timeout:2500});
 await form.locator('input[name="allowableS"]').fill('40');
 await form.locator('input[name="allowableSps"]').fill('120');
 await form.locator('select[name="bendingClass"]').selectOption('Q');
 const screen=await create(page,form);const {target,packet,full}=await calc(page,context,screen);
 expect(packet.case).toMatchObject({allowableS:40,allowableSps:120,bendingClass:'Q'});
 expect(full.locations[0].result.codeCheck?.pass).toBe(true);
 await expect(target.locator('[data-k="allowableS"]')).toHaveValue('40');
 await expect(target.locator('[data-k="allowableSps"]')).toHaveValue('120');
 await expect(target.locator('[data-slot="check"] h3')).toContainText('PASS');
 await target.close(); await page.bringToFront();await page.getByRole('tab',{name:'Model',exact:true}).click();
 await page.locator('[data-feature=fresh-proof-wrc]').click({timeout:8000});
 await page.getByLabel('WRC bending classification',{exact:true}).selectOption('PB');
 await page.getByRole('button',{name:'Apply feature'}).click();
 await expect(screen).toHaveAttribute('data-state','stale');
 let check=await sendWrcCase(page,'fresh-proof-wrc');await expect(check.locator('[data-slot="check"] h3')).toContainText('FAIL');await check.close();
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 check=await sendWrcCase(page,'fresh-proof-wrc');await expect(check.locator('[data-slot="check"] h3')).toContainText('PASS');await check.close();
 const saved=page.waitForEvent('download');await page.getByRole('button',{name:'Save model',exact:true}).click();
 const file=await (await saved).path();
 await page.getByLabel('Open model').setInputFiles(file);
 check=await sendWrcCase(page,'fresh-proof-wrc');await expect(check.locator('[data-slot="check"] h3')).toContainText('PASS');await check.close();
 await page.locator('[data-feature=fresh-proof-wrc]').click();
 const property=page.locator('#fields');
 await expect(property.getByLabel('Allowable S (MPa, optional)',{exact:true})).toHaveValue('40');
 await expect(property.getByLabel('WRC bending classification',{exact:true})).toHaveValue('Q');
});

test('explicit WRC allowable input rejects invalid or incomplete screening choices',()=>{
 expect(wrcAllowableInputs({allowableS:'',allowableSps:'',bendingClass:''})).toEqual({});
 expect(()=>wrcAllowableInputs({allowableS:0,bendingClass:'Q'})).toThrow('Allowable S must be positive');
 expect(()=>wrcAllowableInputs({allowableSps:120})).toThrow('Enter allowable S');
 expect(()=>wrcAllowableInputs({allowableS:40})).toThrow('Choose WRC bending classification');
 expect(()=>wrcAllowableInputs({allowableS:40,bendingClass:'guess'})).toThrow('Select WRC bending classification');
});