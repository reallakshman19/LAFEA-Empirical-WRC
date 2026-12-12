import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {returnWrcCase} from './helpers/wrc-roundtrip.js';
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const tab=(page,name)=>page.getByRole('tab',{name,exact:true});
const download=async(page,name)=>{
  const [file]=await Promise.all([page.waitForEvent('download',{timeout:18000}),button(page,name).click()]);
  return {file,text:await readFile(await file.path(),'utf8')};
};
async function sample(page){
  await page.goto('/modeller.html');
  await button(page,'Sample: nozzle through a pipe wall').click();
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
}
async function showReport(page){
  await tab(page,'View Result').click();
  await button(page,'Model report').click();
  await expect(page.getByRole('dialog',{name:'Model report'})).toBeVisible();
}

test('actual report contains the current nozzle, engineering drawings and returned WRC points and prints to A4 PDF',async({page,context})=>{
  test.setTimeout(120000);page.setDefaultTimeout(12000);
  await sample(page);
  const {text:model}=await download(page,'Save model'),source=JSON.parse(model);
  const expectedHash=createHash('sha256').update(JSON.stringify(source)).digest('hex');
  const {result}=await returnWrcCase(page,'nozzle-wrc');
  const value=Number(await result.getAttribute('data-stress'));
  expect(value).toBeCloseTo(17.702330,5);
  await showReport(page);
  await page.getByLabel('Report title').fill('Nozzle <A> & model');
  const exportFile=await download(page,'Download HTML');
  expect(exportFile.file.suggestedFilename()).toBe('local-stress-report-r'+source.revision+'.html');
  expect(exportFile.text).toContain('Nozzle &lt;A&gt; &amp; model');
  expect(exportFile.text).toContain(expectedHash);
  expect(exportFile.text).not.toMatch(/<script|data-field|tabindex|var\(--/i);
  await page.getByLabel('Report title').fill('Local stress model');
  const printFile=await download(page,'Download HTML');
  const popup=context.waitForEvent('page',{timeout:15000});await button(page,'Open report').click();
  const report=await popup;
  await expect(report.getByRole('heading',{name:'Local stress model',exact:true})).toBeVisible();
  await expect(report.getByRole('heading',{level:2})).toHaveText(['WRC review summary','3D view','Engineering drawing','Model parameters','WRC 537 results','WRC case input basis','Materials, supports and pressure','Mesh readiness','Limitations']);
  await expect(report.locator('#review')).toContainText('1 of 1 cases have current results');
  await expect(report.locator('#review')).toContainText(value.toFixed(3));
  await expect(report.locator('#wrc-basis')).toContainText('Signed forces (N)');
  await expect(report.locator('#wrc-basis')).toContainText('Calculated at revision '+source.revision);
  await expect(report.locator('#wrc tbody tr')).toHaveCount(9);
  await expect(report.locator('#wrc tbody tr').first()).toContainText('nozzle-wrc');
  await expect(report.locator('#wrc tbody tr').first()).toContainText(value.toFixed(3));
  await expect(report.locator('#parameters')).toContainText('Outer radius (mm)');
  await expect(report.locator('#mesh')).toContainText('Geometry health: check pending or out of date');
  await expect(report.locator('main header')).toContainText(expectedHash);
  expect(await report.evaluate(()=>opener===null)).toBe(true);
  for(const alt of ['Current 3D viewport','Side view','End section']){
    const img=report.getByRole('img',{name:alt,exact:true});
    await expect(img).toBeVisible();await expect.poll(()=>img.evaluate(i=>i.naturalWidth)).toBeGreaterThan(80);
  }
  const pdfPath=process.env.MP17_REPORT_EVIDENCE?join(process.env.MP17_REPORT_EVIDENCE,'mp17-nozzle-report.pdf'):undefined;
  // The popup has opened Chrome's own print dialog. Print the identical standalone artifact
  // in a second tab to exercise the browser's PDF renderer without competing for that dialog.
  await report.close();
  const printable=await context.newPage();await printable.setContent(printFile.text);
  await expect.poll(()=>printable.locator('img').evaluateAll(imgs=>imgs.every(img=>img.complete&&img.naturalWidth>0))).toBe(true);
  const pdf=await printable.pdf({preferCSSPageSize:true,printBackground:true,path:pdfPath});
  expect(pdf.subarray(0,4).toString()).toBe('%PDF');
  expect(pdf.length).toBeGreaterThan(15000);
  if(process.env.MP17_REPORT_EVIDENCE){
    await writeFile(join(process.env.MP17_REPORT_EVIDENCE,'mp17-nozzle-report.html'),printFile.text);
    await printable.screenshot({path:join(process.env.MP17_REPORT_EVIDENCE,'mp17-nozzle-report-screen.png')});
  }
  await printable.close();
});

test('after an edit the report shows stale status without previous stresses; new model cannot inherit them',async({page,context})=>{
  test.setTimeout(100000);page.setDefaultTimeout(12000);
  await sample(page);
  const {result}=await returnWrcCase(page,'nozzle-wrc');
  await tab(page,'Model').click();
  await page.locator('[data-feature="nozzle-section"]').dblclick();
  await page.getByLabel('Outer radius (mm)',{exact:true}).fill('40');
  await button(page,'Apply feature').click();
  await expect(result).toHaveAttribute('data-state','stale');
  await showReport(page);
  const stale=await download(page,'Download HTML');
  const reader=await context.newPage();
  await reader.setContent(stale.text);
  await expect(reader.locator('#review')).toContainText('0 of 1 cases have current results');
  await expect(reader.locator('#review')).not.toContainText('17.702');
  await expect(reader.locator('#wrc-basis')).toContainText('Prior result from revision');
  await expect(reader.locator('#wrc')).toContainText('Out of date');
  await expect(reader.locator('#wrc')).not.toContainText('17.702');
  await expect(reader.locator('#wrc tbody tr')).toHaveCount(1);
  await reader.close();await page.bringToFront();
  await button(page,'Close').click();
  await page.getByRole('button',{name:'New model (clear current)',exact:true}).click();
  await showReport(page);
  const empty=await download(page,'Download HTML');
  expect(empty.text).toContain('No WRC cases are defined.');
  expect(empty.text).not.toContain('nozzle-wrc');
  expect(empty.text).not.toContain('data:image/png');
});

test('report reads actual native mesh readiness and explicit engineering intent for its revision',async({page,context})=>{
  test.setTimeout(90000);page.setDefaultTimeout(12000);
  await page.goto('/modeller.html');
  const f=(id,op,params,inputs=[])=>({id,op,params,inputs});
  const model={schema:'local-stress/1',revision:7,features:[
    f('section','annulus',{outerRadius:52,thickness:4}),f('length','line-path',{length:120}),
    f('pipe','sweep-annulus',{},['section','length']),
    f('inlet','engineering-region',{family:'pipe',role:'start',tolerance:.001},['pipe','pipe']),
    f('bore','engineering-region',{family:'pipe',role:'inner',tolerance:.001},['pipe','pipe']),
    f('support','support-intent',{x:'fixed',y:'free',z:'fixed'},['inlet']),
    f('operating','pressure-intent',{pressure:.75,thrustBasis:'excluded'},['bore']),
    f('fixture-mat','material-definition',{grade:'Test material',source:'Fixture at 20 C',elasticModulus:200000,poissonRatio:.3}),
    f('pipe-mat','material-assignment',{thickness:4},['pipe','fixture-mat']),
  ]};
  await page.getByLabel('Open model').setInputFiles({name:'report-intent.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))});
  await expect(page.locator('#model-status')).toContainText('Model opened');
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  await tab(page,'Mesh').click();
  await page.locator('#mesh-preparation > summary').click();
  await page.locator('#prepare-size').fill('12');
  await page.locator('#geometry-health > summary').click();
  await button(page,'Check geometry').click();
  await expect(page.locator('#geometry-health [role="status"]')).toHaveAttribute('data-state','ok',{timeout:60000});
  const readiness=await page.locator('#mesh-handoff-summary li').allTextContents();
  expect(readiness.some(t=>t.includes('1/1 clear'))).toBe(true);
  expect(readiness).toContain('Base size: 12 mm');
  await showReport(page);
  const exported=await download(page,'Download HTML');
  const viewer=await context.newPage();await viewer.setContent(exported.text);
  await expect(viewer.locator('header')).toContainText('Model revision 7');
  await expect(viewer.locator('#engineering')).toContainText('Test material');
  await expect(viewer.locator('#engineering')).toContainText('Fixture at 20 C');
  await expect(viewer.locator('#engineering')).toContainText('Fixed global translations: x, z');
  await expect(viewer.locator('#engineering')).toContainText('0.75 MPa · Entered thrust: excluded');
  await expect(viewer.locator('#mesh li')).toHaveText(readiness);
  await expect(viewer.locator('#drawing')).toContainText('No supported straight-pipe drawing');
  await viewer.close();
});
