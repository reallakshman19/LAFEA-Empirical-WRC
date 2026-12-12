import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {benchmarkModel,benchmarkInputs,sourceCase} from './fixtures/attachment-edit-model.js';
import {engineeringTemplate} from '../src/app/modeller/engineering-template.js';
import {radialPadSeating,radialBorePenetration} from '../src/app/modeller/radial-connection-checks.js';

const button=(p,name)=>p.getByRole('button',{name,exact:true});
const ready=p=>expect(p.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
const tab=(p,name)=>p.getByRole('tab',{name,exact:true}).click();
async function load(p,model){
 await p.goto('/modeller.html');
 await p.getByLabel('Open model').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))});
 await expect(p.locator('#model-status')).toContainText('Model opened');await ready(p);
}
const check=(p,kind)=>p.locator('#radial-connection-checks [data-connection-check="'+kind+'"]');
async function expectStates(p,pad,bore){
 await tab(p,'Mesh');
 await expect(check(p,'pad')).toHaveAttribute('data-state',pad);
 await expect(check(p,'bore')).toHaveAttribute('data-state',bore);
}
async function download(p,name){
 const [dl]=await Promise.all([p.waitForEvent('download'),button(p,name).click()]);
 return JSON.parse(await readFile(await dl.path(),'utf8'));
}

test('radial math follows independent STEP measurements, including a shallow and a short cutter',()=>{
 const R=1080.5,r=1055.5,b=441.2;
 for(const [overlap,a,neck,contact,missing] of [[125,532.2,457.2,232803.181519,5.800697],[125,542.2,462.2,245197.047651,8.562559],[160,532.2,457.2,247138.964204,0],[110,532.2,457.2,205393.326261,16.891565]]){
  const check=radialPadSeating(R,a,neck,R-overlap,R+550);
  expect(Math.abs(check.contactArea-contact)).toBeLessThan(.01);
  expect(Math.abs(check.missingPercent-missing)).toBeLessThan(.00001);
 }
 expect(radialBorePenetration(R,r,b,R-125,R+550)).toEqual({state:'clear',residualVolume:0});
 expect(radialBorePenetration(R,r,b,R-110,R+550).residualVolume).toBeCloseTo(48402.900105,2);
 expect(radialBorePenetration(R,r,b,R-160,R-5).residualVolume).toBeGreaterThan(0);
 expect(radialPadSeating(R,R,457.2,R-125,R+550)).toBeNull();
});

test('36-inch advisory follows the real attachment edit and undo without changing the benchmark',async({page})=>{
 test.setTimeout(130000);
 const original=benchmarkModel(false);await load(page,original);
 await expectStates(page,'warning','clear');
 await expect(check(page,'pad')).toContainText('5.80% missing');await expect(check(page,'pad')).toContainText('15.16 mm');
 await tab(page,'Model');expect(await download(page,'Save model')).toEqual(original);
 await page.locator('[data-feature="a1-nozzle-attachment"]').click();
 await button(page,'Edit attachment').click();
 const d=page.getByRole('dialog',{name:'Edit attachment'});
 for(const [label,value] of [['Attachment outside diameter (mm)',sourceCase.attachmentOutsideDiameter+10],['Attachment wall thickness (mm)',17],['Reinforcing pad outside diameter (mm)',sourceCase.padOutsideDiameter+20]])
  await d.getByLabel(label,{exact:true}).fill(String(value));
 await button(d,'Apply attachment changes').click();
 await expect(d).toBeHidden({timeout:90000});await ready(page);
 await expectStates(page,'warning','clear');
 await expect(check(page,'pad')).toContainText('8.56% missing');await expect(check(page,'pad')).toContainText('20.89 mm');
 await tab(page,'Model');await button(page,'Undo').click();await ready(page);
 await expectStates(page,'warning','clear');await expect(check(page,'pad')).toContainText('5.80% missing');
 await tab(page,'Model');expect((await download(page,'Save model')).features).toEqual(original.features);
});

for(const [overlap,state] of [[160,'clear'],[110,'warning']]){
 test(overlap+' mm independent control separates seating and bore and keeps native export enabled',async({page})=>{
  test.setTimeout(100000);
  await load(page,engineeringTemplate('nozzle-on-pipe',{...benchmarkInputs,overlap,geometryOnly:false}));
  await expectStates(page,state,state);
  await expect(check(page,'pad')).toContainText(overlap===160?'Full geometric seating':'16.89% missing');
  await expect(check(page,'bore')).toContainText(overlap===160?'No residual material':'48,402.90 mm³');
  await page.getByText('Prepare mesh geometry',{exact:true}).click();
  const packet=await download(page,'Prepare and export native geometry');
  expect(packet.bodies).toHaveLength(3);
  expect(packet.bodies.every(b=>b.state==='exported'&&b.step.startsWith('ISO-10303-21;'))).toBe(true);
 });
}

test('unsupported inclined geometry does not report a clear result',async({page})=>{
 test.setTimeout(100000);
 const m=structuredClone(benchmarkModel(false));
 for(const f of m.features.filter(f=>['a1-nozzle-placed','a1-nozzle-bore-position','a1-nozzle-pad-position'].includes(f.id)))f.params.inclination=5;
 await load(page,m);await expectStates(page,'unavailable','unavailable');
 await expect(check(page,'pad')).not.toContainText('Full geometric seating');
 await expect(check(page,'bore')).not.toContainText('No residual material');
});