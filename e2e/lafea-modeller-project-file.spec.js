import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {benchmarkModel,benchmarkInputs} from './fixtures/attachment-edit-model.js';
import {returnWrcCase} from './helpers/wrc-roundtrip.js';
import {engineeringTemplate} from '../src/app/modeller/engineering-template.js';
import {EXAMPLE_CASES} from '../src/app/wrc/wrc-calc.js';

const first='a1-nozzle-wrc';
const b=(page,name)=>page.getByRole('button',{name,exact:true});
const status=page=>page.locator('#model-status');
const row=(page,id)=>page.locator('[data-wrc-screen="'+id+'"]');
const kernel=page=>expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
const pointTable=(page,id)=>row(page,id).locator('tbody tr').evaluateAll(rows=>rows.map(r=>r.innerText));
async function download(page,label){
 const [file]=await Promise.all([page.waitForEvent('download'),b(page,label).click()]);
 return readFile(await file.path(),'utf8');
}
async function open(page,packet,project=false){
 await page.locator('#open').setInputFiles({name:'engineering.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))});
 await expect(status(page)).toContainText(project?'Project opened':'Model opened');
 await kernel(page);
}
async function fresh(browser,working){
 const context=await browser.newContext({baseURL:test.info().project.use.baseURL});
 try{
  const page=await context.newPage();
  await page.goto('/modeller.html');
  expect(await page.evaluate(()=>sessionStorage.getItem('lafea.local-stress.returned-wrc.v1'))).toBeNull();
  await working(page);
 }finally{await context.close();}
}
async function manage(page,id,label){
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 const card=page.locator('[data-case-id="'+id+'"]');
 await card.getByText('Manage case',{exact:true}).click();
 await b(card,label).click();
}
async function saveCase(page,title,values){
 const dialog=page.getByRole('dialog',{name:title});
 for(const [label,value] of Object.entries(values))await dialog.getByLabel(label,{exact:true}).fill(value);
 await b(dialog,'Save load case').click();
 await expect(dialog).toBeHidden();
}

test('A4 reinforced nozzle project reopens two independent WRC results without tab recovery',async({page,browser})=>{
 test.setTimeout(150000);
 await page.goto('/modeller.html');await open(page,benchmarkModel(false));
 await page.locator('#model-settings summary').click();
 await page.locator('#kernel-tolerance').fill('0.25');await page.locator('#kernel-tolerance').press('Tab');
 await kernel(page);await page.locator('#model-settings summary').click();
 await returnWrcCase(page,first);
 await manage(page,first,'Edit / rename');
 await saveCase(page,'Edit load case',{'Case name':'Normal / renamed'});
 await manage(page,first,'Duplicate case');
 await saveCase(page,'Duplicate load case',{'Case name':'Start-up','Fx':'3400'});
 const legacy=JSON.parse(await download(page,'Save model'));
 const second=legacy.features.find(f=>f.params.caseName==='Start-up').id;
 await returnWrcCase(page,second);
 const original=[await pointTable(page,first),await pointTable(page,second)];
 expect(original.map(x=>x.length)).toEqual([16,16]);
 expect(Number(await row(page,first).getAttribute('data-stress'))).toBeCloseTo(108.77955686824245,9);
 const csv=await download(page,'Export current WRC results CSV');
 const project=JSON.parse(await download(page,'Save project'));
 expect(project.model).toEqual(legacy);
 expect(project.settings[0]).toBe('0.25');
 expect(project.wrc.selected).toBe(second);
 expect(project.wrc.cases.map(c=>c.revision)).toEqual([0,legacy.revision]);
 await page.close();
 await fresh(browser,async restored=>{
  await open(restored,project,true);
  await expect(status(restored)).toContainText('2 WRC results restored');
  await expect(restored.getByRole('tab',{name:'View Result',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(restored.getByLabel('Result case',{exact:true})).toHaveValue(second);
  await expect(restored.getByLabel('Plot',{exact:true})).toHaveValue('wrc');
  await expect(restored.locator('#canvas [data-stress-point="Cu"]')).toBeVisible();
  expect([await pointTable(restored,first),await pointTable(restored,second)]).toEqual(original);
  expect(await download(restored,'Export current WRC results CSV')).toEqual(csv);
  expect(JSON.parse(await download(restored,'Save model'))).toEqual(legacy);
  await b(restored,'Model report').click();
  const report=(await download(restored,'Download HTML')).split('<section id="wrc">')[1].split('</section>')[0];
  expect(report).toContain('Normal / renamed');
  expect(report).toContain('Start-up');
  expect(report).toContain('Calculated at revision 0');
  expect(report).toContain('108.780');
  await restored.locator('#report-close').click();
  await restored.reload();await kernel(restored);
  await expect(row(restored,first)).toHaveAttribute('data-state','calculated');
  await expect(restored.locator('#kernel-tolerance')).toHaveValue('0.25');
  expect(await download(restored,'Export current WRC results CSV')).toEqual(csv);
  // The native model path must never import or inherit results.
  await open(restored,legacy);
  await expect(restored.locator('[data-wrc-screen]')).toHaveCount(0);
  await restored.getByRole('tab',{name:'Model',exact:true}).click();
  await expect(restored.locator('[data-case-id="'+first+'"]')).toContainText('Not run');
 });
 await fresh(browser,async rejected=>{
  const tampered=structuredClone(project);
  tampered.wrc.cases[0].result.locations[0].result.rows[0].stressIntensity+=1;
  await open(rejected,tampered,true);
  await expect(status(rejected)).toContainText('1 WRC result restored; 1 not restored');
  await expect(row(rejected,first)).toHaveAttribute('data-state','stale');
  await expect(row(rejected,first)).toContainText('Saved values no longer match');
  await expect(row(rejected,second)).toHaveAttribute('data-state','calculated');
  expect(await pointTable(rejected,second)).toEqual(original[1]);
  const staleCsv=(await download(rejected,'Export current WRC results CSV')).split('\r\n').find(line=>line.includes('"'+first+'"'));
  expect(staleCsv).toContain('"stale","","",""');
 });
});

test('tab recovery preserves WRC points after Undo and Redo of a rename, but not a pressure edit',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/modeller.html');await open(page,benchmarkModel(false));
 await manage(page,first,'Edit / rename');
 await saveCase(page,'Edit load case',{'Case name':'Normal renamed'});
 await returnWrcCase(page,first);
 const original=await pointTable(page,first),stress=await row(page,first).getAttribute('data-stress');
 expect(original).toHaveLength(16);
 await b(page,'Undo').click();
 await expect(row(page,first)).toHaveAttribute('data-state','calculated');
 await expect(page.locator('[data-case-id="'+first+'"] strong')).toHaveText(first);
 await b(page,'Redo').click();
 await expect(row(page,first)).toHaveAttribute('data-state','calculated');
 await expect(page.locator('[data-case-id="'+first+'"] strong')).toHaveText('Normal renamed');
 await page.reload();await kernel(page);
 await expect(row(page,first)).toHaveAttribute('data-state','calculated');
 expect(await pointTable(page,first)).toEqual(original);
 expect(await row(page,first).getAttribute('data-stress')).toBe(stress);
 await manage(page,first,'Edit / rename');
 await saveCase(page,'Edit load case',{'Case name':'Temporary title'});
 await b(page,'Undo').click();
 await page.reload();await kernel(page);
 await expect(row(page,first)).toHaveAttribute('data-state','calculated');
 expect(await pointTable(page,first)).toEqual(original);
 await manage(page,first,'Edit / rename');
 await saveCase(page,'Edit load case',{'Design pressure (MPa)':'0.92'});
 await expect(row(page,first)).toHaveAttribute('data-state','stale');
 await b(page,'Undo').click();await b(page,'Redo').click();
 await expect(row(page,first)).toHaveAttribute('data-state','stale');
 await page.reload();await kernel(page);
 await expect(row(page,first)).toHaveCount(0);
});

test('A4 trunnion project preserves eight WRC points and does not revive a stale calculation',async({page,browser})=>{
 test.setTimeout(150000);
 const source=EXAMPLE_CASES.TRUNNION_10IN,l=source.loads,id='trunnion-10in-wrc';
 const model=engineeringTemplate('trunnion-on-pipe',{...benchmarkInputs,prefix:'trunnion-10in',hostOD:source.shellOutsideDiameter,hostWall:source.shellThickness,
  hostLength:3800,station:0.5,projection:170,overlap:65,attachmentOD:source.attachmentOutsideDiameter,attachmentWall:9.27,
  construction:'hollow',padOutsideDiameter:'',padThickness:'',Fx:l.Vl,Fy:-l.Vc,Fz:l.P,Mx:-l.Mc,My:-l.Ml,Mz:-l.Mt,
  pressure:source.designPressure??0,corrosionAllowance:source.corrosionAllowance,forceUnit:source.forceUnit,momentUnit:source.momentUnit,Kn:source.Kn??1,Kb:source.Kb??1,
  thrustBasis:source.designPressure>0?'excluded':'not-applicable'});
 await page.goto('/modeller.html');await open(page,model);
 await returnWrcCase(page,id);
 const points=await pointTable(page,id);
 expect(points).toHaveLength(8);
 expect(Number(await row(page,id).getAttribute('data-stress'))).toBeCloseTo(89.142516,5);
 const project=JSON.parse(await download(page,'Save project'));
 await page.close();
 await fresh(browser,async restored=>{
  await open(restored,project,true);
  await expect(status(restored)).toContainText('1 WRC result restored');
  expect(await pointTable(restored,id)).toEqual(points);
  await manage(restored,id,'Edit / rename');
  await saveCase(restored,'Edit load case',{'Fx':'420'});
  await expect(row(restored,id)).toHaveAttribute('data-state','stale');
  const stale=JSON.parse(await download(restored,'Save project'));
  expect(stale.wrc.cases).toEqual([{id,revision:model.revision,state:'stale'}]);
  await restored.close();
  await fresh(browser,async freshStale=>{
   await open(freshStale,stale,true);
   await expect(status(freshStale)).toContainText('0 WRC results restored; 1 not restored');
   await expect(row(freshStale,id)).toHaveAttribute('data-state','stale');
   await expect(row(freshStale,id)).toContainText('already out of date');
   expect(await pointTable(freshStale,id)).toEqual([]);
  });
 });
 await fresh(browser,async rejected=>{
  const different=structuredClone(project);
  const load=different.model.features.find(f=>f.op==='local-load');
  load.params.Fx=1234;
  await open(rejected,different,true);
  await expect(status(rejected)).toContainText('0 WRC results restored');
  await expect(row(rejected,id)).toHaveAttribute('data-state','stale');
  expect(JSON.parse(await download(rejected,'Save model'))).toEqual(different.model);
 });
});
