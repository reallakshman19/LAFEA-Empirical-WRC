import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {benchmarkModel,sourceCase} from './fixtures/attachment-edit-model.js';
import {returnWrcCase} from './helpers/wrc-roundtrip.js';
import {calculateWrcAttachment} from '../src/app/wrc/wrc-calc.js';

const button=(root,name)=>root.getByRole('button',{name,exact:true});
const field=(root,name)=>root.getByLabel(name,{exact:true});
const ready=page=>expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
const asFile=(value,name)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
const download=async(page,name)=>{
 const [file]=await Promise.all([page.waitForEvent('download'),button(page,name).click()]);
 return JSON.parse(await readFile(await file.path(),'utf8'));
};

test('reopen the 36-inch nozzle geometry without analysis inputs and run an independently entered case',async({page})=>{
 test.setTimeout(180000);
 const source=structuredClone(benchmarkModel(false));source.revision=7;
 const f=(id,op,params,inputs=[])=>({id,op,params,inputs});
 source.features.push(
  f('old-fixed','support-intent',{x:'fixed',y:'free',z:'free'},['a1-nozzle-host-start']),
  f('old-pressure','pressure-intent',{pressure:0.71,thrustBasis:'excluded'},['a1-nozzle-host-inner']),
  f('old-material','material-definition',{grade:'Old project grade',source:'Previous design only',elasticModulus:200000,poissonRatio:.3}),
  f('old-assignment','material-assignment',{thickness:sourceCase.shellThickness},['pipe','old-material'])
 );
 await page.goto('/modeller.html');
 await field(page,'Open model').setInputFiles(asFile(source,'with-analysis.json'));
 await expect(page.locator('#model-status')).toContainText('Model opened');
 await ready(page);
 const initial=await returnWrcCase(page,'a1-nozzle-wrc');
 expect(Number(await initial.result.getAttribute('data-stress'))).toBeCloseTo(108.77955686824245,8);
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 await page.getByText('Reusable geometry templates',{exact:true}).click();
 const template=await download(page,'Save geometry template');
 expect(template).toEqual(benchmarkModel(true));
 const original=await download(page,'Save model');expect(original).toEqual(source);
 const open=field(page,'Open geometry template');
 await open.setInputFiles(asFile(source,'not-a-template.json'));
 await expect(page.locator('.geometry-templates [role=status]')).toContainText('contains local-load');
 expect(await download(page,'Save model')).toEqual(original);
 const invalid=structuredClone(template);invalid.features[0].params.outerRadius=-1;
 await open.setInputFiles(asFile(invalid,'invalid-dimensions.json'));
 await expect(page.locator('.geometry-templates [role=status]')).toContainText('Invalid geometry feature');
 expect(await download(page,'Save model')).toEqual(original);
 page.once('dialog',async dialog=>{expect(dialog.message()).toContain('Replace the current model');await dialog.dismiss();});
 await open.setInputFiles(asFile(template,'template.json'));
 await expect(page.locator('.geometry-templates [role=status]')).toContainText('Current model unchanged');
 expect(await download(page,'Save model')).toEqual(original);
 page.once('dialog',async dialog=>{await dialog.accept();});
 await open.setInputFiles(asFile(template,'template.json'));
 await expect(page.locator('.geometry-templates [role=status]')).toContainText('Add fresh loads and pressure');
 await ready(page);
 expect(await download(page,'Save model')).toEqual(template);
 await expect(page.locator('[data-wrc-screen]')).toHaveCount(0);
 await button(page,'Set up first WRC case').click();
 const dialog=page.getByRole('dialog',{name:'New load case'});
 for(const label of ['Fx','Fy','Fz','Mx','My','Mz','Design pressure (MPa)','Shell corrosion allowance (mm)','Membrane SCF Kn','Bending SCF Kb']){
  await expect(field(dialog,label)).toHaveValue('');
 }
 await field(dialog,'Case name').fill('Fresh template case');
 await field(dialog,'Force unit').selectOption('N');
 await field(dialog,'Moment unit').selectOption(sourceCase.momentUnit);
 for(const key of ['Fx','Fy','Fz','Mx','My','Mz'])await field(dialog,key).fill('0');
 for(const axis of ['X','Y','Z'])await field(dialog,'Application offset local '+axis+' (mm)').fill('0');
 for(const [label,value] of [['Design pressure (MPa)','0.42'],['Shell corrosion allowance (mm)','0'],
  ['Membrane SCF Kn','1'],['Bending SCF Kb','1']])await field(dialog,label).fill(value);
 for(const [label,value] of [['Load coordinate frame','attachment'],['Pressure stress method','THIN'],
  ['Gamma interpolation','LINEAR_GAMMA'],['Entered nozzle pressure thrust','excluded']])await field(dialog,label).selectOption(value);
 await button(dialog,'Save load case').click();await expect(dialog).toBeHidden();
 const model=await download(page,'Save model'),id=model.features.find(x=>x.op==='wrc-screen').id;
 expect(model.features.filter(x=>x.op!=='wrc-screen'&&x.op!=='local-load')).toEqual(template.features);
 const direct=calculateWrcAttachment({...sourceCase,cylinderLength:12000,attachmentStation:6000,attachmentThickness:16,
  designPressure:.42,corrosionAllowance:0,Kn:1,Kb:1,loads:{P:0,Vc:0,Vl:0,Mc:0,Ml:0,Mt:0}});
 expect(direct.ok).toBe(true);
 const fresh=await returnWrcCase(page,id);
 expect(Number(await fresh.result.getAttribute('data-stress'))).toBeCloseTo(direct.governing.stressIntensity,9);
 const shown=await fresh.result.locator('tbody tr').evaluateAll(rows=>rows.map(r=>[...r.cells].map(c=>c.textContent)));
 expect(shown).toEqual(direct.locations.flatMap(l=>l.result.rows).map(r=>
   [r.location,r.circumferential,r.longitudinal,r.shear,r.stressIntensity].map(v=>typeof v==='number'?v.toFixed(3):v)));
});
