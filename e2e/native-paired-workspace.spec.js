import {test,expect} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const root='reports/native-midwall/paired';
for(const [i,family] of ['cylinder','elbow','sphere'].entries())test('native intact host CAD to coupled worker '+family,async({page})=>{
 test.setTimeout(240000);
 const dir=join(root,family+'-external'),workspace=JSON.parse(await readFile(join(dir,'workspace-browser.json'),'utf8'));
 await page.goto('/modeller.html');
 await page.getByLabel('Open model').setInputFiles({name:'source.json',mimeType:'application/json',buffer:Buffer.from(workspace.bodies[0].bundle.sourceBinding)});
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:120000});
 await page.getByText('Inspect returned solid mesh',{exact:true}).click();
 await page.getByText('Coupled native shell assembly',{exact:true}).click();
 await page.locator('#assembly-open').setInputFiles(join(dir,'workspace-browser.json'));
 await expect(page.locator('#assembly-status')).toContainText('Current native shell audits complete',{timeout:60000});
 await expect(page.locator('#assembly-summary')).toContainText('1 joints · 1 cases');
 const original=await page.locator('#assembly-case-json').inputValue();
 const started=performance.now();
 const [download]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.locator('#assembly-solve').click()]);
 const result=JSON.parse(await readFile(await download.path(),'utf8'));
 expect(result.solved).toHaveLength(1);expect(result.solved[0].maximum.vonMises).toBeGreaterThan(0);
 expect(result.jointEvidence[0].hostTraceKind).toBe('interior');
 const elapsedMs=performance.now()-started;
 if(i<2){
  const [saved]=await Promise.all([page.waitForEvent('download'),page.locator('#assembly-save').click()]);
  const archive=JSON.parse(await readFile(await saved.path(),'utf8'));
  expect(archive.joints[0].hostTraceKind).toBe('interior');
  await page.locator('#assembly-open').setInputFiles({name:'reopen.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(archive))});
  await expect(page.locator('#assembly-status')).toContainText('Current native shell audits complete',{timeout:60000});
  expect(JSON.parse(await page.locator('#assembly-case-json').inputValue())).toEqual(archive.cases);
 }
 // Synchronous edit after dispatch: the worker cannot publish before this edit.
 await page.evaluate(()=>{document.querySelector('#assembly-solve').click();document.querySelector('#assembly-case-json').value+=' ';});
 await expect(page.locator('#assembly-status')).toContainText('earlier model or load case',{timeout:120000});
 expect(await page.locator('#assembly-case-json').inputValue()).toBe(original+' ');
 await page.locator('#assembly-case-json').fill(original);
 await page.locator('#assembly-apply-cases').click();
 await page.evaluate(()=>{document.querySelector('#assembly-solve').click();document.querySelector('#assembly-cancel').click();});
 await expect(page.locator('#assembly-status')).toContainText('cancelled');
 await writeFile(join(dir,'browser-receipt.json'),JSON.stringify({family,elapsedMs,archiveReopen:i<2,staleDraftPreserved:true,cancelled:true,peakMPa:result.solved[0].maximum.vonMises},null,2));
});
