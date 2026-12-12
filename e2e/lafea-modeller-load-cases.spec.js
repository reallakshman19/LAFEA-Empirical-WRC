import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {benchmarkModel,benchmarkInputs,sourceCase} from './fixtures/attachment-edit-model.js';
import {returnWrcCase,sendWrcCase} from './helpers/wrc-roundtrip.js';
import {calculateWrcAttachment} from '../src/app/wrc/wrc-calc.js';
import {FORCE_UNITS} from '../src/app/wrc/wrc-units.js';

const nozzle='a1-nozzle-attachment',first='a1-nozzle-wrc';
const button=(root,name)=>root.getByRole('button',{name,exact:true});
const field=(root,label)=>root.getByLabel(label,{exact:true});
const ready=page=>expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
const modelTab=page=>page.getByRole('tab',{name:'Model',exact:true}).click();
const row=(page,id)=>page.locator('[data-wrc-screen="'+id+'"]');
async function load(page,m){
 await field(page,'Open model').setInputFiles({name:'nozzle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(m))});
 await expect(page.locator('#model-status')).toContainText('Model opened');await ready(page);
}
async function download(page,name){
 const [file]=await Promise.all([page.waitForEvent('download'),button(page,name).click()]);
 return JSON.parse(await readFile(await file.path(),'utf8'));
}
async function manage(page,id,name){
 await modelTab(page);
 const group=page.locator('[data-case-id="'+id+'"]');
 const menu=group.getByText('Manage case',{exact:true});
 if(!await menu.evaluate(summary=>summary.parentElement.open))await menu.click();
 await button(group,name).click();
}
async function save(dialog){
 await button(dialog,'Save load case').click();await expect(dialog).toBeHidden();
}
async function checkPoints(page,id,{Fx=benchmarkInputs.Fx,designPressure=sourceCase.designPressure}={}){
 await modelTab(page);
 const packet=await download(page,'Export WRC case: '+id);
 const expected={...sourceCase,cylinderLength:12000,attachmentStation:6000,attachmentThickness:16,designPressure,
   loads:{...sourceCase.loads,Vl:Fx}};
 expect(packet.case.designPressure).toBe(designPressure);
 expect(packet.case.loads.Vl).toBeCloseTo(Fx*FORCE_UNITS[benchmarkInputs.forceUnit],8);
 const direct=calculateWrcAttachment(expected);expect(direct.ok).toBe(true);
 const {result}=await returnWrcCase(page,id);
 expect(Number(await result.getAttribute('data-stress'))).toBeCloseTo(direct.governing.stressIntensity,9);
 const points=direct.locations.flatMap(l=>l.result.rows);
 expect(points).toHaveLength(16);
 const displayed=await result.locator('tbody tr').evaluateAll(rows=>rows.map(r=>[...r.cells].map(c=>c.textContent)));
 expect(displayed).toEqual(points.map(r=>[r.location,r.circumferential,r.longitudinal,r.shear,r.stressIntensity].map(v=>typeof v==='number'?v.toFixed(3):v)));
 return packet;
}
test('three independently editable named cases share the reinforced nozzle and round-trip 48 WRC points',async({page,context})=>{
 test.setTimeout(180000);
 const original=benchmarkModel(false);await page.goto('/modeller.html');await load(page,original);
 const legacy=await checkPoints(page,first);
 await manage(page,first,'Edit / rename');
 let dialog=page.getByRole('dialog',{name:'Edit load case'});
 await field(dialog,'Case name').fill('Normal operation');await save(dialog);
 await expect(row(page,first)).toHaveAttribute('data-state','calculated');
 for(const [name,load] of [['Start-up','3400'],['Shutdown','-9800']]){
  await manage(page,first,'Duplicate case');
  dialog=page.getByRole('dialog',{name:'Duplicate load case'});
  await field(dialog,'Case name').fill(name);await field(dialog,'Fx').fill(load);await save(dialog);
 }
 await expect(row(page,first)).toHaveAttribute('data-state','calculated');
 await page.getByRole('tab',{name:'View Result',exact:true}).click();
 const comparison=page.getByRole('region',{name:'Compare WRC load cases'});
 await expect(comparison.getByRole('row',{name:/Start-up/})).toContainText('Not run');
 await expect(comparison.getByRole('row',{name:/Shutdown/})).toContainText('Not run');
 await expect(comparison.getByText('1 of 3 current',{exact:false})).toBeVisible();
 await modelTab(page);
 const model=await download(page,'Save model');
 const cases=model.features.filter(f=>f.op==='wrc-screen');
 const [second,third]=['Start-up','Shutdown'].map(name=>cases.find(f=>f.params.caseName===name).id);
 const geometry=m=>m.features.filter(f=>!['local-load','wrc-screen'].includes(f.op));
 expect(geometry(model)).toEqual(geometry(original));
 const p2=await checkPoints(page,second,{Fx:3400}),p3=await checkPoints(page,third,{Fx:-9800});
 expect(new Set([legacy,p2,p3].map(p=>JSON.stringify(p.case.loads))).size).toBe(3);
 expect([p2,p3].map(p=>p.case.loadCases[0].name)).toEqual(['Start-up','Shutdown']);
 await expect(page.getByText(/Highest of 3 current cases/)).toBeVisible();
 await expect(comparison.locator('tr[data-governing]')).toHaveCount(1);
 await expect(comparison.getByText('3 of 3 current',{exact:false})).toBeVisible();
 await button(comparison,'Show governing point for Start-up').click();
 await expect(page.getByLabel('Result case',{exact:true})).toHaveValue(second);
 await expect(page.locator('#canvas [data-stress-point][data-governing]')).toBeVisible();
 await expect(comparison.locator('[aria-current="true"]')).toContainText('Start-up');
 const old=await sendWrcCase(page,second);
 const unrelated=await sendWrcCase(page,third);
 await page.bringToFront();
 await manage(page,second,'Edit / rename');dialog=page.getByRole('dialog',{name:'Edit load case'});
 await field(dialog,'Design pressure (MPa)').fill('0.92');await save(dialog);
 await expect(row(page,second)).toHaveAttribute('data-state','stale');
 await expect(row(page,first)).toHaveAttribute('data-state','calculated');
 await expect(row(page,third)).toHaveAttribute('data-state','calculated');
 await page.getByRole('tab',{name:'View Result',exact:true}).click();
 const staleCompare=comparison.getByRole('row',{name:/Start-up/});
 await expect(staleCompare).toContainText('Out of date');
 await expect(staleCompare.getByRole('cell').nth(1)).toHaveText('—');
 await expect(staleCompare.getByRole('button')).toHaveCount(0);
 await expect(comparison.getByText('2 of 3 current',{exact:false})).toBeVisible();
 await button(page,'Model report').click();
 const [reportDownload]=await Promise.all([page.waitForEvent('download'),button(page,'Download HTML').click()]);
 const reportHtml=await readFile(await reportDownload.path(),'utf8');
 await button(page,'Close').click();
 const report=await context.newPage();await report.setContent(reportHtml);
 await expect(report.locator('#review')).toContainText('2 of 3 cases have current results');
 await expect(report.locator('#review tbody tr')).toHaveCount(1);
 await expect(report.locator('#review li')).toContainText('Start-up');
 await expect(report.locator('#wrc tbody tr')).toHaveCount(35);
 const staleReport=report.locator('#wrc tbody').first().getByRole('row',{name:/Start-up/});
 await expect(staleReport.getByRole('cell').nth(4)).toHaveText('\u2014');
 const [normalBasis,startBasis,shutdownBasis]=[legacy,p2,p3].map((p,i)=>({
  table:report.locator('#wrc-basis table').nth(i),forces:'P '+p.case.loads.P+', Vc '+p.case.loads.Vc+', Vl '+p.case.loads.Vl
 }));
 for(const basis of [normalBasis,startBasis,shutdownBasis]){
  await expect(basis.table.getByRole('row',{name:/Signed forces/})).toContainText(basis.forces);
 }
 await expect(startBasis.table.getByRole('row',{name:/Design pressure/})).toContainText('0.92');
 await expect(shutdownBasis.table.getByRole('row',{name:/Design pressure/})).toContainText(String(p3.case.designPressure));
 await expect(startBasis.table.getByRole('row',{name:/Pressure thrust/})).toContainText('Excluded from entered loads');
 await report.close();await page.bringToFront();
 await old.getByRole('button',{name:/Send result to model/}).click();
 await expect(old.getByText(/Model changed or geometry is unavailable/)).toBeVisible();await old.close();
 await unrelated.getByRole('button',{name:/Send result to model/}).click();
 await expect(unrelated.getByText(/Result received: Shutdown/)).toBeVisible();await unrelated.close();await page.bringToFront();
 await checkPoints(page,second,{Fx:3400,designPressure:.92});
 await modelTab(page);await page.locator('[data-feature="'+nozzle+'"]').click();
 await button(page,'Edit attachment').click();dialog=page.getByRole('dialog',{name:'Edit attachment'});
 await expect(field(dialog,'Fx')).toHaveCount(0);
 await field(dialog,'Weld size (mm)').fill('9');
 await button(dialog,'Apply attachment changes').click();await expect(dialog).toBeHidden();
 for(const id of [first,second,third])await expect(row(page,id)).toHaveAttribute('data-state','stale');
 await modelTab(page);
 page.once('dialog',async prompt=>{expect(prompt.message()).toContain('Shutdown');await prompt.accept();});
 await manage(page,third,'Delete case');await expect(page.locator('[data-case-id="'+third+'"]')).toHaveCount(0);
 const afterDelete=await download(page,'Save model');
 expect(afterDelete.features.some(f=>f.id===third||f.id===cases.find(f=>f.id===third).inputs[0])).toBe(false);
 await button(page,'Undo').click();await expect(page.locator('[data-case-id="'+third+'"]')).toBeVisible();
 await load(page,model);await expect(page.locator('[data-case-id="'+third+'"]')).toContainText('Shutdown');
 await expect(row(page,first)).toHaveCount(0);
 await load(page,original);expect(await download(page,'Save model')).toEqual(original);
});
test('new case is blank until authored; older transfers cannot stamp the same case on a reopened model',async({page})=>{
 test.setTimeout(120000);
 const original=benchmarkModel(false);await page.goto('/modeller.html');await load(page,original);
 const staleTab=await sendWrcCase(page,first),newer=await sendWrcCase(page,first);
 await staleTab.getByRole('button',{name:/Send result to model/}).click();
 await expect(staleTab.getByText(/A newer calculator tab was opened/)).toBeVisible();await staleTab.close();
 await page.bringToFront();await modelTab(page);
 await button(page,'New load case for '+nozzle).click();
 const dialog=page.getByRole('dialog',{name:'New load case'});
 await expect(field(dialog,'Fx')).toHaveValue('');
 await expect(field(dialog,'Design pressure (MPa)')).toHaveValue('');
 const l=original.features.find(f=>f.op==='local-load').params,s=original.features.find(f=>f.op==='wrc-screen').params;
 await field(dialog,'Case name').fill(first);
 for(const [key,label] of [['frame','Load coordinate frame'],['forceUnit','Force unit'],['momentUnit','Moment unit']])await field(dialog,label).selectOption(l[key]);
 for(const key of ['Fx','Fy','Fz','Mx','My','Mz'])await field(dialog,key).fill(String(l[key]));
 for(const key of ['x','y','z'])await field(dialog,'Application offset local '+key.toUpperCase()+' (mm)').fill(String(l['r'+key]));
 for(const [key,label] of [['designPressure','Design pressure (MPa)'],['corrosionAllowance','Shell corrosion allowance (mm)'],['Kn','Membrane SCF Kn'],['Kb','Bending SCF Kb']])
  await field(dialog,label).fill(String(s[key]));
 for(const [key,label] of [['pressureStressMethod','Pressure stress method'],['coordinate','Gamma interpolation'],['thrustBasis','Entered nozzle pressure thrust']])
  await field(dialog,label).selectOption(s[key]);
 await button(dialog,'Save load case').click();await expect(dialog.getByRole('status')).toContainText('already exists');
 await field(dialog,'Case name').fill('Standby');await save(dialog);
 await expect(page.locator('[data-case-id]').filter({hasText:'Standby'})).toContainText('Not run');
 const saved=await download(page,'Save model');
 await load(page,saved);
 await newer.getByRole('button',{name:/Send result to model/}).click();
 await expect(newer.getByText(/Model changed or geometry is unavailable/)).toBeVisible();await newer.close();
 await expect(row(page,first)).toHaveCount(0);
});
