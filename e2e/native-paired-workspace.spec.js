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
 // Reuse actual second-density native return. These are explicit benchmark inputs.
 const editor=page.locator('#assembly-case-json'),before=await editor.inputValue(),edited=JSON.parse(before);
 if(family==='cylinder'){edited[0].bodies[0].wrenches[0].force[0]=-1200;await editor.fill(JSON.stringify(edited));}
 if(family==='elbow')await editor.fill('[{"id":"unfinished"');
 await page.locator('#assembly-remesh-tol').fill('1');
 await page.locator('#assembly-replacement').setInputFiles(join(dir,'shell-return-batch-01.json'));
 await expect(page.locator('#assembly-status')).toContainText('"state":"proposed"',{timeout:60000});
 if(family==='sphere'){edited[0].bodies[0].wrenches[0].force[0]=-1300;await editor.fill(JSON.stringify(edited));}
 const pending=await editor.inputValue();
 await page.locator('#assembly-apply-remesh').click();
 if(family==='cylinder'){
  await expect(page.locator('#assembly-status')).toContainText('Current native shell audits complete',{timeout:60000});
  expect(JSON.parse(await editor.inputValue())[0].bodies[0].wrenches[0].force[0]).toBe(-1200);
 }else{
  await expect(page.locator('#assembly-status')).toContainText('Unapplied case text retained',{timeout:60000});
  expect(await editor.inputValue()).toBe(pending);
  const [draftDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#assembly-save').click()]);
  const archive=JSON.parse(await readFile(await draftDownload.path(),'utf8'));
  expect(archive.caseDraftText).toBe(pending);expect(archive.caseDraftWarning).toContain('Unapplied case text retained');
  expect(archive.cases[0].bodies[0].wrenches[0].force[0]).toBe(JSON.parse(before)[0].bodies[0].wrenches[0].force[0]);
  await page.locator('#assembly-open').setInputFiles({name:'draft-reopen.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(archive))});
  await expect(page.locator('#assembly-status')).toContainText('Unapplied case text retained',{timeout:60000});
  expect(await editor.inputValue()).toBe(pending);
  await editor.fill(JSON.stringify(archive.cases));await page.locator('#assembly-apply-cases').click();
 }
 const remeshStarted=performance.now();
 const [remeshed]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.locator('#assembly-solve').click()]);
 const second=JSON.parse(await readFile(await remeshed.path(),'utf8'));expect(second.solved[0].maximum.vonMises).toBeGreaterThan(0);
 await writeFile(join(dir,'browser-receipt.json'),JSON.stringify({family,elapsedMs,archiveReopen:i<2,staleDraftPreserved:true,cancelled:true,peakMPa:result.solved[0].maximum.vonMises,remeshPath:family==='cylinder'?'valid-unapplied':family==='elbow'?'incomplete':'edited-after-proposal',remeshedSolveMs:performance.now()-remeshStarted,remeshedPeakMPa:second.solved[0].maximum.vonMises},null,2));
});
